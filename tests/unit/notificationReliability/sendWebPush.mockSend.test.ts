/*
  send-web-push Edge Function — MOCK ONLY 발송 신뢰성 테스트 (Production Reliability Sprint, Batch C).

  실제 supabase/functions/send-web-push/index.ts 를 그대로 import 해 핸들러(Deno.serve 콜백)를 호출한다.
  외부 경계는 전부 가짜다:
   - Deno 전역, jsr:@supabase/supabase-js(메모리 DB), npm:web-push(스텁), npm:jose(스텁)
   - globalThis.fetch (OAuth/FCM) — 허용 호스트 목록 밖의 URL 은 즉시 throw(실 네트워크 불가 보장)
  실제 FCM/웹푸시/알림톡/SMS 발송, 운영 DB 접속, 시크릿 사용 없음. 토큰 값은 전부 더미 문자열.

  이름에 [KNOWN_GAP] 이 붙은 케이스는 "현재 동작"을 고정(characterization)한 것이다. 결함을 정상으로 선언하는 것이
  아니라, 결함이 존재함과 그 형태를 기록한다 — 수정은 정책 변경(NEED_APPROVAL)이라 이번 Sprint 범위 밖이다.
*/
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
type Handler = (req: Request) => Promise<Response>;

const ALLOWED_HOSTS = new Set(["oauth2.googleapis.com", "fcm.googleapis.com"]);

// ---------- 메모리 DB ----------
const db = { notifications: [] as Row[], push_subscriptions: [] as Row[], native_push_tokens: [] as Row[], accounts: [] as Row[] };
const dbCtl = { failMarkPushed: false, failSelect: null as string | null, mutationLog: [] as string[], claimMode: false, failComplete: false, failBegin: false, failPrepare: false };

// ---------- 점유 RPC 메모리 구현 (fix_push_notification_claim_20261228.sql 의미) ----------
// claimMode=false(기본): RPC 가 없는 구 스키마처럼 PGRST202 를 돌려줘 send-web-push 가 기존 방식으로 폴백한다(기존 테스트가 그대로 폴백 경로를 고정).
// claimMode=true: claim/complete/release 를 메모리에서 원자적으로(동기) 수행한다. 실제 DB 동시성은 tests/sql/real-pg/push-claim.realpg.test.ts 가 검증한다.
let tokenSeq = 0;
function rpcMock(fn: string, args: Record<string, unknown>) {
  if (!dbCtl.claimMode) return { data: null, error: { code: "PGRST202", message: "Could not find the function public." + fn } };
  const now = Date.now();
  const t = (v: unknown) => (v == null ? null : Date.parse(v as string));
  const n0 = (v: unknown) => (typeof v === "number" ? v : 0);
  if (fn === "claim_push_batch") {
    const maxA = args.p_max_attempts as number, lim = args.p_limit as number, lease = args.p_lease_seconds as number;
    const maxP = (args.p_max_prepare_failures as number) ?? 30, maxU = (args.p_max_unknown_results as number) ?? 1;
    const leaseOver = (r: Row) => r.push_claim_expires_at == null || (t(r.push_claim_expires_at) as number) < now;
    for (const r of db.notifications) if (r.pushed_at == null && r.push_sending_since != null && r.push_claim_expires_at != null && leaseOver(r)) {
      r.push_unknown_results = n0(r.push_unknown_results) + 1; r.push_sending_since = null; r.push_claim_token = null; r.push_claim_expires_at = null; r.push_last_error = "unknown_result";
    }
    for (const r of db.notifications) if (r.pushed_at == null && leaseOver(r) && (n0(r.push_attempts) >= maxA || n0(r.push_unknown_results) > maxU || n0(r.push_prepare_failures) >= maxP)) {
      const why = n0(r.push_unknown_results) > maxU ? "unknown_result" : n0(r.push_attempts) >= maxA ? "attempts_exhausted" : "prepare_failed_exhausted";
      r.pushed_at = new Date().toISOString(); r.push_outcome = why; r.push_last_error = why; r.push_claim_token = null; r.push_claim_expires_at = null; r.push_sending_since = null;
    }
    const token = `claim-${++tokenSeq}`;
    const rows = db.notifications.filter((r) => r.pushed_at == null && leaseOver(r) && n0(r.push_attempts) < maxA && n0(r.push_unknown_results) <= maxU && n0(r.push_prepare_failures) < maxP && (r.push_retry_after == null || (t(r.push_retry_after) as number) <= now))
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))).slice(0, lim);
    for (const r of rows) { r.push_claim_token = token; r.push_claim_expires_at = new Date(now + lease * 1000).toISOString(); }
    return { data: rows.map((r) => ({ ...r, claim_token: token })), error: null };
  }
  const mine = (id: unknown) => db.notifications.find((r) => r.id === id && r.push_claim_token === args.p_claim_token && r.pushed_at == null);
  if (fn === "begin_push_attempt") {
    if (dbCtl.failBegin) return { data: null, error: { code: "XX001", message: "begin failed" } };
    const r = mine(args.p_id); if (!r) return { data: false, error: null };
    r.push_attempts = n0(r.push_attempts) + 1; r.push_sending_since = new Date(now).toISOString(); r.push_claim_expires_at = new Date(now + (args.p_lease_seconds as number) * 1000).toISOString();
    return { data: true, error: null };
  }
  if (fn === "complete_push_batch") {
    if (dbCtl.failComplete) return { data: null, error: { code: "XX001", message: "write failed" } };
    const done: unknown[] = [];
    for (const id of args.p_ids as unknown[]) { const r = mine(id); if (r) { r.pushed_at = new Date().toISOString(); r.push_outcome = args.p_outcome; r.push_claim_token = null; r.push_claim_expires_at = null; r.push_sending_since = null; done.push(id); } }
    return { data: done, error: null };
  }
  const rel: unknown[] = [];
  for (const id of args.p_ids as unknown[]) {
    const r = mine(id); if (!r) continue;
    if (args.p_kind === "prepare_failed") r.push_prepare_failures = n0(r.push_prepare_failures) + 1;
    if (args.p_kind === "retry") r.push_retry_after = new Date(now + Math.min(600, 60 * 2 ** Math.max(n0(r.push_attempts) - 1, 0)) * 1000).toISOString();
    r.push_claim_token = null; r.push_claim_expires_at = null; r.push_sending_since = null; rel.push(id);
  }
  return { data: rel, error: null };
}

