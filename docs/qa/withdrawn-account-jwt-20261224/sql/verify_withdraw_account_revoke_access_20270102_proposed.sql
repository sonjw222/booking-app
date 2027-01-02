-- [DRAFT · 미적용] SQL-3 VERIFY (읽기 전용, 적용 후). 모든 행 ok = true 여야 한다.
select '함수 SECURITY DEFINER + search_path=public + 소유자 postgres' as check_name,
       (select p.prosecdef and coalesce(p.proconfig::text, '') like '%search_path=public%' and pg_get_userbyid(p.proowner) = 'postgres'
          from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'withdraw_account_revoke_access') as ok
union all select 'anon/authenticated 실행 불가',
       not has_function_privilege('anon', 'public.withdraw_account_revoke_access(uuid)', 'execute')
       and not has_function_privilege('authenticated', 'public.withdraw_account_revoke_access(uuid)', 'execute')
union all select 'service_role 실행 가능', has_function_privilege('service_role', 'public.withdraw_account_revoke_access(uuid)', 'execute');
-- 실행 후 확인(테스트 계정으로만 — 실제 회원은 호출하지 않는다):
--  1) 테스트 센터의 유일한 오너 계정으로 탈퇴 → 409(마지막 오너), 권한·계정 변화 없음
--  2) 테스트 스태프 계정 탈퇴 → manager_centers.status = 'suspended', 센터 관리자 화면 접근 불가
--  3) 다른 활성 오너가 있는 오너 탈퇴 → 성공
