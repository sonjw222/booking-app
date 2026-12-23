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
const NO_CLIENT = ['ensure_center_member(uuid,uuid)', 'guard_center_status_change()'];
const RPC = SIGS.filter(s => !NO_CLIENT.includes(s));

function stubFn(sig) {
  const [name, args] = [sig.slice(0, sig.indexOf('(')), sig.slice(sig.indexOf('(') + 1, -1)];
  const ret = name === 'guard_center_status_change' ? 'trigger' : 'void';
  const body = name === 'guard_center_status_change' ? 'begin return new; end' : 'begin perform helper_fn(); end';
  return `create function public.${name}(${args.split(',').filter(Boolean).map((t, i) => `p${i} ${t}`).join(', ')}) returns ${ret} language plpgsql security definer as $$ ${body} $$;`;
}
async function fnWorld() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; grant usage on schema public to anon, authenticated, service_role;
    create function helper_fn() returns void language sql as 'select 1';`);
  for (const s of SIGS) await db.exec(stubFn(s));
  // 운영 재현: ensure_center_member 는 클라이언트 실행 불가
  await db.exec(`revoke execute on function public.ensure_center_member(uuid,uuid) from public, anon, authenticated;`);
  return db;
}
async function localizeMd5(db, sql) { // 운영 md5 → 로컬 스텁 md5
  for (const m of sql.matchAll(/\('public\.([^']+)','([0-9a-f]{32})'\)/g)) {
    const { rows } = await db.query(`select md5(pg_get_functiondef($1::regprocedure)) m`, ['public.' + m[1]]);
    sql = sql.replace(m[2], rows[0].m);
  }
  return sql;
}
const ok = rows => rows.every(r => r.ok === true);

test('B1 search_path 고정 — 적용·Verify·본문 불변·재적용 중단·롤백', async () => {
  const db = await fnWorld();
  const apply = await localizeMd5(db, strip(read('harden_definer_search_path_20261223_proposed.sql')));
  const pre = await localizeMd5(db, read('harden_definer_search_path_20261223_proposed.precheck.sql'));
  assert.ok(ok((await db.query(pre)).rows), 'precheck');
  const before = (await db.query(`select oid::regprocedure::text s, prosrc from pg_proc where oid in (${SIGS.map(s => `'public.${s}'::regprocedure`).join(',')}) order by 1`)).rows;
  await db.exec(apply);
  const v = await db.query(read('harden_definer_search_path_20261223_proposed.verify.sql'));
  assert.ok(ok(v.rows), JSON.stringify(v.rows));
  const after = (await db.query(`select oid::regprocedure::text s, prosrc from pg_proc where oid in (${SIGS.map(s => `'public.${s}'::regprocedure`).join(',')}) order by 1`)).rows;
  assert.deepEqual(after, before, '본문 불변');
  await assert.rejects(db.exec(apply), /search_path|정의가 다릅니다/, '재적용은 중단');
  await db.exec(strip(read('harden_definer_search_path_20261223_proposed.rollback.sql')));
  assert.equal((await db.query(`select count(*)::int n from pg_proc where oid in (${SIGS.map(s => `'public.${s}'::regprocedure`).join(',')}) and proconfig is not null`)).rows[0].n, 0);
});

test('B1 정의가 조사 시점과 다르면 중단(드리프트)', async () => {
  const db = await fnWorld();
  const apply = await localizeMd5(db, strip(read('harden_definer_search_path_20261223_proposed.sql')));
  await db.exec(`create or replace function public.delete_class_safe(p0 uuid) returns void language plpgsql security definer as $$ begin null; end $$;`);
  await assert.rejects(db.exec(apply), /정의가 다릅니다/);
  assert.equal((await db.query(`select count(*)::int n from pg_proc where proconfig is not null`)).rows[0].n, 0, '일부도 적용되지 않음(트랜잭션)');
});

test('B2 anon/PUBLIC 실행 회수 — authenticated·service_role 유지, 제외 함수 불변, 롤백', async () => {
  const db = await fnWorld();
  const pre = await db.query(read('revoke_anon_execute_manager_admin_rpcs_20261223_proposed.precheck.sql'));
  assert.ok(ok(pre.rows), JSON.stringify(pre.rows));
  await db.exec(strip(read('revoke_anon_execute_manager_admin_rpcs_20261223_proposed.sql')));
  const v = await db.query(read('revoke_anon_execute_manager_admin_rpcs_20261223_proposed.verify.sql'));
  assert.ok(ok(v.rows), JSON.stringify(v.rows));
  const g = await db.query(`select has_function_privilege('anon','public.guard_center_status_change()','execute') a`);
  assert.equal(g.rows[0].a, true, '트리거 함수는 변경 대상 아님');
  await db.exec('set role anon');
  await assert.rejects(db.exec(`select public.delete_class_safe('00000000-0000-4000-8000-000000000001')`), /permission denied/);
  await db.exec('reset role; set role authenticated');
  await db.exec(`select public.delete_class_safe('00000000-0000-4000-8000-000000000001')`);
  await db.exec('reset role');
  await assert.rejects(db.exec(strip(read('revoke_anon_execute_manager_admin_rpcs_20261223_proposed.sql'))), /드리프트/);
  await db.exec(strip(read('revoke_anon_execute_manager_admin_rpcs_20261223_proposed.rollback.sql')));
  assert.equal((await db.query(`select has_function_privilege('anon','public.delete_class_safe(uuid)','execute') a`)).rows[0].a, true);
});

test('B3 anon 쓰기권한 회수 — 스냅샷 가드·SELECT 유지·authenticated DML 유지·정확한 롤백', async () => {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; grant usage on schema public to anon, authenticated;`);
  const rollback = strip(read('revoke_anon_table_write_grants_20261223_proposed.rollback.sql'));
  const names = [...new Set([...rollback.matchAll(/on public\."([^"]+)" to/g)].map(m => m[1]))];
  for (const n of names) await db.exec(`create table public."${n}"(id int);`);
  for (const t of ['classes', 'products', 'home_banners', 'subscription_plans', 'accounts', 'reservations']) {
    if (!names.includes(t)) await db.exec(`create table public.${t}(id int);`);
    await db.exec(`grant select on public.${t} to anon, authenticated; grant select, insert, update, delete on public.${t} to authenticated;`);
  }
  await db.exec(rollback); // 운영 스냅샷 상태 재현
  const snapQ = read('revoke_anon_table_write_grants_20261223_proposed.precheck.sql');
  const prodMd5 = snapQ.match(/= '([0-9a-f]{32})' as ok/)[1];
  // 스냅샷 SQL 로 로컬 md5 계산 후 가드 치환
  const localMd5 = (await db.query(snapQ.replace(`= '${prodMd5}' as ok`, `as ok`).split('\nunion all')[0].replace(/^[\s\S]*?select 'grant_snapshot[^,]*,/, 'select ') + '')).rows[0].ok;
  const apply = strip(read('revoke_anon_table_write_grants_20261223_proposed.sql')).replaceAll(prodMd5, localMd5);
  const snapshot = async () => (await db.query(snapQ.replaceAll(prodMd5, localMd5).split('\nunion all')[0])).rows[0].ok;
  assert.equal(await snapshot(), true);
  await db.exec(apply);
  const v = await db.query(read('revoke_anon_table_write_grants_20261223_proposed.verify.sql'));
  assert.ok(ok(v.rows), JSON.stringify(v.rows));
  await assert.rejects(db.exec(apply), /드리프트/);
  await db.exec(rollback);
  assert.equal(await snapshot(), true, '롤백 후 적용 전 스냅샷과 동일');
});

test('SQL 파일에 민감정보가 없다', () => {
  for (const f of ['harden_definer_search_path', 'revoke_anon_execute_manager_admin_rpcs', 'revoke_anon_table_write_grants'])
    for (const k of ['.sql', '.precheck.sql', '.verify.sql', '.rollback.sql']) {
      const s = read(f + '_20261223_proposed' + k);
      assert.ok(!/@[a-z0-9-]+\.[a-z]{2,}|eyJ[A-Za-z0-9_-]{20,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(s), f + k);
    }
});
