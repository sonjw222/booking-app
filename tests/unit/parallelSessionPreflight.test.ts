import { describe, expect, it } from "vitest";
import {
  STATUS, derivePorts, parseEnvText, checkTarget, checkGit, checkContainers, checkProcesses, createLease, cleanupLease, runPreflight, parseArgs, FIXED_CONTAINER_NAMES,
} from "../../scripts/qa/parallelSessionPreflight.mjs";

// 모든 외부 접근(git·fs·net·docker·ps)을 가짜로 대체한다 — 실제 네트워크/프로세스/컨테이너를 건드리지 않는다.
const PROD = "bxntqggkfwnhcczsbqtj";
const SHARED_DEV = "jdglfvwdnkjnraqdxuuj";
const SECRET = "SUPER-SECRET-VALUE-do-not-print";
type Deps = Record<string, unknown>;

function makeDeps(over: Deps = {}, files: Record<string, string> = {}): Deps & { fsState: Record<string, string>; removed: string[] } {
  const fsState: Record<string, string> = { "/w/.env.test.local": "NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54421\nSUPABASE_SERVICE_ROLE_KEY=" + SECRET, ...files };
  const removed: string[] = [];
  const gitAnswers: Record<string, string> = {
    "rev-parse --show-toplevel": "/w", "rev-parse --absolute-git-dir": "/main/.git/worktrees/w", "rev-parse --git-common-dir": "/main/.git",
    "rev-parse --abbrev-ref HEAD": "chore/x", "status --porcelain": "", "rev-list --left-right --count origin/main...HEAD": "0\t3",
  };
  return {
    cwd: "/w", pid: 100, ppid: 99, tmpdir: "/tmp", now: () => 1_700_000_000_000,
    git: (a: string[]) => { const k = a.join(" "); if (!(k in gitAnswers)) throw new Error("nope"); return gitAnswers[k]; },
    exists: (p: string) => p in fsState || Object.keys(fsState).some((k) => k.startsWith(p + "/")),
    readFile: (p: string) => fsState[p], mkdir: () => {}, writeFile: (p: string, c: string) => { fsState[p] = c; },
    rmrf: (p: string) => { removed.push(p); for (const k of Object.keys(fsState)) if (k.startsWith(p)) delete fsState[k]; },
    portInUse: async () => false, tcpReachable: async () => true, psList: () => [], dockerNames: () => [],
    fsState, removed, ...over,
  };
}
const run = (opts: object, deps: Deps) => runPreflight({ envFile: ".env.test.local", ports: [3100, 3101], ...opts }, deps);
const byName = (res: { results: { name: string; status: string; detail: string }[] }, n: string) => res.results.filter((x) => x.name === n);

describe("parallelSessionPreflight — 정상 경로", () => {
  it("로컬 스택·빈 포트·충돌 없음 → exit 0", async () => {
    const res = await run({}, makeDeps());
    expect(res.exitCode).toBe(0);
    expect(res.results.some((x: { status: string }) => x.status === STATUS.FAIL)).toBe(false);
  });
});

