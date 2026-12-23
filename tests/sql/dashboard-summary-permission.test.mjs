// 격리 PostgreSQL(PGlite) — manager_dashboard_summary 서버 권한 감사(2026-12-22, P2).
// 운영 정의(rollback.sql 에 보관한 감사 시점 원문)는 센터의 활성 매니저면 누구나 매출 합계를 받는다(재현). 수정안(proposed.sql)은 pass.sales.view 를 요구한다.
// 실행: PGLITE_MODULE=<pglite 디렉터리> node --test tests/sql/dashboard-summary-permission.test.mjs  (네트워크·운영 DB 접근 없음)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE + '/dist/index.js').href : '@electric-sql/pglite');
const D = 'docs/qa/server-security-audit-20261222/sql/fix_manager_dashboard_summary_sales_permission_20261222_proposed';
const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const strip = s => s.replace(/^\s*begin;\s*$/gim, '').replace(/^\s*commit;\s*$/gim, '');
const fixSql = strip(read(D + '.sql')), rollbackSql = strip(read(D + '.rollback.sql'));
const verifySql = read(D + '.verify.sql'), precheckSql = read(D + '.precheck.sql');
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C1 = id(1), C2 = id(2);
const U = { owner: 'u-owner', salesStaff: 'u-sales', plainStaff: 'u-plain', denyStaff: 'u-deny', c2Owner: 'u-c2', admin: 'u-admin', outsider: 'u-out' };

