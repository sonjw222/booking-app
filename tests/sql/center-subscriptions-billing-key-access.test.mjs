// 격리 PostgreSQL(PGlite) — center_subscriptions 청구키 컬럼 접근 계약(F3, 2026-12-22). 운영 접근 없음, 실제 청구키 값 없음(더미 문자열).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE + '/dist/index.js').href : '@electric-sql/pglite');
const D = 'docs/qa/f3-billing-columns-20261222/sql/fix_center_subscriptions_billing_key_column_access_20261222_proposed';
const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const strip = s => s.replace(/^\s*begin;\s*$/gim, '').replace(/^\s*commit;\s*$/gim, '');
const fixSql = strip(read(D + '.sql')), rollbackSql = strip(read(D + '.rollback.sql'));
const verifySql = read(D + '.verify.sql'), precheckSql = read(D + '.precheck.sql');
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C1 = id(1), C2 = id(2);
const U = { owner: 'u-owner', staff: 'u-staff', c2Owner: 'u-c2', admin: 'u-admin' };
const DUMMY = 'DUMMY-NOT-A-REAL-KEY';

async function world(applied) {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    create schema auth; create function auth.uid() returns text language sql stable as $$ select nullif(current_setting('app.auth_uid', true), '') $$;
    grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
    create table accounts(id uuid primary key, auth_id text unique, is_platform_admin boolean default false);
    create table manager_centers(id uuid primary key, account_id uuid, center_id uuid, status text default 'active');
    create function my_account_id() returns uuid language sql stable security definer as $$ select id from accounts where auth_id = auth.uid() $$;
    create function is_platform_admin() returns boolean language sql stable security definer as $$ select coalesce((select is_platform_admin from accounts where auth_id = auth.uid()), false) $$;
    create function my_managed_center_ids() returns setof uuid language sql stable security definer as $$ select center_id from manager_centers where account_id = my_account_id() and status = 'active' $$;
    create table subscription_plans(id uuid primary key, name text, monthly_price int, max_products int);
    create table center_subscriptions(
      id uuid primary key default gen_random_uuid(), center_id uuid unique, plan_id uuid, status text, billing_key text, billing_customer_key text,
      card_last4 text, card_company text, next_billing_date date, created_at timestamptz default now(), updated_at timestamptz default now(),
      alimtalk_addon boolean default false, alimtalk_addon_unit_price int, alimtalk_addon_price int, billing_review_override boolean default false,
      billing_locked_until timestamptz, retry_count int default 0);
    create table center_subscription_charges(id uuid primary key default gen_random_uuid(), subscription_id uuid, amount int);
    create table products(id uuid primary key default gen_random_uuid(), center_id uuid, name text);
    alter table center_subscriptions enable row level security; alter table center_subscription_charges enable row level security;
    create policy "센터 구독 조회" on center_subscriptions for select using ((center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids)) OR is_platform_admin());
    create policy "센터 구독 청구내역 조회" on center_subscription_charges for select using (subscription_id IN (select cs.id from center_subscriptions cs where cs.center_id IN (select my_managed_center_ids())));
    -- 운영 기본 GRANT 재현(테이블 단위 전체)
    grant all on center_subscriptions, center_subscription_charges, subscription_plans, products to anon, authenticated;
    grant select, insert, update, delete on center_subscriptions to service_role;
    insert into accounts(id, auth_id, is_platform_admin) values ('${id(21)}','${U.owner}',false),('${id(22)}','${U.staff}',false),('${id(23)}','${U.c2Owner}',false),('${id(24)}','${U.admin}',true);
    insert into manager_centers values ('${id(31)}','${id(21)}','${C1}','active'),('${id(32)}','${id(22)}','${C1}','active'),('${id(33)}','${id(23)}','${C2}','active');
    insert into subscription_plans values ('${id(41)}','pro',10000,5);
    insert into center_subscriptions(id, center_id, plan_id, status, billing_key, billing_customer_key, card_last4, card_company, billing_review_override)
      values ('${id(51)}','${C1}','${id(41)}','active','${DUMMY}-1','center-${C1}','1234','샘플카드',true), ('${id(52)}','${C2}','${id(41)}','active','${DUMMY}-2','center-${C2}','5678','샘플카드',false);
    insert into center_subscription_charges(subscription_id, amount) values ('${id(51)}', 10000);
    -- 운영의 enforce_*_limit 재현: 호출자 권한(invoker)으로 plan_id/center_id 만 읽는 트리거
    create function enforce_product_limit() returns trigger language plpgsql as $$
    declare v_max int; begin select sp.max_products into v_max from center_subscriptions cs join subscription_plans sp on sp.id = cs.plan_id where cs.center_id = new.center_id;
      if v_max is not null and (select count(*) from products where center_id = new.center_id) >= v_max then raise exception 'limit'; end if; return new; end $$;
    create trigger t_enforce_product before insert on products for each row execute function enforce_product_limit();
    -- SECURITY DEFINER 관리자 RPC 재현(select * 사용 — 영향 없어야 함)
    create function admin_dump_subscription(p_center uuid) returns json language sql security definer as $$ select row_to_json(cs) from center_subscriptions cs where cs.center_id = p_center $$;
    grant execute on function admin_dump_subscription(uuid) to authenticated;
  `);
  if (applied) await db.exec(fixSql);
  return db;
}
async function as(db, role, who, sql) {
  await db.exec(`reset role; select set_config('app.auth_uid', '${who ?? ''}', false); set role ${role};`);
  try { const r = await db.query(sql); return { ok: true, rows: r.rows }; }
  catch (e) { return { ok: false, msg: String(e.message), code: e.code }; }
  finally { await db.exec('reset role'); }
}
const UI_COLS = `id, center_id, plan_id, status, card_last4, card_company, next_billing_date, updated_at, retry_count, alimtalk_addon, alimtalk_addon_unit_price, billing_review_override`;

test('재현(수정 전): 센터 스태프·오너·플랫폼 관리자는 REST 로 billing_key 를 읽을 수 있고, anon 도 테이블 권한은 있다', async () => {
  const db = await world(false);
  for (const who of [U.owner, U.staff, U.admin]) {
    const r = await as(db, 'authenticated', who, `select billing_key, billing_customer_key from center_subscriptions where center_id = '${C1}'`);
    assert.equal(r.ok, true); assert.ok(r.rows[0].billing_key.startsWith(DUMMY), `${who} 가 청구키를 읽음(결함)`);
  }
  assert.equal((await as(db, 'anon', null, `select billing_key from center_subscriptions`)).ok, true);   // 권한은 있음(RLS 로 0행)
});
test('수정 후: authenticated·anon 은 청구키 2개 컬럼을 직접·select * 로 읽을 수 없다(42501)', async () => {
  const db = await world(true);
  for (const who of [U.owner, U.staff, U.admin, U.c2Owner]) {
    for (const q of [`select billing_key from center_subscriptions`, `select billing_customer_key from center_subscriptions`, `select * from center_subscriptions`,
                     `select cs.billing_key from center_subscriptions cs where cs.center_id = '${C1}'`, `select count(*) from center_subscriptions where billing_key is not null`]) {
      const r = await as(db, 'authenticated', who, q); assert.equal(r.ok, false, `${who}: ${q}`); assert.equal(r.code, '42501');
    }
  }
  for (const q of [`select billing_key from center_subscriptions`, `select id from center_subscriptions`, `select * from center_subscriptions`]) assert.equal((await as(db, 'anon', null, q)).code, '42501');
});
test('수정 후: 화면이 쓰는 컬럼 조회·구독 상태·마스킹 카드·플랜 조인은 오너·스태프·플랫폼 관리자에게 그대로(RLS 범위 유지)', async () => {
  const db = await world(true);
  for (const who of [U.owner, U.staff]) {
    const r = await as(db, 'authenticated', who, `select ${UI_COLS}, subscription_plans(name) from center_subscriptions limit 0`.replace(', subscription_plans(name)', ''));
    assert.equal(r.ok, true);
    const rows = (await as(db, 'authenticated', who, `select ${UI_COLS}, sp.name as plan_name, sp.monthly_price from center_subscriptions cs join subscription_plans sp on sp.id = cs.plan_id`.replace(UI_COLS, UI_COLS.split(', ').map(c => 'cs.' + c).join(', ')))).rows;
    assert.equal(rows.length, 1); assert.equal(rows[0].card_last4, '1234'); assert.equal(rows[0].billing_review_override, true);   // 자기 센터 1행만
  }
  assert.equal((await as(db, 'authenticated', U.admin, `select ${UI_COLS} from center_subscriptions`)).rows.length, 2);           // 운영자 전체 현황
  assert.equal((await as(db, 'authenticated', U.c2Owner, `select ${UI_COLS} from center_subscriptions`)).rows.length, 1);         // 타 센터 오너는 자기 것만
});
test('수정 후: service_role(청구 서버)은 청구키를 그대로 읽고 갱신한다', async () => {
  const db = await world(true);
  const r = await as(db, 'service_role', null, `select billing_key, billing_customer_key from center_subscriptions where center_id = '${C1}'`);
  assert.equal(r.ok, true); assert.ok(r.rows[0].billing_key.startsWith(DUMMY));
  assert.equal((await as(db, 'service_role', null, `update center_subscriptions set billing_key = '${DUMMY}-new', card_last4 = '9999' where center_id = '${C1}' returning id`)).rows.length, 1);
});
test('수정 후: 회귀 없음 — invoker 트리거(plan_id/center_id), 청구내역 정책, SECURITY DEFINER RPC(select *)', async () => {
  const db = await world(true);
  assert.equal((await as(db, 'authenticated', U.owner, `insert into products(center_id, name) values ('${C1}', 'p1') returning id`)).ok, true);   // 한도 트리거가 plan 조회
  assert.equal((await as(db, 'authenticated', U.owner, `select amount from center_subscription_charges`)).rows.length, 1);
  assert.equal((await as(db, 'authenticated', U.staff, `select amount from center_subscription_charges`)).rows.length, 1);
  assert.equal((await as(db, 'authenticated', U.c2Owner, `select amount from center_subscription_charges`)).rows.length, 0);
  const dump = await as(db, 'authenticated', U.admin, `select admin_dump_subscription('${C1}') as j`);
  assert.equal(dump.ok, true);   // DEFINER 는 소유자 권한이라 select * 가능(이 SQL 의 영향 대상 아님)
});
test('Precheck 는 적용 전 모두 true, Verify 는 적용 후 모두 true(적용 전엔 일부 false)', async () => {
  const pre = await world(false);
  assert.ok((await pre.query(precheckSql)).rows.every(r => r.ok === true), 'precheck');
  assert.ok((await pre.query(verifySql)).rows.some(r => r.ok === false));
  const post = await world(true);
  const v = (await post.query(verifySql)).rows; assert.ok(v.every(r => r.ok === true), JSON.stringify(v));
});
test('안전장치: 컬럼이 늘었거나(감사 시점과 다름) 이미 회수된 상태면 적용이 중단된다', async () => {
  const db = await world(false);
  await db.exec(`alter table center_subscriptions add column new_col text`);
  await assert.rejects(() => db.exec(fixSql), /컬럼 구성이 감사 시점과 다름/);
  assert.equal((await as(db, 'authenticated', U.owner, `select billing_key from center_subscriptions`)).ok, true);   // 아무것도 바뀌지 않음
  const db2 = await world(true);
  await assert.rejects(() => db2.exec(fixSql), /이미 테이블 단위 SELECT 가 회수/);                                      // 재적용 방지
});
test('롤백: 적용 후 롤백하면 수정 전 권한으로 복원되고 데이터는 불변', async () => {
  const db = await world(true);
  await db.exec(rollbackSql);
  const r = await as(db, 'authenticated', U.owner, `select billing_key from center_subscriptions where center_id = '${C1}'`);
  assert.equal(r.ok, true); assert.ok(r.rows[0].billing_key.startsWith(DUMMY));
  assert.equal((await db.query(`select count(*)::int c from center_subscriptions`)).rows[0].c, 2);
});
