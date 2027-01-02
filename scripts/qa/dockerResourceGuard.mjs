#!/usr/bin/env node
/*
  Docker/Colima 자원 보호 가드 (Production Readiness Sprint A, 2027-01-02).

  배경: 병렬 에이전트가 "dangling 이고 생성 시각이 내 테스트 시간대와 같다"는 추정만으로 anonymous 볼륨 7개를 `docker volume rm` 했다.
  소유권은 입증되지 않았고 삭제는 되돌릴 수 없다. 이 모듈은 그 판단 방식을 막는다.

  원칙(fail-closed):
   1. 파괴적 명령은 기본 거부한다: system/volume/container/image/network/builder prune, `compose down -v`, `colima delete|stop --force`, 와일드카드·치환 인자.
   2. 삭제는 "이 세션이 만들었다고 manifest 에 기록된 자원"만 허용한다. 생성 시각·dangling·이름 패턴·볼륨 내용(PG_VERSION 등)은 소유 증거가 아니다.
   3. manifest 항목은 자원 이름 + runId 이고, 실제 자원의 라벨(mwhabit.session=<runId>)이 일치해야 한다(라벨 없는 anonymous 볼륨은
      "manifest 에 등록된 소유 컨테이너가 마운트한 것"을 컨테이너 삭제 직전에 inspect 로 파생 등록했을 때만 허용).
   4. 판정 불가(inspect 실패 등)는 거부다.

  이 파일은 docker 를 직접 실행하지 않는다(guardedDocker 의 run 주입 지점 제외). 테스트는 전부 가짜 run 을 쓴다.
*/
import { createHash } from "node:crypto";

export const SESSION_LABEL = "mwhabit.session";
export const OWNER_LABEL = "mwhabit.owner";

/** 어떤 경우에도 거부하는 명령(소유권과 무관). */
const ALWAYS_DENY = [
  { re: /^system\s+prune\b/, why: "docker system prune 금지" },
  { re: /^(volume|container|image|network|builder|buildx)\s+prune\b/, why: "docker * prune 금지(소유권 불확실한 자원을 일괄 삭제)" },
  { re: /^compose\b.*\b(down)\b.*(\s-v\b|\s--volumes\b|\s-[a-z]*v[a-z]*\b)/, why: "docker compose down -v 금지(기존/소유 불확실 스택 볼륨 삭제)" },
];

/** argv(문자열 배열, 'docker' 자체 제외)를 공백 결합해 위험 패턴을 판정. 반환: null(통과) | { deny: 이유 }. */
export function denyReason(argv) {
  const a = Array.isArray(argv) ? argv.map(String) : [];
  if (a.length === 0) return { deny: "빈 명령" };
  const line = a.join(" ");
  if (/[$`]|\$\(|\*/.test(line)) return { deny: "치환/와일드카드가 든 인자는 대상을 확정할 수 없어 거부" };
  for (const { re, why } of ALWAYS_DENY) if (re.test(line)) return { deny: why };
  if (/^(compose\b.*\bdown\b)/.test(line) && /(^|\s)(-v|--volumes)(\s|$)/.test(line)) return { deny: "docker compose down -v 금지" };
  return null;
}

export function denyColima(argv) {
  const line = (Array.isArray(argv) ? argv : []).map(String).join(" ");
  if (/^(delete|destroy|prune)\b/.test(line)) return { deny: "colima delete/prune 금지(VM 과 모든 볼륨 삭제)" };
  if (/^stop\b.*(-f|--force)\b/.test(line)) return { deny: "colima stop --force 금지" };
  return null;
}

/** 삭제 대상이 되는 서브명령에서 자원 이름들을 꺼낸다. 형식을 확신할 수 없으면 null(=거부). */
export function parseRemoval(argv) {
  const a = argv.map(String);
  let kind = null; let rest;
  if (a[0] === "rm" || (a[0] === "container" && (a[1] === "rm" || a[1] === "remove"))) { kind = "container"; rest = a.slice(a[0] === "rm" ? 1 : 2); }
  else if (a[0] === "volume" && (a[1] === "rm" || a[1] === "remove")) { kind = "volume"; rest = a.slice(2); }
  else if (a[0] === "network" && (a[1] === "rm" || a[1] === "remove")) { kind = "network"; rest = a.slice(2); }
  else if (a[0] === "rmi" || (a[0] === "image" && (a[1] === "rm" || a[1] === "remove"))) { kind = "image"; rest = a.slice(a[0] === "rmi" ? 1 : 2); }
  else return null;
  const names = rest.filter((x) => !x.startsWith("-"));
  const flags = rest.filter((x) => x.startsWith("-"));
  if (names.length === 0) return { kind, names: [], flags, ambiguous: true };
  return { kind, names, flags, ambiguous: false };
}

// ---------------------------------------------------------------------------------------------
// manifest: { runId, createdAt, resources: [{ kind, name, origin: "created"|"derived-from-owned-container" }] }

export function newManifest(runId, now = Date.now()) {
  if (!/^[a-z0-9][a-z0-9._-]{2,40}$/i.test(String(runId ?? ""))) throw new Error("runId 형식 오류");
  return { runId: String(runId), createdAt: new Date(now).toISOString(), resources: [] };
}
export const registerResource = (m, kind, name, origin = "created") => {
  if (!name || /[*$`\s]/.test(name)) throw new Error("등록 불가 이름");
  if (!m.resources.some((x) => x.kind === kind && x.name === name)) m.resources.push({ kind, name, origin });
  return m;
};
export const isRegistered = (m, kind, name) => !!m && m.resources.some((x) => x.kind === kind && x.name === name);

