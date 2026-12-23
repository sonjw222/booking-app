import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
const { auth, functions } = vi.hoisted(() => ({ auth: { signOut: vi.fn(), getSession: vi.fn(), getUser: vi.fn() }, functions: { invoke: vi.fn() } }));
vi.mock("../../lib/supabaseClient", () => ({ supabase: { auth, functions } }));
import { deactivateCurrentAccount, clearLocalSessionAfterDeletion, resolveUnknownDeletion, checkAccountStatus, classifyReauthFailure, readPendingWithdrawal, clearPendingWithdrawal, AccountDeletionError, WITHDRAW_UNKNOWN_MESSAGE, WITHDRAW_RETRYABLE_MESSAGE, WITHDRAW_ACCOUNT_CHANGED_MESSAGE } from "../../lib/accountDeletion";

const U1 = "11111111-1111-4111-8111-111111111111", U2 = "22222222-2222-4222-8222-222222222222";
const sec = () => Object.assign(new Error("denied"), { name: "SecurityError" });
const http = (status: number, body: unknown = {}) => ({ data: null, error: Object.assign(new Error("x"), { name: "FunctionsHttpError", context: { status, json: async () => body } }) });
const net = () => ({ data: null, error: Object.assign(new Error("Failed to send"), { name: "FunctionsFetchError" }) });
const sess = (id: string | null) => ({ data: { session: id ? { user: { id } } : null }, error: null });
const GONE = { data: { user: null }, error: Object.assign(new Error("User from sub claim in JWT does not exist"), { code: "user_not_found", status: 403 }) };
const exists = (id = U1) => ({ data: { user: { id } }, error: null });
const EXPIRED = { data: { user: null }, error: Object.assign(new Error("invalid JWT"), { code: "bad_jwt", status: 401 }) };
const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } });
  functions.invoke.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
  auth.signOut.mockReset().mockResolvedValue({ error: null });
  auth.getSession.mockReset().mockResolvedValue(sess(U1));
  auth.getUser.mockReset().mockResolvedValue(exists());
});

describe("정상·성공 계약", () => {
  it("{ok:true} + 로그아웃 확인 → deleted/localCleared, 상태 조회·표식 없음", async () => {
    auth.getSession.mockResolvedValueOnce(sess(U1)).mockResolvedValueOnce(sess(U1)).mockResolvedValue(sess(null));
    expect(await deactivateCurrentAccount()).toMatchObject({ deleted: true, uid: U1, localCleared: true });
    expect(auth.getUser).not.toHaveBeenCalled(); expect(readPendingWithdrawal()).toBeNull();
  });
  it("2xx 이지만 {ok:true} 아닌 응답은 성공 불인정 → 사용자 존재 확인 시 retryable", async () => {
    functions.invoke.mockResolvedValue({ data: { foo: 1 }, error: null });
    await expect(deactivateCurrentAccount()).rejects.toMatchObject({ state: "retryable" }); expect(auth.signOut).not.toHaveBeenCalled();
  });
  it("세션이 없으면 요청을 보내지 않는다(대상 계정 특정 불가)", async () => {
    auth.getSession.mockResolvedValue(sess(null));
    await expect(deactivateCurrentAccount()).rejects.toMatchObject({ state: "failed" }); expect(functions.invoke).not.toHaveBeenCalled();
  });
});

