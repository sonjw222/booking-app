import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
const { auth, functions } = vi.hoisted(() => ({ auth: { signOut: vi.fn(), getSession: vi.fn() }, functions: { invoke: vi.fn() } }));
vi.mock("../../lib/supabaseClient", () => ({ supabase: { auth, functions } }));
import { deactivateCurrentAccount, clearLocalSessionAfterDeletion, AccountDeletionError, WITHDRAW_UNKNOWN_MESSAGE } from "../../lib/accountDeletion";

const sec = () => Object.assign(new Error("denied"), { name: "SecurityError" });
beforeEach(() => {
  functions.invoke.mockReset().mockResolvedValue({ data: {}, error: null });
  auth.signOut.mockReset().mockResolvedValue({ error: null });
  auth.getSession.mockReset().mockResolvedValue({ data: { session: null }, error: null });
});

describe("deactivateCurrentAccount", () => {
  it("탈퇴 성공 + 로그아웃 확인 → deleted/localCleared", async () => {
    expect(await deactivateCurrentAccount()).toEqual({ deleted: true, localCleared: true });
    expect(functions.invoke).toHaveBeenCalledTimes(1);
  });
  it("탈퇴 성공 후 signOut 예외(저장소) + 세션 남음 → throw 하지 않고 localCleared=false(탈퇴 실패로 오인 금지)", async () => {
    auth.signOut.mockRejectedValue(sec()); auth.getSession.mockResolvedValue({ data: { session: { x: 1 } }, error: null });
    expect(await deactivateCurrentAccount()).toEqual({ deleted: true, localCleared: false });
    expect(functions.invoke).toHaveBeenCalledTimes(1);
  });
  it("탈퇴 성공 후 signOut 오류 반환 + 세션 확인 불가 → localCleared=false", async () => {
    auth.signOut.mockResolvedValue({ error: new Error("x") }); auth.getSession.mockRejectedValue(sec());
    expect((await deactivateCurrentAccount()).localCleared).toBe(false);
  });
  it("서버 거절(HTTP 오류 응답) → failed, 로그아웃 시도 없음", async () => {
    functions.invoke.mockResolvedValue({ data: null, error: Object.assign(new Error("x"), { name: "FunctionsHttpError", context: { json: async () => ({ error: "처리 불가" }) } }) });
    await expect(deactivateCurrentAccount()).rejects.toMatchObject({ name: "AccountDeletionError", state: "failed", message: "처리 불가" });
    expect(auth.signOut).not.toHaveBeenCalled();
  });
  it("네트워크 오류(FunctionsFetchError) → unknown(탈퇴 여부 불명), 로그아웃하지 않음", async () => {
    functions.invoke.mockResolvedValue({ data: null, error: Object.assign(new Error("Failed to send"), { name: "FunctionsFetchError" }) });
    await expect(deactivateCurrentAccount()).rejects.toMatchObject({ state: "unknown", message: WITHDRAW_UNKNOWN_MESSAGE });
    expect(auth.signOut).not.toHaveBeenCalled();
  });
  it("invoke 예외 → unknown", async () => {
    functions.invoke.mockRejectedValue(new TypeError("fetch failed"));
    const e = await deactivateCurrentAccount().catch((x) => x);
    expect(e).toBeInstanceOf(AccountDeletionError); expect(e.state).toBe("unknown");
  });
});

describe("clearLocalSessionAfterDeletion(탈퇴 요청 없이 정리만 재시도)", () => {
  it("성공 → true, 탈퇴 함수 미호출", async () => { expect(await clearLocalSessionAfterDeletion()).toBe(true); expect(functions.invoke).not.toHaveBeenCalled(); });
  it("실패 지속 → false(정리 완료로 표시하지 않음)", async () => {
    auth.signOut.mockRejectedValue(sec()); auth.getSession.mockResolvedValue({ data: { session: { x: 1 } }, error: null });
    expect(await clearLocalSessionAfterDeletion()).toBe(false);
  });
  it("재시도 시 복구되면 true", async () => {
    auth.signOut.mockRejectedValueOnce(sec()).mockResolvedValue({ error: null });
    auth.getSession.mockResolvedValueOnce({ data: { session: { x: 1 } }, error: null });
    expect(await clearLocalSessionAfterDeletion()).toBe(false);
    expect(await clearLocalSessionAfterDeletion()).toBe(true);
  });
});

describe("화면 계약(소스)", () => {
  const page = readFileSync("app/mypage/info/page.tsx", "utf8");
  it("동기 중복 방지 ref, 재인증 예외 catch, 탈퇴 성공+정리 실패는 /login 이동 없이 재시도 버튼", () => {
    expect(page).toMatch(/withdrawInflightRef/);
    expect(page).toMatch(/outcome\.localCleared/);
    expect(page).toMatch(/WITHDRAW_LOCAL_CLEAR_FAILED_MESSAGE/);
    expect(page).toMatch(/retryLocalClear/);
    expect(page).toMatch(/isStorageError\(e\) \? LOGIN_STORAGE_ERROR_MESSAGE/);
  });
});
