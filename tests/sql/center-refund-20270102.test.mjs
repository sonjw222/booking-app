// 직접결제 환불 SQL 후보(2027-01-02, 운영 미적용) — 격리 PostgreSQL(PGlite). 운영 접근 없음.
// "수정 전" 은 rollback 파일의 운영 원본 _refund_membership_core 로 결함(셀프 환불 성공)을 재현한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE + '/dist/index.js').href : '@electric-sql/pglite');
const read = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const FIX = read('fix_center_paid_self_refund_block_20270102.sql');
const ROLLBACK = read('rollback_fix_center_paid_self_refund_block_20270102.sql');
const ADD = read('add_center_refund_record_20270102.sql');
const SCHEMA = read('tests/sql/fixtures/refund-20270102/schema.sql');
const REFUND_SCHEMA = read('tests/sql/fixtures/refund-20270102/refund-functions.sql');
const CORE = ROLLBACK.match(/CREATE OR REPLACE FUNCTION[\s\S]*?AS (\$\w*\$)[\s\S]*?\1/)[0] + ';';

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C = id(1), OTHER = id(2);
const ACC = { owner: id(10), clerk: id(11), noperm: id(12), otherOwner: id(13), member: id(20) };
const PROF = id(99);

async function world({ fixed = true } = {}) {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create function public.my_account_id() returns uuid language sql stable as $$ select nullif(current_setting('app.account_id', true), '')::uuid $$;
    create function public.is_platform_admin() returns boolean language sql stable as $$ select false $$;
    set check_function_bodies = off;`);
  await db.exec(SCHEMA);
  await db.exec(REFUND_SCHEMA);
  await db.exec(`create table restored_points(order_id uuid);
    create function public._restore_order_points(p uuid, r text) returns integer language sql as $$ insert into restored_points values (p); select 1 $$;`);
  await db.exec(CORE);
  await db.exec(`create function public.refund_as(p uuid, a uuid) returns json language sql as $$ select _refund_membership_core(p, a, false, false) $$;`);
  if (fixed) await db.exec(FIX);
  await db.exec(ADD);
  await db.exec(`insert into centers (id, name, status) values ('${C}','A','approved'), ('${OTHER}','B','approved');`);
  for (const [k, a] of Object.entries(ACC)) await db.exec(`insert into accounts (id, auth_id, name, phone) values ('${a}','${a}','${k}','010${a.slice(-8)}')`);
  await db.exec(`insert into profiles (id, account_id, name, is_primary) values ('${PROF}','${ACC.member}','m', true); insert into center_members (center_id, profile_id, status) values ('${C}','${PROF}','active');`);
  const role = async (n, center, owner, acc, perms) => {
    await db.exec(`insert into center_roles (id, center_id, name, is_owner) values ('${id(n)}','${center}','r${n}',${owner}); insert into manager_centers (id, account_id, center_id, role_id, status) values ('${id(n + 20)}','${acc}','${center}','${id(n)}','active');`);
    for (const p of perms) await db.exec(`insert into role_permissions (role_id, permission_key) values ('${id(n)}','${p}')`);
  };
  await role(30, C, true, ACC.owner, []); await role(31, C, false, ACC.clerk, ['pass.payment.delete']); await role(32, C, false, ACC.noperm, ['pass.payment.create']); await role(33, OTHER, true, ACC.otherOwner, []);

  let seq = 100;
  const w = {
    db,
    as: (k) => db.query(`select set_config('app.account_id', $1, false)`, [ACC[k]]),
    rows: async (q, p) => (await db.query(q, p)).rows,
    /** 수강권 + 결제. provider/order 로 직접결제·PG 를 구분 */
    async pass({ amount = 100000, provider = null, order = null, remaining = 10, center = C } = {}) {
      const m = id(++seq);
      await db.exec(`insert into memberships (id, profile_id, center_id, product_name, pass_type, total_count, remaining_count, status) values ('${m}','${PROF}','${center}','p','count',10,${remaining},'active')`);
      let orderId = 'null';
      if (order) { orderId = `'${id(++seq)}'`; await db.exec(`insert into orders (id, center_id, profile_id, product_name, amount, status, payment_provider) values (${orderId},'${center}','${PROF}','p',${amount},'done',${order.provider ? `'${order.provider}'` : 'null'})`); }
      await db.exec(`insert into payments (center_id, profile_id, membership_id, sale_type, revenue_category, total_amount, status, payment_provider, order_id) values ('${center}','${PROF}','${m}','new','membership',${amount},'paid',${provider ? `'${provider}'` : 'null'},${orderId})`);
      return m;
    },
    try: async (q, p) => { try { return (await db.query(q, p)).rows[0]; } catch (e) { return e.message; } },
    self: (m) => w.try(`select refund_as($1,$2) r`, [m, ACC.member]),
    center: (m, amount, reason = '회원 요청') => w.try(`select center_refund_membership($1,$2,$3) r`, [m, amount, reason]),
    state: async (m) => (await w.rows(`select status, remaining_count, (select coalesce(sum(total_amount),0)::int from payments where membership_id=$1) net from memberships where id=$1`, [m]))[0],
  };
  return w;
}

test('수정 전(결함 재현): 센터에서 결제한 수강권도 셀프 환불이 성공해 수강권 회수·환불 매출이 남는다', async () => {
  const w = await world({ fixed: false });
  for (const opts of [{}, { order: {} }]) {
    const m = await w.pass(opts);
    assert.equal((await w.self(m)).r.refunded, true);
    assert.deepEqual(await w.state(m), { status: 'refunded', remaining_count: 0, net: 0 });
  }
});

test('수정 후: 직접결제 셀프 환불은 거절(상태·매출 불변), mock 주문과 0원 결제는 기존 동작', async () => {
  const w = await world();
  for (const opts of [{}, { order: {} }]) {
    const m = await w.pass(opts);
    assert.match(await w.self(m), /센터에 환불을 문의/);
    assert.deepEqual(await w.state(m), { status: 'active', remaining_count: 10, net: 100000 });
  }
  assert.equal((await w.self(await w.pass({ order: { provider: 'mock' } }))).r.refunded, true);
  assert.equal((await w.self(await w.pass({ amount: 0 }))).r.refunded, true);
});

test('센터 환불 기록: 권한·센터 격리', async () => {
  const w = await world(); const m = await w.pass();
  for (const who of ['noperm', 'otherOwner', 'member']) { await w.as(who); assert.match(await w.center(m, 100000), /권한이 없거나/, who); }
  assert.deepEqual(await w.state(m), { status: 'active', remaining_count: 10, net: 100000 });
  await w.as('clerk'); assert.equal((await w.center(m, 100000)).r.refunded, true);
  await w.as('owner'); assert.equal((await w.center(await w.pass(), 100000)).r.refunded, true);
});

test('전액·부분·0원 환불, 반복 요청, 감사 기록', async () => {
  const w = await world(); await w.as('owner');
  const full = await w.pass({ order: {} });
  assert.equal((await w.center(full, 100000)).r.benefitsRestored, true);
  assert.deepEqual(await w.state(full), { status: 'refunded', remaining_count: 0, net: 0 });
  assert.match(await w.center(full, 100000), /이미 환불/);   // 응답 유실 후 재시도해도 이중 기록 없음
  const used = await w.pass({ order: {}, remaining: 6 });
  assert.equal((await w.center(used, 60000)).r.benefitsRestored, false);   // 사용분 있음 → 쿠폰·포인트 복구 안 함
  assert.deepEqual(await w.state(used), { status: 'refunded', remaining_count: 0, net: 40000 });
  const none = await w.pass();
  assert.equal((await w.center(none, 0, '환불금 없이 회수 합의')).r.refunded, true);
  assert.equal((await w.state(none)).net, 100000);
  assert.deepEqual((await w.rows(`select paid_amount, refund_amount, actor_account_id from membership_refund_records order by refund_amount`)).map((r) => r.refund_amount), [0, 60000, 100000]);
  assert.equal((await w.rows(`select count(*)::int c from restored_points`))[0].c, 1);
});

test('거절: 금액 초과·음수·사유 없음·PG 결제·무료 지급·예정 예약, 실패 시 아무것도 바뀌지 않는다', async () => {
  const w = await world(); await w.as('owner'); const m = await w.pass();
  for (const [amt, reason, re] of [[100001, '회원 요청', /까지예요/], [-1, '회원 요청', /까지예요/], [1000, ' ', /사유/]]) assert.match(await w.center(m, amt, reason), re);
  assert.match(await w.center(await w.pass({ provider: 'toss' }), 1000), /온라인 결제/);
  assert.match(await w.center(await w.pass({ order: { provider: 'nicepay' } }), 1000), /온라인 결제/);
  assert.match(await w.center(await w.pass({ amount: 0 }), 0), /결제 금액이 없는/);
  const cls = id(900);
  await w.db.exec(`insert into classes (id, center_id, title, start_time, end_time, capacity) values ('${cls}','${C}','t',now()+interval '1 day',now()+interval '25 hours',5); insert into reservations (class_id, profile_id, membership_id, status) values ('${cls}','${PROF}','${m}','confirmed')`);
  assert.match(await w.center(m, 1000), /예정 예약/);
  assert.deepEqual(await w.state(m), { status: 'active', remaining_count: 10, net: 100000 });
});

test('적용 SQL 의 권한·재실행·rollback', async () => {
  const w = await world();
  const priv = (await w.rows(`select has_function_privilege('anon','center_refund_membership(uuid,integer,text)','execute') a, has_function_privilege('authenticated','center_refund_membership(uuid,integer,text)','execute') b, has_table_privilege('authenticated','membership_refund_records','insert') c`))[0];
  assert.deepEqual(priv, { a: false, b: true, c: false });
  await assert.rejects(w.db.exec(FIX), /작성 기준과 다른 정의/);
  await w.db.exec('rollback'); await w.db.exec(ROLLBACK);
  assert.equal((await w.self(await w.pass())).r.refunded, true);
});
