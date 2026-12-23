// 격리 PostgreSQL(PGlite) — 직접결제 주문·수강권 발급·쿠폰·포인트 정합성(Production Reliability Sprint B-2/B-3, 2026-12-24). 운영 접근·변경 없음. 신규 테스트만 추가.
// 대상(저장소 SQL 의 함수 본문을 그대로 추출해 설치): fulfill_order(fix_pg_order_refund_kst_dates_20261004.sql), _order_expected_amount(fix_order_issuance_and_auto_booking.sql),
//   use_points / _restore_order_points / orders_restore_points_on_cancel(fix_order_point_lifecycle.sql), orders_guard_status_transition(add_nicepay_provider_support_20261016.sql 의 확장판).
// 스텁(운영과 다름): has_permission/is_platform_admin(관리자 true), ensure_center_member(no-op), _order_auto_book(빈 결과), calc_rolling_month_dates. 테이블은 위 함수가 쓰는 컬럼만 가진 최소 스키마.
// 한계: PGlite 단일 연결 — 두 관리자의 "진짜 동시" 확정은 재현 못함. 행 잠금(select ... for update)과 상태 가드의 존재·직렬 동작만 검증(NOT_MEASURED: 병렬).
// [CHARACTERIZATION] 표시 테스트는 "현재 동작을 문서화"하며 결함 판정은 BUSINESS_INTEGRITY_REPORT.md 참고(정책 변경 없음).
// 실행: PGLITE_MODULE=<pglite 디렉터리> node --test tests/sql/business-integrity-orders.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE + '/dist/index.js').href : '@electric-sql/pglite');
const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
// 함수 정의 추출: "create [or replace] function <name>(" 부터 해당 달러 인용 종료("$$;" 또는 "$function$;")까지
function extractFn(sql, name) {
  const m = new RegExp(`create (or replace )?function (public\\.)?${name}\\(`, 'i').exec(sql);
  assert.ok(m, `${name} 정의를 찾을 수 없음`);
  const rest = sql.slice(m.index);
  const tag = /\bas\s+(\$[a-z_]*\$)/i.exec(rest)[1];
  const open = rest.indexOf(tag, rest.search(/\bas\s+\$/i));
  const close = rest.indexOf(tag, open + tag.length);
  return rest.slice(0, close + tag.length) + ';';
}
const ISSUE = read('fix_order_issuance_and_auto_booking.sql');
const POINTS = read('fix_order_point_lifecycle.sql');
const NICE = read('add_nicepay_provider_support_20261016.sql');
const FULFILL = extractFn(read('fix_pg_order_refund_kst_dates_20261004.sql'), 'fulfill_order');
const EXPECTED = extractFn(ISSUE, '_order_expected_amount');
const GUARD = extractFn(NICE, 'orders_guard_status_transition');
const LEDGER_IDX = POINTS.slice(POINTS.indexOf('alter table point_transactions add column'), POINTS.indexOf('-- 1b)'));

const C = '00000000-0000-4000-8000-0000000000c1', C2 = '00000000-0000-4000-8000-0000000000c2';
const ACC1 = '00000000-0000-4000-8000-0000000000a1', P1 = '00000000-0000-4000-8000-0000000000b1';
const ACC2 = '00000000-0000-4000-8000-0000000000a2', P2 = '00000000-0000-4000-8000-0000000000b2';
let seq = 0; const uid = () => `00000000-0000-4000-9000-${String(++seq).padStart(12, '0')}`;

