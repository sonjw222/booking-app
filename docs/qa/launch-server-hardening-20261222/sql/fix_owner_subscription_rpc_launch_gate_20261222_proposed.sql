-- ============================================================
-- [✅ 운영 적용 완료(2026-12-22, 승인 후 ChatGPT 실행) — 재실행 금지: 본문이 이미 게이트를 포함하면 아래 가드가 예외로 중단] 센터 오너 구독 RPC 의 1차 출시 서버 게이트 (2026-12-22)
--
-- 문제: 일반 센터 오너에게 카드 구독 UI 를 숨겨도(PR #298) center_change_own_subscription_plan / center_cancel_own_subscription 은
--       "센터 오너인지"만 확인하므로 REST/RPC 직접 호출로 구독 플랜 변경·구독 취소(status='canceled')가 가능하다(출시 게이트 없음, search_path 미지정 SECURITY DEFINER).
-- 수정: 두 함수의 본문은 그대로 두고 (1) 오너 확인 직후 게이트(플랫폼 관리자 또는 billing_review_override 센터만 통과) 추가, (2) set search_path = public 고정.
--       시그니처·반환형·소유자·EXECUTE 권한은 바꾸지 않는다(create or replace). 데이터는 읽기만 하고 변경하지 않는다.
-- 적용 전 필수: .precheck.sql 의 P6 로 운영의 두 함수 정의를 읽어 이 파일의 "기존 본문"과 같은지 확인(다르면 중단 — 운영 본문을 기준으로 이 파일을 다시 쓴다).
-- 재활성화: 일반 오너 구독 기능을 다시 열 때는 이 게이트를 제거하는 별도 SQL 이 필요하다(롤백 파일이 그 원복본).
-- ============================================================
begin;

do $$
begin
    if to_regprocedure('public.center_change_own_subscription_plan(uuid,uuid)') is null then raise exception 'center_change_own_subscription_plan 없음 — 중단'; end if;
    if to_regprocedure('public.center_cancel_own_subscription(uuid)') is null then raise exception 'center_cancel_own_subscription 없음 — 중단'; end if;
    if to_regprocedure('public._is_owner_of_center(uuid)') is null or to_regprocedure('public.is_platform_admin()') is null then raise exception 'helper 없음 — 중단'; end if;
    if not exists (select 1 from pg_catalog.pg_attribute where attrelid = to_regclass('public.center_subscriptions') and attname = 'billing_review_override' and not attisdropped) then
        raise exception 'center_subscriptions.billing_review_override 없음 — 중단'; end if;
    if pg_get_functiondef(to_regprocedure('public.center_change_own_subscription_plan(uuid,uuid)')) like '%is_platform_admin%'
       or pg_get_functiondef(to_regprocedure('public.center_cancel_own_subscription(uuid)')) like '%is_platform_admin%' then
        raise exception '이미 게이트가 적용된 정의로 보여요 — 중단'; end if;
end $$;

create or replace function public.center_change_own_subscription_plan(p_center_id uuid, p_plan_id uuid)
returns void
language plpgsql
security definer
set search_path = public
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
$$;

create or replace function public.center_cancel_own_subscription(p_center_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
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
$$;

commit;
