-- [대안(ALT)] 테이블이 커져 잠금이 부담스러울 때만 사용. 기본 적용 파일은 fix_payments_order_new_paid_unique_20270102.sql(트랜잭션·가드 포함).
-- 적용 — 같은 주문(order_id)에 신규 매출 결제(sale_type='new', status='paid')가 2건 이상 생기지 않게 DB 가 막는다(방어 심층화). 제안·운영 미적용.
-- 실행 방법: **트랜잭션 없이 단독 실행**(Supabase SQL Editor 의 "Run" 이 단일 문장이면 자동 트랜잭션 밖). CONCURRENTLY 는 트랜잭션 블록 안에서 실행할 수 없다.
--   · 쓰기를 막지 않는다(ACCESS EXCLUSIVE 잠금 없음). 실행 중 같은 주문 중복이 새로 생기면 생성이 실패하고 INVALID 인덱스가 남는다 → verify 의 V2 로 확인하고 drop 후 재시도.
-- 영향 범위: 정상 흐름은 주문 1건당 'new'+'paid' 결제 1건만 만든다(fulfill_order / confirm_real_payment / 직접결제 확정; 환불은 sale_type='refund', 수기 등록은 order_id NULL,
--   미수금 수납은 'unpaid_pay', 서비스 지급은 'service'). status/sale_type/order_id 를 'new'/'paid' 로 되돌리는 UPDATE 경로는 없다(저장소 SQL 전수 확인).
--   → 이 제약에 걸리는 것은 동일 주문의 2번째 신규 결제 INSERT 뿐이며 그 경우 23505 로 거절된다(이중 결제 방지가 목적).
create unique index concurrently if not exists uq_payments_order_new_paid
  on public.payments (order_id)
  where order_id is not null and sale_type = 'new' and status = 'paid';
