/*
  send-web-push 원자적 점유(claim) — 실제 PostgreSQL, 독립 DB 연결 N개 동시성 테스트.
  각 worker 는 자기 PgClient(별도 커넥션, 별도 backend pid)를 쓰고 Promise.all 로 동시에 돌린다(단일 연결 직렬/PGlite 아님).
  외부 푸시 API 는 전부 가짜(MockPush) — 실제 FCM/웹푸시 호출 없음. 스키마는 운영 스키마 재현본이 아니라 notifications/accounts/토큰 테이블의
  필요한 컬럼만 담은 합성 스키마다(차이는 docs/qa/fix-sprint-20261228/push-claim/PUSH_CLAIM_REPORT.md 참고).
  "시간 경과"는 push_claim_expires_at 을 과거로 당겨 모사한다(lease 최소값이 10초라 실제 대기를 피함).
*/
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Client as PgClient } from "pg";
import { connect, dbUrl, startIsolatedPg, type Isolated } from "./helpers/isolatedPg";
import { claimBatch, runClaimedBatch, type ClaimedNotification, type RpcClient } from "../../../supabase/functions/_shared/pushClaim.ts";
import { classifyFcmError, decideNotificationOutcome, type DeliveryResult, type NotificationDecision } from "../../../supabase/functions/_shared/pushOutcome.ts";

const read = (f: string) => readFileSync(new URL("../../../" + f, import.meta.url), "utf8");
const MIGRATION = read("fix_push_notification_claim_20261228.sql");
const ROLLBACK = read("rollback_fix_push_notification_claim_20261228.sql");

const WORLD = `
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role bypassrls; end if;
end $$;
grant usage on schema public to anon, authenticated, service_role;
create table accounts(id uuid primary key default gen_random_uuid(), deactivated_at timestamptz);
create table notifications(id uuid primary key default gen_random_uuid(), recipient_account_id uuid not null references accounts(id) on delete cascade,
  kind text not null default 'announcement', title text not null default 't', body text not null default '', link text, created_at timestamptz not null default now(), pushed_at timestamptz);
create index idx_notifications_unpushed on notifications(created_at) where pushed_at is null;
create table native_push_tokens(id uuid primary key default gen_random_uuid(), account_id uuid not null references accounts(id) on delete cascade, token text not null, platform text not null default 'android');
create table push_subscriptions(id uuid primary key default gen_random_uuid(), account_id uuid not null references accounts(id) on delete cascade, endpoint text not null, p256dh text not null default 'k', auth text not null default 'a');
grant select, insert, update, delete on notifications, accounts, native_push_tokens, push_subscriptions to service_role;
`;

let iso: Isolated;
let adminConn: PgClient;
let url: string;
const conns: PgClient[] = [];
const newConn = async () => { const c = await connect(url); conns.push(c); return c; };

// ---- 가짜 외부 푸시(FCM). 토큰 문자열로 동작을 지정한다.
type Behavior = "ok" | "http429" | "http500" | "lost" | "unregistered";
class MockPush {
  deliveries: { notif: string; token: string }[] = [];   // 사용자 기기에 실제로 도달한 것으로 간주(ok, lost)
  calls = 0;
  scripts = new Map<string, (callNo: number) => Behavior>();
  delayMs = 0;
  async send(token: string, notif: string): Promise<DeliveryResult> {
    this.calls++;
    if (this.delayMs) await new Promise((r) => setTimeout(r, this.delayMs));
    const n = this.deliveries.filter((d) => d.token === token && d.notif === notif).length + 1;
    const b = (this.scripts.get(token) ?? (() => "ok" as Behavior))(this.calls);
    void n;
    if (b === "ok") { this.deliveries.push({ notif, token }); return { kind: "delivered" }; }
    if (b === "lost") { this.deliveries.push({ notif, token }); return { kind: "transient", error: "network" }; }   // 수락됐지만 응답 유실
    if (b === "http429") return classifyFcmError("RESOURCE_EXHAUSTED", 429);
    if (b === "http500") return classifyFcmError("INTERNAL", 500);
    return classifyFcmError("UNREGISTERED", 404);
  }
  countFor(notif: string) { return this.deliveries.filter((d) => d.notif === notif).length; }
}

