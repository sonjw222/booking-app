import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

/* 계좌이체(bank_transfer) SQL 초안(docs/qa/bank-transfer-design-20261211/sql/*.sql, 운영 미적용) 검증 — PGlite(실제 PostgreSQL 엔진) + 최소 스텁 스키마.
   운영 함수(fulfill_order 등)는 없으므로 "같은 계약"(pay_method 별 payments 분류, done 전환, SECURITY DEFINER)을 흉내 낸 스텁을 쓴다.
   실제 운영 DB 와의 호환은 각 SQL 의 precheck/verify 와 격리 Supabase 스택 검증으로 확인한다. */
const dir = new URL('../../docs/qa/bank-transfer-design-20261211/sql/', import.meta.url);
const sql = (n) => readFileSync(new URL(n, dir), 'utf8');
const SQL1 = sql('add_center_deposit_accounts_20261211.sql'), SQL2 = sql('add_orders_bank_transfer_20261211.sql'), SQL3 = sql('add_payments_bank_transfer_breakdown_20261211.sql');
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const C1 = id(101), C2 = id(102), C3 = id(103);
const OWNER = id(1), STAFF_PM = id(2), STAFF_NO = id(3), MEMBER = id(4), OTHER_MGR = id(5);
const PROF = id(201), PRODUCT = id(301);

const schema = `
create role authenticated; create role anon; create role service_role;
create schema auth; create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table accounts(id uuid primary key, auth_id uuid, is_platform_admin boolean default false);
create table centers(id uuid primary key, name text, status text default 'approved');
create table profiles(id uuid primary key, account_id uuid);
create table owners(account_id uuid, center_id uuid); create table perms(account_id uuid, center_id uuid, key text);
create function my_account_id() returns uuid language sql stable security definer as $$ select id from accounts where auth_id = auth.uid() $$;
create function my_profile_ids() returns setof uuid language sql stable security definer as $$ select id from profiles where account_id = my_account_id() $$;
create function _is_owner_of_center(c uuid) returns boolean language sql stable security definer as $$ select exists (select 1 from owners where account_id = my_account_id() and center_id = c) $$;
create function has_permission(c uuid, k text) returns boolean language sql stable security definer as $$ select exists (select 1 from perms where account_id = my_account_id() and center_id = c and key = k) $$;
create function is_platform_admin() returns boolean language sql stable security definer as $$ select coalesce((select is_platform_admin from accounts where id = my_account_id()), false) $$;
create table orders(id uuid primary key default gen_random_uuid(), center_id uuid not null, profile_id uuid not null, product_id uuid, product_name text, amount int not null,
  pay_method text, payment_provider text, status text not null default 'pending', paid_at timestamptz, created_at timestamptz default now());
create table payments(id uuid primary key default gen_random_uuid(), order_id uuid, total_amount int, card_amount int default 0, cash_amount int default 0, transfer_amount int default 0, point_amount int default 0, direct_amount int default 0, unpaid_amount int default 0, sale_type text default 'new');
grant usage on schema public to authenticated, anon; grant select, insert, update on orders to authenticated; grant select on accounts, centers to authenticated;
create function fulfill_order(p_order_id uuid) returns json language plpgsql security definer set search_path = public as $$
declare o orders; begin
  select * into o from orders where id = p_order_id for update;
  if not (has_permission(o.center_id, 'pass.payment.create') or is_platform_admin()) then raise exception '이 주문을 처리할 권한이 없어요'; end if;
  if o.status = 'done' then return json_build_object('already_done', true); end if;
  insert into payments(order_id, total_amount, card_amount, cash_amount, transfer_amount, point_amount, direct_amount, unpaid_amount)
  values (o.id, o.amount, case when o.pay_method in ('card','kakao','toss') then o.amount else 0 end, 0, case when o.pay_method = 'transfer' then o.amount else 0 end, 0, case when o.pay_method = 'direct' then o.amount else 0 end, 0);
  update orders set status = 'done', paid_at = now() where id = p_order_id; return json_build_object('already_done', false);
end $$;
grant execute on function fulfill_order(uuid) to authenticated;
`;
async function boot() {
  const db = new PGlite(); await db.exec(schema);
  await db.exec(`insert into accounts values ('${OWNER}','${OWNER}',false),('${STAFF_PM}','${STAFF_PM}',false),('${STAFF_NO}','${STAFF_NO}',false),('${MEMBER}','${MEMBER}',false),('${OTHER_MGR}','${OTHER_MGR}',false);
    insert into centers values ('${C1}','센터1','approved'),('${C2}','센터2','approved'),('${C3}','센터3','pending');
    insert into profiles values ('${PROF}','${MEMBER}'); insert into owners values ('${OWNER}','${C1}'); insert into perms values ('${STAFF_PM}','${C1}','facility.paymethod'),('${STAFF_PM}','${C1}','pass.payment.create'),('${OWNER}','${C1}','pass.payment.create'),('${OTHER_MGR}','${C2}','pass.payment.create');`);
  await db.exec(SQL1); return db;
}
const as = async (db, acc, fn, role = 'authenticated') => { await db.exec(`select set_config('test.uid','${acc ?? ''}',false); set role ${role}`); try { return await fn(); } finally { await db.exec(`reset role; select set_config('test.uid','',false)`); } };
const err = async (p) => { try { await p; return null; } catch (e) { return String(e.message); } };
const upsert = (db, c, n = '123-456-7890', b = '국민은행', h = '모하빗') => db.query(`select upsert_center_deposit_account('${c}','${b}','${n}','${h}') as r`);
const mkOrder = (db, c, method, extra = '') => db.query(`insert into orders(center_id, profile_id, product_id, product_name, amount, pay_method ${extra ? ',' + extra.split('=')[0] : ''}) values ('${c}','${PROF}','${PRODUCT}','상품',50000,'${method}' ${extra ? ',' + extra.split('=')[1] : ''}) returning *`);

