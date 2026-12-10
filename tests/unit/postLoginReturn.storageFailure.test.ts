/*
  Issue #296 PR-1 — sessionStorage 쓰기/읽기가 예외를 던져도 lib/postLoginReturn.ts 가 던지지 않고,
  복귀 경로 없이(null) 안전하게 진행하며, 외부 URL 은 여전히 어떤 경우에도 반환되지 않는다.
*/
import { afterEach, describe, expect, it } from "vitest";
import { consumePostLoginNext, stashPostLoginNext } from "../../lib/postLoginReturn";

type G = { sessionStorage?: unknown };
const install = (o: { set?: boolean; get?: boolean; remove?: boolean }, seed?: string) => {
  const store: Record<string, string> = seed ? { post_login_next: seed } : {};
  const boom = () => { throw new DOMException("denied", "SecurityError"); };
  (globalThis as unknown as G).sessionStorage = {
    getItem: o.get ? boom : (k: string) => store[k] ?? null,
    setItem: o.set ? boom : (k: string, v: string) => { store[k] = v; },
    removeItem: o.remove ? boom : (k: string) => { delete store[k]; },
  };
};
afterEach(() => { delete (globalThis as unknown as G).sessionStorage; });

describe("저장소 실패에도 던지지 않는다", () => {
  it("쓰기 실패: stash 가 던지지 않고 consume 은 null", () => {
    install({ set: true });
    expect(() => stashPostLoginNext("/mypage")).not.toThrow();
    expect(consumePostLoginNext()).toBeNull();
  });
  it("읽기 실패: consume 이 던지지 않고 null", () => {
    install({ get: true }, "/mypage");
    expect(() => consumePostLoginNext()).not.toThrow();
    expect(consumePostLoginNext()).toBeNull();
  });
  it("삭제 실패: 던지지 않고 null(이동 안 함)", () => {
    install({ remove: true }, "/mypage");
    expect(() => consumePostLoginNext()).not.toThrow();
  });
  it("저장소에 외부 URL 이 들어 있어도(읽기 정상) 반환하지 않는다", () => {
    install({}, "https://evil.com");
    expect(consumePostLoginNext()).toBeNull();
    install({}, "/%2F%2Fevil.com");
    expect(consumePostLoginNext()).toBeNull();
  });
  it("정상 저장소는 기존과 동일(저장→1회 소비)", () => {
    install({});
    stashPostLoginNext("/reservation");
    expect(consumePostLoginNext()).toBe("/reservation");
    expect(consumePostLoginNext()).toBeNull();
  });
});
