import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

/* 센터 오너 구독 RPC(center_change_own_subscription_plan / center_cancel_own_subscription) — 1차 출시 서버 게이트 초안 검증(운영 미적용).
   저장소의 실제 RPC 원문(add_owner_center_subscription_actions.sql)을 그대로 읽어 PGlite 에 올린다. helper 는 운영 P3 정의(SECURITY INVOKER·SET 없음 / 나머지 SD+search_path=public)를 모사. */
const root = new URL('../../', import.meta.url), dir = new URL('docs/qa/launch-server-hardening-20261222/sql/', root);
const read = (u) => readFileSync(u, 'utf8'), sql = (n) => read(new URL(n, dir));
const ORIG = read(new URL('add_owner_center_subscription_actions.sql', root));
const block = (name) => { const a = ORIG.indexOf(`create or replace function ${name}(`); return ORIG.slice(a, ORIG.indexOf('$$;', ORIG.indexOf('as $$', a)) + 3); };
const GATE = sql('fix_owner_subscription_rpc_launch_gate_20261222_proposed.sql'), ROLLBACK = sql('fix_owner_subscription_rpc_launch_gate_20261222_proposed.rollback.sql'),
  PRE = sql('fix_owner_subscription_rpc_launch_gate_20261222_proposed.precheck.sql'), VERIFY = sql('fix_owner_subscription_rpc_launch_gate_20261222_proposed.verify.sql');
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const C1 = id(101), C2 = id(102), C3 = id(103), OWN = id(1), PADM_OWN = id(2), REV_OWN = id(3), PADM_NOT_OWN = id(4), MEMBER = id(5), STAFF = id(6);
const PLAN_BASIC = id(201), PLAN_BIG = id(202), PLAN_SMALL = id(203);

const schema = `
create role authenticated; create role anon; create role service_role;
create schema auth; create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table accounts(id uuid primary key, auth_id uuid, merged_into uuid, is_platform_admin boolean default false);
create table account_auth_identities(auth_id uuid, account_id uuid);
create table center_roles(id uuid primary key, center_id uuid, is_owner boolean default false);
create table manager_centers(id uuid primary key default gen_random_uuid(), center_id uuid, account_id uuid, role_id uuid, status text default 'active');
create table subscription_plans(id uuid primary key, name text, monthly_price int default 0, max_rooms int, max_staff int, max_members int, max_products int, is_active boolean default true, is_default boolean default false);
create table center_subscriptions(center_id uuid primary key, plan_id uuid, status text default 'pending_billing_setup', billing_review_override boolean not null default false, updated_at timestamptz default now());
create table center_subscription_charges(id uuid primary key default gen_random_uuid(), center_id uuid, amount int);
create table rooms(id uuid primary key default gen_random_uuid(), center_id uuid); create table center_members(id uuid primary key default gen_random_uuid(), center_id uuid); create table products(id uuid primary key default gen_random_uuid(), center_id uuid, is_active boolean default true);
-- 운영 P3 정의 모사
create function my_account_id() returns uuid language sql stable security definer set search_path = public as $$ select coalesce((select coalesce(merged_into, id) from accounts where auth_id = auth.uid()), (select account_id from account_auth_identities where auth_id = auth.uid())) $$;
create function is_platform_admin() returns boolean language sql stable security definer set search_path = public as $$ select coalesce((select is_platform_admin from accounts where id = my_account_id()), false) $$;
create function _is_owner_of_center(p_center_id uuid) returns boolean language sql stable as $$ select exists (select 1 from manager_centers mc join center_roles cr on cr.id = mc.role_id where mc.center_id = p_center_id and mc.account_id = my_account_id() and cr.is_owner and mc.status = 'active') $$;
grant usage on schema public to authenticated, anon; grant select on all tables in schema public to authenticated;
`;
async function boot({ gate = false } = {}) {
  const db = new PGlite(); await db.exec(schema);
  await db.exec(`insert into accounts values ('${OWN}','${OWN}',null,false),('${PADM_OWN}','${PADM_OWN}',null,true),('${REV_OWN}','${REV_OWN}',null,false),('${PADM_NOT_OWN}','${PADM_NOT_OWN}',null,true),('${MEMBER}','${MEMBER}',null,false),('${STAFF}','${STAFF}',null,false);
    insert into center_roles values ('${id(901)}','${C1}',true),('${id(902)}','${C2}',true),('${id(903)}','${C3}',true),('${id(904)}','${C1}',false);
    insert into manager_centers(center_id, account_id, role_id) values ('${C1}','${OWN}','${id(901)}'),('${C2}','${PADM_OWN}','${id(902)}'),('${C3}','${REV_OWN}','${id(903)}'),('${C1}','${STAFF}','${id(904)}');
    insert into subscription_plans values ('${PLAN_BASIC}','기본',0,null,null,null,null,true,true),('${PLAN_BIG}','대형',99000,null,null,null,null,true,false),('${PLAN_SMALL}','소형',0,1,1,1,1,true,false);
    insert into center_subscriptions(center_id, plan_id, status, billing_review_override) values ('${C1}','${PLAN_BASIC}','pending_billing_setup',false),('${C2}','${PLAN_BASIC}','pending_billing_setup',false),('${C3}','${PLAN_BASIC}','pending_billing_setup',true);
    insert into center_subscription_charges(center_id, amount) values ('${C1}', 10000);`);
  await db.exec(block('center_change_own_subscription_plan')); await db.exec(block('center_cancel_own_subscription'));   // 저장소 원문 그대로(= 게이트 전 상태)
  await db.exec(`revoke all on center_subscriptions from authenticated`); // 일반 사용자는 테이블 직접 쓰기 불가(정책 없음) — RPC 만 경로
  if (gate) await db.exec(GATE);
  return db;
}
const as = async (db, acc, fn, role = 'authenticated') => { await db.exec(`select set_config('test.uid','${acc ?? ''}',false); set role ${role}`); try { return await fn(); } finally { await db.exec(`reset role; select set_config('test.uid','',false)`); } };
const err = async (p) => { try { await p; return null; } catch (e) { return { msg: String(e.message), code: e.code }; } };
const change = (db, c, plan) => db.query(`select center_change_own_subscription_plan('${c}','${plan}')`);
const cancel = (db, c) => db.query(`select center_cancel_own_subscription('${c}')`);
const sub = async (db, c) => (await db.query(`select plan_id, status from center_subscriptions where center_id='${c}'`)).rows[0];