/** 세션 고유 이름/라벨: 다른 세션과 절대 겹치지 않도록 runId 를 접두로 쓴다. */
export const sessionName = (runId, purpose) => `mwhabit-${String(runId).toLowerCase().replace(/[^a-z0-9]/g, "")}-${purpose}`.slice(0, 63);
export const sessionLabels = (runId) => [`--label`, `${SESSION_LABEL}=${runId}`, `--label`, `${OWNER_LABEL}=agent`];
export const manifestDigest = (m) => createHash("sha256").update(JSON.stringify(m.resources)).digest("hex").slice(0, 12);

// ---------------------------------------------------------------------------------------------
/**
 * 삭제 허용 판정. deps.inspect(kind, name) → { labels: {...}, mounts?: [{ Type, Name }] } | throw.
 * 반환: { allow: true, derive?: [{kind,name}] } | { allow: false, reason }.
 */
export function authorizeRemoval(argv, manifest, deps) {
  const d = denyReason(argv); if (d) return { allow: false, reason: d.deny };
  const rm = parseRemoval(argv);
  if (!rm) return { allow: true, derive: [] }; // 삭제 명령이 아님(run/ps/inspect 등)
  if (rm.kind === "image") return { allow: false, reason: "이미지 삭제는 승인된 정확한 ID 로 사람이 수행(에이전트 자동 삭제 금지)" };
  if (rm.ambiguous) return { allow: false, reason: "삭제 대상이 명시되지 않음" };
  if (!manifest) return { allow: false, reason: "manifest 없음 — 이 세션이 만든 자원임을 입증할 수 없음" };
  const derive = [];
  for (const name of rm.names) {
    if (!isRegistered(manifest, rm.kind, name)) {
      return { allow: false, reason: `${rm.kind} '${name.slice(0, 20)}…' 는 이 세션 manifest 에 없음 — 소유 미입증(생성 시각/dangling 은 증거가 아님)` };
    }
    const entry = manifest.resources.find((x) => x.kind === rm.kind && x.name === name);
    if (rm.kind === "volume" && entry?.origin === "derived-from-owned-container") continue; // anonymous 볼륨은 라벨이 없다: 소유 컨테이너 파생 등록이 증거
    let info;
    try { info = deps.inspect(rm.kind, name); } catch { return { allow: false, reason: `${rm.kind} inspect 실패 — 판정 불가는 거부` }; }
    if ((info?.labels ?? {})[SESSION_LABEL] !== manifest.runId) {
      return { allow: false, reason: `${rm.kind} 라벨 ${SESSION_LABEL} 이 이 세션(${manifest.runId})과 다름 — 다른 세션/외부 자원일 수 있음` };
    }
    if (rm.kind === "container") {
      // 컨테이너가 마운트한 anonymous 볼륨을 삭제 "직전"에 파생 등록(삭제 후엔 연결을 알 수 없다).
      for (const mt of info.mounts ?? []) if (mt.Type === "volume" && mt.Name) derive.push({ kind: "volume", name: mt.Name });
    }
  }
  return { allow: true, derive };
}

/** run(bin, argv) → stdout 문자열. 기본 구현 없음: 호출자가 주입(테스트=가짜). */
export function guardedDocker(argv, { manifest, run, inspect }) {
  const auth = authorizeRemoval(argv, manifest, { inspect });
  if (!auth.allow) { const e = new Error(`[docker-guard] 거부: ${auth.reason}`); e.code = "DOCKER_GUARD_DENY"; throw e; }
  for (const x of auth.derive ?? []) registerResource(manifest, x.kind, x.name, "derived-from-owned-container");
  return run("docker", argv);
}

/** 소유 컨테이너를 지우고 그 컨테이너가 쓰던 anonymous 볼륨까지 정리한다(`rm -fv`). 소유 미입증이면 거부. */
export function removeOwnedContainer(name, ctx) {
  return guardedDocker(["rm", "-fv", name], ctx);
}
