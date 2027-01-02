-- ============================================================
-- 주문 생성 시 "선택 사이즈" 서버 검증 v2 (2027-01-02) — 제안(PROPOSED)·운영/공유 DEV 미실행.
-- 이전 제안(add_orders_selected_size_validation_20261109_proposed.sql)은 **재실행하지 않는다**(아래 결함 2개를 고친 새 파일).
--   결함 1) products.sizes 배열에 NULL 원소가 있으면 `v = any(sizes)` 가 NULL 이 되어 `not (...)` 검사가 통과 — 잘못된 사이즈가 우회됨.
--   결함 2) 검증은 trim 값으로 하고 저장은 원본(앞뒤 공백 포함)이라 ' M ' 이 그대로 주문/수강권에 들어감.
-- 동작(BEFORE INSERT ON orders, 새 함수 1개 + 새 트리거 1개; 기존 행·정책·다른 트리거 불변):
--   유효 사이즈 목록 = products.sizes 에서 NULL/공백-only 원소를 제외하고 trim 한 값.
--   목록이 비어 있지 않으면 selected_size(trim) 는 필수이고 목록 중 하나(정확히 일치)여야 한다. 목록이 비면 selected_size 는 NULL/공백이어야 한다.
--   통과 시 NEW.selected_size 를 trim 값(빈 값이면 NULL)으로 정규화한다.
--   서버 함수 create_order_secure(auth.uid 있음)와 클라이언트 직접 INSERT 모두 적용. auth.uid 가 없는 service_role/cron 경로도 같은 규칙(형제 트리거 orders_require_schedule_selection 과 동일하게 게이트 없음).
--   상품 행을 FOR SHARE 로 읽어, 주문 INSERT 트랜잭션이 끝나기 전에 같은 상품의 sizes 가 바뀌는 경합(검증~삽입 사이)을 막는다(상품 수정이 주문 INSERT 1건 시간만큼 대기).
-- 적용 전: preflight_add_orders_selected_size_validation_20270102.sql (기존 주문 중 어긋난 건수 — 기존 행은 건드리지 않음)
-- 확인: verify_add_orders_selected_size_validation_20270102.sql / 되돌리기: rollback_add_orders_selected_size_validation_20270102.sql
-- ⚠ Claude Code 세션에서 운영/공유 DEV 에 실행되지 않았다.
-- ============================================================
BEGIN;

do $$
begin
  if to_regclass('public.orders') is null or to_regclass('public.products') is null then
    raise exception '주문 사이즈 검증: orders/products 테이블이 없습니다 — 중단';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='products' and column_name='sizes' and data_type='ARRAY') then
    raise exception '주문 사이즈 검증: products.sizes(text[]) 가 없습니다 — 중단';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='orders' and column_name='selected_size' and data_type='text') then
    raise exception '주문 사이즈 검증: orders.selected_size(text) 가 없습니다 — 중단';
  end if;
  -- 드리프트 가드: 2027-01-02 운영 읽기 전용 조회 기준. 서버 경로 create_order_secure 본문(md5)이 달라졌으면 중단하고 검토한다.
  -- (이 SQL 은 그 함수를 수정하지 않지만, 트리거가 '선택 사이즈를 그대로 INSERT 하는' 현재 동작을 전제로 한다.)
  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname='public' and p.proname='create_order_secure'
       and pg_get_function_identity_arguments(p.oid) = 'p_product_id uuid, p_pay_method text, p_selected_size text, p_point_used integer, p_auto_book boolean, p_provider text'
       and md5(p.prosrc) = '3abc04d97fca19a803f054587b68526c') then
    raise exception '중단(드리프트): create_order_secure 정의가 2027-01-02 운영 조회 시점과 다릅니다 — 검토 후 진행';
  end if;
end $$;

create or replace function public.orders_validate_selected_size()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_sizes text[];
  v_valid text[];
  v_size  text := nullif(btrim(coalesce(new.selected_size, '')), '');
begin
  if new.product_id is null then
    new.selected_size := v_size;
    if v_size is not null then raise exception '이 상품은 사이즈를 선택할 수 없어요'; end if;
    return new;
  end if;
  select p.sizes into v_sizes from public.products p where p.id = new.product_id for share;
  if not found then
    return new;                                 -- 없는 상품은 FK/다른 트리거가 처리
  end if;
  -- NULL/공백 원소를 제거하고 trim: NULL 이 섞여도 비교가 NULL 이 되지 않는다.
  select coalesce(array_agg(btrim(s)), '{}') into v_valid
    from unnest(coalesce(v_sizes, '{}')) as s
   where nullif(btrim(coalesce(s, '')), '') is not null;

  if cardinality(v_valid) > 0 then
    if v_size is null then
      raise exception '사이즈를 선택해주세요';
    end if;
    if not exists (select 1 from unnest(v_valid) as s where s = v_size) then   -- exists 는 NULL 3값 논리를 타지 않는다
      raise exception '선택할 수 없는 사이즈예요(%)', left(v_size, 40);
    end if;
  elsif v_size is not null then
    raise exception '이 상품은 사이즈를 선택할 수 없어요';
  end if;
  new.selected_size := v_size;                  -- 정규화(trim, 빈 값 → NULL)
  return new;
end;
$$;
revoke all on function public.orders_validate_selected_size() from public, anon, authenticated;

drop trigger if exists orders_validate_selected_size on public.orders;
create trigger orders_validate_selected_size
  before insert on public.orders
  for each row execute function public.orders_validate_selected_size();

COMMIT;
