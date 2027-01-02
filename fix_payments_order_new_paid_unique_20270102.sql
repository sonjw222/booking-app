-- 적용(기본) — 같은 주문(order_id)에 신규 매출 결제(sale_type='new', status='paid')가 2건 이상 생기지 않게 DB 가 막는다(방어 심층화). 제안·운영 미적용.
-- 단일 트랜잭션. 운영 규모(2027-01-02 조회: payments 20행, 696 kB)에서 일반 CREATE UNIQUE INDEX 는 밀리초 단위이고 실패 시 INVALID 잔해 없이 전체 롤백된다.
-- 잠금: 생성 중 payments 쓰기가 잠시 대기(SHARE 잠금). lock_timeout 3s — 긴 트랜잭션 뒤에 줄서서 다른 쓰기를 막지 않도록, 못 얻으면 실패(재시도).
-- 데이터는 절대 삭제·병합·수정하지 않는다. 중복이 있으면 그룹 수만 알리고 중단한다.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

do $$
declare v_def text; v_dups int;
begin
  if to_regclass('public.payments') is null then raise exception '중단: public.payments 없음'; end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='payments' and column_name='order_id' and data_type='uuid')
     or not exists (select 1 from information_schema.columns where table_schema='public' and table_name='payments' and column_name='sale_type')
     or not exists (select 1 from information_schema.columns where table_schema='public' and table_name='payments' and column_name='status') then
    raise exception '중단(드리프트): payments.order_id(uuid)/sale_type/status 정의가 기대와 다름';
  end if;
  -- 같은 이름의 기존 인덱스가 있으면 정의가 정확히 같을 때만 통과(이름만 보고 판단하지 않는다), 유효하지 않으면 중단
  select pg_get_indexdef(c.oid) into v_def from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='uq_payments_order_new_paid';
  if v_def is not null then
    if v_def <> 'CREATE UNIQUE INDEX uq_payments_order_new_paid ON public.payments USING btree (order_id) WHERE ((order_id IS NOT NULL) AND (sale_type = ''new''::text) AND (status = ''paid''::text))' then
      raise exception '중단(드리프트): 같은 이름의 인덱스가 다른 정의로 이미 있음 — %', v_def;
    end if;
    if exists (select 1 from pg_index x join pg_class c on c.oid=x.indexrelid where c.relname='uq_payments_order_new_paid' and not x.indisvalid) then
      raise exception '중단: 같은 이름의 INVALID 인덱스 잔해가 있음 — rollback 파일로 제거 후 재시도';
    end if;
  end if;
  -- 중복 그룹이 있으면 자동 정리하지 않고 중단(원인 분석 후 사람이 결정)
  select count(*) into v_dups from (select order_id from public.payments where order_id is not null and sale_type='new' and status='paid' group by order_id having count(*)>1) d;
  if v_dups > 0 then raise exception '중단: 같은 주문에 new/paid 결제가 2건 이상인 그룹 %개 — 삭제/병합하지 말고 원인 분석(preflight P1)', v_dups; end if;
end $$;

create unique index if not exists uq_payments_order_new_paid
  on public.payments (order_id)
  where order_id is not null and sale_type = 'new' and status = 'paid';

-- 같은 트랜잭션 사후 검증: 실패하면 전체 롤백
do $$
begin
  if not exists (select 1 from pg_index x join pg_class c on c.oid=x.indexrelid where c.relname='uq_payments_order_new_paid' and x.indisunique and x.indisvalid and x.indisready) then
    raise exception '검증 실패: uq_payments_order_new_paid 가 유효한 유니크 인덱스가 아님';
  end if;
end $$;
commit;
