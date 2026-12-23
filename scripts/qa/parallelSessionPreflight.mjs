#!/usr/bin/env node
/*
  병렬 세션 preflight 후보(Production Reliability Sprint D-4) — fail-closed, 읽기 전용.
  테스트/QA 를 시작하기 전에 "이 워크트리에서 안전하게 돌릴 수 있는가"만 판정한다. 아무것도 죽이거나 지우거나 초기화하지 않는다.
  (프로세스 kill·docker rm/prune·git reset·env 수정 없음. 정리 대상은 이 스크립트가 만든 임시 폴더(lease)뿐이다.)

  판정 규칙: FAIL → exit 1, 하나라도 판정 불가(NOT_MEASURED, 필수 항목) → exit 2(= 시작 금지, fail-closed), 전부 PASS/WARN → exit 0.
  --strict 이면 WARN 도 exit 1. 비밀 값(URL 원문·키·비밀번호)은 출력하지 않는다: 변수 이름·project ref·포트·경로만.

  사용: node scripts/qa/parallelSessionPreflight.mjs [--run-id <id>] [--env-path .env.test.local] [--ports 3100,3200]
        [--require-docker] [--allow-ref <ref>]... [--strict] [--json] [--lease]
  --lease: 통과했을 때만 os.tmpdir() 아래 mwhabit-qa-<runId>/ 에 lease(.lease.json)를 만든다. 정리는 cleanupLease() 가 lease 표식이 있는 폴더만 지운다.
*/
import { createHash } from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { KNOWN_PRODUCTION_PROJECT_REFS, checkLiveEnv } from "../ci/liveEnvPreflight.mjs";
import { KNOWN_SHARED_DEV_PROJECT_REFS, EPHEMERAL_STACK_ID } from "../ci/isolatedTargetGuard.mjs";

export const STATUS = { PASS: "PASS", WARN: "WARN", FAIL: "FAIL", NOT_MEASURED: "NOT_MEASURED" };
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);
/** 저장소가 고정 사용하는 컨테이너 이름(tests/rls-real/run.sh, tests/ui-real/run.sh). 다른 세션이 쓰는 중이면 충돌하므로 존재하면 FAIL. */
export const FIXED_CONTAINER_NAMES = ["qa-rls-pg", "qa-rls-rest", "qa-ui-pg", "qa-ui-rest", "nicepay-qa-pg"];
/** 저장소가 고정 사용하는 포트(충돌 확인 대상). */
export const FIXED_REPO_PORTS = [3000, 3201, 3202, 3203, 55432, 55433];
const PROCESS_PATTERNS = [/next(?:-server| dev)/i, /playwright/i, /vitest/i, /supabase start/i];

/** run-id 로부터 결정적으로 포트를 파생한다(세션마다 다른 대역; 충돌은 여전히 probe 로 확인). 3100..3999 안, 5개 간격. */
export function derivePorts(runId, count = 2) {
  const h = createHash("sha256").update(String(runId)).digest();
  const base = 3100 + (h.readUInt16BE(0) % 180) * 5;
  return Array.from({ length: count }, (_, i) => base + i);
}
export function newRunId(now = Date.now(), pid = process.pid) { return `${now.toString(36)}-${pid.toString(36)}`; }
const validRunId = (s) => /^[a-z0-9][a-z0-9._-]{2,40}$/i.test(String(s ?? ""));

/** 값을 출력하지 않는 최소 dotenv 파서. */
export function parseEnvText(text) {
  const out = {};
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m || line.trim().startsWith("#")) continue;
    out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return out;
}

const r = (name, status, detail) => ({ name, status, detail });

