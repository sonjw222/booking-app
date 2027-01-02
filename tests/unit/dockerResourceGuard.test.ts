import { describe, expect, it } from "vitest";
import {
  denyReason, denyColima, parseRemoval, newManifest, registerResource, authorizeRemoval, guardedDocker, removeOwnedContainer,
  sessionName, sessionLabels, SESSION_LABEL,
} from "../../scripts/qa/dockerResourceGuard.mjs";
import fs from "node:fs";

const RUN = "run-abc123";
const V = "3e84a70e01f35dc38d09022d3aa5ff905cd396e82744c21783077970450ebb9d"; // 2026-12-28 사고에서 지워진 것과 같은 모양의 anonymous 볼륨 이름

function ctx(over: Record<string, unknown> = {}) {
  const manifest = newManifest(RUN);
  const calls: string[][] = [];
  const infos: Record<string, { labels: Record<string, string>; mounts?: { Type: string; Name?: string }[] }> = {};
  return {
    manifest, calls, infos,
    run: (_b: string, a: string[]) => { calls.push(a); return ""; },
    inspect: (k: string, n: string) => { const i = infos[`${k}:${n}`]; if (!i) throw new Error("no such"); return i; },
    ...over,
  };
}

describe("dockerResourceGuard — 항상 거부", () => {
  it.each([
    ["system", "prune", "-af"], ["volume", "prune", "-f"], ["container", "prune"], ["image", "prune", "-a"], ["network", "prune"], ["builder", "prune"],
  ])("prune 계열 거부: docker %s", (...argv) => { expect(denyReason(argv)).not.toBeNull(); });
  it("compose down -v / --volumes 거부, -v 없는 down 은 이 가드의 항상-거부 대상이 아님", () => {
    expect(denyReason(["compose", "down", "-v"])).not.toBeNull();
    expect(denyReason(["compose", "-f", "x.yml", "down", "--volumes"])).not.toBeNull();
    expect(denyReason(["compose", "-f", "x.yml", "down"])).toBeNull();
  });
  it("치환·와일드카드 인자는 대상 확정 불가 → 거부(docker rm -f $(docker ps -aq) 류)", () => {
    expect(denyReason(["rm", "-f", "$(docker ps -aq)"])).not.toBeNull();
    expect(denyReason(["volume", "rm", "abc*"])).not.toBeNull();
  });
  it("colima delete/prune/stop --force 거부, 일반 status/list 는 통과", () => {
    expect(denyColima(["delete"])).not.toBeNull();
    expect(denyColima(["delete", "mwhabit-qa"])).not.toBeNull();
    expect(denyColima(["stop", "--force"])).not.toBeNull();
    expect(denyColima(["status"])).toBeNull();
    expect(denyColima(["list"])).toBeNull();
  });
  it("빈 명령 거부", () => { expect(denyReason([])).not.toBeNull(); });
});

