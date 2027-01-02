-- [DRAFT · 미적용] SQL-3 PRECHECK (읽기 전용). 모든 행 ok = true 여야 적용 진행. detail 은 참고값(개수만, 개인정보 없음).
select '같은 이름 함수 없음' as check_name,
       not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'withdraw_account_revoke_access') as ok, null::text as detail
union all select 'manager_centers.status / center_roles.is_owner 컬럼 존재',
       (select count(*) = 2 from information_schema.columns where table_schema = 'public'
          and ((table_name = 'manager_centers' and column_name = 'status') or (table_name = 'center_roles' and column_name = 'is_owner'))), null
union all select 'service_role 롤 존재', exists (select 1 from pg_roles where rolname = 'service_role'), null
union all select 'accounts.is_platform_admin / is_manager 컬럼 존재',
       (select count(*) = 2 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name in ('is_platform_admin', 'is_manager')), null
union all select '마지막 오너 보호 트리거(UPDATE) 존재',
       exists (select 1 from pg_trigger t where t.tgrelid = 'public.manager_centers'::regclass and t.tgname = 'manager_centers_protect_last_owner'), null
union all select '참고: 탈퇴 계정 중 아직 활성 센터 권한행이 남은 수(0 이면 현재 잔여 권한 없음)',
       true, (select count(distinct a.id)::text from public.accounts a join public.manager_centers mc on mc.account_id = a.id and mc.status = 'active' where a.deactivated_at is not null)
union all select '참고: 탈퇴 계정 중 플랫폼관리자/매니저 플래그가 남은 수',
       true, (select count(*)::text from public.accounts a where a.deactivated_at is not null and (a.is_platform_admin or a.is_manager));
