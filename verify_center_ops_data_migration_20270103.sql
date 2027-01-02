-- 읽기 전용. 적용 후 확인. 모든 ok = true, 스위치는 전부 false.
select key, enabled from public.center_ops_flags order by key;
select 'rls_on' as check, bool_and(relrowsecurity) as ok from pg_class where oid in ('public.offline_member_links'::regclass,'public.member_import_jobs'::regclass);
select 'no_client_write' as check,
  not has_table_privilege('authenticated','public.offline_member_links','INSERT') and not has_table_privilege('authenticated','public.member_import_jobs','INSERT') as ok;
select 'anon_cannot_execute' as check, bool_and(not has_function_privilege('anon', p.oid, 'EXECUTE')) as ok from pg_proc p
  where p.pronamespace='public'::regnamespace and p.proname in ('register_offline_member','update_offline_member','link_offline_member','manager_import_members');
select 'no_ownerless_profile' as check, not exists (select 1 from public.profiles where account_id is null and managed_center_id is null) as ok;
