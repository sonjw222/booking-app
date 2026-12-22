-- Production(bxntqggkfwnhcczsbqtj) 라이브 함수 정의 스냅샷 — 2026-12-22, pg_get_functiondef 원문 그대로(수정 없음). 구독 RPC 출시 서버 게이트(billing_review_override) 회귀 테스트용 읽기 전용 사본. 운영에 실행하지 않는다.
CREATE OR REPLACE FUNCTION public.center_change_own_subscription_plan(p_center_id uuid, p_plan_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_plan       subscription_plans;
    v_room_count int;
    v_staff_count int;
    v_member_count int;
    v_product_count int;
begin
    if not _is_owner_of_center(p_center_id) then
        raise exception '이 센터의 오너만 구독 플랜을 바꿀 수 있어요';
    end if;
    -- [1차 출시 게이트] 카드 구독 UI 를 일반 센터 오너에게 숨기는 출시 정책을 서버에서도 강제한다(UI 를 우회한 직접 RPC 호출 차단).
    --  허용: 플랫폼 관리자, 또는 운영자가 지정한 심사 센터(center_subscriptions.billing_review_override = true). 그 외 오너는 42501.
    if not (public.is_platform_admin()
            or coalesce((select s.billing_review_override from public.center_subscriptions s where s.center_id = p_center_id), false)) then
        raise exception '지금은 이용할 수 없는 기능이에요' using errcode = '42501';
    end if;

    select * into v_plan from subscription_plans where id = p_plan_id;
    if not found then
        raise exception '존재하지 않는 플랜이에요';
    end if;

    if v_plan.max_rooms is not null then
        select count(*) into v_room_count from rooms where center_id = p_center_id;
        if v_room_count > v_plan.max_rooms then
            raise exception '현재 룸이 %개라 이 플랜(최대 %개)으로 바꿀 수 없어요. 먼저 룸을 정리해주세요.', v_room_count, v_plan.max_rooms;
        end if;
    end if;

    if v_plan.max_staff is not null then
        select count(*) into v_staff_count
        from manager_centers mc join center_roles cr on cr.id = mc.role_id
        where mc.center_id = p_center_id and mc.status in ('pending', 'active') and not cr.is_owner;
        if v_staff_count > v_plan.max_staff then
            raise exception '현재 스태프가 %명이라 이 플랜(최대 %명)으로 바꿀 수 없어요. 먼저 스태프를 정리해주세요.', v_staff_count, v_plan.max_staff;
        end if;
    end if;

    if v_plan.max_members is not null then
        select count(*) into v_member_count from center_members where center_id = p_center_id;
        if v_member_count > v_plan.max_members then
            raise exception '현재 회원이 %명이라 이 플랜(최대 %명)으로 바꿀 수 없어요. 먼저 회원을 정리해주세요.', v_member_count, v_plan.max_members;
        end if;
    end if;

    if v_plan.max_products is not null then
        select count(*) into v_product_count from products where center_id = p_center_id and is_active;
        if v_product_count > v_plan.max_products then
            raise exception '현재 판매 중 상품이 %종이라 이 플랜(최대 %종)으로 바꿀 수 없어요. 먼저 상품을 정리해주세요.', v_product_count, v_plan.max_products;
        end if;
    end if;

    update center_subscriptions set plan_id = p_plan_id, updated_at = now() where center_id = p_center_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.center_cancel_own_subscription(p_center_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    if not _is_owner_of_center(p_center_id) then
        raise exception '이 센터의 오너만 구독을 취소할 수 있어요';
    end if;
    -- [1차 출시 게이트] 카드 구독 UI 를 일반 센터 오너에게 숨기는 출시 정책을 서버에서도 강제한다(UI 를 우회한 직접 RPC 호출 차단).
    --  허용: 플랫폼 관리자, 또는 운영자가 지정한 심사 센터(center_subscriptions.billing_review_override = true). 그 외 오너는 42501.
    if not (public.is_platform_admin()
            or coalesce((select s.billing_review_override from public.center_subscriptions s where s.center_id = p_center_id), false)) then
        raise exception '지금은 이용할 수 없는 기능이에요' using errcode = '42501';
    end if;

    update center_subscriptions set status = 'canceled', updated_at = now() where center_id = p_center_id;
end;
$function$;
