import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
const { auth, functions } = vi.hoisted(() => ({ auth: { signOut: vi.fn(), getSession: vi.fn(), getUser: vi.fn() }, functions: { invoke: vi.fn() } }));
vi.mock("../../lib/supabaseClient", () => ({ supabase: { auth, functions } }));
import { deactivateCurrentAccount, clearLocalSessionAfterDeletion, resolveUnknownDeletion, checkAccountStatus, classifyReauthFailure, AccountDeletionError, WITHDRAW_UNKNOWN_MESSAGE, WITHDRAW_RETRYABLE_MESSAGE } from "../../lib/accountDeletion";

const sec = () => Object.assign(new Error("denied"), { name: "SecurityError" });
const http = (status: number, body: unknown = {}) => ({ data: null, error: Object.assign(new Error("x"), { name: "FunctionsHttpError", context: { status, json: async () => body } }) });
const net = () => ({ data: null, error: Object.assign(new Error("Failed to send"), { name: "FunctionsFetchError" }) });
const GONE = { data: { user: null }, error: Object.assign(new Error("User from sub claim in JWT does not exist"), { code: "user_not_found", status: 403 }) };
const EXISTS = { data: { user: { id: "u" } }, error: null };
const EXPIRED = { data: { user: null }, error: Object.assign(new Error("invalid JWT"), { code: "bad_jwt", status: 401 }) };

beforeEach(() => {
  functions.invoke.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
  auth.signOut.mockReset().mockResolvedValue({ error: null });
  auth.getSession.mockReset().mockResolvedValue({ data: { session: null }, error: null });
  auth.getUser.mockReset().mockResolvedValue(EXISTS);
});

describe("deactivateCurrentAccount — 성공 계약", () => {
  it("{ok:true} + 로그아웃 확인 → deleted/localCleared, 상태 조회 없음", async () => {
    expect(await deactivateCurrentAccount()).toEqual({ deleted: true, localCleared: true });
    expect(auth.getUser).not.toHaveBeenCalled();
  });
  it("2xx 이지만 {ok:true} 가 아닌 응답은 성공으로 인정하지 않는다(서버 확인 후 판단)", async () => {
    functions.invoke.mockResolvedValue({ data: { foo: 1 }, error: null });
    const e = await deactivateCurrentAccount().catch((x) => x);
    expect(e).toBeInstanceOf(AccountDeletionError); expect(auth.signOut).not.toHaveBeenCalled();
  });
  it("성공 후 signOut 예외 + 세션 남음 → throw 없이 localCleared=false", async () => {
    auth.signOut.mockRejectedValue(sec()); auth.getSession.mockResolvedValue({ data: { session: { x: 1 } }, error: null });
    expect(await deactivateCurrentAccount()).toEqual({ deleted: true, localCleared: false });
    expect(functions.invoke).toHaveBeenCalledTimes(1);
  });
});

describe("오류 응답 처리 — 서버에 직접 확인", () => {
  it("500 + 사용자 존재 → retryable(부분 처리 가능, 재시도 안내), 로그아웃 안 함", async () => {
    functions.invoke.mockResolvedValue(http(500, { error: "계정 삭제 중 문제가 발생했어요: x" }));
    await expect(deactivateCurrentAccount()).rejects.toMatchObject({ state: "retryable", message: WITHDRAW_RETRYABLE_MESSAGE });
    expect(auth.signOut).not.toHaveBeenCalled();
  });
  it("500 이지만 서버 확인 결과 사용자가 이미 없음(auth 삭제 후 응답 오류) → 탈퇴 완료로 처리", async () => {
    functions.invoke.mockResolvedValue(http(500)); auth.getUser.mockResolvedValue(GONE);
    expect(await deactivateCurrentAccount()).toEqual({ deleted: true, localCleared: true });
  });
  it("응답 유실(네트워크) + 사용자 없음 확인 → 완료", async () => {
    functions.invoke.mockResolvedValue(net()); auth.getUser.mockResolvedValue(GONE);
    expect((await deactivateCurrentAccount()).deleted).toBe(true);
  });
  it("응답 유실 + 상태 확인도 불가 → unknown(재요청 잠금)", async () => {
    functions.invoke.mockResolvedValue(net()); auth.getUser.mockRejectedValue(new TypeError("fetch failed"));
    await expect(deactivateCurrentAccount()).rejects.toMatchObject({ state: "unknown", message: WITHDRAW_UNKNOWN_MESSAGE });
  });
  it("로그인 실패(만료 JWT 401)만으로는 탈퇴 완료로 확정하지 않는다 → unknown", async () => {
    functions.invoke.mockResolvedValue(http(401)); auth.getUser.mockResolvedValue(EXPIRED);
    await expect(deactivateCurrentAccount()).rejects.toMatchObject({ state: "unknown" });
    expect(auth.signOut).not.toHaveBeenCalled();
  });
  it("응답 유실이지만 사용자 존재 확인 → 미처리, 재시도 가능(retryable)", async () => {
    functions.invoke.mockResolvedValue(net());
    await expect(deactivateCurrentAccount()).rejects.toMatchObject({ state: "retryable" });
  });
  it("서버 거절(400) + 사용자 존재 → failed, 서버 문구 사용", async () => {
    functions.invoke.mockResolvedValue(http(400, { error: "처리 불가" }));
    await expect(deactivateCurrentAccount()).rejects.toMatchObject({ state: "failed", message: "처리 불가" });
  });
  it("invoke 예외 + 사용자 존재 → retryable", async () => {
    functions.invoke.mockRejectedValue(new TypeError("fetch failed"));
    await expect(deactivateCurrentAccount()).rejects.toMatchObject({ state: "retryable" });
  });
});