const rpcClient = (c: PgClient, failFns: string[] = []): RpcClient => ({
  async rpc(fn, args) {
    if (failFns.includes(fn)) return { data: null, error: { message: "simulated db failure", code: "XX001" } };
    const keys = Object.keys(args);
    const named = keys.map((k, i) => `${k} => $${i + 1}`).join(", ");
    try {
      if (fn === "claim_push_batch") return { data: (await c.query(`select * from public.${fn}(${named})`, keys.map((k) => args[k]))).rows.map((r) => ({ ...r, created_at: new Date(r.created_at).toISOString() })), error: null };   // PostgREST 는 timestamptz 를 ISO 문자열로 준다
      return { data: (await c.query(`select public.${fn}(${named}) as r`, keys.map((k) => args[k]))).rows[0].r, error: null };
    } catch (e) { const er = e as { message: string; code?: string }; return { data: null, error: { message: er.message, code: er.code } }; }
  },
});

// 발송 1건: 계정 상태/기기 조회 -> 모의 발송 -> stale 삭제 -> 판정(index.ts deliverOne 과 같은 규칙, 같은 _shared 판정 함수 사용)
const makeDeliverOne = (c: PgClient, ext: MockPush, opts: { beforeSend?: (n: ClaimedNotification) => Promise<void> } = {}) =>
  async (n: ClaimedNotification): Promise<NotificationDecision> => {
    const acc = (await c.query("select deactivated_at from accounts where id=$1", [n.recipient_account_id])).rows[0];
    const toks = (await c.query("select id, token from native_push_tokens where account_id=$1 order by token", [n.recipient_account_id])).rows;
    if (acc?.deactivated_at) {
      await c.query("delete from native_push_tokens where account_id=$1", [n.recipient_account_id]);
      return { done: true, reason: "nothing_to_send" };
    }
    if (opts.beforeSend) await opts.beforeSend(n);
    const results: DeliveryResult[] = [];
    for (const t of toks) {
      const r = await ext.send(t.token, n.id);
      if (r.kind === "stale") await c.query("delete from native_push_tokens where id=$1", [t.id]);
      results.push(r);
    }
    return decideNotificationOutcome(results, Date.now() - Date.parse(n.created_at));
  };

const reset = async () => { await adminConn.query("truncate notifications, native_push_tokens, push_subscriptions, accounts cascade"); };
const mkAccount = async (tokens: string[], deactivated = false): Promise<string> => {
  const id = (await adminConn.query("insert into accounts(deactivated_at) values ($1) returning id", [deactivated ? new Date() : null])).rows[0].id;
  for (const t of tokens) await adminConn.query("insert into native_push_tokens(account_id, token) values ($1,$2)", [id, t]);
  return id;
};
const mkNotifs = async (account: string, n: number, ageMin = 0): Promise<string[]> => (await adminConn.query(
  `insert into notifications(recipient_account_id, title, created_at) select $1, 'n'||g, now() - make_interval(mins => $3) - make_interval(secs => ($2 - g)) from generate_series(1,$2) g returning id`, [account, n, ageMin])).rows.map((r) => r.id);
// 시간 경과 모사: 재시도 백오프(push_retry_after)를 지난 것으로 만든다.
const advance = () => adminConn.query("update notifications set push_retry_after = null where pushed_at is null");
const row = async (id: string) => (await adminConn.query("select * from notifications where id=$1", [id])).rows[0];
const expire = (ids?: string[]) => adminConn.query(`update notifications set push_claim_expires_at = now() - interval '1 second' where push_claim_token is not null and pushed_at is null ${ids ? "and id = any($1)" : ""}`, ids ? [ids] : []);

// worker 하나: 자기 커넥션으로 배치가 빌 때까지 반복(claim -> 발송 -> 완료)
async function workerLoop(c: PgClient, ext: MockPush, limit: number) {
  const client = rpcClient(c);
  let claimedTotal = 0; const claimedIds: string[] = [];
  for (let guard = 0; guard < 50; guard++) {
    const cl = await claimBatch(client, { limit });
    if (cl.mode !== "claim" || cl.rows.length === 0) break;
    claimedTotal += cl.rows.length; claimedIds.push(...cl.rows.map((r) => r.id));
    await runClaimedBatch(client, cl, makeDeliverOne(c, ext));
  }
  return { claimedTotal, claimedIds };
}

beforeAll(async () => {
  iso = await startIsolatedPg("notif");
  adminConn = await connect(iso.adminUrl);
  await adminConn.query("create database push_claim_t");
  url = dbUrl(iso.adminUrl, "push_claim_t");
  await adminConn.end();
  adminConn = await connect(url);
  await adminConn.query(WORLD);
  await adminConn.query(MIGRATION);
});
afterAll(async () => {
  for (const c of conns) await c.end().catch(() => {});
  await adminConn?.end().catch(() => {});
  iso?.stop();
});
beforeEach(reset);

