-- 읽기 전용 Precheck — 적용 전(모두 true 여야 적용)
select 'columns_match_audit' as check_name, (select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_schema='public' and table_name='center_subscriptions') = 'id,center_id,plan_id,status,billing_key,billing_customer_key,card_last4,card_company,next_billing_date,created_at,updated_at,alimtalk_addon,alimtalk_addon_unit_price,alimtalk_addon_price,billing_review_override,billing_locked_until,retry_count' as ok
union all select 'authenticated_has_table_select_now(적용 전 true)', has_table_privilege('authenticated', 'public.center_subscriptions', 'SELECT')
union all select 'service_role_has_select', has_table_privilege('service_role', 'public.center_subscriptions', 'SELECT')
union all select 'rls_enabled', (select relrowsecurity from pg_class where oid = 'public.center_subscriptions'::regclass)
union all select 'select_policy_present', exists (select 1 from pg_policies where schemaname='public' and tablename='center_subscriptions' and cmd='SELECT');
