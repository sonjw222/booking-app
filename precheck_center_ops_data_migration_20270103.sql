-- 읽기 전용. 적용 전 확인(foundation 적용 후).
select 'flags_present' as check, to_regclass('public.center_ops_flags') is not null as ok;
select 'new_objects_absent' as check, to_regclass('public.offline_member_links') is null and to_regclass('public.member_import_jobs') is null
  and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='managed_center_id') as ok;
select 'account_id_not_null' as check, is_nullable = 'NO' as ok from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='account_id';
-- 아래 두 정의에 패치 대상 문구가 각각 한 번씩 있어야 한다(없으면 migration 이 스스로 중단).
select p.proname, pg_get_functiondef(p.oid) from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('admin_assign_reservation','search_member_candidates');
