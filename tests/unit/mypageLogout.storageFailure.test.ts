/*
  Issue #296 PR-2a — lib/mypage.ts logout(): FCM 토큰 해제 → signOut 순서 유지, signOut 오류 반환/예외 구분,
  완료되지 않으면 /login 으로 이동하지 않고 실패를 돌려준다(재시도 가능), 중복 호출은 합류.
*/
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { auth, disableNativePush } = vi.hoisted(() => ({ auth: { signOut: vi.fn(), getSession: vi.fn() }, disableNativePush: vi.fn() }));
const calls: string[] = [];
vi.mock("../../lib/supabaseClient", () => ({ supabase: { auth, from: vi.fn() }, REMEMBER_ME_KEY: "sb-remember-me" }));
vi.mock("../../lib/nativePush", () => ({ disableNativePush: (...a: unknown[]) => disableNativePush(...a) }));

import { logout } from "../../lib/mypage";
import { LOGOUT_FAILED_MESSAGE } from "../../lib/authStorageError";

const loc = { href: "" };
beforeEach(() => {
  calls.length = 0; loc.href = "";
  (globalThis as unknown as { window: unknown }).window = { location: loc };
  disableNativePush.mockReset().mockImplementation(async () => { calls.push("push"); return { ok: true }; });
  auth.signOut.mockReset().mockImplementation(async () => { calls.push("signOut"); return { error: null }; });
  auth.getSession.mockReset().mockResolvedValue({ data: { session: null } });
});
afterEach(() => { delete (globalThis as unknown as { window?: unknown }).window; });

const sec = () => Object.assign(new Error("denied"), { name: "SecurityError" });

describe("logout()", () => {
  it("정상: 푸시 토큰 해제 → signOut 순서, /login 이동, ok", async () => {
    expect(await logout()).toEqual({ ok: true });
    expect(calls).toEqual(["push", "signOut"]);
    expect(loc.href).toBe("/login");
  });
  it("푸시 토큰 해제가 실패해도 기존처럼 signOut 을 진행", async () => {
    disableNativePush.mockRejectedValueOnce(new Error("x"));
    expect(await logout()).toEqual({ ok: true });
    expect(auth.signOut).toHaveBeenCalledTimes(1);
  });
  it("signOut 이 오류 객체를 반환 + 로컬 세션은 삭제됨(서버 오류 등) → 이 기기는 로그아웃된 상태이므로 이동", async () => {
    auth.signOut.mockResolvedValueOnce({ error: new Error("server 500") });
    expect(await logout()).toEqual({ ok: true });
    expect(loc.href).toBe("/login");
  });
  it("signOut 오류 반환 + 로컬 세션이 남아 있음 → 이동하지 않고 실패", async () => {
    auth.signOut.mockResolvedValueOnce({ error: new Error("x") });
    auth.getSession.mockResolvedValue({ data: { session: { access_token: "x" } } });
    expect(await logout()).toEqual({ ok: false, message: LOGOUT_FAILED_MESSAGE });
    expect(loc.href).toBe("");
  });
  it("signOut 이 저장소 예외(removeItem 실패)를 던지고 세션이 남음 → 이동하지 않고 실패", async () => {
    auth.signOut.mockRejectedValueOnce(sec());
    auth.getSession.mockResolvedValue({ data: { session: { access_token: "x" } } });
    const r = await logout();
    expect(r).toEqual({ ok: false, message: LOGOUT_FAILED_MESSAGE });
    expect(loc.href).toBe("");
  });
  it("signOut 예외 + 세션 상태 확인(getSession)도 예외 → 완료로 단정하지 않고 실패", async () => {
    auth.signOut.mockRejectedValueOnce(sec());
    auth.getSession.mockRejectedValue(sec());
    expect((await logout()).ok).toBe(false);
    expect(loc.href).toBe("");
  });
  it("실패 후 저장소가 복구되면 재시도로 완료(푸시 해제 → signOut → 이동)", async () => {
    auth.signOut.mockRejectedValueOnce(sec());
    auth.getSession.mockResolvedValueOnce({ data: { session: { access_token: "x" } } });
    expect((await logout()).ok).toBe(false);
    calls.length = 0;
    expect(await logout()).toEqual({ ok: true });
    expect(calls).toEqual(["push", "signOut"]);
    expect(loc.href).toBe("/login");
  });
  it("getSession 이 오류 객체를 반환(session null + error) → 상태를 확인하지 못했으므로 완료로 단정하지 않고 실패", async () => {
    auth.signOut.mockRejectedValueOnce(sec());
    auth.getSession.mockResolvedValue({ data: { session: null }, error: sec() });
    expect(await logout()).toEqual({ ok: false, message: LOGOUT_FAILED_MESSAGE });
    expect(loc.href).toBe("");
  });
  it("signOut 오류 반환 + getSession 정상·세션 없음 → 로컬 세션 삭제 확인, 이동", async () => {
    auth.signOut.mockResolvedValueOnce({ error: new Error("server 500") });
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    expect(await logout()).toEqual({ ok: true });
    expect(loc.href).toBe("/login");
  });
  it("signOut 정상이면 getSession 을 호출하지 않고 이동", async () => {
    expect(await logout()).toEqual({ ok: true });
    expect(auth.getSession).not.toHaveBeenCalled();
  });
  it("signOut 예외 + getSession 정상·세션 없음(삭제는 끝난 상태) → 이동", async () => {
    auth.signOut.mockRejectedValueOnce(sec());
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    expect(await logout()).toEqual({ ok: true });
  });
  it("저장소 복구 후 재시도: 첫 시도 getSession 오류 반환 → 두 번째 시도 정상", async () => {
    auth.signOut.mockRejectedValueOnce(sec());
    auth.getSession.mockResolvedValueOnce({ data: { session: null }, error: sec() });
    expect((await logout()).ok).toBe(false);
    expect(await logout()).toEqual({ ok: true });
  });
  it("중복 호출은 같은 요청에 합류(signOut 1회)", async () => {
    const [a, b] = await Promise.all([logout(), logout()]);
    expect(a).toEqual({ ok: true }); expect(b).toEqual({ ok: true });
    expect(auth.signOut).toHaveBeenCalledTimes(1);
  });
});

describe("logout() — 선택되지 않은 저장소에 남은 세션(PR-2b)", () => {
  it("signOut 이 성공(오류 없음)이어도 어느 저장소에든 세션 키가 남아 있으면 /login 으로 이동하지 않고 실패를 돌려준다", async () => {
    const store = await import("../../lib/authSessionStorage");
    const spy = vi.spyOn(store, "hasPersistedAuthSessionKey").mockReturnValue(true);
    expect(await logout()).toEqual({ ok: false, message: LOGOUT_FAILED_MESSAGE });
    expect(loc.href).toBe("");
    spy.mockRestore();
  });
  it("getSession 은 세션 없음이지만 반대편 키가 남은 경우(signOut 예외)도 미완료", async () => {
    const store = await import("../../lib/authSessionStorage");
    const spy = vi.spyOn(store, "hasPersistedAuthSessionKey").mockReturnValue(true);
    auth.signOut.mockRejectedValueOnce(sec());
    expect((await logout()).ok).toBe(false);
    spy.mockRestore();
  });
});
