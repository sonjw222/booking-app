-- [초안·미적용·승인 필요] B3 Verify
-- 조사 기준: 2026-12-23 운영 읽기 전용 조회. 운영 SQL 은 승인 후 ChatGPT/담당자가 실행(자동 실행 금지). 앱 배포와 순서 무관.

select 'anon_no_write_grants' as check_name, not exists (select 1 from information_schema.role_table_grants where grantee='anon' and table_schema='public' and privilege_type in ('INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER')) as ok
union all select 'authenticated_no_truncate', not exists (select 1 from information_schema.role_table_grants where grantee='authenticated' and table_schema='public' and privilege_type in ('TRUNCATE','REFERENCES','TRIGGER'))
union all select 'anon_select_kept', has_table_privilege('anon','public.classes','select') and has_table_privilege('anon','public.products','select') and has_table_privilege('anon','public.home_banners','select') and has_table_privilege('anon','public.subscription_plans','select')
union all select 'authenticated_dml_kept', has_table_privilege('authenticated','public.accounts','insert') and has_table_privilege('authenticated','public.accounts','update') and has_table_privilege('authenticated','public.reservations','update');
