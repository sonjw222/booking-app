-- add_center_ops_foundation_20270103.sql 되돌리기.
-- 조건: add_membership_management / add_offline_members / add_member_import 를 먼저 되돌린 뒤 실행.
--       membership_adjustments 에 행이 있으면 감사 이력이 사라지므로 이 스크립트는 중단한다.
begin;
do $$ begin
  if exists (select 1 from public.membership_adjustments) then
    raise exception '감사 이력이 있어 테이블을 지우지 않습니다. 기능 스위치만 끄세요(update center_ops_flags set enabled=false).';
  end if;
  if exists (select 1 from public.profiles where account_id is null) then
    raise exception '계정 없는 회원이 있어 되돌릴 수 없습니다(알림 거래가 실패합니다).';
  end if;
end $$;
create or replace function public.push_notification(
  p_recipient uuid, p_kind text, p_title text, p_body text,
  p_center uuid default null, p_link text default null, p_data jsonb default null
) returns void language sql security definer set search_path to 'public'
as $$
    insert into notifications(recipient_account_id, kind, title, body, center_id, link, data)
    values (p_recipient, p_kind, p_title, p_body, p_center, p_link, p_data);
$$;
drop table public.membership_adjustments;
delete from public.role_permissions where permission_key = 'customer.member.adjust_pass';
delete from public.account_center_permissions where permission_key = 'customer.member.adjust_pass';
delete from public.permissions where key = 'customer.member.adjust_pass';
drop function public.center_ops_enabled(text);
drop table public.center_ops_flags;
commit;