function builder(table: keyof typeof db) {
  let op: "select" | "delete" | "update" = "select";
  let patch: Row = {};
  const filters: ((r: Row) => boolean)[] = [];
  let lim = Infinity;
  let orderKey: string | null = null;
  const run = () => {
    if (op === "select") {
      if (dbCtl.failSelect === table) return { data: null, error: { message: "db down", code: "XX000" } };
      let rows = db[table].filter((r) => filters.every((f) => f(r)));
      if (orderKey) rows = [...rows].sort((a, b) => String(a[orderKey!]).localeCompare(String(b[orderKey!])));
      return { data: rows.slice(0, lim).map((r) => ({ ...r })), error: null };
    }
    if (op === "delete") {
      dbCtl.mutationLog.push(`delete:${table}`);
      db[table] = db[table].filter((r) => !filters.every((f) => f(r)));
      return { data: null, error: null };
    }
    dbCtl.mutationLog.push(`update:${table}`);
    if (table === "notifications" && dbCtl.failMarkPushed) return { data: null, error: { message: "write failed", code: "XX001" } };
    for (const r of db[table]) if (filters.every((f) => f(r))) Object.assign(r, patch);
    return { data: null, error: null };
  };
  const b: Record<string, unknown> = {
    select: () => b,
    is: (col: string, v: null) => { filters.push((r) => (r[col] ?? null) === v); return b; },
    in: (col: string, vals: unknown[]) => { filters.push((r) => vals.includes(r[col])); return b; },
    order: (col: string) => { orderKey = col; return b; },
    limit: (n: number) => { lim = n; return b; },
    delete: () => { op = "delete"; return b; },
    update: (p: Row) => { op = "update"; patch = p; return b; },
    then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(run()).then(res, rej),
  };
  return b;
}

// ---------- 가짜 외부 시스템 ----------
const ext = {
  fcmDeliveries: [] as string[],           // FCM 이 "실제로 전달 수락"한 토큰(= 사용자에게 도달한 것으로 간주)
  fcmCalls: [] as { token: string; message: Row }[],
  fcmScript: (() => ({ kind: "ok" })) as (token: string, call: number) => { kind: "ok" | "http" | "reject" | "ok_then_reject"; status?: number; fcmStatus?: string },
  oauth: "ok" as "ok" | "http401" | "reject",
  webDeliveries: [] as string[],
  webScript: (() => ({ ok: true })) as (endpoint: string, call: number) => { ok: true } | { status?: number },
  fetchedUrls: [] as string[],
  webDelayMs: 0, webInflight: 0, webMaxInflight: 0,   // 기기별 발송이 병렬인지(행 처리 시간 상한) 관측
};

const mockFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
  const u = new URL(typeof url === "string" ? url : url instanceof URL ? url.href : url.url);
  ext.fetchedUrls.push(u.href);
  if (!ALLOWED_HOSTS.has(u.hostname)) throw new Error(`BLOCKED: 테스트가 허용하지 않은 호스트 ${u.hostname}`);
  if (u.hostname === "oauth2.googleapis.com") {
    if (ext.oauth === "reject") throw new Error("network");
    if (ext.oauth === "http401") return new Response(JSON.stringify({ error: "invalid_grant" }), { status: 401 });
    return new Response(JSON.stringify({ access_token: "dummy-access-token" }), { status: 200 });
  }
  const message = JSON.parse(String(init?.body)).message as Row;
  const token = String(message.token);
  ext.fcmCalls.push({ token, message });
  const n = ext.fcmCalls.filter((c) => c.token === token).length;
  const s = ext.fcmScript(token, n);
  if (s.kind === "reject") throw new Error("network/timeout");
  if (s.kind === "ok_then_reject") { ext.fcmDeliveries.push(token); throw new Error("response lost"); }   // 서버는 수락했지만 응답이 유실됨
  if (s.kind === "http") return new Response(JSON.stringify({ error: { status: s.fcmStatus } }), { status: s.status ?? 500 });
  ext.fcmDeliveries.push(token);
  return new Response(JSON.stringify({ name: "projects/x/messages/1" }), { status: 200 });
});

let handler: Handler;
const consoleErrors: string[] = [];

async function load(env: Record<string, string>) {
  vi.resetModules();
  vi.stubGlobal("fetch", mockFetch);
  vi.stubGlobal("Deno", {
    env: { get: (k: string) => env[k] },
    serve: (h: Handler) => { handler = h; },
  });
  vi.doMock("jsr:@supabase/supabase-js@2", () => ({ createClient: () => ({ from: (t: keyof typeof db) => builder(t), rpc: async (fn: string, args: Record<string, unknown>) => rpcMock(fn, args) }) }));
  vi.doMock("npm:web-push@3.6.7", () => ({
    default: {
      setVapidDetails: () => {},
      sendNotification: async (sub: { endpoint: string }) => {
        const n = db.push_subscriptions; void n;
        ext.webInflight++; ext.webMaxInflight = Math.max(ext.webMaxInflight, ext.webInflight);
        if (ext.webDelayMs > 0) await new Promise((res) => setTimeout(res, ext.webDelayMs));
        ext.webInflight--;
        const r = ext.webScript(sub.endpoint, 1);
        if ("ok" in r) { ext.webDeliveries.push(sub.endpoint); return; }
        throw Object.assign(new Error("push service error"), { statusCode: r.status });
      },
    },
  }));
  vi.doMock("npm:jose@5.9.6", () => {
    class SignJWT {
      setProtectedHeader() { return this; } setIssuer() { return this; } setIssuedAt() { return this; } setExpirationTime() { return this; }
      async sign() { return "dummy.jwt.value"; }
    }
    return { SignJWT, importPKCS8: async () => ({}) };
  });
  // 경로를 변수로 만들어 tsc 가 Deno 전용 파일을 프로그램에 끌어들이지 않게 한다(파일 자체는 실제 소스를 그대로 로드).
  const entry = resolve(process.cwd(), "supabase/functions/send-web-push/index.ts");
  await import(/* @vite-ignore */ entry);
}

const FULL_ENV = {
  SUPABASE_URL: "https://mock.invalid", SUPABASE_SERVICE_ROLE_KEY: "dummy-service-role", VAPID_PUBLIC_KEY: "dummy", VAPID_PRIVATE_KEY: "dummy",
  FIREBASE_PROJECT_ID: "dummy-project", FIREBASE_CLIENT_EMAIL: "dummy@example.invalid", FIREBASE_PRIVATE_KEY: "dummy-key",
  PUSH_CLAIM_MODE: "legacy_allowed", // 기존 테스트는 RPC 없는 구 스키마 폴백 경로를 고정한다. 기본(미설정)은 fail-closed — 아래 별도 테스트.
};
const post = (body?: unknown) => handler(new Request("https://mock.invalid/fn", { method: "POST", body: body === undefined ? "" : JSON.stringify(body) }));
const iso = (msAgo: number) => new Date(Date.now() - msAgo).toISOString();
const notif = (id: string, account: string, ageMs = 5_000): Row => ({ id, recipient_account_id: account, kind: "reservation_confirmed", title: "t", body: "b", link: "/x", created_at: iso(ageMs), pushed_at: null });
const nativeTok = (id: string, account: string, token: string, platform = "android"): Row => ({ id, account_id: account, token, platform });
const pushedAt = (id: string) => db.notifications.find((n) => n.id === id)?.pushed_at ?? null;

