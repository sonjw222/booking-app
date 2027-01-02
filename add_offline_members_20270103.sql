-- 앱 미가입 회원 (제안·운영 미적용). 선행: add_center_ops_foundation_20270103.sql
-- 스위치 center_ops_flags.offline_members (기본 OFF). 가짜 accounts/Auth 계정을 만들지 않는다:
-- profiles.account_id 가 NULL 인 "센터 소유 프로필"을 만들고 예약·수강권·출석은 지금처럼 profile_id 를 쓴다.
begin;

alter table public.profiles add column if not exists managed_center_id uuid references public.centers(id);
alter table public.profiles alter column account_id drop not null;
alter table public.profiles drop constraint if exists profiles_owner_required;
alter table public.profiles add constraint profiles_owner_required check (account_id is not null or managed_center_id is not null);

-- 계정 없는 프로필은 자기 센터의 회원으로만 등록될 수 있다.
create or replace function public.center_members_guard_offline_profile() returns trigger
language plpgsql security definer set search_path to 'public'
as $$
begin
  if exists (select 1 from profiles where id = new.profile_id and account_id is null and managed_center_id <> new.center_id) then
    raise exception '다른 센터에서 등록한 회원이에요';
  end if;
  return new;
end;
$$;
drop trigger if exists center_members_guard_offline_profile on public.center_members;
create trigger center_members_guard_offline_profile before insert or update of center_id, profile_id on public.center_members
  for each row execute function public.center_members_guard_offline_profile();

create table if not exists public.offline_member_links (
  id                uuid primary key default gen_random_uuid(),
  center_id         uuid not null references public.centers(id),
  profile_id        uuid not null unique references public.profiles(id),
  account_id        uuid not null references public.accounts(id),
  actor_account_id  uuid not null references public.accounts(id),
  reason            text not null check (char_length(btrim(reason)) between 1 and 200),
  created_at        timestamptz not null default now()
);
alter table public.offline_member_links enable row level security;
revoke all on public.offline_member_links from anon, authenticated;
grant select on public.offline_member_links to authenticated;
grant select, insert, update, delete on public.offline_member_links to service_role;
drop policy if exists "계정 연결 이력 조회" on public.offline_member_links;
create policy "계정 연결 이력 조회" on public.offline_member_links for select to authenticated
  using (_is_owner_of_center(center_id) or is_platform_admin());

create or replace function public.register_offline_member(
  p_center_id uuid, p_name text, p_phone text default null, p_grade_id uuid default null,
  p_memo text default null, p_lead_id uuid default null, p_allow_duplicate boolean default false
) returns uuid language plpgsql security definer set search_path to 'public'
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_digits text := nullif(kr_phone_digits(p_phone), '');
  v_profile uuid;
  v_lead_status text;
begin
  if not center_ops_enabled('offline_members') then raise exception '아직 사용할 수 없는 기능이에요'; end if;
  if not (has_permission(p_center_id, 'customer.member.create') or is_platform_admin()) then
    raise exception '회원을 등록할 권한이 없어요' using errcode = '42501';
  end if;
  if char_length(v_name) not between 1 and 30 then raise exception '이름을 1~30자로 입력해주세요'; end if;
  if v_digits is not null and v_digits !~ '^01[0-9]{8,9}$' then raise exception '휴대폰 번호 형식이 올바르지 않아요'; end if;
  if char_length(coalesce(p_memo, '')) > 500 then raise exception '메모는 500자 이내로 입력해주세요'; end if;
  if p_grade_id is not null and not exists (select 1 from member_grades where id = p_grade_id and center_id = p_center_id) then
    raise exception '이 센터의 등급이 아니에요';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('offline_member:' || p_center_id::text, 0));
  if p_lead_id is not null then
    select status into v_lead_status from leads where id = p_lead_id and center_id = p_center_id for update;
    if not found then raise exception '상담고객을 찾을 수 없어요'; end if;
    if v_lead_status = 'converted' then raise exception '이미 회원으로 전환한 상담고객이에요'; end if;
  end if;
  -- 가족이 같은 번호를 쓸 수 있으므로 "이름과 번호가 모두 같은" 경우만 중복으로 본다.
  if not p_allow_duplicate and exists (
      select 1 from center_members cm join profiles p on p.id = cm.profile_id left join accounts a on a.id = p.account_id
       where cm.center_id = p_center_id and p.deleted_at is null and p.name = v_name
         and coalesce(nullif(kr_phone_digits(coalesce(a.phone, p.phone)), ''), '') = coalesce(v_digits, '')) then
    raise exception '이름과 번호가 같은 회원이 이미 있어요';
  end if;
  insert into profiles(account_id, managed_center_id, name, phone, is_primary) values (null, p_center_id, v_name, v_digits, false)
    returning id into v_profile;
  insert into center_members(center_id, profile_id, grade_id, memo, app_linked) values (p_center_id, v_profile, p_grade_id, p_memo, false);
  if p_lead_id is not null then update leads set status = 'converted' where id = p_lead_id; end if;
  return v_profile;
end;
$$;

create or replace function public.update_offline_member(p_center_id uuid, p_profile_id uuid, p_name text, p_phone text)
returns void language plpgsql security definer set search_path to 'public'
as $$
declare v_name text := btrim(coalesce(p_name, '')); v_digits text := nullif(kr_phone_digits(p_phone), '');
begin
  if not center_ops_enabled('offline_members') then raise exception '아직 사용할 수 없는 기능이에요'; end if;
  if not (has_permission(p_center_id, 'customer.member.update') or is_platform_admin()) then
    raise exception '회원 정보를 수정할 권한이 없어요' using errcode = '42501';
  end if;
  if char_length(v_name) not between 1 and 30 then raise exception '이름을 1~30자로 입력해주세요'; end if;
  if v_digits is not null and v_digits !~ '^01[0-9]{8,9}$' then raise exception '휴대폰 번호 형식이 올바르지 않아요'; end if;
  update profiles set name = v_name, phone = v_digits
   where id = p_profile_id and account_id is null and managed_center_id = p_center_id;
  if not found then raise exception '앱에 연결되지 않은 이 센터 회원만 수정할 수 있어요'; end if;
