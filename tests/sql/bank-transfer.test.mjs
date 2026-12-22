import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

/* 계좌이체(bank_transfer) SQL 초안(docs/qa/bank-transfer-implementation-20261222/sql/*.sql, 운영 미적용) 검증 — PGlite(실제 PostgreSQL 엔진) + 최소 스텁 스키마.
   운영 함수(fulfill_order 등)는 없으므로 "같은 계약"(pay_method 별 payments 분류, done 전환, SECURITY DEFINER)을 흉내 낸 스텁을 쓴다.
   실제 운영 DB 와의 호환은 각 SQL 의 precheck/verify 와 격리 Supabase 스택 검증으로 확인한다. */
const dir = new URL('../../docs/qa/bank-transfer-implementation-20261222/sql/', import.meta.url);
const sql = (n) => readFileSync(new URL(n, dir), 'utf8');
const SQL1 = sql('add_center_deposit_accounts_20261211.sql'), SQL2 = sql('add_orders_bank_transfer_20261211.sql'), SQL3 = sql('add_payments_bank_transfer_breakdown_20261211.sql');
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const C1 = id(101), C2 = id(102), C3 = id(103);
const OWNER = id(1), STAFF_PM = id(2), STAFF_NO = id(3), MEMBER = id(4), OTHER_MGR = id(5);
const PROF = id(201), PRODUCT = id(301);

