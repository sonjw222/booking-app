-- 센터가 실제 환불을 마친 뒤 권한 있는 관리자가 "환불 기록 + 수강권 회수"를 하는 RPC 와 감사 테이블
-- 적용 SQL · 2027-01-02 파일럿 QA Phase 2 · **승인 전 운영 적용 금지** · 새 객체만 추가(기존 데이터·함수 변경 없음)
-- 돈은 이 함수가 옮기지 않는다. 대상: 결제 금액이 있는 직접결제(결제사·PG 거래번호 없음)만. 결제 0원/무료 지급의 회수는 다루지 않는다.
-- 권한: pass.payment.delete('결제 삭제' — 오너는 자동) 또는 플랫폼 관리자.
begin;

create table public.membership_refund_records (
    id               uuid primary key default gen_random_uuid(),
    center_id        uuid not null references public.centers(id),
    membership_id    uuid not null unique references public.memberships(id),
    actor_account_id uuid not null references public.accounts(id),
    paid_amount      int  not null check (paid_amount > 0),
    refund_amount    int  not null check (refund_amount >= 0 and refund_amount <= paid_amount),
    reason           text not null check (char_length(reason) between 2 and 200),
    created_at       timestamptz not null default now()
);
alter table public.membership_refund_records enable row level security;
revoke all on public.membership_refund_records from public, anon, authenticated;
grant select on public.membership_refund_records to authenticated;
grant all on public.membership_refund_records to service_role;
create policy "센터 매출 권한자만 환불 기록 조회" on public.membership_refund_records
    for select to authenticated using (public.has_permission(center_id, 'pass.sales.view') or public.is_platform_admin());

create function public.center_refund_membership(p_membership_id uuid, p_refund_amount int, p_reason text)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
    v_mem      memberships;
    v_reason   text := nullif(trim(coalesce(p_reason, '')), '');
    v_paid     int;
    v_refunded int;
    v_order_id uuid;
    v_restore  boolean;
begin
    if my_account_id() is null then
        raise exception '로그인이 필요해요';
    end if;
    select * into v_mem from memberships where id = p_membership_id for update;
    -- 권한이 없으면 존재 여부도 알려주지 않는다.
    if not found or not (has_permission(v_mem.center_id, 'pass.payment.delete') or is_platform_admin()) then
        raise exception '환불을 기록할 권한이 없거나 수강권을 찾을 수 없어요';
    end if;
    if v_mem.status in ('refunded', 'transferred', 'revoked') then
        raise exception '이미 환불·양도·회수된 수강권이에요';
    end if;
    if v_mem.pg_refund_started_at is not null then
        raise exception '환불이 진행 중인 수강권이에요';
    end if;
    if exists (select 1 from payments pa left join orders oa on oa.id = pa.order_id
                where pa.membership_id = v_mem.id and pa.sale_type is distinct from 'refund' and pa.total_amount > 0
                  and (pa.payment_provider is not null or pa.pg_transaction_id is not null or oa.payment_provider is not null)) then
        raise exception '온라인 결제 수강권은 여기서 환불을 기록할 수 없어요';
    end if;

    select coalesce(sum(total_amount) filter (where sale_type is distinct from 'refund' and total_amount > 0), 0),
           coalesce(-sum(total_amount) filter (where sale_type = 'refund'), 0)
      into v_paid, v_refunded
      from payments where membership_id = v_mem.id;
    if v_paid <= 0 then
        raise exception '결제 금액이 없는 수강권은 환불 대상이 아니에요';
    end if;
    if v_refunded <> 0 then
        raise exception '이미 환불 기록이 있는 수강권이에요. 운영자에게 문의해주세요';
    end if;
    if p_refund_amount is null or p_refund_amount < 0 or p_refund_amount > v_paid then
        raise exception '환불 금액은 0원부터 결제 금액(%원)까지예요', v_paid;
    end if;
    if v_reason is null or char_length(v_reason) < 2 or char_length(v_reason) > 200 then
        raise exception '환불 사유를 2~200자로 입력해주세요';
    end if;
    if exists (select 1 from reservations r join classes c on c.id = r.class_id
                where r.membership_id = v_mem.id and r.status in ('confirmed', 'waitlisted') and c.start_time > now()) then
        raise exception '이 수강권으로 잡힌 예정 예약이 있어요. 예약을 먼저 취소해주세요';
    end if;

    -- 쿠폰·포인트는 "전액 환불 + 미사용"일 때만 되돌린다(부분 환불·사용분의 배분은 정책 미정).
    v_restore := p_refund_amount = v_paid and _refund_block_reason(v_mem, true) is null;
    select order_id into v_order_id from payments
     where membership_id = v_mem.id and sale_type is distinct from 'refund' and order_id is not null limit 1;

    perform set_config('app.pg_refund_write', 'on', true);
    update memberships set status = 'refunded', remaining_count = 0 where id = v_mem.id;
    perform set_config('app.pg_refund_write', '', true);

    if p_refund_amount > 0 then
        insert into payments (center_id, profile_id, membership_id, sale_type, revenue_category,
                              card_amount, cash_amount, transfer_amount, point_amount, total_amount, unpaid_amount, paid_at, status, memo)
        values (v_mem.center_id, v_mem.profile_id, v_mem.id, 'refund', 'membership',
                0, 0, 0, 0, -p_refund_amount, 0, now(), 'paid', '센터 환불');
    end if;

    if v_restore and v_order_id is not null then
        update member_coupons set status = 'available', used_at = null, order_id = null
         where order_id = v_order_id and status = 'used';
        perform _restore_order_points(v_order_id, '환불 포인트 복원');
    end if;

    insert into membership_refund_records (center_id, membership_id, actor_account_id, paid_amount, refund_amount, reason)
    values (v_mem.center_id, v_mem.id, my_account_id(), v_paid, p_refund_amount, v_reason);

    if not exists (select 1 from memberships m
                    where m.profile_id = v_mem.profile_id and m.center_id = v_mem.center_id and m.status = 'active'
                      and (m.remaining_count is null or m.remaining_count > 0)
                      and (m.expires_at is null or m.expires_at >= (now() at time zone 'Asia/Seoul')::date)) then
        update center_members set status = 'expired'
         where profile_id = v_mem.profile_id and center_id = v_mem.center_id and status <> 'dormant';
    end if;

    return json_build_object('refunded', true, 'amount', p_refund_amount, 'paid', v_paid, 'benefitsRestored', v_restore and v_order_id is not null);
end;
$function$;
revoke all on function public.center_refund_membership(uuid, int, text) from public, anon;
grant execute on function public.center_refund_membership(uuid, int, text) to authenticated;
commit;
