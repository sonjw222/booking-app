-- [대안(ALT)] CONCURRENTLY 로 만든 인덱스/INVALID 잔해 제거용.
-- ROLLBACK — 조건: (a) 정상 결제 흐름이 이 인덱스 때문에 23505 로 거절된다는 보고, (b) verify V2 의 indisvalid=f 잔해. 데이터 영향 없음(인덱스만 제거).
-- 트랜잭션 없이 단독 실행(CONCURRENTLY).
drop index concurrently if exists public.uq_payments_order_new_paid;
