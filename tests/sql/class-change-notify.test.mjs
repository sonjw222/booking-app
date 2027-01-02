// 격리 PostgreSQL(PGlite) — 수업 일시·장소 변경 알림. 실제 발송 없음(알림 행만 확인).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { baselineWorld, read, id } from './helpers/baselineWorld.mjs';
import { seedCenters, CENTER, MEMBER_PROFILE, MEMBER, newClass, one } from './helpers/centerOpsSeed.mjs';

let db;
const count = async () => (await one(db, `select count(*)::int as n from notifications where kind = 'class_changed'`)).n;
const book = (cls, profile = MEMBER_PROFILE, status = 'confirmed') =>
  db.exec(`insert into reservations(class_id, profile_id, status) values ('${cls}','${profile}','${status}')`);

before(async () => {
  db = await baselineWorld();
  await db.exec(read('add_center_ops_foundation_20270103.sql'));
  await db.exec(read('precheck_class_change_notify_20270103.sql'));
  await db.exec(read('add_class_change_notify_20270103.sql'));
  await db.exec(read('verify_class_change_notify_20270103.sql'));
  await seedCenters(db);
});

test('기본 OFF 면 알림 없음', async () => {
  const c = await newClass(db, 24); await book(c);
  await db.exec(`update classes set start_time = start_time + interval '1 hour', end_time = end_time + interval '1 hour' where id = '${c}'`);
  assert.equal(await count(), 0);
  await db.exec(`update center_ops_flags set enabled = true where key = 'class_change_notify'`);
});

test('시간·장소 변경만 확정 예약자에게 알린다(대기자·계정 없는 회원·제목 변경·지난 수업 제외)', async () => {
  const offline = id(3, 50), waiting = id(3, 51), waitingAcc = id(2, 51);
  await db.exec(`alter table profiles alter column account_id drop not null;
    insert into profiles(id, account_id, name) values ('${offline}', null, '미가입');
    insert into accounts(id, auth_id, name) values ('${waitingAcc}','${id(9, 51)}','대기');
    insert into profiles(id, account_id, name, is_primary) values ('${waiting}','${waitingAcc}','대기',true);`);
  const c = await newClass(db, 24); await book(c); await book(c, offline); await book(c, waiting, 'waitlisted');
  await db.exec(`update classes set title = '새 제목', start_time = start_time where id = '${c}'`);
  assert.equal(await count(), 0);
  await db.exec(`update classes set place = '2층' where id = '${c}'`);
  assert.equal(await count(), 1);
  assert.equal((await one(db, `select recipient_account_id as a from notifications where kind='class_changed'`)).a, MEMBER.account);
  const past = await newClass(db, -24); await book(past);
  await db.exec(`update classes set place = '3층' where id = '${past}'`);
  assert.equal(await count(), 1);
});

test('한 문장으로 여러 반복 수업을 바꾸면 회원당 1건, 실패한 거래는 알림도 남기지 않는다', async () => {
  await db.exec(`delete from notifications`);
  const a = await newClass(db, 100), b = await newClass(db, 200); await book(a); await book(b);
  await db.exec(`update classes set start_time = start_time + interval '1 hour', end_time = end_time + interval '1 hour' where id in ('${a}','${b}')`);
  assert.equal(await count(), 1);
  await db.exec(`delete from notifications`);
  await db.exec(`begin; update classes set place = 'p1' where id = '${a}'; update classes set place = 'p1' where id = '${b}'; commit;`);
  assert.equal(await count(), 1);
  assert.match((await one(db, `select body from notifications where kind='class_changed'`)).body, /2개 수업/);
  await db.exec(`begin; update classes set place = 'x' where id = '${a}'; rollback;`);
  assert.equal(await count(), 1);
});

test('되돌리기', async () => {
  await db.exec(read('rollback_add_class_change_notify_20270103.sql'));
  assert.equal((await one(db, `select count(*)::int as n from pg_trigger where tgname = 'classes_notify_changes'`)).n, 0);
});
