// 격리 PostgreSQL(PGlite) + baseline 스키마 — 미가입 회원·계정 연결·일괄 이전. 합성 데이터만.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { baselineWorld, read, id } from './helpers/baselineWorld.mjs';
import { seedCenters, as, OWNER, STAFF, OTHER_OWNER, CENTER, OTHER_CENTER, MEMBER_PROFILE, PRODUCT, newClass, one } from './helpers/centerOpsSeed.mjs';

const FILES = ['add_center_ops_foundation_20270103.sql', 'add_offline_members_20270103.sql', 'add_member_import_20270103.sql'];
const apply = async (db) => { for (const f of FILES) await db.exec(read(f)); };
let db;
const call = (who, sql) => as(db, who, () => one(db, `select ${sql} as r`)).then((x) => x.r);
const count = async (table, where = 'true') => (await one(db, `select count(*)::int as n from ${table} where ${where}`)).n;
const register = (who, name, phone, extra = '') => call(who, `register_offline_member('${CENTER}', '${name}', ${phone ? `'${phone}'` : 'null'}${extra})`);
const importRows = (who, rows, key, dry = false) =>
  call(who, `manager_import_members('${CENTER}', $j$${JSON.stringify(rows)}$j$::jsonb, '이전', '${key}', ${dry})`);
const pass = (over = {}) => ({ productId: PRODUCT, total: 10, remaining: 4, expires: '2099-12-31', ...over });

before(async () => {
  db = await baselineWorld();
  await db.exec(read('add_center_ops_foundation_20270103.sql'));
  await db.exec(read('precheck_center_ops_data_migration_20270103.sql'));
  await db.exec(read(FILES[1])); await db.exec(read(FILES[2]));
  await db.exec(read('verify_center_ops_data_migration_20270103.sql'));
  await seedCenters(db);
});

test('기본 OFF: 등록·가져오기 모두 거부', async () => {
  await assert.rejects(register(OWNER, '미가입', '01011112222'), /아직 사용할 수 없는/);
  await assert.rejects(importRows(OWNER, [{ name: 'ㄱ' }], 'import-0000'), /아직 사용할 수 없는/);
  await db.exec(`update center_ops_flags set enabled = true`);
});

test('등록: 계정 없이 생성, 이름+번호 중복 거부, 가족(같은 번호 다른 이름) 허용, 권한 검사', async () => {
  const accounts = await count('accounts');
  const p = await register(OWNER, '미가입', '010-1111-2222');
  assert.equal(await count('profiles', `id='${p}' and account_id is null and phone='01011112222'`), 1);
  assert.equal(await count('accounts'), accounts);
  await assert.rejects(register(OWNER, '미가입', '01011112222'), /이미 있어요/);
  await register(OWNER, '동생', '01011112222');
  await assert.rejects(register(STAFF, '직원등록', null), /권한이 없어요/);
  await assert.rejects(register(OTHER_OWNER, '타센터', null), /권한이 없어요/);
  await assert.rejects(db.exec(`insert into center_members(center_id, profile_id) values ('${OTHER_CENTER}','${p}')`), /다른 센터/);
});

