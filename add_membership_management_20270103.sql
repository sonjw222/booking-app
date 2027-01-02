-- 수강권 잔여 횟수 조정 · 회수 · 정지/재개 (제안·운영 미적용). 선행: add_center_ops_foundation_20270103.sql
-- 스위치 center_ops_flags.pass_management (기본 OFF). 매출(payments)·주문은 어떤 경로에서도 만들거나 바꾸지 않는다.
begin;

alter table public.memberships drop constraint if exists memberships_status_check;
alter table public.memberships add constraint memberships_status_check
  check (status = any (array['active','expired','paused','refunded','transferred','revoked']));

-- 정지·회수된 수강권은 어떤 예약 경로(회원·관리자 대리·자동)로도 새로 사용할 수 없다.
create or replace function public.reservations_guard_membership_state() returns trigger
language plpgsql security definer set search_path to 'public'
as $$
begin
  if new.membership_id is not null and new.status in ('confirmed','waitlisted')
     and exists (select 1 from memberships where id = new.membership_id and status in ('paused','revoked')) then
    raise exception '정지되었거나 회수된 수강권은 예약에 사용할 수 없어요';
  end if;
  return new;
end;
$$;
drop trigger if exists reservations_guard_membership_state on public.reservations;
create trigger reservations_guard_membership_state
  before insert or update of status, membership_id on public.reservations
  for each row execute function public.reservations_guard_membership_state();

-- 공통: 스위치·권한·입력 확인 후 수강권 행을 잠그고, 같은 request_key 재호출이면 기존 결과를 돌려준다.
create or replace function public._membership_op_begin(
  p_membership_id uuid, p_action text, p_reason text, p_request_key text,
  out v_mem public.memberships, out v_replay jsonb
) language plpgsql security definer set search_path to 'public'
as $$
declare v_prev membership_adjustments;
begin
  if not center_ops_enabled('pass_management') then raise exception '아직 사용할 수 없는 기능이에요'; end if;
  if coalesce(char_length(btrim(p_reason)), 0) not between 1 and 200 then raise exception '변경 사유를 1~200자로 입력해주세요'; end if;
  if coalesce(char_length(p_request_key), 0) not between 8 and 120 then raise exception '요청 식별값이 올바르지 않아요'; end if;
  select * into v_mem from memberships where id = p_membership_id for update;
  if not found or not (has_permission(v_mem.center_id, 'customer.member.adjust_pass') or is_platform_admin()) then
    raise exception '수강권을 변경할 권한이 없어요' using errcode = '42501';
  end if;
  select * into v_prev from membership_adjustments where center_id = v_mem.center_id and request_key = p_request_key;
  if found then
    if v_prev.membership_id <> p_membership_id or v_prev.action <> p_action then
      raise exception '같은 요청 식별값이 다른 작업에 사용됐어요';
    end if;
    v_replay := jsonb_build_object('membershipId', v_prev.membership_id, 'remaining', v_prev.after_remaining,
      'status', v_prev.after_status, 'expiresAt', v_prev.after_expires_at, 'replayed', true);
  end if;
end;
$$;

create or replace function public._membership_op_log(
  p_before public.memberships, p_action text, p_reason text, p_request_key text, p_metadata jsonb default '{}'::jsonb
) returns jsonb language plpgsql security definer set search_path to 'public'
as $$
declare v_after memberships;
begin
  select * into v_after from memberships where id = p_before.id;
  insert into membership_adjustments(center_id, profile_id, membership_id, action, before_remaining, after_remaining,
      before_status, after_status, before_expires_at, after_expires_at, reason, actor_account_id, request_key, metadata)
  values (p_before.center_id, p_before.profile_id, p_before.id, p_action, p_before.remaining_count, v_after.remaining_count,
      p_before.status, v_after.status, p_before.expires_at, v_after.expires_at, btrim(p_reason), my_account_id(), p_request_key, p_metadata);
  return jsonb_build_object('membershipId', v_after.id, 'remaining', v_after.remaining_count,
    'status', v_after.status, 'expiresAt', v_after.expires_at, 'replayed', false);
end;
$$;

-- p_expected_remaining: 화면에서 보고 있던 값. 그 사이 예약·취소·다른 관리자가 바꿨으면 거부한다.
create or replace function public.manager_adjust_membership_count(
  p_membership_id uuid, p_delta integer, p_expected_remaining integer, p_reason text, p_request_key text
) returns jsonb language plpgsql security definer set search_path to 'public'
as $$
declare b record; m memberships; v_replay jsonb; v_new integer;
begin
  select * into b from _membership_op_begin(p_membership_id, 'adjust', p_reason, p_request_key);
  m := b.v_mem; v_replay := b.v_replay;
  if v_replay is not null then return v_replay; end if;
  if m.status not in ('active','paused') then raise exception '사용 중이거나 정지 중인 수강권만 조정할 수 있어요'; end if;
  if m.remaining_count is null then raise exception '횟수제가 아닌 수강권은 조정할 수 없어요'; end if;
  if m.pg_refund_started_at is not null then raise exception '환불 처리 중인 수강권이에요'; end if;
  if p_delta is null or p_delta = 0 then raise exception '조정할 횟수를 입력해주세요'; end if;
  if p_expected_remaining is distinct from m.remaining_count then
    raise exception '그 사이 잔여 횟수가 바뀌었어요. 새로 불러온 뒤 다시 시도해주세요' using errcode = '40001';
  end if;
  v_new := m.remaining_count + p_delta;
  if v_new < 0 then raise exception '잔여 횟수는 0보다 작을 수 없어요'; end if;
  if m.total_count is not null and v_new > m.total_count then raise exception '총 횟수를 넘길 수 없어요'; end if;
  update memberships set remaining_count = v_new, updated_at = now() where id = m.id;
  return _membership_op_log(m, 'adjust', p_reason, p_request_key);
