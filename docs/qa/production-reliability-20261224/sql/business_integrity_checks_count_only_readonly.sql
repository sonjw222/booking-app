-- ============================================================
-- 예약·수강권·주문 데이터 정합성 점검 — COUNT 전용 읽기 전용 쿼리 (Production Reliability Sprint B-4, 2026-12-24)
-- 성격: SELECT 만. DDL/DML/함수 생성/세션 설정 변경 없음. 식별자(id)·이름·전화·이메일·금액 상세를 출력하지 않는다(건수만).
-- 실행 정책: 운영 실행은 사용자가 승인한 뒤 Supabase SQL Editor(읽기 전용 역할) 에서 1회. 결과가 0 이 아니어도 "자동 수정 금지" — 상세 확인은 별도 승인 후 *_detail_readonly_NEEDS_APPROVAL.sql 로.
-- 이 파일은 격리 DB(PGlite) 에서 tests/sql/business-integrity-diagnostics.test.mjs 가 "정상 데이터=0건 / 심은 이상치=검출" 을 검증한다. 운영에서는 아직 실행하지 않았다(NOT_MEASURED).
-- 합법 예외 요약(0 이 아니어도 결함이 아닐 수 있음 — 각 check 의 note):
--   · ADMIN_FREE 배치: 수강권 없음/차감 없음이 정상. · 수동 조정(set_membership_session_amounts 등)·만료 연장: 잔여 드리프트가 정상일 수 있음.
--   · 환불/양도 수강권: remaining 이 남아도 정상(status 로 구분). · 환불 결제행은 order_id 를 공유할 수 있음(sale_type='new' 만 본다).
-- 각 행: check_id, severity(예상 우선순위), bad_rows(건수), note.
-- ============================================================
select 'DI-01' as check_id, 'P0' as severity, count(*) as bad_rows, '정원 초과(confirmed > capacity) 수업 수. 정상=0. 예외 없음(관리자 정원 축소는 거부되도록 설계됨)' as note
from classes c
where (select count(*) from reservations r where r.class_id = c.id and r.status = 'confirmed') > c.capacity
union all
select 'DI-02', 'P0', count(*), '같은 (수업,회원) 활성 예약(confirmed/waitlisted) 중복 그룹 수. 정상=0(unique_active_reservation 이 있으면 항상 0)'
from (select class_id, profile_id from reservations where status in ('confirmed', 'waitlisted') group by class_id, profile_id having count(*) > 1) d
union all
select 'DI-03', 'P0', count(*), '잔여횟수 음수 수강권. 정상=0. 무제한(NULL)은 제외'
from memberships where remaining_count < 0
union all
select 'DI-04', 'P1', count(*), '유효 예약(confirmed) 인데 수강권 연결 없음/수강권 행 없음. 예외: reservation_type=ADMIN_FREE(무료 배치)는 수강권 없이 정상 → 제외'
from reservations r
where r.status = 'confirmed' and coalesce(r.reservation_type, 'MEMBER') <> 'ADMIN_FREE'
  and (r.membership_id is null or not exists (select 1 from memberships m where m.id = r.membership_id))
union all
select 'DI-05', 'P1', count(*), '한 주문(order_id)에 서로 다른 수강권이 2개 이상 연결된 결제(sale_type=new) 그룹 수. 정상=0'
from (select order_id from payments where order_id is not null and sale_type = 'new' group by order_id having count(distinct membership_id) > 1) d
union all
select 'DI-06a', 'P1', count(*), 'done 주문인데 sale_type=new 결제가 없음(발급은 됐는데 매출 누락 가능). 예외: 센터가 수기로 지운 결제/과거 마이그레이션 이전 주문'
from orders o where o.status = 'done' and not exists (select 1 from payments p where p.order_id = o.id and p.sale_type = 'new')
union all
select 'DI-06b', 'P1', count(*), 'pending/cancelled 주문에 sale_type=new 결제가 붙어 있음(미확정 주문의 매출). 정상=0'
from orders o where o.status in ('pending', 'cancelled') and exists (select 1 from payments p where p.order_id = o.id and p.sale_type = 'new')
union all
select 'DI-07', 'P0', count(*), '같은 주문의 sale_type=new·status=paid 결제가 2건 이상인 주문 수(매출 중복). payments.order_id 에 유니크 제약이 없어 DB 가 막지 않음. 정상=0'
from (select order_id from payments where order_id is not null and sale_type = 'new' and status = 'paid' group by order_id having count(*) > 1) d
union all
select 'DI-08a', 'P1', count(*), 'confirmed 인데 membership_consumed=false 이고 수강권 연결 있음(차감 없이 확정). 예외: ADMIN_FREE 제외. 레거시 행·대기 승급 이전 데이터 가능 — 취소 시 환급 부풀림 위험'
from reservations r
where r.status = 'confirmed' and r.membership_id is not null and coalesce(r.membership_consumed, false) = false and coalesce(r.reservation_type, 'MEMBER') <> 'ADMIN_FREE'
union all
select 'DI-08b', 'P1', count(*), 'waitlisted 인데 membership_consumed=true(대기인데 차감 표시). 정상=0'
from reservations r where r.status = 'waitlisted' and coalesce(r.membership_consumed, false) = true
union all
select 'DI-08c', 'P2', count(*), '횟수제 수강권 중 (total_count - remaining_count) 가 (confirmed·consumed 예약 수)보다 작음 = 차감된 흔적이 예약보다 적음(환급 과다 가능). 예외: 수동 조정/양도/횟수 추가 지급/환불 복구는 드리프트 정상 → 정보용'
from memberships m
where m.total_count is not null and m.remaining_count is not null and m.status = 'active'
  and (m.total_count - m.remaining_count) < (select count(*) from reservations r where r.membership_id = m.id and r.status = 'confirmed' and coalesce(r.membership_consumed, false))
