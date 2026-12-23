// 격리 PostgreSQL(PGlite) — 알림톡 자동 규칙·템플릿 쓰기 권한(F2, 2026-12-22). 운영 접근 없음.
// 수정 전(운영 정책 재현): 권한 없는 스태프도 규칙·템플릿을 만들 수 있다. 수정 후: message.alimtalk.view 보유자·오너·플랫폼 관리자만.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE + '/dist/index.js').href : '@electric-sql/pglite');
const D = 'docs/qa/f2-alimtalk-permissions-20261222/sql/fix_alimtalk_rules_templates_write_permission_20261222_proposed';
const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const strip = s => s.replace(/^\s*begin;\s*$/gim, '').replace(/^\s*commit;\s*$/gim, '');
const fixSql = strip(read(D + '.sql')), rollbackSql = strip(read(D + '.rollback.sql'));
const verifySql = read(D + '.verify.sql'), precheckSql = read(D + '.precheck.sql');
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C1 = id(1), C2 = id(2);
const U = { owner: 'u-owner', alimStaff: 'u-alim', plain: 'u-plain', deny: 'u-deny', inactive: 'u-inactive', c2Owner: 'u-c2', admin: 'u-admin' };

// 운영 현재 정책(감사 시점)을 그대로 재현
const OLD_POLICIES = `
  create policy "매니저 알림규칙 관리" on notification_rules for all using ((center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids))) with check ((center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids)));
  create policy "알림규칙 매니저 관리" on notification_rules for all using ((center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids)) OR is_platform_admin()) with check ((center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids)) OR is_platform_admin());
  create policy "알림톡템플릿 조회" on alimtalk_templates for select using ((center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids)) OR ((center_id IS NULL) AND (auth.uid() IS NOT NULL)) OR is_platform_admin());
  create policy "알림톡템플릿 매니저 생성" on alimtalk_templates for insert with check ((center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids)) OR is_platform_admin());
  create policy "알림톡템플릿 매니저 수정" on alimtalk_templates for update using ((center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids)) OR is_platform_admin()) with check ((center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids)) OR is_platform_admin());
  create policy "알림톡템플릿 매니저 삭제" on alimtalk_templates for delete using ((center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids)) OR is_platform_admin());`;