beforeEach(async () => {
  db.notifications = []; db.push_subscriptions = []; db.native_push_tokens = []; db.accounts = [{ id: "a1", deactivated_at: null }, { id: "a2", deactivated_at: null }];
  dbCtl.failMarkPushed = false; dbCtl.failSelect = null; dbCtl.mutationLog = []; dbCtl.claimMode = false; dbCtl.failComplete = false; dbCtl.failBegin = false; dbCtl.failPrepare = false;
  ext.fcmDeliveries = []; ext.fcmCalls = []; ext.webDeliveries = []; ext.fetchedUrls = [];
  ext.fcmScript = () => ({ kind: "ok" }); ext.oauth = "ok"; ext.webScript = () => ({ ok: true }); ext.webDelayMs = 0; ext.webInflight = 0; ext.webMaxInflight = 0;
  mockFetch.mockClear(); consoleErrors.length = 0;
  vi.spyOn(console, "error").mockImplementation((...a: unknown[]) => { consoleErrors.push(a.map(String).join(" ")); });
  await load(FULL_ENV);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.doUnmock("jsr:@supabase/supabase-js@2"); vi.doUnmock("npm:web-push@3.6.7"); vi.doUnmock("npm:jose@5.9.6"); });

describe("요청 형식", () => {
  it("POST 외는 405, 깨진 JSON 은 400 — 큐를 건드리지 않는다", async () => {
    expect((await handler(new Request("https://mock.invalid/fn", { method: "GET" }))).status).toBe(405);
    expect((await handler(new Request("https://mock.invalid/fn", { method: "POST", body: "{not json" }))).status).toBe(400);
    expect(dbCtl.mutationLog).toEqual([]);
  });
  it("대기 알림이 없으면 외부 호출 없이 processed 0", async () => {
    const r = await post();
    expect(await r.json()).toEqual({ processed: 0, sent: 0 });
    expect(ext.fetchedUrls).toEqual([]);
  });
  it("대기 알림 조회 DB 오류는 500 이고 아무것도 발송/기록하지 않는다", async () => {
    db.notifications.push(notif("n1", "a1")); dbCtl.failSelect = "notifications";
    expect((await post()).status).toBe(500);
    expect(ext.fcmCalls).toEqual([]); expect(pushedAt("n1")).toBeNull();
  });
});

describe("정상/대상 없음/권한 없음", () => {
  it("네이티브 1대 성공 → pushed_at 기록, Android 는 data-only, iOS 는 notification 포함", async () => {
    db.notifications.push(notif("n1", "a1"), notif("n2", "a2"));
    db.native_push_tokens.push(nativeTok("t1", "a1", "tok-android", "android"), nativeTok("t2", "a2", "tok-ios", "ios"));
    const j = await (await post()).json();
    expect(j).toMatchObject({ processed: 2, sent: 2, completed: 2, retryScheduled: 0 });
    expect(pushedAt("n1")).not.toBeNull(); expect(pushedAt("n2")).not.toBeNull();
    const and = ext.fcmCalls.find((c) => c.token === "tok-android")!.message; const ios = ext.fcmCalls.find((c) => c.token === "tok-ios")!.message;
    expect(and.notification).toBeUndefined(); expect((and.data as Row).title).toBe("t");
    expect(ios.notification).toEqual({ title: "t", body: "b" });
  });
  it("푸시 권한을 끈/한 번도 등록 안 한 사용자(토큰·구독 0건) → 외부 호출 없이 완료 처리(nothing_to_send), 재시도 루프 없음", async () => {
    db.notifications.push(notif("n1", "a1"));
    const j = await (await post()).json();
    expect(j).toMatchObject({ processed: 1, sent: 0, completed: 1, retryScheduled: 0 });
    expect(ext.fetchedUrls.filter((u) => u.includes("fcm.googleapis.com"))).toEqual([]);
    expect(pushedAt("n1")).not.toBeNull();
  });
  it("탈퇴/비활성 계정은 토큰이 남아 있어도 발송하지 않고 토큰·구독을 정리한다(자가치유)", async () => {
    db.accounts = [{ id: "a1", deactivated_at: iso(1000) }];
    db.notifications.push(notif("n1", "a1"));
    db.native_push_tokens.push(nativeTok("t1", "a1", "tok-x")); db.push_subscriptions.push({ id: "s1", account_id: "a1", endpoint: "https://web.invalid/1", p256dh: "p", auth: "a" });
    await post();
    expect(ext.fcmCalls).toEqual([]); expect(ext.webDeliveries).toEqual([]);
    expect(db.native_push_tokens).toEqual([]); expect(db.push_subscriptions).toEqual([]);
    expect(pushedAt("n1")).not.toBeNull();
  });
});

