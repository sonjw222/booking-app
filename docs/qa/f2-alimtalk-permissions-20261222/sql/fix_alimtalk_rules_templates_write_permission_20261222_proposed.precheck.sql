-- 읽기 전용 Precheck — 적용 전 정책이 감사 시점과 같은지(모두 true 여야 적용)
select 'rules_policy_count_is_2' as check_name, (select count(*) = 2 from pg_policies where schemaname='public' and tablename='notification_rules') as ok
union all select 'rules_loose_policy_present', exists (select 1 from pg_policies where schemaname='public' and tablename='notification_rules' and policyname='매니저 알림규칙 관리' and qual = '(center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids))')
union all select 'rules_admin_policy_present', exists (select 1 from pg_policies where schemaname='public' and tablename='notification_rules' and policyname='알림규칙 매니저 관리')
union all select 'templates_write_policies_3', (select count(*) = 3 from pg_policies where schemaname='public' and tablename='alimtalk_templates' and policyname in ('알림톡템플릿 매니저 생성','알림톡템플릿 매니저 수정','알림톡템플릿 매니저 삭제'))
union all select 'rls_enabled_both', (select bool_and(relrowsecurity) from pg_class where oid in ('public.notification_rules'::regclass,'public.alimtalk_templates'::regclass))
union all select 'has_permission_present', to_regprocedure('public.has_permission(uuid, text)') is not null
union all select 'permission_key_exists', exists (select 1 from permissions where key = 'message.alimtalk.view');
