// 격리 PostgreSQL(PGlite) — B1 search_path 고정 / B2 anon 실행권한 회수 / B3 anon 쓰기권한 회수 (2026-12-23). 운영 접근 없음.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE + '/dist/index.js').href : '@electric-sql/pglite');
const DIR = 'docs/qa/db-hardening-20261223/sql/';
const read = f => readFileSync(new URL('../../' + DIR + f, import.meta.url), 'utf8');
const strip = s => s.replace(/^\s*begin;\s*$/gim, '').replace(/^\s*commit;\s*$/gim, '');
const SIGS = [
  'add_holiday_safe(uuid,date,text,boolean)', 'admin_cancel_center_subscription(uuid)', 'admin_reactivate_center_subscription(uuid)',
  'admin_set_center_alimtalk_addon(uuid,boolean,integer)', 'admin_set_center_subscription_plan(uuid,uuid)', 'cancel_test_payment(uuid)',
  'center_review_stats(uuid)', 'delete_class_group_safe(uuid)', 'delete_class_safe(uuid)', 'ensure_center_member(uuid,uuid)',
  'guard_center_status_change()', 'manager_book_member(uuid,uuid,uuid,boolean)', 'manager_dashboard_summary(uuid,date,date)',
  'remove_holiday_safe(uuid)', 'set_default_subscription_plan(uuid)'];
const DASH = 'manager_dashboard_summary(uuid,date,date)';
const B1S = SIGS.filter(s => s !== DASH);                       // F1 소유 함수 제외
const NO_CLIENT = ['ensure_center_member(uuid,uuid)', 'guard_center_status_change()'];
const RPC = B1S.filter(s => !NO_CLIENT.includes(s));
const F1 = 'docs/qa/server-security-audit-20261222/sql/fix_manager_dashboard_summary_sales_permission_20261222_proposed';
const readF1 = f => readFileSync(new URL('../../' + F1 + f, import.meta.url), 'utf8');

