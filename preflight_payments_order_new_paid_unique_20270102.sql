-- PRECHECK (읽기 전용) — uq_payments_order_new_paid 적용 전. 실제 적용 직전에 반드시 다시 실행한다.
-- 운영 프로젝트 ref 를 확인한 연결에서만 실행(행 개수로 운영 여부를 판정하지 않는다).
begin read only;
-- P1) 중복 그룹(기대 0). 0 이 아니면 적용 금지 — 자동 삭제하지 말고 별도 승인.
select count(*) as dup_groups from (
  select order_id from public.payments
   where order_id is not null and sale_type = 'new' and status = 'paid'
   group by order_id having count(*) > 1) d;
-- P2) 같은 정의/이름의 기존 인덱스(정의까지 본다: 이름만 같다고 올바른 정의가 아니다). 기대: 0행, 또는 1행이며 WHERE 절이 아래와 정확히 같음
select i.indexname, i.indexdef, x.indisunique, x.indisvalid, x.indisready
  from pg_indexes i
  join pg_class c on c.relname = i.indexname
  join pg_namespace n on n.oid = c.relnamespace and n.nspname = i.schemaname
  join pg_index x on x.indexrelid = c.oid
 where i.schemaname = 'public' and i.tablename = 'payments'
   and (i.indexname = 'uq_payments_order_new_paid' or (x.indisunique and i.indexdef ilike '%(order_id)%'));
-- P3) 기대 정의(참고): CREATE UNIQUE INDEX uq_payments_order_new_paid ON public.payments USING btree (order_id) WHERE ((order_id IS NOT NULL) AND (sale_type = 'new'::text) AND (status = 'paid'::text))
-- P4) 규모(인덱스 생성 시간/잠금 가늠)와 status/sale_type 분포
select count(*) as payments_rows, pg_size_pretty(pg_total_relation_size('public.payments')) as total_size from public.payments;
select sale_type, status, count(*) filter (where order_id is not null) as with_order, count(*) as total from public.payments group by 1,2 order by 1,2;
-- P5) 한 주문에 새 결제 외 행이 있는 패턴(환불/서비스 등은 부분 조건 밖이라 영향 없음 — 참고 집계)
select count(*) as orders_with_multiple_payment_rows from (
  select order_id from public.payments where order_id is not null group by order_id having count(*) > 1) d;
-- P6) 최근 1시간 신규 주문 결제 유입(적용 중 신규 중복 가능성 가늠)
select count(*) as new_paid_last_hour from public.payments where sale_type='new' and status='paid' and paid_at > now() - interval '1 hour';
rollback;
