-- VERIFY (읽기 전용) — 적용 후
begin read only;
-- V1) 정의 확인(기대 1행, WHERE 절이 preflight P3 와 같음)
select indexdef from pg_indexes where schemaname='public' and indexname='uq_payments_order_new_paid';
-- V2) 유효성(기대 indisunique=t, indisvalid=t, indisready=t). indisvalid=f 면 생성 실패 잔해 → rollback 파일로 제거 후 재시도
select x.indisunique, x.indisvalid, x.indisready
  from pg_index x join pg_class c on c.oid = x.indexrelid where c.relname = 'uq_payments_order_new_paid';
-- V3) 중복 그룹(기대 0)
select count(*) as dup_groups from (select order_id from public.payments where order_id is not null and sale_type='new' and status='paid' group by order_id having count(*)>1) d;
-- V4) 기존 정상 흐름 영향 없음 확인: 직전 1시간 신규 결제 건수가 0 이 아니면 그 기간 정상 INSERT 가 계속 들어온 것(적용 후 앱 주문 결제 1건을 관찰)
select count(*) as new_paid_last_hour from public.payments where sale_type='new' and status='paid' and paid_at > now() - interval '1 hour';
rollback;