async function world() {
  const db = new PGlite();
  await db.exec(`
    create function my_account_id() returns uuid language sql stable as $$ select nullif(current_setting('app.account_id', true), '')::uuid $$;
    create table profiles(id uuid primary key, account_id uuid);
    create function my_profile_ids() returns setof uuid language sql stable as $$ select id from profiles where account_id = my_account_id() $$;
    create table products(id uuid primary key, center_id uuid, name text, price int, total_count int, unlimited_pass boolean default false, expiry_mode text, expiry_date date, expiry_days int,
      purchase_count_selectable boolean default false, rolling_month_cutoff_day int, rolling_month_allow_early_use boolean, coupon_eligible boolean default true);
    create table orders(id uuid primary key default gen_random_uuid(), profile_id uuid, center_id uuid, product_id uuid, product_name text, product_amount_snapshot int, amount int not null,
      status text not null default 'pending', verified boolean, member_coupon_id uuid, points_used int default 0, selected_count int, selected_day_of_week int, selected_start_time time,
      selected_size text, auto_book boolean, pay_method text default 'direct', paid_at timestamptz, payment_provider text, pg_tid text, pg_claim_id uuid, created_at timestamptz default now());
    create table memberships(id uuid primary key default gen_random_uuid(), profile_id uuid, center_id uuid, product_id uuid, product_name text, pass_type text, total_count int, remaining_count int,
      expires_at date, starts_at date, status text, bound_day_of_week int, bound_start_time time, selected_size text, auto_book_requested boolean);
    create table payments(id uuid primary key default gen_random_uuid(), center_id uuid, profile_id uuid, membership_id uuid, order_id uuid, sale_type text, revenue_category text,
      card_amount int, cash_amount int, transfer_amount int, point_amount int, direct_amount int, total_amount int, unpaid_amount int, paid_at timestamptz, status text, memo text);
    create table center_members(id uuid primary key default gen_random_uuid(), profile_id uuid, center_id uuid);
    create table coupons(id uuid primary key default gen_random_uuid(), center_id uuid, discount_type text, discount_value int, max_discount_amount int, minimum_order_amount int,
      applies_to text default 'all', valid_from timestamptz, valid_until timestamptz, status text default 'active');
    create table coupon_products(coupon_id uuid, product_id uuid);
    create table member_coupons(id uuid primary key default gen_random_uuid(), coupon_id uuid, center_member_id uuid, status text default 'available', used_at timestamptz, order_id uuid);
    create table point_transactions(id uuid primary key default gen_random_uuid(), profile_id uuid, center_id uuid, amount int not null, reason text, order_id uuid, created_at timestamptz default now());
    create function has_permission(uuid, text) returns boolean language sql as $$ select true $$;
    create function is_platform_admin() returns boolean language sql as $$ select false $$;
    create function ensure_center_member(uuid, uuid) returns void language sql as $$ select 1 $$;
    create function _order_auto_book(uuid, boolean) returns jsonb language sql as $$ select '{}'::jsonb $$;
    create function calc_rolling_month_dates(timestamptz, int) returns table(starts_at date, expires_at date) language sql as $$ select current_date, current_date + 30 $$;
    set search_path = public, pg_catalog;`);
  await db.exec(LEDGER_IDX);
  await db.exec(EXPECTED); await db.exec(FULFILL); await db.exec(GUARD);
  await db.exec(extractFn(POINTS, '_restore_order_points')); await db.exec(extractFn(POINTS, 'orders_restore_points_on_cancel')); await db.exec(extractFn(POINTS, 'use_points'));
  await db.exec(`
    create trigger orders_guard_status_transition before update of status on orders for each row execute function orders_guard_status_transition();
    create trigger orders_restore_points_on_cancel after update of status on orders for each row execute function orders_restore_points_on_cancel();
    insert into profiles values ('${P1}','${ACC1}'), ('${P2}','${ACC2}');
    insert into center_members(id, profile_id, center_id) values ('00000000-0000-4000-8000-0000000000d1','${P1}','${C}'), ('00000000-0000-4000-8000-0000000000d2','${P2}','${C}');`);
  return db;
}
const as = (db, acc) => db.query(`select set_config('app.account_id', $1, false)`, [acc]);
const addProduct = async (db, o = {}) => { const id = uid(); await db.query(`insert into products(id, center_id, name, price, total_count, unlimited_pass, expiry_mode, expiry_date, expiry_days, coupon_eligible) values ($1,$2,'상품',$3,$4,$5,$6,$7,$8,$9)`,
  [id, o.center ?? C, o.price ?? 100000, o.count ?? 10, o.unlimited ?? false, o.mode ?? null, o.expiryDate ?? null, o.days ?? null, o.coupon ?? true]); return id; };
const addOrder = async (db, pid, o = {}) => { const id = uid(); await db.query(`insert into orders(id, profile_id, center_id, product_id, product_name, product_amount_snapshot, amount, status, verified, member_coupon_id, points_used, pay_method)
  values ($1,$2,$3,$4,'상품',$5,$6,$7,$8,$9,$10,'direct')`, [id, o.profile ?? P1, o.center ?? C, pid, o.snapshot ?? 100000, o.amount ?? 100000, o.status ?? 'pending', o.verified ?? false, o.coupon ?? null, o.points ?? 0]); return id; };
