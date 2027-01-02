// 격리 PostgreSQL(PGlite) + baseline 스키마 — 수강권 조정·회수·정지/재개. 운영·공유 DB 에 접속하지 않는다. 합성 데이터만.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { baselineWorld, read, id } from './helpers/baselineWorld.mjs';
import { seedCenters, as, OWNER, STAFF, OTHER_OWNER, CENTER, MEMBER_PROFILE, newPass, newClass, one } from './helpers/centerOpsSeed.mjs';

const apply = async (db) => { for (const f of ['add_center_ops_foundation_20270103.sql', 'add_membership_management_20270103.sql']) await db.exec(read(f)); };
let db, n = 0;
const key = () => `req-${String(++n).padStart(8, '0')}`;
const call = (actor, sql) => as(db, actor, () => one(db, `select ${sql} as r`)).then((x) => x.r);
const adjust = (actor, m, delta, expected, k = key(), reason = '정정') => call(actor, `manager_adjust_membership_count('${m}', ${delta}, ${expected}, '${reason}', '${k}')`);
const op = (actor, name, m, k = key()) => call(actor, `manager_${name}_membership('${m}', '사유', '${k}')`);
const row = (m) => one(db, `select remaining_count, status, expires_at::text as expires_at, paused_from::text as paused_from from memberships where id = '${m}'`);

before(async () => {
  db = await baselineWorld();
  await db.exec(read('precheck_center_ops_pass_management_20270103.sql'));
  await apply(db);
  await db.exec(read('verify_center_ops_pass_management_20270103.sql'));
  await seedCenters(db);
});

test('스위치가 꺼져 있으면(기본) 거부한다', async () => {
  const m = await newPass(db);
  await assert.rejects(adjust(OWNER, m, 1, 5), /아직 사용할 수 없는 기능/);
  await db.exec(`update center_ops_flags set enabled = true where key = 'pass_management'`);
});

test('조정: 전·후 값과 담당자를 장부에 남기고, 같은 request_key 재호출은 한 번만 반영', async () => {
  const m = await newPass(db, { total: 10, remaining: 5 });
  const k = key();
  assert.equal((await adjust(OWNER, m, 2, 5, k)).remaining, 7);
  assert.equal((await adjust(OWNER, m, 2, 5, k)).replayed, true);
  assert.equal((await row(m)).remaining_count, 7);
  const log = await one(db, `select count(*)::int as n, min(before_remaining) as b, min(after_remaining) as a, min(actor_account_id::text) as who from membership_adjustments where membership_id = '${m}'`);
  assert.deepEqual([log.n, log.b, log.a, log.who], [1, 5, 7, OWNER.account]);
});

test('조정: 음수·총 횟수 초과·0·오래된 화면 값·빈 사유 거부', async () => {
  const m = await newPass(db, { total: 10, remaining: 5 });
  await assert.rejects(adjust(OWNER, m, -6, 5), /0보다 작을 수 없어요/);
  await assert.rejects(adjust(OWNER, m, 6, 5), /총 횟수를 넘길 수 없어요/);
  await assert.rejects(adjust(OWNER, m, 0, 5), /조정할 횟수/);
  await assert.rejects(adjust(OWNER, m, 1, 4), /그 사이 잔여 횟수가 바뀌었어요/);
  await assert.rejects(adjust(OWNER, m, 1, 5, key(), ' '), /변경 사유/);
  assert.equal((await row(m)).remaining_count, 5);
});

test('권한: 키 없는 직원·타 센터 오너 거부, 키를 준 직원 허용', async () => {
  const m = await newPass(db);
  await assert.rejects(adjust(STAFF, m, 1, 5), /권한이 없어요/);
  await assert.rejects(adjust(OTHER_OWNER, m, 1, 5), /권한이 없어요/);
  await db.exec(`insert into account_center_permissions(manager_center_id, permission_key, grant_type) values ('${STAFF.mc}', 'customer.member.adjust_pass', 'allow')`);
  assert.equal((await adjust(STAFF, m, 1, 5)).remaining, 6);
  await db.exec(`delete from account_center_permissions where manager_center_id = '${STAFF.mc}'`);
});