test('현재(게이트 전): 일반 센터 오너가 UI 없이 RPC 직접 호출로 플랜 변경·구독 취소 가능 — 서버 우회 재현', async () => {
  const db = await boot();
  assert.equal(await err(as(db, OWN, () => db.query(`update center_subscriptions set status='canceled' where center_id='${C1}'`))) !== null, true, '테이블 직접 UPDATE 는 불가(정책·권한 없음)');
  assert.equal(await err(as(db, OWN, () => change(db, C1, PLAN_BIG))), null, '일반 오너 플랜 변경 성공(우회)');
  assert.equal((await sub(db, C1)).plan_id, PLAN_BIG, '요금 높은 플랜으로 결제 없이 변경됨');
  assert.equal(await err(as(db, OWN, () => cancel(db, C1))), null, '일반 오너 구독 취소 성공(우회)');
  assert.equal((await sub(db, C1)).status, 'canceled');
  assert.notEqual(await err(as(db, MEMBER, () => change(db, C1, PLAN_BIG))), null, '오너 아닌 회원은 거부(기존)');
  assert.notEqual(await err(as(db, STAFF, () => cancel(db, C1))), null, '스태프(오너 아님)도 거부(기존)');
  assert.notEqual(await err(as(db, OWN, () => change(db, C2, PLAN_BIG))), null, '타 센터 오너는 거부(기존)');
  assert.notEqual(await err(as(db, null, () => change(db, C1, PLAN_BIG), 'anon')), null, 'anon 거부(기존)');
});

test('게이트 적용 후: 일반 오너는 서버에서 차단(42501)·데이터 불변, 플랫폼 관리자·심사 센터 오너는 기존대로 동작', async () => {
  const db = await boot({ gate: true });
  const before = JSON.stringify((await db.query(`select * from center_subscriptions order by center_id`)).rows);
  for (const fn of [() => change(db, C1, PLAN_BIG), () => cancel(db, C1)]) { const e = await err(as(db, OWN, fn)); assert.equal(e?.code, '42501'); assert.match(e.msg, /이용할 수 없는 기능/); }
  assert.equal(JSON.stringify((await db.query(`select * from center_subscriptions order by center_id`)).rows), before, '차단 시 구독 데이터 불변');
  assert.equal(await err(as(db, PADM_OWN, () => change(db, C2, PLAN_BIG))), null, '플랫폼 관리자(오너)는 기존대로'); assert.equal((await sub(db, C2)).plan_id, PLAN_BIG);
  assert.equal(await err(as(db, PADM_OWN, () => cancel(db, C2))), null); assert.equal((await sub(db, C2)).status, 'canceled');
  assert.equal(await err(as(db, REV_OWN, () => change(db, C3, PLAN_BIG))), null, '심사 센터(billing_review_override) 오너는 기존대로'); assert.equal((await sub(db, C3)).plan_id, PLAN_BIG);
  assert.equal(await err(as(db, REV_OWN, () => cancel(db, C3))), null);
  assert.match((await err(as(db, PADM_NOT_OWN, () => change(db, C1, PLAN_BIG)))).msg, /오너만/, '오너가 아닌 플랫폼 관리자는 기존 메시지(관리자 전용 RPC 를 써야 함 — 변화 없음)');
  assert.match((await err(as(db, MEMBER, () => change(db, C1, PLAN_BIG)))).msg, /오너만/, '비오너는 기존 메시지 그대로');
  assert.notEqual(await err(as(db, null, () => cancel(db, C1), 'anon')), null);
  assert.equal(Number((await db.query(`select count(*) n from center_subscription_charges`)).rows[0].n), 1, '과거 결제 내역 불변');
});