const addCoupon = async (db, o = {}) => { const cid = uid(), mid = uid();
  await db.query(`insert into coupons(id, center_id, discount_type, discount_value, max_discount_amount, minimum_order_amount) values ($1,$2,$3,$4,null,null)`, [cid, o.center ?? C, o.type ?? 'fixed', o.value ?? 10000]);
  await db.query(`insert into member_coupons(id, coupon_id, center_member_id) values ($1,$2,$3)`, [mid, cid, o.cm ?? '00000000-0000-4000-8000-0000000000d1']); return mid; };
const fulfill = async (db, oid) => { try { const r = await db.query(`select fulfill_order($1) r`, [oid]); return { ok: true, ...r.rows[0].r }; } catch (e) { return { ok: false, msg: e.message }; } };
const n = async (db, sql, args = []) => (await db.query(sql, args)).rows[0].c;
const bal = (db) => n(db, `select coalesce(sum(amount),0)::int c from point_transactions where profile_id='${P1}' and center_id='${C}'`);
const grantPoints = (db, amt) => db.query(`insert into point_transactions(profile_id, center_id, amount, reason) values ($1,$2,$3,'수기 적립')`, [P1, C, amt]);

test('추출 검증: 설치된 함수는 저장소 SQL 본문이며 fulfill_order 는 주문 행 FOR UPDATE + done/cancelled 가드를 포함한다', () => {
  assert.match(FULFILL, /from orders where id = p_order_id for update;/);
  assert.match(FULFILL, /v_order\.status = 'done' then\s+return json_build_object\('already_done', true\)/);
  assert.match(FULFILL, /v_order\.status = 'cancelled' then\s+raise exception '취소된 주문은 발급할 수 없어요'/);
});

test('직접결제 정상 발급: 수강권 1개 + 결제 1건(금액 일치) + 주문 done + 횟수는 상품 정의값(주문 값 무시)', async () => {
  const db = await world(); const p = await addProduct(db, { count: 12 }); const o = await addOrder(db, p);
  const r = await fulfill(db, o); assert.equal(r.ok, true); assert.equal(r.already_done, false);
  assert.equal(await n(db, `select count(*)::int c from memberships`), 1);
  assert.equal(await n(db, `select remaining_count c from memberships`), 12);
  assert.equal(await n(db, `select count(*)::int c from payments where order_id=$1 and total_amount=100000 and direct_amount=100000`, [o]), 1);
  assert.equal((await db.query(`select status from orders where id=$1`, [o])).rows[0].status, 'done');
});

test('두 관리자의 이중 확정 / 재시도(직렬화된 순서): 두 번째 호출은 already_done 이며 수강권·결제가 늘지 않는다', async () => {
  const db = await world(); const p = await addProduct(db); const o = await addOrder(db, p);
  assert.equal((await fulfill(db, o)).already_done, false);
  for (let i = 0; i < 3; i++) assert.equal((await fulfill(db, o)).already_done, true);
  assert.equal(await n(db, `select count(*)::int c from memberships`), 1);
  assert.equal(await n(db, `select count(*)::int c from payments`), 1);
  assert.equal(await n(db, `select sum(total_amount)::int c from payments`), 100000);
});

test('금액 불일치 주문(조작/상품가 변경)은 발급 거절: 수강권·결제 0건, 주문은 pending 유지(롤백 가능)', async () => {
  const db = await world(); const p = await addProduct(db); const o = await addOrder(db, p, { amount: 1000 });
  const r = await fulfill(db, o); assert.equal(r.ok, false); assert.match(r.msg, /서버 계산 금액과 달라요/);
  assert.equal(await n(db, `select count(*)::int c from memberships`), 0); assert.equal(await n(db, `select count(*)::int c from payments`), 0);
  assert.equal((await db.query(`select status from orders where id=$1`, [o])).rows[0].status, 'pending');
});

test('주문 생성 후 상품 가격이 바뀌어도 발급 금액은 주문 snapshot 기준(매출 금액 변동 없음)', async () => {
  const db = await world(); const p = await addProduct(db, { price: 100000 }); const o = await addOrder(db, p, { snapshot: 100000, amount: 100000 });
  await db.query(`update products set price=150000 where id=$1`, [p]);
  assert.equal((await fulfill(db, o)).ok, true); assert.equal(await n(db, `select total_amount c from payments`), 100000);
});