test('미가입 회원도 검색·대리예약·직접배치·출석이 되고 알림 때문에 실패하지 않는다', async () => {
  const p = await register(OWNER, '예약회원', '01022223333');
  const found = await as(db, OWNER, () => db.query(`select * from search_member_candidates('${CENTER}', '예약회원')`));
  assert.equal(found.rows.length, 1);
  const cls = await newClass(db, 24);
  await call(OWNER, `manager_book_member('${cls}', '${p}', null, false)`);
  assert.equal(await count('reservations', `profile_id='${p}' and status='confirmed'`), 1);
  const cls2 = await newClass(db, 48);
  await call(OWNER, `admin_assign_reservation('${cls2}', '${p}', 'ADMIN_FREE', null, 'TRIAL', null, false)`);
  assert.equal(await count('reservations', `profile_id='${p}'`), 2);
  await db.exec(`update classes set start_time = now() - interval '2 hours', end_time = now() - interval '1 hour' where id = '${cls}'`);
  const rid = (await one(db, `select id from reservations where profile_id='${p}' and class_id='${cls}'`)).id;
  await call(OWNER, `manager_set_attendance('${rid}', 'attended')`);
  assert.equal(await count('reservations', `id='${rid}' and status='attended'`), 1);

  // 휴면인 미가입 회원도 직접배치의 휴면 검사를 건너뛰지 않는다(left join 패치). 권한 키가 없는 직원으로 확인.
  await db.exec(`update center_members set status='dormant' where profile_id='${p}'`);
  await db.exec(`insert into permissions(key, category, label) values ('schedule.makeup','schedule','a') on conflict do nothing`);
  await db.exec(`insert into account_center_permissions(manager_center_id, permission_key, grant_type) values ('${STAFF.mc}','schedule.makeup','allow')`);
  const cls3 = await newClass(db, 72);
  await assert.rejects(call(STAFF, `admin_assign_reservation('${cls3}', '${p}', 'ADMIN_FREE', null, 'TRIAL', null, false)`), /휴면 회원은 이 권한이 있어야/);
});

test('잠재고객 전환은 한 번만', async () => {
  const lead = id(11, 1);
  await db.exec(`insert into leads(id, center_id, name, phone) values ('${lead}','${CENTER}','상담','01033334444')`);
  await register(OWNER, '상담', '01033334444', `, null, null, '${lead}'`);
  assert.equal(await count('leads', `id='${lead}' and status='converted'`), 1);
  await assert.rejects(register(OWNER, '상담2', '01033335555', `, null, null, '${lead}'`), /이미 회원으로 전환/);
});

test('가져오기: 미리보기는 아무것도 남기지 않고, 실행은 행 단위로 성공·오류를 나눈다. 결제는 만들지 않는다', async () => {
  const rows = [
    { row: 2, name: '이전하나', phone: '01040000001', passes: [pass()] },
    { row: 3, name: '이전둘', phone: '01040000002', passes: [pass({ remaining: 11 })] },
    { row: 4, name: '이전하나', phone: '01040000001', passes: [pass()] },
    { row: 5, name: '회원가', phone: '01000000004', passes: [pass()] },
    { row: 6, name: '', phone: 'abc' },
  ];
  const before = [await count('profiles'), await count('memberships'), await count('payments'), await count('orders'), await count('membership_adjustments')];
  const preview = await importRows(OWNER, rows, 'import-0001', true);
  assert.deepEqual(preview.rows.map((r) => r.status), ['created', 'error', 'duplicate', 'duplicate', 'error']);
  assert.deepEqual(preview.rows[2].candidates, []);
  assert.deepEqual([await count('profiles'), await count('memberships'), await count('payments'), await count('orders'), await count('membership_adjustments')], before);

  const done = await importRows(OWNER, rows, 'import-0001');
  assert.deepEqual(done.rows.map((r) => r.status), ['created', 'error', 'duplicate', 'duplicate', 'error']);
  assert.match(done.rows[1].message, /남은 횟수/);
  assert.equal(await count('memberships'), before[1] + 1);
  assert.equal(await count('profiles'), before[0] + 1);
  assert.equal(await count('payments'), before[2]);
  assert.equal(await count('orders'), before[3]);

  // 같은 request_key 재호출·새 key 재실행 모두 중복을 만들지 않는다
  assert.equal((await importRows(OWNER, rows, 'import-0001')).replayed, true);
  await importRows(OWNER, rows, 'import-0002');
  assert.equal(await count('memberships'), before[1] + 1);

  // 관리자가 기존 회원(앱 가입자)을 직접 지정한 경우에만 수강권을 붙인다
  const picked = await importRows(OWNER, [{ name: '회원가', profileId: MEMBER_PROFILE, passes: [pass()] }], 'import-0003');
  assert.deepEqual([picked.rows[0].status, picked.rows[0].passes], ['matched', ['created']]);
  const again = await importRows(OWNER, [{ name: '회원가', profileId: MEMBER_PROFILE, passes: [pass()] }], 'import-0004');
  assert.deepEqual(again.rows[0].passes, ['duplicate']);
  assert.ok(!JSON.stringify((await one(db, 'select jsonb_agg(result) as r from member_import_jobs')).r).includes('01040000001'));
});

