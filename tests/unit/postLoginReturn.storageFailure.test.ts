/*
  Issue #296 PR-1 — sessionStorage 쓰기/읽기/삭제가 예외를 던져도 lib/postLoginReturn.ts 가 던지지 않고,
  복귀 경로 없이(null) 안전하게 진행하며, 이전에 저장된 경로를 잘못 재사용하지 않고, 외부 URL 은 어떤 경우에도 반환하지 않는다.
  한계: 브라우저 재시작·모듈 재초기화(페이지 완전 새로고침) 상황은 단위 테스트로 재현하지 못한다 — 모듈 메모리 표시(stashFailed)는 새 로드에서 사라진다.
*/
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { consumePostLoginNext, stashPostLoginNext } from "../../lib/postLoginReturn";

type G = { sessionStorage?: unknown };
const store: Record<string, string> = {};
const fail = { set: false, get: false, remove: false };
const boom = () => { throw new DOMException("denied", "SecurityError"); };

beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  fail.set = fail.get = fail.remove = false;
  (globalThis as unknown as G).sessionStorage = {
    getItem: (k: string) => { if (fail.get) boom(); return store[k] ?? null; },
    setItem: (k: string, v: string) => { if (fail.set) boom(); store[k] = v; },
    removeItem: (k: string) => { if (fail.remove) boom(); delete store[k]; },
  };
  consumePostLoginNext(); // 모듈 상태 초기화
});
afterEach(() => { delete (globalThis as unknown as G).sessionStorage; });

describe("정상 저장소", () => {
  it("저장 → 1회 소비", () => {
    stashPostLoginNext("/reservation");
    expect(consumePostLoginNext()).toBe("/reservation");
    expect(consumePostLoginNext()).toBeNull();
  });
  it("저장소 복구 뒤 정상 복귀(실패 후 다음 진입에서 저장되면 그 경로 반환)", () => {
    fail.set = true; stashPostLoginNext("/mypage"); fail.set = false;
    expect(consumePostLoginNext()).toBeNull();   // 실패했던 진입
    stashPostLoginNext("/reservation");          // 복구 후 재진입
    expect(consumePostLoginNext()).toBe("/reservation");
  });
});

describe("저장소 실패 — 던지지 않고 값도 반환하지 않는다", () => {
  it("setItem 실패: stash 가 던지지 않고 consume 은 null", () => {
    fail.set = true;
    expect(() => stashPostLoginNext("/mypage")).not.toThrow();
    expect(consumePostLoginNext()).toBeNull();
  });
  it("getItem 실패 → null", () => {
    store.post_login_next = "/mypage"; fail.get = true;
    expect(() => consumePostLoginNext()).not.toThrow();
    expect(consumePostLoginNext()).toBeNull();
  });
  it("removeItem 실패 → 읽은 경로를 반환하지 않고 null", () => {
    store.post_login_next = "/mypage"; fail.remove = true;
    expect(consumePostLoginNext()).toBeNull();
  });
  it("이전 경로(/mypage) 존재 + 새 경로(/reservation) setItem 실패 → 과거 경로로 이동하지 않음", () => {
    store.post_login_next = "/mypage"; fail.set = true;
    stashPostLoginNext("/reservation");
    fail.set = false;                           // 읽기·삭제는 정상
    expect(consumePostLoginNext()).toBeNull();
    expect(store.post_login_next).toBeUndefined(); // 이전 값도 정리됨
  });
  it("이전 경로 존재 + setItem·removeItem 모두 실패 → 과거 경로로 이동하지 않음(안전한 폴백)", () => {
    store.post_login_next = "/mypage"; fail.set = true; fail.remove = true;
    expect(() => stashPostLoginNext("/reservation")).not.toThrow();
    fail.set = false; fail.remove = false;
    expect(consumePostLoginNext()).toBeNull();
  });
  it("setItem·removeItem 모두 실패한 채 consume 해도 null", () => {
    store.post_login_next = "/mypage"; fail.set = true; fail.remove = true;
    stashPostLoginNext("/reservation");
    expect(consumePostLoginNext()).toBeNull();
  });
});

describe("허용 경로 검증 유지", () => {
  it("저장소에 외부 URL·인코딩 변형이 들어 있어도 반환하지 않는다", () => {
    for (const v of ["https://evil.com", "//evil.com", "/%2F%2Fevil.com", "/\\evil.com"]) {
      store.post_login_next = v;
      expect(consumePostLoginNext()).toBeNull();
    }
  });
  it("외부 URL·잘못된 경로는 저장하지 않는다", () => {
    for (const v of ["https://evil.com", "//evil.com", "mypage", "/%2F%2Fevil.com"]) {
      stashPostLoginNext(v);
      expect(consumePostLoginNext()).toBeNull();
    }
  });
});
