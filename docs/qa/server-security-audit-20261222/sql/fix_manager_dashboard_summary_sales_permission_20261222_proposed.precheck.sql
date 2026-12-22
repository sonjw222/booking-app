-- 읽기 전용 Precheck — 적용 전 현재 정의가 감사 시점과 같은지(다르면 중단하고 확인)
select 'function_present' as check_name, to_regprocedure('public.manager_dashboard_summary(uuid, date, date)') is not null as ok
union all select 'has_permission_present', to_regprocedure('public.has_permission(uuid, text)') is not null
union all select 'definition_matches_audit_snapshot(md5 6cc6a0713e13c294dc4079b5a1a04788)', (select md5(pg_get_functiondef(to_regprocedure('public.manager_dashboard_summary(uuid, date, date)'))) = '6cc6a0713e13c294dc4079b5a1a04788')
union all select 'currently_uses_my_managed_center_ids_only(적용 전 true 가 정상)', (select pg_get_functiondef(to_regprocedure('public.manager_dashboard_summary(uuid, date, date)')) !~ 'has_permission');
