// 탈퇴 계정 JWT 잔여 권한 — 실제 운영 동기화 baseline(#349) 위 실제 RLS 시나리오 (PGlite, 운영·네트워크 접근 없음).
// 검증 대상: SQL-1 my_account_id 차단(#323) + SQL-2 deactivated_at 불변 트리거 + SQL-3 센터 권한 회수/마지막 오너 차단.
// 각 테스트는 트랜잭션 안에서 SQL 을 적용하고 롤백한다(서로 영향 없음). 마지막 테스트만 precheck→fix→verify→rollback 을 커밋 모드로 실행한다.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { loadBaseline } = await import(new URL('../../scripts/schema-drift/loadBaselinePglite.mjs', import.meta.url).href);
const SQLDIR = new URL('../../docs/qa/withdrawn-account-jwt-20261224/sql/', import.meta.url);
const sqlFile = n => readFileSync(new URL(n, SQLDIR), 'utf8');
const F1 = 'fix_my_account_id_deactivated_block_20261224_proposed.sql';
const F2 = 'fix_accounts_deactivation_immutable_20270102_proposed.sql', P2 = 'precheck_accounts_deactivation_immutable_20270102_proposed.sql', V2 = 'verify_accounts_deactivation_immutable_20270102_proposed.sql', R2 = 'rollback_accounts_deactivation_immutable_20270102_proposed.sql';
const F3 = 'fix_withdraw_account_revoke_access_20270102_proposed.sql', P3 = 'precheck_withdraw_account_revoke_access_20270102_proposed.sql', V3 = 'verify_withdraw_account_revoke_access_20270102_proposed.sql', R3 = 'rollback_withdraw_account_revoke_access_20270102_proposed.sql';
const inTx = s => s.replace(/^begin;\s*$/im, '').replace(/^commit;\s*$/im, '');   // 외곽 트랜잭션 안에서 적용하기 위해 begin/commit 제거
const U = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [O, S, M, O2, ADM] = [U(1), U(2), U(3), U(5), U(6)];            // account ids
const au = a => U(100 + Number(a.slice(-12)));                          // auth id of account

let db; let ids;
before(async () => {
  ({ db } = await loadBaseline());
  await db.exec('set row_security = on');   // baseline 덤프가 off 로 두므로 실제 RLS 를 켠다
  await db.exec(`grant usage on schema public to authenticated, service_role; grant all on all tables in schema public to authenticated, service_role; grant execute on all functions in schema public to authenticated;`);
});
const tx = async fn => { await db.exec('begin'); try { await seed(); return await fn(); } finally { await db.exec('rollback'); } };
async function seed() {
  await db.exec(`insert into accounts(id,auth_id,name,is_manager) values ('${O}','${au(O)}','오너',true),('${S}','${au(S)}','스태프',true),('${M}','${au(M)}','회원',false),('${O2}','${au(O2)}','공동오너',true),('${ADM}','${au(ADM)}','플랫폼관리자',true);
    insert into centers(id,name,status) values ('${U(11)}','센터A','approved');`);
  const roles = (await db.query(`select id, is_owner from center_roles where center_id='${U(11)}'`)).rows;
  const ownerRole = roles.find(r => r.is_owner).id, staffRole = roles.find(r => !r.is_owner).id;
  await db.exec(`insert into manager_centers(id,account_id,center_id,role_id,status) values ('${U(31)}','${O}','${U(11)}','${ownerRole}','active'),('${U(32)}','${S}','${U(11)}','${staffRole}','active');
    insert into profiles(id,account_id,name,is_primary) values ('${U(21)}','${M}','회원프로필',true),('${U(22)}','${S}','스태프프로필',true);
    insert into center_members(center_id,profile_id) values ('${U(11)}','${U(21)}');`);
  ids = { ownerRole, staffRole };
}
// 사용자 JWT(authenticated + sub) 로 한 문장 실행. 실패해도 트랜잭션이 깨지지 않도록 savepoint 사용.
async function asUser(sub, sql) {
  await db.exec(`savepoint sp; select set_config('request.jwt.claim.sub','${sub}',false); set local role authenticated;`);
  try { const r = await db.query(sql); await db.exec('reset role; release savepoint sp'); return { rows: r.rows }; }
  catch (e) { await db.exec('rollback to savepoint sp; release savepoint sp; reset role'); return { err: e.message }; }
}
const asAdminCtx = async sql => { await db.exec(`select set_config('request.jwt.claim.sub','',false)`); return (await db.query(sql)).rows; };
const counts = async sub => {
  const out = {};
  for (const [k, s] of Object.entries({ accounts: 'accounts', profiles: 'profiles', center_members: 'center_members', manager_centers: 'manager_centers' })) out[k] = (await asUser(sub, `select count(*)::int c from ${s}`)).rows?.[0]?.c;
  out.managed = (await asUser(sub, 'select count(*)::int c from my_managed_center_ids()')).rows?.[0]?.c;
  return out;
};
const withdraw = async acc => asAdminCtx(`update accounts set name='탈퇴한 회원', phone=null, deactivated_at=now() where id='${acc}'`);   // Edge Function 의 service role 경로와 같은 탈퇴 표시

