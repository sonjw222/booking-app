-- [읽기 전용] SQL 4 적용 전 검사.
select 'rpc_present' as check_name, to_regprocedure('public.manager_resolve_expired_order(uuid,text,text,integer,date,text,date,date)') is not null as ok, 'true' as expected;
select 'rpc_still_direct_only' as check_name, position('not in (''direct'', ''bank_transfer'')' in pg_get_functiondef('public.manager_resolve_expired_order(uuid,text,text,integer,date,text,date,date)'::regprocedure)) = 0 as ok, 'true(이미 적용됐다면 false — idempotent)' as expected;
select 'expiry_resolutions_table' as check_name, to_regclass('public.order_expiry_resolutions') is not null as ok, 'true' as expected;
select 'current_function_md5(참고 — 롤백용으로 기록)' as check_name, md5(pg_get_functiondef('public.manager_resolve_expired_order(uuid,text,text,integer,date,text,date,date)'::regprocedure)) as md5;