describe("동시 점유 — 독립 DB 연결", () => {
  for (const workers of [2, 5]) {
    it(`worker ${workers}개(독립 커넥션 ${workers}개) 동시 실행: 알림당 기기당 정확히 1회 발송, 점유 집합 서로소`, async () => {
      const acc = await mkAccount(["tokA", "tokB"]);
      const ids = await mkNotifs(acc, 100);
      const ext = new MockPush();
      const cs = await Promise.all(Array.from({ length: workers }, newConn));
      const pids = await Promise.all(cs.map(async (c) => (await c.query("select pg_backend_pid() p")).rows[0].p));
      expect(new Set(pids).size).toBe(workers);   // 서로 다른 backend = 독립 연결
      const res = await Promise.all(cs.map((c) => workerLoop(c, ext, 20)));
      const all = res.flatMap((r) => r.claimedIds);
      expect(all.length).toBe(100);
      expect(new Set(all).size).toBe(100);   // 중복 점유 없음
      for (const id of ids) expect(ext.countFor(id)).toBe(2);   // 기기 2대 x 1회
      expect((await adminConn.query("select count(*)::int c from notifications where pushed_at is null")).rows[0].c).toBe(0);
      expect(res.filter((r) => r.claimedTotal > 0).length).toBeGreaterThan(1);   // 실제로 나눠 처리됨
    });
  }

  it("한 worker 가 점유 트랜잭션을 열어 둔 채(미커밋)여도 다른 연결의 claim 은 대기 없이 서로 다른 행을 가진다(SKIP LOCKED)", async () => {
    const acc = await mkAccount(["tokA"]);
    await mkNotifs(acc, 10);
    const a = await newConn(); const b = await newConn();
    await a.query("begin");
    const ra = (await a.query("select id from public.claim_push_batch(4, 300, 5)")).rows.map((r) => r.id);
    const t0 = Date.now();
    const rb = (await b.query("select id from public.claim_push_batch(10, 300, 5)")).rows.map((r) => r.id);
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(ra.length).toBe(4);
    expect(rb.length).toBe(6);
    expect(ra.filter((x) => rb.includes(x))).toEqual([]);
    await a.query("commit");
  });
});

describe("중단·lease·늦은 worker", () => {
  it("발송 전 중단: lease 안에서는 다른 worker 가 못 집고, 만료 후 회수해 1회 발송", async () => {
    const acc = await mkAccount(["tokA"]); const [id] = await mkNotifs(acc, 1);
    const ext = new MockPush(); const a = await newConn(); const b = await newConn();
    const crashed = await claimBatch(rpcClient(a));   // A: 점유 후 아무것도 못 하고 사라짐
    expect(crashed.mode === "claim" && crashed.rows.length).toBe(1);
    const during = await claimBatch(rpcClient(b));
    expect(during.mode === "claim" && during.rows.length).toBe(0);
    await expire();
    const r = await workerLoop(b, ext, 200);
    expect(r.claimedTotal).toBe(1);
    expect(ext.countFor(id)).toBe(1);
    expect((await row(id)).push_attempts).toBe(1);   // v2: 점유만으로는 발송 시도가 아니다 — 실제 발송 1회 = 시도 1
  });

  it("[at-least-once] 발송 중 중단(기기 일부 발송 후 사라짐): 회수 후 재발송 — 이미 받은 기기에 중복 도달(exactly-once 아님)", async () => {
    const acc = await mkAccount(["tokA", "tokB"]); const [id] = await mkNotifs(acc, 1);
    const ext = new MockPush(); const a = await newConn(); const b = await newConn();
    const cl = await claimBatch(rpcClient(a));
    expect(cl.mode).toBe("claim");
    await ext.send("tokA", id);   // A 가 첫 기기에 보낸 직후 프로세스 종료(완료 기록 없음)
    await expire();
    await workerLoop(b, ext, 200);
    expect(ext.deliveries.filter((d) => d.token === "tokA").length).toBe(2);   // 중복(허용된 at-least-once 비용)
    expect(ext.deliveries.filter((d) => d.token === "tokB").length).toBe(1);
  });

  it("늦게 끝난 worker: 재점유된 행은 토큰 불일치로 무시되고 B 의 기록이 유지된다", async () => {
    const acc = await mkAccount(["tokA"]); const [id] = await mkNotifs(acc, 1);
    const ext = new MockPush(); const a = await newConn(); const b = await newConn();
    const ca = await claimBatch(rpcClient(a));
    if (ca.mode !== "claim") throw new Error("claim");
    await expire();
    await workerLoop(b, ext, 200);   // B 가 재점유 후 완료
    const pushedByB = (await row(id)).pushed_at;
    const late = await runClaimedBatch(rpcClient(a), ca, async () => ({ done: true, reason: "delivered" }));
    expect(late.completed).toEqual([]);
    expect(late.lostClaim).toEqual([id]);
    expect((await row(id)).pushed_at.getTime()).toBe(pushedByB.getTime());
    // 늦은 release 도 B 의 상태를 건드리지 않는다
    const rel = await rpcClient(a).rpc("release_push_batch", { p_ids: [id], p_claim_token: ca.token, p_error: "late" });
    expect(rel.data).toEqual([]);
  });

  it("lease 만료 후에도 아무도 재점유하지 않았다면 늦은 worker 의 완료가 정상 반영된다(불필요한 재발송 방지)", async () => {
    const acc = await mkAccount(["tokA"]); const [id] = await mkNotifs(acc, 1);
    const ext = new MockPush(); const a = await newConn();
    const ca = await claimBatch(rpcClient(a));
    if (ca.mode !== "claim") throw new Error("claim");
    await expire();
    const rep = await runClaimedBatch(rpcClient(a), ca, makeDeliverOne(a, ext));
    expect(rep.completed).toEqual([id]);
    expect((await row(id)).pushed_at).not.toBeNull();
    expect(ext.countFor(id)).toBe(1);
  });

  it("점유 상태에서 사전 단계 실패 후 release: 다음 분(만료 대기 없이) 바로 재시도 가능", async () => {
    const acc = await mkAccount(["tokA"]); const [id] = await mkNotifs(acc, 1);
    const a = await newConn(); const cl = await claimBatch(rpcClient(a));
    if (cl.mode !== "claim") throw new Error("claim");
    await rpcClient(a).rpc("release_push_batch", { p_ids: [id], p_claim_token: cl.token, p_error: "prepare_failed", p_kind: "prepare_failed" });
    const again = await claimBatch(rpcClient(a));
    expect(again.mode === "claim" && again.rows.length).toBe(1);
    const r = await row(id); expect(r.push_attempts).toBe(0); expect(r.push_prepare_failures).toBe(1);   // 준비 실패는 발송 시도가 아니다
  });
});

