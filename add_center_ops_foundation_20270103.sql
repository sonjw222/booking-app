-- 센터 운영 기능 기반 (제안·운영 미적용). 선행: 없음. 후속: add_membership_management_20270103.sql
-- · 서버 기능 스위치(전부 기본 OFF) · 수강권 변경 감사 장부 · 권한 키 customer.member.adjust_pass
-- · 앱 계정이 없는 수신자에게는 알림을 만들지 않음(recipient_account_id NOT NULL 위반으로 예약 거래가 깨지지 않게)
begin;

create table if not exists public.center_ops_flags (
  key        text primary key,
  enabled    boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.center_ops_flags enable row level security;   -- 정책 없음: 클라이언트 직접 접근 불가
revoke all on public.center_ops_flags from anon, authenticated;
grant select, insert, update, delete on public.center_ops_flags to service_role;
insert into public.center_ops_flags(key) values ('pass_management'), ('offline_members'), ('member_import')
  on conflict (key) do nothing;

create or replace function public.center_ops_enabled(p_key text) returns boolean
language sql stable security definer set search_path to 'public'
as $$ select coalesce((select enabled from center_ops_flags where key = p_key), false) $$;
revoke all on function public.center_ops_enabled(text) from public, anon;
grant execute on function public.center_ops_enabled(text) to authenticated, service_role;

create table if not exists public.membership_adjustments (
  id                uuid primary key default gen_random_uuid(),
  center_id         uuid not null references public.centers(id),
  profile_id        uuid not null references public.profiles(id),
  membership_id     uuid not null references public.memberships(id),
  action            text not null check (action in ('adjust','revoke','pause','resume','import')),
  before_remaining  integer,
  after_remaining   integer,
  before_status     text,
  after_status      text,
  before_expires_at date,
  after_expires_at  date,
  reason            text not null check (char_length(btrim(reason)) between 1 and 200),
  actor_account_id  uuid not null references public.accounts(id),
  request_key       text not null check (char_length(request_key) between 8 and 120),
  metadata          jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now(),
  unique (center_id, request_key)
);
create index if not exists idx_membership_adjustments_membership on public.membership_adjustments(membership_id, created_at);
alter table public.membership_adjustments enable row level security;
revoke all on public.membership_adjustments from anon, authenticated;
grant select on public.membership_adjustments to authenticated;   -- 쓰기는 security definer 함수만
grant select, insert, update, delete on public.membership_adjustments to service_role;

insert into public.permissions(key, category, parent_key, label, description, sort_order)
values ('customer.member.adjust_pass', 'customer', null, '수강권 조정·정지·회수',
        '잔여 횟수 조정, 수강권 정지·재개, 잘못 지급한 수강권 회수', 990)
on conflict (key) do nothing;

drop policy if exists "수강권 변경 이력 조회" on public.membership_adjustments;
create policy "수강권 변경 이력 조회" on public.membership_adjustments for select to authenticated
  using (has_permission(center_id, 'customer.member.adjust_pass')
      or has_permission(center_id, 'customer.member.pass_detail')
      or is_platform_admin());

create or replace function public.push_notification(
  p_recipient uuid, p_kind text, p_title text, p_body text,
  p_center uuid default null, p_link text default null, p_data jsonb default null
) returns void language sql security definer set search_path to 'public'
as $$
  insert into notifications(recipient_account_id, kind, title, body, center_id, link, data)
  select p_recipient, p_kind, p_title, p_body, p_center, p_link, p_data
   where p_recipient is not null;
$$;

commit;