describe("dockerResourceGuard — 소유권(2026-12-28 사고 재현)", () => {
  it("사고 재현: manifest 에 없는 dangling anonymous 볼륨 7개 rm 은 거부 — 생성 시각/PG_VERSION 은 증거가 아니다", () => {
    const c = ctx();
    const ids = Array.from({ length: 7 }, (_, i) => V.slice(0, 60) + String(1000 + i));
    const res = authorizeRemoval(["volume", "rm", ...ids], c.manifest, { inspect: c.inspect });
    expect(res.allow).toBe(false);
    expect(res.reason).toMatch(/manifest 에 없음/);
    expect(() => guardedDocker(["volume", "rm", ...ids], c)).toThrow(/docker-guard/);
    expect(c.calls).toHaveLength(0); // 실제 실행 0
  });
  it("manifest 없음 → 거부", () => {
    expect(authorizeRemoval(["rm", "-f", "x"], null, { inspect: () => ({ labels: {} }) }).allow).toBe(false);
  });
  it("manifest 에 있어도 라벨이 다른 세션이면 거부(이름 충돌·재사용 방지)", () => {
    const c = ctx(); registerResource(c.manifest, "container", "mwhabit-x-pg");
    c.infos["container:mwhabit-x-pg"] = { labels: { [SESSION_LABEL]: "someone-else" } };
    expect(authorizeRemoval(["rm", "-f", "mwhabit-x-pg"], c.manifest, { inspect: c.inspect }).allow).toBe(false);
  });
  it("inspect 실패(판정 불가)는 거부", () => {
    const c = ctx(); registerResource(c.manifest, "container", "mwhabit-x-pg");
    expect(authorizeRemoval(["rm", "-f", "mwhabit-x-pg"], c.manifest, { inspect: c.inspect }).allow).toBe(false);
  });
  it("내 세션이 만든(manifest+라벨 일치) 컨테이너는 삭제되고, 그 컨테이너의 anonymous 볼륨이 파생 등록된 뒤 삭제 가능", () => {
    const c = ctx(); registerResource(c.manifest, "container", "mwhabit-x-pg");
    c.infos["container:mwhabit-x-pg"] = { labels: { [SESSION_LABEL]: RUN }, mounts: [{ Type: "volume", Name: V }, { Type: "bind" }] };
    removeOwnedContainer("mwhabit-x-pg", c);
    expect(c.calls).toEqual([["rm", "-fv", "mwhabit-x-pg"]]);
    expect(c.manifest.resources).toContainEqual({ kind: "volume", name: V, origin: "derived-from-owned-container" });
    // 파생 등록된 볼륨만 개별 삭제 가능(라벨이 없는 anonymous 볼륨이므로 파생 표식이 증거)
    guardedDocker(["volume", "rm", V], c);
    expect(c.calls.at(-1)).toEqual(["volume", "rm", V]);
    // 같은 모양의 다른 볼륨은 여전히 거부
    expect(authorizeRemoval(["volume", "rm", V.replace(/^./, "f")], c.manifest, { inspect: c.inspect }).allow).toBe(false);
  });
  it("이미지 삭제는 에이전트가 하지 않는다", () => {
    const c = ctx(); registerResource(c.manifest, "image", "postgres:16-alpine");
    expect(authorizeRemoval(["rmi", "postgres:16-alpine"], c.manifest, { inspect: c.inspect }).allow).toBe(false);
  });
  it("대상 없는 rm 은 거부, 삭제가 아닌 명령(ps/run/inspect)은 통과", () => {
    const c = ctx();
    expect(authorizeRemoval(["volume", "rm"], c.manifest, { inspect: c.inspect }).allow).toBe(false);
    expect(authorizeRemoval(["ps", "-a"], c.manifest, { inspect: c.inspect }).allow).toBe(true);
    expect(authorizeRemoval(["run", "-d", "--name", "x", "img"], c.manifest, { inspect: c.inspect }).allow).toBe(true);
  });
  it("parseRemoval", () => {
    expect(parseRemoval(["rm", "-fv", "a", "b"])).toMatchObject({ kind: "container", names: ["a", "b"] });
    expect(parseRemoval(["volume", "rm", "v"])).toMatchObject({ kind: "volume", names: ["v"] });
    expect(parseRemoval(["ps"])).toBeNull();
  });
});

describe("dockerResourceGuard — 세션 식별자", () => {
  it("세션 이름은 runId 기반이며 고정 이름과 겹치지 않고 63자 이내", () => {
    const n = sessionName("Run-ABC_123", "pg");
    expect(n).toMatch(/^mwhabit-runabc123-pg$/); expect(n.length).toBeLessThanOrEqual(63);
    expect(["qa-rls-pg", "nicepay-qa-pg", "supabase_db_mwhabit-isolated"]).not.toContain(n);
  });
  it("라벨 인자에 runId 가 들어간다", () => { expect(sessionLabels(RUN).join(" ")).toContain(`${SESSION_LABEL}=${RUN}`); });
  it("manifest 는 형식이 나쁜 runId/이름을 거부", () => {
    expect(() => newManifest("a b")).toThrow();
    expect(() => registerResource(newManifest(RUN), "volume", "a*b")).toThrow();
  });
});

describe("저장소 안의 테스트 헬퍼가 소유 불명 자원을 지우지 않는다(정적 계약)", () => {
  const files = ["scripts/qa/dockerResourceGuard.mjs"];
  it("가드 자체에 실제 docker 실행 코드(execFileSync/spawn/exec)가 없다", () => {
    for (const f of files) expect(fs.readFileSync(f, "utf8")).not.toMatch(/child_process|execFileSync|spawnSync|\bexec\(/);
  });
});
