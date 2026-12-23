/* PERF-001/002 가설 검증(제품 코드 무변경): 실제 lib/authAccount.ts + 실제 supabase-js + 가짜 fetch.
   - 게스트: 동시 N회 getMyAccountId → RPC 몇 번?
   - 로그인: getMyAccountId 완료 직후(≈12ms) 다시 호출 → 캐시 적중인가? onAuthStateChange 이벤트 순서 기록. */
import { test, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const calls: string[] = []; const events: string[] = [];
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = () => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "u1", exp: Math.floor(Date.now() / 1000) + 3600, role: "authenticated", aud: "authenticated" })}.sig`;
const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });
let loggedIn = false; let FETCH_MS = 30;
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const u = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  calls.push(u.pathname);
  await new Promise((r) => setTimeout(r, FETCH_MS));
  if (u.pathname.startsWith("/auth/v1/user")) return loggedIn ? json({ id: "u1", aud: "authenticated", email: "mock@example.test", app_metadata: {}, user_metadata: {} }) : new Response("{}", { status: 401 });
  if (u.pathname.endsWith("/rpc/my_account_id")) return json(loggedIn ? "acc-1" : null);
  return json({});
}) as typeof fetch;

const count = (p: string) => calls.filter((c) => c.endsWith(p)).length;
test("PERF-001 게스트 동시 호출", async () => {
  const { getMyAccountId } = await import("../../../../lib/authAccount");
  calls.length = 0;
  await Promise.all(Array.from({ length: 6 }, () => getMyAccountId()));
  const guest = count("/rpc/my_account_id");
  fs.writeFileSync(path.resolve(__dirname, "../logs/perf001-guest.json"), JSON.stringify({ concurrentCalls: 6, rpcRequests: guest }, null, 1));
  expect(guest).toBeGreaterThan(0);
});

test("PERF-002 INITIAL_SESSION 가설", async () => {
  loggedIn = true;
  const { supabase } = await import("../../../../lib/supabaseClient");
  const { getMyAccountId, invalidateMyAccountIdCache } = await import("../../../../lib/authAccount");
  const { error } = await supabase.auth.setSession({ access_token: jwt(), refresh_token: "r" });
  expect(error).toBeNull();
  invalidateMyAccountIdCache(); calls.length = 0;
  const t0 = Date.now();
  const first = await getMyAccountId();                 // 소비자 A (이 호출이 invalidation 리스너를 최초 등록)
  const afterFirst = count("/rpc/my_account_id");
  supabase.auth.onAuthStateChange((e) => { events.push(`${e}@${Date.now() - t0}ms`); });   // 앱 컴포넌트가 나중에 구독하는 상황(예: SessionWatcher)
  await new Promise((r) => setTimeout(r, 12));
  const second = await getMyAccountId();                // 소비자 B (≈12ms 뒤, TTL 2s 이내)
  const afterSecond = count("/rpc/my_account_id");
  await new Promise((r) => setTimeout(r, 50));
  fs.writeFileSync(path.resolve(__dirname, "../logs/perf002-initial-session.json"), JSON.stringify({ first, second, rpcAfterFirst: afterFirst, rpcAfterSecond: afterSecond, authEventsSeenByLateSubscriber: events, note: "afterSecond>afterFirst 이면 TTL 이내 두 번째 호출이 서버로 감 = 캐시가 비워짐" }, null, 1));
});

/* 브라우저와 비슷한 타이밍(요청 100ms): 소비자 A 시작 → 12ms 뒤 소비자 B(진행 중 공유 기대) → A 완료 후 소비자 C(TTL 캐시 기대) */
test("PERF-002 타이밍 변형(진행 중/완료 직후)", async () => {
  FETCH_MS = 100; loggedIn = true;
  const { supabase } = await import("../../../../lib/supabaseClient");
  const { getMyAccountId, invalidateMyAccountIdCache } = await import("../../../../lib/authAccount");
  await supabase.auth.setSession({ access_token: jwt(), refresh_token: "r" });
  invalidateMyAccountIdCache(); calls.length = 0; events.length = 0;
  const t0 = Date.now(); const rows: Record<string, number> = {};
  const A = getMyAccountId();
  await new Promise((r) => setTimeout(r, 12));
  const B = getMyAccountId(); rows.rpcWhenBStarted = count("/rpc/my_account_id");
  await Promise.all([A, B]); rows.rpcAfterAB = count("/rpc/my_account_id");
  await new Promise((r) => setTimeout(r, 12));
  await getMyAccountId(); rows.rpcAfterC = count("/rpc/my_account_id");
  fs.writeFileSync(path.resolve(__dirname, "../logs/perf002-timing-variant.json"), JSON.stringify({ ...rows, elapsedMs: Date.now() - t0, note: "rpcAfterAB==2 → 진행 중 공유 실패, rpcAfterC>rpcAfterAB → TTL 캐시 미적중" }, null, 1));
  FETCH_MS = 30;
});
