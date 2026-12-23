-- 읽기 전용 Verify — 적용 후(모두 true)
select 'rules_policy_replaced' as check_name, (select count(*) = 1 from pg_policies where schemaname='public' and tablename='notification_rules' and policyname='알림규칙 알림톡권한자 관리' and qual ~ 'has_permission\(center_id, ''message.alimtalk.view''' and with_check ~ 'has_permission') as ok
union all select 'rules_loose_policies_gone', (select count(*) = 0 from pg_policies where schemaname='public' and tablename='notification_rules' and policyname in ('매니저 알림규칙 관리','알림규칙 매니저 관리'))
union all select 'templates_write_3_permission_based', (select count(*) = 3 from pg_policies where schemaname='public' and tablename='alimtalk_templates' and policyname like '알림톡템플릿 알림톡권한자 %' and coalesce(qual, with_check) ~ 'has_permission')
union all select 'templates_old_write_gone', (select count(*) = 0 from pg_policies where schemaname='public' and tablename='alimtalk_templates' and policyname in ('알림톡템플릿 매니저 생성','알림톡템플릿 매니저 수정','알림톡템플릿 매니저 삭제'))
union all select 'templates_select_kept', (select count(*) = 1 from pg_policies where schemaname='public' and tablename='alimtalk_templates' and cmd='SELECT')
union all select 'rls_enabled_both', (select bool_and(relrowsecurity) from pg_class where oid in ('public.notification_rules'::regclass,'public.alimtalk_templates'::regclass));
