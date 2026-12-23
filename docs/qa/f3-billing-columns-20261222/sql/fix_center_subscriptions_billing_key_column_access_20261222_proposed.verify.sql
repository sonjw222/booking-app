-- 읽기 전용 Verify — 적용 후(모두 true)
select 'authenticated_cannot_read_billing_key' as check_name, not has_column_privilege('authenticated', 'public.center_subscriptions', 'billing_key', 'SELECT') as ok
union all select 'authenticated_cannot_read_billing_customer_key', not has_column_privilege('authenticated', 'public.center_subscriptions', 'billing_customer_key', 'SELECT')
union all select 'anon_cannot_read_any_billing_or_card_col', not (has_column_privilege('anon', 'public.center_subscriptions', 'billing_key', 'SELECT') or has_column_privilege('anon', 'public.center_subscriptions', 'card_last4', 'SELECT') or has_table_privilege('anon', 'public.center_subscriptions', 'SELECT'))
union all select 'authenticated_still_reads_ui_columns', (select bool_and(has_column_privilege('authenticated', 'public.center_subscriptions', c, 'SELECT')) from unnest(array['id','center_id','plan_id','status','card_last4','card_company','next_billing_date','updated_at','retry_count','alimtalk_addon','alimtalk_addon_unit_price','billing_review_override']) c)
union all select 'authenticated_no_table_level_select', not has_table_privilege('authenticated', 'public.center_subscriptions', 'SELECT')
union all select 'service_role_still_reads_billing_key', has_column_privilege('service_role', 'public.center_subscriptions', 'billing_key', 'SELECT')
union all select 'rls_and_policy_unchanged', (select relrowsecurity from pg_class where oid = 'public.center_subscriptions'::regclass) and exists (select 1 from pg_policies where schemaname='public' and tablename='center_subscriptions' and cmd='SELECT');