describe("실패·재시도·불확실한 결과", () => {
  it("외부 429/500: 완료 기록 없이 release, 재시도에서 성공하면 1회 전달(토큰 유지)", async () => {
    const acc = await mkAccount(["tokA"]); const [id] = await mkNotifs(acc, 1);
    const ext = new MockPush(); const w = await newConn();
    let call = 0; ext.scripts.set("tokA", () => (++call === 1 ? "http429" : call === 2 ? "http500" : "ok"));
    for (let i = 0; i < 3; i++) { await workerLoop(w, ext, 200); await advance(); }
    expect(ext.countFor(id)).toBe(1);
    const r = await row(id); expect(r.push_attempts).toBe(3); expect(r.pushed_at).not.toBeNull();
    expect((await adminConn.query("select count(*)::int c from native_push_tokens")).rows[0].c).toBe(1);
  });

  it("시도 상한(5): 계속 실패하면 5회 후 포기(attempts_exhausted)하고 외부 호출이 멈춘다", async () => {
    const acc = await mkAccount(["tokA"]); const [id] = await mkNotifs(acc, 1);
    const ext = new MockPush(); const w = await newConn(); ext.scripts.set("tokA", () => "http500");
    for (let i = 0; i < 8; i++) { await workerLoop(w, ext, 200); await advance(); }
    expect(ext.calls).toBe(5);
    const r = await row(id); expect(r.pushed_at).not.toBeNull(); expect(r.push_last_error).toBe("attempts_exhausted"); expect(r.push_outcome).toBe("attempts_exhausted");   // 성공(delivered)이 아니라는 표식
  });

  it("[R3 잔여 위험] 응답 유실(서버는 수락): 재시도로 같은 기기에 2회 도달 — 점유만으로는 막을 수 없음", async () => {
    const acc = await mkAccount(["tokA"]); const [id] = await mkNotifs(acc, 1);
    const ext = new MockPush(); const w = await newConn(); let n = 0; ext.scripts.set("tokA", () => (++n === 1 ? "lost" : "ok"));
    await workerLoop(w, ext, 200); await advance(); await workerLoop(w, ext, 200);
    expect(ext.countFor(id)).toBe(2);
  });

  it("[R4 잔여 위험] 발송 성공 후 완료 기록 DB 실패: 행은 lease 동안 재점유 불가, 만료 후 재발송(중복 가능)", async () => {
    const acc = await mkAccount(["tokA"]); const [id] = await mkNotifs(acc, 1);
    const ext = new MockPush(); const a = await newConn(); const b = await newConn();
    const cl = await claimBatch(rpcClient(a));
    if (cl.mode !== "claim") throw new Error("claim");
    const rep = await runClaimedBatch(rpcClient(a, ["complete_push_batch"]), cl, makeDeliverOne(a, ext));
    expect(rep.finalizeError).toMatch(/simulated/);
    expect(ext.countFor(id)).toBe(1);
    expect((await claimBatch(rpcClient(b)) as { rows: unknown[] }).rows.length).toBe(0);   // lease 중 재발송 없음(구 코드는 다음 분 즉시 재발송)
    await expire();
    await workerLoop(b, ext, 200);
    expect(ext.countFor(id)).toBe(2);
  });

  it("다중 기기 부분 성공: 한 기기만 성공해도 완료(실패 기기는 재시도 안 함 — R2 기존 정책 유지, 별도 승인 항목)", async () => {
    const acc = await mkAccount(["tokA", "tokB"]); const [id] = await mkNotifs(acc, 1);
    const ext = new MockPush(); const w = await newConn(); ext.scripts.set("tokB", () => "http500");
    await workerLoop(w, ext, 200); await workerLoop(w, ext, 200);
    expect(ext.deliveries.map((d) => d.token)).toEqual(["tokA"]);
    expect((await row(id)).pushed_at).not.toBeNull();
  });

  it("deliverOne 예외: 해당 알림만 재시도로 풀리고 같은 배치의 다른 알림은 완료", async () => {
    const acc = await mkAccount(["tokA"]); const ids = await mkNotifs(acc, 2);
    const w = await newConn(); const ext = new MockPush();
    const cl = await claimBatch(rpcClient(w)); if (cl.mode !== "claim") throw new Error("claim");
    const inner = makeDeliverOne(w, ext);
    const rep = await runClaimedBatch(rpcClient(w), cl, async (n) => { if (n.id === ids[0]) throw new Error("boom"); return inner(n); });
    expect(rep.deliverErrors).toBe(1); expect(rep.completed).toEqual([ids[1]]); expect(rep.released).toEqual([ids[0]]);
  });
});

