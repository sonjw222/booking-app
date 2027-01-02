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
  await role(30, C, true, ACC.owner, []); await role(31, C, false, ACC.clerk, ['pass.refund.record']); await role(32, C, false, ACC.noperm, ['pass.payment.delete', 'pass.payment.create']); await role(33, OTHER, true, ACC.otherOwner, []);

  let seq = 100;
  const w = {
    db,
    as: (k) => db.query(`select set_config('app.account_id', $1, false)`, [ACC[k]]),
    rows: async (q, p) => (await db.query(q, p)).rows,
    /** 수강권 + 결제. provider/order 로 직접결제·PG 를 구분 */
    async pass({ amount = 100000, provider = null, order = null, remaining = 10, center = C, method = 'cash', point = 0, unpaid = 0 } = {}) {
      const m = id(++seq);
      await db.exec(`insert into memberships (id, profile_id, center_id, product_name, pass_type, total_count, remaining_count, status) values ('${m}','${PROF}','${center}','p','count',10,${remaining},'active')`);
      let orderId = 'null';
      if (order) { orderId = `'${id(++seq)}'`; await db.exec(`insert into orders (id, center_id, profile_id, product_name, amount, status, payment_provider) values (${orderId},'${center}','${PROF}','p',${amount},'done',${order.provider ? `'${order.provider}'` : 'null'})`); }
      await db.exec(`insert into payments (center_id, profile_id, membership_id, sale_type, revenue_category, ${method}_amount, point_amount, total_amount, unpaid_amount, status, payment_provider, order_id) values ('${center}','${PROF}','${m}','new','membership',${amount - point},${point},${amount},${unpaid},'paid',${provider ? `'${provider}'` : 'null'},${orderId})`);
      return m;
    },
    try: async (q, p) => { try { return (await db.query(q, p)).rows[0]; } catch (e) { return e.message; } },
    self: (m) => w.try(`select refund_as($1,$2) r`, [m, ACC.member]),
    center: (m, cash, { transfer = 0, card = 0, direct = 0, reason = '회원 요청', req = id(++seq), ack = false } = {}) =>
      w.try(`select center_refund_membership($1,$2,$3,$4,$5,$6,$7,$8) r`, [m, cash, transfer, card, direct, reason, req, ack]),
    preview: (m) => w.try(`select center_refund_preview($1) r`, [m]),
    sums: async (m) => (await w.rows(`select sum(cash_amount)::int cash, sum(transfer_amount)::int transfer, sum(card_amount)::int card, sum(direct_amount)::int direct, sum(total_amount)::int total, sum(unpaid_amount)::int unpaid from payments where membership_id=$1`, [m]))[0],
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

test('권한: 전용 키만 허용 — 결제 삭제 권한·명시적 deny·비활성·타 센터·회원은 거절, 역할에 자동 부여되지 않는다', async () => {
  const w = await world(); const m = await w.pass();
  assert.equal((await w.rows(`select count(*)::int c from role_permissions where permission_key='pass.refund.record' and role_id <> '${id(31)}'`))[0].c, 0);
  for (const who of ['noperm', 'otherOwner', 'member']) { await w.as(who); assert.match(await w.center(m, 100000), /권한이 없거나/, who); assert.match(await w.preview(m), /권한이 없거나/, who); }
  await w.db.exec(`insert into account_center_permissions (manager_center_id, permission_key, grant_type) values ('${id(51)}','pass.refund.record','deny')`);
  await w.as('clerk'); assert.match(await w.center(m, 100000), /권한이 없거나/);
  await w.db.exec(`delete from account_center_permissions; update manager_centers set status='pending' where id='${id(51)}'`);
  assert.match(await w.center(m, 100000), /권한이 없거나/);
  await w.db.exec(`update manager_centers set status='active' where id='${id(51)}'`);
  assert.equal((await w.center(m, 100000)).r.refunded, true);
  await w.as('owner'); assert.equal((await w.center(await w.pass(), 100000)).r.refunded, true);
});

test('장부: 수단별·총매출·미수금이 실제 돌려준 방법대로 맞는다(전액·잔액 정산·복수 수단·포인트 제외)', async () => {
  const w = await world(); await w.as('owner');
  const full = await w.pass({ order: {} });
  assert.equal((await w.center(full, 100000)).r.benefitsRestored, true);
  assert.deepEqual(await w.sums(full), { cash: 0, transfer: 0, card: 0, direct: 0, total: 0, unpaid: 0 });
  assert.deepEqual(await w.state(full), { status: 'refunded', remaining_count: 0, net: 0 });

  const part = await w.pass({ order: {}, remaining: 6, method: 'direct' });
  assert.equal((await w.center(part, 0, { direct: 60000 })).r.benefitsRestored, false);
  assert.deepEqual(await w.sums(part), { cash: 0, transfer: 0, card: 0, direct: 40000, total: 40000, unpaid: 0 });

  const other = await w.pass({ method: 'card' });   // 카드로 받고 계좌이체로 돌려줌 — 실제 흐름을 그대로 남긴다
  await w.center(other, 0, { transfer: 30000, card: 20000 });
  assert.deepEqual(await w.sums(other), { cash: 0, transfer: -30000, card: 80000, direct: 0, total: 50000, unpaid: 0 });

  const points = await w.pass({ amount: 100000, point: 30000 });
  assert.equal((await w.preview(points)).r.paid, 70000);
  assert.match(await w.center(points, 70001), /실제 받은 금액/);
  assert.equal((await w.center(points, 70000)).r.refunded, true);
});

test('미수금: 확인 없이는 거절, 확인하면 미수금은 그대로. 미수금 회수 행까지 합쳐 상한 계산', async () => {
  const w = await world(); await w.as('owner');
  const m = await w.pass({ amount: 40000, unpaid: 60000 });
  await w.db.exec(`insert into payments (center_id, profile_id, membership_id, sale_type, revenue_category, cash_amount, total_amount, unpaid_amount, status) values ('${C}','${PROF}','${m}','unpaid_pay','membership',20000,20000,0,'paid'); update payments set unpaid_amount=40000 where membership_id='${m}' and sale_type='new'`);
  assert.equal((await w.preview(m)).r.paid, 60000);
  assert.match(await w.center(m, 60001, { ack: true }), /실제 받은 금액/);
  assert.match(await w.center(m, 60000), /미수금/);
  assert.equal((await w.center(m, 60000, { ack: true })).r.refunded, true);
  assert.deepEqual(await w.sums(m), { cash: 0, transfer: 0, card: 0, direct: 0, total: 0, unpaid: 40000 });
  assert.equal((await w.rows(`select unpaid_at_refund from membership_refund_records`))[0].unpaid_at_refund, 40000);
});

test('재시도: 같은 요청은 처음 결과를 돌려주고 한 번만 기록, 내용이 다르면 거절, 새 요청은 이미 환불', async () => {
  const w = await world(); await w.as('owner'); const m = await w.pass(); const req = id(7000);
  assert.equal((await w.center(m, 100000, { req })).r.replayed, false);
  assert.deepEqual((await w.center(m, 100000, { req })).r, { refunded: true, amount: 100000, paid: 100000, benefitsRestored: false, replayed: true });
  assert.match(await w.center(m, 5000, { req }), /다른 내용/);
  assert.match(await w.center(m, 100000), /이미 환불/);
  assert.equal((await w.sums(m)).total, 0);
});

test('거절: 0원·음수·상한·사유·PG·결제 없음·기존 환불 행·진행 중 수업, 아무것도 바뀌지 않는다', async () => {
  const w = await world(); await w.as('owner'); const m = await w.pass();
  assert.match(await w.center(m, 0), /금액 없이/);
  assert.match(await w.center(m, -1), /0 이상/);
  assert.match(await w.center(m, 100001), /실제 받은 금액/);
  assert.match(await w.center(m, 1000, { reason: ' ' }), /사유/);
  assert.match(await w.center(await w.pass({ provider: 'toss' }), 1000), /온라인 결제/);
  assert.match(await w.center(await w.pass({ order: { provider: 'nicepay' } }), 1000), /온라인 결제/);
  assert.match(await w.center(await w.pass({ amount: 0 }), 100), /받은 금액이 없는/);
  const manual = await w.pass();
  await w.db.exec(`insert into payments (center_id, profile_id, membership_id, sale_type, revenue_category, total_amount, status) values ('${C}','${PROF}','${manual}','refund','membership',-100,'paid')`);
  assert.match(await w.center(manual, 1000), /이미 환불 기록/);
  const cls = id(900);   // 이미 시작했지만 끝나지 않은 수업
  await w.db.exec(`insert into classes (id, center_id, title, start_time, end_time, capacity) values ('${cls}','${C}','t',now()-interval '10 min',now()+interval '50 min',5); insert into reservations (class_id, profile_id, membership_id, status) values ('${cls}','${PROF}','${m}','confirmed')`);
  assert.match(await w.center(m, 1000), /예약이나 대기/);
  assert.deepEqual(await w.state(m), { status: 'active', remaining_count: 10, net: 100000 });
});

test('기록 생성이 실패하면 전체 rollback', async () => {
  const w = await world(); await w.as('owner'); const m = await w.pass();
  await w.db.exec(`create function public.boom() returns trigger language plpgsql as $$ begin raise exception 'boom'; end $$; create trigger boom before insert on membership_refund_records for each row execute function boom()`);
  assert.match(await w.center(m, 1000), /boom/);
  assert.deepEqual(await w.state(m), { status: 'active', remaining_count: 10, net: 100000 });
});

test('환불된 수강권에는 새 예약·대기가 생기지 않는다. 취소 등 다른 변경은 통과', async () => {
  const w = await world(); await w.as('owner'); const m = await w.pass(); const cls = id(901);
  await w.db.exec(`insert into classes (id, center_id, title, start_time, end_time, capacity) values ('${cls}','${C}','t',now()+interval '1 day',now()+interval '25 hours',5); insert into reservations (id, class_id, profile_id, membership_id, status) values ('${id(902)}','${cls}','${PROF}','${m}','cancelled')`);
  assert.equal((await w.center(m, 100000)).r.refunded, true);
  for (const st of ['confirmed', 'waitlisted']) await assert.rejects(w.db.exec(`insert into reservations (class_id, profile_id, membership_id, status) values ('${cls}','${PROF}','${m}','${st}')`), /환불된 수강권/);
  await assert.rejects(w.db.exec(`update reservations set status='confirmed' where id='${id(902)}'`), /환불된 수강권/);
  await w.db.exec(`update reservations set status='cancelled' where id='${id(902)}'`);
});

test('적용 SQL 의 권한·재실행·rollback', async () => {
  const w = await world();
  const priv = (await w.rows(`select has_function_privilege('anon','center_refund_membership(uuid,integer,integer,integer,integer,text,uuid,boolean)','execute') a, has_function_privilege('authenticated','center_refund_membership(uuid,integer,integer,integer,integer,text,uuid,boolean)','execute') b, has_table_privilege('authenticated','membership_refund_records','insert') c`))[0];
  assert.deepEqual(priv, { a: false, b: true, c: false });
  await assert.rejects(w.db.exec(FIX), /작성 기준과 다른 정의/);
  await w.db.exec('rollback'); await w.db.exec(ROLLBACK);
  assert.equal((await w.self(await w.pass())).r.refunded, true);
  await w.db.exec(read('rollback_add_center_refund_record_20270102.sql'));
  assert.equal((await w.rows(`select to_regprocedure('center_refund_preview(uuid)') p, to_regclass('membership_refund_records')::text t`))[0].t, 'membership_refund_records');
});