describe("외부 오류 처리(FCM 모의)", () => {
  const cases: [string, { status: number; fcmStatus?: string }][] = [["HTTP 429", { status: 429, fcmStatus: "RESOURCE_EXHAUSTED" }], ["HTTP 500", { status: 500, fcmStatus: "INTERNAL" }], ["HTTP 503", { status: 503, fcmStatus: "UNAVAILABLE" }], ["HTTP 502 본문 없음", { status: 502 }]];
  for (const [name, resp] of cases) {
    it(`${name} → 재시도(pushed_at 비움, 토큰 유지), 다음 분에 성공하면 한 번만 전달`, async () => {
      db.notifications.push(notif("n1", "a1")); db.native_push_tokens.push(nativeTok("t1", "a1", "tok-1"));
      ext.fcmScript = (_t, call) => (call === 1 ? { kind: "http", ...resp } : { kind: "ok" });
      const first = await (await post()).json();
      expect(first).toMatchObject({ retryScheduled: 1, completed: 0 }); expect(pushedAt("n1")).toBeNull(); expect(db.native_push_tokens).toHaveLength(1);
      await post();
      expect(pushedAt("n1")).not.toBeNull(); expect(ext.fcmDeliveries).toEqual(["tok-1"]);
    });
  }
  it("네트워크 오류/타임아웃(fetch reject) → 일시 실패로 재시도, 배치의 다른 알림은 영향 없음", async () => {
    db.notifications.push(notif("n1", "a1"), notif("n2", "a2"));
    db.native_push_tokens.push(nativeTok("t1", "a1", "tok-bad"), nativeTok("t2", "a2", "tok-good"));
    ext.fcmScript = (t) => (t === "tok-bad" ? { kind: "reject" } : { kind: "ok" });
    const j = await (await post()).json();
    expect(j).toMatchObject({ processed: 2, completed: 1, retryScheduled: 1 }); expect(pushedAt("n1")).toBeNull(); expect(pushedAt("n2")).not.toBeNull();
  });
  it("재시도 창(30분)을 넘기면 포기(expired) — 영구 재시도 루프 없음, 토큰은 유지", async () => {
    db.notifications.push(notif("n1", "a1", 31 * 60_000)); db.native_push_tokens.push(nativeTok("t1", "a1", "tok-1"));
    ext.fcmScript = () => ({ kind: "http", status: 503, fcmStatus: "UNAVAILABLE" });
    const j = await (await post()).json();
    expect(j).toMatchObject({ expired: 1, completed: 1, retryScheduled: 0 }); expect(pushedAt("n1")).not.toBeNull(); expect(db.native_push_tokens).toHaveLength(1);
  });
  it("[#172 회귀] INVALID_ARGUMENT(잘못된 payload) → 정상 토큰 삭제 금지, 재시도 없이 완료", async () => {
    db.notifications.push(notif("n1", "a1")); db.native_push_tokens.push(nativeTok("t1", "a1", "tok-1"));
    ext.fcmScript = () => ({ kind: "http", status: 400, fcmStatus: "INVALID_ARGUMENT" });
    await post();
    expect(db.native_push_tokens).toHaveLength(1); expect(pushedAt("n1")).not.toBeNull();
    expect(ext.fcmCalls).toHaveLength(1);
    await post(); expect(ext.fcmCalls).toHaveLength(1);   // 다음 분에 다시 보내지 않는다
  });
  it("폐기(revoked) 토큰 UNREGISTERED/NOT_FOUND → 그 토큰만 삭제, 같은 계정의 다른 기기는 계속 전달", async () => {
    db.notifications.push(notif("n1", "a1"));
    db.native_push_tokens.push(nativeTok("t1", "a1", "tok-dead"), nativeTok("t2", "a1", "tok-live"), nativeTok("t3", "a1", "tok-gone"));
    ext.fcmScript = (t) => (t === "tok-dead" ? { kind: "http", status: 404, fcmStatus: "UNREGISTERED" } : t === "tok-gone" ? { kind: "http", status: 404, fcmStatus: "NOT_FOUND" } : { kind: "ok" });
    const j = await (await post()).json();
    expect(j).toMatchObject({ sent: 1, staleNativeTokensRemoved: 2 }); expect(db.native_push_tokens.map((t) => t.token)).toEqual(["tok-live"]);
  });
  it("웹푸시 410/404 → 구독 삭제, 429/500/네트워크 → 재시도(구독 유지), 400/413 → 영구(구독 유지)", async () => {
    db.push_subscriptions.push(
      { id: "s410", account_id: "a1", endpoint: "https://w.invalid/410", p256dh: "p", auth: "a" },
      { id: "s429", account_id: "a2", endpoint: "https://w.invalid/429", p256dh: "p", auth: "a" },
    );
    db.accounts.push({ id: "a3", deactivated_at: null }); db.push_subscriptions.push({ id: "s413", account_id: "a3", endpoint: "https://w.invalid/413", p256dh: "p", auth: "a" });
    db.notifications.push(notif("n1", "a1"), notif("n2", "a2"), notif("n3", "a3"));
    ext.webScript = (ep) => ({ status: ep.endsWith("410") ? 410 : ep.endsWith("429") ? 429 : 413 });
    await post();
    expect(db.push_subscriptions.map((s) => s.id).sort()).toEqual(["s413", "s429"]);
    expect(pushedAt("n1")).not.toBeNull(); expect(pushedAt("n2")).toBeNull(); expect(pushedAt("n3")).not.toBeNull();
  });
});