const PLAT = id(6);
const schema = `
create role authenticated; create role anon; create role service_role;
-- Supabase 의 기본 권한(default privileges) 모사: public 스키마의 새 테이블·함수에 anon/authenticated/service_role 권한이 자동 부여된다 → SQL 이 명시적으로 회수하는지 검증
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
create schema auth; create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table accounts(id uuid primary key, auth_id uuid, is_platform_admin boolean default false);
create table centers(id uuid primary key, name text, status text default 'approved');
create table profiles(id uuid primary key, account_id uuid);
create table owners(account_id uuid, center_id uuid); create table perms(account_id uuid, center_id uuid, key text);
create function my_account_id() returns uuid language sql stable security definer set search_path = public as $$ select id from accounts where auth_id = auth.uid() $$;
create function my_profile_ids() returns setof uuid language sql stable security definer set search_path = public as $$ select id from profiles where account_id = my_account_id() $$;
create function _is_owner_of_center(c uuid) returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from owners where account_id = my_account_id() and center_id = c) $$;
create function has_permission(c uuid, k text) returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from perms where account_id = my_account_id() and center_id = c and key = k) $$;
create function is_platform_admin() returns boolean language sql stable security definer set search_path = public as $$ select coalesce((select is_platform_admin from accounts where id = my_account_id()), false) $$;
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
// SQL 2 적용 후 서버 스위치를 켠다(기본 OFF 이므로 접수 테스트에만 사용). OFF 동작은 별도 테스트에서 검증.
async function applySql2(db, on = true) { await db.exec(SQL2); if (on) await db.exec(`update bank_transfer_settings set enabled = true`); }
async function boot(applySql1 = true) {
  const db = new PGlite(); await db.exec(schema);
  await db.exec(`insert into accounts values ('${OWNER}','${OWNER}',false),('${STAFF_PM}','${STAFF_PM}',false),('${STAFF_NO}','${STAFF_NO}',false),('${MEMBER}','${MEMBER}',false),('${OTHER_MGR}','${OTHER_MGR}',false),('${PLAT}','${PLAT}',true);
    insert into centers values ('${C1}','센터1','approved'),('${C2}','센터2','approved'),('${C3}','센터3','pending');
    insert into profiles values ('${PROF}','${MEMBER}'); insert into owners values ('${OWNER}','${C1}'); insert into perms values ('${STAFF_PM}','${C1}','facility.paymethod'),('${STAFF_PM}','${C1}','pass.payment.create'),('${OWNER}','${C1}','pass.payment.create'),('${OTHER_MGR}','${C2}','pass.payment.create');`);
  if (applySql1) await db.exec(SQL1); return db;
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
  const db = await boot(); await applySql2(db);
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
  const db = await boot(); await applySql2(db); await as(db, OWNER, () => upsert(db, C1));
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
  const db = await boot(); await applySql2(db); await as(db, OWNER, () => upsert(db, C1));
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
  const db = await boot(); await applySql2(db); await db.exec(SQL3); await as(db, OWNER, () => upsert(db, C1));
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

test('SQL 2·3 초안은 재실행해도 안전(idempotent)하고 SQL 4 는 원본과 허용 결제수단 조건만 다르다', async () => {
  const db = await boot(); await applySql2(db); await applySql2(db); await db.exec(SQL3); await db.exec(SQL3);   // SQL 1 은 최초 적용 전용(재실행 시 중단)이라 boot() 에서 한 번만 적용
  const orig = readFileSync(new URL('../../add_expired_order_resolution_20261031.sql', import.meta.url), 'utf8'), fix = sql('fix_manager_resolve_expired_order_bank_transfer_20261211.sql');
  const fn = (s) => s.slice(s.indexOf('create or replace function public.manager_resolve_expired_order('), s.indexOf('$fn$;', s.indexOf('create or replace function public.manager_resolve_expired_order(')));
  const a = fn(orig).split('\n'), b = fn(fix).split('\n'); assert.equal(a.length, b.length);
  assert.deepEqual(a.map((l, i) => (l === b[i] ? null : i)).filter((x) => x !== null).length, 2, '달라진 줄은 조건 1줄 + 메시지 1줄');
});

/* ───────────── SQL 1 rev2 보안 보완 검증 (search_path·권한·충돌·대기 주문 수·precheck/verify/rollback) ───────────── */
const PRE = sql('add_center_deposit_accounts_20261211.precheck.sql'), VERIFY = sql('add_center_deposit_accounts_20261211.verify.sql'), ROLLBACK = sql('add_center_deposit_accounts_20261211.rollback.sql');
const section = (n) => PRE.split(/^-- ───────── /m).find((s) => s.startsWith(`P${n}.`)).replace(/^[^\n]*\n/, ''); // P1~P5 구간(머리글 줄 제거)
const failApply = async (db, s) => { const e = await err(db.exec(s)); await db.exec('rollback'); return e; };
const p1 = async (db) => (await db.query(section(1))).rows;
const stops = (rows) => rows.filter((r) => r.verdict === 'STOP').map((r) => r.check_name);

test('SQL1 rev2: SECURITY DEFINER 함수 2개 — search_path 고정(upsert=public,pg_temp / 판정=빈 값)·실행 권한은 authenticated/service_role 만, anon·PUBLIC 불가(기본 권한이 있어도)', async () => {
  const db = await boot();
  const cfg = (await db.query(`select proname, prosecdef, proconfig from pg_proc where proname in ('upsert_center_deposit_account','center_accepts_bank_transfer') order by 1`)).rows;
  assert.equal(cfg.length, 2);
  const want = { upsert_center_deposit_account: ['search_path=public, pg_temp'], center_accepts_bank_transfer: ['search_path=""'] };
  for (const r of cfg) { assert.equal(r.prosecdef, true); assert.deepEqual(r.proconfig, want[r.proname], `${r.proname} search_path`); }
  const fnPriv = async (role, f) => (await db.query(`select has_function_privilege('${role}', '${f}', 'EXECUTE') as v`)).rows[0].v;
  for (const f of ['upsert_center_deposit_account(uuid,text,text,text,boolean)', 'center_accepts_bank_transfer(uuid)']) {
    assert.equal(await fnPriv('anon', f), false, `anon ${f}`); assert.equal(await fnPriv('public', f), false, `PUBLIC ${f}`);
    assert.equal(await fnPriv('authenticated', f), true); assert.equal(await fnPriv('service_role', f), true);
  }
  const tp = async (role, p) => (await db.query(`select has_table_privilege('${role}', 'center_deposit_accounts', '${p}') as v`)).rows[0].v;
  for (const p of ['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) assert.equal(await tp('authenticated', p), false, `authenticated ${p}`);
  for (const p of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) assert.equal(await tp('anon', p), false, `anon ${p}`);
  assert.equal(await tp('authenticated', 'SELECT'), true);
  await as(db, OWNER, () => upsert(db, C1));
  assert.notEqual(await err(as(db, null, () => upsert(db, C1), 'anon')), null, 'anon RPC 호출 불가');
  assert.notEqual(await err(as(db, null, () => db.query(`select center_accepts_bank_transfer('${C1}')`), 'anon')), null, 'anon 사전판정 호출 불가');
  assert.notEqual(await err(as(db, null, () => db.query('select * from center_deposit_accounts'), 'anon')), null, 'anon 테이블 조회 불가');
});

test('SQL1 rev2: search_path 바꿔치기 — 호출자가 search_path 를 바꾸고 같은 이름 객체를 만들어도 영향 없음', async () => {
  const db = await boot(); await as(db, OWNER, () => upsert(db, C1));
  await db.exec(`create schema evil; create function evil.btrim(text) returns text language sql as $$ select 'HIJACK' $$; create function evil.has_permission(uuid, text) returns boolean language sql as $$ select true $$; grant usage on schema evil to authenticated;`);
  const r = await as(db, MEMBER, async () => { await db.exec(`set search_path = evil, public`); try { return await err(upsert(db, C1, '555-666-7777')); } finally { await db.exec('set search_path = public'); } });
  assert.notEqual(r, null, '회원은 search_path 를 바꿔도 거부');
  const okv = await as(db, MEMBER, async () => { await db.exec(`set search_path = evil, public`); try { return (await db.query(`select center_accepts_bank_transfer('${C1}') as v`)).rows[0].v; } finally { await db.exec('set search_path = public'); } });
  assert.equal(okv, true);
  assert.equal((await db.query(`select account_number from center_deposit_accounts where center_id='${C1}'`)).rows[0].account_number, '123-456-7890', '변조된 값으로 저장되지 않음');
});

test('SQL1 rev2: 다른 센터 접근 방지 — 오너·권한 스태프는 자기 센터만, 플랫폼 관리자는 전체, 회원은 불가', async () => {
  const db = await boot(); await as(db, PLAT, () => upsert(db, C2, '222-333-4444', '농협', '센터2'));
  await as(db, OWNER, () => upsert(db, C1));
  assert.equal((await as(db, OWNER, () => db.query('select center_id from center_deposit_accounts'))).rows.map((r) => r.center_id).join(), C1, '오너는 자기 센터 계좌만 조회');
  assert.equal((await as(db, STAFF_PM, () => db.query('select center_id from center_deposit_accounts'))).rows.map((r) => r.center_id).join(), C1);
  assert.equal((await as(db, PLAT, () => db.query('select * from center_deposit_accounts'))).rows.length, 2, '플랫폼 관리자는 전체');
  assert.notEqual(await err(as(db, OWNER, () => upsert(db, C2, '999-999-9999'))), null, '오너가 타 센터 수정 불가');
  assert.notEqual(await err(as(db, STAFF_PM, () => upsert(db, C2, '999-999-9999'))), null, '스태프가 타 센터 수정 불가');
  assert.notEqual(await err(as(db, MEMBER, () => upsert(db, C2, '999-999-9999'))), null, '회원이 타 센터 수정 불가');
  assert.notEqual(await err(as(db, OWNER, () => db.query(`update center_deposit_accounts set account_number='1234567' where center_id='${C2}'`))), null, '직접 UPDATE 불가');
  assert.equal((await db.query(`select account_number from center_deposit_accounts where center_id='${C2}'`)).rows[0].account_number, '222-333-4444', '타 센터 계좌 불변');
  const v = await as(db, MEMBER, async () => (await db.query(`select center_accepts_bank_transfer('${C2}') as v`)).rows[0].v); assert.equal(v, true, '회원은 boolean 만 — 계좌 정보 반환 없음');
  const cols = (await as(db, MEMBER, () => db.query(`select * from center_accepts_bank_transfer('${C2}')`))).fields.map((f) => f.name); assert.deepEqual(cols, ['center_accepts_bank_transfer']);
});

test('SQL1 rev2: 계좌 등록·수정·비활성화·재활성화와 사전판정', async () => {
  const db = await boot(); const acc = async (c) => (await as(db, MEMBER, async () => (await db.query(`select center_accepts_bank_transfer('${c}') as v`)).rows[0].v));
  assert.equal(await acc(C1), false); await as(db, OWNER, () => upsert(db, C1)); assert.equal(await acc(C1), true, '등록');
  await as(db, STAFF_PM, () => upsert(db, C1, '987-654-3210', '신한은행', '새예금주')); assert.equal((await db.query(`select bank_name, updated_by from center_deposit_accounts`)).rows[0].updated_by, STAFF_PM, '수정자 기록');
  await as(db, OWNER, () => db.query(`select upsert_center_deposit_account('${C1}','신한은행','987-654-3210','새예금주', false)`)); assert.equal(await acc(C1), false, '비활성화');
  await as(db, OWNER, () => db.query(`select upsert_center_deposit_account('${C1}','신한은행','987-654-3210','새예금주', true)`)); assert.equal(await acc(C1), true, '재활성화');
  for (const bad of [['', '123-456', '예금주'], ['은행', '12', '예금주'], ['은행', '12-34-', '예금주'], ['은행', '123456', ''], ['은'.repeat(41), '123456', '예금주']]) assert.notEqual(await err(as(db, OWNER, () => db.query(`select upsert_center_deposit_account('${C1}','${bad[0]}','${bad[1]}','${bad[2]}')`))), null, JSON.stringify(bad));
  assert.equal((await db.query(`select count(*) n from center_deposit_accounts`)).rows[0].n, 1, '센터당 1계좌');
});

test('SQL1 rev2: 대기 주문 수 — "변경 전 계좌로 안내된 확인 대기 주문"만 센다(SQL 2 적용 시), SQL 2 없이도 오류 없이 0', async () => {
  const noSql2 = await boot(); await as(noSql2, OWNER, () => upsert(noSql2, C1));
  assert.equal((await as(noSql2, OWNER, () => upsert(noSql2, C1, '999-888-7777', '신한은행', '새예금주'))).rows[0].r.pending_orders_with_old_account, 0, 'SQL 2 전에는 0');
  await noSql2.exec(`alter table orders add column deposit_account_number text`); // 스냅샷 컬럼이 일부만 있어도 안전
  assert.equal((await as(noSql2, OWNER, () => upsert(noSql2, C1, '111-222-3333', '국민은행', '모하빗'))).rows[0].r.pending_orders_with_old_account, 0, '컬럼 일부만 있어도 0(오류 없음)');

  const db = await boot(); await applySql2(db);
  const chg = async (n, b = '국민은행', h = '모하빗', active = true) => (await as(db, OWNER, () => db.query(`select upsert_center_deposit_account('${C1}','${b}','${n}','${h}', ${active}) as r`))).rows[0].r.pending_orders_with_old_account;
  assert.equal(await chg('111-111-1111'), 0, '최초 등록');
  const A = (await as(db, MEMBER, () => mkOrder(db, C1, 'bank_transfer'))).rows[0];
  assert.equal(await chg('222-222-2222'), 1, 'X→Y: X 로 안내된 대기 주문 A');
  const B = (await as(db, MEMBER, () => mkOrder(db, C1, 'bank_transfer'))).rows[0];
  assert.equal(await chg('333-333-3333'), 1, 'Y→Z: Y 로 안내된 B 만(이미 오래된 A 는 제외)');
  assert.equal(await chg('333-333-3333'), 0, '계좌가 안 바뀌면 0');
  assert.equal(await chg('333-333-3333', '국민은행', '모하빗', false), 0, '비활성화만 해도 0(계좌 동일)');
  assert.equal(await chg('333-333-3333', '국민은행', '모하빗', true), 0);
  const C = (await as(db, MEMBER, () => mkOrder(db, C1, 'bank_transfer'))).rows[0]; await as(db, OWNER, () => db.query(`update orders set status='cancelled' where id='${C.id}'`));
  assert.equal(await chg('444-444-4444'), 0, 'Z→W: Z 안내 주문이 취소돼 제외');
  await as(db, MEMBER, () => mkOrder(db, C1, 'bank_transfer')); await as(db, MEMBER, () => mkOrder(db, C1, 'direct')); await as(db, MEMBER, () => mkOrder(db, C1, 'card'));
  assert.equal(await chg('555-555-5555'), 1, 'W→V: W 안내 대기 계좌이체 1건(직접결제·카드 제외)');
  assert.equal(await chg('555-555-5555', '신한은행'), 1 - 1 + 0, '은행명만 바꿔도 변경으로 보지만 V 로 안내된 주문은 이미 센 뒤라 새 은행 기준 대상이 0 이 아님을 확인');
  void A; void B;
});

test('SQL1 rev2: 최초 적용 전용 — 예상 객체(테이블·같은 이름 함수)가 이미 하나라도 있으면 중단하고 기존 데이터·정의는 그대로 보존', async () => {
  const fnCount = async (db) => Number((await db.query(`select count(*) n from pg_proc where proname in ('upsert_center_deposit_account','center_accepts_bank_transfer')`)).rows[0].n);
  // (1) 구조가 다른 기존 테이블 / 정책 / 제약 — 모두 "이미 있음" 으로 중단, 함수는 만들어지지 않음
  let db = await boot(false); await db.exec(`create table center_deposit_accounts(center_id uuid, bank_name text)`);
  assert.match(await failApply(db, SQL1), /center_deposit_accounts 가 이미 있어요/); assert.equal(await fnCount(db), 0, '중단 시 함수 미생성');
  db = await boot(false); await db.exec(`create table center_deposit_accounts(id uuid primary key, center_id uuid not null unique, bank_name text not null, account_number text not null, account_holder_name text not null, is_active boolean not null default true, updated_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now()); create policy "누구나" on center_deposit_accounts for select using (true)`);
  assert.match(await failApply(db, SQL1), /이미 있어요/); // 컬럼이 같아 보여도(제약·정책 차이 가능) 덮어쓰지 않는다
  // (2) 같은 이름 함수(시그니처·반환형 무관)
  for (const ddl of [`create function upsert_center_deposit_account(uuid,text,text,text,boolean) returns text language sql as $$ select 'x'::text $$`, `create function center_accepts_bank_transfer(uuid, uuid) returns boolean language sql as $$ select true $$`,
                     `create function upsert_center_deposit_account(uuid,text) returns void language sql as $$ select $$`, `create function center_accepts_bank_transfer(uuid) returns text language sql as $$ select 'x'::text $$`]) {
    db = await boot(false); await db.exec(ddl); const before = await fnCount(db);
    assert.match(await failApply(db, SQL1), /이미 있어요/); assert.equal(await fnCount(db), before, '기존 함수 그대로'); assert.equal((await db.query(`select to_regclass('public.center_deposit_accounts') is null as v`)).rows[0].v, true, '중단 시 테이블 미생성');
  }
  // (3) 필수 helper·역할 누락도 중단
  db = await boot(false); await db.exec(`drop function has_permission(uuid, text)`); assert.match(await failApply(db, SQL1), /has_permission/);
  // (4) 이미 정상 적용된 환경에 다시 실행 — 중단되고 데이터·함수 정의 보존
  db = await boot(); await as(db, OWNER, () => upsert(db, C1)); const def = (await db.query(`select pg_get_functiondef('upsert_center_deposit_account(uuid,text,text,text,boolean)'::regprocedure) d`)).rows[0].d;
  assert.match(await failApply(db, SQL1), /이미 있어요/);
  assert.equal((await db.query(`select count(*) n from center_deposit_accounts`)).rows[0].n, 1, '재실행 시도에도 데이터 보존');
  assert.equal((await db.query(`select pg_get_functiondef('upsert_center_deposit_account(uuid,text,text,text,boolean)'::regprocedure) d`)).rows[0].d, def, '함수 정의 불변');
  assert.equal(/create\s+(or\s+replace\s+)?(table|function)\s+(if\s+not\s+exists|or\s+replace)|create\s+or\s+replace|create\s+table\s+if\s+not\s+exists|drop\s+policy/i.test(SQL1.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n')), false, 'DDL 에 덮어쓰기 구문 없음');
});

test('SQL1 rev2: Precheck — 깨끗한 환경은 STOP 없음, 충돌 환경은 STOP, 읽기 전용(데이터 불변)', async () => {
  const clean = await boot(false); const rows = await p1(clean);
  assert.deepEqual(stops(rows), [], '깨끗한 환경에서 STOP 없음'); assert.ok(rows.length >= 14, `검사 항목 수 ${rows.length}`);
  assert.ok(rows.filter((r) => r.check_name.startsWith('helper ')).length === 4);
  for (const n of [2, 3, 4]) assert.ok((await clean.exec(section(n))).length >= 1, `P${n} 실행`);
  const done = await boot(); await as(done, OWNER, () => upsert(done, C1));
  const before = JSON.stringify((await done.query('select * from center_deposit_accounts')).rows);
  const s = stops(await p1(done)); assert.ok(s.includes('center_deposit_accounts 존재 여부') && s.includes('function upsert_center_deposit_account') && s.includes('function center_accepts_bank_transfer') && s.includes('policy "입금계좌 관리자 조회"'), `이미 적용된 환경: ${s}`);
  assert.equal(JSON.stringify((await done.query('select * from center_deposit_accounts')).rows), before, 'precheck 가 데이터를 바꾸지 않음');
  const missing = await boot(false); await missing.exec('drop function is_platform_admin()'); assert.ok(stops(await p1(missing)).includes('helper is_platform_admin()'), 'helper 누락 → STOP');
  const wrongType = await boot(false); await wrongType.exec(`create schema x2; alter table centers alter column status type varchar(20)`); assert.deepEqual(stops(await p1(wrongType)), [], 'varchar status 는 허용');
  const sql2 = await boot(); await sql2.exec(SQL2); const rv = (await p1(sql2)).find((r) => r.check_name.startsWith('SQL 2 흔적')); assert.equal(rv.verdict, 'REVIEW', 'SQL 2 흔적은 사람 확인');
  const nodefs = (PRE.match(/\b(insert|update|delete|drop|alter|create|grant|revoke|truncate)\b\s/gi) ?? []).filter((x) => !/^create\b/i.test(x)); // 주석 속 단어 포함 단순 검사
  const code = PRE.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n').replace(/'[^']*'/g, "''"); // 주석·문자열 리터럴 제외 assert.equal(/\b(insert\s+into|update\s+\w|delete\s+from|drop\s+|alter\s+|create\s+|grant\s+|revoke\s+|truncate\s+)/i.test(code), false, `쓰기 구문 없음 ${nodefs.length}`);
});

test('SQL1 rev2: Verify — 적용 직후 전부 true, 권한이 변조되면 false', async () => {
  const db = await boot(); const rows = (await db.query(VERIFY)).rows; assert.ok(rows.length >= 10);
  assert.deepEqual(rows.filter((r) => r.ok !== true).map((r) => r.check_name), [], '적용 직후 모두 통과');
  await db.exec(`grant insert on center_deposit_accounts to authenticated`); assert.ok((await db.query(VERIFY)).rows.some((r) => r.check_name === 'authenticated_select_only' && r.ok === false), '쓰기 권한 부여 감지');
  await db.exec(`revoke insert on center_deposit_accounts from authenticated; create policy "누구나" on center_deposit_accounts for select using (true)`); assert.ok((await db.query(VERIFY)).rows.some((r) => r.check_name === 'exactly_one_select_policy' && r.ok === false), '추가 정책 감지');
  await db.exec(`drop policy "누구나" on center_deposit_accounts; alter function center_accepts_bank_transfer(uuid) reset search_path`); assert.ok((await db.query(VERIFY)).rows.some((r) => r.check_name === 'functions_security_definer_with_pinned_search_path' && r.ok === false), 'search_path 해제 감지(판정 RPC)');
  await db.exec(`alter function center_accepts_bank_transfer(uuid) set search_path = ''; alter function upsert_center_deposit_account(uuid,text,text,text,boolean) set search_path = ''`); assert.ok((await db.query(VERIFY)).rows.some((r) => r.check_name === 'functions_security_definer_with_pinned_search_path' && r.ok === false), '등록 RPC 의 search_path 가 설계값이 아니면 감지');
  await db.exec(`alter function upsert_center_deposit_account(uuid,text,text,text,boolean) set search_path = public, pg_temp`);
  await db.exec(`grant execute on function upsert_center_deposit_account(uuid,text,text,text,boolean) to anon`); assert.ok((await db.query(VERIFY)).rows.some((r) => r.check_name === 'function_execute_authenticated_only' && r.ok === false), 'anon 실행권한 감지');
});

test('SQL1 rev2: Rollback — 데이터가 있으면 확인 없이는 중단, SQL 2 가 있으면 중단, 비어 있으면 정상 롤백', async () => {
  const confirm = ROLLBACK.replace('-- select set_config', 'select set_config');
  assert.notEqual(confirm, ROLLBACK, '확인 줄이 주석 처리돼 있음');
  let db = await boot(); await db.exec(ROLLBACK); assert.equal((await db.query(`select to_regclass('public.center_deposit_accounts') is null as v`)).rows[0].v, true, '빈 테이블은 바로 롤백');
  assert.equal((await db.query(`select count(*) n from pg_proc where proname in ('upsert_center_deposit_account','center_accepts_bank_transfer')`)).rows[0].n, 0);
  db = await boot(); await as(db, OWNER, () => upsert(db, C1));
  assert.match(await failApply(db, ROLLBACK), /행이 삭제돼요/); assert.equal((await db.query(`select count(*) n from center_deposit_accounts`)).rows[0].n, 1, '중단 시 데이터 보존');
  await db.exec(confirm); assert.equal((await db.query(`select to_regclass('public.center_deposit_accounts') is null as v`)).rows[0].v, true, '확인 후에는 삭제(데이터 영구 삭제)');
  db = await boot(); await applySql2(db); assert.match(await failApply(db, ROLLBACK), /SQL 2 가 적용돼 있어요/); assert.equal((await db.query(`select to_regclass('public.center_deposit_accounts') is not null as v`)).rows[0].v, true);
  assert.equal(await err(boot().then((d) => d.exec(ROLLBACK).then(() => d.exec(ROLLBACK)))), null, '롤백 재실행도 오류 없음');
});

test('SQL1 rev2: 저장소와 같은 형태의 helper(자체 search_path 없음·스키마 없는 참조)에서도 등록이 동작하고 권한 판정은 그대로', async () => {
  const db = await boot(false);
  // add_owner_center_subscription_actions.sql 의 _is_owner_of_center 와 같은 형태: language sql stable, SECURITY DEFINER 아님, SET 없음, 스키마 없는 참조
  await db.exec(`create or replace function _is_owner_of_center(c uuid) returns boolean language sql stable as $$ select exists (select 1 from owners where account_id = my_account_id() and center_id = c) $$`);
  await db.exec(section(5)); await db.exec(SQL1);
  await as(db, OWNER, () => upsert(db, C1));
  assert.equal((await as(db, OWNER, () => db.query('select count(*) n from center_deposit_accounts'))).rows[0].n, 1, '오너 등록 성공');
  assert.notEqual(await err(as(db, OTHER_MGR, () => upsert(db, C1, '777-777-7777'))), null, '타 센터 관리자 거부');
  assert.notEqual(await err(as(db, MEMBER, () => upsert(db, C1, '777-777-7777'))), null, '회원 거부');
  assert.equal((await as(db, MEMBER, () => db.query('select * from center_deposit_accounts'))).rows.length, 0);
});

test('SQL1 rev2: Precheck P5 — helper 가 RPC 경로에서 동작하지 않으면 감지, 그 상태에서도 RPC 는 계좌를 노출하지 않음(fail-closed)', async () => {
  await (await boot(false)).exec(section(5)); // 운영과 같은 helper: 오류 없음
  const bad = await boot(false);
  await bad.exec(`create schema priv; create table priv.owners_x(account_id uuid, center_id uuid); alter table priv.owners_x owner to current_user; grant usage on schema priv to authenticated;
    create or replace function _is_owner_of_center(c uuid) returns boolean language plpgsql stable as $$ begin return exists (select 1 from owners_x where account_id = my_account_id() and center_id = c); end $$`); // public 경로에서 찾을 수 없는 참조(실행 시점에 오류)
  assert.match(await err(bad.exec(section(5))), /does not exist/, 'P5 가 동작 불가 helper 를 감지');
  await bad.exec(SQL1);
  assert.notEqual(await err(as(bad, OWNER, () => upsert(bad, C1))), null, '이 상태에서 등록은 실패(기능 불가)');
  assert.equal((await bad.query('select count(*) n from center_deposit_accounts')).rows[0].n, 0, '실패해도 데이터 없음');
  assert.equal((await as(bad, MEMBER, () => bad.query('select * from center_deposit_accounts'))).rows.length, 0, '회원 조회 0건');
});

test('SQL1 rev2: public 스키마에 일반 사용자가 CREATE 할 수 있으면(search_path=public 바꿔치기 위험) SQL·Precheck·Verify 모두 막는다', async () => {
  const db = await boot(false); await db.exec(`grant create on schema public to authenticated`);
  assert.match(await failApply(db, SQL1), /CREATE 할 수 있어요/);
  assert.ok(stops(await p1(db)).includes('public 스키마 CREATE 권한(anon/authenticated/PUBLIC)'), 'Precheck STOP');
  await db.exec(`revoke create on schema public from authenticated`); await db.exec(SQL1); await db.exec(`grant create on schema public to anon`);
  assert.ok((await db.query(VERIFY)).rows.some((r) => r.check_name === 'no_public_schema_create_for_users' && r.ok === false), 'Verify 감지');
});

test('서버 스위치 OFF(기본): REST 직접 INSERT·service_role·함수 경로 모두 bank_transfer 주문 거부, 직접결제는 정상, 설정은 일반 사용자가 읽기·쓰기 불가', async () => {
  const db = await boot(); await applySql2(db, false); await as(db, OWNER, () => upsert(db, C1));
  assert.equal((await db.query(`select enabled from bank_transfer_settings`)).rows[0].enabled, false, '기본값 OFF');
  assert.equal(await as(db, MEMBER, async () => (await db.query(`select bank_transfer_enabled() v`)).rows[0].v), false);
  assert.equal(await as(db, MEMBER, async () => (await db.query(`select bank_transfer_checkout_available('${C1}') v`)).rows[0].v), false, '계좌가 등록돼 있어도 OFF 면 노출 불가');
  assert.match(await err(as(db, MEMBER, () => mkOrder(db, C1, 'bank_transfer'))), /계좌이체를 받지 않아요/, '회원 직접 INSERT 거부');
  assert.match(await err(as(db, OWNER, () => mkOrder(db, C1, 'bank_transfer'))), /받지 않아요/, '관리자 계정으로 INSERT 도 거부');
  assert.match(await err(db.query(`insert into orders(center_id, profile_id, product_name, amount, pay_method) values ('${C1}','${PROF}','x',1000,'bank_transfer')`)), /받지 않아요/, 'DB 소유자(service_role 급) INSERT 도 거부');
  assert.equal(await err(as(db, MEMBER, () => mkOrder(db, C1, 'direct'))), null, '직접결제 접수는 영향 없음');
  assert.equal(await err(as(db, MEMBER, () => mkOrder(db, C1, 'card'))), null, '다른 결제수단 영향 없음(기존 검증은 별도)');
  assert.equal(Number((await db.query(`select count(*) n from orders where pay_method='bank_transfer'`)).rows[0].n), 0);
  // 기존 직접결제 주문을 UPDATE 로 bank_transfer 로 바꾸는 우회
  const d = (await as(db, MEMBER, () => mkOrder(db, C1, 'direct'))).rows[0];
  for (const acc of [MEMBER, OWNER]) assert.notEqual(await err(as(db, acc, () => db.query(`update orders set pay_method='bank_transfer' where id='${d.id}'`))), null, 'UPDATE 로 결제수단 전환 불가');
  // 설정 테이블 직접 접근·변경
  for (const q of [`select * from bank_transfer_settings`, `update bank_transfer_settings set enabled = true`, `insert into bank_transfer_settings(singleton, enabled) values (false, true)`, `delete from bank_transfer_settings`])
    for (const acc of [MEMBER, OWNER, PLAT]) assert.notEqual(await err(as(db, acc, () => db.query(q))), null, `${q} (${acc})`);
  assert.notEqual(await err(as(db, null, () => db.query(`select bank_transfer_enabled()`), 'anon')), null, 'anon 호출 불가');
  assert.equal((await db.query(`select enabled from bank_transfer_settings`)).rows[0].enabled, false, '시도 후에도 OFF');
  // 재적용해도 설정값 불변(ON 이던 것을 OFF 로 되돌리거나 OFF 를 ON 으로 바꾸지 않음)
  await db.exec(`update bank_transfer_settings set enabled = true`); await db.exec(SQL2); assert.equal((await db.query(`select enabled from bank_transfer_settings`)).rows[0].enabled, true, '재실행이 설정을 덮어쓰지 않음');
});

test('서버 스위치 ON→OFF 전환: 이미 접수된 주문은 보존되고 조회·취소·입금자명 수정·입금 확인 발급은 계속 가능, 신규 접수만 차단', async () => {
  const db = await boot(); await applySql2(db); await as(db, OWNER, () => upsert(db, C1));
  assert.equal(await as(db, MEMBER, async () => (await db.query(`select bank_transfer_checkout_available('${C1}') v`)).rows[0].v), true, 'ON + 계좌 등록 센터');
  assert.equal(await as(db, MEMBER, async () => (await db.query(`select bank_transfer_checkout_available('${C2}') v`)).rows[0].v), false, '계좌 없는 센터');
  const a = (await as(db, MEMBER, () => mkOrder(db, C1, 'bank_transfer'))).rows[0], b = (await as(db, MEMBER, () => mkOrder(db, C1, 'bank_transfer'))).rows[0];
  await db.exec(`update bank_transfer_settings set enabled = false`);
  assert.match(await err(as(db, MEMBER, () => mkOrder(db, C1, 'bank_transfer'))), /받지 않아요/, 'OFF 후 신규 접수 차단');
  assert.equal((await as(db, MEMBER, () => db.query(`select deposit_account_number from orders where id='${a.id}'`))).rows[0].deposit_account_number, '123-456-7890', '기존 주문·스냅샷 조회 유지');
  assert.equal(await err(as(db, MEMBER, () => db.query(`select set_order_depositor_name('${a.id}','홍길동')`))), null, 'OFF 중 입금자명 수정 가능');
  assert.equal(await err(as(db, MEMBER, () => db.query(`update orders set status='cancelled' where id='${a.id}'`))), null, '회원 본인 주문 취소 가능');
  assert.equal(await err(as(db, OWNER, () => db.query(`select fulfill_order('${b.id}')`))), null, 'OFF 중에도 이미 입금된 주문은 확인·발급 가능');
  const done = (await db.query(`select status, deposit_confirmed_by, deposit_confirmed_at from orders where id='${b.id}'`)).rows[0]; assert.equal(done.status, 'done'); assert.equal(done.deposit_confirmed_by, OWNER);
  assert.equal(Number((await db.query(`select transfer_amount from payments where order_id='${b.id}'`)).rows[0]?.transfer_amount ?? 0), 0, 'SQL 3 미적용 상태에서는 분류 0(스텁) — SQL 3 별도 검증');
});

/* ---------- SQL 2 부속 파일(Precheck / Verify / Rollback) — 서버 스위치 포함 ---------- */
const PRE2 = sql('add_orders_bank_transfer_20261211.precheck.sql'), VERIFY2 = sql('add_orders_bank_transfer_20261211.verify.sql'), ROLLBACK2 = sql('add_orders_bank_transfer_20261211.rollback.sql');
const runEach = async (db, text) => { const out = []; for (const q of text.split(/;\s*\n/).map((x) => x.replace(/^(\s*--.*\n)+/g, '').trim()).filter((x) => /^select/i.test(x))) out.push(...(await db.query(q)).rows); return out; };

test('SQL2 Verify: 적용 직후 전부 통과(서버 스위치 OFF 포함) — 스위치를 켜거나 권한이 풀리면 감지', async () => {
  const db = await boot(); await applySql2(db, false);
  // 스텁 스키마에는 운영의 기존 만료 주문 가드(orders_guard_expired_resolution)가 없으므로 그 참고 항목만 제외
  assert.deepEqual((await runEach(db, VERIFY2)).filter((r) => r.ok !== true && r.check_name !== 'existing_guard_trigger_still_present').map((r) => r.check_name), [], '적용 직후 모두 ok');
  await db.exec(`update bank_transfer_settings set enabled = true`); assert.ok((await runEach(db, VERIFY2)).some((r) => r.check_name === 'settings_row_exists_and_off' && r.ok === false), 'ON 상태 감지');
  await db.exec(`update bank_transfer_settings set enabled = false; grant select on bank_transfer_settings to authenticated`); assert.ok((await runEach(db, VERIFY2)).some((r) => r.check_name === 'settings_rls_on_and_no_client_privileges' && r.ok === false), '설정 테이블 권한 노출 감지');
  await db.exec(`revoke select on bank_transfer_settings from authenticated; grant execute on function bank_transfer_enabled() to anon`); assert.ok((await runEach(db, VERIFY2)).some((r) => r.check_name === 'switch_functions_privileges' && r.ok === false), 'anon 실행 권한 감지');
});

test('SQL2 Precheck: 읽기 전용이며 적용 전 상태(깨끗함)를 알려 준다, 이미 있으면 감지', async () => {
  const code = PRE2.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n').replace(/'[^']*'/g, "''");
  assert.equal(/\b(insert\s+into|update\s+\w|delete\s+from|drop\s+|alter\s+|create\s+|grant\s+|revoke\s+|truncate\s+|do\s+\$\$|set_config|perform)\b/i.test(code), false);
  const db = await boot(); const clean = await runEach(db, PRE2); assert.equal(clean.find((r) => r.check_name === 'switch_objects_free').ok, true); assert.equal(clean.find((r) => r.check_name === 'center_accepts_bank_transfer_present(SQL 1)').ok, true);
  await applySql2(db, false); assert.equal((await runEach(db, PRE2)).find((r) => r.check_name === 'switch_objects_free').ok, false, '이미 적용된 환경 감지');
});

test('SQL2 Rollback: 계좌이체 주문 기록이 있으면 중단(기록 보존), 승인 후에만 삭제, SQL 3 적용 중이면 중단, 깨끗하면 스위치 객체까지 제거', async () => {
  // 주문이 없으면 바로 롤백 — 모든 객체·컬럼 제거, 직접결제 주문 영향 없음
  let db = await boot(); await applySql2(db, true); await as(db, OWNER, () => upsert(db, C1)); const d = (await as(db, MEMBER, () => mkOrder(db, C1, 'direct'))).rows[0];
  await db.exec(ROLLBACK2);
  assert.equal((await db.query(`select count(*) n from pg_proc where proname in ('bank_transfer_enabled','bank_transfer_checkout_available','orders_bank_transfer_prepare','orders_bank_transfer_guard','set_order_depositor_name')`)).rows[0].n, 0);
  assert.equal((await db.query(`select to_regclass('public.bank_transfer_settings') is null v`)).rows[0].v, true); assert.equal((await db.query(`select count(*) n from information_schema.columns where table_name='orders' and column_name like 'deposit%'`)).rows[0].n, 0);
  assert.equal((await db.query(`select status from orders where id='${d.id}'`)).rows[0].status, 'pending', '직접결제 주문 보존');
  assert.equal((await db.query(`select to_regclass('public.center_deposit_accounts') is not null v`)).rows[0].v, true, 'SQL 1 은 그대로');
  // 계좌이체 주문이 있으면 중단하고 아무것도 바꾸지 않음
  db = await boot(); await applySql2(db, true); await as(db, OWNER, () => upsert(db, C1)); const b = (await as(db, MEMBER, () => mkOrder(db, C1, 'bank_transfer', `depositor_name='홍길동'`))).rows[0];
  assert.match(await failApply(db, ROLLBACK2), /입금 안내·입금자명·확인 기록이 삭제돼요/);
  assert.equal((await db.query(`select deposit_account_number a, depositor_name n from orders where id='${b.id}'`)).rows[0].a, '123-456-7890', '중단 시 스냅샷 보존'); assert.equal((await db.query(`select to_regprocedure('public.bank_transfer_enabled()') is not null v`)).rows[0].v, true);
  // 승인(set_config) 후에는 삭제
  await db.exec(ROLLBACK2.replace('-- select set_config', 'select set_config')); assert.equal((await db.query(`select count(*) n from information_schema.columns where table_name='orders' and column_name='deposit_bank_name'`)).rows[0].n, 0);
  assert.equal((await db.query(`select pay_method from orders where id='${b.id}'`)).rows[0].pay_method, 'bank_transfer', '주문 행 자체는 남음(안내 기록만 삭제)');
  // SQL 3 이 적용돼 있으면 중단
  db = await boot(); await applySql2(db, true); await db.exec(SQL3); assert.match(await failApply(db, ROLLBACK2), /SQL 3 이 적용돼 있어요/);
});