test('기준선: 활성 스태프는 센터 데이터를 본다(시나리오가 의미 있는지 확인)', async () => tx(async () => {
  const c = await counts(au(S)); assert.ok(c.accounts >= 3 && c.profiles >= 2 && c.manager_centers >= 2 && c.managed >= 1, JSON.stringify(c));
}));

test('SQL-1 만 적용: 탈퇴 JWT 는 처음엔 차단되지만 deactivated_at 을 NULL 로 되돌려 우회할 수 있다(SQL-2 가 필요한 이유, 특성화 테스트)', async () => tx(async () => {
  await db.exec(inTx(sqlFile(F1))); await withdraw(S);
  const blocked = await counts(au(S)); assert.deepEqual(blocked, { accounts: 1, profiles: 0, center_members: 0, manager_centers: 0, managed: 0 });
  const undo = await asUser(au(S), `update accounts set deactivated_at = null where auth_id='${au(S)}' returning id`);
  assert.equal(undo.rows?.length, 1, 'SQL-1 만으로는 우회 가능(현재 운영 정책 구조)');
  const back = await counts(au(S)); assert.ok(back.accounts >= 3 && back.managed >= 1, '우회 후 접근 복구: ' + JSON.stringify(back));
}));

test('SQL-1 + SQL-2: 탈퇴 JWT 의 deactivated_at 되돌리기·자기 행 수정이 막히고 접근은 계속 차단된다', async () => tx(async () => {
  await db.exec(inTx(sqlFile(F1))); await db.exec(inTx(sqlFile(F2))); await withdraw(S);
  const undo = await asUser(au(S), `update accounts set deactivated_at = null where auth_id='${au(S)}' returning id`);
  assert.match(undo.err ?? '', /탈퇴한 계정은 수정할 수 없어요/);
  const flag = await asUser(au(S), `update accounts set is_manager = true where auth_id='${au(S)}' returning id`);
  assert.match(flag.err ?? '', /탈퇴한 계정은 수정할 수 없어요/);
  assert.deepEqual(await counts(au(S)), { accounts: 1, profiles: 0, center_members: 0, manager_centers: 0, managed: 0 });
}));

test('SQL-2: 활성 사용자의 정상 수정은 막지 않고, deactivated_at 변경은 사용자 JWT 로는 불가·서버(service)는 가능', async () => tx(async () => {
  await db.exec(inTx(sqlFile(F2)));
  const ok = await asUser(au(M), `update accounts set name='새이름' where auth_id='${au(M)}' returning name`); assert.equal(ok.rows?.[0]?.name, '새이름');
  const self = await asUser(au(M), `update accounts set deactivated_at = now() where auth_id='${au(M)}' returning id`); assert.match(self.err ?? '', /서버만 변경할 수 있어요/);
  await withdraw(M);   // auth.uid() NULL 경로(서비스 롤·SQL Editor)
  assert.ok((await asAdminCtx(`select deactivated_at from accounts where id='${M}'`))[0].deactivated_at);
}));

test('SQL-3: 마지막 활성 오너는 권한 회수를 거부(아무것도 바꾸지 않음), 다른 오너가 있으면 허용', async () => tx(async () => {
  await db.exec(inTx(sqlFile(F3)));
  const before = JSON.stringify(await asAdminCtx(`select id,status from manager_centers order by id`));
  const r1 = (await asAdminCtx(`select public.withdraw_account_revoke_access('${O}') r`))[0].r;
  assert.equal(r1.ok, false); assert.equal(r1.reason, 'last_owner'); assert.deepEqual(r1.center_ids, [U(11)]);
  assert.equal(JSON.stringify(await asAdminCtx(`select id,status from manager_centers order by id`)), before, '거부 시 변경 없음');
  // 공동 오너를 추가하면 첫 오너는 탈퇴 가능
  await db.exec(`insert into manager_centers(account_id,center_id,role_id,status) values ('${O2}','${U(11)}','${ids.ownerRole}','active')`);
  const r2 = (await asAdminCtx(`select public.withdraw_account_revoke_access('${O}') r`))[0].r; assert.equal(r2.ok, true); assert.equal(r2.suspended_centers, 1);
  // 이제 O2 가 마지막 오너 → 거부
  assert.equal((await asAdminCtx(`select public.withdraw_account_revoke_access('${O2}') r`))[0].r.ok, false);
}));

