-- 실행 후 확인(읽기 전용) — 기대: t, f, t, f, t, f
select has_function_privilege('authenticated','public.center_refund_membership(uuid,integer,text)','execute') as auth_exec_t,
       has_function_privilege('anon','public.center_refund_membership(uuid,integer,text)','execute') as anon_exec_f,
       has_table_privilege('authenticated','public.membership_refund_records','select') as auth_select_t,
       has_table_privilege('authenticated','public.membership_refund_records','insert') as auth_insert_f,
       (select relrowsecurity from pg_class where oid='public.membership_refund_records'::regclass) as rls_t,
       has_table_privilege('anon','public.membership_refund_records','select') as anon_select_f;
