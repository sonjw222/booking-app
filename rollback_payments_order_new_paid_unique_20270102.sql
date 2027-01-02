-- ROLLBACK(기본) — 조건: 정상 결제 흐름이 이 인덱스 때문에 23505 로 거절된다는 보고. 데이터 영향 없음(인덱스만 제거).
begin;
set local lock_timeout = '3s';
drop index if exists public.uq_payments_order_new_paid;
commit;