test('SQL-3: 스태프 탈퇴 → 센터 권한 제거(행은 보존·suspended), 멱등, 이력(프로필·회원) 보존', async () => tx(async () => {
  await db.exec(inTx(sqlFile(F3)));
  const rows0 = (await asAdminCtx(`select count(*)::int c from manager_centers`))[0].c, prof0 = (await asAdminCtx(`select count(*)::int c from profiles`))[0].c;
  const r = (await asAdminCtx(`select public.withdraw_account_revoke_access('${S}') r`))[0].r; assert.deepEqual(r, { ok: true, suspended_centers: 1, admin_removed: false });
  assert.equal((await asAdminCtx(`select status from manager_centers where id='${U(32)}'`))[0].status, 'suspended');
  const c = await counts(au(S)); assert.equal(c.managed, 0, 'SQL-3 만으로도 센터 관리 권한 없음(탈퇴 표시 전): ' + JSON.stringify(c));
  assert.equal((await asAdminCtx(`select public.withdraw_account_revoke_access('${S}') r`))[0].r.suspended_centers, 0, '재실행은 0건(멱등)');
  assert.equal((await asAdminCtx(`select count(*)::int c from manager_centers`))[0].c, rows0, '권한행 삭제 없음');
  assert.equal((await asAdminCtx(`select count(*)::int c from profiles`))[0].c, prof0, '프로필 이력 보존');
}));

test('SQL-3: 플랫폼 관리자 탈퇴 → is_platform_admin/is_manager 해제', async () => tx(async () => {
  await db.exec(inTx(sqlFile(F3)));
  await asAdminCtx(`update accounts set is_platform_admin = true where id in ('${ADM}','${M}')`);   // 다른 활성 관리자(M)가 있으므로 탈퇴 가능
  const r = (await asAdminCtx(`select public.withdraw_account_revoke_access('${ADM}') r`))[0].r; assert.equal(r.ok, true); assert.equal(r.admin_removed, true);
  const a = (await asAdminCtx(`select is_platform_admin, is_manager from accounts where id='${ADM}'`))[0]; assert.deepEqual(a, { is_platform_admin: false, is_manager: false });
}));

test('SQL-3: 마지막 활성 플랫폼 관리자는 거절(last_platform_admin)·아무것도 안 바뀜, 다른 관리자가 있으면 통과, 탈퇴한 관리자는 "다른 관리자"로 세지 않음', async () => tx(async () => {
  await db.exec(inTx(sqlFile(F3)));
  await asAdminCtx(`update accounts set is_platform_admin = true where id='${ADM}'`);
  const r1 = (await asAdminCtx(`select public.withdraw_account_revoke_access('${ADM}') r`))[0].r;
  assert.deepEqual(r1, { ok: false, reason: 'last_platform_admin' });
  assert.equal((await asAdminCtx(`select is_platform_admin f from accounts where id='${ADM}'`))[0].f, true, '거절 시 플래그 그대로');
  // 다른 관리자가 이미 탈퇴(deactivated) 상태면 남은 관리자로 치지 않는다 → 여전히 거절
  await asAdminCtx(`update accounts set is_platform_admin = true, deactivated_at = now() where id='${M}'`);
  assert.equal((await asAdminCtx(`select public.withdraw_account_revoke_access('${ADM}') r`))[0].r.reason, 'last_platform_admin');
  // 활성 관리자가 한 명 더 있으면 통과
  await asAdminCtx(`update accounts set is_platform_admin = true where id='${O2}'`);
  assert.equal((await asAdminCtx(`select public.withdraw_account_revoke_access('${ADM}') r`))[0].r.ok, true);
}));

test('SQL-3: 사용자 JWT(anon·authenticated)는 실행할 수 없고, 없는 계정은 P0002', async () => tx(async () => {
  await db.exec(inTx(sqlFile(F3)));
  const r = await asUser(au(S), `select public.withdraw_account_revoke_access('${M}')`); assert.match(r.err ?? '', /permission denied/i);
  const missing = await asAdminCtx(`select 1`).then(async () => { try { await db.query(`select public.withdraw_account_revoke_access('${U(999)}')`); return 'no error'; } catch (e) { return e.message; } });
  assert.match(missing, /계정을 찾을 수 없어요/);
}));

test('Precheck → Fix → Verify → Rollback → Precheck (SQL-2, SQL-3 각각, 커밋 모드·재적용 가능)', async () => {
  for (const [p, f, v, r] of [[P2, F2, V2, R2], [P3, F3, V3, R3]]) {
    const all = async file => { const rows = (await db.query(sqlFile(file).replace(/^--.*$/gm, ''))).rows; return rows.filter(x => x.ok !== true).map(x => x.check_name); };
    assert.deepEqual(await all(p), [], 'precheck(적용 전) ' + p);
    await db.exec(sqlFile(f)); assert.deepEqual(await all(v), [], 'verify ' + v);
    await assert.rejects(() => db.exec(sqlFile(f)), /이미 있음/, '재적용은 가드로 중단');
    await db.exec('rollback');   // 가드 예외로 begin 이 열린 채 남은 트랜잭션 정리(SQL Editor 는 자동 롤백)
    await db.exec(sqlFile(r)); assert.deepEqual(await all(p), [], 'rollback 뒤 precheck 통과 ' + p);
    await db.exec(sqlFile(f)); await db.exec(sqlFile(r));   // 재적용·재롤백 가능
  }
});
