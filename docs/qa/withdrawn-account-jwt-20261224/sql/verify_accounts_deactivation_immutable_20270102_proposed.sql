-- [DRAFT · 미적용] SQL-2 VERIFY (읽기 전용, 적용 후). 모든 행 ok = true 여야 한다.
select '트리거 존재·활성' as check_name,
       exists (select 1 from pg_trigger t where t.tgrelid = 'public.accounts'::regclass and t.tgname = 'trg_accounts_deactivation_immutable' and t.tgenabled = 'O') as ok
union all select '함수 SECURITY DEFINER + search_path=public + 소유자 postgres',
       (select p.prosecdef and coalesce(p.proconfig::text, '') like '%search_path=public%' and pg_get_userbyid(p.proowner) = 'postgres'
          from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'enforce_accounts_deactivation_immutable')
union all select 'anon/authenticated 직접 실행 불가',
       not has_function_privilege('authenticated', 'public.enforce_accounts_deactivation_immutable()', 'execute')
       and not has_function_privilege('anon', 'public.enforce_accounts_deactivation_immutable()', 'execute');
-- 수동 점검(실제 계정 데이터는 바꾸지 않는다):
--  1) 일반 로그인 계정으로 마이페이지 → 이름/전화번호 수정이 정상 저장되는지(트리거는 deactivated_at 이 NULL 인 계정의 다른 컬럼 수정을 막지 않는다)
--  2) 탈퇴 Edge Function(service role)이 평소처럼 동작하는지 — 테스트 계정으로만.