describe("계정·토큰·배치", () => {
  it("토큰 삭제 경합: 발송 직전 다른 연결이 토큰을 지워도(발송 대상엔 남음) 오류 없이 완료, stale 삭제는 멱등", async () => {
    const acc = await mkAccount(["tokA"]); const [id] = await mkNotifs(acc, 1);
    const w = await newConn(); const other = await newConn(); const ext = new MockPush(); ext.scripts.set("tokA", () => "unregistered");
    const cl = await claimBatch(rpcClient(w)); if (cl.mode !== "claim") throw new Error("claim");
    const rep = await runClaimedBatch(rpcClient(w), cl, makeDeliverOne(w, ext, { beforeSend: async () => { await other.query("delete from native_push_tokens"); } }));
    expect(rep.finalizeError).toBeNull();
    expect((await row(id)).pushed_at).not.toBeNull();
  });

  it("탈퇴 계정: 외부 발송 0건, 토큰 정리, 완료 처리(2 worker 동시)", async () => {
    const acc = await mkAccount(["tokA"], true); const ids = await mkNotifs(acc, 6);
    const ext = new MockPush(); const [a, b] = await Promise.all([newConn(), newConn()]);
    await Promise.all([workerLoop(a, ext, 3), workerLoop(b, ext, 3)]);
    expect(ext.calls).toBe(0);
    expect((await adminConn.query("select count(*)::int c from native_push_tokens")).rows[0].c).toBe(0);
    expect((await adminConn.query("select count(*)::int c from notifications where pushed_at is not null and id = any($1)", [ids])).rows[0].c).toBe(6);
  });

  it("배치 상한: 250건 중 한 번에 200건만, 오래된 것부터", async () => {
    const acc = await mkAccount(["tokA"]); await mkNotifs(acc, 250);
    const w = await newConn(); const cl = await claimBatch(rpcClient(w), { limit: 200 });
    if (cl.mode !== "claim") throw new Error("claim");
    expect(cl.rows.length).toBe(200);
    const oldest50 = (await adminConn.query("select id from notifications order by created_at limit 200")).rows.map((r) => r.id);
    expect(new Set(cl.rows.map((r) => r.id))).toEqual(new Set(oldest50));
  });

  it("권한: service_role 만 RPC 실행 가능(anon/authenticated 거부)", async () => {
    const c = await newConn();
    await c.query("set role service_role"); await c.query("select * from public.claim_push_batch(1, 60, 5)"); await c.query("reset role");
    for (const role of ["anon", "authenticated"]) {
      await c.query(`set role ${role}`);
      await expect(c.query("select * from public.claim_push_batch(1, 60, 5)")).rejects.toThrow(/permission denied/);
      await c.query("reset role");
    }
  });
});