test('SQL1: 테이블 RLS — 관리자/권한 스태프만 조회, 회원·타 센터·익명 불가, 쓰기는 RPC 로만', async () => {
  const db = await boot();
  assert.equal(await err(as(db, STAFF_NO, () => upsert(db, C1))) !== null, true, '권한 없는 스태프 거부');
  assert.equal(await err(as(db, OTHER_MGR, () => upsert(db, C1))) !== null, true, '타 센터 관리자 거부');
  assert.equal(await err(as(db, MEMBER, () => upsert(db, C1))) !== null, true, '회원 거부');
  await as(db, OWNER, () => upsert(db, C1));
  assert.equal((await as(db, STAFF_PM, () => db.query('select * from center_deposit_accounts'))).rows.length, 1, 'facility.paymethod 스태프 조회');
  assert.equal((await as(db, OWNER, () => db.query('select * from center_deposit_accounts'))).rows.length, 1);
  assert.equal((await as(db, MEMBER, () => db.query('select * from center_deposit_accounts'))).rows.length, 0, '회원 조회 불가');
  assert.equal((await as(db, OTHER_MGR, () => db.query('select * from center_deposit_accounts'))).rows.length, 0, '타 센터 불가');
  assert.notEqual(await err(as(db, null, () => db.query('select * from center_deposit_accounts'), 'anon')), null, '익명 권한 없음');
  assert.notEqual(await err(as(db, OWNER, () => db.query(`insert into center_deposit_accounts(center_id, bank_name, account_number, account_holder_name) values ('${C1}','a','1234','b')`))), null, '직접 INSERT 불가');
  assert.notEqual(await err(as(db, OWNER, () => upsert(db, C1, 'abc-def'))), null, '계좌번호 형식 검증');
});

test('SQL1: center_accepts_bank_transfer — 활성 계좌 + 승인 센터일 때만 true, boolean 만 반환', async () => {
  const db = await boot(); const q = (c, acc = MEMBER) => as(db, acc, async () => (await db.query(`select center_accepts_bank_transfer('${c}') as v`)).rows[0].v);
  assert.equal(await q(C1), false, '계좌 미등록');
  await as(db, OWNER, () => upsert(db, C1)); assert.equal(await q(C1), true);
  await db.exec(`update center_deposit_accounts set is_active = false where center_id='${C1}'`); assert.equal(await q(C1), false, '비활성');
  await db.exec(`update center_deposit_accounts set is_active = true where center_id='${C1}'; insert into center_deposit_accounts(center_id, bank_name, account_number, account_holder_name) values ('${C3}','은행','1234567','예금주')`);
  assert.equal(await q(C3), false, '미승인 센터');
  assert.equal(await as(db, null, async () => (await db.query(`select center_accepts_bank_transfer('${C1}') as v`)).rows[0].v, 'service_role'), false, '로그인 없음(uid null)');
});

