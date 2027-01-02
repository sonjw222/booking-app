// @ts-nocheck — .mjs 모듈(타입 선언 없음)을 가짜 docker 로만 검증한다. 실제 docker 는 호출하지 않는다.
import { describe, expect, it, beforeEach } from "vitest";
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { loadOrCreateManifest, register, removeIfOwned, stateFile } from "../../scripts/qa/dockerSafeStack.mjs";
import { guardedDocker, parseRemoval, newManifest, registerResource } from "../../scripts/qa/dockerResourceGuard.mjs";

let env: Record<string, string>;
beforeEach(() => { env = { MWHABIT_DOCKER_STATE_DIR: mkdtempSync(path.join(tmpdir(), "dss-")) }; });

// 가짜 docker: containers = { name: { labels, mounts } }. 호출 기록을 남긴다.
function fake(containers: Record<string, any>, opts: { failRm?: boolean; daemonDown?: boolean } = {}) {
  const calls: string[][] = [];
  const run = (_bin: string, argv: string[]) => {
    calls.push(argv);
    if (opts.daemonDown) { const e: any = new Error("Cannot connect to the Docker daemon"); e.stderr = "Cannot connect to the Docker daemon"; throw e; }
    if (argv[0] === "inspect") {
      const n = argv[argv.length - 1];
      if (!containers[n]) { const e: any = new Error("x"); e.stderr = `Error: No such object: ${n}`; throw e; }
      return JSON.stringify([{ Config: { Labels: containers[n].labels }, Mounts: containers[n].mounts ?? [] }]);
    }
    if (argv[0] === "network" && argv[1] === "inspect") {
      const n = argv[2]; if (!containers[n]) { const e: any = new Error("x"); e.stderr = `Error: No such network: ${n}`; throw e; }
      return JSON.stringify([{ Labels: containers[n].labels }]);
    }
    if (opts.failRm) { const e: any = new Error("no space left on device"); e.stderr = "no space left on device"; throw e; }
    return "";
  };
  return { run, calls, removals: () => calls.filter((c) => c[0] === "rm" || (c[0] === "network" && c[1] === "rm") || (c[0] === "volume" && c[1] === "rm")) };
}

