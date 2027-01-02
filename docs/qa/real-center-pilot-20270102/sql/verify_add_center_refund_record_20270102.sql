-- 실행 후 확인(읽기 전용) — 성공: 1행이 t,f,t,f,t,f,t,f / 2행 1, 0, 1
select has_function_privilege('authenticated','public.center_refund_membership(uuid,integer,integer,integer,integer,text,uuid,boolean)','execute') as auth_exec_t,
       has_function_privilege('anon','public.center_refund_membership(uuid,integer,integer,integer,integer,text,uuid,boolean)','execute') as anon_exec_f,
       has_table_privilege('authenticated','public.membership_refund_records','select') as auth_select_t,
       has_table_privilege('authenticated','public.membership_refund_records','insert') as auth_insert_f,
       (select relrowsecurity from pg_class where oid='public.membership_refund_records'::regclass) as rls_t,
       has_table_privilege('anon','public.membership_refund_records','select') as anon_select_f,
       has_function_privilege('authenticated','public.center_refund_preview(uuid)','execute') as preview_auth_t,
       has_function_privilege('anon','public.center_refund_preview(uuid)','execute') as preview_anon_f;
select (select count(*) from public.permissions where key='pass.refund.record') as permission_1,
       (select count(*) from public.role_permissions where permission_key='pass.refund.record') as granted_roles_0,
       (select count(*) from pg_trigger where tgname='reservations_block_refunded_membership') as trigger_1;