describe("HTTP 500 · 응답 유실 · 상태 확인 실패", () => {
  it("500 + 상태 확인 실패(unknown) → retryable 이 아니라 unknown(재요청 잠금), 표식 저장", async () => {
    functions.invoke.mockResolvedValue(http(500)); auth.getUser.mockRejectedValue(new TypeError("fetch failed"));
    const e = await deactivateCurrentAccount().catch((x) => x);
    expect(e).toBeInstanceOf(AccountDeletionError); expect(e).toMatchObject({ state: "unknown", message: WITHDRAW_UNKNOWN_MESSAGE, uid: U1 });
    expect(readPendingWithdrawal()).toBe(U1); expect(auth.signOut).not.toHaveBeenCalled();
  });
  it("500 + 사용자 존재 확인 → retryable, 표식 없음", async () => {
    functions.invoke.mockResolvedValue(http(500));
    await expect(deactivateCurrentAccount()).rejects.toMatchObject({ state: "retryable", message: WITHDRAW_RETRYABLE_MESSAGE }); expect(readPendingWithdrawal()).toBeNull();
  });
  it("500 이지만 사용자가 이미 없음(auth 삭제 후 응답 오류) → 탈퇴 완료", async () => {
    functions.invoke.mockResolvedValue(http(500)); auth.getUser.mockResolvedValue(GONE);
    auth.getSession.mockResolvedValueOnce(sess(U1)).mockResolvedValueOnce(sess(U1)).mockResolvedValueOnce(sess(U1)).mockResolvedValue(sess(U1));
    expect(await deactivateCurrentAccount()).toMatchObject({ deleted: true, uid: U1 });
  });
  it("응답 유실 + 사용자 없음 → 완료 / 응답 유실 + 불명 → unknown / 응답 유실 + 존재 → retryable", async () => {
    functions.invoke.mockResolvedValue(net()); auth.getUser.mockResolvedValue(GONE);
    expect((await deactivateCurrentAccount()).deleted).toBe(true);
    auth.getUser.mockResolvedValue(EXPIRED); await expect(deactivateCurrentAccount()).rejects.toMatchObject({ state: "unknown" });
    auth.getUser.mockResolvedValue(exists()); await expect(deactivateCurrentAccount()).rejects.toMatchObject({ state: "retryable" });
  });
  it("JWT 만료(401)만으로는 완료 확정 불가 → unknown", async () => {
    functions.invoke.mockResolvedValue(http(401)); auth.getUser.mockResolvedValue(EXPIRED);
    await expect(deactivateCurrentAccount()).rejects.toMatchObject({ state: "unknown" }); expect(auth.signOut).not.toHaveBeenCalled();
  });
  it("서버 거절(400) + 존재 → failed, 서버 문구", async () => {
    functions.invoke.mockResolvedValue(http(400, { error: "처리 불가" }));
    await expect(deactivateCurrentAccount()).rejects.toMatchObject({ state: "failed", message: "처리 불가" });
  });
  it("부분 처리 후 재시도: 첫 요청 500(존재) → 두 번째 요청 성공", async () => {
    functions.invoke.mockResolvedValueOnce(http(500)).mockResolvedValue({ data: { ok: true }, error: null });
    await expect(deactivateCurrentAccount()).rejects.toMatchObject({ state: "retryable" });
    auth.getSession.mockResolvedValue(sess(U1));
    expect((await deactivateCurrentAccount()).deleted).toBe(true); expect(functions.invoke).toHaveBeenCalledTimes(2);
  });
});

describe("같은 계정 보장 · 계정 전환 · 다중 탭", () => {
  it("상태 확인 시 로컬 세션이 다른 계정이면 changed — 그 계정을 로그아웃하지 않는다", async () => {
    functions.invoke.mockResolvedValue(net()); auth.getSession.mockResolvedValueOnce(sess(U1)).mockResolvedValue(sess(U2));
    await expect(deactivateCurrentAccount()).rejects.toMatchObject({ state: "unknown", message: WITHDRAW_ACCOUNT_CHANGED_MESSAGE });
    expect(auth.signOut).not.toHaveBeenCalled(); expect(auth.getUser).not.toHaveBeenCalled();
  });
  it("getUser 가 다른 계정을 돌려줘도 changed(존재 확인으로 오인하지 않음)", async () => {
    auth.getUser.mockResolvedValue(exists(U2)); expect(await checkAccountStatus(U1)).toBe("changed");
  });
  it("user_not_found 응답 직후 세션이 다른 계정으로 바뀌었으면 gone 이 아니라 changed", async () => {
    auth.getUser.mockResolvedValue(GONE); auth.getSession.mockResolvedValueOnce(sess(U1)).mockResolvedValue(sess(U2));
    expect(await checkAccountStatus(U1)).toBe("changed");
  });
  it("탈퇴 확정 후 정리 직전에 다른 계정이 로그인돼 있으면 로그아웃하지 않고 otherAccountActive", async () => {
    auth.getSession.mockResolvedValueOnce(sess(U1)).mockResolvedValue(sess(U2));
    expect(await deactivateCurrentAccount()).toMatchObject({ deleted: true, localCleared: true, otherAccountActive: true });
    expect(auth.signOut).not.toHaveBeenCalled();
  });
  it("다중 탭: 한 탭이 남긴 표식을 다른 탭이 읽어 재요청 잠금에 사용 / 확인으로만 해제", async () => {
    functions.invoke.mockResolvedValue(net()); auth.getUser.mockRejectedValue(new Error("net"));
    await deactivateCurrentAccount().catch(() => null);
    expect(readPendingWithdrawal()).toBe(U1);   // 다른 탭의 mount 가 같은 계정이면 unknown_lock 으로 시작
    auth.getUser.mockResolvedValue(exists()); expect(await resolveUnknownDeletion(null)).toBe("still_active"); expect(readPendingWithdrawal()).toBeNull();
  });
  it("표식은 24시간이 지나면 무시된다", () => {
    store.set("mwhabit.pendingWithdrawal", JSON.stringify({ uid: U1, at: Date.now() - 25 * 3600e3 })); expect(readPendingWithdrawal()).toBeNull();
    clearPendingWithdrawal();
  });
});