describe("dockerSafeStack — 소유 입증된 자원만 삭제", () => {
  it("자체 생성(라벨+manifest 일치) 컨테이너는 삭제한다(-fv 로 파생 익명 볼륨 포함)", () => {
    const m = loadOrCreateManifest("s1", { env }); register("s1", "container", "c1", env);
    const f = fake({ c1: { labels: { "mwhabit.session": m.runId }, mounts: [{ Type: "volume", Name: "anon123" }] } });
    const r = removeIfOwned("s1", "container", "c1", { run: f.run, env });
    expect(r).toEqual({ ok: true, removed: true });
    expect(f.removals()).toEqual([["rm", "-fv", "c1"]]);
    expect(JSON.parse(readFileSync(stateFile("s1", env), "utf8")).resources.some((x: any) => x.name === "anon123" && x.origin === "derived-from-owned-container")).toBe(true);
  });
  it("같은 이름이지만 라벨이 없는(남의) 컨테이너는 삭제하지 않는다(code 3)", () => {
    loadOrCreateManifest("s2", { env }); register("s2", "container", "c2", env);
    const f = fake({ c2: { labels: {} } });
    const r = removeIfOwned("s2", "container", "c2", { run: f.run, env });
    expect(r.ok).toBe(false); expect(r.code).toBe(3); expect(f.removals()).toEqual([]);
  });
  it("다른 세션(runId 불일치) 라벨의 컨테이너는 삭제하지 않는다", () => {
    loadOrCreateManifest("s3", { env }); register("s3", "container", "c3", env);
    const f = fake({ c3: { labels: { "mwhabit.session": "someone-else-123" } } });
    expect(removeIfOwned("s3", "container", "c3", { run: f.run, env }).code).toBe(3); expect(f.removals()).toEqual([]);
  });
  it("manifest 에 등록되지 않은 컨테이너는(라벨이 우연히 같아도) 삭제하지 않는다", () => {
    const m = loadOrCreateManifest("s4", { env });
    const f = fake({ c4: { labels: { "mwhabit.session": m.runId } } });
    expect(removeIfOwned("s4", "container", "c4", { run: f.run, env }).code).toBe(3); expect(f.removals()).toEqual([]);
  });
  it("manifest 파일이 손상되면 삭제를 거부한다(새로 만들어 우회하지 않는다)", () => {
    loadOrCreateManifest("s5", { env }); writeFileSync(stateFile("s5", env), "{not json");
    const f = fake({ c5: { labels: {} } });
    expect(() => removeIfOwned("s5", "container", "c5", { run: f.run, env })).toThrow();
    expect(f.removals()).toEqual([]);
  });
  it("존재하지 않는 컨테이너는 no-op", () => {
    const f = fake({}); expect(removeIfOwned("s6", "container", "nope", { run: f.run, env })).toEqual({ ok: true, removed: false });
  });
  it("Docker 데몬 오류(디스크 부족·연결 불가)로 판정할 수 없으면 '없음'으로 보지 않고 거부한다", () => {
    const f = fake({}, { daemonDown: true });
    const r = removeIfOwned("s7", "container", "c7", { run: f.run, env }); expect(r.ok).toBe(false); expect(r.code).toBe(4); expect(f.removals()).toEqual([]);
  });
  it("디스크 부족으로 rm 이 실패해도 예외를 삼키지 않고 실패를 보고하며 manifest 는 유지된다", () => {
    const m = loadOrCreateManifest("s8", { env }); register("s8", "container", "c8", env);
    const f = fake({ c8: { labels: { "mwhabit.session": m.runId } } }, { failRm: true });
    const r = removeIfOwned("s8", "container", "c8", { run: f.run, env });
    expect(r.ok).toBe(false); expect(existsSync(stateFile("s8", env))).toBe(true);
    const again = fake({ c8: { labels: { "mwhabit.session": m.runId } } });      // 공간 확보 후 재시도 가능(중단 후 재실행)
    expect(removeIfOwned("s8", "container", "c8", { run: again.run, env }).ok).toBe(true);
  });
  it("강제 종료 후 새 프로세스(같은 상태 파일)에서도 자기 자원을 정리할 수 있다", () => {
    const m1 = loadOrCreateManifest("s9", { env }); register("s9", "container", "c9", env);
    const m2 = loadOrCreateManifest("s9", { env });            // 새 프로세스 = 상태 파일 재로드
    expect(m2.runId).toBe(m1.runId);
    const f = fake({ c9: { labels: { "mwhabit.session": m2.runId } } });
    expect(removeIfOwned("s9", "container", "c9", { run: f.run, env }).removed).toBe(true);
  });
  it("네트워크 삭제도 소유 입증(등록+라벨)이 필요하다 — 이전에는 검사 없이 통과했다", () => {
    expect(parseRemoval(["network", "rm", "n1"])).toMatchObject({ kind: "network", names: ["n1"] });
    const m = loadOrCreateManifest("s10", { env }); register("s10", "network", "n1", env);
    const foreign = fake({ n1: { labels: {} } });
    // network inspect 는 realInspect 경로(run 주입)를 쓴다
    expect(removeIfOwned("s10", "network", "n1", { run: foreign.run, env }).code).toBe(3);
    const mine = fake({ n1: { labels: { "mwhabit.session": m.runId } } });
    expect(removeIfOwned("s10", "network", "n1", { run: mine.run, env }).ok).toBe(true);
  });
  it("소유 불명 볼륨 삭제 요청(사고 재현)은 어떤 docker 호출도 없이 거부", () => {
    const m = newManifest("incident-run"); const calls: any[] = [];
    for (let i = 0; i < 7; i++) {
      expect(() => guardedDocker(["volume", "rm", `anon${i}`], { manifest: m, run: (...a: any[]) => calls.push(a), inspect: () => ({ labels: {} }) })).toThrow(/거부/);
    }
    expect(calls).toEqual([]);
  });
  it("prune / compose down -v / 와일드카드는 manifest 와 무관하게 거부", () => {
    const m = newManifest("abc-run"); registerResource(m, "container", "x");
    for (const argv of [["volume", "prune", "-f"], ["system", "prune", "-af"], ["compose", "down", "-v"], ["rm", "-f", "$(docker ps -aq)"], ["rm", "-f", "x*"]])
      expect(() => guardedDocker(argv, { manifest: m, run: () => "", inspect: () => ({ labels: { "mwhabit.session": "abc-run" } }) })).toThrow(/거부/);
  });
});
