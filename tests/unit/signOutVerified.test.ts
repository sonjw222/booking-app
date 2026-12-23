import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
const { auth } = vi.hoisted(() => ({ auth: { signOut: vi.fn(), getSession: vi.fn() } }));
vi.mock("../../lib/supabaseClient", () => ({ supabase: { auth } }));
import { signOutVerified } from "../../lib/signOutVerified";

beforeEach(() => {
  auth.signOut.mockReset().mockResolvedValue({ error: null });
  auth.getSession.mockReset().mockResolvedValue({ data: { session: null }, error: null });
});
const sec = () => Object.assign(new Error("denied"), { name: "SecurityError" });

describe("signOutVerified", () => {
  it("정상 로그아웃 → true(세션 재조회 없음)", async () => { expect(await signOutVerified()).toBe(true); expect(auth.getSession).not.toHaveBeenCalled(); });
  it("signOut 예외라도 로컬 세션이 없으면 true", async () => { auth.signOut.mockRejectedValue(sec()); expect(await signOutVerified()).toBe(true); });
  it("signOut 예외 + 세션 남음 → false", async () => { auth.signOut.mockRejectedValue(sec()); auth.getSession.mockResolvedValue({ data: { session: { x: 1 } }, error: null }); expect(await signOutVerified()).toBe(false); });
  it("오류 반환 + 세션 읽기 실패 → 판단 불가이므로 false", async () => { auth.signOut.mockResolvedValue({ error: new Error("x") }); auth.getSession.mockRejectedValue(sec()); expect(await signOutVerified()).toBe(false); });
  it("getSession 이 오류를 돌려주면 false", async () => { auth.signOut.mockRejectedValue(sec()); auth.getSession.mockResolvedValue({ data: { session: null }, error: new Error("x") }); expect(await signOutVerified()).toBe(false); });
});

describe("호출부 계약(소스)", () => {
  const login = readFileSync("app/login/page.tsx", "utf8");
  it("회원가입: signOut 결과 확인 + 저장소 예외 catch", () => {
    expect(login).toMatch(/signOutVerified\(\)/);
    expect(login).toMatch(/SIGNUP_SIGNOUT_FAILED_MESSAGE/);
    expect(login).toMatch(/\} catch \(e\) \{\s*\n\s*\/\/ supabase-js 는 세션 저장/);
  });
  it("비밀번호 재설정 확인: 흐름은 submitPasswordReset 한 곳(변경+로그아웃 확인 완료까지 로딩 유지)", () => {
    const s = readFileSync("app/reset-password/confirm/page.tsx", "utf8");
    expect(s).toMatch(/submitPasswordReset\(/);
    expect(s).toMatch(/inflightRef/);
    expect(s).not.toMatch(/supabase\.auth\.signOut\(\)/);
    expect(s).not.toMatch(/\.message\s*\n?\s*\}\)/);   // SDK 오류 message 를 화면에 직접 싣지 않음
  });
  it("온보딩 취소: 로그아웃 성공 시에만 이동(직접 href 이동 제거)", () => {
    const s = readFileSync("app/components/SessionWatcher.tsx", "utf8");
    const fn = s.slice(s.indexOf("async function handleCancelOnboarding"), s.indexOf("async function handleMergeConfirm"));
    expect(fn).toMatch(/await logout\(\)/);
    expect(fn).not.toMatch(/window\.location\.href/);
  });
});