describe("상태 확인·정리 재시도는 탈퇴 API 를 호출하지 않는다", () => {
  it("gone → 정리 후 cleared / 정리 실패 local_failed / exists still_active / 불명 unclear / 다른 계정 changed", async () => {
    auth.getUser.mockResolvedValue(GONE);
    auth.getSession.mockResolvedValue(sess(U1)); auth.signOut.mockResolvedValue({ error: null });
    auth.getSession.mockResolvedValueOnce(sess(U1)).mockResolvedValueOnce(sess(U1)).mockResolvedValueOnce(sess(U1)).mockResolvedValue(sess(null));
    expect(await resolveUnknownDeletion(U1)).toBe("cleared");
    auth.getSession.mockReset().mockResolvedValue(sess(U1)); auth.signOut.mockRejectedValue(sec());
    expect(await resolveUnknownDeletion(U1)).toBe("local_failed");
    auth.getUser.mockResolvedValue(exists()); expect(await resolveUnknownDeletion(U1)).toBe("still_active");
    auth.getUser.mockResolvedValue(EXPIRED); expect(await resolveUnknownDeletion(U1)).toBe("unclear");
    auth.getSession.mockResolvedValue(sess(U2)); expect(await resolveUnknownDeletion(U1)).toBe("changed");
    expect(functions.invoke).not.toHaveBeenCalled();
  });
  it("저장소 삭제 실패가 지속되면 failed, 복구되면 cleared", async () => {
    auth.signOut.mockRejectedValueOnce(sec()).mockResolvedValue({ error: null });
    auth.getSession.mockReset().mockResolvedValueOnce(sess(U1)).mockResolvedValueOnce(sess(U1)).mockResolvedValue(sess(null));
    expect(await clearLocalSessionAfterDeletion(U1)).toBe("failed");
    expect(await clearLocalSessionAfterDeletion(U1)).toBe("cleared");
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
  it("동기 중복 가드·잠금 단계·표식 읽기·정리/확인은 탈퇴 API 미호출", () => {
    expect(page).toMatch(/withdrawInflightRef/); expect(page).toMatch(/unknown_lock/); expect(page).toMatch(/local_pending/); expect(page).toMatch(/readPendingWithdrawal/);
    expect(page).toMatch(/if \(!navigating\) setWithdrawing\(false\)/);
    const retry = page.slice(page.indexOf("async function retryLocalClear"), page.indexOf("async function checkWithdrawStatus"));
    expect(retry).not.toMatch(/deactivateCurrentAccount/);
    const check = page.slice(page.indexOf("async function checkWithdrawStatus"), page.indexOf("async function withdraw()"));
    expect(check).not.toMatch(/deactivateCurrentAccount/);
    expect(page).toMatch(/withdrawPhase !== "idle"\) return;/);
  });
  it("로그인 실패를 탈퇴 완료로 단정하는 문구가 없다", () => {
    expect(readFileSync("lib/accountDeletion.ts", "utf8")).not.toMatch(/탈퇴가 완료된 것입니다/);
  });
});
