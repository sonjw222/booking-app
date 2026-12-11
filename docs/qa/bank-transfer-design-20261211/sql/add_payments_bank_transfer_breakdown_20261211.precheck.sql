-- [읽기 전용] SQL 3 적용 전 검사.
select 'payments_columns' as check_name, (select count(*) from information_schema.columns where table_schema='public' and table_name='payments'
        and column_name in ('order_id','card_amount','cash_amount','transfer_amount','point_amount','direct_amount','total_amount','unpaid_amount')) = 8 as ok, 'true' as expected;
select 'trigger_name_free' as check_name, not exists (select 1 from pg_trigger where tgrelid='public.payments'::regclass and tgname='payments_bank_transfer_breakdown') as ok, 'true' as expected;
select 'payments_check_constraints(참고: 분류 합계 제약이 있으면 확인)' as check_name, conname, pg_get_constraintdef(oid) from pg_constraint where conrelid='public.payments'::regclass and contype='c';
select 'existing_payments_triggers(참고)' as check_name, tgname from pg_trigger where tgrelid='public.payments'::regclass and not tgisinternal;
select 'fulfill_order_present' as check_name, to_regprocedure('public.fulfill_order(uuid)') is not null as ok, 'true' as expected;