union all
select 'DI-09a', 'P1', count(*), 'used 쿠폰인데 order_id 없음/주문이 done 아님. 예외: 수기 사용 처리 가능성'
from member_coupons mc where mc.status = 'used' and (mc.order_id is null or not exists (select 1 from orders o where o.id = mc.order_id and o.status = 'done'))
union all
select 'DI-09b', 'P0', count(*), '하나의 member_coupon 이 2개 이상 done 주문에 사용됨(쿠폰 이중 사용). 정상=0'
from (select member_coupon_id from orders where member_coupon_id is not null and status = 'done' group by member_coupon_id having count(*) > 1) d
union all
select 'DI-09c', 'P1', count(*), 'done 주문이 쿠폰을 참조하는데 해당 쿠폰이 used 가 아님(쿠폰 소진 누락)'
from orders o join member_coupons mc on mc.id = o.member_coupon_id where o.status = 'done' and mc.status <> 'used'
union all
select 'DI-10a', 'P1', count(*), '취소된 주문의 포인트 차감(reason=결제 시 사용, amount<0) 중 복원 행(reverses_id)이 없는 건수(포인트 미복원)'
from point_transactions d join orders o on o.id = d.order_id
where o.status = 'cancelled' and d.reason = '결제 시 사용' and d.amount < 0 and not exists (select 1 from point_transactions r where r.reverses_id = d.id)
union all
select 'DI-10b', 'P1', count(*), 'done 주문의 points_used 와 원장 차감 합계가 다름(포인트 정합). 예외: 포인트 통합(add_point_ledger_unification) 이전의 옛 주문'
from orders o
where o.status = 'done' and coalesce(o.points_used, 0) <> coalesce((select sum(-t.amount) from point_transactions t where t.order_id = o.id and t.reason = '결제 시 사용' and t.amount < 0), 0)
union all
select 'DI-10c', 'P0', count(*), '(회원,센터) 포인트 잔액이 음수인 쌍 수. 정상=0'
from (select profile_id, center_id from point_transactions group by profile_id, center_id having sum(amount) < 0) d
union all
select 'DI-11a', 'P0', count(*), '예약의 수업 센터 ≠ 수강권 센터(타 센터 수강권으로 예약). 정상=0'
from reservations r join classes c on c.id = r.class_id join memberships m on m.id = r.membership_id where c.center_id is distinct from m.center_id
union all
select 'DI-11b', 'P1', count(*), '결제의 센터 ≠ 연결된 수강권의 센터. 정상=0'
from payments p join memberships m on m.id = p.membership_id where p.center_id is distinct from m.center_id
union all
select 'DI-11c', 'P1', count(*), '주문의 센터 ≠ 상품의 센터. 정상=0'
from orders o join products pr on pr.id = o.product_id where o.center_id is distinct from pr.center_id
union all
select 'DI-12', 'P2', count(*), '대기 순번 이상: waitlisted 인데 waitlist_order NULL, 또는 confirmed 인데 waitlist_order 가 남아 있음'
from reservations r where (r.status = 'waitlisted' and r.waitlist_order is null) or (r.status = 'confirmed' and r.waitlist_order is not null)
order by 1;