describe("설정/인증 장애(조용한 성공 금지)", () => {
  it("FCM OAuth 토큰 발급 실패(401/네트워크) → 500 + config_error, pushed_at 비움(재시도), 토큰 유지", async () => {
    for (const mode of ["http401", "reject"] as const) {
      db.notifications = [notif("n1", "a1")]; db.native_push_tokens = [nativeTok("t1", "a1", "tok-1")]; ext.oauth = mode;
      const r = await post(); const j = await r.json();
      expect(r.status).toBe(500); expect(j.configErrors).toContain("fcm_token_unavailable"); expect(pushedAt("n1")).toBeNull(); expect(db.native_push_tokens).toHaveLength(1);
      expect(ext.fcmCalls).toEqual([]);
    }
  });
  it("FCM 인증 계열 오류(PERMISSION_DENIED 등) → 500 + 재시도, 토큰 삭제 안 함", async () => {
    db.notifications.push(notif("n1", "a1")); db.native_push_tokens.push(nativeTok("t1", "a1", "tok-1"));
    ext.fcmScript = () => ({ kind: "http", status: 403, fcmStatus: "PERMISSION_DENIED" });
    const r = await post(); expect(r.status).toBe(500); expect((await r.json()).configErrors).toContain("fcm_auth_failed");
    expect(pushedAt("n1")).toBeNull(); expect(db.native_push_tokens).toHaveLength(1);
  });
  it("FIREBASE_* 시크릿 미등록 → 네이티브 대상 알림은 '발송됨'으로 기록하지 않고 500, 웹푸시 전용 사용자는 정상 완료", async () => {
    await load({ ...FULL_ENV, FIREBASE_PROJECT_ID: "" });
    db.notifications.push(notif("n1", "a1"), notif("n2", "a2"));
    db.native_push_tokens.push(nativeTok("t1", "a1", "tok-1")); db.push_subscriptions.push({ id: "s2", account_id: "a2", endpoint: "https://w.invalid/ok", p256dh: "p", auth: "a" });
    const r = await post(); const j = await r.json();
    expect(r.status).toBe(500); expect(j.configErrors).toEqual(["fcm_not_configured"]);
    expect(pushedAt("n1")).toBeNull(); expect(pushedAt("n2")).not.toBeNull(); expect(ext.fcmCalls).toEqual([]);
  });
});

