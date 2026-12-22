-- [읽기 전용] SQL 2 적용 후 확인 — 모두 true.
select 'columns_added' as check_name, (select count(*) from information_schema.columns where table_schema='public' and table_name='orders'
        and column_name in ('deposit_bank_name','deposit_account_number','deposit_account_holder','deposit_guided_at','depositor_name','deposit_confirmed_at','deposit_confirmed_by')) = 7 as ok;
select 'triggers_enabled' as check_name, (select count(*) from pg_trigger where tgrelid='public.orders'::regclass and tgname in ('orders_bank_transfer_prepare','orders_bank_transfer_guard') and tgenabled = 'O') = 2 as ok;
select 'existing_guard_trigger_still_present' as check_name, exists (select 1 from pg_trigger where tgrelid='public.orders'::regclass and tgname='orders_guard_expired_resolution') as ok;
select 'existing_orders_unchanged(기존 행의 deposit_* 는 전부 NULL)' as check_name,
       (select count(*) from public.orders where deposit_bank_name is not null or deposit_account_number is not null or deposit_confirmed_at is not null) = 0 as ok;
select 'prepare_function_not_executable_by_clients' as check_name,
       not has_function_privilege('authenticated','public.orders_bank_transfer_prepare()','EXECUTE') and not has_function_privilege('anon','public.orders_bank_transfer_prepare()','EXECUTE') as ok;
select 'depositor_rpc_privileges' as check_name, has_function_privilege('authenticated','public.set_order_depositor_name(uuid,text)','EXECUTE') and not has_function_privilege('anon','public.set_order_depositor_name(uuid,text)','EXECUTE') as ok;

-- 서버 스위치(bank_transfer_settings) — 적용 직후에는 반드시 OFF(false)여야 한다. ON 으로 바꾸는 것은 별도 승인된 운영 SQL 로만.
select 'settings_row_exists_and_off' as check_name, (select count(*) from public.bank_transfer_settings) = 1 and (select bool_and(not enabled) from public.bank_transfer_settings) as ok;
select 'settings_rls_on_and_no_client_privileges' as check_name,
       (select relrowsecurity from pg_class where oid = to_regclass('public.bank_transfer_settings'))
       and not has_table_privilege('anon','public.bank_transfer_settings','SELECT') and not has_table_privilege('authenticated','public.bank_transfer_settings','SELECT')
       and not has_table_privilege('authenticated','public.bank_transfer_settings','UPDATE') and not has_table_privilege('authenticated','public.bank_transfer_settings','INSERT') and not has_table_privilege('authenticated','public.bank_transfer_settings','DELETE')
       and not has_table_privilege('anon','public.bank_transfer_settings','UPDATE') as ok;
select 'switch_functions_privileges' as check_name,
       has_function_privilege('authenticated','public.bank_transfer_enabled()','EXECUTE') and not has_function_privilege('anon','public.bank_transfer_enabled()','EXECUTE')
       and has_function_privilege('authenticated','public.bank_transfer_checkout_available(uuid)','EXECUTE') and not has_function_privilege('anon','public.bank_transfer_checkout_available(uuid)','EXECUTE') as ok;
select 'functions_security_definer_with_search_path' as check_name,
       (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('bank_transfer_enabled','bank_transfer_checkout_available','orders_bank_transfer_prepare','set_order_depositor_name') and p.prosecdef and p.proconfig @> array['search_path=public']) = 4 as ok;
select 'bank_transfer_orders_rejected_while_off(참고: 앱에서 직접 확인)' as check_name, (select not enabled from public.bank_transfer_settings) as ok;
