/*
  Issue #296 PR-3 — 로그인 화면·콜백의 OAuth 저장 실패 처리 구조 고정(소스 계약).
  브라우저 동작(저장 실패 시 이동 0건·버튼 복구)은 scratchpad QA 스크립트와 oauthState.storageFailure.test.ts 가 검증한다.
*/
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(join(__dirname, "../..", f), "utf-8");
const page = read("app/login/page.tsx");

describe("app/login/page.tsx — 소셜 시작 실패 처리", () => {
  it.each(["startNaverLogin", "startKakaoLogin"])("%s 반환값이 false 면 로딩을 풀고 안내한다", (fn) => {
    const i = page.indexOf(`if (!${fn}(clientId))`);
    expect(i).toBeGreaterThan(-1);
    const body = page.slice(i, i + 400);
    expect(body).toContain("setSocialLoading(null)");
    expect(body).toContain("OAUTH_STATE_STORAGE_ERROR_MESSAGE");
  });
  it("CSRF state 를 URL·쿠키·메모리로 대체하지 않는다(login 화면에서 state 를 직접 만들지 않음)", () => {
    expect(page).not.toMatch(/randomUUID|document\.cookie|new URLSearchParams\([^)]*state/);
  });
  it("next 없는 일반 진입은 이전 복귀 경로를 정리하고, oauth_error 재진입은 유지한다", () => {
    expect(page).toContain('params.get("next") !== null || !params.get("oauth_error")');
  });
});

describe("콜백 — state 검증 유지(fail-closed)", () => {
  it.each(["app/login/kakao-callback/page.tsx", "app/login/naver-callback/page.tsx"])("%s", (f) => {
    const c = read(f);
    expect(c).toContain("consumeOAuthState(");
    expect(c).not.toContain("sessionStorage.getItem(");
    expect(c).toContain("!code || !state || !savedState || state !== savedState");
  });
});
