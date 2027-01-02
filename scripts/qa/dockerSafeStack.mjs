#!/usr/bin/env node
/*
  QA 스택(run.sh / 헬퍼)용 안전한 Docker 수명주기 — dockerResourceGuard.mjs 를 실제 docker 에 연결하는 얇은 계층 (Production Readiness Sprint A).

  상태 파일: $MWHABIT_DOCKER_STATE_DIR(기본 <tmp>/mwhabit-docker-state)/<stack>.json = manifest(runId + 등록 자원).
  - `up` 쪽은 자원을 만들 때 라벨(mwhabit.session=<runId>)을 붙이고 register 한다.
  - `down` / 재시작은 manifest 에 있고 라벨이 일치하는 자원만 지운다. 같은 이름의 "남의" 컨테이너(라벨 없음/불일치/manifest 없음)는 삭제하지 않고 종료코드 3 으로 실패한다.
  - 이름, 생성 시각, dangling 여부는 소유 증거가 아니다. 검증 실패는 항상 거부(fail-closed).
  사용(bash): node scripts/qa/dockerSafeStack.mjs <labels|register|rm|rmnet|status> <stack> [kind] [name...]
  한계: 이 도구를 거치지 않는 직접 `docker rm`/`volume rm` 은 막을 수 없다(docs 참고). 사람/에이전트가 규칙 14 를 지켜야 한다.
*/
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { guardedDocker, newManifest, registerResource, sessionLabels, SESSION_LABEL } from "./dockerResourceGuard.mjs";

const safe = (s) => String(s).replace(/[^a-zA-Z0-9._-]/g, "_");
export const stateDir = (env = process.env) => env.MWHABIT_DOCKER_STATE_DIR || path.join(tmpdir(), "mwhabit-docker-state");
export const stateFile = (stack, env) => path.join(stateDir(env), `${safe(stack)}.json`);

export function loadOrCreateManifest(stack, { env = process.env, now = Date.now(), rand = () => Math.random().toString(36).slice(2, 8) } = {}) {
  const f = stateFile(stack, env);
  if (existsSync(f)) {
    const m = JSON.parse(readFileSync(f, "utf8"));
    if (!m?.runId || !Array.isArray(m.resources)) throw new Error("manifest 형식 오류 — 삭제 거부");
    return m;
  }
  const m = newManifest(`${safe(stack)}-${now.toString(36)}${rand()}`, now);
  saveManifest(stack, m, env);
  return m;
}
export function saveManifest(stack, m, env = process.env) {
  mkdirSync(stateDir(env), { recursive: true });
  const f = stateFile(stack, env), tmp = `${f}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(m)); renameSync(tmp, f);   // 원자적 교체
}

const realRun = (bin, argv) => execFileSync(bin, argv, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
export function realInspect(kind, name, run = realRun) {
  if (kind === "container") {
    const j = JSON.parse(run("docker", ["inspect", "--type", "container", name]))[0];
    return { labels: j.Config?.Labels ?? {}, mounts: j.Mounts ?? [] };
  }
  const j = JSON.parse(run("docker", [kind, "inspect", name]))[0];
  return { labels: j.Labels ?? {} };
}
export function exists(kind, name, run = realRun) {
  try { realInspect(kind, name, run); return true; } catch (e) {
    const msg = String(e.stderr || e.message);
    if (/No such|not found|no such/i.test(msg)) return false;
    throw e;                                   // 판정 불가(데몬 오류 등)는 "없음"으로 취급하지 않는다
  }
}

/** 소유 입증된 자원만 삭제. 없으면 no-op. 남의 자원이면 { ok:false, code:3 }. */
export function removeIfOwned(stack, kind, name, { run = realRun, env = process.env, inspect } = {}) {
  const insp = inspect ?? ((k, n) => realInspect(k, n, run));
  let present;
  try { present = inspect ? true : exists(kind, name, run); } catch { return { ok: false, code: 4, msg: "docker 상태 판정 불가 — 삭제 거부" }; }
  if (!present) return { ok: true, removed: false };
  const m = loadOrCreateManifest(stack, { env });
  const argv = kind === "container" ? ["rm", "-fv", name] : kind === "network" ? ["network", "rm", name] : null;
  if (!argv) return { ok: false, code: 2, msg: "지원하지 않는 종류" };
  try { guardedDocker(argv, { manifest: m, run, inspect: insp }); saveManifest(stack, m, env); return { ok: true, removed: true }; }
  catch (e) { return { ok: false, code: e.code === "DOCKER_GUARD_DENY" ? 3 : 4, msg: String(e.message) }; }
}
export function register(stack, kind, name, env = process.env) {
  const m = loadOrCreateManifest(stack, { env }); registerResource(m, kind, name); saveManifest(stack, m, env); return m;
}

function main(argv) {
  const [cmd, stack, kind, ...names] = argv;
  if (!cmd || !stack) { console.error("usage: dockerSafeStack.mjs labels|register|rm|rmnet|status <stack> [kind] [name...]"); return 2; }
  if (cmd === "labels") { process.stdout.write(sessionLabels(loadOrCreateManifest(stack).runId).join(" ") + "\n"); return 0; }
  if (cmd === "status") { const m = loadOrCreateManifest(stack); console.log(`${m.runId} ${m.resources.length} resources`); return 0; }
  if (cmd === "register") { for (const n of names) register(stack, kind, n); return 0; }
  if (cmd === "rm" || cmd === "rmnet") {
    const k = cmd === "rm" ? "container" : "network"; const list = cmd === "rm" ? [kind, ...names] : [kind, ...names];
    let code = 0;
    for (const n of list.filter(Boolean)) {
      const r = removeIfOwned(stack, k, n);
      if (!r.ok) { console.error(`[docker-safe] ${n}: ${r.msg} — 삭제하지 않음. 이 이름의 자원이 내 것이 아니면 소유자에게 확인하세요(자동 삭제 없음).`); code = Math.max(code, r.code); }
    }
    return code;
  }
  console.error("알 수 없는 명령"); return 2;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main(process.argv.slice(2)));
