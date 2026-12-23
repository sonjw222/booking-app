// 격리 PostgreSQL(PGlite) — 정합성 점검 읽기 전용 SQL 검증(B-4, 2026-12-24). 운영 접근 없음.
// docs/qa/production-reliability-20261224/sql/business_integrity_checks_count_only_readonly.sql 이 (1) 정상 데이터에서 전부 0, (2) 심은 이상치를 정확히 검출,
// (3) SELECT 만 쓰고 식별자 컬럼을 출력하지 않는지, (4) 합법 예외(ADMIN_FREE·환불 결제행)는 오탐하지 않는지 검증한다. 상세 파일은 문법/실행만 확인.
// 실행: PGLITE_MODULE=<pglite 디렉터리> node --test tests/sql/business-integrity-diagnostics.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE + '/dist/index.js').href : '@electric-sql/pglite');
const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const DIR = 'docs/qa/production-reliability-20261224/sql/';
const COUNT = read(DIR + 'business_integrity_checks_count_only_readonly.sql');
const DETAIL = read(DIR + 'business_integrity_checks_detail_readonly_NEEDS_APPROVAL.sql');
const U = k => `00000000-0000-4000-8000-${String(k).padStart(12, '0')}`;
const C = U(1), C2 = U(2), P1 = U(11), P2 = U(12), PR = U(21), CL = U(31), M1 = U(41), O1 = U(51);

async function world() {
  const db = new PGlite();
  await db.exec(`
    create table classes(id uuid primary key, center_id uuid, capacity int);
    create table products(id uuid primary key, center_id uuid);
    create table memberships(id uuid primary key, profile_id uuid, center_id uuid, status text default 'active', total_count int, remaining_count int);
    create table reservations(id uuid primary key default gen_random_uuid(), class_id uuid, profile_id uuid, membership_id uuid, status text, waitlist_order int, membership_consumed boolean, reservation_type text default 'MEMBER');
    create table orders(id uuid primary key, center_id uuid, product_id uuid, status text, member_coupon_id uuid, points_used int default 0);
    create table payments(id uuid primary key default gen_random_uuid(), center_id uuid, membership_id uuid, order_id uuid, sale_type text default 'new', status text default 'paid');
    create table member_coupons(id uuid primary key, status text, order_id uuid);
    create table point_transactions(id uuid primary key default gen_random_uuid(), profile_id uuid, center_id uuid, amount int, reason text, order_id uuid, reverses_id uuid);
    insert into classes values ('${CL}','${C}',2);
    insert into products values ('${PR}','${C}');
    insert into memberships values ('${M1}','${P1}','${C}','active',10,9);
    insert into reservations(class_id, profile_id, membership_id, status, membership_consumed) values ('${CL}','${P1}','${M1}','confirmed',true);
    insert into orders values ('${O1}','${C}','${PR}','done',null,0);
    insert into payments(center_id, membership_id, order_id) values ('${C}','${M1}','${O1}');`);
  return db;
}
const run = async db => Object.fromEntries((await db.query(COUNT)).rows.map(r => [r.check_id, Number(r.bad_rows)]));

test('SQL 정적 계약: SELECT 전용(DDL/DML 없음), 식별자 컬럼 미출력(count 전용), 모든 check 에 severity 존재', () => {
  const code = COUNT.replace(/--.*$/gm, '');
  assert.doesNotMatch(code, /\b(insert\s+into|update\s+\w+\s+set|delete\s+from|drop\s|alter\s|create\s|truncate|grant\s|revoke\s|do\s*\$)/i);
  const topSelects = code.split(/union all/i).map(s => s.trim().split(/\bfrom\b/i)[0]);
  for (const s of topSelects) assert.match(s, /count\(\*\)/i, 'count 만 출력');
  assert.equal((COUNT.match(/'P[0-3]'/g) || []).length, 21);
  const dcode = DETAIL.replace(/--.*$/gm, '');
  assert.doesNotMatch(dcode, /\b(insert\s+into|update\s+\w+\s+set|delete\s+from|drop\s|alter\s|create\s|truncate|grant\s|revoke\s)/i);
  assert.doesNotMatch(dcode, /\b(phone|email|name|address|account_number)\b/i, '상세 파일도 개인정보 컬럼 미조회');
});

test('정상 데이터: 모든 check 가 0', async () => {
  const db = await world(); const r = await run(db);
  assert.ok(Object.keys(r).length >= 20); for (const [k, v] of Object.entries(r)) assert.equal(v, 0, k);
});

