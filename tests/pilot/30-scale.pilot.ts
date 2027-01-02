// Batch K — 센터 규모별(30/100/300/1,000명) 목록·집계의 완전성(누락/중복)과 응답시간. 로컬 격리 환경의 수치이며 운영 용량 추정이 아니다.
import { beforeAll, describe, expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import { fetchMembers } from "../../lib/members";
import { fetchBookableMembers, fetchClasses, createClass } from "../../lib/classes";
import { fetchPayments, fetchDashboardSummary } from "../../lib/sales";
import { fetchCenterOrders } from "../../lib/orders";
import { reserveClass } from "../../lib/reservations";
import { createClient } from "@supabase/supabase-js";
import { CFG, SUPABASE_URL, ANON_KEY } from "../../scripts/pilot-qa/env.mjs";
import { ensureSeed, type Seed } from "./seed";
import { as, kstDate, slot, sql } from "./harness";

const SIZES = [30, 100, 300, 1000];
const report: Record<string, unknown>[] = [];
let s: Seed;

// 규모 데이터는 SQL 로 한 번에 만든다(앱 경로 검증은 seed 가 담당). 센터마다 회원 n, 수강권 n×1.2, 매출 n×2, 이번 달 수업 300(반복 수업 밀집).
function bulk(n: number): string {
  const name = `규모${n}`;
  const existing = sql(`select id from centers where name='${name}'`);
  if (existing) return existing;
  sql(`
    insert into centers (name, status) values ('${name}', 'approved');
    insert into manager_centers (account_id, center_id, role_id, status)
      select '${s.ownerA.accountId}', c.id, r.id, 'active' from centers c join center_roles r on r.center_id=c.id and r.is_owner where c.name='${name}';
    set session_replication_role = replica;
    create temp table t as select gen_random_uuid() uid, gen_random_uuid() aid, gen_random_uuid() pid, i from generate_series(1,${n}) i;
    insert into auth.users (id, email) select uid, 's${n}-'||i||'@pilot.test' from t;
    insert into accounts (id, auth_id, name, phone) select aid, uid, '규모회원'||lpad(i::text,4,'0'), '019'||lpad((${n}*10000+i)::text,8,'0') from t;
    insert into profiles (id, account_id, name, is_primary) select pid, aid, '규모회원'||lpad(i::text,4,'0'), true from t;
    insert into center_members (center_id, profile_id, status, registered_at) select (select id from centers where name='${name}'), pid, 'active', now() - (i||' minutes')::interval from t;
    insert into memberships (profile_id, center_id, product_name, pass_type, total_count, remaining_count, status)
      select pid, (select id from centers where name='${name}'), '규모권', 'count', 10, 5, 'active' from t
      union all select pid, (select id from centers where name='${name}'), '추가권', 'count', 10, 5, 'active' from t where i % 5 = 0;
    insert into payments (center_id, profile_id, sale_type, revenue_category, cash_amount, total_amount, status, paid_at)
      select (select id from centers where name='${name}'), pid, 'new', 'membership', 1000, 1000, 'paid', now() from t, generate_series(1,2);
    insert into orders (center_id, profile_id, product_name, amount, pay_method, status)
      select (select id from centers where name='${name}'), pid, '규모권', 1000, 'direct', 'pending' from t;
    insert into classes (center_id, title, start_time, end_time, capacity, class_format, recurring_group_id)
      select (select id from centers where name='${name}'), '반복'||(g%10), date_trunc('month', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul' + ((g%27)||' days')::interval + ((9 + g/27)||' hours')::interval,
             date_trunc('month', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul' + ((g%27)||' days')::interval + ((10 + g/27)||' hours')::interval, 10, 'group', md5('${name}'||(g%10))::uuid
      from generate_series(0,299) g;
  `);
  return sql(`select id from centers where name='${name}'`);
}

const rest = async () => ((await (await fetch(`http://127.0.0.1:${CFG.gatewayPort}/__stats`)).json()) as { rest: number; restErrors: number });
async function measure<T>(size: number, label: string, fn: () => Promise<T>, size_of: (r: T) => number, expected: number) {
  const a = await rest(); const t0 = performance.now();
  let got = -1, error = "";
  try { got = size_of(await fn()); } catch (e) { error = (e as Error).message; }
  const ms = Math.round(performance.now() - t0); const b = await rest();
  report.push({ size, label, ms, requests: b.rest - a.rest, errors: b.restErrors - a.restErrors, expected, got, error });
}

beforeAll(async () => { s = await ensureSeed(50); });

describe("K. 규모별 완전성·응답시간", () => {
  it("30/100/300/1,000명 센터의 목록·집계에 누락이 없다", async () => {
    const ids = SIZES.map((n) => [n, bulk(n)] as const);
    await as(s.ownerA.email);
    const from = kstDate().slice(0, 8) + "01";
    const to = kstDate().slice(0, 8) + "31".replace("31", String(new Date(Number(from.slice(0, 4)), Number(from.slice(5, 7)), 0).getDate()));
    for (const [n, center] of ids) {
      await measure(n, "회원 목록", () => fetchMembers(center), (r) => new Set(r.map((x) => x.profileId)).size, n);
      await measure(n, "예약 대상 회원", () => fetchBookableMembers(center), (r) => r.length, n);
      await measure(n, "예약 대상 수강권", () => fetchBookableMembers(center), (r) => r.reduce((a, x) => a + x.memberships.length, 0), n + Math.floor(n / 5));
      await measure(n, "월 수업 300건", () => fetchClasses(center, from, to), (r) => r.length, 300);
      await measure(n, "매출 목록", () => fetchPayments(center, from, kstDate()), (r) => r.length, n * 2);
      await measure(n, "매출 요약", () => fetchDashboardSummary(center, from, kstDate()), (r) => r.periodRevenue, n * 2000);
      await measure(n, "대기 주문", () => fetchCenterOrders(center, "pending"), (r) => r.length, n);
    }
    writeFileSync("test-results/pilot/scale.json", JSON.stringify(report, null, 1));
    const missing = report.filter((r) => r.got !== r.expected);
    expect(missing.map((r) => `${r.size}명 ${r.label}: ${r.got}/${r.expected} ${r.error}`)).toEqual([]);
  });

  it("여러 회원이 동시에 예약해도 정원을 넘지 않고 중복 차감이 없다", async () => {
    await as(s.ownerA.email);
    const c = await createClass(s.centerA, { title: "동시예약", ...slot(24 * 12), capacity: 10, allowGoods: true });
    const buyers = s.members.slice(0, 30);
    const clients = await Promise.all(buyers.map(async (m) => {
      const cl = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: m.email } });
      await cl.auth.signInWithPassword({ email: m.email, password: CFG.password });
      return cl;
    }));
    const before = Number(sql(`select sum(remaining_count) from memberships where center_id='${s.centerA}'`));
    const t0 = performance.now();
    const results = await Promise.all(clients.map((cl) => cl.rpc("reserve_class", { p_class_id: c, p_profile_id: null })));
    const ms = Math.round(performance.now() - t0);
    const confirmed = Number(sql(`select count(*) from reservations where class_id='${c}' and status='confirmed'`));
    const dup = Number(sql(`select count(*) from (select profile_id from reservations where class_id='${c}' and status<>'cancelled' group by 1 having count(*)>1) x`));
    const used = before - Number(sql(`select sum(remaining_count) from memberships where center_id='${s.centerA}'`));
    writeFileSync("test-results/pilot/concurrency.json", JSON.stringify({ requests: 30, ms, confirmed, dup, used, rejected: results.filter((r) => r.error).length }));
    expect(confirmed).toBe(10);
    expect(dup).toBe(0);
    expect(used).toBe(Number(sql(`select count(*) from reservations where class_id='${c}' and status='confirmed' and membership_id in (select id from memberships where remaining_count is not null)`)));
    void reserveClass;
  });
});