describe("부분 성공 / 응답 유실 / 중복 실행 — 모호한 결과", () => {
  it("[KNOWN_GAP NOTIF-R2] 한 계정의 기기 2대 중 1대 성공·1대 일시 실패 → 완료 처리되어 실패한 기기는 재시도되지 않는다", async () => {
    db.notifications.push(notif("n1", "a1")); db.native_push_tokens.push(nativeTok("t1", "a1", "tok-ok"), nativeTok("t2", "a1", "tok-503"));
    ext.fcmScript = (t) => (t === "tok-503" ? { kind: "http", status: 503, fcmStatus: "UNAVAILABLE" } : { kind: "ok" });
    await post(); await post();
    expect(pushedAt("n1")).not.toBeNull(); expect(ext.fcmCalls.filter((c) => c.token === "tok-503")).toHaveLength(1);   // 두 번째 분에도 재시도 없음
    expect(ext.fcmDeliveries).toEqual(["tok-ok"]);
  });
  it("[KNOWN_GAP NOTIF-R3] 응답 유실(서버는 수락, 클라이언트는 타임아웃) → transient 로 보고 재시도하므로 같은 기기에 2회 전달될 수 있다. 어느 쪽도 '확정'하지 않는다", async () => {
    db.notifications.push(notif("n1", "a1")); db.native_push_tokens.push(nativeTok("t1", "a1", "tok-1"));
    ext.fcmScript = (_t, call) => (call === 1 ? { kind: "ok_then_reject" } : { kind: "ok" });
    const first = await (await post()).json();
    expect(first.retryScheduled).toBe(1); expect(pushedAt("n1")).toBeNull();     // 1차: 성공/실패 어느 쪽도 단정하지 않고 재시도 대기
    await post();
    expect(ext.fcmDeliveries).toEqual(["tok-1", "tok-1"]);                        // 실제 전달 2회 = 사용자에게 중복 알림
  });
  it("[KNOWN_GAP NOTIF-R1] 같은 pending 행을 두 실행이 동시에 읽으면(1분 cron 이 5초 pg_net 타임아웃 뒤 겹치는 경우) 같은 기기에 2회 전달된다 — 선점(claim) 없음", async () => {
    db.notifications.push(notif("n1", "a1")); db.native_push_tokens.push(nativeTok("t1", "a1", "tok-1"));
    await Promise.all([post(), post()]);
    expect(ext.fcmDeliveries).toEqual(["tok-1", "tok-1"]);
  });
  it("[KNOWN_GAP NOTIF-R4] 발송은 성공했는데 pushed_at 기록이 실패하면 500 이고 행이 남아 다음 분에 다시 발송된다", async () => {
    db.notifications.push(notif("n1", "a1")); db.native_push_tokens.push(nativeTok("t1", "a1", "tok-1"));
    dbCtl.failMarkPushed = true;
    expect((await post()).status).toBe(500); expect(pushedAt("n1")).toBeNull();
    dbCtl.failMarkPushed = false; await post();
    expect(ext.fcmDeliveries).toEqual(["tok-1", "tok-1"]); expect(pushedAt("n1")).not.toBeNull();
  });
  it("[점유 모드 NOTIF-R1] 같은 pending 행을 두 실행이 동시에 실행해도 같은 기기에 1회만 전달된다(claim RPC)", async () => {
    dbCtl.claimMode = true;
    db.notifications.push(notif("n1", "a1")); db.native_push_tokens.push(nativeTok("t1", "a1", "tok-1"));
    await Promise.all([post(), post()]);
    expect(ext.fcmDeliveries).toEqual(["tok-1"]); expect(pushedAt("n1")).not.toBeNull();
  });
  it("[점유 모드 NOTIF-R4] 발송 성공 후 완료 기록 실패 → 500, lease 동안은 재발송하지 않고 만료 후에만 재발송(at-least-once)", async () => {
    dbCtl.claimMode = true;
    db.notifications.push(notif("n1", "a1")); db.native_push_tokens.push(nativeTok("t1", "a1", "tok-1"));
    dbCtl.failComplete = true;
    expect((await post()).status).toBe(500); expect(pushedAt("n1")).toBeNull();
    dbCtl.failComplete = false; await post();
    expect(ext.fcmDeliveries).toEqual(["tok-1"]);                                 // lease 중: 재발송 없음
    db.notifications[0].push_claim_expires_at = iso(1_000); await post();         // lease 만료(시간 경과 모사)
    expect(ext.fcmDeliveries).toEqual(["tok-1", "tok-1"]); expect(pushedAt("n1")).not.toBeNull();
  });
  it("[점유 모드] 일시 실패는 release 되어 다음 실행에서 바로 재시도, 성공하면 1회만 전달", async () => {
    dbCtl.claimMode = true;
    db.notifications.push(notif("n1", "a1")); db.native_push_tokens.push(nativeTok("t1", "a1", "tok-1"));
    let calls = 0; ext.fcmScript = () => (++calls === 1 ? { kind: "http", status: 500, fcmStatus: "INTERNAL" } : { kind: "ok" });
    await post(); expect(pushedAt("n1")).toBeNull();
    await post(); expect(ext.fcmDeliveries).toEqual([]); expect(pushedAt("n1")).toBeNull();   // 백오프(1분) 중에는 다시 집지 않는다
    db.notifications[0].push_retry_after = iso(1_000); await post();                            // 백오프 경과(시간 경과 모사)
    expect(ext.fcmDeliveries).toEqual(["tok-1"]); expect(pushedAt("n1")).not.toBeNull();
    expect(db.notifications[0].push_outcome).toBe("delivered");
  });
  it("[G-4 lease 안전] 한 알림의 기기별 발송은 병렬이다 — 행 처리 시간이 기기 수에 비례하지 않아 lease(120s)를 넘기지 않는다", async () => {
    dbCtl.claimMode = true; ext.webDelayMs = 40;
    db.notifications.push(notif("n1", "a1"));
    for (let i = 0; i < 15; i++) db.push_subscriptions.push({ id: `s${i}`, account_id: "a1", endpoint: `https://push.invalid/${i}`, p256dh: "p", auth: "a" });
    const t0 = Date.now(); await post(); const dt = Date.now() - t0;
    expect(ext.webMaxInflight).toBe(15);                       // 동시에 15개 — 순차였다면 1
    expect(dt).toBeLessThan(15 * 40);                          // 순차 합(600ms)보다 짧다
    expect(ext.webDeliveries.length).toBe(15); expect(pushedAt("n1")).not.toBeNull();
  });
  it("[G-4 중복 상한] 응답 유실(서버 수락 + 클라이언트 오류)이 계속되면 같은 기기에 대한 발송은 max_attempts(5)에서 멈춘다 — 상한은 2가 아니라 5", async () => {
    dbCtl.claimMode = true;
    db.notifications.push(notif("n1", "a1")); db.native_push_tokens.push(nativeTok("t1", "a1", "tok-1"));
    ext.fcmScript = () => ({ kind: "ok_then_reject" });
    for (let i = 0; i < 20; i++) { await post(); db.notifications[0].push_retry_after = iso(1_000); }   // 매번 백오프 경과를 모사
    expect(ext.fcmDeliveries.length).toBeLessThanOrEqual(5); expect(ext.fcmDeliveries.length).toBe(5);
    expect(db.notifications[0].push_outcome).not.toBe("delivered");
    expect(db.notifications[0].pushed_at).not.toBeNull();       // 더는 집지 않는다(종료)
  });
  it("[D-3 fail-closed] claim RPC 가 없고 PUSH_CLAIM_MODE 미설정이면 발송하지 않고 503 — 알림은 큐에 남는다(중복·유실 없음)", async () => {
    const { PUSH_CLAIM_MODE: _omit, ...envNoMode } = FULL_ENV; void _omit;
    await load(envNoMode);
    db.notifications.push(notif("n1", "a1")); db.native_push_tokens.push(nativeTok("t1", "a1", "tok-1"));
    const res = await post();
    expect(res.status).toBe(503); expect(ext.fcmDeliveries).toEqual([]); expect(pushedAt("n1")).toBeNull();
  });
  it("[D-2] 수신자/토큰 조회(준비) 실패는 발송 시도가 아니다: attempts 불변, prepare_failures +1, 발송 0회", async () => {
    dbCtl.claimMode = true;
    db.notifications.push(notif("n1", "a1")); db.native_push_tokens.push(nativeTok("t1", "a1", "tok-1"));
    dbCtl.failSelect = "push_subscriptions";
    expect((await post()).status).toBe(500);
    const r = db.notifications[0];
    expect(r.push_attempts ?? 0).toBe(0); expect(r.push_prepare_failures).toBe(1); expect(r.pushed_at).toBeNull(); expect(ext.fcmDeliveries).toEqual([]);
  });
  it("[D-1] begin_push_attempt 실패(소유 확인 불가)면 그 행은 발송하지 않는다(fail-closed)", async () => {
    dbCtl.claimMode = true; dbCtl.failBegin = true;
    db.notifications.push(notif("n1", "a1")); db.native_push_tokens.push(nativeTok("t1", "a1", "tok-1"));
    await post(); expect(ext.fcmDeliveries).toEqual([]); expect(pushedAt("n1")).toBeNull();
  });
  it("[계약] 이미 pushed_at 이 있는 알림은 다시 집지 않는다(순차 재실행 멱등)", async () => {
    db.notifications.push(notif("n1", "a1")); db.native_push_tokens.push(nativeTok("t1", "a1", "tok-1"));
    await post(); await post(); await post();
    expect(ext.fcmDeliveries).toEqual(["tok-1"]);
  });
  it("[계약] 같은 내용의 알림 행이 2건이면 발송 단계는 둘 다 보낸다(중복 방지는 생성 단계 — notify_* 함수의 exists 검사 — 책임)", async () => {
    db.notifications.push(notif("n1", "a1"), notif("n2", "a1")); db.native_push_tokens.push(nativeTok("t1", "a1", "tok-1"));
    await post(); expect(ext.fcmDeliveries).toEqual(["tok-1", "tok-1"]);
  });
  it("[계약] 배치 상한 200 — 초과분은 다음 실행으로 넘어가고 오래된 것부터 처리", async () => {
    for (let i = 0; i < 205; i++) db.notifications.push({ ...notif(`n${i}`, "a1"), created_at: new Date(Date.now() - 100_000 + i).toISOString() });
    const j = await (await post()).json(); expect(j.processed).toBe(200);
    expect(db.notifications.filter((n) => n.pushed_at === null).map((n) => n.id).sort()).toEqual(["n200", "n201", "n202", "n203", "n204"]);
  });
});

