-- add_membership_management_20270103.sql 되돌리기. 조건: 'revoked'·'paused' 상태 수강권이 없어야 한다(있으면 중단).
begin;
do $$ begin
  if exists (select 1 from public.memberships where status in ('revoked','paused')) then
    raise exception '정지·회수 상태 수강권이 있어 되돌리지 않습니다. 기능 스위치를 끄고 상태를 먼저 정리하세요.';
  end if;
end $$;
drop function public.manager_adjust_membership_count(uuid,integer,integer,text,text);
drop function public.manager_revoke_membership(uuid,text,text);
drop function public.manager_pause_membership(uuid,text,text);
drop function public.manager_resume_membership(uuid,text,text);
drop function public._membership_op_log(public.memberships,text,text,text,jsonb);
drop function public._membership_op_begin(uuid,text,text,text);
drop trigger reservations_guard_membership_state on public.reservations;
drop function public.reservations_guard_membership_state();
alter table public.memberships drop constraint memberships_status_check;
alter table public.memberships add constraint memberships_status_check
  check (status = any (array['active','expired','paused','refunded','transferred']));
commit;
