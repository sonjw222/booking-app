-- add_member_import_20270103.sql 되돌리기. 이전된 회원·수강권은 그대로 남는다. 작업 이력이 있으면 중단한다.
begin;
do $$ begin
  if exists (select 1 from public.member_import_jobs) then
    raise exception '가져오기 이력이 있어 테이블을 지우지 않습니다. 기능 스위치만 끄세요.';
  end if;
end $$;
drop function public.manager_import_members(uuid,jsonb,text,text,boolean);
drop function public._import_membership(uuid,uuid,jsonb,text,text);
drop table public.member_import_jobs;
commit;
