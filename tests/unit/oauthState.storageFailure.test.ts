/*
  Issue #296 PR-3 — 카카오·네이버 OAuth state 저장 실패 처리(fail-closed) 동작 테스트.
  실제 외부 OAuth 는 호출하지 않는다(window.location 은 모의 객체, 이동은 href 대입 여부로만 확인).
*/
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startKakaoLogin, KAKAO_OAUTH_STATE_KEY } from "../../lib/kakaoAuth";
import { startNaverLogin, NAVER_OAUTH_STATE_KEY } from "../../lib/naverAuth";
import { consumeOAuthState, issueOAuthState } from "../../lib/oauthState";

type Mode = { set?: "quota" | "security" | "silent"; get?: boolean; remove?: boolean };
let store: Record<string, string>;
let mode: Mode & { removeSilent?: boolean };
let loc: { origin: string; href: string };
const g = globalThis as unknown as Record<string, unknown>;
const saved: Record<string, unknown> = {};

function domErr(name: string): Error { const e = new Error(name); e.name = name; return e; }

beforeEach(() => {
  store = {}; mode = {}; loc = { origin: "https://mwhabit.com", href: "https://mwhabit.com/login" };
  for (const k of ["sessionStorage", "window"]) saved[k] = g[k];
  g.sessionStorage = {
    getItem: (k: string) => { if (mode.get) throw domErr("SecurityError"); return store[k] ?? null; },
    setItem: (k: string, v: string) => {
      if (mode.set === "quota") throw domErr("QuotaExceededError");
      if (mode.set === "security") throw domErr("SecurityError");
      if (mode.set === "silent") return;                      // 예외 없이 저장되지 않는 환경
      store[k] = v;
    },
    removeItem: (k: string) => { if (mode.remove) throw domErr("SecurityError"); if (mode.removeSilent) return; delete store[k]; },
  };
  g.window = { location: loc };
});
afterEach(() => { for (const k of Object.keys(saved)) g[k] = saved[k]; });

describe.each([
  ["카카오", startKakaoLogin, KAKAO_OAUTH_STATE_KEY, "https://kauth.kakao.com/oauth/authorize"],
  ["네이버", startNaverLogin, NAVER_OAUTH_STATE_KEY, "https://nid.naver.com/oauth2.0/authorize"],
] as const)("%s 로그인 시작", (_n, start, key, authorizeUrl) => {
  it("정상: state 저장 후 authorize URL 로 이동하고 URL 의 state 가 저장값과 같다", () => {
    expect(start("client-id")).toBe(true);
    const u = new URL(loc.href);
    expect(`${u.origin}${u.pathname}`).toBe(authorizeUrl);
    expect(u.searchParams.get("state")).toBe(store[key]);
    expect(store[key]).toMatch(/^[0-9a-f-]{36}$/);
  });
  it.each([["quota"], ["security"], ["silent"]] as const)("저장 실패(%s): false 반환, 외부 이동 0건, 남은 state 없음", (kind) => {
    mode.set = kind;
    expect(start("client-id")).toBe(false);
    expect(loc.href).toBe("https://mwhabit.com/login");      // 외부로 이동하지 않음
    expect(store[key]).toBeUndefined();
  });
  it("sessionStorage 읽기 불가: false, 이동 0건", () => {
    mode.get = true;
    expect(start("client-id")).toBe(false);
    expect(loc.href).toBe("https://mwhabit.com/login");
  });
  it("재시도: 저장소가 복구되면 같은 호출이 정상 진행된다(고착 없음)", () => {
    mode.set = "quota";
    expect(start("client-id")).toBe(false);
    mode = {};
    expect(start("client-id")).toBe(true);
    expect(loc.href).toContain(authorizeUrl);
  });
  it("중복 호출마다 새 state 가 발급된다(재사용 없음)", () => {
    start("client-id"); const a = store[key];
    loc.href = "https://mwhabit.com/login";
    start("client-id"); const b = store[key];
    expect(a).not.toBe(b);
  });
});

describe("issueOAuthState / consumeOAuthState — CSRF fail-closed", () => {
  it("crypto.randomUUID 사용 불가: null(인증 시작 안 함)", () => {
    const orig = Object.getOwnPropertyDescriptor(globalThis, "crypto");
    Object.defineProperty(globalThis, "crypto", { value: {}, configurable: true });
    try { expect(issueOAuthState("k")).toBeNull(); }
    finally { if (orig) Object.defineProperty(globalThis, "crypto", orig); }
  });
  it("정상 소비: 저장값을 돌려주고 삭제한다(1회성)", () => {
    const s = issueOAuthState("k");
    expect(consumeOAuthState("k")).toBe(s);
    expect(consumeOAuthState("k")).toBeNull();
  });
  it("state 누락: null", () => { expect(consumeOAuthState("none")).toBeNull(); });
  it("읽기 실패: null(거부)", () => { store.k = "x"; mode.get = true; expect(consumeOAuthState("k")).toBeNull(); });
  it("삭제 실패: 1회성을 보장할 수 없으므로 null(거부)", () => { store.k = "x"; mode.remove = true; expect(consumeOAuthState("k")).toBeNull(); });
  it("removeItem 이 예외 없이 조용히 무시되면(삭제 확인 실패) 저장값이 남아 있어도 null(거부)", () => {
    store.k = "x"; mode.removeSilent = true;
    expect(consumeOAuthState("k")).toBeNull();
  });
  it("삭제 후 읽기 실패: null(거부)", () => {
    store.k = "x"; let reads = 0;
    const ss = (globalThis as unknown as { sessionStorage: { getItem: (k: string) => string | null } }).sessionStorage;
    const orig = ss.getItem; ss.getItem = (k) => { if (++reads >= 2) throw domErr("SecurityError"); return orig(k); };
    expect(consumeOAuthState("k")).toBeNull();
  });
  it("반복 콜백·이미 소비된 state 재사용: 두 번째부터 null → 인증(Edge Function 호출) 없음", () => {
    const saved = issueOAuthState("k");
    const reject = (state: string | null, s: string | null) => !state || !s || state !== s;
    expect(reject(saved, consumeOAuthState("k"))).toBe(false);
    for (let i = 0; i < 3; i++) expect(reject(saved, consumeOAuthState("k"))).toBe(true);
  });
  it("불일치 판정 재현: 콜백 조건(!code||!state||!saved||state!==saved)은 위조 state 를 거부한다", () => {
    const saved = issueOAuthState("k");
    const reject = (code: string | null, state: string | null, s: string | null) => !code || !state || !s || state !== s;
    expect(reject("c", saved, consumeOAuthState("k"))).toBe(false);          // 정상
    issueOAuthState("k");
    expect(reject("c", "forged", consumeOAuthState("k"))).toBe(true);         // 불일치
    expect(reject("c", null, "x")).toBe(true);                                // URL state 누락
    expect(reject("c", "x", consumeOAuthState("k"))).toBe(true);              // 저장 state 누락
    expect(reject(null, "x", "x")).toBe(true);                                // code 누락
  });
});