test('SQL2: 접수 — 계좌 없으면 거부, 스냅샷은 서버가 채움(클라이언트 값 무시), 비-계좌이체 주문의 위조 필드 제거', async () => {
  const db = await boot(); await db.exec(SQL2);
  assert.match(await err(as(db, MEMBER, () => mkOrder(db, C1, 'bank_transfer'))), /계좌이체를 받을 수 없어요/, '계좌 미등록 센터');
  await as(db, OWNER, () => upsert(db, C1));
  const ok = (await as(db, MEMBER, () => mkOrder(db, C1, 'bank_transfer', `deposit_bank_name='위조은행'`))).rows[0];
  assert.equal(ok.deposit_bank_name, '국민은행'); assert.equal(ok.deposit_account_number, '123-456-7890'); assert.equal(ok.deposit_account_holder, '모하빗'); assert.ok(ok.deposit_guided_at); assert.equal(ok.status, 'pending');
  const direct = (await as(db, MEMBER, () => mkOrder(db, C1, 'direct', `deposit_bank_name='위조'`))).rows[0];
  assert.equal(direct.deposit_bank_name, null, '직접결제 주문의 위조 스냅샷 제거');
  assert.notEqual(await err(as(db, MEMBER, () => mkOrder(db, C1, 'bank_transfer', `payment_provider='nicepay'`))), null, 'PG provider 불가');
  assert.notEqual(await err(as(db, MEMBER, () => mkOrder(db, C1, 'bank_transfer', `status='done'`))), null, 'done 으로 접수 불가');
  const dep = (await as(db, MEMBER, () => mkOrder(db, C1, 'bank_transfer', `depositor_name='  ${'가'.repeat(40)}  '`))).rows[0];
  assert.equal(dep.depositor_name.length, 30, '입금자명 30자 제한');
});

test('SQL2: 변경 가드 — 클라이언트는 스냅샷·결제수단 변경과 done/paid 직접 전환 불가, 취소는 가능, 계좌 변경은 기존 주문 스냅샷에 영향 없음', async () => {
  const db = await boot(); await db.exec(SQL2); await as(db, OWNER, () => upsert(db, C1));
  const o = (await as(db, MEMBER, () => mkOrder(db, C1, 'bank_transfer'))).rows[0];
  for (const set of [`deposit_account_number='9999'`, `pay_method='direct'`, `depositor_name='x'`, `deposit_confirmed_at=now()`]) assert.notEqual(await err(as(db, OWNER, () => db.query(`update orders set ${set} where id='${o.id}'`))), null, set);
  for (const st of ['done', 'paid']) assert.notEqual(await err(as(db, OWNER, () => db.query(`update orders set status='${st}' where id='${o.id}'`))), null, `status ${st}`);
  const r = await as(db, OWNER, () => upsert(db, C1, '999-888-7777', '신한은행', '새예금주')); assert.equal(r.rows[0].r.pending_orders_with_old_account, 1);
  const snap = (await db.query(`select deposit_bank_name, deposit_account_number from orders where id='${o.id}'`)).rows[0]; assert.equal(snap.deposit_account_number, '123-456-7890', '접수 후 계좌 변경이 기존 스냅샷을 바꾸지 않음');
  const n = (await as(db, MEMBER, () => mkOrder(db, C1, 'bank_transfer'))).rows[0]; assert.equal(n.deposit_account_number, '999-888-7777', '새 주문은 새 계좌');
  await as(db, OWNER, () => db.query(`update orders set status='cancelled' where id='${o.id}'`)); assert.equal((await db.query(`select status from orders where id='${o.id}'`)).rows[0].status, 'cancelled');
  const d = (await as(db, MEMBER, () => mkOrder(db, C1, 'direct'))).rows[0]; await as(db, OWNER, () => db.query(`update orders set status='done' where id='${d.id}'`));
  assert.equal((await db.query(`select status from orders where id='${d.id}'`)).rows[0].status, 'done', '직접결제 주문의 기존 동작 유지');
});

test('SQL2: 입금자명 수정 — 본인 주문·확인 대기 중·계좌이체 주문만, 관리자·타인·직접 UPDATE 불가', async () => {
  const db = await boot(); await db.exec(SQL2); await as(db, OWNER, () => upsert(db, C1));
  const o = (await as(db, MEMBER, () => mkOrder(db, C1, 'bank_transfer', `depositor_name='홍길동'`))).rows[0];
  const set = (acc, name) => as(db, acc, () => db.query(`select set_order_depositor_name('${o.id}', '${name}')`));
  await set(MEMBER, '  김철수  '); assert.equal((await db.query(`select depositor_name d from orders where id='${o.id}'`)).rows[0].d, '김철수', '본인 수정(공백 제거)');
  assert.notEqual(await err(set(OWNER, '관리자수정')), null, '센터 관리자는 수정 불가'); assert.notEqual(await err(set(OTHER_MGR, '타인')), null, '타 센터 관리자 불가');
  assert.notEqual(await err(as(db, OWNER, () => db.query(`update orders set depositor_name='직접' where id='${o.id}'`))), null, '직접 UPDATE 불가');
  const d = (await as(db, MEMBER, () => mkOrder(db, C1, 'direct'))).rows[0]; assert.notEqual(await err(as(db, MEMBER, () => db.query(`select set_order_depositor_name('${d.id}','x')`))), null, '직접결제 주문 불가');
  await as(db, OWNER, () => db.query(`update orders set status='cancelled' where id='${o.id}'`)); assert.notEqual(await err(set(MEMBER, '취소후')), null, '확인 대기가 아니면 불가');
});

