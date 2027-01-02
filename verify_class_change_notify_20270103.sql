-- 읽기 전용. 적용 후: enabled=false, trigger_ok=true, anon_blocked=true.
select key, enabled from public.center_ops_flags where key = 'class_change_notify';
select exists (select 1 from pg_trigger where tgname = 'classes_notify_changes') as trigger_ok;
select not has_function_privilege('anon', 'public.notify_class_changes()', 'EXECUTE') as anon_blocked;