describe("fail-closed 판정", () => {
  it("Production URL → FAIL, 이후 DB 접속은 시도하지 않음(NOT_MEASURED)", async () => {
    let tcpCalls = 0;
    const deps = makeDeps({ tcpReachable: async () => { tcpCalls++; return true; } }, { "/w/.env.test.local": `NEXT_PUBLIC_SUPABASE_URL=https://${PROD}.supabase.co` });
    const res = await run({}, deps);
    expect(res.exitCode).toBe(1);
    expect(byName(res, "db.reachable")[0].status).toBe(STATUS.NOT_MEASURED);
    expect(tcpCalls).toBe(0);
  });
  it("공유 DEV ref → FAIL", () => {
    const r = checkTarget({ NEXT_PUBLIC_SUPABASE_URL: `https://${SHARED_DEV}.supabase.co` });
    expect(r.some((x: { name: string; status: string }) => x.name === "target.shared-dev" && x.status === STATUS.FAIL)).toBe(true);
  });
  it("Production 키(JWT ref 클레임)만 있어도 FAIL", () => {
    const jwt = `${Buffer.from("{}").toString("base64url")}.${Buffer.from(JSON.stringify({ ref: PROD })).toString("base64url")}.s`;
    const r = checkTarget({ NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54421", SUPABASE_SERVICE_ROLE_KEY: jwt });
    expect(r.some((x: { status: string }) => x.status === STATUS.FAIL)).toBe(true);
  });
  it("분류 불가한 호스팅 ref 는 --allow-ref 없으면 FAIL, 허용하면 PASS", () => {
    const url = "https://abcdefghij0123456789.supabase.co";
    expect(checkTarget({ NEXT_PUBLIC_SUPABASE_URL: url })[0].status).toBe(STATUS.FAIL);
    expect(checkTarget({ NEXT_PUBLIC_SUPABASE_URL: url }, ({ allowRefs: ["abcdefghij0123456789"] } as { allowRefs: never[] }))[0].status).toBe(STATUS.PASS);
  });
  it("URL 비어 있음·해석 불가 → FAIL", () => {
    expect(checkTarget({})[0].status).toBe(STATUS.FAIL);
    expect(checkTarget({ NEXT_PUBLIC_SUPABASE_URL: "%%%" }).every((x: { status: string }) => x.status === STATUS.FAIL)).toBe(true);
  });
  it("env 파일 없음 → FAIL, 대상 점검은 건너뜀", async () => {
    const deps = makeDeps(); delete (deps.fsState as Record<string, string>)["/w/.env.test.local"];
    const res = await run({}, deps);
    expect(res.exitCode).toBe(1);
    expect(byName(res, "env.file")[0].status).toBe(STATUS.FAIL);
    expect(byName(res, "db.reachable")[0].status).toBe(STATUS.NOT_MEASURED);
  });
  it("포트 사용 중 → FAIL(종료 시도 없음)", async () => {
    const res = await run({}, makeDeps({ portInUse: async (p: number) => p === 3101 }));
    expect(res.exitCode).toBe(1);
    expect(byName(res, "port.3101")[0].status).toBe(STATUS.FAIL);
    expect(byName(res, "port.3100")[0].status).toBe(STATUS.PASS);
  });
  it("고정 이름 컨테이너 존재 → FAIL(삭제 시도 없음)", async () => {
    const res = await run({}, makeDeps({ dockerNames: () => ["qa-rls-pg", "other"] }));
    expect(res.exitCode).toBe(1);
    expect(byName(res, "docker.containers")[0].detail).toContain("qa-rls-pg");
  });
  it("docker 없음: 기본은 WARN(exit 0), --require-docker 면 NOT_MEASURED(exit 2)", async () => {
    const deps = () => makeDeps({ dockerNames: () => { throw new Error("no docker"); } });
    expect((await run({}, deps())).exitCode).toBe(0);
    expect((await run({ requireDocker: true }, deps())).exitCode).toBe(2);
  });
  it("DB 접속 불가 → FAIL, 접속 확인 중 예외 → exit 2", async () => {
    expect((await run({}, makeDeps({ tcpReachable: async () => false }))).exitCode).toBe(1);
    expect((await run({}, makeDeps({ tcpReachable: async () => { throw new Error("x"); } }))).exitCode).toBe(2);
  });
  it("git 을 읽을 수 없으면 NOT_MEASURED → exit 2", async () => {
    const res = await run({}, makeDeps({ git: () => { throw new Error("x"); } }));
    expect(res.exitCode).toBe(2);
  });
  it("main 브랜치·detached HEAD → FAIL", () => {
    const base = makeDeps();
    for (const b of ["main", "HEAD"]) {
      const d = { ...base, git: (a: string[]) => (a.join(" ") === "rev-parse --abbrev-ref HEAD" ? b : (base.git as (a: string[]) => string)(a)) };
      expect(checkGit(d).find((x: { name: string }) => x.name === "git.branch")!.status).toBe(STATUS.FAIL);
    }
  });
  it("주 체크아웃·미커밋 변경·뒤처짐은 WARN, --strict 이면 exit 1", async () => {
    const base = makeDeps();
    const d = { ...base, git: (a: string[]) => { const k = a.join(" "); if (k === "rev-parse --absolute-git-dir") return "/w/.git"; if (k === "rev-parse --git-common-dir") return ".git"; if (k === "status --porcelain") return " M a.ts"; if (k.startsWith("rev-list")) return "2\t0"; return (base.git as (a: string[]) => string)(a); } };
    const loose = await run({}, d), strict = await run({ strict: true }, d);
    expect(loose.exitCode).toBe(0);
    expect(strict.exitCode).toBe(1);
    expect(loose.results.filter((x: { status: string }) => x.status === STATUS.WARN).length).toBeGreaterThanOrEqual(3);
  });
  it("남은 프로세스는 WARN 으로만 보고하고 자기 pid 는 제외한다", () => {
    const d = makeDeps({ psList: () => [{ pid: 100, command: "node vitest" }, { pid: 555, command: "node next dev" }] });
    const [x] = checkProcesses(d);
    expect(x.status).toBe(STATUS.WARN);
    expect(x.detail).toContain("pid 555");
    expect(x.detail).not.toContain("pid 100");
  });
});

describe("비밀 값 비출력", () => {
  it("env 값(키·URL 원문)이 결과·JSON 어디에도 나오지 않는다", async () => {
    const res = await run({}, makeDeps({}, { "/w/.env.test.local": `NEXT_PUBLIC_SUPABASE_URL=https://${PROD}.supabase.co\nSUPABASE_SERVICE_ROLE_KEY=${SECRET}` }));
    const text = JSON.stringify(res);
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain(`https://${PROD}.supabase.co`);
  });
  it("parseEnvText 는 주석·따옴표를 처리한다", () => {
    expect(parseEnvText("# c\nA=1\nexport B='x y'\n C = \"z\" \n")).toEqual({ A: "1", B: "x y", C: "z" });
  });
});

describe("포트·run-id 체계", () => {
  it("같은 run-id 는 같은 포트, 다른 run-id 는 (거의 항상) 다른 대역, 3100~3999 범위", () => {
    expect(derivePorts("a-1")).toEqual(derivePorts("a-1"));
    const bases = new Set(Array.from({ length: 40 }, (_, i) => derivePorts(`run-${i}`)[0]));
    expect(bases.size).toBeGreaterThan(25);
    for (const b of bases) { expect(b).toBeGreaterThanOrEqual(3100); expect(b).toBeLessThan(4000); }
  });
  it("고정 컨테이너 이름 목록은 저장소 스크립트가 실제 쓰는 이름을 포함한다", () => {
    expect(FIXED_CONTAINER_NAMES).toEqual(expect.arrayContaining(["qa-rls-pg", "qa-rls-rest", "qa-ui-pg", "qa-ui-rest"]));
  });
  it("parseArgs", () => {
    expect(parseArgs(["--run-id", "abc", "--ports", "3100,x,99999", "--allow-ref", "r1", "--strict", "--lease"])).toMatchObject({ runId: "abc", ports: [3100], allowRefs: ["r1"], strict: true, lease: true });
  });
});

describe("lease 정리 — 만든 임시 폴더만", () => {
  it("--lease 는 통과했을 때만 만들고, 실패하면 만들지 않는다", async () => {
    const ok = makeDeps(); const res = await run({ lease: true, runId: "run-abc" }, ok);
    expect(res.leaseDir).toBe("/tmp/mwhabit-qa-run-abc");
    const bad = makeDeps({ portInUse: async () => true }); const res2 = await run({ lease: true, runId: "run-abc" }, bad);
    expect(res2.leaseDir).toBeNull();
    expect(Object.keys(bad.fsState as object).some((k) => k.includes("mwhabit-qa-"))).toBe(false);
  });
  it("이미 있는 폴더는 덮어쓰지 않는다(run-id 충돌 → FAIL)", async () => {
    const d = makeDeps({}, { "/tmp/mwhabit-qa-run-abc/.lease.json": "{}" });
    expect((await run({ lease: true, runId: "run-abc" }, d)).exitCode).toBe(1);
  });
  it("cleanup: lease 표식이 있는 우리 폴더만 지우고, 그 외(표식 없음·다른 run·경로 이탈)는 거부", () => {
    const d = makeDeps();
    const dir = createLease(d as never, "run-1");
    expect(cleanupLease(d as never, dir, "run-2").removed).toBe(false);                       // 다른 run-id
    expect(cleanupLease(d as never, "/tmp/other", "run-1").removed).toBe(false);              // 이름 불일치
    expect(cleanupLease(d as never, "/home/u/mwhabit-qa-run-1", "run-1").removed).toBe(false); // tmpdir 밖
    (d.fsState as Record<string, string>)["/tmp/mwhabit-qa-run-9/x"] = "남의 파일";
    expect(cleanupLease(d as never, "/tmp/mwhabit-qa-run-9", "run-9").removed).toBe(false);   // 표식 없음
    expect(d.removed).toEqual([]);
    expect(cleanupLease(d as never, dir, "run-1").removed).toBe(true);
    expect(d.removed).toEqual([dir]);
  });
});

describe("checkContainers 단독", () => {
  it("충돌 없음 → PASS", () => expect(checkContainers(makeDeps({ dockerNames: () => ["x"] }))[0].status).toBe(STATUS.PASS));
});
