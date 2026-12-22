/*
  플랫폼 관리자 확인기 — 계정 전환·로그아웃·지연·실패·재확인에서 이전 계정의 결과를 재사용하지 않고, 확인 중·실패는 false(fail-closed).
  (브라우저 새로고침 = 새 확인기 인스턴스이므로 캐시가 없다는 점은 마지막 케이스로 확인)
*/
import { describe, expect, it } from "vitest";
import { createPlatformAdminChecker } from "../../lib/platformAdminCheck";

const defer = <T,>() => { let resolve!: (v: T) => void; let reject!: (e: unknown) => void; const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; }); return { promise, resolve, reject }; };
function setup(initial: { id: string | null; admins: Record<string, boolean> }) {
  const state = { id: initial.id, admins: { ...initial.admins }, fetches: [] as string[], fail: false, delay: null as Promise<void> | null };
  const checker = createPlatformAdminChecker({
    getAccountId: async () => state.id,
    fetchIsPlatformAdmin: async (id) => { state.fetches.push(id); if (state.delay) await state.delay; if (state.fail) throw new Error("boom"); return state.admins[id] === true; },
  });
  return { state, checker };
}

describe("createPlatformAdminChecker", () => {
  it("1·2 일반 관리자 → 플랫폼 관리자 전환: 전환 후 새 계정으로 다시 확인한다", async () => {
    const { state, checker } = setup({ id: "A", admins: { A: false, B: true } });
    expect(await checker.check()).toBe(false);
    state.id = "B"; checker.invalidate();
    expect(await checker.check()).toBe(true);
    expect(state.fetches).toEqual(["A", "B"]);
  });
  it("3 플랫폼 관리자 → 일반 관리자 전환: 이전 true 를 재사용하지 않는다(같은 문서 안)", async () => {
    const { state, checker } = setup({ id: "B", admins: { A: false, B: true } });
    expect(await checker.check()).toBe(true);
    state.id = "A"; checker.invalidate();
    expect(await checker.check()).toBe(false);
  });
  it("계정 id 가 바뀌었는데 무효화 알림이 늦어도 캐시 키가 계정 id 라 이전 결과를 쓰지 않는다", async () => {
    const { state, checker } = setup({ id: "B", admins: { A: false, B: true } });
    expect(await checker.check()).toBe(true);
    state.id = "A";
    expect(await checker.check()).toBe(false);
  });
  it("4 로그아웃: 계정 없음 → false, 서버 조회 없음", async () => {
    const { state, checker } = setup({ id: "B", admins: { B: true } });
    expect(await checker.check()).toBe(true);
    state.id = null; checker.invalidate(); state.fetches.length = 0;
    expect(await checker.check()).toBe(false);
    expect(state.fetches).toEqual([]);
  });
  it("6 판정 지연: 응답 전에는 값이 없고(호출부는 null=숨김), 응답 후 반영", async () => {
    const { state, checker } = setup({ id: "B", admins: { B: true } });
    const gate = defer<void>(); state.delay = gate.promise;
    let settled = false; const p = checker.check().then((v) => { settled = true; return v; });
    await Promise.resolve(); expect(settled).toBe(false);
    gate.resolve(); expect(await p).toBe(true);
  });
  it("7 판정 실패: false(fail-closed), 캐시하지 않고 다음 확인 때 재시도", async () => {
    const { state, checker } = setup({ id: "B", admins: { B: true } });
    state.fail = true; expect(await checker.check()).toBe(false);
    state.fail = false; expect(await checker.check()).toBe(true);
    expect(state.fetches).toEqual(["B", "B"]);
  });
  it("8 계정 A 의 늦은 응답은 계정 B 화면에 반영되지 않는다(null 로 버려짐)", async () => {
    const { state, checker } = setup({ id: "A", admins: { A: true, B: false } });
    const gate = defer<void>(); state.delay = gate.promise;
    const late = checker.check();                  // A 의 확인이 서버 응답을 기다리는 중
    await Promise.resolve();
    state.id = "B"; checker.invalidate(); state.delay = null;
    expect(await checker.check()).toBe(false);     // B 는 일반 관리자
    gate.resolve();
    expect(await late).toBeNull();                 // A 의 늦은 true 는 버려진다
  });
  it("8-b 계정 확인(getAccountId) 중 계정이 바뀐 경우도 버린다", async () => {
    const gate = defer<string | null>();
    const checker = createPlatformAdminChecker({ getAccountId: () => gate.promise, fetchIsPlatformAdmin: async () => true });
    const p = checker.check(); checker.invalidate(); gate.resolve("A");
    expect(await p).toBeNull();
  });
  it("9·10 새로고침(새 인스턴스)·같은 탭 재로그인: 캐시 없이 다시 확인한다", async () => {
    const a = setup({ id: "B", admins: { B: true } });
    expect(await a.checker.check()).toBe(true);
    const b = setup({ id: "B", admins: { B: false } });   // 새로고침 후 권한이 회수된 경우
    expect(await b.checker.check()).toBe(false);
    a.checker.invalidate(); a.state.admins.B = false;       // 재로그인(인증 이벤트)
    expect(await a.checker.check()).toBe(false);
  });
});
