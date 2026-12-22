-- ============================================================
-- [읽기 전용 · 실행 승인 필요] 구독 RPC 게이트 적용 전 검사 (P6) — 시스템 카탈로그·구독 상태 개수 조회만. 데이터·권한을 바꾸지 않는다. 쿼리를 하나씩 따로 실행.
-- 판정: P6a 의 정의가 저장소 원본(add_owner_center_subscription_actions.sql)과 같은지(공백 차이 제외) 사람이 대조 — 다르면 중단하고 운영 본문 기준으로 SQL 을 다시 쓴다.
-- ============================================================

-- P6a. 두 RPC 의 운영 정의·소유자·실행권한·search_path
select p.oid::regprocedure::text as signature, pg_get_userbyid(p.proowner) as owner, p.prosecdef as security_definer, p.proconfig, p.proacl::text as acl, pg_get_functiondef(p.oid) as definition
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('center_change_own_subscription_plan', 'center_cancel_own_subscription') order by 1;

-- P6b. 구독 상태 분포(개수만) / 심사 센터 수 — 게이트 영향 범위
select status, count(*) as centers, count(*) filter (where billing_review_override) as review_override_centers from public.center_subscriptions group by status order by 2 desc;

-- P6c. 플랜 카탈로그(이름·월 요금·제한만; 센터·회원 정보 없음) — 플랜 변경으로 제한/요금이 달라질 수 있는 범위
select id, name, monthly_price, max_rooms, max_staff, max_members, max_products, is_active, is_default from public.subscription_plans order by monthly_price, name;

-- P6d. center_subscriptions 의 트리거·정책(RPC 외의 변경 경로 확인)
select 'trigger' as kind, tgname as name, pg_get_triggerdef(oid) as definition from pg_trigger where tgrelid = to_regclass('public.center_subscriptions') and not tgisinternal
union all
select 'policy', policyname, cmd || ' / ' || coalesce(qual, '(조건 없음)') from pg_policies where schemaname = 'public' and tablename = 'center_subscriptions'
order by 1, 2;

-- P6e. 이 RPC 를 본문에서 호출하는 다른 함수(영향 범위) — 정의 본문을 읽지 않고 이름만 표시
select p.oid::regprocedure::text as caller from pg_proc p
 where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.proname not in ('center_change_own_subscription_plan', 'center_cancel_own_subscription')
   and (p.prosrc like '%center_change_own_subscription_plan%' or p.prosrc like '%center_cancel_own_subscription%');
