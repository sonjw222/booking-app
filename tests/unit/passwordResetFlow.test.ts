import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { submitPasswordReset, RESET_LINK_EXPIRED_MESSAGE } from "../../lib/passwordResetFlow";
import { LOGIN_STORAGE_ERROR_MESSAGE, PASSWORD_RESET_SIGNOUT_FAILED_MESSAGE } from "../../lib/authStorageError";

const ok = () => ({ error: null });
const sec = () => Object.assign(new Error("denied"), { name: "SecurityError" });
const mk = (over: Partial<{ updateUser: (p: string) => Promise<{ error: { message?: string } | null }>; signOut: () => Promise<boolean> }> = {}) => {
  const updateUser = vi.fn(over.updateUser ?? (async () => ok()));
  const signOut = vi.fn(over.signOut ?? (async () => true));
  return { deps: { updateUser, signOut }, updateUser, signOut };
};

describe("submitPasswordReset", () => {
  it("정상: 변경 → 로그아웃 확인 → done (각 1회, 순서 보장)", async () => {
    const order: string[] = [];
    const { deps } = mk({ updateUser: async () => { order.push("update"); return ok(); }, signOut: async () => { order.push("signOut"); return true; } });
    expect(await submitPasswordReset(deps, "newpass1", false)).toEqual({ kind: "done" });
    expect(order).toEqual(["update", "signOut"]);
  });
  it("updateUser 예외(저장소) → 안내문, 변경·로그아웃 미완료", async () => {
    const { deps, signOut } = mk({ updateUser: async () => { throw sec(); } });
    expect(await submitPasswordReset(deps, "newpass1", false)).toEqual({ kind: "error", text: LOGIN_STORAGE_ERROR_MESSAGE });
    expect(signOut).not.toHaveBeenCalled();
  });
  it("updateUser 예외(네트워크) → 한국어 안전 문구, SDK 원문 미노출", async () => {
    const { deps } = mk({ updateUser: async () => { throw new TypeError("Failed to fetch https://x.supabase.co/auth/v1/user"); } });
    const r = await submitPasswordReset(deps, "newpass1", false);
    expect(r.kind).toBe("error");
    expect((r as { text: string }).text).not.toMatch(/supabase|fetch|http/i);
  });
  it("세션 만료/링크 사용됨 → 링크 만료 안내", async () => {
    const { deps } = mk({ updateUser: async () => ({ error: { message: "Auth session missing!" } }) });
    expect(await submitPasswordReset(deps, "newpass1", false)).toEqual({ kind: "error", text: RESET_LINK_EXPIRED_MESSAGE });
  });
  it("영문 SDK 오류 원문(예: JWT/내부 코드)은 화면에 싣지 않는다", async () => {
    const { deps } = mk({ updateUser: async () => ({ error: { message: "AuthApiError: invalid claim: missing sub claim (code=bad_jwt)" } }) });
    const r = await submitPasswordReset(deps, "newpass1", false);
    expect((r as { text: string }).text).not.toMatch(/AuthApiError|claim|bad_jwt/i);
  });
  it("변경 성공 + 로그아웃 실패 → changed_signout_failed, 재시도는 updateUser 없이 로그아웃만", async () => {
    let n = 0;
    const { deps, updateUser, signOut } = mk({ signOut: async () => (++n > 1) });
    expect(await submitPasswordReset(deps, "newpass1", false)).toEqual({ kind: "changed_signout_failed", text: PASSWORD_RESET_SIGNOUT_FAILED_MESSAGE });
    expect(await submitPasswordReset(deps, "newpass1", true)).toEqual({ kind: "done" });
    expect(updateUser).toHaveBeenCalledTimes(1);
    expect(signOut).toHaveBeenCalledTimes(2);
  });
  it("signOut 가 예외를 던져도 done 으로 넘어가지 않는다", async () => {
    const { deps } = mk({ signOut: async () => { throw sec(); } });
    expect((await submitPasswordReset(deps, "newpass1", false)).kind).toBe("changed_signout_failed");
  });
});

describe("page 계약", () => {
  const s = readFileSync("app/reset-password/confirm/page.tsx", "utf8");
  it("동기 중복 방지 ref 와 finally 로딩 해제", () => {
    expect(s).toMatch(/if \(inflightRef\.current\) return;/);
    expect(s).toMatch(/finally \{\s*inflightRef\.current = false;\s*setLoading\(false\);/);
  });
  it("로딩 해제는 흐름(변경+로그아웃 확인) 전체가 끝난 뒤 한 곳에서만", () => {
    expect((s.match(/setLoading\(false\)/g) || []).length).toBe(1);
  });
  it("Enter·버튼 모두 같은 submit(중복 가드 공유)", () => {
    expect(s).toMatch(/onKeyDown=\{\(e\) => e\.key === "Enter" && submit\(\)\}/);
    expect(s).toMatch(/onClick=\{submit\} disabled=\{loading\}/);
  });
});
