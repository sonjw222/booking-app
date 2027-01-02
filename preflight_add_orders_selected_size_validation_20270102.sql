-- PRECHECK (읽기 전용, 적용 직전 재실행). 운영 project ref 를 확인한 연결에서만.
begin read only;
-- P1) 이미 적용됐는지(기대: 트리거 0, 함수 0) — 운영은 2027-01-02 기준 미적용으로 전달받음
select (select count(*) from pg_trigger where tgname='orders_validate_selected_size' and not tgisinternal) as trg,
       (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='orders_validate_selected_size') as fn;
-- P2) 선행 객체(기대 1/1/1)
select (select count(*) from information_schema.columns where table_schema='public' and table_name='products' and column_name='sizes') as products_sizes,
       (select count(*) from information_schema.columns where table_schema='public' and table_name='orders' and column_name='selected_size') as orders_selected_size,
       (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='create_order_secure') as create_order_secure;
-- P2b) 드리프트 가드와 같은 조건(기대 t). f 이면 create_order_secure 가 2027-01-02 운영 조회 시점과 다르니 적용 전 검토
select exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='create_order_secure' and md5(p.prosrc)='3abc04d97fca19a803f054587b68526c') as create_order_secure_matches_2027_01_02;
-- P3) 기존 orders 트리거 목록(이름만) — 새 트리거와 BEFORE INSERT 순서 확인용(알파벳 순 실행: ..._snapshot → ..._validate)
select tgname from pg_trigger where tgrelid='public.orders'::regclass and not tgisinternal order by tgname;
-- P4) products.sizes 의 NULL/공백 원소 보유 상품 수(이전 제안의 우회 결함이 실제 데이터에서 발현 가능했는지)
select count(*) as products_with_blank_or_null_size_elems from public.products p
 where exists (select 1 from unnest(coalesce(p.sizes,'{}')) s where nullif(btrim(coalesce(s,'')),'') is null) and cardinality(p.sizes) > 0;
-- P5) 최근 90일 주문 중 새 규칙으로 거절될 건수(기대 0; 0 이 아니면 어떤 경로가 어긋난 주문을 만들었는지 먼저 확인)
with v as (
  select o.id, nullif(btrim(coalesce(o.selected_size,'')),'') as sz,
         (select coalesce(array_agg(btrim(s)), '{}') from unnest(coalesce(p.sizes,'{}')) s where nullif(btrim(coalesce(s,'')),'') is not null) as valid
    from public.orders o join public.products p on p.id = o.product_id
   where o.created_at > now() - interval '90 days')
select count(*) filter (where cardinality(valid) > 0 and sz is null) as size_required_but_missing,
       count(*) filter (where cardinality(valid) > 0 and sz is not null and not (sz = any(valid))) as size_not_in_product,
       count(*) filter (where cardinality(valid) = 0 and sz is not null) as size_on_sizeless_product,
       count(*) as total_checked
  from v;
-- P6) 저장된 값에 앞뒤 공백이 있는 기존 주문 수(참고: 기존 행은 수정하지 않음)
select count(*) as orders_with_untrimmed_size from public.orders where selected_size is not null and selected_size <> btrim(selected_size);
rollback;
