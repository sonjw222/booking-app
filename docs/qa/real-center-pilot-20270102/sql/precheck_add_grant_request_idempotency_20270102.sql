-- 실행 전 확인(읽기 전용) — 1행: null, null, null / 2행: manager_grant_product 1행, my_account_id 1행
select to_regclass('public.grant_requests') as table_must_be_null,
       to_regproc('public.manager_grant_product_once') as grant_once_must_be_null,
       to_regproc('public.register_payment_once') as register_once_must_be_null;
select proname, count(*) from pg_proc where pronamespace='public'::regnamespace and proname in ('manager_grant_product','my_account_id') group by proname;
