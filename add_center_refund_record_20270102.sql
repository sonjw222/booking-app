-- 센터가 실제 환불을 마친 뒤 "환불 기록 + 수강권 이용 종료" (RPC 2개, 감사 테이블, 전용 권한, 환불 수강권 예약 차단 트리거)
-- 적용 SQL v2 · 2027-01-02 파일럿 QA Phase 3 · **승인 전 운영 적용 금지** · 새 객체만 추가(기존 함수·데이터 변경 없음)
-- 돈은 이 함수가 옮기지 않는다. 관리자가 "실제로 돌려준 금액"을 수단별로 입력하며 서버는 배분을 추측하지 않는다.
--  · 상한 = 실수납액(결제 행의 total_amount - point_amount 합). 미수금·포인트 사용분은 받은 돈이 아니다.
--  · 0원 회수, 환불 후 계속 이용, 잘못 지급·무료 수강권 회수는 다루지 않는다(별도 회수 기능 범위).
--  · 환불 매출 행은 수단별 컬럼과 total_amount 를 음수로 남긴다(registerPayment 의 환불 기록과 같은 규칙).
--  · 권한: 새 키 pass.refund.record. 어떤 역할에도 자동 부여하지 않는다(오너는 has_permission 상 자동, 플랫폼 관리자 허용).
begin;

insert into public.permissions (key, category, parent_key, label, description, sort_order)
values ('pass.refund.record', 'pass', null, '환불 기록', '센터에서 환불한 내역을 기록하고 수강권 이용을 종료할 수 있습니다.', 14);

create table public.membership_refund_records (
    id                uuid primary key default gen_random_uuid(),
    request_id        uuid not null unique,
    center_id         uuid not null references public.centers(id),
    membership_id     uuid not null unique references public.memberships(id),
    actor_account_id  uuid not null references public.accounts(id),
    paid_amount       int  not null check (paid_amount > 0),
    refund_amount     int  not null check (refund_amount > 0 and refund_amount <= paid_amount),
    cash_amount       int  not null check (cash_amount >= 0),
    transfer_amount   int  not null check (transfer_amount >= 0),
    card_amount       int  not null check (card_amount >= 0),
    direct_amount     int  not null check (direct_amount >= 0),
    unpaid_at_refund  int  not null,
    status_before     text not null,
    remaining_before  int,
    benefits_restored boolean not null,
    reason            text not null check (char_length(reason) between 2 and 200),
    created_at        timestamptz not null default now(),
    check (refund_amount = cash_amount + transfer_amount + card_amount + direct_amount)
);
alter table public.membership_refund_records enable row level security;
revoke all on public.membership_refund_records from public, anon, authenticated;
grant select on public.membership_refund_records to authenticated;
grant all on public.membership_refund_records to service_role;
create policy "센터 매출 권한자만 환불 기록 조회" on public.membership_refund_records
    for select to authenticated using (public.has_permission(center_id, 'pass.sales.view') or public.is_platform_admin());

-- 화면용 조회: 실수납액·수단별 수납·미수금. 권한 없으면 존재 여부도 알리지 않는다.
create function public.center_refund_preview(p_membership_id uuid)
returns json
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
    v_mem memberships;
    v_out json;
begin
    select * into v_mem from memberships where id = p_membership_id;
    if not found or my_account_id() is null
       or not (has_permission(v_mem.center_id, 'pass.refund.record') or is_platform_admin()) then
        raise exception '환불을 기록할 권한이 없거나 수강권을 찾을 수 없어요';
    end if;
    select json_build_object(
             'paid',     coalesce(sum(total_amount - point_amount) filter (where sale_type <> 'refund'), 0),
             'cash',     coalesce(sum(cash_amount) filter (where sale_type <> 'refund'), 0),
             'transfer', coalesce(sum(transfer_amount) filter (where sale_type <> 'refund'), 0),
             'card',     coalesce(sum(card_amount) filter (where sale_type <> 'refund'), 0),
             'direct',   coalesce(sum(direct_amount) filter (where sale_type <> 'refund'), 0),
             'point',    coalesce(sum(point_amount) filter (where sale_type <> 'refund'), 0),
             'unpaid',   coalesce(sum(unpaid_amount) filter (where sale_type <> 'refund'), 0))
      into v_out
      from payments
     where membership_id = v_mem.id and status = 'paid' and payment_provider is distinct from 'mock';
    return v_out;
end;
$function$;

