-- ============================================================
-- [초안·미적용·승인 필요] _is_owner_of_center 의 search_path 고정 (2026-12-22, 운영 P3 정의 기준)
-- 변경: 본문 테이블을 public. 으로 한정 + set search_path = public. SECURITY INVOKER·STABLE·시그니처·소유자·권한은 그대로(RLS 의미 불변).
-- SECURITY DEFINER 로 바꾸지 않는다(manager_centers RLS 를 우회하게 되어 정책 의미가 달라짐).
-- 선행: .precheck(P3) 의 운영 본문이 아래 "기존 본문"과 같은지 확인. 다르면 중단.
-- ============================================================
begin;
do $$
begin
    if to_regprocedure('public._is_owner_of_center(uuid)') is null then raise exception '_is_owner_of_center 없음 — 중단'; end if;
    if (select prosecdef or proconfig is not null from pg_proc where oid = to_regprocedure('public._is_owner_of_center(uuid)')) then
        raise exception '이미 SECURITY DEFINER 이거나 SET 이 있어요 — 예상과 다름, 중단'; end if;
end $$;

create or replace function public._is_owner_of_center(p_center_id uuid)
returns boolean language sql stable
set search_path = public
as $$
    select exists (
        select 1 from public.manager_centers mc join public.center_roles cr on cr.id = mc.role_id
        where mc.center_id = p_center_id and mc.account_id = public.my_account_id() and cr.is_owner and mc.status = 'active'
    )
$$;
commit;
-- 롤백(원본 복원): create or replace function public._is_owner_of_center(p_center_id uuid) returns boolean language sql stable as $$
--   select exists (select 1 from manager_centers mc join center_roles cr on cr.id = mc.role_id where mc.center_id = p_center_id and mc.account_id = my_account_id() and cr.is_owner and mc.status='active') $$;
--   alter function public._is_owner_of_center(uuid) reset search_path;   -- (위 create or replace 가 SET 을 지우므로 보통 불필요)