test('취소 vs 확정 경합(직렬화된 양방향): 취소된 주문은 발급 불가, 발급된(done) 주문은 취소 불가 — 둘 중 하나만 성립', async () => {
  const a = await world(); const p = await addProduct(a);
  const o1 = await addOrder(a, p); await a.query(`update orders set status='cancelled' where id=$1`, [o1]);
  const r1 = await fulfill(a, o1); assert.equal(r1.ok, false); assert.match(r1.msg, /취소된 주문은 발급할 수 없어요/);
  assert.equal(await n(a, `select count(*)::int c from memberships`), 0);
  const o2 = await addOrder(a, p); assert.equal((await fulfill(a, o2)).ok, true);
  await assert.rejects(a.query(`update orders set status='cancelled' where id=$1`, [o2]), /이미 발급된 주문은 상태를 바꿀 수 없어요/);
  assert.equal(await n(a, `select count(*)::int c from memberships`), 1);
  await assert.rejects(a.query(`update orders set status='pending' where id=$1`, [o1]), /이미 취소된 주문은 다시 처리할 수 없어요/);
});

test('쿠폰 이중 사용: 같은 회원 쿠폰으로 만든 두 주문 중 첫 발급만 성공(쿠폰 used), 둘째는 거절되고 수강권·결제 증가 없음', async () => {
  const db = await world(); const p = await addProduct(db); const mc = await addCoupon(db, { value: 10000 });
  const o1 = await addOrder(db, p, { coupon: mc, amount: 90000 }), o2 = await addOrder(db, p, { coupon: mc, amount: 90000 });
  assert.equal((await fulfill(db, o1)).ok, true);
  assert.equal((await db.query(`select status, order_id from member_coupons where id=$1`, [mc])).rows[0].status, 'used');
  const r2 = await fulfill(db, o2); assert.equal(r2.ok, false); assert.match(r2.msg, /사용할 수 없는 쿠폰이에요/);
  assert.equal(await n(db, `select count(*)::int c from memberships`), 1); assert.equal(await n(db, `select count(*)::int c from payments`), 1);
  assert.equal(await n(db, `select total_amount c from payments`), 90000);
});

test('쿠폰 검증: 타 회원 쿠폰/타 센터 쿠폰/금액 불일치(할인 과다)는 거절', async () => {
  const db = await world(); const p = await addProduct(db);
  const other = await addCoupon(db, { cm: '00000000-0000-4000-8000-0000000000d2' });
  let r = await fulfill(db, await addOrder(db, p, { coupon: other, amount: 90000 })); assert.match(r.msg, /본인에게 지급된 쿠폰만/);
  const foreign = await addCoupon(db, { center: C2 });
  r = await fulfill(db, await addOrder(db, p, { coupon: foreign, amount: 90000 })); assert.match(r.msg, /이 센터에서 사용할 수 없는 쿠폰/);
  const mine = await addCoupon(db, { value: 10000 });
  r = await fulfill(db, await addOrder(db, p, { coupon: mine, amount: 50000 })); assert.match(r.msg, /서버 계산 금액과 달라요/);
  assert.equal(await n(db, `select count(*)::int c from memberships`), 0);
});

test('포인트: use_points 는 주문당 1회만 차감(재호출은 already_used), 잔액 부족 거절, 차감 내역 없는 points_used 주문은 발급 거절', async () => {
  const db = await world(); await grantPoints(db, 30000); const p = await addProduct(db);
  const o = await addOrder(db, p, { points: 20000, amount: 80000 });
  const noLedger = await fulfill(db, o); assert.equal(noLedger.ok, false); assert.match(noLedger.msg, /포인트 사용 내역이 확인되지 않아/);
  await as(db, ACC1);
  assert.equal((await db.query(`select use_points($1,$2,20000,$3) r`, [C, P1, o])).rows[0].r.used, 20000);
  for (let i = 0; i < 2; i++) assert.equal((await db.query(`select use_points($1,$2,20000,$3) r`, [C, P1, o])).rows[0].r.already_used, true);
  assert.equal(await bal(db), 10000);
  const o2 = await addOrder(db, p, { points: 20000, amount: 80000 });
  await assert.rejects(db.query(`select use_points($1,$2,20000,$3)`, [C, P1, o2]), /포인트가 부족해요/);
  assert.equal((await fulfill(db, o)).ok, true);
  assert.equal(await n(db, `select count(*)::int c from point_transactions where order_id=$1 and amount<0`, [o]), 1);
});