create function public.center_refund_membership(
    p_membership_id uuid, p_cash int, p_transfer int, p_card int, p_direct int,
    p_reason text, p_request_id uuid, p_acknowledge_unpaid boolean default false)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
    v_mem      memberships;
    v_prev     membership_refund_records;
    v_reason   text := nullif(trim(coalesce(p_reason, '')), '');
    v_paid     int;
    v_unpaid   int;
    v_total    int;
    v_category text;
    v_order_id uuid;
    v_restore  boolean;
begin
    if my_account_id() is null then
        raise exception '로그인이 필요해요';
    end if;
    select * into v_mem from memberships where id = p_membership_id;
    if not found or not (has_permission(v_mem.center_id, 'pass.refund.record') or is_platform_admin()) then
        raise exception '환불을 기록할 권한이 없거나 수강권을 찾을 수 없어요';
    end if;
    -- 잠금 순서: 결제 행 → 수강권. 미수금 회수(collect_unpaid_payment)와 같은 순서라 교착하지 않는다.
    perform 1 from payments where membership_id = p_membership_id order by id for update;
    select * into v_mem from memberships where id = p_membership_id for update;
    if p_request_id is null then
        raise exception '요청 식별값이 필요해요';
    end if;
    if p_cash is null or p_transfer is null or p_card is null or p_direct is null
       or least(p_cash, p_transfer, p_card, p_direct) < 0 then
        raise exception '환불 금액은 0 이상의 원 단위 정수로 입력해주세요';
    end if;
    v_total := p_cash + p_transfer + p_card + p_direct;

    -- 응답 유실 후 같은 요청을 다시 보내면 처음 결과를 돌려준다. 내용이 다르면 거절.
    select * into v_prev from membership_refund_records where request_id = p_request_id;
    if found then
        if v_prev.membership_id <> p_membership_id or v_prev.actor_account_id <> my_account_id()
           or (v_prev.cash_amount, v_prev.transfer_amount, v_prev.card_amount, v_prev.direct_amount) is distinct from (p_cash, p_transfer, p_card, p_direct)
           or v_prev.reason is distinct from v_reason then
            raise exception '같은 요청 식별값이 다른 내용에 사용됐어요. 화면을 닫고 다시 시도해주세요';
        end if;
        return json_build_object('refunded', true, 'amount', v_prev.refund_amount, 'paid', v_prev.paid_amount,
                                 'benefitsRestored', v_prev.benefits_restored, 'replayed', true);
    end if;

    if v_mem.status in ('refunded', 'transferred', 'revoked') then
        raise exception '이미 환불·양도·회수된 수강권이에요';
    end if;
    if v_mem.pg_refund_started_at is not null then
        raise exception '환불이 진행 중인 수강권이에요';
    end if;
    if exists (select 1 from payments pa left join orders oa on oa.id = pa.order_id
                where pa.membership_id = v_mem.id and pa.sale_type <> 'refund' and pa.total_amount > 0
                  and (pa.payment_provider is not null or pa.pg_transaction_id is not null or oa.payment_provider is not null)) then
        raise exception '온라인 결제 수강권은 여기서 환불을 기록할 수 없어요';
    end if;
    if exists (select 1 from payments where membership_id = v_mem.id and sale_type = 'refund') then
        raise exception '이미 환불 기록이 있는 수강권이에요. 운영자에게 문의해주세요';
    end if;

    select coalesce(sum(total_amount - point_amount), 0), coalesce(sum(unpaid_amount), 0)
      into v_paid, v_unpaid
      from payments where membership_id = v_mem.id and status = 'paid';
    if v_paid <= 0 then
        raise exception '받은 금액이 없는 수강권은 환불 대상이 아니에요';
    end if;
    if v_total <= 0 then
        raise exception '환불한 금액을 입력해주세요. 금액 없이 수강권만 회수할 수는 없어요';
    end if;
    if v_total > v_paid then
        raise exception '환불 금액이 실제 받은 금액(%원)보다 커요', v_paid;
    end if;
    if v_reason is null or char_length(v_reason) < 2 or char_length(v_reason) > 200 then
        raise exception '환불 사유를 2~200자로 입력해주세요';
    end if;
    -- 미수금은 자동으로 탕감·상계하지 않는다(정책 미정). 남는다는 것을 확인한 경우에만 진행.
    if v_unpaid > 0 and not coalesce(p_acknowledge_unpaid, false) then
        raise exception '미수금 %원이 있어요. 미수금은 그대로 남는다는 것을 확인한 뒤 기록해주세요', v_unpaid;
    end if;
    -- 아직 끝나지 않은 수업(진행 중 포함)의 예약·대기가 있으면 먼저 정리해야 한다.
    if exists (select 1 from reservations r join classes c on c.id = r.class_id
                where r.membership_id = v_mem.id and r.status in ('confirmed', 'waitlisted') and c.end_time > now()) then
        raise exception '이 수강권으로 잡힌 예약이나 대기가 있어요. 먼저 취소해주세요';
    end if;

    -- 쿠폰·포인트는 "실수납액 전액 환불 + 미사용 + 미수금 없음"일 때만 되돌린다(부분 배분은 정책 미정).
    select order_id into v_order_id from payments
     where membership_id = v_mem.id and order_id is not null limit 1;
    v_restore := v_order_id is not null and v_total = v_paid and v_unpaid = 0 and _refund_block_reason(v_mem, true) is null;
    select revenue_category into v_category from payments
     where membership_id = v_mem.id and sale_type <> 'refund' order by created_at, id limit 1;

    perform set_config('app.pg_refund_write', 'on', true);
    update memberships set status = 'refunded', remaining_count = 0 where id = v_mem.id;
    perform set_config('app.pg_refund_write', '', true);

    insert into payments (center_id, profile_id, membership_id, sale_type, revenue_category,
                          card_amount, cash_amount, transfer_amount, point_amount, direct_amount,
                          total_amount, unpaid_amount, paid_at, status, memo)
    values (v_mem.center_id, v_mem.profile_id, v_mem.id, 'refund', v_category,
            -p_card, -p_cash, -p_transfer, 0, -p_direct, -v_total, 0, now(), 'paid', '센터 환불');

    if v_restore then
        update member_coupons set status = 'available', used_at = null, order_id = null
         where order_id = v_order_id and status = 'used';
        perform _restore_order_points(v_order_id, '환불 포인트 복원');
    end if;

    insert into membership_refund_records (request_id, center_id, membership_id, actor_account_id, paid_amount, refund_amount,
        cash_amount, transfer_amount, card_amount, direct_amount, unpaid_at_refund, status_before, remaining_before, benefits_restored, reason)
    values (p_request_id, v_mem.center_id, v_mem.id, my_account_id(), v_paid, v_total,
        p_cash, p_transfer, p_card, p_direct, v_unpaid, v_mem.status, v_mem.remaining_count, v_restore, v_reason);

    if not exists (select 1 from memberships m
                    where m.profile_id = v_mem.profile_id and m.center_id = v_mem.center_id and m.status = 'active'
                      and (m.remaining_count is null or m.remaining_count > 0)
                      and (m.expires_at is null or m.expires_at >= (now() at time zone 'Asia/Seoul')::date)) then
        update center_members set status = 'expired'
         where profile_id = v_mem.profile_id and center_id = v_mem.center_id and status <> 'dormant';
    end if;

    return json_build_object('refunded', true, 'amount', v_total, 'paid', v_paid, 'benefitsRestored', v_restore, 'replayed', false);
