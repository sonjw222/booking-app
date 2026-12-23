-- [읽기 전용] 적용 전 확인 — 모든 행 ok=true 여야 진행. (조회만, 데이터 변경 없음)
select 'my_account_id 존재·SECURITY DEFINER·search_path=public' as check_name,
       exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
               where n.nspname='public' and p.proname='my_account_id' and p.pronargs=0 and p.prosecdef
                 and coalesce(p.proconfig::text,'') like '%search_path=public%') as ok
union all select '아직 deactivated_at 차단이 없음(적용 전 상태)',
       not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
                   where n.nspname='public' and p.proname='my_account_id' and p.prosrc ilike '%deactivated_at%')
union all select 'accounts.deactivated_at 컬럼 존재',
       exists (select 1 from information_schema.columns where table_schema='public' and table_name='accounts' and column_name='deactivated_at')
union all select 'authenticated 가 실행 가능(권한 유지 확인용 기준값)',
       has_function_privilege('authenticated','public.my_account_id()','execute');
-- 참고(정보): 탈퇴 계정 중 아직 권한 흔적이 있는 건수 — 0 이 아니면 차단 효과가 즉시 의미 있음(개수만, 레코드 비조회)
select (select count(*) from accounts where deactivated_at is not null and (is_platform_admin or is_manager)) as withdrawn_with_admin_flags,
       (select count(*) from accounts a where a.deactivated_at is not null and exists (select 1 from manager_centers m where m.account_id=a.id)) as withdrawn_with_center_roles;