describe("호환성·적용·롤백·성능", () => {
  it("구 스키마(함수 없음)에서는 claimBatch 가 legacy_required 를 돌려준다 / 롤백 후 구 방식 발송이 그대로 동작 / 재적용 가능", async () => {
    const acc = await mkAccount(["tokA"]); const [id] = await mkNotifs(acc, 1);
    const c = await newConn();
    await adminConn.query(ROLLBACK);
    expect((await claimBatch(rpcClient(c))).mode).toBe("legacy_required");
    // 구 Edge Function 동작(조회 -> 일괄 pushed_at)이 롤백된 스키마에서 그대로 가능
    const pend = (await c.query("select id from notifications where pushed_at is null order by created_at limit 200")).rows;
    expect(pend.length).toBe(1);
    await c.query("update notifications set pushed_at=now() where id = any($1)", [pend.map((r) => r.id)]);
    await adminConn.query(MIGRATION);
    await adminConn.query(MIGRATION);   // 재실행 안전
    expect((await row(id)).pushed_at).not.toBeNull();
  });

  it("신 스키마 적용 전부터 있던 행(점유 컬럼 기본값)을 새 함수가 점유하고, 구 방식 worker 도 새 스키마에서 동작한다", async () => {
    const acc = await mkAccount(["tokA"]); const ids = await mkNotifs(acc, 3);
    const old = await newConn();
    // 구 코드: 점유를 모르고 pushed_at 만 본다
    const pend = (await old.query("select id from notifications where pushed_at is null order by created_at limit 2")).rows.map((r) => r.id);
    await old.query("update notifications set pushed_at=now() where id = any($1)", [pend]);
    const cl = await claimBatch(rpcClient(old));
    expect(cl.mode === "claim" && cl.rows.map((r) => r.id)).toEqual(ids.filter((i) => !pend.includes(i)));
  });

  it("EXPLAIN/처리량: 10만 행(대부분 발송 완료) 중 미발송 소수 — 기존 부분 인덱스 사용, claim 호출 시간 기록", async () => {
    const acc = await mkAccount(["tokA"]);
    await adminConn.query(`insert into notifications(recipient_account_id, title, created_at, pushed_at) select $1, 'old', now() - make_interval(secs => g), now() from generate_series(1,100000) g`, [acc]);
    await mkNotifs(acc, 300);
    await adminConn.query("analyze notifications");
    const plan = (await adminConn.query(`explain (analyze, costs off, timing off) select id from public.notifications where pushed_at is null and push_attempts < 5
      and (push_claim_expires_at is null or push_claim_expires_at < now()) order by created_at limit 200 for update skip locked`)).rows.map((r) => r["QUERY PLAN"]).join("\n");
    console.log("[EXPLAIN]\n" + plan);
    expect(plan).toMatch(/idx_notifications_unpushed/);
    expect(plan).not.toMatch(/Seq Scan/);
    const t0 = Date.now(); const c = await newConn();
    const rows = (await c.query("select id from public.claim_push_batch(200, 300, 5)")).rows;
    console.log(`[THROUGHPUT] claim(200) over 100300 rows: ${Date.now() - t0}ms`);
    expect(rows.length).toBe(200);
  });
});

