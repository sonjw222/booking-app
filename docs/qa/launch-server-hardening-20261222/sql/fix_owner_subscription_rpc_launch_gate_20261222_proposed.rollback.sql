-- ============================================================
-- [롤백] 센터 오너 구독 RPC 게이트 제거 — 게이트 이전의 저장소 원본 정의로 되돌린다.
-- ⚠ 운영의 적용 전 정의가 저장소 원본과 달랐다면(P6 결과) 이 파일 대신 P6 로 저장해 둔 운영 원본을 사용한다.
-- 이 롤백은 일반 센터 오너가 UI 를 우회해 플랜 변경·구독 취소를 호출할 수 있는 상태(문제 상태)로 되돌린다. 데이터는 변경하지 않는다.
-- ============================================================
begin;
create or replace function public.center_change_own_subscription_plan(p_center_id uuid, p_plan_id uuid)
returns void
language plpgsql
security definer
as $$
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
$$;

create or replace function public.center_cancel_own_subscription(p_center_id uuid)
returns void
language plpgsql
security definer
as $$
begin
    if not _is_owner_of_center(p_center_id) then
        raise exception '이 센터의 오너만 구독을 취소할 수 있어요';
    end if;

    update center_subscriptions set status = 'canceled', updated_at = now() where center_id = p_center_id;
end;
$$;

alter function public.center_change_own_subscription_plan(uuid, uuid) reset search_path;
alter function public.center_cancel_own_subscription(uuid) reset search_path;
commit;
