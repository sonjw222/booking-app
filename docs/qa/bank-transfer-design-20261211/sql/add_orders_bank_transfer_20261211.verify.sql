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
