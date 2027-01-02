-- add_class_change_notify_20270103.sql 되돌리기. 이미 만든 알림은 남긴다. foundation 되돌리기보다 먼저 실행.
begin;
drop trigger if exists classes_notify_changes on public.classes;
drop function if exists public.notify_class_changes();
delete from public.center_ops_flags where key = 'class_change_notify';
commit;
