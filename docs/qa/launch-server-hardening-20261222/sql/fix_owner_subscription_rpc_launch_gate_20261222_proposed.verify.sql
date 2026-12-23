-- ============================================================
-- [읽기 전용] 구독 RPC 게이트 적용 후 확인 — 모든 행의 ok 가 true 여야 한다. 한 번에 실행.
-- ============================================================
select check_name, ok, detail from (
  select 1 as ord, 'both_functions_exist_single_signature' as check_name,
         (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('center_change_own_subscription_plan', 'center_cancel_own_subscription')) = 2 as ok, '' as detail
  union all
  select 2, 'gate_present_in_both',
         (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('center_change_own_subscription_plan', 'center_cancel_own_subscription')
             and pg_get_functiondef(p.oid) like '%is_platform_admin%' and pg_get_functiondef(p.oid) like '%billing_review_override%' and pg_get_functiondef(p.oid) like '%42501%') = 2, ''
  union all
  select 3, 'security_definer_with_search_path_public',
         (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('center_change_own_subscription_plan', 'center_cancel_own_subscription') and p.prosecdef and p.proconfig @> array['search_path=public']) = 2,
         (select string_agg(p.proname || ': ' || coalesce(array_to_string(p.proconfig, ';'), '(없음)'), ' | ') from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('center_change_own_subscription_plan', 'center_cancel_own_subscription'))
  union all
  select 4, 'owner_check_still_first', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('center_change_own_subscription_plan', 'center_cancel_own_subscription')
             and position('_is_owner_of_center' in pg_get_functiondef(p.oid)) > 0 and position('_is_owner_of_center' in pg_get_functiondef(p.oid)) < position('is_platform_admin' in pg_get_functiondef(p.oid))) = 2, ''
  union all
  select 5, 'execute_acl_unchanged_vs_before(P6a 값과 직접 대조)', true, (select string_agg(p.proname || ' acl=' || coalesce(p.proacl::text, '(기본)'), ' | ') from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('center_change_own_subscription_plan', 'center_cancel_own_subscription'))
) q order by ord;