test('SQL1: 계정이 없는 로그인 사용자·권한 확인 실패 시 계좌 노출 없음', async () => {
  const db = await boot(); await as(db, OWNER, () => upsert(db, C1)); const GHOST = id(99);
  assert.equal((await as(db, GHOST, () => db.query('select * from center_deposit_accounts'))).rows.length, 0, '계정 행이 없는 사용자 조회 0건');
  assert.notEqual(await err(as(db, GHOST, () => upsert(db, C1))), null, '계정 없는 사용자 쓰기 거부');
  assert.equal((await as(db, GHOST, () => db.query('select * from center_deposit_accounts where center_id = $1', [C1]))).rows.length, 0);
});

test('SQL2+3: 발급(fulfill_order) — 입금 확인자/시각 기록, 매출 분류는 transfer_amount, 직접결제·카드 분류는 불변', async () => {
  const db = await boot(); await db.exec(SQL2); await db.exec(SQL3); await as(db, OWNER, () => upsert(db, C1));
  const bt = (await as(db, MEMBER, () => mkOrder(db, C1, 'bank_transfer'))).rows[0], dr = (await as(db, MEMBER, () => mkOrder(db, C1, 'direct'))).rows[0], cd = (await as(db, MEMBER, () => mkOrder(db, C1, 'card'))).rows[0];
  assert.notEqual(await err(as(db, MEMBER, () => db.query(`select fulfill_order('${bt.id}')`))), null, '회원은 발급 불가');
  assert.notEqual(await err(as(db, OTHER_MGR, () => db.query(`select fulfill_order('${bt.id}')`))), null, '타 센터 관리자 발급 불가');
  for (const o of [bt, dr, cd]) await as(db, STAFF_PM, () => db.query(`select fulfill_order('${o.id}')`));
  const row = (await db.query(`select status, deposit_confirmed_at is not null as at, deposit_confirmed_by from orders where id='${bt.id}'`)).rows[0];
  assert.equal(row.status, 'done'); assert.equal(row.at, true); assert.equal(row.deposit_confirmed_by, STAFF_PM);
  const p = async (o) => (await db.query(`select card_amount c, transfer_amount t, direct_amount d, total_amount tot from payments where order_id='${o.id}'`)).rows[0];
  assert.deepEqual(await p(bt), { c: 0, t: 50000, d: 0, tot: 50000 }); assert.deepEqual(await p(dr), { c: 0, t: 0, d: 50000, tot: 50000 }); assert.deepEqual(await p(cd), { c: 50000, t: 0, d: 0, tot: 50000 });
  await db.exec(`insert into payments(order_id, total_amount, sale_type) values ('${bt.id}', -50000, 'refund')`); assert.equal((await db.query(`select transfer_amount t from payments where total_amount < 0`)).rows[0].t, 0, '환불(음수) 행은 보정 대상 아님');
  assert.equal(JSON.stringify(await as(db, STAFF_PM, async () => (await db.query(`select fulfill_order('${bt.id}') as r`)).rows[0].r)), JSON.stringify({ already_done: true }), '재발급 멱등');
});

test('초안 SQL 은 재실행해도 안전(idempotent)하고 SQL 4 는 원본과 허용 결제수단 조건만 다르다', async () => {
  const db = await boot(); await db.exec(SQL1); await db.exec(SQL2); await db.exec(SQL2); await db.exec(SQL3); await db.exec(SQL3);
  const orig = readFileSync(new URL('../../add_expired_order_resolution_20261031.sql', import.meta.url), 'utf8'), fix = sql('fix_manager_resolve_expired_order_bank_transfer_20261211.sql');
  const fn = (s) => s.slice(s.indexOf('create or replace function public.manager_resolve_expired_order('), s.indexOf('$fn$;', s.indexOf('create or replace function public.manager_resolve_expired_order(')));
  const a = fn(orig).split('\n'), b = fn(fix).split('\n'); assert.equal(a.length, b.length);
  assert.deepEqual(a.map((l, i) => (l === b[i] ? null : i)).filter((x) => x !== null).length, 2, '달라진 줄은 조건 1줄 + 메시지 1줄');
});
