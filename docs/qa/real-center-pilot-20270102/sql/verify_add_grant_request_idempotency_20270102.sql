-- 실행 후 확인(읽기 전용) — 성공: t,f,t,f,f,t,f
select has_function_privilege('authenticated', oid, 'execute') as grant_auth_t, has_function_privilege('anon', oid, 'execute') as grant_anon_f
  from pg_proc where proname='manager_grant_product_once' and pronamespace='public'::regnamespace;
select has_function_privilege('authenticated', oid, 'execute') as pay_auth_t, has_function_privilege('anon', oid, 'execute') as pay_anon_f, prosecdef as definer_f
  from pg_proc where proname='register_payment_once' and pronamespace='public'::regnamespace;
select relrowsecurity as rls_t, has_table_privilege('anon','public.grant_requests','select') as anon_select_f
  from pg_class where oid='public.grant_requests'::regclass;