end;
$$;

-- 가입 후 계정 연결(DEC-003): 센터 오너가 실행하고, 인증된 계정 전화번호가 등록된 번호와 같아야 한다.
-- 행을 옮기지 않고 프로필의 소유 계정만 채우므로 수강권·예약·출석 이력이 그대로 이어진다.
create or replace function public.link_offline_member(
  p_center_id uuid, p_profile_id uuid, p_target_profile_id uuid, p_reason text
) returns jsonb language plpgsql security definer set search_path to 'public'
as $$
declare v_off profiles; v_account accounts;
begin
  if not center_ops_enabled('offline_members') then raise exception '아직 사용할 수 없는 기능이에요'; end if;
  if not (_is_owner_of_center(p_center_id) or is_platform_admin()) then
    raise exception '계정 연결은 센터 오너만 할 수 있어요' using errcode = '42501';
  end if;
  if coalesce(char_length(btrim(p_reason)), 0) not between 1 and 200 then raise exception '연결 사유를 1~200자로 입력해주세요'; end if;
  select * into v_off from profiles where id = p_profile_id and managed_center_id = p_center_id and deleted_at is null for update;
  if not found then raise exception '회원을 찾을 수 없어요'; end if;
  select a.* into v_account from profiles p join accounts a on a.id = p.account_id
   where p.id = p_target_profile_id and p.is_primary and p.deleted_at is null;
  if not found or v_account.deactivated_at is not null or v_account.merged_into is not null then
    raise exception '연결할 수 있는 가입 계정이 아니에요';
  end if;
  if v_off.account_id = v_account.id then return jsonb_build_object('profileId', v_off.id, 'replayed', true); end if;
  if v_off.account_id is not null then raise exception '이미 다른 계정에 연결된 회원이에요'; end if;
  if coalesce(kr_phone_digits(v_off.phone), '') = '' or kr_phone_digits(v_off.phone) <> coalesce(kr_phone_digits(v_account.phone), '') then
    raise exception '가입 계정의 휴대폰 번호와 등록된 번호가 달라요';
  end if;
  if exists (select 1 from center_members cm join profiles p on p.id = cm.profile_id
              where cm.center_id = p_center_id and p.account_id = v_account.id and p.name = v_off.name) then
    raise exception '같은 이름의 회원이 이 계정으로 이미 등록돼 있어요. 중복 회원을 먼저 확인해주세요';
  end if;
  update profiles set account_id = v_account.id where id = v_off.id;
  update center_members set app_linked = true where center_id = p_center_id and profile_id = v_off.id;
  insert into offline_member_links(center_id, profile_id, account_id, actor_account_id, reason)
    values (p_center_id, v_off.id, v_account.id, my_account_id(), btrim(p_reason));
  return jsonb_build_object('profileId', v_off.id, 'replayed', false);
end;
$$;

revoke all on function public.register_offline_member(uuid,text,text,uuid,text,uuid,boolean) from public, anon;
revoke all on function public.update_offline_member(uuid,uuid,text,text) from public, anon;
revoke all on function public.link_offline_member(uuid,uuid,uuid,text) from public, anon;
grant execute on function public.register_offline_member(uuid,text,text,uuid,text,uuid,boolean) to authenticated;
grant execute on function public.update_offline_member(uuid,uuid,text,text) to authenticated;
grant execute on function public.link_offline_member(uuid,uuid,uuid,text) to authenticated;

-- 기존 함수 두 곳의 "계정 inner join" 은 계정 없는 회원을 빠뜨린다(직접배치의 휴면 검사 누락, 회원 검색 미노출).
-- 운영 정의가 baseline 과 다를 수 있어 통째로 덮지 않고 "현재 정의"에서 해당 부분만 바꾼다. 기대한 부분이 없으면 전체가 중단된다.
create or replace function pg_temp.patch_fn(p_fn regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn); v_hits integer;
begin
  v_hits := (char_length(v_def) - char_length(replace(v_def, p_old, ''))) / char_length(p_old);
  if v_hits <> 1 then raise exception '% 에서 "%" 가 % 번 발견됐습니다(1번이어야 함). 함수 정의를 확인하세요', p_fn, p_old, v_hits; end if;
  execute replace(v_def, p_old, p_new);
end;
$$;
select pg_temp.patch_fn('public.admin_assign_reservation'::regproc::regprocedure,
  'join accounts a on a.id = pr.account_id', 'left join accounts a on a.id = pr.account_id');
select pg_temp.patch_fn('public.search_member_candidates'::regproc::regprocedure,
  'join public.accounts a on a.id = p.account_id', 'left join public.accounts a on a.id = p.account_id');
select pg_temp.patch_fn('public.search_member_candidates'::regproc::regprocedure,
  E'and p.is_primary = true\n', E'and (p.is_primary = true or p.managed_center_id is not null)\n');
select pg_temp.patch_fn('public.search_member_candidates'::regproc::regprocedure,
  'case when v_can_phone then a.phone else null end', 'case when v_can_phone then coalesce(a.phone, p.phone) else null end');
select pg_temp.patch_fn('public.search_member_candidates'::regproc::regprocedure,
  'public.kr_phone_digits(a.phone)) > 0', 'public.kr_phone_digits(coalesce(a.phone, p.phone))) > 0');

commit;