end;
$function$;

-- 환불과 예약이 동시에 들어와도 환불된 수강권에 새 예약·대기가 생기지 않게 한다(함수 밖 INSERT, 그리고
-- 3·4번 SQL 적용 전의 대리 예약·직접 배치처럼 환불 상태를 확인하지 않는 경로까지 막는 이중 방어).
-- FOR SHARE: 환불(FOR UPDATE)이 진행 중이면 끝난 뒤의 상태를 보고, 예약이 먼저면 환불이 예약 확정 뒤에 검사한다.
-- 승급(waitlisted→confirmed)은 막지 않는다 — 여기서 오류를 내면 다른 회원의 취소까지 되돌아간다.
create function public.reservations_block_refunded_membership()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
    v_status text;
begin
    if new.membership_id is null or new.status not in ('confirmed', 'waitlisted') then
        return new;
    end if;
    if tg_op = 'UPDATE' and old.status <> 'cancelled' and old.membership_id is not distinct from new.membership_id then
        return new;
    end if;
    select status into v_status from memberships where id = new.membership_id for share;
    if v_status = 'refunded' then
        raise exception '환불된 수강권으로는 예약할 수 없어요';
    end if;
    return new;
end;
$function$;
create trigger reservations_block_refunded_membership
    before insert or update on public.reservations
    for each row execute function public.reservations_block_refunded_membership();

revoke all on function public.reservations_block_refunded_membership() from public, anon, authenticated;
revoke all on function public.center_refund_preview(uuid) from public, anon;
grant execute on function public.center_refund_preview(uuid) to authenticated;
revoke all on function public.center_refund_membership(uuid, int, int, int, int, text, uuid, boolean) from public, anon;
grant execute on function public.center_refund_membership(uuid, int, int, int, int, text, uuid, boolean) to authenticated;
commit;
