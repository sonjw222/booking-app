// Phase 5 통합 시나리오(격리 PGlite, 합성 데이터): 이전 → 대리예약·출석 → 계정 연결 → 본인 예약·취소 → 조정 → 정지·재개 → 회수 → 장부 대조.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { baselineWorld, read, id } from './helpers/baselineWorld.mjs';
import { seedCenters, as, OWNER, STAFF, OTHER_OWNER, CENTER, PRODUCT, newClass, one } from './helpers/centerOpsSeed.mjs';

const FILES = ['add_center_ops_foundation_20270103.sql', 'add_membership_management_20270103.sql', 'add_offline_members_20270103.sql',
  'add_member_import_20270103.sql', 'add_class_change_notify_20270103.sql'];
let db;
const call = (who, sql) => as(db, who, () => one(db, `select ${sql} as r`)).then((x) => x.r);
const count = async (t, w = 'true') => (await one(db, `select count(*)::int as n from ${t} where ${w}`)).n;
const remaining = async (m) => (await one(db, `select remaining_count as r from memberships where id='${m}'`)).r;

before(async () => {
  db = await baselineWorld();
  for (const f of FILES) await db.exec(read(f));
  await seedCenters(db);
  await db.exec(`update center_ops_flags set enabled = true`);
});

test('이전부터 장부 대조까지 한 흐름', async () => {
  // 1~3. 회원 100명과 수강권 이전(앱 가입자 1명 + 미가입자)
  const rows = Array.from({ length: 100 }, (_, i) => ({ row: i, name: `이전${i}`, phone: `0102000${String(i).padStart(4, '0')}`,
    passes: [{ productId: PRODUCT, total: 10, remaining: 5, expires: '2099-12-31' }] }));
  const done = await call(OWNER, `manager_import_members('${CENTER}', $j$${JSON.stringify(rows)}$j$::jsonb, '이전', 'integration-1', false)`);
  assert.equal(done.rows.filter((r) => r.status === 'created').length, 100);
  assert.equal(await count('payments'), 0);
  const profile = done.rows[0].profileId;
  const pass = (await one(db, `select id from memberships where profile_id='${profile}'`)).id;

  // 4. 대리 예약(차감) → 출석
  const first = await newClass(db, 24);
  await call(OWNER, `manager_book_member('${first}', '${profile}', '${pass}', true)`);
  assert.equal(await remaining(pass), 4);
  await db.exec(`update classes set start_time = now() - interval '2 hours', end_time = now() - interval '1 hour' where id='${first}'`);
  const rid = (await one(db, `select id from reservations where class_id='${first}'`)).id;
  await call(OWNER, `manager_set_attendance('${rid}', 'attended')`);
  assert.equal(await remaining(pass), 4);

  // 5. 나중에 가입 → 계정 연결
  const user = { uid: id(9, 70), account: id(2, 70), profile: id(3, 70) };
  await db.exec(`insert into accounts(id, auth_id, name, phone) values ('${user.account}','${user.uid}','가입','01020000000');
    insert into profiles(id, account_id, name, is_primary) values ('${user.profile}','${user.account}','가입본인',true);`);
  await call(OWNER, `link_offline_member('${CENTER}', '${profile}', '${user.profile}', '본인 확인')`);

  // 6~7. 이전 수강권으로 본인 예약 → 취소 시 횟수 복원, 수업 변경 알림
  const second = await newClass(db, 72);
  await call(user, `reserve_class('${second}', '${profile}')`);
  assert.equal(await remaining(pass), 3);
  await db.exec(`update classes set start_time = start_time + interval '1 hour', end_time = end_time + interval '1 hour' where id='${second}'`);
  assert.equal(await count('notifications', `kind='class_changed' and recipient_account_id='${user.account}'`), 1);
  const mine = (await one(db, `select id from reservations where class_id='${second}'`)).id;
  await call(user, `cancel_reservation('${mine}')`);
  assert.equal(await remaining(pass), 4);

  // 8. 관리자 조정, 9. 정지 중 예약 불가 → 재개, 10. 회수
  await call(OWNER, `manager_adjust_membership_count('${pass}', 1, 4, '보상', 'integ-adjust-1')`);
  assert.equal(await remaining(pass), 5);
  await call(OWNER, `manager_pause_membership('${pass}', '휴가', 'integ-pause-01')`);
  const third = await newClass(db, 96);
  await assert.rejects(call(user, `reserve_class('${third}', '${profile}')`));
  assert.equal(await count('reservations', `class_id='${third}' and status in ('confirmed','waitlisted')`), 0);
  await call(OWNER, `manager_resume_membership('${pass}', '복귀', 'integ-resume-1')`);
  await call(OWNER, `manager_revoke_membership('${pass}', '오지급', 'integ-revoke-1')`);

  // 11. 장부 대조
  const log = await db.query(`select action from membership_adjustments where membership_id='${pass}' order by created_at`);
  assert.deepEqual(log.rows.map((r) => r.action), ['import', 'adjust', 'pause', 'resume', 'revoke']);
  assert.equal(await count('payments'), 0);

  // 12. 권한·타 센터 거부
  const other = done.rows[1].profileId;
  const otherPass = (await one(db, `select id from memberships where profile_id='${other}'`)).id;
  for (const who of [STAFF, OTHER_OWNER, user]) {
    await assert.rejects(call(who, `manager_adjust_membership_count('${otherPass}', 1, 5, 'x', 'integ-deny-01')`), /권한이 없어요/);
  }
  assert.equal(await remaining(otherPass), 5);

  // 13. 중복 요청
  assert.equal((await call(OWNER, `manager_import_members('${CENTER}', $j$${JSON.stringify(rows)}$j$::jsonb, '이전', 'integration-1', false)`)).replayed, true);
  assert.equal(await count('memberships'), 100);
});