test('회수: 금액 있는 결제·미래 예약이 있으면 거부, 0원 지급·사용 이력은 남긴 채 회수', async () => {
  const paid = await newPass(db);
  await db.exec(`insert into payments(center_id, profile_id, membership_id, sale_type, total_amount, unpaid_amount, status) values ('${CENTER}','${MEMBER_PROFILE}','${paid}','new',10000,0,'paid')`);
  await assert.rejects(op(OWNER, 'revoke', paid), /결제 금액이 연결/);

  const booked = await newPass(db);
  const future = await newClass(db, 48);
  await db.exec(`insert into reservations(class_id, profile_id, membership_id, status) values ('${future}','${MEMBER_PROFILE}','${booked}','confirmed')`);
  await assert.rejects(op(OWNER, 'revoke', booked), /앞으로의 예약/);

  const used = await newPass(db, { total: 10, remaining: 8 });
  const past = await newClass(db, -48);
  await db.exec(`insert into reservations(class_id, profile_id, membership_id, status) values ('${past}','${MEMBER_PROFILE}','${used}','attended')`);
  await db.exec(`insert into payments(center_id, profile_id, membership_id, sale_type, total_amount, unpaid_amount, status) values ('${CENTER}','${MEMBER_PROFILE}','${used}','service',0,0,'paid')`);
  const paymentsBefore = (await one(db, 'select count(*)::int as n from payments')).n;
  const k = key();
  assert.equal((await op(OWNER, 'revoke', used, k)).status, 'revoked');
  assert.equal((await op(OWNER, 'revoke', used, k)).replayed, true);
  await assert.rejects(op(OWNER, 'revoke', used), /사용 중이거나 정지 중/);
  assert.equal((await one(db, 'select count(*)::int as n from payments')).n, paymentsBefore);
  assert.equal((await one(db, `select count(*)::int as n from reservations where membership_id = '${used}'`)).n, 1);
  const next = await newClass(db, 72);
  await assert.rejects(db.exec(`insert into reservations(class_id, profile_id, membership_id, status) values ('${next}','${MEMBER_PROFILE}','${used}','confirmed')`), /정지되었거나 회수된/);
});

test('정지·재개: 정지 일수만큼 한 번만 만료 연장, 휴면 중에는 거부', async () => {
  const m = await newPass(db, { expires: 30 });
  const before = (await row(m)).expires_at;
  await op(OWNER, 'pause', m);
  await assert.rejects(op(OWNER, 'pause', m), /사용 중인 수강권만/);
  await db.exec(`update memberships set paused_from = paused_from - 10 where id = '${m}'`);

  await db.exec(`update center_members set status = 'dormant', dormant_since = now() - interval '5 days' where center_id = '${CENTER}' and profile_id = '${MEMBER_PROFILE}'`);
  await assert.rejects(op(OWNER, 'resume', m), /휴면을 먼저 해제/);
  // 휴면 복귀(baseline 의 연장 함수 + 상태 해제)
  await as(db, OWNER, () => db.query(`select extend_passes_after_dormant((select id from center_members where center_id='${CENTER}' and profile_id='${MEMBER_PROFILE}'))`));
  await db.exec(`update center_members set status = 'active', dormant_since = null where center_id = '${CENTER}' and profile_id = '${MEMBER_PROFILE}'`);
  assert.equal((await row(m)).expires_at, before, '휴면 복귀 연장은 정지 중인 수강권을 건드리지 않는다');

  const k = key();
  await op(OWNER, 'resume', m, k);
  await op(OWNER, 'resume', m, k);
  const after = await row(m);
  assert.equal(after.status, 'active');
  assert.equal(Math.round((Date.parse(after.expires_at) - Date.parse(before)) / 86400000), 10);
  assert.equal(after.paused_from, null);
});

test('앱 계정 없는 수신자는 알림을 만들지 않고 실패하지도 않는다', async () => {
  const before = (await one(db, 'select count(*)::int as n from notifications')).n;
  await db.exec(`select push_notification(null, 'x', 't', 'b')`);
  assert.equal((await one(db, 'select count(*)::int as n from notifications')).n, before);
});

test('감사 장부는 authenticated 가 직접 쓰거나 지울 수 없고, 타 센터는 못 읽는다', async () => {
  await assert.rejects(as(db, OWNER, () => db.exec(`delete from membership_adjustments`)), /permission denied/);
  const seen = await as(db, OTHER_OWNER, () => one(db, 'select count(*)::int as n from membership_adjustments'));
  assert.equal(seen.n, 0);
});

test('되돌리기: 정지·회수 상태나 감사 이력이 있으면 중단하고, 빈 상태에서는 성공한다', async () => {
  await assert.rejects(db.exec(read('rollback_add_membership_management_20270103.sql')), /정지·회수 상태/);
  await db.exec('rollback');
  await assert.rejects(db.exec(read('rollback_add_center_ops_foundation_20270103.sql')), /감사 이력/);
  await db.exec('rollback');
  const fresh = await baselineWorld();
  await apply(fresh);
  await fresh.exec(read('rollback_add_membership_management_20270103.sql'));
  await fresh.exec(read('rollback_add_center_ops_foundation_20270103.sql'));
  assert.equal((await one(fresh, `select to_regclass('public.membership_adjustments') is null as gone`)).gone, true);
});
