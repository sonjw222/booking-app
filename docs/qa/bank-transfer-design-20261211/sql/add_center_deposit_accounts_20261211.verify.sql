-- [읽기 전용] SQL 1 적용 후 확인 — 모두 true 여야 한다.
select 'rls_enabled' as check_name, relrowsecurity as ok from pg_class where oid = 'public.center_deposit_accounts'::regclass;
select 'only_select_policy' as check_name, (select count(*) from pg_policies where schemaname='public' and tablename='center_deposit_accounts') = 1 as ok;
select 'authenticated_has_no_write' as check_name,
       not (has_table_privilege('authenticated','public.center_deposit_accounts','INSERT') or has_table_privilege('authenticated','public.center_deposit_accounts','UPDATE') or has_table_privilege('authenticated','public.center_deposit_accounts','DELETE')) as ok;
select 'anon_has_no_access' as check_name, not has_table_privilege('anon','public.center_deposit_accounts','SELECT') as ok;
select 'rpc_execute_authenticated_only' as check_name,
       has_function_privilege('authenticated','public.upsert_center_deposit_account(uuid,text,text,text,boolean)','EXECUTE')
       and not has_function_privilege('anon','public.upsert_center_deposit_account(uuid,text,text,text,boolean)','EXECUTE')
       and has_function_privilege('authenticated','public.center_accepts_bank_transfer(uuid)','EXECUTE')
       and not has_function_privilege('anon','public.center_accepts_bank_transfer(uuid)','EXECUTE') as ok;
select 'no_rows_yet(신규 기능 비활성)' as check_name, (select count(*) from public.center_deposit_accounts) = 0 as ok;
