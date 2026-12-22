-- ============================================================
-- [읽기 전용] SQL 1 적용 후 확인 (rev2) — 모든 행의 ok 가 true 여야 한다. 한 번에 실행(단일 쿼리). 계좌번호를 읽지 않는다(개수만).
-- ============================================================
select check_name, ok, detail from (
  select 1 as ord, 'rls_enabled' as check_name, c.relrowsecurity as ok, '' as detail from pg_class c where c.oid = to_regclass('public.center_deposit_accounts')
  union all
  select 2, 'exactly_one_select_policy',
         (select count(*) from pg_policies where schemaname = 'public' and tablename = 'center_deposit_accounts') = 1
         and exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'center_deposit_accounts' and policyname = '입금계좌 관리자 조회' and cmd = 'SELECT'),
         (select string_agg(policyname || '/' || cmd, ', ') from pg_policies where schemaname = 'public' and tablename = 'center_deposit_accounts')
  union all
  select 3, 'authenticated_select_only',
         has_table_privilege('authenticated', 'public.center_deposit_accounts', 'SELECT')
         and not (has_table_privilege('authenticated', 'public.center_deposit_accounts', 'INSERT') or has_table_privilege('authenticated', 'public.center_deposit_accounts', 'UPDATE')
                  or has_table_privilege('authenticated', 'public.center_deposit_accounts', 'DELETE') or has_table_privilege('authenticated', 'public.center_deposit_accounts', 'TRUNCATE')), ''
  union all
  select 4, 'anon_and_public_no_table_access',
         not (has_table_privilege('anon', 'public.center_deposit_accounts', 'SELECT') or has_table_privilege('anon', 'public.center_deposit_accounts', 'INSERT')
              or has_table_privilege('anon', 'public.center_deposit_accounts', 'UPDATE') or has_table_privilege('anon', 'public.center_deposit_accounts', 'DELETE'))
         and not has_table_privilege('public', 'public.center_deposit_accounts', 'SELECT'), ''
  union all
  select 5, 'function_execute_authenticated_only',
         has_function_privilege('authenticated', 'public.upsert_center_deposit_account(uuid,text,text,text,boolean)', 'EXECUTE')
         and not has_function_privilege('anon', 'public.upsert_center_deposit_account(uuid,text,text,text,boolean)', 'EXECUTE')
         and not has_function_privilege('public', 'public.upsert_center_deposit_account(uuid,text,text,text,boolean)', 'EXECUTE')
         and has_function_privilege('authenticated', 'public.center_accepts_bank_transfer(uuid)', 'EXECUTE')
         and not has_function_privilege('anon', 'public.center_accepts_bank_transfer(uuid)', 'EXECUTE')
         and not has_function_privilege('public', 'public.center_accepts_bank_transfer(uuid)', 'EXECUTE'), ''
  union all
  select 6, 'functions_security_definer_with_pinned_search_path',
         exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.upsert_center_deposit_account(uuid,text,text,text,boolean)') and p.prosecdef and p.proconfig @> array['search_path=public, pg_temp'])
         and exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.center_accepts_bank_transfer(uuid)') and p.prosecdef and p.proconfig @> array['search_path=""']),
         (select string_agg(p.proname || ': ' || coalesce(array_to_string(p.proconfig, ';'), '(없음)'), ' | ') from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('upsert_center_deposit_account', 'center_accepts_bank_transfer'))
  union all
  select 7, 'no_function_overloads',
         (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('upsert_center_deposit_account', 'center_accepts_bank_transfer')) = 2, ''
  union all
  select 8, 'columns_exact',
         (select string_agg(attname || ':' || format_type(atttypid, atttypmod), ',' order by attname) from pg_attribute where attrelid = to_regclass('public.center_deposit_accounts') and attnum > 0 and not attisdropped)
         = 'account_holder_name:text,account_number:text,bank_name:text,center_id:uuid,created_at:timestamp with time zone,id:uuid,is_active:boolean,updated_at:timestamp with time zone,updated_by:uuid', ''
  union all
  select 9, 'no_rows_yet(신규 기능 비활성)', (select count(*) from public.center_deposit_accounts) = 0, (select count(*)::text from public.center_deposit_accounts) || '행'
  union all
  select 11, 'no_public_schema_create_for_users', not (has_schema_privilege('anon', 'public', 'CREATE') or has_schema_privilege('authenticated', 'public', 'CREATE') or has_schema_privilege('public', 'public', 'CREATE')), 'search_path=public RPC 바꿔치기 방지 전제'
  union all
  select 10, 'settlement_account_table_untouched', to_regclass('public.center_settlement_accounts') is null or (select relrowsecurity from pg_class where oid = to_regclass('public.center_settlement_accounts')), 'rls 상태 불변 확인용'
) q order by ord;
