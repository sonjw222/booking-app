-- [DRAFT · 미적용] SQL-2 PRECHECK (읽기 전용). 모든 행 ok = true 여야 적용 진행.
select 'accounts.deactivated_at 컬럼 존재' as check_name,
       exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'deactivated_at') as ok, null::text as detail
union all select '같은 이름 트리거 없음(덮어쓰기 방지)',
       not exists (select 1 from pg_trigger t where t.tgrelid = 'public.accounts'::regclass and t.tgname = 'trg_accounts_deactivation_immutable'), null
union all select '같은 이름 함수 없음',
       not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'enforce_accounts_deactivation_immutable'), null
union all select '참고: accounts 기존 트리거(참고용, 이름 순서대로 실행)',
       true, (select string_agg(t.tgname, ', ' order by t.tgname) from pg_trigger t where t.tgrelid = 'public.accounts'::regclass and not t.tgisinternal)
union all select '참고: 탈퇴 계정 수(트리거 적용 후 사용자 JWT 로는 수정 불가가 됨)',
       true, (select count(*)::text from public.accounts where deactivated_at is not null);
