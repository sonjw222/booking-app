-- 읽기 전용. 적용 후 확인. 모든 ok = true, flags 는 전부 enabled=false.
select 'flags' as check, key, enabled from public.center_ops_flags order by key;
select 'rls_on' as check, bool_and(relrowsecurity) as ok from pg_class where oid in ('public.center_ops_flags'::regclass, 'public.membership_adjustments'::regclass);
select 'no_client_write' as check,
  not has_table_privilege('authenticated','public.membership_adjustments','INSERT')
  and not has_table_privilege('authenticated','public.membership_adjustments','UPDATE')
  and not has_table_privilege('authenticated','public.membership_adjustments','DELETE')
  and not has_table_privilege('authenticated','public.center_ops_flags','SELECT') as ok;
select 'anon_cannot_execute' as check, bool_and(not has_function_privilege('anon', p.oid, 'EXECUTE')) as ok
  from pg_proc p where pronamespace = 'public'::regnamespace
   and proname in ('center_ops_enabled','manager_adjust_membership_count','manager_revoke_membership','manager_pause_membership','manager_resume_membership');
select 'trigger' as check, exists (select 1 from pg_trigger where tgname = 'reservations_guard_membership_state' and not tgisinternal) as ok;
