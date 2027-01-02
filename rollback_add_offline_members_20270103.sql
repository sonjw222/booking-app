-- add_offline_members_20270103.sql 되돌리기. 조건: add_member_import 를 먼저 되돌리고, 계정 없는 프로필·연결 이력이 없어야 한다.
begin;
do $$ begin
  if exists (select 1 from public.profiles where account_id is null) or exists (select 1 from public.offline_member_links) then
    raise exception '계정 없는 회원 또는 연결 이력이 있어 되돌리지 않습니다. 기능 스위치만 끄세요.';
  end if;
end $$;
create or replace function pg_temp.patch_fn(p_fn regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn);
begin
  if position(p_old in v_def) = 0 then raise exception '% 에 "%" 가 없습니다', p_fn, p_old; end if;
  execute replace(v_def, p_old, p_new);
end;
$$;
select pg_temp.patch_fn('public.admin_assign_reservation'::regproc::regprocedure,
  'left join accounts a on a.id = pr.account_id', 'join accounts a on a.id = pr.account_id');
select pg_temp.patch_fn('public.search_member_candidates'::regproc::regprocedure,
  'left join public.accounts a on a.id = p.account_id', 'join public.accounts a on a.id = p.account_id');
select pg_temp.patch_fn('public.search_member_candidates'::regproc::regprocedure,
  E'and (p.is_primary = true or p.managed_center_id is not null)\n', E'and p.is_primary = true\n');
select pg_temp.patch_fn('public.search_member_candidates'::regproc::regprocedure,
  'case when v_can_phone then coalesce(a.phone, p.phone) else null end', 'case when v_can_phone then a.phone else null end');
select pg_temp.patch_fn('public.search_member_candidates'::regproc::regprocedure,
  'public.kr_phone_digits(coalesce(a.phone, p.phone))) > 0', 'public.kr_phone_digits(a.phone)) > 0');
drop function public.register_offline_member(uuid,text,text,uuid,text,uuid,boolean);
drop function public.update_offline_member(uuid,uuid,text,text);
drop function public.link_offline_member(uuid,uuid,uuid,text);
drop table public.offline_member_links;
drop trigger center_members_guard_offline_profile on public.center_members;
drop function public.center_members_guard_offline_profile();
alter table public.profiles drop constraint profiles_owner_required;
alter table public.profiles alter column account_id set not null;
alter table public.profiles drop column managed_center_id;
commit;