test('포인트 복원: 주문 취소 시 정확히 1회 복원(잔액 원복), 취소 후 재시도·재취소로 이중 복원 없음, 취소된 주문에는 포인트 재사용 불가', async () => {
  const db = await world(); await grantPoints(db, 30000); const p = await addProduct(db);
  const o = await addOrder(db, p, { points: 20000, amount: 80000 });
  await as(db, ACC1); await db.query(`select use_points($1,$2,20000,$3)`, [C, P1, o]); assert.equal(await bal(db), 10000);
  await db.query(`update orders set status='cancelled' where id=$1`, [o]); assert.equal(await bal(db), 30000);
  await db.query(`update orders set status='cancelled' where id=$1`, [o]);     // 같은 값 재설정(no-op)
  assert.equal(await bal(db), 30000);
  assert.equal(await n(db, `select count(*)::int c from point_transactions where order_id=$1`, [o]), 2);
  await assert.rejects(db.query(`select use_points($1,$2,20000,$3)`, [C, P1, o]), /결제 대기 중인 주문에만/);
  assert.equal(await n(db, `select count(*)::int c from point_transactions where order_id=$1 and reason='결제 시 사용' and amount<0`, [o]), 1);
});

test('주문↔수강권↔매출 연결: 발급 1건당 payments.order_id 로 정확히 1:1 연결되고 매출 합계 = 주문 금액 합계', async () => {
  const db = await world(); const p = await addProduct(db);
  const os = []; for (let i = 0; i < 3; i++) { const o = await addOrder(db, p, { amount: 100000 }); os.push(o); await fulfill(db, o); await fulfill(db, o); }
  assert.equal(await n(db, `select count(*)::int c from payments pm join memberships m on m.id=pm.membership_id join orders o on o.id=pm.order_id where o.status='done'`), 3);
  assert.equal(await n(db, `select count(distinct order_id)::int c from payments`), 3);
  assert.equal(await n(db, `select sum(total_amount)::int c from payments`), 300000);
});

test('[CHARACTERIZATION] 같은 회원·상품의 pending 주문 2건은 모두 발급 가능(중복 발급 방지 제약 없음) — 정책 판단 필요, 결함 단정 아님', async () => {
  const db = await world(); const p = await addProduct(db);
  const a = await addOrder(db, p), b = await addOrder(db, p);
  assert.equal((await fulfill(db, a)).ok, true); assert.equal((await fulfill(db, b)).ok, true);
  assert.equal(await n(db, `select count(*)::int c from memberships where profile_id=$1 and product_id=$2`, [P1, p]), 2);
});

test('[CHARACTERIZATION] payments.order_id 에는 유니크 제약이 없다 — 발급 함수 밖에서 같은 주문의 결제를 한 번 더 INSERT 하면 DB 가 막지 않는다(매출 중복 위험은 B-4 진단 쿼리 DI-07 로 탐지)', async () => {
  const db = await world(); const p = await addProduct(db); const o = await addOrder(db, p); await fulfill(db, o);
  await db.query(`insert into payments(center_id, profile_id, membership_id, order_id, total_amount, status) select center_id, profile_id, membership_id, order_id, total_amount, status from payments`);
  assert.equal(await n(db, `select count(*)::int c from payments where order_id=$1`, [o]), 2);   // 현재 설계상 허용됨(함수 경로는 주문 행 잠금+done 가드로만 보호)
});

test('[CHARACTERIZATION] fulfill_order 는 만료된 고정일 상품 주문도 이미 만료된 수강권으로 발급한다(상품 유효성 재검증 없음). fix_expired_fixed_date_products_20261031.sql 헤더가 "만료일 뒤 확정되는 기존 pending 주문의 발급이 막혀 결제만 되고 수강권이 안 생기는 사고 방지"를 위해 의도한 설계 — 결함 아님', async () => {
  const db = await world(); const p = await addProduct(db, { mode: 'date', expiryDate: '2020-01-01' }); const o = await addOrder(db, p);
  const r = await fulfill(db, o); assert.equal(r.ok, true);
  assert.equal(await n(db, `select (expires_at < current_date)::int c from memberships`), 1);
});
