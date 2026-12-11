-- ============================================================
-- [초안·미적용·선택] SQL 4/4 — 만료 상품의 대기 주문 처리 RPC 가 계좌이체(bank_transfer) 주문도 처리하도록 허용
--
-- 배경: manager_resolve_expired_order(add_expired_order_resolution_20261031.sql)는 payment_provider 가 있거나 pay_method 가 'direct' 가 아니면 거부한다.
--   bank_transfer 주문은 판매 기간이 지난 상품의 pending 주문이 되면 orders_guard_expired_resolution 트리거가 일반 취소·확정을 막고(서버 강제) 이 RPC 로만 처리할 수 있는데,
--   RPC 가 거부하면 관리자가 그 주문을 처리할 방법이 없다. → 같은 함수 정의에서 허용 결제수단 조건 1곳만 바꾼다(함수는 해당 파일에서 통째로 정의돼 있고 이후 재정의 없음 — 제자리 패치 아님).
-- 선행: add_expired_order_resolution_20261031.sql 적용본이 운영에 있어야 한다(precheck 가 확인). 나머지 본문(권한·검증·트랜잭션)은 원본과 한 글자도 다르지 않다(diff 는 REPORT 참고).
-- 적용 여부는 선택: 만료 예정 상품에 계좌이체를 허용하지 않거나 운영 정책으로 만료 전에 모두 처리하면 생략 가능. 여러 번 실행해도 안전.
-- ============================================================
begin;
do $$
begin
    if to_regprocedure('public.manager_resolve_expired_order(uuid,text,text,integer,date,text,date,date)') is null then raise exception 'manager_resolve_expired_order 없음 — add_expired_order_resolution_20261031.sql 먼저 — 중단'; end if;
end $$;

create or replace function public.manager_resolve_expired_order(
    p_order_id uuid, p_action text, p_reason text,
    p_received_amount integer default null, p_received_at date default null, p_received_method text default null,
    p_new_expires_on date default null, p_refunded_at date default null)
returns json language plpgsql security definer set search_path = public as $fn$
declare
    v_order orders; v_prod record; v_res order_expiry_resolutions;
    v_today date := (now() at time zone 'Asia/Seoul')::date;
    v_account uuid; v_reason text := btrim(coalesce(p_reason, '')); v_fulfill json; v_mid uuid;