end;
$$;

-- 잘못 지급 정정(환불 아님): 금액이 있는 결제가 연결됐거나 앞으로의 예약이 있으면 거부. 행·출석·결제 기록은 그대로 둔다.
create or replace function public.manager_revoke_membership(p_membership_id uuid, p_reason text, p_request_key text)
returns jsonb language plpgsql security definer set search_path to 'public'
as $$
declare b record; m memberships; v_replay jsonb;
begin
  select * into b from _membership_op_begin(p_membership_id, 'revoke', p_reason, p_request_key);
  m := b.v_mem; v_replay := b.v_replay;
  if v_replay is not null then return v_replay; end if;
  if m.status not in ('active','paused') then raise exception '사용 중이거나 정지 중인 수강권만 회수할 수 있어요'; end if;
  if m.pg_refund_started_at is not null then raise exception '환불 처리 중인 수강권이에요'; end if;
  if exists (select 1 from payments where membership_id = m.id and (coalesce(total_amount,0) <> 0 or coalesce(unpaid_amount,0) <> 0)) then
    raise exception '결제 금액이 연결된 수강권이에요. 환불·매출 정정 절차로 처리해주세요';
  end if;
  if exists (select 1 from reservations r join classes c on c.id = r.class_id
              where r.membership_id = m.id and r.status in ('confirmed','waitlisted') and c.start_time > now()) then
    raise exception '앞으로의 예약·대기가 남아 있어요. 먼저 취소해주세요';
  end if;
  update memberships set status = 'revoked', updated_at = now() where id = m.id;
  return _membership_op_log(m, 'revoke', p_reason, p_request_key);
end;
$$;

-- 개별 정지. 회원 휴면 중에는 정지·재개를 모두 거부해 같은 기간이 두 번 연장되지 않게 한다
-- (휴면 복귀 연장은 status='active' 수강권만 대상이라 정지 중인 수강권은 재개할 때 한 번만 늘어난다).
create or replace function public.manager_pause_membership(p_membership_id uuid, p_reason text, p_request_key text)
returns jsonb language plpgsql security definer set search_path to 'public'
as $$
declare b record; m memberships; v_replay jsonb; v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  select * into b from _membership_op_begin(p_membership_id, 'pause', p_reason, p_request_key);
  m := b.v_mem; v_replay := b.v_replay;
  if v_replay is not null then return v_replay; end if;
  if m.status <> 'active' then raise exception '사용 중인 수강권만 정지할 수 있어요'; end if;
  if m.pg_refund_started_at is not null then raise exception '환불 처리 중인 수강권이에요'; end if;
  if m.expires_at is not null and m.expires_at < v_today then raise exception '이미 만료된 수강권이에요'; end if;
  if exists (select 1 from center_members where center_id = m.center_id and profile_id = m.profile_id and status = 'dormant') then
    raise exception '휴면 회원이에요. 휴면 기간은 휴면 복귀 때 연장돼요';
  end if;
  if exists (select 1 from reservations r join classes c on c.id = r.class_id
              where r.membership_id = m.id and r.status in ('confirmed','waitlisted') and c.start_time > now()) then
    raise exception '앞으로의 예약·대기가 남아 있어요. 먼저 취소해주세요';
  end if;
  update memberships set status = 'paused', paused_from = v_today, paused_until = null, updated_at = now() where id = m.id;
  return _membership_op_log(m, 'pause', p_reason, p_request_key);
end;
$$;

create or replace function public.manager_resume_membership(p_membership_id uuid, p_reason text, p_request_key text)
returns jsonb language plpgsql security definer set search_path to 'public'
as $$
declare b record; m memberships; v_replay jsonb; v_today date := (now() at time zone 'Asia/Seoul')::date; v_days integer;
begin
  select * into b from _membership_op_begin(p_membership_id, 'resume', p_reason, p_request_key);
  m := b.v_mem; v_replay := b.v_replay;
  if v_replay is not null then return v_replay; end if;
  if m.status <> 'paused' or m.paused_from is null then raise exception '정지 중인 수강권이 아니에요'; end if;
  if exists (select 1 from center_members where center_id = m.center_id and profile_id = m.profile_id and status = 'dormant') then
    raise exception '휴면을 먼저 해제해주세요';
  end if;
  v_days := greatest(v_today - m.paused_from, 0);
  perform set_config('app.membership_expiry_write', 'on', true);
  update memberships set status = 'active', paused_from = null, paused_until = null,
         expires_at = expires_at + v_days, updated_at = now() where id = m.id;
  perform set_config('app.membership_expiry_write', '', true);
  return _membership_op_log(m, 'resume', p_reason, p_request_key, jsonb_build_object('pausedFrom', m.paused_from, 'days', v_days));
end;
$$;

revoke all on function public._membership_op_begin(uuid,text,text,text) from public, anon, authenticated;
revoke all on function public._membership_op_log(public.memberships,text,text,text,jsonb) from public, anon, authenticated;
revoke all on function public.manager_adjust_membership_count(uuid,integer,integer,text,text) from public, anon;
revoke all on function public.manager_revoke_membership(uuid,text,text) from public, anon;
revoke all on function public.manager_pause_membership(uuid,text,text) from public, anon;
revoke all on function public.manager_resume_membership(uuid,text,text) from public, anon;
grant execute on function public.manager_adjust_membership_count(uuid,integer,integer,text,text) to authenticated;
grant execute on function public.manager_revoke_membership(uuid,text,text) to authenticated;
grant execute on function public.manager_pause_membership(uuid,text,text) to authenticated;
grant execute on function public.manager_resume_membership(uuid,text,text) to authenticated;

commit;
