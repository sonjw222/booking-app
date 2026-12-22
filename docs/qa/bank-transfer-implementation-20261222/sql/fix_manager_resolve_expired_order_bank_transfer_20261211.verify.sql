-- [읽기 전용] SQL 4 적용 후 확인.
select 'allows_bank_transfer' as check_name, position('not in (''direct'', ''bank_transfer'')' in pg_get_functiondef('public.manager_resolve_expired_order(uuid,text,text,integer,date,text,date,date)'::regprocedure)) > 0 as ok;
select 'privileges' as check_name, has_function_privilege('authenticated','public.manager_resolve_expired_order(uuid,text,text,integer,date,text,date,date)','EXECUTE')
       and not has_function_privilege('anon','public.manager_resolve_expired_order(uuid,text,text,integer,date,text,date,date)','EXECUTE') as ok;