test('합법 예외 비오탐: ADMIN_FREE(수강권 없음·차감 없음), 환불 결제행의 order_id 공유, 환불된 수강권의 잔여횟수는 위반이 아니다', async () => {
  const db = await world();
  await db.exec(`insert into reservations(class_id, profile_id, membership_id, status, membership_consumed, reservation_type) values ('${CL}','${P2}',null,'confirmed',false,'ADMIN_FREE');
    insert into payments(center_id, membership_id, order_id, sale_type, status) values ('${C}','${M1}','${O1}','refund','paid');`);
  const r = await run(db); for (const [k, v] of Object.entries(r)) assert.equal(v, 0, k);
});

test('이상치 검출: 심은 결함이 해당 check 에서 검출된다', async () => {
  const db = await world();
  await db.exec(`
    -- DI-01 정원 초과(capacity 2 에 confirmed 3) + DI-02 활성 중복 + DI-04 수강권 없는 확정 + DI-08a 차감 없이 확정 + DI-08b 대기인데 차감 표시 + DI-12 순번 이상
    insert into reservations(class_id, profile_id, membership_id, status, membership_consumed) values ('${CL}','${U(13)}','${M1}','confirmed',false);
    insert into reservations(class_id, profile_id, membership_id, status, membership_consumed) values ('${CL}','${U(14)}',null,'confirmed',true);
    insert into reservations(class_id, profile_id, membership_id, status, membership_consumed, waitlist_order) values ('${CL}','${P1}','${M1}','waitlisted',true,null);
    -- DI-03 음수 / DI-11a 타 센터 수강권 / DI-11b 결제 센터 불일치 / DI-11c 주문 센터 불일치
    insert into memberships values ('${U(42)}','${P2}','${C2}','active',5,-1);
    insert into reservations(class_id, profile_id, membership_id, status, membership_consumed) values ('${CL}','${U(15)}','${U(42)}','cancelled',true), ('${CL}','${U(16)}','${U(42)}','waitlisted',false);
    insert into payments(center_id, membership_id, order_id) values ('${C}','${U(42)}','${O1}');
    insert into orders values ('${U(52)}','${C2}','${PR}','done',null,0);
    -- DI-05/07 주문 한 건에 수강권 2개·결제 2건 / DI-06a done 주문 매출 없음 / DI-06b pending 주문에 매출
    insert into orders values ('${U(53)}','${C}','${PR}','pending',null,0), ('${U(54)}','${C}','${PR}','done',null,0);
    insert into payments(center_id, membership_id, order_id) values ('${C}','${M1}','${U(53)}');
    -- DI-09 쿠폰: 한 쿠폰이 두 done 주문에 / used 인데 주문 없음 / done 주문 쿠폰 미사용
    insert into member_coupons values ('${U(61)}','used','${O1}'), ('${U(62)}','used',null), ('${U(63)}','available',null);
    update orders set member_coupon_id='${U(61)}' where id in ('${O1}','${U(54)}');
    update orders set member_coupon_id='${U(63)}' where id='${U(52)}';
    -- DI-10 포인트: 취소 주문 차감 미복원 / done 주문 포인트 불일치 / 음수 잔액
    insert into orders values ('${U(55)}','${C}','${PR}','cancelled',null,5000);
    insert into point_transactions(profile_id, center_id, amount, reason, order_id) values ('${P1}','${C}',-5000,'결제 시 사용','${U(55)}');
    update orders set points_used=3000 where id='${U(54)}';`);
  const r = await run(db);
  assert.equal(r['DI-01'], 1); assert.equal(r['DI-02'], 1); assert.equal(r['DI-03'], 1);
  assert.ok(r['DI-04'] >= 1); assert.ok(r['DI-05'] >= 0);
  assert.ok(r['DI-06a'] >= 1); assert.ok(r['DI-06b'] >= 1); assert.ok(r['DI-07'] >= 1);
  assert.ok(r['DI-08a'] >= 1); assert.ok(r['DI-08b'] >= 1);
  assert.equal(r['DI-09b'], 1); assert.ok(r['DI-09a'] >= 1); assert.ok(r['DI-09c'] >= 1);
  assert.equal(r['DI-10a'], 1); assert.equal(r['DI-10b'], 1); assert.equal(r['DI-10c'], 1);
  assert.ok(r['DI-11a'] >= 1); assert.ok(r['DI-11b'] >= 1); assert.ok(r['DI-11c'] >= 1); assert.ok(r['DI-12'] >= 1);
  await db.exec(DETAIL);   // 상세 파일도 같은 데이터에서 문법·실행 확인
});

test('DI-05 단독: 한 주문에 서로 다른 수강권 2개 연결된 결제', async () => {
  const db = await world();
  await db.exec(`insert into memberships values ('${U(43)}','${P1}','${C}','active',5,5); insert into payments(center_id, membership_id, order_id) values ('${C}','${U(43)}','${O1}');`);
  const r = await run(db); assert.equal(r['DI-05'], 1); assert.equal(r['DI-07'], 1);
});
