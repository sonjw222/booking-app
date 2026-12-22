/*
  Issue #296 PR-2c — 로그인 복귀 경로의 경계: 과거에 저장된 next 가 이번 로그인에 재사용되지 않는다.
  - next 가 없거나 허용되지 않은 값(외부 URL 등)인 진입은 이전 저장값을 정리한다.
  - 저장 시각이 TTL(30분)을 넘었거나 비정상이면 소비하지 않는다(페이지 완전 새로고침으로 모듈 메모리 표시가 사라진 경우 대비).
  - 정리(삭제)가 실패하면 이번 진입에서는 이전 값을 쓰지 않는다.
  sanitizeNextPath 허용 규칙·세션 저장소 어댑터는 변경하지 않는다.
*/
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST_LOGIN_NEXT_TTL_MS, consumePostLoginNext, stashPostLoginNext } from "../../lib/postLoginReturn";

const store: Record<string, string> = {};
const fail = { set: false, get: false, remove: false };
const boom = () => { throw new DOMException("denied", "SecurityError"); };

beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  fail.set = fail.get = fail.remove = false;
  (globalThis as unknown as { sessionStorage: unknown }).sessionStorage = {
    getItem: (k: string) => { if (fail.get) boom(); return store[k] ?? null; },
    setItem: (k: string, v: string) => { if (fail.set) boom(); store[k] = v; },
    removeItem: (k: string) => { if (fail.remove) boom(); delete store[k]; },
  };
  consumePostLoginNext();
});
afterEach(() => { vi.useRealTimers(); delete (globalThis as unknown as { sessionStorage?: unknown }).sessionStorage; });

describe("과거 next 재사용 방지", () => {
  it("/login?next=/mypage 정상 복귀", () => {
    stashPostLoginNext("/mypage");
    expect(consumePostLoginNext()).toBe("/mypage");
  });
  it("이전 /mypage 가 남은 뒤 next 없이 /login 진입 → 이전 값 정리, 복귀 없음", () => {
    stashPostLoginNext("/mypage");
    stashPostLoginNext(null);
    expect(store.post_login_next).toBeUndefined();
    expect(consumePostLoginNext()).toBeNull();
  });
  it.each(["https://evil.com", "//evil.com", "/\\evil.com", "/%2F%2Fevil.com", "javascript:alert(1)", ""])(
    "이전 /mypage 가 남은 뒤 허용되지 않은 next(%s) 진입 → 이전 값도 지워지고 복귀 없음", (bad) => {
      stashPostLoginNext("/mypage");
      stashPostLoginNext(bad);
      expect(store.post_login_next).toBeUndefined();
      expect(consumePostLoginNext()).toBeNull();
    });
  it("이전 값 정리(삭제) 실패 + 이번 진입에 next 없음 → 이전 값을 소비하지 않는다", () => {
    stashPostLoginNext("/mypage");
    fail.remove = true;
    expect(() => stashPostLoginNext(null)).not.toThrow();
    fail.remove = false;
    expect(consumePostLoginNext()).toBeNull();
  });
  it("새 next 저장 실패 → 이전 값 정리, 복귀 없음(기존 동작 유지)", () => {
    stashPostLoginNext("/mypage");
    fail.set = true;
    expect(() => stashPostLoginNext("/reservation")).not.toThrow();
    fail.set = false;
    expect(consumePostLoginNext()).toBeNull();
  });
});