const PROD_MD5 = '89c3e0fc4736a0be8b3c17c961f38318';
async function withLocalMd5(db, sql) {
  const r = await db.query(`select md5(pg_get_functiondef(to_regprocedure('public.manager_dashboard_summary(uuid, date, date)'))) as m`);
  return sql.replace(PROD_MD5, r.rows[0].m);
}
async function world(def) {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    create schema auth; create function auth.uid() returns text language sql stable as $$ select nullif(current_setting('app.auth_uid', true), '') $$;
    grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
    create table accounts(id uuid primary key, auth_id text unique, is_platform_admin boolean default false);
    create table center_roles(id uuid primary key, center_id uuid, is_owner boolean default false);
    create table manager_centers(id uuid primary key, account_id uuid, center_id uuid, role_id uuid, status text default 'active');
    create table account_center_permissions(manager_center_id uuid, permission_key text, grant_type text);
    create table products(id uuid primary key, product_kind text default 'pass');
    create table memberships(id uuid primary key, product_id uuid);
    create table payments(id uuid primary key default gen_random_uuid(), center_id uuid, membership_id uuid, status text, payment_provider text, total_amount int, unpaid_amount int default 0,
      card_amount int default 0, cash_amount int default 0, transfer_amount int default 0, point_amount int default 0, paid_at timestamptz);
    create function my_account_id() returns uuid language sql stable as $$ select id from accounts where auth_id = auth.uid() $$;
    create function is_platform_admin() returns boolean language sql stable as $$ select coalesce((select is_platform_admin from accounts where auth_id = auth.uid()), false) $$;
    create function my_managed_center_ids() returns setof uuid language sql stable as $$ select center_id from manager_centers where account_id = my_account_id() and status = 'active' $$;
    -- 운영 has_permission 의 의미만 단순 재현: 오너=전권, deny 우선, 그 외 allow(account_center_permissions)
    create function has_permission(p_center_id uuid, p_permission text) returns boolean language sql stable security definer set search_path = public as $$
      select coalesce((select case when r.is_owner then true
                 when exists (select 1 from account_center_permissions a where a.manager_center_id = mc.id and a.permission_key = p_permission and a.grant_type = 'deny') then false
                 else exists (select 1 from account_center_permissions a where a.manager_center_id = mc.id and a.permission_key = p_permission and a.grant_type = 'allow') end
        from manager_centers mc join center_roles r on r.id = mc.role_id where mc.account_id = my_account_id() and mc.center_id = p_center_id and mc.status = 'active' limit 1), false) $$;
    insert into center_roles values ('${id(11)}','${C1}',true),('${id(12)}','${C1}',false),('${id(13)}','${C2}',true);
    insert into accounts(id, auth_id, is_platform_admin) values ('${id(21)}','${U.owner}',false),('${id(22)}','${U.salesStaff}',false),('${id(23)}','${U.plainStaff}',false),('${id(24)}','${U.denyStaff}',false),('${id(25)}','${U.c2Owner}',false),('${id(26)}','${U.admin}',true),('${id(27)}','${U.outsider}',false);
    insert into manager_centers values ('${id(31)}','${id(21)}','${C1}','${id(11)}','active'),('${id(32)}','${id(22)}','${C1}','${id(12)}','active'),('${id(33)}','${id(23)}','${C1}','${id(12)}','active'),
      ('${id(34)}','${id(24)}','${C1}','${id(12)}','active'),('${id(35)}','${id(25)}','${C2}','${id(13)}','active');
    insert into account_center_permissions values ('${id(32)}','pass.sales.view','allow'),('${id(34)}','pass.sales.view','deny');
    insert into payments(center_id,status,payment_provider,total_amount,card_amount,paid_at) values ('${C1}','paid',null,50000,50000,now()),('${C1}','paid','mock',99999,99999,now()),('${C2}','paid',null,70000,70000,now());
  `);
  await db.exec(rollbackSql);                                   // 운영 현재 정의(감사 시점)
  await db.exec(`grant execute on all functions in schema public to authenticated, anon;`);   // 운영 기본 GRANT 재현(anon 포함)
  if (def === fixSql) await db.exec(await withLocalMd5(db, def));   // 수정안 적용(안전장치 포함). 운영 md5 리터럴은 PGlite 서식과 달라 로컬 값으로 치환
  return db;
}
async function call(db, who, center = C1) {
  await db.exec(`reset role; select set_config('app.auth_uid', '${who ?? ''}', false); set role authenticated;`);
  try {
    const r = await db.query(`select manager_dashboard_summary($1, current_date - 1, current_date + 1)::text as j`, [center]);
    return { ok: true, j: JSON.parse(r.rows[0].j) };
  } catch (e) { return { ok: false, msg: String(e.message) }; }
  finally { await db.exec('reset role'); }
}

test('재현(운영 정의): 매출 권한 없는 스태프·deny 스태프도 같은 센터 매출 합계를 받는다', async () => {
  const db = await world(rollbackSql);
  for (const who of [U.plainStaff, U.denyStaff]) {
    const r = await call(db, who);
    assert.equal(r.ok, true, `${who} 는 운영 정의에서 호출 성공(결함)`);
    assert.equal(r.j.periodRevenue, 50000);        // mock 99999 제외, 다른 센터 70000 제외
  }
});
test('재현(운영 정의): 다른 센터 매니저·로그인 안 한 사용자는 이미 거부된다(교차 센터 노출 없음)', async () => {
  const db = await world(rollbackSql);
  assert.equal((await call(db, U.c2Owner)).ok, false);
  assert.equal((await call(db, U.outsider)).ok, false);
  assert.equal((await call(db, null)).ok, false);
});
test('수정안: 오너·pass.sales.view 보유 스태프·플랫폼 운영자는 동일한 합계를 받는다', async () => {
  const db = await world(fixSql);
  const base = await world(rollbackSql);
  for (const who of [U.owner, U.salesStaff, U.admin]) {
    const r = await call(db, who), b = await call(base, who);
    assert.equal(r.ok, true, who);
    assert.deepEqual(r.j, b.j, `${who}: 수정 전후 결과 동일`);
  }
  assert.equal((await call(db, U.admin, C2)).j.periodRevenue, 70000);   // 운영자는 다른 센터도 조회
});
test('수정안: 권한 없는 스태프·deny 스태프·다른 센터 오너·비로그인은 거부된다(같은 오류 문구)', async () => {
  const db = await world(fixSql);
  for (const who of [U.plainStaff, U.denyStaff, U.c2Owner, U.outsider, null]) {
    const r = await call(db, who);
    assert.equal(r.ok, false, String(who));
    assert.match(r.msg, /매출 통계를 볼 권한이 없어요/);
  }
});
test('수정안: 날짜 오류 검사 등 기존 동작 유지(권한 통과 후 from > to 거부)', async () => {
  const db = await world(fixSql);
  await db.exec(`select set_config('app.auth_uid', '${U.owner}', false); set role authenticated;`);
  await assert.rejects(db.query(`select manager_dashboard_summary($1, current_date + 1, current_date)`, [C1]), /시작일이 종료일보다 늦을 수 없어요/);
  await db.exec('reset role');
});
test('수정안: search_path 고정·SECURITY DEFINER 유지, anon 실행 불가', async () => {
  const db = await world(fixSql);
  const r = await db.query(`select prosecdef, proconfig::text cfg, has_function_privilege('anon', oid, 'EXECUTE') anon_exec from pg_proc where proname='manager_dashboard_summary'`);
  assert.equal(r.rows[0].prosecdef, true);
  assert.match(r.rows[0].cfg, /search_path=public, pg_temp/);
  assert.equal(r.rows[0].anon_exec, false);
});
test('롤백: 수정안 적용 후 롤백하면 감사 시점 정의로 돌아간다', async () => {
  const db = await world(fixSql);
  await db.exec(rollbackSql);
  assert.equal((await call(db, U.plainStaff)).ok, true);     // 결함 상태 복귀(롤백이 동작함을 확인)
});
test('Verify SQL: 수정안 적용 후 모든 항목 ok (anon_cannot_execute 포함)', async () => {
  const db = await world(fixSql);
  const rows = (await db.query(verifySql.replace(/;\s*$/, ''))).rows;
  assert.ok(rows.length >= 6);
  for (const r of rows) assert.equal(r.ok, true, r.check_name);
});
test('Precheck SQL: 감사 시점 정의(md5 비교는 PGlite 서식 차이로 제외)에서 대상 함수와 has_permission 존재, 결함 상태 감지', async () => {
  const db = await world(rollbackSql);
  const rows = (await db.query(precheckSql.replace(/;\s*$/, ''))).rows;
  const by = Object.fromEntries(rows.map(r => [r.check_name.split('(')[0], r.ok]));
  assert.equal(by.function_present, true);
  assert.equal(by.has_permission_present, true);
  assert.equal(by.currently_uses_my_managed_center_ids_only, true);
});

test('안전장치: 운영 md5 리터럴이 SQL 본문에 있고, 정의가 감사 시점과 다르면 아무것도 바꾸지 않고 중단한다', async () => {
  assert.ok(fixSql.includes(PROD_MD5));
  const db = await world(rollbackSql);
  await db.exec(`create or replace function manager_dashboard_summary(p_center_id uuid, p_from date, p_to date) returns json language sql stable security definer as $$ select '{"changed":true}'::json $$`);
  const before = (await db.query(`select pg_get_functiondef(to_regprocedure('public.manager_dashboard_summary(uuid, date, date)')) d`)).rows[0].d;
  await assert.rejects(() => db.exec(fixSql), /감사 시점과 다름/);   // md5 치환 없이(= 불일치 상태) 적용 시도
  const after = (await db.query(`select pg_get_functiondef(to_regprocedure('public.manager_dashboard_summary(uuid, date, date)')) d`)).rows[0].d;
  assert.equal(after, before);
});
test('비활성 스태프(권한 보유였더라도)·NULL 권한 결과는 거부된다', async () => {
  const db = await world(fixSql);
  assert.equal((await call(db, U.salesStaff)).ok, true);
  await db.exec(`update manager_centers set status = 'inactive' where id = '${id(32)}'`);
  assert.equal((await call(db, U.salesStaff)).ok, false);
  // has_permission / is_platform_admin 이 NULL 을 돌려주도록 바꿔도(방어 확인) 통과하지 않는다
  await db.exec(`create or replace function has_permission(p_center_id uuid, p_permission text) returns boolean language sql stable as $$ select null::boolean $$;
                 create or replace function is_platform_admin() returns boolean language sql stable as $$ select null::boolean $$;`);
  for (const who of [U.owner, U.plainStaff, U.admin]) {
    const r = await call(db, who);
    assert.equal(r.ok, false, `${who}: NULL 이면 거부`);
    assert.match(r.msg, /권한이 없어요/);
  }
});
test('반환 스키마·시그니처 유지: 수정 전후 키 집합이 같다', async () => {
  const keys = async (def) => Object.keys((await call(await world(def), U.owner)).j).sort();
  assert.deepEqual(await keys(fixSql), await keys(rollbackSql));
});
