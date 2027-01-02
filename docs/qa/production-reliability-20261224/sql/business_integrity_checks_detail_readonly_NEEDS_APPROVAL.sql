-- ============================================================
-- [상세 확인용 — 운영 실행 금지, 사용자 승인 후에만] 정합성 이상 행 식별자 조회 (Production Reliability Sprint B-4, 2026-12-24)
-- SELECT 만. count 전용 파일(business_integrity_checks_count_only_readonly.sql)에서 0 이 아닌 check 가 나왔을 때만, 승인 하에 해당 check 하나만 골라 실행한다.
-- 출력은 내부 UUID(행 식별자)만 — 이름·전화·이메일·금액 상세 컬럼은 일부러 뺐다. 결과를 채팅/문서/PR 에 붙이지 말 것(식별자 포함). 행당 최대 20건.
-- 자동 수정 금지: 수정 SQL 은 별도 draft 파일(docs/qa/production-reliability-20261224/sql/DRAFT_NOT_APPLIED/)로만 작성하며 승인 전 실행하지 않는다.
-- ============================================================
-- DI-01 정원 초과 수업
select c.id as class_id, c.capacity, (select count(*) from reservations r where r.class_id = c.id and r.status = 'confirmed') as confirmed
from classes c where (select count(*) from reservations r where r.class_id = c.id and r.status = 'confirmed') > c.capacity limit 20;
-- DI-02 활성 예약 중복
select class_id, profile_id, count(*) from reservations where status in ('confirmed', 'waitlisted') group by class_id, profile_id having count(*) > 1 limit 20;
-- DI-03 음수 잔여
select id as membership_id, remaining_count from memberships where remaining_count < 0 limit 20;
-- DI-04 수강권 없는 유효 예약(ADMIN_FREE 제외)
select r.id as reservation_id, r.class_id from reservations r
where r.status = 'confirmed' and coalesce(r.reservation_type, 'MEMBER') <> 'ADMIN_FREE' and (r.membership_id is null or not exists (select 1 from memberships m where m.id = r.membership_id)) limit 20;
-- DI-05 / DI-07 주문당 수강권·결제 중복
select order_id, count(distinct membership_id) as memberships, count(*) as payments from payments where order_id is not null and sale_type = 'new' group by order_id having count(distinct membership_id) > 1 or count(*) filter (where status = 'paid') > 1 limit 20;
-- DI-06 done 주문 매출 누락 / 미확정 주문 매출
select o.id as order_id, o.status from orders o
where (o.status = 'done' and not exists (select 1 from payments p where p.order_id = o.id and p.sale_type = 'new')) or (o.status in ('pending', 'cancelled') and exists (select 1 from payments p where p.order_id = o.id and p.sale_type = 'new')) limit 20;
-- DI-08 확정/대기 차감 표시 모순
select r.id as reservation_id, r.status, r.membership_consumed from reservations r
where (r.status = 'confirmed' and r.membership_id is not null and coalesce(r.membership_consumed, false) = false and coalesce(r.reservation_type, 'MEMBER') <> 'ADMIN_FREE') or (r.status = 'waitlisted' and coalesce(r.membership_consumed, false)) limit 20;
-- DI-09 쿠폰 이중 사용
select member_coupon_id, count(*) from orders where member_coupon_id is not null and status = 'done' group by member_coupon_id having count(*) > 1 limit 20;
-- DI-10 포인트 미복원/잔액 음수
select d.order_id, d.id as debit_tx_id from point_transactions d join orders o on o.id = d.order_id
where o.status = 'cancelled' and d.reason = '결제 시 사용' and d.amount < 0 and not exists (select 1 from point_transactions r where r.reverses_id = d.id) limit 20;
select profile_id, center_id from point_transactions group by profile_id, center_id having sum(amount) < 0 limit 20;
-- DI-11 타 센터 연결
select r.id as reservation_id from reservations r join classes c on c.id = r.class_id join memberships m on m.id = r.membership_id where c.center_id is distinct from m.center_id limit 20;
select p.id as payment_id from payments p join memberships m on m.id = p.membership_id where p.center_id is distinct from m.center_id limit 20;
select o.id as order_id from orders o join products pr on pr.id = o.product_id where o.center_id is distinct from pr.center_id limit 20;