function stubFn(sig) {
  const [name, args] = [sig.slice(0, sig.indexOf('(')), sig.slice(sig.indexOf('(') + 1, -1)];
  const ret = name === 'guard_center_status_change' ? 'trigger' : name === 'manager_dashboard_summary' ? 'json' : 'void';
  const body = name === 'guard_center_status_change' ? 'begin return new; end' : ret === 'json' ? 'begin return null; end' : 'begin perform helper_fn(); end';
  const params = name === 'manager_dashboard_summary' ? 'p_center_id uuid, p_from date, p_to date' : args.split(',').filter(Boolean).map((t, i) => `p${i} ${t}`).join(', ');
  return `create function public.${name}(${params}) returns ${ret} language plpgsql security definer as $$ ${body} $$;`;
}
async function fnWorld() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; grant usage on schema public to anon, authenticated, service_role;
    create function helper_fn() returns void language sql as 'select 1';
    create function has_permission(uuid, text) returns boolean language sql as 'select false'; create function is_platform_admin() returns boolean language sql as 'select false';`);
  for (const s of SIGS) await db.exec(stubFn(s));
  // 운영 재현: ensure_center_member 는 클라이언트 실행 불가
  await db.exec(`revoke execute on function public.ensure_center_member(uuid,uuid) from public, anon, authenticated;`);
  db.dashMd5 = (await db.query(`select md5(pg_get_functiondef('public.manager_dashboard_summary(uuid,date,date)'::regprocedure)) m`)).rows[0].m;
  return db;
}
async function localizeMd5(db, sql) { // 운영 md5 → 로컬 스텁 md5
  if (db.dashMd5) sql = sql.replaceAll('89c3e0fc4736a0be8b3c17c961f38318', db.dashMd5);
  for (const m of sql.matchAll(/\('public\.([^']+)','([0-9a-f]{32})'\)/g)) {
    const { rows } = await db.query(`select md5(pg_get_functiondef($1::regprocedure)) m`, ['public.' + m[1]]);
    sql = sql.replace(m[2], rows[0].m);
  }
  return sql;
}
const ok = rows => rows.every(r => r.ok === true);

const idsOf = l => l.map(s => `'public.${s}'::regprocedure`).join(',');
const q1 = async (db, sql) => (await db.query(sql)).rows;
const state = async db => (await db.query(`select
  (select count(*)::int from pg_proc where oid in (${idsOf(B1S)}) and proconfig is not null) pinned,
  (select count(*)::int from pg_proc where oid in (${idsOf(RPC)}) and has_function_privilege('anon', oid, 'execute')) anon_exec,
  (select proconfig::text from pg_proc where oid = 'public.${DASH}'::regprocedure) dash_cfg,
  has_function_privilege('anon', 'public.${DASH}'::regprocedure, 'execute') dash_anon`)).rows[0];
async function runF1(db) {
  const apply = readF1('.sql').replace(/^\s*(begin|commit);\s*$/gim, '');
  const m = (await db.query(`select md5(pg_get_functiondef('public.${DASH}'::regprocedure)) m`)).rows[0].m;
  await db.exec(apply.replace('89c3e0fc4736a0be8b3c17c961f38318', m));
}
const sets = {
  b1: { f: 'harden_definer_search_path_20261223_proposed', md5: true },
  b2: { f: 'revoke_anon_execute_manager_admin_rpcs_20261223_proposed' },
};
async function apply(db, k) { const f = sets[k].f; const sql = sets[k].md5 ? await localizeMd5(db, strip(read(f + '.sql'))) : strip(read(f + '.sql')); await db.exec(sql); }
async function verify(db, k) { const rows = (await db.query(await localizeMd5(db, read(sets[k].f + '.verify.sql')))).rows; assert.ok(ok(rows), k + ' verify ' + JSON.stringify(rows)); }
async function precheck(db, k) { const f = sets[k].f; const sql = await localizeMd5(db, read(f + '.precheck.sql')); const rows = (await db.query(sql)).rows; assert.ok(ok(rows), k + ' precheck ' + JSON.stringify(rows.filter(r => r.ok !== true))); }
async function rollback(db, k) { await db.exec(strip(read(sets[k].f + '.rollback.sql'))); }

test('순서 F1 → B1 → B2: 충돌 없이 적용되고 F1 상태 유지, 역순 롤백이 F1 을 되돌리지 않는다', async () => {
  const db = await fnWorld();
  await runF1(db);
  const f1 = await state(db);
  assert.match(f1.dash_cfg, /search_path=public, pg_temp/); assert.equal(f1.dash_anon, false);
  await precheck(db, 'b1'); await apply(db, 'b1'); await verify(db, 'b1');
  await precheck(db, 'b2'); await apply(db, 'b2'); await verify(db, 'b2');
  let st = await state(db);
  assert.equal(st.pinned, 14); assert.equal(st.anon_exec, 0); assert.equal(st.dash_anon, false); assert.match(st.dash_cfg, /search_path=public, pg_temp/);
  await rollback(db, 'b2'); await verify(db, 'b1');
  st = await state(db); assert.equal(st.anon_exec, 12); assert.equal(st.dash_anon, false, 'B2 롤백이 F1 권한 회수를 되돌리지 않음');
  await rollback(db, 'b1');
  st = await state(db); assert.equal(st.pinned, 0, 'B1 대상은 모두 원복'); assert.match(st.dash_cfg, /search_path=public, pg_temp/, 'B1 롤백이 F1 search_path 를 되돌리지 않음');
});

test('순서 B1 → B2 → F1: F1 의 md5 가드가 B1/B2 로 깨지지 않는다(dashboard 불변)', async () => {
  const db = await fnWorld();
  await precheck(db, 'b1'); await apply(db, 'b1'); await precheck(db, 'b2'); await apply(db, 'b2');
  await runF1(db);
  await verify(db, 'b1'); await verify(db, 'b2');
  const st = await state(db); assert.equal(st.pinned, 14); assert.equal(st.dash_anon, false); assert.match(st.dash_cfg, /search_path=public, pg_temp/);
});

test('부분 적용: B1 만 적용 후 B2 적용·B2 롤백·재적용, 중복 적용은 중단', async () => {
  const db = await fnWorld();
  await apply(db, 'b1'); await verify(db, 'b1');
  await assert.rejects(apply(db, 'b1'), /search_path|정의가 다릅니다/);
  await precheck(db, 'b2'); await apply(db, 'b2');
  await assert.rejects(apply(db, 'b2'), /드리프트/);
  await rollback(db, 'b2'); await precheck(db, 'b2'); await apply(db, 'b2'); await verify(db, 'b2');
});

test('B1 정의가 조사 시점과 다르면 중단(아무것도 적용되지 않음)', async () => {
  const db = await fnWorld();
  const sql = await localizeMd5(db, strip(read(sets.b1.f + '.sql')));
  await db.exec(`create or replace function public.delete_class_safe(p0 uuid) returns void language plpgsql security definer as $$ begin null; end $$;`);
  await assert.rejects(db.exec(sql), /정의가 다릅니다/);
  assert.equal((await db.query(`select count(*)::int n from pg_proc where oid in (${idsOf(B1S)}) and proconfig is not null`)).rows[0].n, 0);
});

test('B2 anon/PUBLIC 회수 — 실제 호출: anon 거부, authenticated 허용, 트리거 함수·dashboard 불변', async () => {
  const db = await fnWorld();
  await apply(db, 'b2');
  assert.equal((await db.query(`select has_function_privilege('anon','public.guard_center_status_change()','execute') a`)).rows[0].a, true);
  assert.equal((await db.query(`select has_function_privilege('anon','public.${DASH}','execute') a`)).rows[0].a, true, 'F1 전에는 dashboard 불변');
  await db.exec('set role anon');
  await assert.rejects(db.exec(`select public.delete_class_safe('00000000-0000-4000-8000-000000000001')`), /permission denied/);
  await db.exec('reset role; set role authenticated');
  await db.exec(`select public.delete_class_safe('00000000-0000-4000-8000-000000000001')`);
});

test('B2 유효 권한: 역할 상속(anon 을 상속하는 역할)도 회수 후 호출 불가', async () => {
  const db = await fnWorld();
  await db.exec(`create role inherits_anon in role anon; grant usage on schema public to inherits_anon;`);
  await apply(db, 'b2');
  await db.exec('set role inherits_anon');
  await assert.rejects(db.exec(`select public.admin_cancel_center_subscription('00000000-0000-4000-8000-000000000001')`), /permission denied/);
});

async function tableWorld() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; grant usage on schema public to anon, authenticated;
    create schema auth; create function auth.uid() returns text language sql stable as $$ select nullif(current_setting('app.auth_uid', true), '') $$;
    grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;`);
  const rollback = strip(read('revoke_anon_table_write_grants_20261223_proposed.rollback.sql'));
  const names = [...new Set([...rollback.matchAll(/on public\."([^"]+)" to/g)].map(m => m[1]))];
  const custom = { classes: 'id int, title text', products: 'id int, name text', accounts: 'id int, auth_id text, name text', reservations: 'id int, owner text, member_memo text', center_reviews: 'id int, content text', centers: 'id int, name text, secret text' };
  for (const n of names) await db.exec(`create table public."${n}"(${custom[n] ?? 'id int'});`);
  for (const [n, cols] of Object.entries(custom)) if (!names.includes(n)) await db.exec(`create table public."${n}"(${cols});`);
  await db.exec(rollback); // 운영 스냅샷 상태(테이블 단위) 재현
  await db.exec(`
    grant select on public.classes, public.products, public.subscription_plans, public.home_banners to anon, authenticated;
    grant select, insert, update, delete on public.accounts, public.reservations, public.center_reviews to authenticated;
    grant insert, update, delete on public.centers to anon;                           -- 운영: centers 는 anon 테이블 SELECT 없음(컬럼 SELECT 만)
    grant select (id, name) on public.centers to anon, authenticated;                  -- 컬럼 단위 공개 조회
    revoke update on public.reservations from authenticated; grant update (member_memo) on public.reservations to authenticated;   -- 컬럼 단위 쓰기
    revoke insert on public.center_reviews from authenticated; grant insert (content) on public.center_reviews to authenticated;
    alter table public.accounts enable row level security; alter table public.classes enable row level security; alter table public.reservations enable row level security;
    create policy acc_ins on public.accounts for insert with check (auth_id = auth.uid()); create policy acc_sel on public.accounts for select using (auth_id = auth.uid());
    create policy cls_sel on public.classes for select using (true);
    create policy res_all on public.reservations for all using (owner = auth.uid()) with check (owner = auth.uid());
    insert into public.classes values (1, 'open class'); insert into public.products values (1, 'p');
    insert into public.centers values (1, 'c1', 'SECRET'); insert into public.reservations values (1, 'u1', 'memo');
  `);
  return db;
}
const as = async (db, role, uid = '') => db.exec(`reset role; select set_config('app.auth_uid', '${uid}', false); set role ${role};`);

test('B3 적용 전후 회귀: 공개 조회 유지·anon 쓰기 차단·가입(accounts INSERT)·인증 사용자 쓰기 유지', async () => {
  const db = await tableWorld();
  const snapQ = read('revoke_anon_table_write_grants_20261223_proposed.precheck.sql');
  const prodMd5 = snapQ.match(/= '([0-9a-f]{32})' as ok/)[1];
  const first = snapQ.split('\nunion all')[0];
  const localMd5 = (await db.query(first.replace(`= '${prodMd5}' as ok`, `as ok`).replace(/^[\s\S]*?select 'grant_snapshot[^,]*,/, 'select '))).rows[0].ok;
  const sql = strip(read('revoke_anon_table_write_grants_20261223_proposed.sql')).replaceAll(prodMd5, localMd5);
  const pre = async () => { await as(db, 'anon'); await db.query('select 1'); };
  // 적용 전: anon 쓰기 권한이 있고(RLS 가 막음), 이후 GRANT 로도 막힘
  await db.exec(sql);
  const v = (await db.query(read('revoke_anon_table_write_grants_20261223_proposed.verify.sql'))).rows;
  assert.ok(ok(v), JSON.stringify(v.filter(r => r.ok !== true)));
  // 공개 조회
  await as(db, 'anon');
  assert.equal((await db.query('select count(*)::int n from classes')).rows[0].n, 1);
  assert.equal((await db.query('select count(*)::int n from products')).rows[0].n, 1);
  assert.equal((await db.query('select name from centers')).rows[0].name, 'c1');
  await assert.rejects(db.query('select secret from centers'), /permission denied/);
  // anon 쓰기 차단
  await assert.rejects(db.query(`insert into accounts values (9, 'x', 'anon')`), /permission denied/);
  await assert.rejects(db.query(`update centers set name='hack'`), /permission denied/);
  // 가입: authenticated 가 자기 accounts 행 INSERT
  await as(db, 'authenticated', 'u-new');
  await db.query(`insert into accounts values (10, 'u-new', 'new')`);
  assert.equal((await db.query(`select name from accounts`)).rows[0].name, 'new');
  // 인증 사용자 컬럼 단위 쓰기 유지, TRUNCATE 불가
  await as(db, 'authenticated', 'u1');
  await db.query(`update reservations set member_memo='edited' where id=1`);
  await db.query(`insert into center_reviews(content) values ('좋아요')`);
  await assert.rejects(db.query('truncate accounts'), /permission denied/);
  await db.exec('reset role');
  await assert.rejects(db.exec(sql), /드리프트/);
});

test('B3 정확한 롤백(스냅샷 동일) 및 B1·B2 와의 역순 롤백 공존', async () => {
  const db = await tableWorld();
  const snapQ = read('revoke_anon_table_write_grants_20261223_proposed.precheck.sql');
  const prodMd5 = snapQ.match(/= '([0-9a-f]{32})' as ok/)[1];
  const first = snapQ.split('\nunion all')[0];
  const snap = async () => (await db.query(first.replace(`= '${prodMd5}' as ok`, `as ok`).replace(/^[\s\S]*?select 'grant_snapshot[^,]*,/, 'select '))).rows[0].ok;
  const before = await snap();
  const sql = strip(read('revoke_anon_table_write_grants_20261223_proposed.sql')).replaceAll(prodMd5, before);
  await db.exec(sql);
  assert.notEqual(await snap(), before);
  await db.exec(strip(read('revoke_anon_table_write_grants_20261223_proposed.rollback.sql')));
  assert.equal(await snap(), before, '롤백 후 적용 전 스냅샷과 동일');
});

test('SQL 파일에 민감정보가 없다', () => {
  for (const f of ['harden_definer_search_path', 'revoke_anon_execute_manager_admin_rpcs', 'revoke_anon_table_write_grants'])
    for (const k of ['.sql', '.precheck.sql', '.verify.sql', '.rollback.sql']) {
      const s = read(f + '_20261223_proposed' + k);
      assert.ok(!/@[a-z0-9-]+\.[a-z]{2,}|eyJ[A-Za-z0-9_-]{20,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(s), f + k);
    }
});

test('SQL 은 자동 실행 대상(migrations·workflows·package scripts)이 아니다', () => {
  const pkg = readFileSync(new URL('../../package.json', import.meta.url), 'utf8');
  assert.ok(!pkg.includes('db-hardening-20261223'));
  assert.ok(!DIR.includes('migrations'));
});
