-- [읽기 전용] SQL 1 적용 전 검사 — 모든 행이 expected 와 같아야 적용한다.
select 'helper_functions_present' as check_name,
       (to_regprocedure('public._is_owner_of_center(uuid)') is not null
        and to_regprocedure('public.has_permission(uuid,text)') is not null
        and to_regprocedure('public.is_platform_admin()') is not null
        and to_regprocedure('public.my_account_id()') is not null) as ok, 'true' as expected;
select 'table_not_exists_yet' as check_name, (to_regclass('public.center_deposit_accounts') is null) as ok, 'true(이미 있으면 idempotent 이므로 false 여도 재실행 가능)' as expected;
select 'centers_has_status_column' as check_name, exists (select 1 from information_schema.columns where table_schema='public' and table_name='centers' and column_name='status') as ok, 'true' as expected;
select 'settlement_account_table_untouched' as check_name, (to_regclass('public.center_settlement_accounts') is not null) as ok, 'true(참고: 이 파일은 정산계좌를 건드리지 않음)' as expected;
select 'accounts_table_present' as check_name, (to_regclass('public.accounts') is not null) as ok, 'true' as expected;
