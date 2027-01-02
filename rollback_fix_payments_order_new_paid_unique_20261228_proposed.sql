-- 롤백: fix_payments_order_new_paid_unique_20261228_proposed.sql 이 만든 인덱스만 제거(데이터 영향 없음).
drop index if exists public.uq_payments_order_new_paid;