test('게이트 통과 후에도 기존 플랜 제한 검사는 그대로(룸 수 초과 시 거부) + 오너 확인이 게이트보다 먼저', async () => {
  const db = await boot({ gate: true });
  await db.exec(`insert into rooms(center_id) values ('${C2}'),('${C2}')`);
  assert.match((await err(as(db, PADM_OWN, () => change(db, C2, PLAN_SMALL)))).msg, /룸이 2개/);
  assert.equal((await sub(db, C2)).plan_id, PLAN_BASIC, '거부 시 플랜 불변');
  assert.match((await err(as(db, MEMBER, () => cancel(db, C1)))).msg, /오너만/, '비오너에게는 게이트 메시지가 아니라 기존 오너 메시지(정보 노출 없음)');
});

test('게이트: 두 함수 모두 search_path 고정·EXECUTE 권한·소유자·시그니처 불변, Verify 통과, 재적용은 중단, 롤백하면 우회 상태 복귀', async () => {
  const db = await boot(); const meta = async () => (await db.query(`select proname, prosecdef, proconfig, proacl::text acl, pg_get_userbyid(proowner) owner, pronargs from pg_proc where proname in ('center_change_own_subscription_plan','center_cancel_own_subscription') order by 1`)).rows;
  const b = await meta(); assert.deepEqual(b.map((r) => r.proconfig), [null, null], '게이트 전: search_path 미지정');
  await db.exec(GATE); const a = await meta();
  assert.deepEqual(a.map((r) => r.proconfig), [['search_path=public'], ['search_path=public']]);
  assert.deepEqual(a.map((r) => [r.prosecdef, r.acl, r.owner, r.pronargs]), b.map((r) => [r.prosecdef, r.acl, r.owner, r.pronargs]), 'SECURITY DEFINER·권한·소유자·인자 수 불변');
  assert.deepEqual((await db.query(VERIFY)).rows.filter((r) => r.ok !== true).map((r) => r.check_name), [], 'Verify 모두 통과');
  const e = await err(db.exec(GATE)); await db.exec('rollback'); assert.match(e.msg, /이미 게이트가 적용된/, '재적용은 중단'); assert.deepEqual((await meta()).map((r) => r.proconfig), a.map((r) => r.proconfig));
  await db.exec(ROLLBACK); assert.equal(await err(as(db, OWN, () => change(db, C1, PLAN_BIG))), null, '롤백 후에는 원래(우회 가능) 상태');
});

test('P6 Precheck 는 읽기 전용이며(쓰기 구문 없음) 게이트 전 정의를 보여 준다', async () => {
  const db = await boot(); const code = PRE.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n').replace(/'[^']*'/g, "''");
  assert.equal(/\b(insert\s+into|update\s+\w|delete\s+from|drop\s+|alter\s+|create\s+|grant\s+|revoke\s+|truncate\s+|do\s+\$\$|set_config|perform)\b/i.test(code), false);
  const parts = PRE.split(/^-- P6[a-e]\. /m).slice(1); assert.equal(parts.length, 5);
  const before = JSON.stringify((await db.query('select * from center_subscriptions order by center_id')).rows);
  const defs = (await db.query(parts[0].split('\n').slice(1).join('\n'))).rows; assert.equal(defs.length, 2); assert.ok(defs.every((r) => !/is_platform_admin/.test(r.definition)), '게이트 전 정의');
  for (const p of parts.slice(1)) await db.query(p.split('\n').slice(1).join('\n'));
  assert.equal(JSON.stringify((await db.query('select * from center_subscriptions order by center_id')).rows), before, '데이터 불변');
});
