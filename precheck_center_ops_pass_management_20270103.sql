-- 읽기 전용. 적용 전 확인. 기대값은 각 줄 주석.
select 'foundation_absent' as check, to_regclass('public.center_ops_flags') is null and to_regclass('public.membership_adjustments') is null as ok;  -- true
select 'permission_key_absent' as check, not exists (select 1 from public.permissions where key = 'customer.member.adjust_pass') as ok;          -- true
select 'push_notification_definition' as check, pg_get_functiondef('public.push_notification(uuid,text,text,text,uuid,text,jsonb)'::regprocedure) as def;  -- rollback 파일의 본문과 같아야 함
select 'status_constraint' as check, pg_get_constraintdef(oid) as def from pg_constraint where conname = 'memberships_status_check';            -- revoked 없음
select 'status_values' as check, status, count(*) from public.memberships group by status order by status;