describe("v2: lease 초과·소유 재검증·결과 불명·준비 실패 (2027-01-02)", () => {
  it("[D-1] 늦은 worker: lease 만료 후 다른 worker 가 재점유하면, 원래 worker 는 begin_push_attempt=false 로 나머지 행을 외부 발송하지 않는다", async () => {
    const acc = await mkAccount(["tokA"]); const ids = await mkNotifs(acc, 4);
    const ext = new MockPush(); const a = await newConn(); const b = await newConn();
    const clA = await claimBatch(rpcClient(a), { limit: 4 });
    if (clA.mode !== "claim") throw new Error("claim");
    let slow = 0;
    const deliverA = makeDeliverOne(a, ext, { beforeSend: async () => {
      // A 가 첫 행을 처리하는 동안 lease 가 만료되고 B 가 나머지를 재점유해 끝까지 처리한다(A 가 멈춘 시간 모사)
      if (++slow === 1) { await expire(); await workerLoop(b, ext, 200); }
    } });
    const rep = await runClaimedBatch(rpcClient(a), clA, deliverA);
    for (const id of ids) expect(ext.countFor(id), id).toBeLessThanOrEqual(2);
    // 핵심: A 가 소유를 잃은 뒤에는 새 행을 시작하지 않았다 → A 의 발송은 '이미 시작한 첫 행' 1건뿐
    expect(rep.attempted).toBe(1); expect(rep.lostClaim.length).toBeGreaterThanOrEqual(3);
    expect(ext.deliveries.length).toBe(ids.length + 1);          // B 가 4건 전부 + A 가 시작해 둔 1건(중복 1건 = 알려진 창)
    for (const id of ids) expect((await row(id)).pushed_at).not.toBeNull();
  });

  it("[D-1] 처리 시간 예산 초과: 남은 행은 발송하지 않고 카운터 변화 없이 해제(unstarted)되어 즉시 재점유 가능", async () => {
    const acc = await mkAccount(["tokA"]); const ids = await mkNotifs(acc, 5);
    const ext = new MockPush(); const a = await newConn();
    const cl = await claimBatch(rpcClient(a), { limit: 5 });
    if (cl.mode !== "claim") throw new Error("claim");
    let t = 0; const rep = await runClaimedBatch(rpcClient(a), cl, makeDeliverOne(a, ext), { budgetMs: 1000, now: () => (t += 600) });
    expect(rep.attempted).toBeLessThan(5); expect(rep.unstarted.length).toBe(5 - rep.attempted);
    for (const id of rep.unstarted) { const r = await row(id); expect(r.push_attempts).toBe(0); expect(r.push_claim_token).toBeNull(); expect(ext.countFor(id)).toBe(0); }
    const again = await claimBatch(rpcClient(a), { limit: 5 });
    expect(again.mode === "claim" && again.rows.length).toBe(rep.unstarted.length);
    void ids;
  });

  it("[D-2] 준비 실패가 반복돼도 발송 시도 횟수는 0, 상한(30)에 닿으면 prepare_failed_exhausted 로 종료(성공 아님)", async () => {
    const acc = await mkAccount(["tokA"]); const [id] = await mkNotifs(acc, 1);
    const a = await newConn();
    await adminConn.query("update notifications set push_prepare_failures = 29 where id=$1", [id]);
    const cl = await claimBatch(rpcClient(a)); if (cl.mode !== "claim") throw new Error("claim");
    await rpcClient(a).rpc("release_push_batch", { p_ids: [id], p_claim_token: cl.token, p_error: "prepare_failed", p_kind: "prepare_failed" });
    const next = await claimBatch(rpcClient(a));
    expect(next.mode === "claim" && next.rows.length).toBe(0);
    const r = await row(id); expect(r.push_attempts).toBe(0); expect(r.pushed_at).not.toBeNull(); expect(r.push_outcome).toBe("prepare_failed_exhausted");
  });

  it("[D-2] 종료 사유 구분: 삭제된 기기만 있으면 permanent, 기기 없음은 nothing_to_send, 성공만 delivered", async () => {
    const accOk = await mkAccount(["tokOk"]), accGone = await mkAccount(["tokGone"]), accNone = await mkAccount([]);
    const [okId] = await mkNotifs(accOk, 1), [goneId] = await mkNotifs(accGone, 1), [noneId] = await mkNotifs(accNone, 1);
    const ext = new MockPush(); ext.scripts.set("tokGone", () => "unregistered"); const w = await newConn();
    await workerLoop(w, ext, 200);
    expect((await row(okId)).push_outcome).toBe("delivered");
    expect((await row(goneId)).push_outcome).toBe("permanent");
    expect((await row(noneId)).push_outcome).toBe("nothing_to_send");
  });

  it("[결과 불명] 발송 시작 후 기록 없이 worker 소멸: 1회만 재시도(중복 상한 2회), 두 번째도 소멸하면 unknown_result 로 종료", async () => {
    const acc = await mkAccount(["tokA"]); const [id] = await mkNotifs(acc, 1);
    const ext = new MockPush(); const a = await newConn(); const b = await newConn();
    const c1 = await claimBatch(rpcClient(a)); if (c1.mode !== "claim") throw new Error("claim");
    await rpcClient(a).rpc("begin_push_attempt", { p_id: id, p_claim_token: c1.token, p_lease_seconds: 120 });   // 발송 직전까지 진행 후 소멸
    await expire();
    const c2 = await claimBatch(rpcClient(b)); if (c2.mode !== "claim") throw new Error("claim");
    expect(c2.rows.length).toBe(1); expect((await row(id)).push_unknown_results).toBe(1);
    await rpcClient(b).rpc("begin_push_attempt", { p_id: id, p_claim_token: c2.token, p_lease_seconds: 120 });   // 또 소멸
    await expire();
    const c3 = await claimBatch(rpcClient(b));
    expect(c3.mode === "claim" && c3.rows.length).toBe(0);
    const r = await row(id); expect(r.pushed_at).not.toBeNull(); expect(r.push_outcome).toBe("unknown_result");
    expect(ext.calls).toBe(0);
  });

  it("[D-4] 200건 초과 적체(250건) + 독립 연결 5 worker, 배치 50: 모든 알림이 정확히 1회 도달(경합 중 중복 0) 하고 전부 종료", async () => {
    const acc = await mkAccount(["tokA"]); const ids = await mkNotifs(acc, 250);
    const ext = new MockPush(); ext.delayMs = 1; const ws = await Promise.all([1, 2, 3, 4, 5].map(() => newConn()));
    const res = await Promise.all(ws.map((w) => workerLoop(w, ext, 50)));
    expect(res.reduce((n, r) => n + r.claimedTotal, 0)).toBe(250);
    for (const id of ids) expect(ext.countFor(id), id).toBe(1);
    expect((await adminConn.query("select count(*)::int c from notifications where pushed_at is null")).rows[0].c).toBe(0);
    expect((await adminConn.query("select count(*)::int c from notifications where push_outcome = 'delivered'")).rows[0].c).toBe(250);
  });

  it("[D-4] 다기기 부분 성공: 한 기기 성공·한 기기 일시 실패 → 완료(delivered), 실패 기기 재시도 없음(중복 방지 정책)", async () => {
    const acc = await mkAccount(["tokA", "tokB"]); const [id] = await mkNotifs(acc, 1);
    const ext = new MockPush(); ext.scripts.set("tokB", () => "http500"); const w = await newConn();
    await workerLoop(w, ext, 200); await advance(); await workerLoop(w, ext, 200);
    expect(ext.deliveries.filter((d) => d.notif === id).map((d) => d.token)).toEqual(["tokA"]);
    expect((await row(id)).push_outcome).toBe("delivered");
  });

  it("[D-4] 탈퇴 계정 발송 차단 + 토큰 삭제 경합: 발송 0회, nothing_to_send 로 종료", async () => {
    const acc = await mkAccount(["tokA"], true); const [id] = await mkNotifs(acc, 1);
    const ext = new MockPush(); const a = await newConn(); const b = await newConn();
    await Promise.all([workerLoop(a, ext, 50), workerLoop(b, ext, 50), adminConn.query("delete from native_push_tokens")]);
    expect(ext.calls).toBe(0); expect((await row(id)).push_outcome).toBe("nothing_to_send");
  });

  it("[D-4] 구 버전(점유를 모르는 worker)과 신 버전 혼재: 구 worker 가 먼저 집으면 신 worker 는 pushed_at 으로 걸러지고, 신이 점유 중인 행을 구가 보낼 수 있다(전환 구간 중복 창)", async () => {
    const acc = await mkAccount(["tokA"]); const [id] = await mkNotifs(acc, 1);
    const ext = new MockPush(); const nw = await newConn(); const old = await newConn();
    const cl = await claimBatch(rpcClient(nw)); if (cl.mode !== "claim") throw new Error("claim");         // 신: 점유(아직 발송 전)
    const pend = (await old.query("select id from notifications where pushed_at is null")).rows;            // 구: 점유를 모르고 같은 행을 본다
    expect(pend.map((r) => r.id)).toEqual([id]);
    await ext.send("tokA", id); await old.query("update notifications set pushed_at=now() where id=$1", [id]);   // 구가 발송+기록
    const rep = await runClaimedBatch(rpcClient(nw), cl, makeDeliverOne(nw, ext));
    expect(rep.attempted).toBe(0); expect(rep.lostClaim).toEqual([id]);   // 신은 begin 에서 종료된 행임을 알아 발송하지 않는다
    expect(ext.countFor(id)).toBe(1);
  });

  it("[D-5] 권한: anon/authenticated 는 새 RPC 4개와 새 컬럼에 접근할 수 없고 service_role 만 실행 가능", async () => {
    const q = (sql: string) => adminConn.query(sql).then((r) => r.rows[0]);
    const fns = ["claim_push_batch(integer,integer,integer,integer,integer)", "begin_push_attempt(uuid,uuid,integer)", "complete_push_batch(uuid[],uuid,text)", "release_push_batch(uuid[],uuid,text,text)"];
    for (const f of fns) {
      const r = await q(`select has_function_privilege('anon','public.${f}','execute') a, has_function_privilege('authenticated','public.${f}','execute') u, has_function_privilege('service_role','public.${f}','execute') s`);
      expect(r, f).toEqual({ a: false, u: false, s: true });
    }
  });
});