for (const size of [30, 100, 300, 500]) {
  test(`가져오기 ${size}명: 전원 생성, 재실행 중복 0`, async () => {
    const rows = Array.from({ length: size }, (_, i) => ({ row: i, name: `대량${size}-${i}`, phone: `010${String(size).padStart(4, '0')}${String(i).padStart(4, '0')}`, passes: [pass()] }));
    const before = await count('memberships');
    const r = await importRows(OWNER, rows, `bulk-${size}-key1`);
    assert.equal(r.rows.filter((x) => x.status === 'created').length, size);
    await importRows(OWNER, rows, `bulk-${size}-key2`);
    assert.equal(await count('memberships'), before + size);
  });
}

test('가져오기: 501행·권한 없는 직원 거부', async () => {
  await assert.rejects(importRows(OWNER, Array.from({ length: 501 }, (_, i) => ({ name: `x${i}` })), 'import-big1'), /500명/);
  await assert.rejects(importRows(STAFF, [{ name: 'y' }], 'import-staff'), /권한이 없어요/);
});

test('계정 연결: 오너만, 번호가 같아야 하고, 이력이 이어지며, 중복 연결은 거부', async () => {
  const p = await register(OWNER, '나중가입', '01055556666');
  await importRows(OWNER, [{ name: '나중가입', profileId: p, passes: [pass()] }], 'import-link1');
  const user = { uid: id(9, 9), account: id(2, 9), profile: id(3, 9) };
  const wrong = { account: id(2, 10), profile: id(3, 10) };
  await db.exec(`insert into accounts(id, auth_id, name, phone) values ('${user.account}','${user.uid}','가입자','01055556666'), ('${wrong.account}','${id(9, 10)}','다른사람','01077778888');
    insert into profiles(id, account_id, name, is_primary) values ('${user.profile}','${user.account}','나중가입본인',true), ('${wrong.profile}','${wrong.account}','다른',true);`);
  const link = (who, target) => call(who, `link_offline_member('${CENTER}', '${p}', '${target}', '본인 확인')`);
  await assert.rejects(link(STAFF, user.profile), /오너만/);
  await assert.rejects(link(OWNER, wrong.profile), /번호가 달라요|번호와 등록된 번호가 달라요/);
  assert.equal((await link(OWNER, user.profile)).replayed, false);
  assert.equal((await link(OWNER, user.profile)).replayed, true);
  await assert.rejects(link(OWNER, wrong.profile), /이미 다른 계정/);
  const mine = await as(db, user, () => one(db, `select count(*)::int as n from memberships where profile_id='${p}'`));
  assert.equal(mine.n, 1);
  const found = await as(db, OWNER, () => db.query(`select * from search_member_candidates('${CENTER}', '나중가입')`));
  assert.ok(found.rows.length >= 1 && JSON.stringify(found.rows).includes(p), '연결 후에도 검색된다');
});

test('되돌리기: 데이터가 있으면 중단, 빈 상태에서는 원래 스키마로', async () => {
  await assert.rejects(db.exec(read('rollback_add_member_import_20270103.sql')), /가져오기 이력/);
  await db.exec('rollback');
  await assert.rejects(db.exec(read('rollback_add_offline_members_20270103.sql')), /되돌리지 않습니다/);
  await db.exec('rollback');
  const fresh = await baselineWorld();
  const defs = () => fresh.query(`select proname, pg_get_functiondef(oid) as d from pg_proc where proname in ('admin_assign_reservation','search_member_candidates') order by 1`).then((r) => r.rows);
  const original = await defs();
  await apply(fresh);
  for (const f of ['rollback_add_member_import_20270103.sql', 'rollback_add_offline_members_20270103.sql']) await fresh.exec(read(f));
  assert.deepEqual(await defs(), original);
});