async function world(applied) {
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
    create table permissions(key text primary key);
    create table notification_rules(id uuid primary key default gen_random_uuid(), center_id uuid, trigger_type text, template_id uuid);
    create table alimtalk_templates(id uuid primary key default gen_random_uuid(), center_id uuid, name text);
    create table messages(id uuid primary key default gen_random_uuid(), center_id uuid, channel text, status text, rule_id uuid);
    create function my_account_id() returns uuid language sql stable security definer as $$ select id from accounts where auth_id = auth.uid() $$;
    create function is_platform_admin() returns boolean language sql stable security definer as $$ select coalesce((select is_platform_admin from accounts where auth_id = auth.uid()), false) $$;
    create function my_managed_center_ids() returns setof uuid language sql stable security definer as $$ select center_id from manager_centers where account_id = my_account_id() and status = 'active' $$;
    create function has_permission(p_center_id uuid, p_permission text) returns boolean language sql stable security definer set search_path = public as $$
      select coalesce((select case when r.is_owner then true
                 when exists (select 1 from account_center_permissions a where a.manager_center_id = mc.id and a.permission_key = p_permission and a.grant_type = 'deny') then false
                 else exists (select 1 from account_center_permissions a where a.manager_center_id = mc.id and a.permission_key = p_permission and a.grant_type = 'allow') end
        from manager_centers mc join center_roles r on r.id = mc.role_id where mc.account_id = my_account_id() and mc.center_id = p_center_id and mc.status = 'active' limit 1), false) $$;
    insert into permissions values ('message.alimtalk.view');
    insert into center_roles values ('${id(11)}','${C1}',true),('${id(12)}','${C1}',false),('${id(13)}','${C2}',true);
    insert into accounts(id, auth_id, is_platform_admin) values ('${id(21)}','${U.owner}',false),('${id(22)}','${U.alimStaff}',false),('${id(23)}','${U.plain}',false),('${id(24)}','${U.deny}',false),('${id(25)}','${U.c2Owner}',false),('${id(26)}','${U.admin}',true),('${id(27)}','${U.inactive}',false);
    insert into manager_centers values ('${id(31)}','${id(21)}','${C1}','${id(11)}','active'),('${id(32)}','${id(22)}','${C1}','${id(12)}','active'),('${id(33)}','${id(23)}','${C1}','${id(12)}','active'),
      ('${id(34)}','${id(24)}','${C1}','${id(12)}','active'),('${id(35)}','${id(25)}','${C2}','${id(13)}','active'),('${id(37)}','${id(27)}','${C1}','${id(12)}','inactive');
    insert into account_center_permissions values ('${id(32)}','message.alimtalk.view','allow'),('${id(34)}','message.alimtalk.view','deny'),('${id(37)}','message.alimtalk.view','allow');
    alter table notification_rules enable row level security; alter table alimtalk_templates enable row level security; alter table messages enable row level security;
    grant select, insert, update, delete on notification_rules, alimtalk_templates, messages to authenticated;
    insert into alimtalk_templates(id, center_id, name) values ('${id(91)}','${C1}','c1-tpl'),('${id(92)}','${C2}','c2-tpl'),('${id(93)}', null, 'common-tpl');
    insert into notification_rules(id, center_id, trigger_type) values ('${id(81)}','${C1}','membership_expiring'),('${id(82)}','${C2}','membership_expiring');
    ${OLD_POLICIES}
    -- 크론용 평가 함수(SECURITY DEFINER, 호출자 RLS 와 무관): 규칙을 읽어 messages 를 큐에 넣는다
    create function evaluate_notification_rules() returns int language plpgsql security definer set search_path = public as $$
    declare n int; begin insert into messages(center_id, channel, status, rule_id) select center_id, 'alimtalk', 'scheduled', id from notification_rules; get diagnostics n = row_count; return n; end $$;
    grant execute on function evaluate_notification_rules() to authenticated;
  `);
  if (applied) await db.exec(fixSql);
  return db;
}
async function as(db, who, sql) {
  await db.exec(`reset role; select set_config('app.auth_uid', '${who ?? ''}', false); set role authenticated;`);
  try { const r = await db.query(sql); return { ok: true, rows: r.rows, n: r.affectedRows ?? r.rows.length }; }
  catch (e) { return { ok: false, msg: String(e.message) }; }
  finally { await db.exec('reset role'); }
}
const insRule = (c) => `insert into notification_rules(center_id, trigger_type) values ('${c}','membership_expiring')`;
const insTpl = (c) => `insert into alimtalk_templates(center_id, name) values (${c ? `'${c}'` : 'null'},'x')`;

test('재현(수정 전 운영 정책): 권한 없는 스태프·deny·타 권한 스태프도 자동 규칙·템플릿을 만들 수 있다', async () => {
  const db = await world(false);
  for (const who of [U.plain, U.deny]) {
    assert.equal((await as(db, who, insRule(C1))).ok, true, `${who} 규칙 생성(결함)`);
    assert.equal((await as(db, who, insTpl(C1))).ok, true, `${who} 템플릿 생성(결함)`);
  }
  // 다른 센터 데이터는 이미 막혀 있다(교차 센터 변경 불가)
  assert.equal((await as(db, U.plain, insRule(C2))).ok, false);
  assert.equal((await as(db, U.plain, `update alimtalk_templates set name='hack' where id='${id(92)}' returning id`)).rows?.length ?? 0, 0);
});
test('수정 후: 허용 — 오너·message.alimtalk.view 보유 스태프·플랫폼 관리자', async () => {
  const db = await world(true);
  for (const who of [U.owner, U.alimStaff]) {
    assert.equal((await as(db, who, insRule(C1))).ok, true, `${who} 규칙`);
    assert.equal((await as(db, who, insTpl(C1))).ok, true, `${who} 템플릿`);
    assert.equal((await as(db, who, `update alimtalk_templates set name='n' where id='${id(91)}' returning id`)).rows.length, 1);
    assert.equal((await as(db, who, `update notification_rules set trigger_type='membership_expiring' where id='${id(81)}' returning id`)).rows.length, 1);
  }
  assert.equal((await as(db, U.admin, insRule(C2))).ok, true);
  assert.equal((await as(db, U.admin, insTpl(null))).ok, true);          // 공통 템플릿은 플랫폼 관리자만
});
test('수정 후: 거부 — 권한 없는 스태프·deny·비활성·타 센터·비로그인', async () => {
  const db = await world(true);
  for (const who of [U.plain, U.deny, U.inactive, U.c2Owner, null]) {
    assert.equal((await as(db, who, insRule(C1))).ok, false, `${who} 규칙 생성 거부`);
    assert.equal((await as(db, who, insTpl(C1))).ok, false, `${who} 템플릿 생성 거부`);
    assert.equal((await as(db, who, `update alimtalk_templates set name='hack' where id='${id(91)}' returning id`)).rows?.length ?? 0, 0);
    assert.equal((await as(db, who, `delete from alimtalk_templates where id='${id(91)}' returning id`)).rows?.length ?? 0, 0);
    assert.equal((await as(db, who, `delete from notification_rules where id='${id(81)}' returning id`)).rows?.length ?? 0, 0);
    assert.equal((await as(db, who, `update notification_rules set trigger_type='x' where id='${id(81)}' returning id`)).rows?.length ?? 0, 0);
  }
  // 공통 템플릿(center_id null) 쓰기는 일반 매니저 불가
  assert.equal((await as(db, U.owner, insTpl(null))).ok, false);
  assert.equal((await as(db, U.owner, `update alimtalk_templates set name='hack' where id='${id(93)}' returning id`)).rows.length, 0);
});
test('수정 후: 다른 센터로의 이동·다른 센터 데이터 변경 불가(오너라도 자기 센터 밖은 거부)', async () => {
  const db = await world(true);
  assert.equal((await as(db, U.owner, insRule(C2))).ok, false);
  assert.equal((await as(db, U.owner, `update alimtalk_templates set center_id='${C2}' where id='${id(91)}' returning id`)).ok, false);   // WITH CHECK 위반
  assert.equal((await as(db, U.owner, `update notification_rules set name_missing=1`)).ok, false);
  assert.equal((await as(db, U.c2Owner, `update notification_rules set center_id='${C1}' where id='${id(82)}' returning id`)).ok, false);
});
test('수정 후: 조회 정책 유지 — 매니저의 템플릿 조회·공통 템플릿 조회(권한 없는 스태프 포함)', async () => {
  const db = await world(true);
  const r = await as(db, U.plain, `select name from alimtalk_templates order by name`);
  assert.deepEqual(r.rows.map(x => x.name), ['c1-tpl', 'common-tpl']);
});
test('기존 자동 알림 보존: 크론 평가 함수(SECURITY DEFINER)는 수정 전후 동일하게 규칙을 읽어 큐잉한다', async () => {
  for (const applied of [false, true]) {
    const db = await world(applied);
    const r = await as(db, U.plain, `select evaluate_notification_rules() as n`);
    assert.equal(r.ok, true); assert.equal(r.rows[0].n, 2, `applied=${applied}`);
  }
});
test('Precheck 는 수정 전 모두 true, Verify 는 수정 후 모두 true(수정 전 일부 false)', async () => {
  const pre = await world(false);
  // 격리 DB 의 pg_policies.qual 서식이 운영과 달라 rules_loose_policy_present 는 제외하고 나머지를 확인
  const pr = (await pre.query(precheckSql)).rows.filter(r => r.check_name !== 'rules_loose_policy_present');
  assert.ok(pr.length >= 5 && pr.every(r => r.ok === true), JSON.stringify(pr));
  const before = (await pre.query(verifySql)).rows; assert.ok(before.some(r => r.ok === false));
  const post = await world(true);
  const after = (await post.query(verifySql)).rows; assert.ok(after.every(r => r.ok === true), JSON.stringify(after));
});
test('안전장치: 정책이 감사 시점과 다르면(예: 추가 정책) 적용이 중단되고 아무것도 바뀌지 않는다', async () => {
  const db = await world(false);
  await db.exec(`create policy "누군가 추가" on notification_rules for select using (true)`);
  const cnt = async () => (await db.query(`select count(*)::int c from pg_policies where tablename in ('notification_rules','alimtalk_templates')`)).rows[0].c;
  const before = await cnt();
  await assert.rejects(() => db.exec(fixSql), /정책 수가 감사 시점/);
  assert.equal(await cnt(), before);
});
test('롤백: 수정 적용 후 롤백하면 수정 전 동작으로 복원, 데이터 불변', async () => {
  const db = await world(true);
  const rules = (await db.query(`select count(*)::int c from notification_rules`)).rows[0].c;
  await db.exec(rollbackSql);
  assert.equal((await as(db, U.plain, insRule(C1))).ok, true);          // 수정 전 동작
  assert.equal((await db.query(`select count(*)::int c from notification_rules`)).rows[0].c, rules + 1);
  assert.equal((await as(db, U.c2Owner, insRule(C1))).ok, false);
});
