-- fix_payments_order_new_paid_unique_20261228_proposed.sql  (제안 — 운영 미적용, 승인 후에만 적용)
-- 목적: 같은 주문(order_id)에 신규 매출 결제(sale_type='new', status='paid')가 2건 이상 생기는 것을 DB 가 막는다(방어 심층화).
-- 근거: tests/real-concurrency S9 — 함수(fulfill_order) 경로는 주문 행 잠금 + done 가드로 안전(S5/S6 위반 0)하지만,
--       payments.order_id 에 유니크가 없어 함수 밖 INSERT(수기 등록·향후 경로)가 동시에 들어오면 중복 행이 실제로 생긴다(30/30 재현).
-- 범위: 부분 유니크 인덱스 1개. 환불 행(sale_type<>'new')·order_id NULL 수기 결제는 영향 없음. 데이터/함수/정책 변경 없음.
-- 주의: 운영에 이미 중복(precheck 결과 > 0)이 있으면 인덱스 생성이 실패한다 → 먼저 정리 방안을 별도 승인받는다(자동 삭제 금지).
--       테이블이 크면 SQL Editor 트랜잭션 밖에서 `create unique index concurrently` 로 바꿔 실행(이 파일은 단순 형태).
-- ── PRECHECK (읽기 전용, 0 이어야 함) ──
--   select count(*) as dup_orders from (select order_id from payments
--     where order_id is not null and sale_type = 'new' and status = 'paid' group by order_id having count(*) > 1) d;
-- ── APPLY ──
create unique index if not exists uq_payments_order_new_paid
  on public.payments (order_id)
  where order_id is not null and sale_type = 'new' and status = 'paid';
-- ── VERIFY (읽기 전용) ──
--   select indexdef from pg_indexes where schemaname='public' and indexname='uq_payments_order_new_paid';   -- 1행, WHERE 절 포함
--   select count(*) from (select order_id from payments where order_id is not null and sale_type='new' and status='paid' group by order_id having count(*)>1) d;  -- 0
-- ── ROLLBACK ── (조건: 정상 결제 흐름이 이 인덱스 때문에 거절되는 사례가 보고될 때)
--   drop index if exists public.uq_payments_order_new_paid;
