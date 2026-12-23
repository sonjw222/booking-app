// 격리 PostgreSQL(PGlite) — 탈퇴 계정의 기존 JWT 잔여 권한 재현(현재 운영 본문) 및 my_account_id 차단 초안 검증. 운영 접근 없음.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE + '/dist/index.js').href : '@electric-sql/pglite');
const DIR = new URL('../../docs/qa/withdrawn-account-jwt-20261224/sql/', import.meta.url);
const sql = f => readFileSync(new URL(f, DIR), 'utf8');
const strip = s => s.replace(/^\s*begin;\s*$/gim, '').replace(/^\s*commit;\s*$/gim, '');
const FIX = 'fix_my_account_id_deactivated_block_20261224_proposed.sql', ROLLBACK = 'rollback_my_account_id_deactivated_block_20261224_proposed.sql';
const ID = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
// 계정(accounts.id)=10x, auth_id=20x
const MEMBER = 1, OWNER = 2, STAFF = 3, ADMIN = 4, MERGED_SRC = 5, TARGET = 6;
const C1 = ID(900);

// 운영 본문(2026-12-24 읽기 전용 조회) 그대로 — auth.uid() 만 격리용으로 제공
async function world() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
    create table accounts (id uuid primary key, auth_id uuid unique, merged_into uuid, is_platform_admin boolean not null default false, is_manager boolean not null default false, deactivated_at timestamptz, name text);
    create table account_auth_identities (auth_id uuid primary key, account_id uuid not null);
    create table center_roles (id uuid primary key, center_id uuid not null, is_owner boolean not null default false);
    create table manager_centers (id uuid primary key default gen_random_uuid(), account_id uuid not null, center_id uuid not null, role_id uuid not null, status text not null default 'active');
    create table role_permissions (role_id uuid, permission_key text);
    create table account_center_permissions (manager_center_id uuid, permission_key text, grant_type text);
    create function public.my_account_id() returns uuid language sql stable security definer set search_path to 'public' as $$
      select coalesce((select coalesce(merged_into, id) from accounts where auth_id = auth.uid()), (select account_id from account_auth_identities where auth_id = auth.uid())); $$;
    create function public.is_platform_admin() returns boolean language sql stable security definer set search_path to 'public' as $$
      select coalesce((select is_platform_admin from accounts where id = my_account_id()), false); $$;
    create function public._is_owner_of_center(p_center_id uuid) returns boolean language sql stable as $$
      select exists (select 1 from manager_centers mc join center_roles cr on cr.id = mc.role_id where mc.center_id = p_center_id and mc.account_id = my_account_id() and cr.is_owner and mc.status = 'active'); $$;
    create function public.has_permission(p_center_id uuid, p_permission text) returns boolean language sql stable security definer set search_path to 'public' as $$
      with me as (select mc.id as mc_id, r.is_owner, mc.role_id from manager_centers mc join center_roles r on r.id = mc.role_id and r.center_id = mc.center_id where mc.account_id = my_account_id() and mc.center_id = p_center_id and mc.status = 'active' limit 1)
      select coalesce((select case when m.is_owner then true
        when exists (select 1 from account_center_permissions acp where acp.manager_center_id = m.mc_id and acp.permission_key = p_permission and acp.grant_type = 'deny') then false
        when exists (select 1 from account_center_permissions acp where acp.manager_center_id = m.mc_id and acp.permission_key = p_permission and acp.grant_type = 'allow') then true
        when exists (select 1 from role_permissions rp where rp.role_id = m.role_id and rp.permission_key = p_permission) then true else false end from me m), false); $$;
    grant usage on schema public to anon, authenticated, service_role; grant execute on all functions in schema public to authenticated;
    insert into center_roles values ('${ID(800)}','${C1}',true), ('${ID(801)}','${C1}',false);
    insert into role_permissions values ('${ID(801)}','pass.sales.view');
    insert into accounts (id, auth_id, is_platform_admin, is_manager) values
      ('${ID(100 + MEMBER)}','${ID(200 + MEMBER)}',false,false), ('${ID(100 + OWNER)}','${ID(200 + OWNER)}',false,true), ('${ID(100 + STAFF)}','${ID(200 + STAFF)}',false,true),
      ('${ID(100 + ADMIN)}','${ID(200 + ADMIN)}',true,false), ('${ID(100 + TARGET)}','${ID(200 + TARGET)}',false,true);
    insert into accounts (id, auth_id, merged_into) values ('${ID(100 + MERGED_SRC)}','${ID(200 + MERGED_SRC)}','${ID(100 + TARGET)}');
    insert into manager_centers (account_id, center_id, role_id) values ('${ID(100 + OWNER)}','${C1}','${ID(800)}'), ('${ID(100 + STAFF)}','${C1}','${ID(801)}'), ('${ID(100 + TARGET)}','${C1}','${ID(800)}');
    insert into account_auth_identities values ('${ID(250)}','${ID(100 + TARGET)}');
  `);
  return db;
}
// 클라이언트 JWT 로 호출한 것처럼(authenticated + sub claim) 한 번에 평가
async function as(db, n, authId) {
  await db.exec(`set request.jwt.sub = '${authId ?? ID(200 + n)}'`);
  const r = await db.query(`select public.my_account_id() acc, public.is_platform_admin() adm, public._is_owner_of_center('${C1}') own, public.has_permission('${C1}','pass.sales.view') perm`);
  return r.rows[0];
}
const withdraw = (db, n) => db.exec(`update accounts set deactivated_at = now(), name = '탈퇴한 회원' where id = '${ID(100 + n)}'`);   // delete-account 와 동일: 권한 흔적은 지우지 않음
const identical = { acc: null, adm: false, own: false, perm: false };

test('재현(현재 운영 본문): 탈퇴 전 발급된 JWT 가 탈퇴 후에도 계정으로 해석되고, 권한 흔적이 있으면 권한이 남는다', async () => {
  const db = await world();
  for (const n of [MEMBER, OWNER, STAFF, ADMIN]) await withdraw(db, n);
  assert.equal((await as(db, MEMBER)).acc, ID(100 + MEMBER), '일반 회원: 탈퇴 후에도 my_account_id 가 익명화된 계정으로 해석');
  const o = await as(db, OWNER);  assert.equal(o.own, true); assert.equal(o.perm, true, '오너: 센터 소유 권한 잔존');
  const s = await as(db, STAFF);  assert.equal(s.perm, true, '스태프: 역할 권한 잔존');
  const a = await as(db, ADMIN);  assert.equal(a.adm, true, '플랫폼 관리자: 잔존');
});

test('차단 초안 적용 후: 탈퇴 계정은 모든 헬퍼에서 NULL/false (일반·오너·스태프·플랫폼 관리자)', async () => {
  const db = await world();
  await db.exec(strip(sql(FIX)));
  for (const n of [MEMBER, OWNER, STAFF, ADMIN]) await withdraw(db, n);
  for (const n of [MEMBER, OWNER, STAFF, ADMIN]) assert.deepEqual(await as(db, n), identical, `계정 ${n}`);
});

test('차단 초안: 정상(미탈퇴) 계정은 영향 없음 — 일반·오너·스태프·플랫폼 관리자·병합 계정·연결 ID', async () => {
  const db = await world();
  await db.exec(strip(sql(FIX)));
  assert.equal((await as(db, MEMBER)).acc, ID(100 + MEMBER));
  const o = await as(db, OWNER); assert.equal(o.own, true); assert.equal(o.perm, true);
  const s = await as(db, STAFF); assert.equal(s.perm, true); assert.equal(s.own, false);
  assert.equal((await as(db, ADMIN)).adm, true);
  assert.equal((await as(db, MERGED_SRC)).acc, ID(100 + TARGET), '병합된 계정은 대상 계정으로 해석');
  const t = await as(db, 0, ID(250)); assert.equal(t.acc, ID(100 + TARGET), '연결 ID 경로 유지'); assert.equal(t.own, true);
});

test('차단 초안: 병합 대상(target)이 탈퇴하면 병합 원본의 JWT 도 차단, 탈퇴한 원본은 대상에 영향 없음', async () => {
  const db = await world();
  await db.exec(strip(sql(FIX)));
  await withdraw(db, MERGED_SRC);                                     // 원본만 탈퇴
  assert.deepEqual(await as(db, MERGED_SRC), identical);
  assert.equal((await as(db, TARGET)).own, true, '대상 계정은 그대로');
  await withdraw(db, TARGET);                                         // 대상도 탈퇴
  assert.deepEqual(await as(db, TARGET), identical);
  assert.deepEqual(await as(db, 0, ID(250)), identical, '연결 ID 로 해석된 대상이 탈퇴면 차단');
});

test('차단 초안: 미지/무 JWT(auth.uid null)는 NULL, service_role(auth.uid null)과 동일 — 서버 전용 작업은 영향 없음', async () => {
  const db = await world();
  await db.exec(strip(sql(FIX)));
  await db.exec(`reset request.jwt.sub`);
  const r = await db.query(`select public.my_account_id() acc`); assert.equal(r.rows[0].acc, null);
  // service_role 은 accounts 를 직접 읽고 쓰며 my_account_id 에 의존하지 않는다 — 탈퇴 계정 행 접근 가능(익명화 기록 유지)
  await withdraw(db, MEMBER);
  const sr = await db.query(`select count(*)::int c from accounts where deactivated_at is not null`); assert.equal(sr.rows[0].c, 1);
});

test('SECURITY DEFINER·search_path·권한 유지, 롤백 후 원본 동작 복원, verify 전부 ok', async () => {
  const db = await world();
  await db.exec(strip(sql(FIX)));
  const m = (await db.query(`select p.prosecdef, p.proconfig::text cfg, has_function_privilege('authenticated','public.my_account_id()','execute') ex, p.prorettype::regtype::text rt, p.pronargs from pg_proc p where p.proname='my_account_id'`)).rows[0];
  assert.equal(m.prosecdef, true); assert.match(m.cfg, /search_path=public/); assert.equal(m.ex, true); assert.equal(m.rt, 'uuid'); assert.equal(m.pronargs, 0);
  const v = await db.query(strip(sql('verify_my_account_id_deactivated_block_20261224_proposed.sql')).replace(/--[^\n]*/g, ''));
  assert.ok(v.rows.length >= 5 && v.rows.every(r => r.ok === true), 'verify 전부 ok');
  await db.exec(strip(sql(ROLLBACK)));
  await withdraw(db, OWNER);
  assert.equal((await as(db, OWNER)).own, true, '롤백 후 원래(취약) 동작 복원');
  const pre = await db.query(strip(sql('precheck_my_account_id_deactivated_block_20261224_proposed.sql')).replace(/--[^\n]*/g, '').split(';').filter(s => /check_name/.test(s))[0]);
  assert.equal(pre.rows.filter(r => r.ok !== true).length, 0, '롤백 후 precheck 기준 상태(차단 없음)로 복귀');
});

test('draft 에는 데이터 변경(DELETE/UPDATE/DROP/TRUNCATE)이 없다', () => {
  const body = sql(FIX).replace(/--[^\n]*/g, '');
  assert.doesNotMatch(body, /\b(delete\s+from|update\s+\w+\s+set|drop\s+|truncate|alter\s+table)/i);
  assert.match(sql(FIX), /\[DRAFT · 미적용/);
});
