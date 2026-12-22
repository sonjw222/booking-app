// 격리 PostgreSQL(PGlite) — 구독 RPC 서버 게이트(2026-12-22 운영 정의 스냅샷) 감사: UI 를 우회한 직접 RPC 호출 차단.
// 실행: PGLITE_MODULE=<pglite 디렉터리> node --test tests/sql/subscription-rpc-launch-gate.test.mjs  (네트워크·운영 DB 접근 없음)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE + '/dist/index.js').href : '@electric-sql/pglite');
const defs = readFileSync(new URL('./live-subscription-rpcs-20261222.sql', import.meta.url), 'utf8');
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C_NORMAL = id(1), C_REVIEW = id(2), C_OTHER = id(3), PLAN_A = id(41), PLAN_B = id(42);
const U = { ownerNormal: 'u-on', ownerReview: 'u-or', staffNormal: 'u-sn', admin: 'u-admin', anon: '' };

async function world() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    create schema auth; create function auth.uid() returns text language sql stable as $$ select nullif(current_setting('app.auth_uid', true), '') $$;
    grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
    create table accounts(id uuid primary key, auth_id text unique, is_platform_admin boolean default false);
    create table center_roles(id uuid primary key, center_id uuid, is_owner boolean default false);
    create table manager_centers(id uuid primary key, account_id uuid, center_id uuid, role_id uuid, status text default 'active');
    create table subscription_plans(id uuid primary key, name text, max_rooms int, max_staff int, max_members int, max_products int);
    create table center_subscriptions(center_id uuid primary key, plan_id uuid, status text default 'active', billing_review_override boolean default false, updated_at timestamptz);
    create table rooms(id uuid primary key default gen_random_uuid(), center_id uuid);
    create table center_members(center_id uuid, profile_id uuid);
    create table products(id uuid primary key default gen_random_uuid(), center_id uuid, is_active boolean default true);
    create function is_platform_admin() returns boolean language sql stable as $$ select coalesce((select is_platform_admin from accounts where auth_id = auth.uid()), false) $$;
    create function _is_owner_of_center(p_center_id uuid) returns boolean language sql stable as $$
      select exists (select 1 from manager_centers mc join center_roles cr on cr.id = mc.role_id join accounts a on a.id = mc.account_id
        where mc.center_id = p_center_id and a.auth_id = auth.uid() and cr.is_owner and mc.status = 'active') $$;
    insert into subscription_plans values ('${PLAN_A}','basic',null,null,null,null),('${PLAN_B}','pro',null,null,null,null);
    insert into center_subscriptions values ('${C_NORMAL}','${PLAN_A}','active',false,null),('${C_REVIEW}','${PLAN_A}','active',true,null),('${C_OTHER}','${PLAN_A}','active',false,null);
    insert into center_roles values ('${id(11)}','${C_NORMAL}',true),('${id(12)}','${C_REVIEW}',true),('${id(13)}','${C_NORMAL}',false);
    insert into accounts(id,auth_id,is_platform_admin) values ('${id(21)}','${U.ownerNormal}',false),('${id(22)}','${U.ownerReview}',false),('${id(23)}','${U.staffNormal}',false),('${id(24)}','${U.admin}',true);
    insert into manager_centers values ('${id(31)}','${id(21)}','${C_NORMAL}','${id(11)}','active'),('${id(32)}','${id(22)}','${C_REVIEW}','${id(12)}','active'),('${id(33)}','${id(23)}','${C_NORMAL}','${id(13)}','active');
  `);
  await db.exec(defs);
  await db.exec(`grant execute on all functions in schema public to authenticated, anon;`);
  return db;
}
async function rpc(db, who, sql, params) {
  await db.exec(`reset role; select set_config('app.auth_uid', '${who}', false); set role authenticated;`);
  try { await db.query(sql, params); return { ok: true }; }
  catch (e) { return { ok: false, msg: String(e.message), code: e.code }; }
  finally { await db.exec('reset role'); }
}
const planOf = async (db, c) => (await db.query('select plan_id, status from center_subscriptions where center_id=$1', [c])).rows[0];
const change = (c) => ['select center_change_own_subscription_plan($1,$2)', [c, PLAN_B]];
const cancel = (c) => ['select center_cancel_own_subscription($1)', [c]];

test('일반 센터 오너: 플랜 변경·구독 취소를 직접 RPC 로 호출해도 거부(42501), 데이터 불변', async () => {
  const db = await world();
  const a = await rpc(db, U.ownerNormal, ...change(C_NORMAL)), b = await rpc(db, U.ownerNormal, ...cancel(C_NORMAL));
  assert.equal(a.ok, false); assert.equal(a.code, '42501');
  assert.equal(b.ok, false); assert.equal(b.code, '42501');
  assert.deepEqual(await planOf(db, C_NORMAL), { plan_id: PLAN_A, status: 'active' });
});
test('심사 센터(billing_review_override=true) 오너: 허용 — 공식 심사 예외 유지', async () => {
  const db = await world();
  assert.equal((await rpc(db, U.ownerReview, ...change(C_REVIEW))).ok, true);
  assert.equal((await planOf(db, C_REVIEW)).plan_id, PLAN_B);
  assert.equal((await rpc(db, U.ownerReview, ...cancel(C_REVIEW))).ok, true);
  assert.equal((await planOf(db, C_REVIEW)).status, 'canceled');
});
test('심사 예외는 다른 센터로 확장되지 않는다: 심사 센터 오너가 일반 센터 ID 를 지정하면 오너 검사에서 거부', async () => {
  const db = await world();
  const r = await rpc(db, U.ownerReview, ...change(C_NORMAL));
  assert.equal(r.ok, false); assert.match(r.msg, /이 센터의 오너만/);
  assert.equal((await planOf(db, C_NORMAL)).plan_id, PLAN_A);
});
test('스태프·비로그인·다른 센터 지정: 거부', async () => {
  const db = await world();
  for (const [who, c] of [[U.staffNormal, C_NORMAL], [U.anon, C_NORMAL], [U.ownerNormal, C_OTHER], [U.ownerNormal, C_REVIEW]]) {
    assert.equal((await rpc(db, who, ...change(c))).ok, false, `${who}→${c}`);
    assert.equal((await rpc(db, who, ...cancel(c))).ok, false, `${who}→${c}`);
  }
  assert.equal((await planOf(db, C_NORMAL)).plan_id, PLAN_A);
  assert.equal((await planOf(db, C_REVIEW)).plan_id, PLAN_A);
});
test('심사 override 플래그를 오너가 직접 켜 우회할 수 없다: 테이블 쓰기 권한 없음(RLS 정책 없음 모사)', async () => {
  const db = await world();
  await db.exec(`alter table center_subscriptions enable row level security; grant select on center_subscriptions to authenticated;`);
  await db.exec(`reset role; select set_config('app.auth_uid', '${U.ownerNormal}', false); set role authenticated;`);
  await assert.rejects(db.query(`update center_subscriptions set billing_review_override = true where center_id = $1`, [C_NORMAL]), /permission denied/);
  await db.exec('reset role');
});
test('플랫폼 운영자는 오너가 아니므로 이 오너용 RPC 는 거부되고(전용 admin_* RPC 사용), 정의 스냅샷에 게이트 문구가 있다', async () => {
  const db = await world();
  assert.equal((await rpc(db, U.admin, ...change(C_NORMAL))).ok, false);
  assert.match(defs, /\[1차 출시 게이트\]/);
  assert.match(defs, /billing_review_override/);
});
