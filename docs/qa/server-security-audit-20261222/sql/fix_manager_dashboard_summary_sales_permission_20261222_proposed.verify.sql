-- 읽기 전용 Verify — 적용 후
select 'checks_pass_sales_view' as check_name, pg_get_functiondef(to_regprocedure('public.manager_dashboard_summary(uuid, date, date)')) ~ 'has_permission\(p_center_id, ''pass.sales.view''\)' as ok
union all select 'platform_admin_still_allowed', pg_get_functiondef(to_regprocedure('public.manager_dashboard_summary(uuid, date, date)')) ~ 'is_platform_admin\(\)'
union all select 'search_path_pinned', exists (select 1 from pg_proc p, unnest(p.proconfig) c where p.oid = to_regprocedure('public.manager_dashboard_summary(uuid, date, date)') and c like 'search_path=%')
union all select 'still_security_definer', (select prosecdef from pg_proc where oid = to_regprocedure('public.manager_dashboard_summary(uuid, date, date)'))
union all select 'anon_cannot_execute', not has_function_privilege('anon', to_regprocedure('public.manager_dashboard_summary(uuid, date, date)'), 'EXECUTE')
union all select 'authenticated_can_execute', has_function_privilege('authenticated', to_regprocedure('public.manager_dashboard_summary(uuid, date, date)'), 'EXECUTE')
union all select 'no_overloads', (select count(*) = 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'manager_dashboard_summary')
union all select 'null_safe_coalesce', pg_get_functiondef(to_regprocedure('public.manager_dashboard_summary(uuid, date, date)')) ~ 'coalesce\(has_permission\(p_center_id'
union all select 'signature_returns_json', (select pg_get_function_result(oid) = 'json' from pg_proc where oid = to_regprocedure('public.manager_dashboard_summary(uuid, date, date)'));