describe("checkAccountStatus / resolveUnknownDeletion(탈퇴 API 미호출)", () => {
  it("exists / gone / unknown 분류", async () => {
    expect(await checkAccountStatus()).toBe("exists");
    auth.getUser.mockResolvedValue(GONE); expect(await checkAccountStatus()).toBe("gone");
    auth.getUser.mockResolvedValue(EXPIRED); expect(await checkAccountStatus()).toBe("unknown");
    auth.getUser.mockRejectedValue(new Error("net")); expect(await checkAccountStatus()).toBe("unknown");
  });
  it("gone → 로컬 정리 후 cleared, 탈퇴 함수 호출 없음", async () => {
    auth.getUser.mockResolvedValue(GONE);
    expect(await resolveUnknownDeletion()).toBe("cleared"); expect(functions.invoke).not.toHaveBeenCalled();
  });
  it("gone + 정리 실패 → local_failed; exists → still_active; unknown → unclear", async () => {
    auth.getUser.mockResolvedValue(GONE); auth.signOut.mockRejectedValue(sec()); auth.getSession.mockResolvedValue({ data: { session: { x: 1 } }, error: null });
    expect(await resolveUnknownDeletion()).toBe("local_failed");
    auth.getUser.mockResolvedValue(EXISTS); expect(await resolveUnknownDeletion()).toBe("still_active");
    auth.getUser.mockResolvedValue(EXPIRED); expect(await resolveUnknownDeletion()).toBe("unclear");
    expect(functions.invoke).not.toHaveBeenCalled();
  });
});

describe("clearLocalSessionAfterDeletion", () => {
  it("성공 true / 지속 실패 false / 재시도 복구", async () => {
    expect(await clearLocalSessionAfterDeletion()).toBe(true);
    auth.signOut.mockRejectedValueOnce(sec()).mockResolvedValue({ error: null });
    auth.getSession.mockResolvedValueOnce({ data: { session: { x: 1 } }, error: null });
    expect(await clearLocalSessionAfterDeletion()).toBe(false);
    expect(await clearLocalSessionAfterDeletion()).toBe(true);
    expect(functions.invoke).not.toHaveBeenCalled();
  });
});

describe("재인증 실패 분류", () => {
  it("잘못된 비밀번호 / 네트워크 / 저장소 / 기타", () => {
    expect(classifyReauthFailure(null, { code: "invalid_credentials", status: 400 })).toBe("wrong_password");
    expect(classifyReauthFailure(null, { name: "AuthRetryableFetchError", status: 0, message: "Failed to fetch" })).toBe("network");
    expect(classifyReauthFailure(sec())).toBe("storage");
    expect(classifyReauthFailure(null, { status: 500, message: "x" })).toBe("other");
  });
});

describe("화면 계약(소스)", () => {
  const page = readFileSync("app/mypage/info/page.tsx", "utf8");
  it("동기 중복 가드·상태 잠금·정리 재시도는 탈퇴 API 미호출·이동 중 로딩 유지", () => {
    expect(page).toMatch(/withdrawInflightRef/);
    expect(page).toMatch(/unknown_lock/); expect(page).toMatch(/local_pending/);
    expect(page).toMatch(/checkWithdrawStatus/); expect(page).toMatch(/retryLocalClear/);
    expect(page).toMatch(/if \(!navigating\) setWithdrawing\(false\)/);
    const retry = page.slice(page.indexOf("async function retryLocalClear"), page.indexOf("async function checkWithdrawStatus"));
    expect(retry).not.toMatch(/deactivateCurrentAccount/);
    const check = page.slice(page.indexOf("async function checkWithdrawStatus"), page.indexOf("async function withdraw()"));
    expect(check).not.toMatch(/deactivateCurrentAccount/);
  });
  it("로그인 실패를 탈퇴 완료로 단정하는 문구가 없다", () => {
    const lib = readFileSync("lib/accountDeletion.ts", "utf8");
    expect(lib).not.toMatch(/탈퇴가 완료된 것입니다/);
  });
});
