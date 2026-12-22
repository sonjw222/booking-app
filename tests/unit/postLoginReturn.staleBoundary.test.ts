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
  it("저장 시각이 비정상(숫자 아님·먼 미래)이면 복귀하지 않는다", () => {
    store.post_login_next = "/mypage"; store.post_login_next_at = "abc";
    expect(consumePostLoginNext()).toBeNull();
    store.post_login_next = "/mypage"; store.post_login_next_at = String(Date.now() + 10 * 60_000);
    expect(consumePostLoginNext()).toBeNull();
  });
  it("저장 시각이 없는 레거시 값도 1회 복귀는 허용(외부 URL 이면 여전히 차단)", () => {
    store.post_login_next = "/mypage";
    expect(consumePostLoginNext()).toBe("/mypage");
    store.post_login_next = "https://evil.com";
    expect(consumePostLoginNext()).toBeNull();
  });
  it("시각 저장만 실패해도 복귀 경로는 저장된다", () => {
    const orig = (globalThis as unknown as { sessionStorage: { setItem: (k: string, v: string) => void } }).sessionStorage.setItem;
    (globalThis as unknown as { sessionStorage: { setItem: (k: string, v: string) => void } }).sessionStorage.setItem = (k, v) => { if (k === "post_login_next_at") boom(); orig(k, v); };
    stashPostLoginNext("/mypage");
    expect(consumePostLoginNext()).toBe("/mypage");
  });
});
