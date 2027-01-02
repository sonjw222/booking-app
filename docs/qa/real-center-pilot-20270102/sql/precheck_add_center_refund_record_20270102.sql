-- 실행 전 확인(읽기 전용) — 기대: null, null, 1행 이상
select to_regclass('public.membership_refund_records') as table_must_be_null,
       to_regprocedure('public.center_refund_membership(uuid,integer,text)') as function_must_be_null;
select key from public.permissions where key in ('pass.payment.delete', 'pass.sales.view');
select proname from pg_proc where pronamespace='public'::regnamespace and proname in ('_refund_block_reason','_restore_order_points','has_permission','is_platform_admin','my_account_id');  -- 5행