function refFromHostedUrl(raw) {
  try {
    const u = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`);
    const m = u.hostname.toLowerCase().match(/^([a-z0-9]{20})\.supabase\.(?:co|in)$/);
    return m ? m[1] : null;
  } catch { return null; }
}
function parseUrl(raw) { try { return new URL(raw); } catch { return null; } }

/* ── 개별 점검(모두 deps 주입 — 테스트는 가짜 deps 만 사용) ── */

export function checkGit(deps) {
  const out = [];
  let top, gitDir, common, branch;
  try {
    top = deps.git(["rev-parse", "--show-toplevel"]);
    gitDir = deps.git(["rev-parse", "--absolute-git-dir"]);
    common = path.resolve(top, deps.git(["rev-parse", "--git-common-dir"]));
    branch = deps.git(["rev-parse", "--abbrev-ref", "HEAD"]);
  } catch { return [r("git", STATUS.NOT_MEASURED, "git 상태를 읽을 수 없음(저장소 밖이거나 git 없음)")]; }
  if (branch === "HEAD") out.push(r("git.branch", STATUS.FAIL, "detached HEAD — 작업 브랜치에서 실행하세요"));
  else if (["main", "master"].includes(branch)) out.push(r("git.branch", STATUS.FAIL, `기본 브랜치(${branch})에서는 실행하지 않음 — 세션 전용 브랜치를 쓰세요`));
  else out.push(r("git.branch", STATUS.PASS, `브랜치 ${branch}`));
  const linked = path.resolve(gitDir) !== path.resolve(common);
  out.push(linked ? r("git.worktree", STATUS.PASS, "별도 워크트리(linked worktree)")
                  : r("git.worktree", STATUS.WARN, "주 체크아웃에서 실행 중 — 병렬 세션이면 `git worktree add` 로 분리하세요"));
  try {
    const dirty = deps.git(["status", "--porcelain"]).split("\n").filter(Boolean).length;
    out.push(dirty ? r("git.clean", STATUS.WARN, `미커밋 변경 ${dirty}건`) : r("git.clean", STATUS.PASS, "작업 트리 깨끗함"));
  } catch { out.push(r("git.clean", STATUS.NOT_MEASURED, "git status 실패")); }
  try {
    const [behind] = deps.git(["rev-list", "--left-right", "--count", "origin/main...HEAD"]).split(/\s+/).map(Number);
    out.push(behind > 0 ? r("git.freshness", STATUS.WARN, `origin/main 보다 ${behind}커밋 뒤처짐(마지막 fetch 기준)`) : r("git.freshness", STATUS.PASS, "origin/main 보다 뒤처지지 않음(마지막 fetch 기준)"));
  } catch { out.push(r("git.freshness", STATUS.NOT_MEASURED, "origin/main 을 알 수 없음(fetch 필요)")); }
  return out;
}

export function checkEnvFile(deps, envFile) {
  const abs = path.resolve(deps.cwd, envFile);
  if (!deps.exists(abs)) return { results: [r("env.file", STATUS.FAIL, `${envFile} 없음 — 격리 DB 값을 담은 env 파일이 필요함`)], env: null };
  let env;
  try { env = parseEnvText(deps.readFile(abs)); } catch { return { results: [r("env.file", STATUS.NOT_MEASURED, `${envFile} 를 읽을 수 없음`)], env: null }; }
  return { results: [r("env.file", STATUS.PASS, `${envFile} 존재(키 ${Object.keys(env).length}개, 값은 출력하지 않음)`)], env };
}

/** Production/공유 DEV 를 가리키면 FAIL. 로컬(루프백) 또는 --allow-ref 로 명시 허용한 ref 만 PASS. 그 외는 분류 불가 → FAIL(fail-closed). */
export function checkTarget(env, { allowRefs = [] } = {}) {
  const out = [];
  const live = checkLiveEnv(env);
  const url = String(env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  for (const p of live.problems) out.push(r("target.production", STATUS.FAIL, p));
  const forbiddenDev = new Set(KNOWN_SHARED_DEV_PROJECT_REFS);
  const ref = refFromHostedUrl(url);
  const declared = String(env.ISOLATED_SUPABASE_PROJECT_REF ?? "").trim().toLowerCase();
  for (const x of [ref, declared].filter(Boolean)) {
    if (KNOWN_PRODUCTION_PROJECT_REFS.includes(x)) out.push(r("target.production", STATUS.FAIL, `project ref ${x} 는 Production`));
    if (forbiddenDev.has(x)) out.push(r("target.shared-dev", STATUS.FAIL, `project ref ${x} 는 공유 DEV(여러 세션이 같은 fixture 를 오염시킬 수 있음)`));
  }
  if (out.length) return out;
  const parsed = parseUrl(url);
  if (!url) return [r("target.classify", STATUS.FAIL, "NEXT_PUBLIC_SUPABASE_URL 이 비어 있어 대상을 확인할 수 없음")];
  if (!parsed) return [r("target.classify", STATUS.FAIL, "NEXT_PUBLIC_SUPABASE_URL 형식을 해석할 수 없음")];
  if (LOCAL_HOSTS.has(parsed.hostname.toLowerCase())) return [r("target.classify", STATUS.PASS, `로컬 스택(${parsed.hostname}:${parsed.port || "default"})${env.ISOLATED_SUPABASE_PROJECT_REF === EPHEMERAL_STACK_ID ? ", ephemeral 선언 일치" : ""}`)];
  if (ref && allowRefs.map((s) => s.toLowerCase()).includes(ref)) return [r("target.classify", STATUS.PASS, `명시 허용된 격리 호스팅 project ref ${ref}`)];
  return [r("target.classify", STATUS.FAIL, `대상이 로컬도 아니고 --allow-ref 로 허용된 격리 프로젝트도 아님(ref=${ref ?? "unknown"}) — 분류 불가는 차단`)];
}

export async function checkPorts(deps, ports) {
  const out = [];
  for (const p of ports) {
    let used;
    try { used = await deps.portInUse(p); } catch { out.push(r(`port.${p}`, STATUS.NOT_MEASURED, "포트 점검 실패")); continue; }
    out.push(used ? r(`port.${p}`, STATUS.FAIL, `포트 ${p} 사용 중 — 다른 세션/서버일 수 있음(종료하지 않음, 다른 포트를 쓰세요)`) : r(`port.${p}`, STATUS.PASS, `포트 ${p} 비어 있음`));
  }
  return out;
}

export function checkProcesses(deps) {
  let lines;
  try { lines = deps.psList(); } catch { return [r("process.leftover", STATUS.NOT_MEASURED, "프로세스 목록을 읽을 수 없음")]; }
  const mine = new Set([deps.pid, deps.ppid].filter(Boolean));
  const hits = lines.filter((l) => !mine.has(l.pid) && PROCESS_PATTERNS.some((re) => re.test(l.command))).map((l) => `pid ${l.pid}`);
  return [hits.length ? r("process.leftover", STATUS.WARN, `테스트/서버로 보이는 프로세스 ${hits.length}개(${hits.slice(0, 5).join(", ")}) — 다른 세션 것일 수 있으니 종료하지 않음`) : r("process.leftover", STATUS.PASS, "남은 테스트 프로세스 없음")];
}

export function checkContainers(deps, { requireDocker = false } = {}) {
  let names;
  try { names = deps.dockerNames(); } catch { return [r("docker.containers", requireDocker ? STATUS.NOT_MEASURED : STATUS.WARN, "docker 를 사용할 수 없음 — 컨테이너 충돌 미확인")]; }
  const clash = FIXED_CONTAINER_NAMES.filter((n) => names.includes(n));
  return [clash.length ? r("docker.containers", STATUS.FAIL, `고정 이름 컨테이너가 이미 있음: ${clash.join(", ")} — run.sh up 은 이를 rm -f 하므로 실행 금지(다른 세션 보호)`) : r("docker.containers", STATUS.PASS, "고정 이름 컨테이너 충돌 없음")];
}

export async function checkDbReachable(deps, env, { timeoutMs = 2000 } = {}) {
  const parsed = parseUrl(String(env?.NEXT_PUBLIC_SUPABASE_URL ?? "").trim());
  if (!parsed) return [r("db.reachable", STATUS.NOT_MEASURED, "대상 URL 이 없어 접속 확인 불가")];
  const port = Number(parsed.port || (parsed.protocol === "https:" ? 443 : 80));
  try { return [(await deps.tcpReachable(parsed.hostname, port, timeoutMs)) ? r("db.reachable", STATUS.PASS, `${parsed.hostname}:${port} TCP 접속 가능(쿼리는 하지 않음)`) : r("db.reachable", STATUS.FAIL, `${parsed.hostname}:${port} 접속 불가 — 격리 스택이 떠 있는지 확인`)]; }
  catch { return [r("db.reachable", STATUS.NOT_MEASURED, "접속 확인 중 오류")]; }
}

/* ── lease: 이 스크립트가 만든 임시 폴더만 만들고 지운다 ── */
export function createLease(deps, runId) {
  const dir = path.join(deps.tmpdir, `mwhabit-qa-${runId}`);
  if (deps.exists(dir)) throw new Error("lease 폴더가 이미 존재함 — run-id 충돌(덮어쓰지 않음)");
  deps.mkdir(dir);
  deps.writeFile(path.join(dir, ".lease.json"), JSON.stringify({ runId, pid: deps.pid, createdBy: "parallelSessionPreflight" }));
  return dir;
}
export function cleanupLease(deps, dir, runId) {
  const marker = path.join(dir, ".lease.json");
  if (path.basename(dir) !== `mwhabit-qa-${runId}` || !path.resolve(dir).startsWith(path.resolve(deps.tmpdir) + path.sep)) return { removed: false, reason: "lease 경로 아님" };
  if (!deps.exists(marker)) return { removed: false, reason: "lease 표식 없음(우리가 만든 폴더가 아님)" };
  let data; try { data = JSON.parse(deps.readFile(marker)); } catch { return { removed: false, reason: "lease 표식을 읽을 수 없음" }; }
  if (data.runId !== runId || data.createdBy !== "parallelSessionPreflight") return { removed: false, reason: "다른 run 의 lease" };
  deps.rmrf(dir);
  return { removed: true };
}

/** 전체 실행. 반환: { exitCode, results, ports, runId } */
export async function runPreflight(opts, deps) {
  const runId = validRunId(opts.runId) ? opts.runId : newRunId(deps.now?.(), deps.pid);
  const results = [];
  if (opts.runId && !validRunId(opts.runId)) results.push(r("run-id", STATUS.WARN, "run-id 형식이 올바르지 않아 새로 생성함"));
  const ports = opts.ports?.length ? opts.ports : derivePorts(runId);
  results.push(...checkGit(deps));
  const { results: envRes, env } = checkEnvFile(deps, opts.envFile ?? ".env.test.local");
  results.push(...envRes);
  if (env) results.push(...checkTarget(env, { allowRefs: opts.allowRefs ?? [] }));
  results.push(...(await checkPorts(deps, ports)));
  results.push(...checkProcesses(deps));
  results.push(...checkContainers(deps, { requireDocker: opts.requireDocker }));
  const targetOk = env && !results.some((x) => x.name.startsWith("target.") && x.status === STATUS.FAIL);
  if (targetOk) results.push(...(await checkDbReachable(deps, env)));   // 대상이 안전하다고 확인된 뒤에만 접속 시도
  else results.push(r("db.reachable", STATUS.NOT_MEASURED, "대상이 안전하다고 확인되지 않아 접속을 시도하지 않음"));
  const has = (s) => results.some((x) => x.status === s);
  let exitCode = has(STATUS.FAIL) ? 1 : has(STATUS.NOT_MEASURED) ? 2 : (opts.strict && has(STATUS.WARN)) ? 1 : 0;
  let leaseDir = null;
  if (opts.lease && exitCode === 0) { try { leaseDir = createLease(deps, runId); results.push(r("lease", STATUS.PASS, `임시 폴더 ${leaseDir}`)); } catch (e) { results.push(r("lease", STATUS.FAIL, e.message)); exitCode = 1; } }
  return { exitCode, results, ports, runId, leaseDir };
}

/* ── 실제 deps(CLI 전용) ── */
export function realDeps() {
  const git = (args) => execFileSync("git", args, { encoding: "utf8", timeout: 10000, stdio: ["ignore", "pipe", "ignore"] }).trim();
  return {
    cwd: process.cwd(), pid: process.pid, ppid: process.ppid, tmpdir: os.tmpdir(), now: Date.now, git,
    exists: (p) => fs.existsSync(p), readFile: (p) => fs.readFileSync(p, "utf8"),
    mkdir: (p) => fs.mkdirSync(p, { recursive: false }), writeFile: (p, c) => fs.writeFileSync(p, c, { mode: 0o600 }),
    rmrf: (p) => fs.rmSync(p, { recursive: true, force: true }),
    portInUse: (port) => new Promise((resolve, reject) => {
      const s = net.connect({ host: "127.0.0.1", port, timeout: 800 });
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("timeout", () => { s.destroy(); reject(new Error("timeout")); });
      s.once("error", (e) => resolve(e.code === "ECONNREFUSED" ? false : (reject(e), false)));
    }),
    tcpReachable: (host, port, timeoutMs) => new Promise((resolve) => {
      const s = net.connect({ host, port, timeout: timeoutMs });
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("timeout", () => { s.destroy(); resolve(false); });
      s.once("error", () => resolve(false));
    }),
    psList: () => execFileSync("ps", ["-axo", "pid=,command="], { encoding: "utf8", timeout: 10000 }).split("\n").filter(Boolean)
      .map((l) => { const m = /^\s*(\d+)\s+(.*)$/.exec(l); return m ? { pid: Number(m[1]), command: m[2].split(/\s+--?[a-z]/i)[0].slice(0, 120) } : null; }).filter(Boolean),
    dockerNames: () => execFileSync("docker", ["ps", "-a", "--format", "{{.Names}}"], { encoding: "utf8", timeout: 10000, stdio: ["ignore", "pipe", "ignore"] }).split("\n").filter(Boolean),
  };
}

export function parseArgs(argv) {
  const o = { allowRefs: [], ports: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--run-id") o.runId = argv[++i];
    else if (a === "--env-path") o.envFile = argv[++i];
    else if (a === "--ports") o.ports = String(argv[++i] ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0 && n < 65536);
    else if (a === "--allow-ref") o.allowRefs.push(argv[++i]);
    else if (a === "--require-docker") o.requireDocker = true;
    else if (a === "--strict") o.strict = true;
    else if (a === "--json") o.json = true;
    else if (a === "--lease") o.lease = true;
  }
  return o;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const opts = parseArgs(process.argv.slice(2));
  const res = await runPreflight(opts, realDeps());
  if (opts.json) console.log(JSON.stringify(res, null, 2));
  else {
    for (const x of res.results) console.log(`[${x.status}] ${x.name}: ${x.detail}`);
    console.log(`run-id=${res.runId} ports=${res.ports.join(",")} → ${res.exitCode === 0 ? "OK(시작 가능)" : res.exitCode === 1 ? "BLOCKED(FAIL 있음 — 시작 금지)" : "BLOCKED(판정 불가 항목 있음 — fail-closed)"}`);
  }
  process.exit(res.exitCode);
}