describe("안전 보장", () => {
  it("모의 FCM/OAuth 호스트 외 어떤 URL 도 호출하지 않았고, 로그/응답에 토큰·계정 id 가 없다", async () => {
    db.notifications.push(notif("n1", "a1")); db.native_push_tokens.push(nativeTok("t1", "a1", "tok-secret-value"));
    ext.fcmScript = () => ({ kind: "http", status: 503, fcmStatus: "UNAVAILABLE" });
    const r = await post(); const text = JSON.stringify(await r.json()) + consoleErrors.join("\n");
    expect(ext.fetchedUrls.every((u) => ALLOWED_HOSTS.has(new URL(u).hostname))).toBe(true);
    expect(text).not.toContain("tok-secret-value"); expect(text).not.toContain("dummy-access-token"); expect(text).not.toMatch(/\ba1\b/);
  });
  it("testToken 경로도 모의 FCM 으로만 나간다(운영 큐는 건드리지 않음)", async () => {
    db.notifications.push(notif("n1", "a1"));
    const j = await (await post({ testToken: "tok-test", platform: "android" })).json();
    expect(j).toMatchObject({ testSend: true, ok: true }); expect(pushedAt("n1")).toBeNull(); expect(ext.fcmDeliveries).toEqual(["tok-test"]);
  });
});
