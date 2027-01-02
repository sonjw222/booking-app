// @vitest-environment jsdom
/*
  네이티브 푸시 토큰 생명주기 계약 테스트 (Production Reliability Sprint, Batch C — C-3). MOCK ONLY.

  기존 tests/unit/nativePush.deviceRegistration.test.ts(기기 등록 판정)·pushOutcome.test.ts(#172 INVALID_ARGUMENT)는
  다시 구현하지 않는다. 여기서는 그 파일들이 다루지 않는 항목만 고정한다:
   - 여러 기기/계정 전환/토큰 갱신/알림 설정 변경에서 "현재 동작"
   - [KNOWN_GAP] 케이스는 결함의 존재와 형태를 기록하는 characterization 이다(수정은 클라이언트 동작 변경 = NEED_APPROVAL).
  인증(로그아웃/탈퇴) 로직은 수정하지 않고 계약만 읽는다. 실제 Capacitor/Firebase/Supabase 호출 없음, 토큰은 더미 값.
*/
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockState = { platform: "android" as "android" | "ios" };
vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => mockState.platform },
  registerPlugin: () => ({ addListener: vi.fn(), getToken: vi.fn().mockResolvedValue({ value: "" }) }),
}));

const push = {
  checkPermissions: vi.fn(async () => ({ receive: "granted" as "granted" | "denied" | "prompt" })),
  requestPermissions: vi.fn(async () => ({ receive: "granted" as const })),
  register: vi.fn(),
  listeners: [] as { event: string; cb: (p: { value?: string; error?: string }) => void }[],
};
vi.mock("@capacitor/push-notifications", () => ({
  PushNotifications: {
    checkPermissions: () => push.checkPermissions(),
    requestPermissions: () => push.requestPermissions(),
    register: () => { push.register(); push.listeners.filter((l) => l.event === "registration").forEach((l) => l.cb({ value: "dummy-token-A" })); },
    addListener: (event: string, cb: (p: { value?: string; error?: string }) => void) => { push.listeners.push({ event, cb }); return Promise.resolve({ remove: vi.fn() }); },
  },
}));

const sb = { upserts: [] as { row: Record<string, unknown>; opts: Record<string, unknown> }[], deletes: [] as [string, unknown][][], upsertError: null as { message: string } | null };
vi.mock("../../../lib/supabaseClient", () => ({
  supabase: {
    from: () => ({
      upsert: (row: Record<string, unknown>, opts: Record<string, unknown>) => { sb.upserts.push({ row, opts }); return Promise.resolve({ error: sb.upsertError }); },
      delete: () => { const calls: [string, unknown][] = []; sb.deletes.push(calls); const chain = { eq: (c: string, v: unknown) => { calls.push([c, v]); return calls.length >= 2 ? Promise.resolve({ error: null }) : chain; } }; return chain; },
    }),
  },
}));
const acct = { id: "account-1" };
vi.mock("../../../lib/authAccount", () => ({ getMyAccountId: () => Promise.resolve(acct.id) }));

import { autoRegisterNativePushOnLogin, disableNativePush, enableNativePush, getNativePushStatus } from "../../../lib/nativePush";

const FLAG = "native_push_device_registered";
beforeEach(() => {
  mockState.platform = "android"; acct.id = "account-1"; localStorage.clear();
  push.checkPermissions.mockClear(); push.requestPermissions.mockClear(); push.register.mockClear(); push.listeners = [];
  sb.upserts = []; sb.deletes = []; sb.upsertError = null;
});

describe("토큰 저장/중복", () => {
  it("같은 토큰은 token 유일키로 upsert — 중복 행이 생기지 않는다(재로그인·재실행 안전)", async () => {
    await enableNativePush(); await enableNativePush();
    expect(sb.upserts.length).toBeGreaterThanOrEqual(2);
    for (const u of sb.upserts) { expect(u.opts).toEqual({ onConflict: "token" }); expect(Object.keys(u.row).sort()).toEqual(["account_id", "platform", "token"]); }
  });
  it("upsert 실패(RLS/네트워크)면 로컬 '등록 완료' 플래그를 세우지 않아 다음 로그인에서 재시도된다", async () => {
    sb.upsertError = { message: "row-level security" };
    const r = await enableNativePush();
    expect(r.ok).toBe(false); expect(localStorage.getItem(FLAG)).toBeNull(); expect(await getNativePushStatus()).toBe("unsubscribed");
  });
});