describe("TTL — 새로고침으로 표시가 사라진 오래된 값", () => {
  it("TTL 이내면 복귀", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-22T10:00:00Z"));
    stashPostLoginNext("/checkout?center=a&product=b");
    vi.setSystemTime(new Date(Date.now() + POST_LOGIN_NEXT_TTL_MS - 1000));
    expect(consumePostLoginNext()).toBe("/checkout?center=a&product=b");
  });
  it("TTL 초과면 복귀하지 않고 값은 삭제된다", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-22T10:00:00Z"));
    stashPostLoginNext("/mypage");
    vi.setSystemTime(new Date(Date.now() + POST_LOGIN_NEXT_TTL_MS + 1000));
    expect(consumePostLoginNext()).toBeNull();
    expect(store.post_login_next).toBeUndefined();
  });
  const rec = (o: unknown) => JSON.stringify(o);
  it("호환 정책: 예전 형식(시각 없는 평문 경로)은 신뢰하지 않고 지운 뒤 홈(null)", () => {
    store.post_login_next = "/mypage";
    expect(consumePostLoginNext()).toBeNull();
    expect(store.post_login_next).toBeUndefined();
    store.post_login_next = "https://evil.com";
    expect(consumePostLoginNext()).toBeNull();
  });
  it("레코드 한 개로 저장된다(별도 시각 키 없음)", () => {
    stashPostLoginNext("/mypage");
    expect(Object.keys(store)).toEqual(["post_login_next"]);
    expect(JSON.parse(store.post_login_next)).toMatchObject({ v: 1, p: "/mypage" });
  });
  it.each([
    ["시각 누락", { v: 1, p: "/mypage" }],
    ["시각 문자열", { v: 1, p: "/mypage", t: "123" }],
    ["시각 NaN(null)", { v: 1, p: "/mypage", t: null }],
    ["버전 불일치", { v: 2, p: "/mypage", t: Date.now() }],
    ["경로 누락", { v: 1, t: Date.now() }],
    ["외부 URL 경로", { v: 1, p: "https://evil.com", t: Date.now() }],
    ["만료", { v: 1, p: "/mypage", t: Date.now() - POST_LOGIN_NEXT_TTL_MS - 1 }],
    ["먼 미래", { v: 1, p: "/mypage", t: Date.now() + 10 * 60_000 }],
  ])("비정상 레코드(%s) → 홈(null)이고 저장값은 지워진다", (_n, o) => {
    store.post_login_next = rec(o);
    expect(consumePostLoginNext()).toBeNull();
    expect(store.post_login_next).toBeUndefined();
  });
  it("깨진 JSON → 홈(null)", () => { store.post_login_next = "{oops"; expect(consumePostLoginNext()).toBeNull(); });
  it("정상 레코드는 1회만 복귀", () => {
    stashPostLoginNext("/checkout?a=1");
    expect(consumePostLoginNext()).toBe("/checkout?a=1");
    expect(consumePostLoginNext()).toBeNull();
  });
  it("removeItem 이 예외 없이 조용히 무시되면 경로를 반환하지 않는다(1회성 보장 불가)", () => {
    stashPostLoginNext("/mypage");
    (globalThis as unknown as { sessionStorage: { removeItem: () => void } }).sessionStorage.removeItem = () => { /* 무시 */ };
    expect(consumePostLoginNext()).toBeNull();
  });
  it("새로고침(메모리 표시 소실) + 삭제 불가 환경에서도 만료된 이전 경로는 반환하지 않는다", () => {
    store.post_login_next = rec({ v: 1, p: "/mypage", t: Date.now() - POST_LOGIN_NEXT_TTL_MS - 1 });
    fail.remove = true;
    stashPostLoginNext(null);               // 삭제 실패 → stashFailed
    fail.remove = false;
    expect(consumePostLoginNext()).toBeNull();
  });
  // 잔여 위험(해결로 보고하지 않음): 삭제가 불가능한 상태에서 완전 새로고침(모듈 메모리 표시 소실) 후 저장소가 복구되면,
  // TTL(30분) 이내의 "이전에 정상 저장된" 경로는 다시 반환될 수 있다. 저장소를 믿을 수 없는 한 기술적으로 완전 차단 불가.
  it("[잔여 위험 문서화] 삭제 불가 + 새로고침 + 복구 + TTL 이내의 이전 경로는 반환될 수 있다", () => {
    stashPostLoginNext("/mypage");
    fail.remove = true;
    stashPostLoginNext(null);               // 정리 실패 → 메모리 표시(stashFailed)
    fail.remove = false;
    vi.resetModules();                      // 새로고침으로 모듈 메모리 소실을 모사
    return import("../../lib/postLoginReturn").then((m) => { expect(m.consumePostLoginNext()).toBe("/mypage"); });
  });
});