begin
    if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
    if p_action is null or p_action not in ('unpaid_cancel', 'refund_plan', 'refund_complete', 'adjust_period') then
        raise exception '알 수 없는 처리 방식이에요';
    end if;
    select * into v_order from orders where id = p_order_id for update;     -- 같은 주문의 동시 처리를 직렬화
    if not found then raise exception '주문을 찾을 수 없어요'; end if;
    if not (has_permission(v_order.center_id, 'pass.payment.create') or is_platform_admin()) then
        raise exception '이 주문을 처리할 권한이 없어요';
    end if;
    if length(v_reason) < 2 then raise exception '처리 사유를 입력해주세요'; end if;
    if v_order.payment_provider is not null or coalesce(v_order.pay_method, 'direct') not in ('direct', 'bank_transfer') then
        raise exception '직접결제·계좌이체 주문만 이 기능으로 처리할 수 있어요(PG 결제 주문은 PG 처리 경로를 따라요)';
    end if;
    v_account := my_account_id();
    select * into v_res from order_expiry_resolutions where order_id = p_order_id for update;

    if p_action = 'refund_complete' then
        if v_res.id is null or v_res.resolution <> 'refund_planned' then raise exception '환불 예정으로 기록된 주문만 환불 완료 처리할 수 있어요'; end if;
        if v_order.status <> 'pending' then raise exception '이미 처리된 주문이에요(현재 %)', v_order.status; end if;
        if coalesce(p_refunded_at, v_today) > v_today then raise exception '환불일은 오늘 이후일 수 없어요'; end if;
        if coalesce(p_refunded_at, v_today) < v_res.received_at then raise exception '환불일은 수납일보다 빠를 수 없어요'; end if;
        update orders set status = 'cancelled' where id = p_order_id;     -- 기존 트리거가 사용한 포인트를 복원한다
        update order_expiry_resolutions
           set resolution = 'refund_completed', refund_completed_at = coalesce(p_refunded_at, v_today)::timestamp at time zone 'Asia/Seoul',
               refund_completed_by = v_account, refund_note = v_reason, updated_at = now()
         where id = v_res.id;
        return json_build_object('action', p_action, 'order_status', 'cancelled', 'resolution', 'refund_completed');
    end if;

    if v_order.status <> 'pending' then raise exception '확인 대기 상태의 주문만 처리할 수 있어요(현재 %)', v_order.status; end if;
    if v_res.id is not null then raise exception '이미 처리가 기록된 주문이에요(%)', v_res.resolution; end if;
    select p.expiry_mode, p.expiry_date into v_prod from products p where p.id = v_order.product_id;
    if not found or not fixed_expiry_passed(v_prod.expiry_mode, v_prod.expiry_date) then
        raise exception '판매 기간이 지난 상품의 주문만 이 기능으로 처리할 수 있어요(일반 주문은 확정·발급 또는 취소를 이용하세요)';
    end if;

    if p_action = 'unpaid_cancel' then
        update orders set status = 'cancelled' where id = p_order_id;     -- 수강권·매출 없음. 기존 트리거가 사용한 포인트를 복원한다
        insert into order_expiry_resolutions(order_id, center_id, resolution, reason, product_expiry_date_snapshot, handled_by)
        values (p_order_id, v_order.center_id, 'unpaid_cancelled', v_reason, v_prod.expiry_date, v_account);
        return json_build_object('action', p_action, 'order_status', 'cancelled', 'resolution', 'unpaid_cancelled');
    end if;

    -- 수납 확인이 필요한 두 방식(환불 예정 / 이용기간 조정): 실제 수납 금액·수납일·수단을 모두 받는다
    if p_received_amount is null or p_received_at is null or p_received_method is null then raise exception '수납 금액·수납일·수납 수단을 모두 입력해주세요'; end if;
    if p_received_method not in ('cash', 'transfer', 'card', 'other') then raise exception '수납 수단이 올바르지 않아요'; end if;
    if p_received_amount <> v_order.amount then raise exception '수납 금액(%원)이 주문 금액(%원)과 달라요 — 전액 수납이 확인되지 않으면 처리하지 말고 대기 상태로 두세요', p_received_amount, v_order.amount; end if;
    if p_received_at > v_today then raise exception '수납일은 오늘 이후일 수 없어요'; end if;
    if p_received_at < (v_order.created_at at time zone 'Asia/Seoul')::date then raise exception '수납일은 주문일보다 빠를 수 없어요'; end if;

    if p_action = 'refund_plan' then
        insert into order_expiry_resolutions(order_id, center_id, resolution, reason, received_amount, received_at, received_method, product_expiry_date_snapshot, handled_by)
        values (p_order_id, v_order.center_id, 'refund_planned', v_reason, p_received_amount, p_received_at, p_received_method, v_prod.expiry_date, v_account);
        return json_build_object('action', p_action, 'order_status', 'pending', 'resolution', 'refund_planned');   -- 주문은 pending 유지(발급·매출 없음), 환불 완료 확인 때 정리
    end if;

    -- adjust_period: 수납 확인 + 발급 + 기간 조정 + 매출 반영을 한 트랜잭션으로(어느 단계든 실패하면 전부 롤백)
    if p_new_expires_on is null or p_new_expires_on <= v_today then raise exception '새 만료일은 오늘(KST)보다 뒤여야 해요'; end if;
    insert into order_expiry_authz(txid, order_id, new_expires_on) values (txid_current(), p_order_id, p_new_expires_on);   -- 이 트랜잭션·이 주문에서만 fulfill_order 가드 통과(내부 인증 행)
    v_fulfill := fulfill_order(p_order_id);
    delete from order_expiry_authz where txid = txid_current() and order_id = p_order_id;
    v_mid := nullif(v_fulfill->>'membership_id', '')::uuid;
    if v_mid is null then raise exception '수강권 발급에 실패했어요 — 전부 취소합니다'; end if;
    update payments set memo = '앱 주문 자동 발급 · 만료 상품 이용기간 조정(수납 확인: ' || p_received_method || ' ' || p_received_at::text || ')' where order_id = p_order_id;
    insert into order_expiry_resolutions(order_id, center_id, resolution, reason, received_amount, received_at, received_method, new_expires_on, membership_id, product_expiry_date_snapshot, handled_by)
    values (p_order_id, v_order.center_id, 'period_adjusted', v_reason, p_received_amount, p_received_at, p_received_method, p_new_expires_on, v_mid, v_prod.expiry_date, v_account);
    return json_build_object('action', p_action, 'order_status', 'done', 'resolution', 'period_adjusted', 'membership_id', v_mid, 'new_expires_on', p_new_expires_on);
end;
$fn$;
comment on function public.manager_resolve_expired_order(uuid, text, text, integer, date, text, date, date) is '2026-10-31 만료 상품 기존 pending 직접결제·계좌이체 주문 처리(미수납 취소/환불 예정·완료/이용기간 조정 발급). 권한=fulfill_order 와 동일.';
revoke all on function public.manager_resolve_expired_order(uuid, text, text, integer, date, text, date, date) from public, anon;
grant execute on function public.manager_resolve_expired_order(uuid, text, text, integer, date, text, date, date) to authenticated, service_role;
commit;