describe("여러 기기 / 계정 전환", () => {
  it("[KNOWN_GAP NOTIF-R5] 로그아웃 정리는 계정+플랫폼 단위로 삭제한다 — 같은 계정의 다른 Android 기기 토큰도 함께 지워진다", async () => {
    await disableNativePush();
    expect(sb.deletes).toHaveLength(1);
    expect(sb.deletes[0]).toEqual([["account_id", "account-1"], ["platform", "android"]]);   // token 조건 없음 → 기기 구분 불가
  });
  it("[KNOWN_GAP NOTIF-R5b] 위 삭제 뒤 '다른 기기'는 로컬 플래그가 그대로여서 subscribed 로 판정 → register() 를 다시 부르지 않아 서버에는 토큰이 없는 채로 남는다", async () => {
    localStorage.setItem(FLAG, "1");                 // 기기 B: 이전에 등록 완료, 서버 행은 기기 A 로그아웃 때 삭제됨(서버 상태는 모의 대상 아님)
    await autoRegisterNativePushOnLogin();
    expect(await getNativePushStatus()).toBe("subscribed");
    expect(push.register).not.toHaveBeenCalled(); expect(sb.upserts).toHaveLength(0);
  });
  it("로그아웃 정리는 로컬 플래그를 가장 먼저 지운다 — 같은 기기에서 다른 계정으로 로그인하면 재등록된다", async () => {
    localStorage.setItem(FLAG, "1");
    await disableNativePush();
    expect(localStorage.getItem(FLAG)).toBeNull();
    acct.id = "account-2"; await autoRegisterNativePushOnLogin();
    expect(push.register).toHaveBeenCalledTimes(1); expect(sb.upserts.at(-1)?.row.account_id).toBe("account-2");
  });
  it("[KNOWN_GAP NOTIF-R5c] 정리(delete)가 실패/누락된 채 다른 계정이 같은 토큰을 upsert 하면 소유자 전용 UPDATE RLS 때문에 실패한다 — SQL 정책 정적 확인", () => {
    const sql = readFileSync("add_native_push_tokens.sql", "utf8");
    expect(sql).toMatch(/for update\s+using \(account_id = my_account_id\(\)\)/);
    // 토큰 소유 이전용 SECURITY DEFINER 함수가 저장소에 없다(계정 병합용 link_accounts_by_code 제외).
    const hits = ["fix_link_accounts_by_code_native_push_tokens_optional.sql", "add_account_linking.sql"].map((f) => readFileSync(f, "utf8")).join("\n");
    expect(hits).toMatch(/update native_push_tokens set account_id/);
  });
});

describe("토큰 갱신(refresh)", () => {
  it("[KNOWN_GAP NOTIF-R6] 이미 subscribed 인 기기는 로그인 시 리스너를 달지 않는다 — FCM 이 토큰을 갱신해도 JS 가 서버에 저장하지 않는다", async () => {
    localStorage.setItem(FLAG, "1");
    await autoRegisterNativePushOnLogin();
    expect(push.listeners.filter((l) => l.event === "registration")).toHaveLength(0);
    // 갱신 이벤트가 와도 받는 쪽이 없으므로 upsert 가 일어나지 않는다.
    push.listeners.forEach((l) => l.cb({ value: "dummy-rotated-token" }));
    expect(sb.upserts).toHaveLength(0);
  });
  it("정적 근거: iOS 는 didReceiveRegistrationToken 에서 FcmToken 이벤트를 발행하지만 JS 리스너는 enableNativePush() 안에서만 등록된다", () => {
    const ts = readFileSync("lib/nativePush.ts", "utf8");
    const idx = ts.indexOf('addListener("fcmTokenReceived"');
    const enableStart = ts.indexOf("export async function enableNativePush"); const enableEnd = ts.indexOf("export async function autoRegisterNativePushOnLogin") > 0 ? ts.indexOf("let inFlightAutoRegister") : ts.length;
    expect(idx).toBeGreaterThan(enableStart); expect(idx).toBeLessThan(enableEnd);
    expect(readFileSync("ios/App/App/AppDelegate.swift", "utf8")).toContain("didReceiveRegistrationToken");
  });
});

describe("알림 설정 변경", () => {
  it("[KNOWN_GAP NOTIF-R7] 예약/대기/리마인더 토글은 localStorage 전용 — 서버 발송(send-web-push)은 이 값을 읽지 않는다(팝업만 필터)", () => {
    const fn = readFileSync("supabase/functions/send-web-push/index.ts", "utf8");
    expect(fn).not.toMatch(/noti_prefs|marketing_consent|preference/i);
    expect(readFileSync("lib/notifications.ts", "utf8")).toContain("실시간 팝업(NotificationToaster)만큼은");
  });
});

describe("권한 없음/거부", () => {
  it("OS 권한 거부면 register()·upsert 없음, 권한 재요청 팝업 반복 없음", async () => {
    push.checkPermissions.mockResolvedValueOnce({ receive: "denied" });
    const r = await enableNativePush();
    expect(r.ok).toBe(false); expect(push.register).not.toHaveBeenCalled(); expect(push.requestPermissions).not.toHaveBeenCalled(); expect(sb.upserts).toHaveLength(0);
  });
});
