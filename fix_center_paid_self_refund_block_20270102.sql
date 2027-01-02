-- 직접결제 수강권의 회원 셀프 환불 차단(RPC 직접 호출 포함)
-- 적용 SQL · 2027-01-02 파일럿 QA Phase 2 · **승인 전 운영 적용 금지**
-- 함수 본문만 교체(시그니처·GRANT 유지). 테이블·데이터 변경 없음. 과거 환불 이력은 바꾸지 않는다.
begin;
do $guard$
begin
  if (select md5(prosrc) from pg_proc where proname='_refund_membership_core' and pronamespace='public'::regnamespace) is distinct from 'a43a5c55167250396c4479fb185b200b' then
    raise exception '_refund_membership_core: 작성 기준과 다른 정의예요. 덮어쓰지 말고 다시 비교하세요';
  end if;
end
$guard$;

CREATE OR REPLACE FUNCTION public._refund_membership_core(p_membership_id uuid, p_account_id uuid, p_allow_pg boolean, p_skip_time_check boolean)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_mem          memberships;
    v_reason       text;
    v_amount       int := 0;
    v_still_active int := 0;
    v_order_id     uuid;
begin
    select * into v_mem
    from memberships
    where id = p_membership_id
      and profile_id in (
          select id
          from profiles
          where account_id = p_account_id
      )
    for update;

    if not found then
        raise exception '수강권을 찾을 수 없어요';
    end if;

    if v_mem.status = 'refunded' then
        raise exception '이미 환불된 수강권이에요';
    end if;

    v_reason := _refund_block_reason(v_mem, coalesce(p_skip_time_check, false));
    if v_reason is not null then
        raise exception '%', v_reason;
    end if;

    select
        coalesce(total_amount, 0),
        order_id
    into
        v_amount,
        v_order_id
    from payments
    where membership_id = v_mem.id
    order by paid_at desc
    limit 1;

    v_amount := coalesce(v_amount, 0);
    -- center_paid_self_refund_guard begin
    -- 센터에서 직접 받은 돈(결제사·PG 거래번호 없음, 금액>0)은 앱이 돌려줄 수 없다 — 회원 셀프 환불로 완료 처리하지 않는다.
    if exists (select 1 from payments pa left join orders oa on oa.id = pa.order_id
                where pa.membership_id = v_mem.id and pa.sale_type is distinct from 'refund' and pa.total_amount > 0
                  and pa.payment_provider is null and pa.pg_transaction_id is null and oa.payment_provider is null) then
        raise exception '센터에서 결제한 수강권은 앱에서 환불할 수 없어요. 센터에 환불을 문의해주세요.';
    end if;
    -- center_paid_self_refund_guard end
    -- pg_refund_amount begin
    if (select count(*) from payments pa left join orders oa on oa.id = pa.order_id
         where pa.membership_id = v_mem.id and pa.sale_type is distinct from 'refund' and pa.total_amount > 0
           and ((oa.payment_provider is not null and oa.payment_provider <> 'mock')
                or (pa.payment_provider is not null and pa.payment_provider <> 'mock')
                or (pa.pg_transaction_id is not null and pa.pg_transaction_id not like 'mock!_%' escape '!'))) > 1 then
        raise exception 'PG 결제 기록이 여러 개인 수강권은 환불 금액을 확정할 수 없어요. 운영자에게 문의해주세요';
    end if;
    if exists (select 1 from payments pa left join orders oa on oa.id = pa.order_id
                where pa.membership_id = v_mem.id and pa.sale_type is distinct from 'refund' and pa.total_amount > 0
                  and ((oa.payment_provider is not null and oa.payment_provider <> 'mock')
                       or (pa.payment_provider is not null and pa.payment_provider <> 'mock')
                       or (pa.pg_transaction_id is not null and pa.pg_transaction_id not like 'mock!_%' escape '!'))) then
        if exists (select 1 from payments pr where pr.membership_id = v_mem.id and pr.sale_type = 'refund') then
            raise exception '이미 환불 기록이 있는 PG 결제 수강권은 환불 금액을 확정할 수 없어요. 운영자에게 문의해주세요';
        end if;
        v_amount := (select pa.total_amount from payments pa left join orders oa on oa.id = pa.order_id
                      where pa.membership_id = v_mem.id and pa.sale_type is distinct from 'refund' and pa.total_amount > 0
                        and ((oa.payment_provider is not null and oa.payment_provider <> 'mock')
                             or (pa.payment_provider is not null and pa.payment_provider <> 'mock')
                             or (pa.pg_transaction_id is not null and pa.pg_transaction_id not like 'mock!_%' escape '!')) limit 1);
        v_order_id := (select pa.order_id from payments pa left join orders oa on oa.id = pa.order_id
                        where pa.membership_id = v_mem.id and pa.sale_type is distinct from 'refund' and pa.total_amount > 0
                          and ((oa.payment_provider is not null and oa.payment_provider <> 'mock')
                               or (pa.payment_provider is not null and pa.payment_provider <> 'mock')
                               or (pa.pg_transaction_id is not null and pa.pg_transaction_id not like 'mock!_%' escape '!')) limit 1);
    end if;
    -- pg_refund_amount end

    if not coalesce(p_allow_pg, false)
       and v_order_id is not null
       and exists (
           select 1
           from orders o
           where o.id = v_order_id
             and o.payment_provider is not null and o.payment_provider <> 'mock'
       )
    then
        raise exception '카드/간편결제로 결제한 수강권은 앱의 환불 요청 기능으로 환불해주세요';
    end if;
    -- nicepay_pg_cancel_guard begin (v2)
    if exists (select 1 from payments pn left join orders onp on onp.id = pn.order_id
                where pn.membership_id = v_mem.id and pn.sale_type is distinct from 'refund' and pn.total_amount > 0
                  and (pn.payment_provider = 'nicepay' or onp.payment_provider = 'nicepay')
                  and not exists (select 1 from nicepay_pg_cancels c
                                   where c.pg_tid = coalesce(pn.pg_transaction_id, onp.pg_tid) and c.cancel_amount = pn.total_amount)) then
        raise exception 'NICEPAY 결제는 PG 승인 취소가 확인된 뒤에만 환불할 수 있어요';
    end if;
    -- nicepay_pg_cancel_guard end
    -- pg_server_path_guard begin
    if coalesce(p_allow_pg, false) and v_mem.pg_refund_started_at is null
       and not exists (select 1 from payments pa join orders oa on oa.id = pa.order_id
                        where pa.membership_id = v_mem.id and oa.payment_provider is not null and oa.payment_provider <> 'mock')
       and (exists (select 1 from payments pb where pb.membership_id = v_mem.id and pb.sale_type is distinct from 'refund' and pb.total_amount > 0
                     and pb.payment_provider is distinct from 'nicepay'
                     and ((pb.payment_provider is not null and pb.payment_provider <> 'mock')
                          or (pb.pg_transaction_id is not null and pb.pg_transaction_id not like 'mock!_%' escape '!')))
            or exists (select 1 from orders oc where oc.profile_id = v_mem.profile_id and oc.center_id = v_mem.center_id and oc.product_id = v_mem.product_id
                        and oc.status = 'done' and oc.amount > 0 and oc.payment_provider is not null and oc.payment_provider not in ('mock', 'nicepay')
                        and not exists (select 1 from payments pc where pc.order_id = oc.id))) then
        raise exception 'PG 결제 출처를 확인할 수 없는 수강권은 환불 진행 표시(pg_refund_begin) 없이 서버 경로로 환불할 수 없어요';
    end if;
    -- pg_server_path_guard end
    -- pg_unknown_origin_guard begin
    if not coalesce(p_allow_pg, false) and (
        exists (select 1 from payments pa join orders oa on oa.id = pa.order_id
                 where pa.membership_id = v_mem.id and oa.payment_provider is not null and oa.payment_provider <> 'mock')
        or exists (select 1 from payments pb where pb.membership_id = v_mem.id and pb.sale_type is distinct from 'refund'
                    and ((pb.payment_provider is not null and pb.payment_provider <> 'mock')
                         or (pb.pg_transaction_id is not null and pb.pg_transaction_id not like 'mock!_%' escape '!')))
        or exists (select 1 from orders oc where oc.profile_id = v_mem.profile_id and oc.center_id = v_mem.center_id and oc.product_id = v_mem.product_id
                    and oc.status = 'done' and oc.payment_provider is not null and oc.payment_provider <> 'mock'
                    and not exists (select 1 from payments pc where pc.order_id = oc.id))
    ) then
        raise exception 'PG 결제 출처를 확인할 수 없는 수강권은 앱에서 환불할 수 없어요. 센터 또는 운영자에게 문의해주세요';
    end if;
    -- pg_unknown_origin_guard end

    perform set_config('app.pg_refund_write', 'on', true);

    update memberships
       set status = 'refunded',
           remaining_count = 0,
           pg_refund_started_at = null
     where id = v_mem.id;

    perform set_config('app.pg_refund_write', '', true);

    if v_amount > 0 then
        insert into payments (
            center_id, profile_id, membership_id,
            sale_type, revenue_category,
            card_amount, cash_amount, transfer_amount, point_amount,
            total_amount, unpaid_amount, paid_at, status, memo
        ) values (
            v_mem.center_id, v_mem.profile_id, v_mem.id,
            'refund', 'membership',
            0, 0, 0, 0,
            -v_amount, 0, now(), 'paid',
            '앱 셀프 환불'
        );
    end if;

    if v_order_id is not null then
        update member_coupons
           set status = 'available',
               used_at = null,
               order_id = null
         where order_id = v_order_id
           and status = 'used';

        perform _restore_order_points(v_order_id, '환불 포인트 복원');
    end if;

    select count(*)
    into v_still_active
    from memberships m
    where m.profile_id = v_mem.profile_id
      and m.center_id = v_mem.center_id
      and m.status = 'active'
      and (m.remaining_count is null or m.remaining_count > 0)
      and (m.expires_at is null or m.expires_at >= (now() at time zone 'Asia/Seoul')::date);

    if v_still_active = 0 then
        update center_members
           set status = 'expired'
         where profile_id = v_mem.profile_id
           and center_id = v_mem.center_id
           and status <> 'dormant';
    end if;

    return json_build_object(
        'refunded', true,
        'amount', v_amount
    );
end;
$function$;
do $post$
begin
  if not exists (select 1 from pg_proc where proname='_refund_membership_core' and pronamespace='public'::regnamespace and prosecdef and md5(replace(prosrc, chr(13), '')) = '392c8b93041c1574816a515a005513cc') then
    raise exception '_refund_membership_core: 적용 결과가 예상과 달라 전체를 취소합니다';
  end if;
end
$post$;
commit;
