-- [읽기 전용] SQL 2 적용 전 검사.
select 'sql1_applied' as check_name, (to_regclass('public.center_deposit_accounts') is not null) as ok, 'true' as expected;
select 'orders_present_and_has_expected_columns' as check_name,
       (select count(*) from information_schema.columns where table_schema='public' and table_name='orders'
          and column_name in ('center_id','profile_id','pay_method','payment_provider','status','amount')) = 6 as ok, 'true' as expected;
select 'my_profile_ids_present' as check_name, to_regprocedure('public.my_profile_ids()') is not null as ok, 'true' as expected;
select 'no_existing_bank_transfer_orders' as check_name, (select count(*) from public.orders where pay_method = 'bank_transfer') = 0 as ok, 'true(0건이어야 함 — 0 이 아니면 중단하고 확인)' as expected;
select 'existing_orders_guard_trigger_present' as check_name,
       exists (select 1 from pg_trigger where tgrelid='public.orders'::regclass and tgname='orders_guard_expired_resolution' and not tgisinternal) as ok, 'true(만료 주문 가드와 공존 — 참고용)' as expected;
select 'orders_columns_not_yet_added' as check_name,
       (select count(*) from information_schema.columns where table_schema='public' and table_name='orders' and column_name like 'deposit%') = 0 as ok, 'true(이미 있으면 idempotent 재실행 가능)' as expected;
select 'orders_trigger_names_free' as check_name,
       not exists (select 1 from pg_trigger where tgrelid='public.orders'::regclass and tgname in ('orders_bank_transfer_prepare','orders_bank_transfer_guard')) as ok, 'true' as expected;
select 'switch_objects_free' as check_name, to_regclass('public.bank_transfer_settings') is null and to_regprocedure('public.bank_transfer_enabled()') is null and to_regprocedure('public.bank_transfer_checkout_available(uuid)') is null as ok, 'true(이미 있으면 중단·확인)' as expected;
select 'center_accepts_bank_transfer_present(SQL 1)' as check_name, to_regprocedure('public.center_accepts_bank_transfer(uuid)') is not null as ok, 'true' as expected;
select 'pay_method_distribution(참고)' as check_name, coalesce(pay_method,'(null)') as pay_method, count(*) from public.orders group by 2 order by 3 desc;
