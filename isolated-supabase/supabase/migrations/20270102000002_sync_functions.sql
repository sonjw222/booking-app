-- sync 02: 운영 함수 정의·권한 동기화
-- 생성: scripts/isolated/sync/generateSyncMigrations.mjs (운영 카탈로그 읽기 전용 추출 기준, 멱등). 운영 DB 에는 실행하지 않는다 — 격리 스택 전용.
-- 데이터 변경 없음. 대상 127개(운영에만 있음 52 + 정의/권한 상이 75).
set check_function_bodies = false;
set search_path = public, extensions;

-- === 하드닝 6건(F1/B1/F3/B2/B3/F2) 및 권한 관련 ===
CREATE OR REPLACE FUNCTION public.can_write_class(p_class_id uuid, p_center_id uuid, p_class_format text, p_start_time timestamp with time zone, p_action text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_is_own boolean;
    v_verb   text;
    v_key    text;
begin
    if p_action = 'create' then
        -- create_class_safe()와 동일: 생성 시점엔 아직 담당 강사 배정이 없으므로 항상 own.
        v_is_own := true;
    else
        v_is_own := not exists (select 1 from class_trainers where class_id = p_class_id)
                 or exists (select 1 from class_trainers where class_id = p_class_id and account_id = my_account_id());
    end if;

    v_verb := case when p_start_time < now() then 'past_' || p_action else p_action end;
    v_key := 'schedule.' || (case when v_is_own then 'own' else 'other' end) || '.' ||
             (case when p_class_format = 'private' then 'private' else 'group' end) || '.' || v_verb;

    return has_permission(p_center_id, v_key) or is_platform_admin();
end;
$function$;
revoke all on function can_write_class(uuid,uuid,text,timestamp with time zone,text) from public, anon, authenticated, service_role;
grant execute on function can_write_class(uuid,uuid,text,timestamp with time zone,text) to public;
grant execute on function can_write_class(uuid,uuid,text,timestamp with time zone,text) to "authenticated";

CREATE OR REPLACE FUNCTION public.ensure_center_member(p_center_id uuid, p_profile_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    insert into center_members (center_id, profile_id, status, registered_at, app_linked)
    values (p_center_id, p_profile_id, 'active', now(), true)
    on conflict (center_id, profile_id) do update
        set status = case
                        when center_members.status = 'dormant' then 'dormant'  -- 휴면은 유지
                        else 'active'
                     end;
end;
$function$;
revoke all on function ensure_center_member(uuid,uuid) from public, anon, authenticated, service_role;
grant execute on function ensure_center_member(uuid,uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.manager_dashboard_summary(p_center_id uuid, p_from date, p_to date)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    v_today       date := (now() at time zone 'Asia/Seoul')::date;
    v_month_start date := date_trunc('month', v_today)::date;
    result        json;
begin
    -- [서버 권한 감사 2026-12-22] 센터 매니저라는 이유만으로 매출 통계를 주지 않는다. UI(app/manager/page.tsx)가 pass.sales.view 로 숨기는 것과 같은 권한을 서버에서 강제한다.
    --  has_permission 은 오너=전권, deny 가 allow 보다 우선(기존 정책 모델). 플랫폼 운영자는 그대로 허용.
    --  NULL 방어: 두 함수 모두 coalesce(...,false) 라 NULL 을 돌려주지 않지만, 정의가 바뀌어도 NULL 이 통과되지 않도록 각각 coalesce 한다(NULL → 거부).
    if not (coalesce(has_permission(p_center_id, 'pass.sales.view'), false) or coalesce(is_platform_admin(), false)) then
        raise exception '이 센터의 매출 통계를 볼 권한이 없어요';
    end if;
    if p_from > p_to then
        raise exception '시작일이 종료일보다 늦을 수 없어요';
    end if;

    select json_build_object(
        'todayRevenue', coalesce((
            select sum(total_amount) from payments
            where center_id = p_center_id and status = 'paid'
              and payment_provider is distinct from 'mock'
              and (paid_at at time zone 'Asia/Seoul')::date = v_today
        ), 0),
        'monthRevenue', coalesce((
            select sum(total_amount) from payments
            where center_id = p_center_id and status = 'paid'
              and payment_provider is distinct from 'mock'
              and (paid_at at time zone 'Asia/Seoul')::date between v_month_start and v_today
        ), 0),
        'periodRevenue', coalesce((
            select sum(total_amount) from payments
            where center_id = p_center_id and status = 'paid'
              and payment_provider is distinct from 'mock'
              and (paid_at at time zone 'Asia/Seoul')::date between p_from and p_to
        ), 0),
        'periodPaymentCount', coalesce((
            select count(*) from payments
            where center_id = p_center_id and status = 'paid'
              and payment_provider is distinct from 'mock'
              and (paid_at at time zone 'Asia/Seoul')::date between p_from and p_to
        ), 0),
        'periodMembershipRevenue', coalesce((
            select sum(p.total_amount) from payments p
            left join memberships m on m.id = p.membership_id
            left join products pr on pr.id = m.product_id
            where p.center_id = p_center_id and p.status = 'paid'
              and p.payment_provider is distinct from 'mock'
              and (p.paid_at at time zone 'Asia/Seoul')::date between p_from and p_to
              and (pr.product_kind is null or pr.product_kind = 'pass')
        ), 0),
        'periodGoodsRevenue', coalesce((
            select sum(p.total_amount) from payments p
            join memberships m on m.id = p.membership_id
            join products pr on pr.id = m.product_id
            where p.center_id = p_center_id and p.status = 'paid'
              and p.payment_provider is distinct from 'mock'
              and (p.paid_at at time zone 'Asia/Seoul')::date between p_from and p_to
              and pr.product_kind = 'goods'
        ), 0),
        'unpaidTotal', coalesce((
            select sum(unpaid_amount) from payments
            where center_id = p_center_id and status = 'paid'
              and payment_provider is distinct from 'mock'
        ), 0),
        'byMethod', json_build_object(
            'card', coalesce((select sum(card_amount) from payments where center_id = p_center_id and status = 'paid' and payment_provider is distinct from 'mock' and (paid_at at time zone 'Asia/Seoul')::date between p_from and p_to), 0),
            'cash', coalesce((select sum(cash_amount) from payments where center_id = p_center_id and status = 'paid' and payment_provider is distinct from 'mock' and (paid_at at time zone 'Asia/Seoul')::date between p_from and p_to), 0),
            'transfer', coalesce((select sum(transfer_amount) from payments where center_id = p_center_id and status = 'paid' and payment_provider is distinct from 'mock' and (paid_at at time zone 'Asia/Seoul')::date between p_from and p_to), 0),
            'point', coalesce((select sum(point_amount) from payments where center_id = p_center_id and status = 'paid' and payment_provider is distinct from 'mock' and (paid_at at time zone 'Asia/Seoul')::date between p_from and p_to), 0)
        ),
        'daily', coalesce((
            select json_agg(json_build_object('date', days.date, 'revenue', coalesce(d.revenue, 0)) order by days.date)
            from (
                select gs::date as date
                from generate_series(p_from, p_to, interval '1 day') gs
            ) days
            left join (
                select (paid_at at time zone 'Asia/Seoul')::date as pdate, sum(total_amount) as revenue
                from payments
                where center_id = p_center_id and status = 'paid'
                  and payment_provider is distinct from 'mock'
                  and (paid_at at time zone 'Asia/Seoul')::date between p_from and p_to
                group by 1
            ) d on d.pdate = days.date
        ), '[]'::json)
    ) into result;

    return result;
end;
$function$;
revoke all on function manager_dashboard_summary(uuid,date,date) from public, anon, authenticated, service_role;
grant execute on function manager_dashboard_summary(uuid,date,date) to "authenticated";
grant execute on function manager_dashboard_summary(uuid,date,date) to "service_role";

CREATE OR REPLACE FUNCTION public.my_account_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    -- security definer: 정책 안에서 이 함수를 호출해도 accounts RLS를 다시
    --   타지 않게 함 (그렇지 않으면 accounts 조회 정책 ↔ 이 함수 사이 무한 재귀)
    select coalesce(
        (select coalesce(merged_into, id) from accounts where auth_id = auth.uid()),
        (select account_id from account_auth_identities where auth_id = auth.uid())
    );
$function$;
revoke all on function my_account_id() from public, anon, authenticated, service_role;
grant execute on function my_account_id() to public;
grant execute on function my_account_id() to "anon";
grant execute on function my_account_id() to "authenticated";

-- === 예약·취소 ===
CREATE OR REPLACE FUNCTION public.cancel_reservation(p_reservation_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_res         record;
    v_class       record;
    v_next        record;
    v_next_mem    record;
    v_promoted    boolean := false;
    v_skip_refund boolean := false;
    v_can_promote boolean := true;
begin
    select *
    into v_res
    from reservations
    where id = p_reservation_id
      and profile_id in (
          select id
          from profiles
          where account_id = my_account_id()
      )
    for update;

    if not found then
        raise exception '예약을 찾을 수 없어요';
    end if;

    if v_res.status = 'cancelled' then
        raise exception '이미 취소된 예약이에요';
    end if;

    select *
    into v_class
    from classes
    where id = v_res.class_id;

    if found then
        if now() >= v_class.start_time then
            raise exception '수업이 이미 시작되어 취소할 수 없어요';
        end if;

        declare
            v_cancel_deadline    timestamptz;
            v_deduct_late        boolean := false;
            v_is_late            boolean := false;
            v_grace_deadline     timestamptz;
            v_same_day_deadline  timestamptz;
            v_effective_deadline timestamptz;
            v_settings           record;
        begin
            if v_class.cancel_deadline_min is not null then
                v_cancel_deadline :=
                    v_class.start_time
                    - make_interval(
                        mins => v_class.cancel_deadline_min
                    );
            else
                v_cancel_deadline :=
                    calc_deadline(
                        v_class.center_id,
                        v_class.class_format,
                        v_class.start_time,
                        'cancel'
                    );

                if v_cancel_deadline is null then
                    v_cancel_deadline := v_class.start_time;
                end if;
            end if;

            v_grace_deadline :=
                least(
                    v_res.created_at + interval '10 minutes',
                    v_class.start_time
                );

            if v_class.allow_cancel is false
               and now() > v_grace_deadline then
                raise exception '이 수업은 예약 취소가 불가능해요';
            end if;

            select *
            into v_settings
            from center_settings
            where center_id = v_class.center_id;

            if v_settings.center_id is not null
               and (
                    v_res.created_at
                    at time zone 'Asia/Seoul'
               )::date = (
                    v_class.start_time
                    at time zone 'Asia/Seoul'
               )::date
               and (
                    v_cancel_deadline
                    at time zone 'Asia/Seoul'
               )::date < (
                    now()
                    at time zone 'Asia/Seoul'
               )::date
            then
                v_same_day_deadline :=
                    v_class.start_time
                    - make_interval(
                        hours => coalesce(
                            v_settings.same_day_change_hours,
                            0
                        ),
                        mins => coalesce(
                            v_settings.same_day_change_minutes,
                            0
                        )
                    );

                v_effective_deadline :=
                    greatest(
                        v_cancel_deadline,
                        v_grace_deadline,
                        v_same_day_deadline
                    );
            else
                v_effective_deadline :=
                    greatest(
                        v_cancel_deadline,
                        v_grace_deadline
                    );
            end if;

            v_is_late := now() > v_effective_deadline;

            v_deduct_late :=
                coalesce(
                    v_settings.deduct_on_late_cancel,
                    false
                );

            if v_is_late and not v_deduct_late then
                raise exception '취소 마감시간이 지났어요';
            end if;

            v_skip_refund :=
                v_is_late
                and v_deduct_late;

            if coalesce(v_settings.waitlist_auto_hours, 0) = 0
               and coalesce(v_settings.waitlist_auto_minutes, 0) = 0 then

                v_can_promote := true;
            else
                v_can_promote :=
                    now()
                    < v_class.start_time
                    - make_interval(
                        hours => v_settings.waitlist_auto_hours,
                        mins => v_settings.waitlist_auto_minutes
                    );
            end if;
        end;
    end if;

    update reservations
    set status = 'cancelled',
        cancel_source = 'MEMBER'
    where id = p_reservation_id;

    if v_res.status = 'confirmed' then
        if not v_skip_refund then
            update memberships
            set remaining_count = remaining_count + 1
            where id = v_res.membership_id
              and status not in ('refunded', 'transferred');
        end if;

        if v_can_promote then
            for v_next in
                select *
                from reservations
                where class_id = v_res.class_id
                  and status = 'waitlisted'
                order by waitlist_order asc
                for update
            loop
                select *
                into v_next_mem
                from memberships m
                where m.id = v_next.membership_id
                  and m.status = 'active'
                  and (
                      m.remaining_count is null
                      or m.remaining_count > 0
                  )
                  and (
                      m.expires_at is null
                      or m.expires_at >= (
                          now()
                          at time zone 'Asia/Seoul'
                      )::date
                  )
                  and (
                      m.starts_at is null
                      or m.starts_at <= (
                          now()
                          at time zone 'Asia/Seoul'
                      )::date
                  )
                  and is_membership_eligible_for_class(
                      m.id,
                      v_res.class_id
                  )
                for update;

                if found then
                    update reservations
                    set status = 'confirmed',
                        waitlist_order = null,
                        membership_consumed = true
                    where id = v_next.id;

                    update memberships
                    set remaining_count = remaining_count - 1
                    where id = v_next_mem.id
                      and remaining_count is not null;

                    v_promoted := true;
                    exit;
                end if;
            end loop;
        end if;
    end if;

    return json_build_object(
        'cancelled', true,
        'waitlist_promoted', v_promoted,
        'deducted', v_skip_refund
    );
end;
$function$;
revoke all on function cancel_reservation(uuid) from public, anon, authenticated, service_role;
grant execute on function cancel_reservation(uuid) to "authenticated";

CREATE OR REPLACE FUNCTION public.cancel_test_payment(p_order_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    v_order record;
begin
    select * into v_order from orders where id = p_order_id for update;
    if not found then
        raise exception '주문을 찾을 수 없어요';
    end if;

    if v_order.profile_id not in (select my_profile_ids()) then
        raise exception '본인 주문만 취소할 수 있어요';
    end if;

    if v_order.payment_provider is distinct from 'mock' then
        raise exception '테스트 결제 취소는 Mock 결제 주문에만 사용할 수 있어요';
    end if;

    if v_order.status = 'done' then
        raise exception '이미 발급된 주문은 취소할 수 없어요';
    end if;

    update orders set status = 'cancelled' where id = p_order_id;

    return json_build_object('cancelled', true);
end;
$function$;
revoke all on function cancel_test_payment(uuid) from public, anon, authenticated, service_role;
grant execute on function cancel_test_payment(uuid) to "authenticated";
grant execute on function cancel_test_payment(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.create_class_safe(p_center_id uuid, p_title text, p_description text, p_start_time timestamp with time zone, p_end_time timestamp with time zone, p_capacity integer, p_allow_goods boolean, p_room_id uuid, p_cancel_deadline_min integer, p_booking_deadline_min integer, p_class_format text, p_pass_selection_mode text, p_allow_cancel boolean DEFAULT true)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_id uuid;
    v_key text;
    v_verb text;
begin
    v_verb := case when p_start_time < now() then 'past_create' else 'create' end;
    v_key := 'schedule.own.' || (case when p_class_format = 'private' then 'private' else 'group' end) || '.' || v_verb;
    if not (has_permission(p_center_id, v_key) or is_platform_admin()) then
        raise exception '이 센터에 수업을 등록할 권한이 없어요';
    end if;

    insert into classes (
        center_id, title, description, start_time, end_time, capacity,
        allow_goods, room_id, cancel_deadline_min, booking_deadline_min,
        class_format, pass_selection_mode, allow_cancel
    ) values (
        p_center_id, p_title, p_description, p_start_time, p_end_time, p_capacity,
        coalesce(p_allow_goods, true), p_room_id, coalesce(p_cancel_deadline_min, 0), p_booking_deadline_min,
        coalesce(p_class_format, 'group'), coalesce(p_pass_selection_mode, 'all'), coalesce(p_allow_cancel, true)
    ) returning id into v_id;

    return v_id;
end;
$function$;
revoke all on function create_class_safe(uuid,text,text,timestamp with time zone,timestamp with time zone,integer,boolean,uuid,integer,integer,text,text,boolean) from public, anon, authenticated, service_role;
grant execute on function create_class_safe(uuid,text,text,timestamp with time zone,timestamp with time zone,integer,boolean,uuid,integer,integer,text,text,boolean) to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.fetch_purchasable_products(p_center_id uuid)
 RETURNS SETOF products
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select p.* from products p
    where p.center_id = p_center_id
      and nicepay_review_center_member_allowed(p.center_id)   -- [NICEPAY 심사 분리]
      -- QA/내부 센터(centers.is_internal)는 그 센터의 회원/관리자만 상품을 조회할 수 있다(UUID를 알아도 일반 계정은 빈 목록)
      and (
        not exists (select 1 from centers c where c.id = p.center_id and c.is_internal)
        or p.center_id in (select my_member_center_ids())
        or p.center_id in (select my_managed_center_ids())
      )
      and p.is_active
      and p.is_on_sale
      and not fixed_expiry_passed(p.expiry_mode, p.expiry_date)   -- [만료 상품] 고정 만료일(KST)이 오늘보다 이전이면 목록에서 제외
      and (
        p.visibility_type = 'all'
        or (
            p.visibility_type = 'grades' and exists (
                select 1 from membership_product_grades mpg
                join center_members cm
                  on cm.center_id = p.center_id
                 and cm.profile_id in (select my_profile_ids())
                 and cm.grade_id = mpg.grade_id
                where mpg.product_id = p.id
            )
        )
        or (
            p.visibility_type = 'selected_members' and exists (
                select 1 from membership_product_members mpm
                join center_members cm
                  on cm.center_id = p.center_id
                 and cm.profile_id in (select my_profile_ids())
                 and cm.id = mpm.center_member_id
                where mpm.product_id = p.id
            )
        )
      )
    order by p.product_kind asc, p.price asc;
$function$;
revoke all on function fetch_purchasable_products(uuid) from public, anon, authenticated, service_role;
grant execute on function fetch_purchasable_products(uuid) to "authenticated";
grant execute on function fetch_purchasable_products(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.filter_eligible_class_ids(p_membership_ids uuid[], p_class_ids uuid[])
 RETURNS uuid[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select coalesce(array_agg(distinct c.id), array[]::uuid[])
    from classes c
    where c.id = any(p_class_ids)
      and exists (
          select 1 from unnest(p_membership_ids) as mid
          where is_membership_eligible_for_class(mid, c.id)
      );
$function$;
revoke all on function filter_eligible_class_ids(uuid[],uuid[]) from public, anon, authenticated, service_role;
grant execute on function filter_eligible_class_ids(uuid[],uuid[]) to "authenticated";

CREATE OR REPLACE FUNCTION public.reserve_class(p_class_id uuid, p_profile_id uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_profile_id    uuid;
    v_class         record;
    v_membership    record;
    v_confirmed     int;
    v_status        text;
    v_wait_order    int;
    v_reservation_id uuid;
    v_day_of_week   int;
    v_local_date    date;
    v_local_time    time;
    v_is_same_day    boolean;
    v_allow_same_day boolean;
    v_book_deadline  timestamptz;
begin
    if p_profile_id is not null then
        select id into v_profile_id from profiles
        where id = p_profile_id and account_id = my_account_id();
    else
        select id into v_profile_id from profiles
        where account_id = my_account_id() and is_primary = true
        limit 1;
    end if;

    if v_profile_id is null then
        raise exception '로그인이 필요하거나 프로필을 찾을 수 없어요';
    end if;

    select * into v_class
    from classes
    where id = p_class_id
    for update;

    if not found then
        raise exception '수업을 찾을 수 없어요';
    end if;

    v_local_date := (v_class.start_time at time zone 'Asia/Seoul')::date;
    v_local_time := (v_class.start_time at time zone 'Asia/Seoul')::time;
    v_day_of_week := extract(dow from (v_class.start_time at time zone 'Asia/Seoul'))::int;

    if v_class.status = 'cancelled' then
        raise exception '폐강된 수업이에요';
    end if;

    if v_class.status = 'closed' then
        raise exception '예약이 마감된 수업이에요';
    end if;

    if not exists (
        select 1
        from centers
        where id = v_class.center_id
          and status = 'approved'
    ) then
        raise exception '아직 승인되지 않은 센터예요';
    end if;

    if now() >= v_class.start_time then
        raise exception '수업이 시작되었습니다.';
    end if;

    v_is_same_day := v_local_date = (now() at time zone 'Asia/Seoul')::date;

    if v_is_same_day and v_class.booking_deadline_min is null then
        select coalesce(allow_same_day_booking, true)
          into v_allow_same_day
        from center_settings
        where center_id = v_class.center_id;

        if not v_allow_same_day then
            raise exception '당일 예약은 허용되지 않아요';
        end if;
    end if;

    if v_class.booking_deadline_min is not null then
        v_book_deadline :=
            v_class.start_time
            - make_interval(mins => v_class.booking_deadline_min);
    else
        v_book_deadline :=
            calc_deadline(
                v_class.center_id,
                v_class.class_format,
                v_class.start_time,
                'book'
            );

        if v_book_deadline is null then
            v_book_deadline := v_class.start_time;
        end if;

        if v_is_same_day then
            v_book_deadline := v_class.start_time;
        end if;
    end if;

    if now() > v_book_deadline then
        raise exception '예약 마감시간이 지났어요';
    end if;

    declare
        v_open_deadline timestamptz;
    begin
        v_open_deadline :=
            calc_deadline(
                v_class.center_id,
                v_class.class_format,
                v_class.start_time,
                'open'
            );

        if v_open_deadline is not null
           and now() < v_open_deadline then
            raise exception '아직 예약이 열리지 않았어요';
        end if;
    end;

    declare
        v_daily_enabled boolean;
        v_daily_limit   int;
        v_daily_count   int;
    begin
        select daily_book_limit_enabled, daily_book_limit
          into v_daily_enabled, v_daily_limit
        from center_settings
        where center_id = v_class.center_id;

        if coalesce(v_daily_enabled, false)
           and v_daily_limit is not null then perform pg_advisory_xact_lock(hashtextextended('daily-limit:' || v_profile_id::text || ':' || v_local_date::text, 0)); -- limit-race-lock

            select count(*)
              into v_daily_count
            from reservations r
            join classes c on c.id = r.class_id
            where r.profile_id = v_profile_id
              and c.center_id = v_class.center_id
              and (c.start_time at time zone 'Asia/Seoul')::date = v_local_date
              and r.status in ('confirmed', 'waitlisted');

            if v_daily_count >= v_daily_limit then
                raise exception
                    '하루 예약 가능 횟수(%회)를 초과했어요',
                    v_daily_limit;
            end if;
        end if;
    end;

    if exists (
        select 1
        from center_holidays
        where center_id = v_class.center_id
          and holiday_date = v_local_date
    ) then
        raise exception '센터 휴무일이라 예약할 수 없어요';
    end if;

    if v_class.class_format = 'private' then
        declare
            v_pmc_enabled boolean;
            v_pmc_limit   int;
            v_concurrent  int;
        begin
            select private_max_concurrent_enabled, private_max_concurrent
              into v_pmc_enabled, v_pmc_limit
            from center_settings
            where center_id = v_class.center_id;

            if coalesce(v_pmc_enabled, false)
               and v_pmc_limit is not null then perform pg_advisory_xact_lock(hashtextextended('private-concurrent:' || v_class.center_id::text, 0)); -- limit-race-lock

                select count(*)
                  into v_concurrent
                from classes c2
                join reservations r2
                  on r2.class_id = c2.id
                 and r2.status = 'confirmed'
                where c2.center_id = v_class.center_id
                  and c2.class_format = 'private'
                  and c2.id <> v_class.id
                  and c2.status <> 'cancelled'
                  and c2.start_time < v_class.end_time
                  and c2.end_time > v_class.start_time;

                if v_concurrent >= v_pmc_limit then
                    raise exception
                        '같은 시간대에 진행 가능한 프라이빗 수업이 이미 다 찼어요(최대 %건)',
                        v_pmc_limit;
                end if;
            end if;
        end;
    end if;

    if exists (
        select 1
        from reservations
        where class_id = p_class_id
          and profile_id = v_profile_id
          and status in ('confirmed', 'waitlisted')
    ) then
        raise exception '이미 예약(또는 대기)한 수업이에요';
    end if;

    select m.*
      into v_membership
    from memberships m
    where m.profile_id = v_profile_id
      and m.center_id = v_class.center_id
      and m.status = 'active'
      and (m.remaining_count is null or m.remaining_count > 0)
      and (
            m.expires_at is null
            or m.expires_at >= (now() at time zone 'Asia/Seoul')::date
      )
      and (
            m.starts_at is null
            or m.starts_at <= (now() at time zone 'Asia/Seoul')::date
      )
      and is_membership_eligible_for_class(m.id, v_class.id)
    order by m.expires_at asc
    limit 1
    for update;

    if not found then
        raise exception
            '이 수업에 사용할 수 있는 수강권이 없어요 (잔여횟수/기간/예약조건을 확인해주세요)';
    end if;

    select count(*)
      into v_confirmed
    from reservations
    where class_id = p_class_id
      and status = 'confirmed';

    if v_confirmed < v_class.capacity then
        v_status := 'confirmed';

        update memberships
        set remaining_count = remaining_count - 1
        where id = v_membership.id;

        insert into reservations (
            class_id,
            profile_id,
            membership_id,
            status,
            membership_consumed
        )
        values (
            p_class_id,
            v_profile_id,
            v_membership.id,
            'confirmed',
            true
        )
        returning id into v_reservation_id;

    else
        if v_class.class_format = 'private' then
            raise exception '이미 다른 회원이 예약한 프라이빗 수업이에요';
        end if;

        declare
            v_weekly_limit int;
            v_week_start   date;
            v_week_count   int;
        begin
            select waitlist_weekly_limit
              into v_weekly_limit
            from center_settings
            where center_id = v_class.center_id;

            if coalesce(v_weekly_limit, 0) = 0 then
                raise exception
                    '이 수업은 정원이 찼고, 이 센터는 대기예약을 사용하지 않아요';
            end if;

            v_week_start := date_trunc('week', v_local_date)::date;

            select count(*)
              into v_week_count
            from reservations r
            join classes c on c.id = r.class_id
            where r.profile_id = v_profile_id
              and c.center_id = v_class.center_id
              and r.status = 'waitlisted'
              and (c.start_time at time zone 'Asia/Seoul')::date >= v_week_start
              and (c.start_time at time zone 'Asia/Seoul')::date < v_week_start + 7;

            if v_week_count >= v_weekly_limit then
                raise exception
                    '이번 주 대기예약 가능 횟수(%회)를 초과했어요',
                    v_weekly_limit;
            end if;
        end;

        v_status := 'waitlisted';

        select coalesce(max(waitlist_order), 0) + 1
          into v_wait_order
        from reservations
        where class_id = p_class_id
          and status = 'waitlisted';

        insert into reservations (
            class_id,
            profile_id,
            membership_id,
            status,
            waitlist_order,
            membership_consumed
        )
        values (
            p_class_id,
            v_profile_id,
            v_membership.id,
            'waitlisted',
            v_wait_order,
            false
        )
        returning id into v_reservation_id;
    end if;

    return json_build_object(
        'status', v_status,
        'reservation_id', v_reservation_id
    );
end;
$function$;
revoke all on function reserve_class(uuid,uuid) from public, anon, authenticated, service_role;
grant execute on function reserve_class(uuid,uuid) to "authenticated";

CREATE OR REPLACE FUNCTION public.reserve_with_goods(p_class_id uuid, p_profile_id uuid DEFAULT NULL::uuid, p_membership_id uuid DEFAULT NULL::uuid, p_goods_membership_id uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_profile_id  uuid;
    v_class       classes;
    v_goods       memberships;
    v_goods_prod  products;
    v_profile     profiles;
    v_result      json;
    v_res_id      uuid;
    v_res_status  text;
    v_size        text;
    v_size_source text := 'none';
    v_unlimited   boolean := false;
    v_usage_state text;
begin
    if p_profile_id is not null then
        select id
        into v_profile_id
        from profiles
        where id = p_profile_id
          and account_id = my_account_id();
    else
        select id
        into v_profile_id
        from profiles
        where account_id = my_account_id()
          and is_primary = true
        limit 1;
    end if;

    if v_profile_id is null then
        raise exception '본인 계정의 프로필만 예약할 수 있어요';
    end if;

    if p_goods_membership_id is not null then
        select *
        into v_class
        from classes
        where id = p_class_id;

        if not found then
            raise exception '수업을 찾을 수 없어요';
        end if;

        if not coalesce(v_class.allow_goods, false) then
            raise exception '이 수업은 대여상품을 사용할 수 없어요';
        end if;

        select *
        into v_goods
        from memberships
        where id = p_goods_membership_id
        for update;

        if not found
           or v_goods.profile_id <> v_profile_id
           or v_goods.center_id <> v_class.center_id
           or v_goods.status <> 'active'
           or (
               v_goods.expires_at is not null
               and v_goods.expires_at < (
                   now()
                   at time zone 'Asia/Seoul'
               )::date
           )
           or (
               v_goods.starts_at is not null
               and v_goods.starts_at > (
                   now()
                   at time zone 'Asia/Seoul'
               )::date
           ) then
            raise exception '사용할 수 없는 상품이에요';
        end if;

        select *
        into v_goods_prod
        from products
        where id = v_goods.product_id;

        if not found
           or v_goods_prod.product_kind <> 'goods' then
            raise exception '대여상품만 선택할 수 있어요';
        end if;

        v_unlimited :=
            coalesce(
                v_goods_prod.unlimited,
                false
            );

        if not v_unlimited
           and coalesce(v_goods.remaining_count, 0) <= 0 then
            raise exception '남은 횟수가 없는 상품이에요';
        end if;

        if nullif(
            trim(coalesce(v_goods.selected_size, '')),
            ''
        ) is not null then
            v_size := trim(v_goods.selected_size);
            v_size_source := 'membership';
        else
            select *
            into v_profile
            from profiles
            where id = v_profile_id;

            if nullif(
                trim(coalesce(v_profile.shoe_size, '')),
                ''
            ) is not null then
                v_size := trim(v_profile.shoe_size);
                v_size_source := 'profile';
            end if;
        end if;
    end if;

    if p_membership_id is null then
        v_result :=
            reserve_class(
                p_class_id,
                v_profile_id
            );
    else
        v_result :=
            reserve_with_membership(
                p_class_id,
                v_profile_id,
                p_membership_id
            );
    end if;

    if p_goods_membership_id is null then
        return v_result;
    end if;

    v_res_id :=
        (v_result->>'reservation_id')::uuid;

    v_res_status :=
        v_result->>'status';

    if v_res_status = 'confirmed' then
        if not v_unlimited then
            update memberships
            set remaining_count = remaining_count - 1
            where id = p_goods_membership_id
              and remaining_count is not null;
        end if;

        v_usage_state := 'deducted';
    else
        v_usage_state := 'pending';
    end if;

    insert into reservation_goods_usages (
        reservation_id,
        goods_membership_id,
        center_id,
        profile_id,
        product_name_snapshot,
        size_snapshot,
        size_source,
        unlimited,
        status,
        deducted_at
    )
    values (
        v_res_id,
        p_goods_membership_id,
        v_goods.center_id,
        v_profile_id,
        v_goods.product_name,
        v_size,
        v_size_source,
        v_unlimited,
        v_usage_state,
        case
            when v_usage_state = 'deducted'
                then now()
            else null
        end
    );

    return (
        v_result::jsonb
        || jsonb_build_object(
            'goods_status',
            v_usage_state
        )
    )::json;
end;
$function$;
revoke all on function reserve_with_goods(uuid,uuid,uuid,uuid) from public, anon, authenticated, service_role;
grant execute on function reserve_with_goods(uuid,uuid,uuid,uuid) to "authenticated";
grant execute on function reserve_with_goods(uuid,uuid,uuid,uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.reserve_with_membership(p_class_id uuid, p_profile_id uuid, p_membership_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_class record;
    v_mem record;
    v_confirmed int;
    v_status text;
    v_order int;
    v_reservation_id uuid;
    v_local_date date;
    v_day_of_week int;
    v_local_time time;
    v_is_same_day    boolean;
    v_allow_same_day boolean;
    v_book_deadline  timestamptz;
begin
    if not exists (
        select 1 from profiles where id = p_profile_id and account_id = my_account_id()
    ) then
        raise exception '본인 계정의 프로필만 예약할 수 있어요';
    end if;

    select * into v_class from classes where id = p_class_id for update;
    if not found then raise exception '수업을 찾을 수 없어요'; end if;
    if v_class.status = 'cancelled' then raise exception '폐강된 수업이에요'; end if;
    if v_class.status = 'closed' then raise exception '예약이 마감된 수업이에요'; end if;

    v_local_date := (v_class.start_time at time zone 'Asia/Seoul')::date;
    v_local_time := (v_class.start_time at time zone 'Asia/Seoul')::time;
    v_day_of_week := extract(dow from (v_class.start_time at time zone 'Asia/Seoul'))::int;

    if now() >= v_class.start_time then
        raise exception '수업이 시작되었습니다.';
    end if;

    -- 당일예약 버그 수정 — reserve_class()와 완전히 동일한 정책(위 파일 상단 설명 참고).
    v_is_same_day := v_local_date = (now() at time zone 'Asia/Seoul')::date;

    if v_is_same_day and v_class.booking_deadline_min is null then
        select coalesce(allow_same_day_booking, true) into v_allow_same_day
        from center_settings where center_id = v_class.center_id;
        if not v_allow_same_day then
            raise exception '당일 예약은 허용되지 않아요';
        end if;
    end if;

    if v_class.booking_deadline_min is not null then
        v_book_deadline := v_class.start_time - make_interval(mins => v_class.booking_deadline_min);
    else
        v_book_deadline := calc_deadline(v_class.center_id, v_class.class_format, v_class.start_time, 'book');
        if v_book_deadline is null then
            v_book_deadline := v_class.start_time;
        end if;
        if v_is_same_day then
            v_book_deadline := v_class.start_time;
        end if;
    end if;
    if now() > v_book_deadline then
        raise exception '예약 마감시간이 지났어요';
    end if;

    declare
        v_open_deadline timestamptz;
    begin
        v_open_deadline := calc_deadline(v_class.center_id, v_class.class_format, v_class.start_time, 'open');
        if v_open_deadline is not null and now() < v_open_deadline then
            raise exception '아직 예약이 열리지 않았어요';
        end if;
    end;

    declare
        v_daily_enabled boolean;
        v_daily_limit   int;
        v_daily_count   int;
    begin
        select daily_book_limit_enabled, daily_book_limit
          into v_daily_enabled, v_daily_limit
        from center_settings where center_id = v_class.center_id;

        if coalesce(v_daily_enabled, false) and v_daily_limit is not null then perform pg_advisory_xact_lock(hashtextextended('daily-limit:' || p_profile_id::text || ':' || v_local_date::text, 0)); -- limit-race-lock
            select count(*) into v_daily_count
            from reservations r
            join classes c on c.id = r.class_id
            where r.profile_id = p_profile_id
              and c.center_id = v_class.center_id
              and (c.start_time at time zone 'Asia/Seoul')::date = v_local_date
              and r.status in ('confirmed', 'waitlisted');

            if v_daily_count >= v_daily_limit then
                raise exception '하루 예약 가능 횟수(%회)를 초과했어요', v_daily_limit;
            end if;
        end if;
    end;

    if exists (
        select 1 from center_holidays
        where center_id = v_class.center_id
          and holiday_date = v_local_date
    ) then
        raise exception '센터 휴무일이라 예약할 수 없어요';
    end if;

    if v_class.class_format = 'private' then
        declare
            v_pmc_enabled boolean;
            v_pmc_limit   int;
            v_concurrent  int;
        begin
            select private_max_concurrent_enabled, private_max_concurrent
              into v_pmc_enabled, v_pmc_limit
            from center_settings where center_id = v_class.center_id;

            if coalesce(v_pmc_enabled, false) and v_pmc_limit is not null then perform pg_advisory_xact_lock(hashtextextended('private-concurrent:' || v_class.center_id::text, 0)); -- limit-race-lock
                select count(*) into v_concurrent
                from classes c2
                join reservations r2 on r2.class_id = c2.id and r2.status = 'confirmed'
                where c2.center_id = v_class.center_id
                  and c2.class_format = 'private'
                  and c2.id <> v_class.id
                  and c2.status <> 'cancelled'
                  and c2.start_time < v_class.end_time
                  and c2.end_time > v_class.start_time;

                if v_concurrent >= v_pmc_limit then
                    raise exception '같은 시간대에 진행 가능한 프라이빗 수업이 이미 다 찼어요(최대 %건)', v_pmc_limit;
                end if;
            end if;
        end;
    end if;

    select m.* into v_mem
    from memberships m
    where m.id = p_membership_id
      and m.center_id = v_class.center_id
      and m.status = 'active'
      and (m.remaining_count is null or m.remaining_count > 0)
      and (m.expires_at is null or m.expires_at >= (now() at time zone 'Asia/Seoul')::date)
      and (m.starts_at is null or m.starts_at <= (now() at time zone 'Asia/Seoul')::date)
      and m.profile_id in (select id from profiles where account_id = my_account_id())
      and is_membership_eligible_for_class(m.id, v_class.id)
    for update;
    if not found then
        raise exception '사용할 수 없는 수강권이에요';
    end if;

    if exists (
        select 1 from reservations
        where class_id = p_class_id and profile_id = p_profile_id
          and status in ('confirmed', 'waitlisted', 'attended')
    ) then
        raise exception '이미 예약한 수업이에요';
    end if;

    select count(*) into v_confirmed
    from reservations
    where class_id = p_class_id and status in ('confirmed', 'attended');

    if v_confirmed >= v_class.capacity then
        if v_class.class_format = 'private' then
            raise exception '이미 다른 회원이 예약한 프라이빗 수업이에요';
        end if;

        declare
            v_weekly_limit int;
            v_week_start   date;
            v_week_count   int;
        begin
            select waitlist_weekly_limit into v_weekly_limit
            from center_settings where center_id = v_class.center_id;

            if coalesce(v_weekly_limit, 0) = 0 then
                raise exception '이 수업은 정원이 찼고, 이 센터는 대기예약을 사용하지 않아요';
            end if;

            v_week_start := date_trunc('week', v_local_date)::date;
            select count(*) into v_week_count
            from reservations r
            join classes c on c.id = r.class_id
            where r.profile_id = p_profile_id
              and c.center_id = v_class.center_id
              and r.status = 'waitlisted'
              and (c.start_time at time zone 'Asia/Seoul')::date >= v_week_start
              and (c.start_time at time zone 'Asia/Seoul')::date < v_week_start + 7;

            if v_week_count >= v_weekly_limit then
                raise exception '이번 주 대기예약 가능 횟수(%회)를 초과했어요', v_weekly_limit;
            end if;
        end;

        select coalesce(max(waitlist_order), 0) + 1 into v_order
        from reservations where class_id = p_class_id and status = 'waitlisted';
        v_status := 'waitlisted';
        insert into reservations (
            class_id, profile_id, membership_id, status, waitlist_order,
            reservation_type, reservation_source, created_by_account_id, membership_consumed
        )
        values (
            p_class_id, p_profile_id, p_membership_id, v_status, v_order,
            'MEMBER', 'USER', my_account_id(), false
        )
        returning id into v_reservation_id;
    else
        v_status := 'confirmed';
        insert into reservations (
            class_id, profile_id, membership_id, status,
            reservation_type, reservation_source, created_by_account_id, membership_consumed
        )
        values (
            p_class_id, p_profile_id, p_membership_id, v_status,
            'MEMBER', 'USER', my_account_id(), true
        )
        returning id into v_reservation_id;
        update memberships set remaining_count = remaining_count - 1
        where id = p_membership_id and remaining_count is not null;
    end if;

    return json_build_object('status', v_status, 'waitlist_order', v_order, 'reservation_id', v_reservation_id);
end;
$function$;
revoke all on function reserve_with_membership(uuid,uuid,uuid) from public, anon, authenticated, service_role;
grant execute on function reserve_with_membership(uuid,uuid,uuid) to "authenticated";

-- === 주문·결제·수강권 ===
CREATE OR REPLACE FUNCTION public._issue_membership_and_record_payment(p_order orders, p_provider_ref text, p_memo text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_product           record;
    v_membership_id     uuid;
    v_count             int;
    v_expires           date;
    v_starts            date;
    v_rm                record;
    v_expected_amount   int;
    v_auto              jsonb;
begin
    v_count := null;
    v_expires := null;
    v_starts := (now() at time zone 'Asia/Seoul')::date;
    if p_order.product_id is not null then
        select * into v_product from products where id = p_order.product_id;
        if found then
            if not member_can_purchase_product(p_order.product_id, p_order.profile_id) then
                raise exception '이 수강권을 구매할 수 있는 대상이 아닙니다.';
            end if;

            if coalesce(v_product.purchase_count_selectable, false) then
                if p_order.selected_count is null or p_order.selected_count < 1 then
                    raise exception '구매 횟수 정보가 없는 주문이에요(관리자 문의)';
                end if;
                v_count := p_order.selected_count;
            else
                v_count := case when v_product.unlimited_pass then null else v_product.total_count end;
            end if;

            if v_product.expiry_mode = 'rolling_month' then
                select * into v_rm from calc_rolling_month_dates(now(), v_product.rolling_month_cutoff_day);
                v_expires := v_rm.expires_at;
                if not coalesce(v_product.rolling_month_allow_early_use, false) then
                    v_starts := v_rm.starts_at;
                end if;
            else
                v_expires := case v_product.expiry_mode
                    when 'date' then v_product.expiry_date
                    when 'days' then ((now() + (coalesce(v_product.expiry_days, 0) || ' days')::interval) at time zone 'Asia/Seoul')::date
                    else null
                end;
            end if;

            v_expected_amount := _order_expected_amount(p_order, true);
            if p_order.amount is distinct from v_expected_amount then
                raise exception '주문 금액이 상품 가격과 일치하지 않아요(관리자 문의)';
            end if;
        end if;
    end if;

    update orders set status = 'paid', paid_at = now() where id = p_order.id;

    insert into memberships (
        profile_id, center_id, product_id, product_name,
        pass_type, total_count, remaining_count, expires_at, starts_at, status,
        bound_day_of_week, bound_start_time, selected_size, auto_book_requested
    ) values (
        p_order.profile_id, p_order.center_id, p_order.product_id, p_order.product_name,
        'count', v_count, v_count, v_expires, v_starts, 'active',
        p_order.selected_day_of_week, p_order.selected_start_time, p_order.selected_size,
        coalesce(p_order.auto_book, false)
    ) returning id into v_membership_id;

    insert into payments (
        center_id, profile_id, membership_id, order_id,
        sale_type, revenue_category,
        card_amount, cash_amount, transfer_amount, point_amount,
        total_amount, unpaid_amount, pg_transaction_id, paid_at, status, memo, payment_provider
    ) values (
        p_order.center_id, p_order.profile_id, v_membership_id, p_order.id,
        'new', 'membership',
        p_order.amount, 0, 0, 0,
        p_order.amount, 0, p_provider_ref, now(), 'paid',
        p_memo, case when p_order.payment_provider = 'nicepay' then 'nicepay' else null end
    );

    if p_order.member_coupon_id is not null then
        update member_coupons
           set status = 'used', used_at = now(), order_id = p_order.id
         where id = p_order.member_coupon_id;
    end if;

    v_auto := _order_auto_book(v_membership_id, coalesce(p_order.auto_book, false));

    update orders set status = 'done' where id = p_order.id;

    return (jsonb_build_object('membership_id', v_membership_id, 'amount', p_order.amount) || v_auto)::json;
end;
$function$;
revoke all on function _issue_membership_and_record_payment(orders,text,text) from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public._order_expiry_protected(p_order_id uuid, p_product_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select exists (select 1 from order_expiry_resolutions r where r.order_id = p_order_id)
        or coalesce((select fixed_expiry_passed(p.expiry_mode, p.expiry_date) from products p where p.id = p_product_id), false)
$function$;
revoke all on function _order_expiry_protected(uuid,uuid) from public, anon, authenticated, service_role;
grant execute on function _order_expiry_protected(uuid,uuid) to "anon";
grant execute on function _order_expiry_protected(uuid,uuid) to "authenticated";
grant execute on function _order_expiry_protected(uuid,uuid) to "service_role";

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
revoke all on function _refund_membership_core(uuid,uuid,boolean,boolean) from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.bank_transfer_checkout_available(p_center_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select public.bank_transfer_enabled() and coalesce(public.center_accepts_bank_transfer(p_center_id), false)
$function$;
revoke all on function bank_transfer_checkout_available(uuid) from public, anon, authenticated, service_role;
grant execute on function bank_transfer_checkout_available(uuid) to "authenticated";
grant execute on function bank_transfer_checkout_available(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.bank_transfer_enabled()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select coalesce((select s.enabled from public.bank_transfer_settings s where s.singleton), false)
$function$;
revoke all on function bank_transfer_enabled() from public, anon, authenticated, service_role;
grant execute on function bank_transfer_enabled() to "authenticated";
grant execute on function bank_transfer_enabled() to "service_role";

CREATE OR REPLACE FUNCTION public.center_accepts_bank_transfer(p_center_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
    select auth.uid() is not null
       and exists (
            select 1 from public.center_deposit_accounts d join public.centers c on c.id = d.center_id
             where d.center_id = p_center_id and d.is_active and c.status = 'approved')
$function$;
revoke all on function center_accepts_bank_transfer(uuid) from public, anon, authenticated, service_role;
grant execute on function center_accepts_bank_transfer(uuid) to "authenticated";
grant execute on function center_accepts_bank_transfer(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.collect_unpaid_payment(p_original_payment_id uuid, p_card_amount numeric, p_cash_amount numeric, p_transfer_amount numeric, p_point_amount numeric, p_paid_at timestamp with time zone, p_memo text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_orig       payments%rowtype;
    v_collected  numeric;
    v_new_id     uuid;
    v_amt        numeric;
begin
    select * into v_orig from payments where id = p_original_payment_id for update;
    if not found then
        raise exception '원본 결제를 찾을 수 없어요';
    end if;
    if not (has_permission(v_orig.center_id, 'pass.payment.create') or is_platform_admin()) then
        raise exception '매출을 등록할 권한이 없어요';
    end if;
    if v_orig.sale_type in ('unpaid_pay', 'refund') then
        raise exception '이 결제는 미수금 회수 대상이 아니에요';
    end if;
    if coalesce(v_orig.unpaid_amount, 0) <= 0 then
        raise exception '이 결제는 미수금이 없어요';
    end if;

    foreach v_amt in array array[p_card_amount, p_cash_amount, p_transfer_amount, p_point_amount] loop
        if v_amt is not null and (v_amt < 0 or v_amt <> trunc(v_amt)) then
            raise exception '받은 금액은 0 이상의 원 단위 정수로 입력해주세요';
        end if;
    end loop;

    v_collected := coalesce(p_card_amount, 0) + coalesce(p_cash_amount, 0)
                 + coalesce(p_transfer_amount, 0) + coalesce(p_point_amount, 0);
    if v_collected <= 0 then
        raise exception '받은 금액을 입력해주세요';
    end if;
    if v_collected > v_orig.unpaid_amount then
        raise exception '받은 금액(%원)이 남은 미수금(%원)보다 커요', v_collected::bigint, v_orig.unpaid_amount;
    end if;

    insert into payments (
        center_id, profile_id, membership_id, sale_type, revenue_category,
        card_amount, cash_amount, transfer_amount, point_amount,
        total_amount, unpaid_amount, trainer_account_id, paid_at, memo, status,
        linked_unpaid_payment_id
    ) values (
        v_orig.center_id, v_orig.profile_id, v_orig.membership_id, 'unpaid_pay', v_orig.revenue_category,
        coalesce(p_card_amount, 0), coalesce(p_cash_amount, 0), coalesce(p_transfer_amount, 0), coalesce(p_point_amount, 0),
        v_collected, 0, v_orig.trainer_account_id, p_paid_at, p_memo, 'paid',
        p_original_payment_id
    ) returning id into v_new_id;

    update payments
    set unpaid_amount = unpaid_amount - v_collected::int
    where id = p_original_payment_id;

    return v_new_id;
end;
$function$;
revoke all on function collect_unpaid_payment(uuid,numeric,numeric,numeric,numeric,timestamp with time zone,text) from public, anon, authenticated, service_role;
grant execute on function collect_unpaid_payment(uuid,numeric,numeric,numeric,numeric,timestamp with time zone,text) to "authenticated";

CREATE OR REPLACE FUNCTION public.confirm_nicepay_payment(p_order_id uuid, p_claim_id uuid, p_tid text, p_amount integer)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_order  orders;
    v_result json;
    v_pay    int;
begin
    select * into v_order from orders where id = p_order_id for update;
    if not found then
        raise exception '주문을 찾을 수 없어요';
    end if;
    if v_order.payment_provider is distinct from 'nicepay' then
        raise exception 'NICEPAY 결제 확정은 NICEPAY 주문에만 사용할 수 있어요';
    end if;
    if p_tid is null or btrim(p_tid) = '' or length(p_tid) > 64 then
        raise exception '거래번호가 올바르지 않아요';
    end if;

    -- 멱등: 이미 완료된 주문은 같은 거래번호일 때만 성공으로 돌려준다(다른 거래로 덮어쓰기/중복 발급 없음).
    if v_order.status = 'done' then
        if v_order.pg_tid is distinct from p_tid then
            raise exception '이미 다른 거래로 완료된 주문이에요';
        end if;
        return json_build_object('already_done', true);
    end if;
    if v_order.status <> 'approving' then
        raise exception '승인 처리 중인 주문이 아니에요';
    end if;
    if v_order.pg_claim_id is distinct from p_claim_id then
        raise exception '승인 선점이 일치하지 않아요';
    end if;
    if v_order.pg_review_at is not null and coalesce(current_setting('app.nicepay_review_ok', true), '') <> 'on' then
        raise exception '운영자 확인 대기 중인 주문은 수동 확정 절차로만 확정할 수 있어요';
    end if;
    if v_order.amount is distinct from p_amount then
        raise exception '결제 금액이 주문 금액과 일치하지 않아요';
    end if;
    if not exists (select 1 from nicepay_pg_approvals a where a.order_id = p_order_id and a.claim_id = p_claim_id and a.tid = p_tid and a.amount = p_amount) then
        raise exception '서버가 검증한 PG 승인 기록이 없어요';
    end if;

    perform set_config('app.nicepay_write', 'on', true);
    update orders set pg_tid = p_tid where id = p_order_id;   -- 유일 인덱스: 다른 주문이 쓴 거래번호면 여기서 실패(확정 전에 롤백)
    select * into v_order from orders where id = p_order_id;

    v_result := _issue_membership_and_record_payment(v_order, p_tid, '실 결제(nicepay) 자동 발급');

    -- 사후 검증: 이 주문의 결제 기록이 정확히 1건이고 provider/거래번호/금액이 주문과 일치해야 한다(아니면 전체 롤백 = 수강권도 없음).
    select count(*) into v_pay from payments
     where order_id = p_order_id and sale_type = 'new' and payment_provider = 'nicepay' and pg_transaction_id = p_tid and total_amount = v_order.amount;
    if v_pay <> 1 or (select count(*) from payments where order_id = p_order_id and sale_type = 'new') <> 1 then
        raise exception '결제 기록이 주문과 일치하지 않아요(provider/거래번호/금액)';
    end if;
    update orders set pg_review_reason = null, pg_review_at = null where id = p_order_id;
    perform set_config('app.nicepay_write', '', true);
    return (jsonb_build_object('already_done', false) || v_result::jsonb)::json;
end;
$function$;
revoke all on function confirm_nicepay_payment(uuid,uuid,text,integer) from public, anon, authenticated, service_role;
grant execute on function confirm_nicepay_payment(uuid,uuid,text,integer) to "service_role";

CREATE OR REPLACE FUNCTION public.create_order_secure(p_product_id uuid, p_pay_method text DEFAULT NULL::text, p_selected_size text DEFAULT NULL::text, p_point_used integer DEFAULT 0, p_auto_book boolean DEFAULT false, p_provider text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_profile_id uuid;
    v_product    record;
    v_amount     int;
    v_order_id   uuid;
begin
    -- 대표 프로필 우선, 없으면 가장 먼저 만든 프로필 (기존 lib/orders.ts의 createOrder와
    -- 동일한 선택 규칙)
    select id into v_profile_id from profiles
    where account_id = my_account_id()
    order by is_primary desc, created_at asc
    limit 1;
    if v_profile_id is null then
        raise exception '프로필을 찾을 수 없어요. 프로필 관리에서 프로필을 만들어주세요.';
    end if;

    select * into v_product from products where id = p_product_id;
    if not found then
        raise exception '상품을 찾을 수 없어요';
    end if;
    if not v_product.is_active or not v_product.is_on_sale then
        raise exception '지금은 구매할 수 없는 상품이에요';
    end if;
    -- [만료 상품] 고정 만료일(KST)이 지난 상품은 신규 주문을 만들 수 없다(이미 만든 pending 주문의 확정·발급은 이 함수와 무관하게 그대로 진행된다).
    if fixed_expiry_passed(v_product.expiry_mode, v_product.expiry_date) then
        raise exception '판매 기간이 지난 상품이라 구매할 수 없어요';
    end if;

    if p_provider is not null and p_provider not in ('mock', 'toss', 'portone', 'nicepay') then
        raise exception '잘못된 결제 provider예요';
    end if;

    -- 포인트는 여기서 직접 차감(use_points가 실제 잔액을 확인·차감·로그까지 원자적으로
    -- 처리) — 클라이언트가 미리 차감해두고 "이만큼 썼다"고 주장하는 값을 그대로 믿지
    -- 않는다. 잔액 부족이면 use_points가 예외를 던져 여기서 전체 롤백된다.
    if p_point_used > 0 then
        perform use_points(v_product.center_id, v_profile_id, p_point_used);
    end if;

    v_amount := v_product.price - greatest(p_point_used, 0);
    if v_amount < 0 then
        raise exception '포인트 사용액이 상품 가격을 초과할 수 없어요';
    end if;

    insert into orders (
        center_id, profile_id, product_id, product_name, amount,
        pay_method, selected_size, auto_book, payment_provider,
        status, verified
    ) values (
        v_product.center_id, v_profile_id, v_product.id, v_product.name, v_amount,
        p_pay_method, p_selected_size, coalesce(p_auto_book, false), p_provider,
        'pending', true
    ) returning id into v_order_id;

    return v_order_id;
end;
$function$;
revoke all on function create_order_secure(uuid,text,text,integer,boolean,text) from public, anon, authenticated, service_role;
grant execute on function create_order_secure(uuid,text,text,integer,boolean,text) to "authenticated";

CREATE OR REPLACE FUNCTION public.enforce_center_nicepay_review_admin_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if (tg_op = 'INSERT' and new.is_nicepay_review) or (tg_op = 'UPDATE' and new.is_nicepay_review is distinct from old.is_nicepay_review) then
    if nicepay_is_client_request() and not is_platform_admin() then
      raise exception '이 값은 운영자만 변경할 수 있어요';
    end if;
  end if;
  return new;
end $function$;
revoke all on function enforce_center_nicepay_review_admin_only() from public, anon, authenticated, service_role;
grant execute on function enforce_center_nicepay_review_admin_only() to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.enforce_nicepay_review_access_admin_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if (tg_op = 'INSERT' and new.nicepay_review_access)
     or (tg_op = 'UPDATE' and new.nicepay_review_access is distinct from old.nicepay_review_access) then
    if nicepay_is_client_request() and not is_platform_admin() then raise exception '이 값은 운영자만 변경할 수 있어요'; end if;
  end if;
  return new;
end $function$;
revoke all on function enforce_nicepay_review_access_admin_only() from public, anon, authenticated, service_role;
grant execute on function enforce_nicepay_review_access_admin_only() to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.enforce_nicepay_review_center_grant_valid()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not exists (select 1 from centers c where c.id = new.center_id and c.status = 'approved' and not c.is_internal and not c.is_nicepay_review) then
    raise exception '허용 목록에는 승인된 운영 센터(내부·심사 센터 제외)만 넣을 수 있어요';
  end if;
  if not exists (select 1 from accounts a where a.id = new.account_id and a.nicepay_review_access) then
    raise exception '허용 목록은 NICEPAY 심사관 권한(accounts.nicepay_review_access)이 있는 계정에만 지정할 수 있어요';
  end if;
  return new;
end $function$;
revoke all on function enforce_nicepay_review_center_grant_valid() from public, anon, authenticated, service_role;
grant execute on function enforce_nicepay_review_center_grant_valid() to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.fixed_expiry_passed(p_expiry_mode text, p_expiry_date date)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
    -- 고정 만료일(expiry_mode='date')이 한국 시간(Asia/Seoul) 기준 "오늘"보다 이전이면 true. 오늘·미래·다른 만료 방식(days/rolling_month/none)·정보 없음은 false.
    select coalesce(p_expiry_mode = 'date' and p_expiry_date is not null and p_expiry_date < (now() at time zone 'Asia/Seoul')::date, false);
$function$;
revoke all on function fixed_expiry_passed(text,date) from public, anon, authenticated, service_role;
grant execute on function fixed_expiry_passed(text,date) to public;
grant execute on function fixed_expiry_passed(text,date) to "anon";
grant execute on function fixed_expiry_passed(text,date) to "authenticated";
grant execute on function fixed_expiry_passed(text,date) to "service_role";

CREATE OR REPLACE FUNCTION public.fulfill_order(p_order_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_order      orders;
    v_product    record;
    v_membership_id uuid;
    v_count      int;
    v_expires    date;
    v_starts     date;
    v_rm         record;
    v_expected   int;
    v_auto       jsonb;
begin
    select * into v_order from orders where id = p_order_id for update;
    if not found then
        raise exception '주문을 찾을 수 없어요';
    end if;

    if not (has_permission(v_order.center_id, 'pass.payment.create') or is_platform_admin()) then
        raise exception '이 주문을 처리할 권한이 없어요';
    end if;

    if v_order.status = 'done' then
        return json_build_object('already_done', true);
    end if;

    if v_order.status = 'cancelled' then
        raise exception '취소된 주문은 발급할 수 없어요';
    end if;
    -- fulfill_nicepay_guard begin
    if v_order.payment_provider = 'nicepay' then
        raise exception 'NICEPAY 결제 주문은 PG 승인으로만 발급할 수 있어요';
    end if;
    -- fulfill_nicepay_guard end
    -- expired_order_guard begin (2026-10-31)
    if v_order.product_id is not null
       and coalesce((select fixed_expiry_passed(p.expiry_mode, p.expiry_date) from products p where p.id = v_order.product_id), false)
       and not exists (select 1 from order_expiry_authz a where a.txid = txid_current() and a.order_id = p_order_id) then
        raise exception '판매 기간이 지난 상품의 주문이에요. 주문 관리의 "만료 상품 주문 처리"에서 수납 여부를 확인해 처리해주세요.';
    end if;
    if exists (select 1 from order_expiry_resolutions r where r.order_id = p_order_id) then
        raise exception '만료 상품 주문 처리(미수납 취소/환불)가 기록된 주문은 발급할 수 없어요';
    end if;
    -- expired_order_guard end

    if not coalesce(v_order.verified, false) or v_order.member_coupon_id is not null then
        if v_order.product_id is null then
            raise exception '주문 금액을 확인할 수 없어요. 상품 정보가 없어요 — 센터에서 직접 확인해주세요.';
        end if;

        v_expected := _order_expected_amount(v_order, true);

        if not coalesce(v_order.verified, false) and v_order.amount is distinct from v_expected then
            raise exception '주문 금액이 서버 계산 금액과 달라요 (주문 %원, 확인된 금액 %원) — 쿠폰/포인트를 확인해주세요.',
                v_order.amount, v_expected;
        end if;
    end if;

    v_count := null;
    v_expires := null;
    v_starts := (now() at time zone 'Asia/Seoul')::date;

    if v_order.product_id is not null then
        select * into v_product from products where id = v_order.product_id;
        if found then
            if coalesce(v_product.purchase_count_selectable, false) then
                if v_order.selected_count is null or v_order.selected_count < 1 then
                    raise exception '구매 횟수 정보가 없는 주문이에요(관리자 문의)';
                end if;
                v_count := v_order.selected_count;
            else
                v_count := case when v_product.unlimited_pass then null else v_product.total_count end;
            end if;

            if v_product.expiry_mode = 'rolling_month' then
                select * into v_rm from calc_rolling_month_dates(now(), v_product.rolling_month_cutoff_day);
                v_expires := v_rm.expires_at;
                if not coalesce(v_product.rolling_month_allow_early_use, false) then
                    v_starts := v_rm.starts_at;
                end if;
            else
                v_expires := case v_product.expiry_mode
                    when 'date' then v_product.expiry_date
                    when 'days' then ((now() + (coalesce(v_product.expiry_days, 0) || ' days')::interval) at time zone 'Asia/Seoul')::date
                    else null
                end;
            end if;
        end if;
    end if;

    if exists (select 1 from order_expiry_authz a where a.txid = txid_current() and a.order_id = p_order_id) then
        v_expires := (select a.new_expires_on from order_expiry_authz a where a.txid = txid_current() and a.order_id = p_order_id limit 1);   -- 만료 상품 주문 처리(이용기간 조정): 이 주문의 수강권에만 적용
    end if;
    insert into memberships (
        profile_id, center_id, product_id, product_name,
        pass_type, total_count, remaining_count, expires_at, starts_at, status,
        bound_day_of_week, bound_start_time, selected_size, auto_book_requested
    ) values (
        v_order.profile_id, v_order.center_id, v_order.product_id, v_order.product_name,
        'count', v_count, v_count, v_expires, v_starts, 'active',
        v_order.selected_day_of_week, v_order.selected_start_time, v_order.selected_size,
        coalesce(v_order.auto_book, false)
    ) returning id into v_membership_id;

    insert into payments (
        center_id, profile_id, membership_id, order_id,
        sale_type, revenue_category,
        card_amount, cash_amount, transfer_amount, point_amount, direct_amount,
        total_amount, unpaid_amount, paid_at, status, memo
    ) values (
        v_order.center_id, v_order.profile_id, v_membership_id, v_order.id,
        'new', 'membership',
        case when v_order.pay_method in ('card','kakao','toss') then v_order.amount else 0 end,
        0,
        case when v_order.pay_method = 'transfer' then v_order.amount else 0 end,
        0,
        case when v_order.pay_method = 'direct' then v_order.amount else 0 end,
        v_order.amount, 0, now(), 'paid',
        '앱 주문 자동 발급'
    );

    if v_order.member_coupon_id is not null then
        update member_coupons
           set status = 'used', used_at = now(), order_id = v_order.id
         where id = v_order.member_coupon_id;
    end if;

    perform ensure_center_member(v_order.center_id, v_order.profile_id);

    v_auto := _order_auto_book(v_membership_id, coalesce(v_order.auto_book, false));

    update orders
       set status = 'done',
           paid_at = now()
     where id = p_order_id;

    return (
        jsonb_build_object(
            'already_done', false,
            'membership_id', v_membership_id,
            'amount', v_order.amount
        ) || v_auto
    )::json;
end;
$function$;
revoke all on function fulfill_order(uuid) from public, anon, authenticated, service_role;
grant execute on function fulfill_order(uuid) to "authenticated";

CREATE OR REPLACE FUNCTION public.manager_resolve_expired_order(p_order_id uuid, p_action text, p_reason text, p_received_amount integer DEFAULT NULL::integer, p_received_at date DEFAULT NULL::date, p_received_method text DEFAULT NULL::text, p_new_expires_on date DEFAULT NULL::date, p_refunded_at date DEFAULT NULL::date)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;
revoke all on function manager_resolve_expired_order(uuid,text,text,integer,date,text,date,date) from public, anon, authenticated, service_role;
grant execute on function manager_resolve_expired_order(uuid,text,text,integer,date,text,date,date) to "authenticated";
grant execute on function manager_resolve_expired_order(uuid,text,text,integer,date,text,date,date) to "service_role";

CREATE OR REPLACE FUNCTION public.nicepay_checkout_gate_audit_fn()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    insert into nicepay_checkout_gate_audit (mode) values (new.mode);
    return new;
end;
$function$;
revoke all on function nicepay_checkout_gate_audit_fn() from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.nicepay_checkout_gate_immutable_fn()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    raise exception '게이트 행/감사 기록은 삭제하거나(감사 기록은 수정도) 할 수 없어요' using errcode = '42501';
end;
$function$;
revoke all on function nicepay_checkout_gate_immutable_fn() from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.nicepay_checkout_mode()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select coalesce((select mode from nicepay_checkout_gate where id), 'off');
$function$;
revoke all on function nicepay_checkout_mode() from public, anon, authenticated, service_role;
grant execute on function nicepay_checkout_mode() to "service_role";

CREATE OR REPLACE FUNCTION public.nicepay_claim_order(p_order_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_claim uuid; /*claim_gate*/ v_mode text;
begin
    -- nicepay_claim_gate begin
    -- DB 게이트: 신규 승인 선점은 모드가 허용할 때만. off=거부 / reviewer=심사 계정(accounts.nicepay_review_access + 심사 센터 주문) 주문만 / public=허용. 거부는 null(= 선점 못 함, PG 승인 호출 없음).
    -- 이미 approving 인 주문의 이후 단계(승인 기록·확정·취소 기록·release·검토·수동 해소·환불)는 이 게이트를 보지 않는다 → off 전환 후에도 진행 중 거래는 안전하게 마무리된다.
    v_mode := nicepay_checkout_mode();
    if v_mode is distinct from 'public' and not (v_mode = 'reviewer' and exists (
           select 1 from orders go join profiles gp on gp.id = go.profile_id join accounts ga on ga.id = gp.account_id
            where go.id = p_order_id and ga.nicepay_review_access and nicepay_order_is_review_target(go.center_id, go.product_id))) then
        return null;
    end if;
    -- nicepay_claim_gate end
    perform set_config('app.nicepay_write', 'on', true);
    update orders
       set status = 'approving', pg_claim_id = gen_random_uuid(), pg_claimed_at = now()
     where id = p_order_id and payment_provider = 'nicepay' and status = 'pending'
       and pg_review_at is null and pg_tid is null
    returning pg_claim_id into v_claim;
    perform set_config('app.nicepay_write', '', true);
    return v_claim;
end;
$function$;
revoke all on function nicepay_claim_order(uuid) from public, anon, authenticated, service_role;
grant execute on function nicepay_claim_order(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.nicepay_class_has_my_reservation(p_class_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select exists (select 1 from reservations r where r.class_id = p_class_id and r.profile_id in (select my_profile_ids()));
$function$;
revoke all on function nicepay_class_has_my_reservation(uuid) from public, anon, authenticated, service_role;
grant execute on function nicepay_class_has_my_reservation(uuid) to "anon";
grant execute on function nicepay_class_has_my_reservation(uuid) to "authenticated";
grant execute on function nicepay_class_has_my_reservation(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.nicepay_confirm_reviewed(p_order_id uuid, p_tid text, p_amount integer, p_evidence_ref text, p_actor text, p_approver text, p_note text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v      orders;
    v_res  json;
begin
    if p_evidence_ref is null or length(btrim(p_evidence_ref)) < 4 then
        raise exception '증거 번호(거래번호/확인 번호)를 입력해주세요';
    end if;
    if p_actor is null or length(btrim(p_actor)) < 2 then
        raise exception '처리자를 입력해주세요';
    end if;
    if p_approver is null or length(btrim(p_approver)) < 2 or btrim(p_approver) = btrim(p_actor) then
        raise exception '처리자와 다른 승인자가 필요해요(2인 승인)';
    end if;
    select * into v from orders where id = p_order_id for update;
    if not found then raise exception '주문을 찾을 수 없어요'; end if;
    if v.payment_provider is distinct from 'nicepay' or v.status <> 'approving' or v.pg_review_at is null then
        raise exception '검토 대기 중인 NICEPAY 주문이 아니에요';
    end if;
    if not exists (select 1 from nicepay_pg_approvals a where a.order_id = p_order_id and a.claim_id = v.pg_claim_id and a.tid = p_tid and a.amount = p_amount) then
        raise exception '서버가 검증한 PG 승인 기록이 없는 거래는 수동 확정할 수 없어요';
    end if;
    insert into nicepay_review_actions(order_id, claim_id, action, evidence_type, evidence_ref, actor, approver, note, tid, status_before, status_after)
    values (p_order_id, v.pg_claim_id, 'resolve_confirm', 'pg_approved_confirmed', btrim(p_evidence_ref), btrim(p_actor), btrim(p_approver), p_note, p_tid, 'approving', 'done');
    perform set_config('app.nicepay_review_ok', 'on', true);
    v_res := confirm_nicepay_payment(p_order_id, v.pg_claim_id, p_tid, p_amount);
    perform set_config('app.nicepay_review_ok', '', true);
    return v_res;
end;
$function$;
revoke all on function nicepay_confirm_reviewed(uuid,text,integer,text,text,text,text) from public, anon, authenticated, service_role;
grant execute on function nicepay_confirm_reviewed(uuid,text,integer,text,text,text,text) to "service_role";

CREATE OR REPLACE FUNCTION public.nicepay_expire_stale_claims(p_older_than interval DEFAULT '00:30:00'::interval)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_n int;
begin
    with t as (
        update orders
           set pg_review_reason = 'stale_claim', pg_review_at = now()
         where status = 'approving' and pg_review_at is null and pg_claimed_at < now() - p_older_than
        returning id, pg_claim_id
    ), l as (
        insert into nicepay_review_actions(order_id, claim_id, action, evidence_type, actor, status_before, status_after)
        select id, pg_claim_id, 'mark_review', 'stale_claim', 'system', 'approving', 'approving' from t
        returning 1
    )
    select count(*) into v_n from l;
    return v_n;
end;
$function$;
revoke all on function nicepay_expire_stale_claims(interval) from public, anon, authenticated, service_role;
grant execute on function nicepay_expire_stale_claims(interval) to "service_role";

CREATE OR REPLACE FUNCTION public.nicepay_is_client_request()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
    select auth.uid() is not null or coalesce(nullif(current_setting('role', true), ''), 'none') in ('anon', 'authenticated');
$function$;
revoke all on function nicepay_is_client_request() from public, anon, authenticated, service_role;
grant execute on function nicepay_is_client_request() to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.nicepay_is_reviewer()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select coalesce((select a.nicepay_review_access from accounts a where a.id = my_account_id() and a.deactivated_at is null), false);
$function$;
revoke all on function nicepay_is_reviewer() from public, anon, authenticated, service_role;
grant execute on function nicepay_is_reviewer() to "anon";
grant execute on function nicepay_is_reviewer() to "authenticated";
grant execute on function nicepay_is_reviewer() to "service_role";

CREATE OR REPLACE FUNCTION public.nicepay_mark_review(p_order_id uuid, p_claim_id uuid, p_reason text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_n int;
begin
    if p_reason is null or p_reason not in ('netcancel_failed', 'confirm_state_unknown', 'stale_claim') then
        raise exception '알 수 없는 검토 사유예요';
    end if;
    update orders
       set pg_review_reason = p_reason, pg_review_at = coalesce(pg_review_at, now())
     where id = p_order_id and status = 'approving' and pg_claim_id = p_claim_id;
    get diagnostics v_n = row_count;
    if v_n = 1 then
        insert into nicepay_review_actions(order_id, claim_id, action, evidence_type, actor, status_before, status_after)
        values (p_order_id, p_claim_id, 'mark_review', p_reason, 'system', 'approving', 'approving');
    end if;
    return v_n = 1;
end;
$function$;
revoke all on function nicepay_mark_review(uuid,uuid,text) from public, anon, authenticated, service_role;
grant execute on function nicepay_mark_review(uuid,uuid,text) to "service_role";

CREATE OR REPLACE FUNCTION public.nicepay_my_review_center_ids()
 RETURNS TABLE(center_id uuid, can_purchase boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select g.center_id, g.can_purchase from nicepay_review_center_grants g
    where nicepay_is_reviewer() and g.account_id = my_account_id()
      and exists (select 1 from centers c where c.id = g.center_id and c.status = 'approved' and not c.is_internal and not c.is_nicepay_review);
$function$;
revoke all on function nicepay_my_review_center_ids() from public, anon, authenticated, service_role;
grant execute on function nicepay_my_review_center_ids() to "authenticated";
grant execute on function nicepay_my_review_center_ids() to "service_role";

CREATE OR REPLACE FUNCTION public.nicepay_order_context(p_order_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v orders;
begin
    select * into v from orders where id = p_order_id;
    if not found then
        return null;
    end if;
    return json_build_object('orderId', v.id, 'status', v.status, 'amount', v.amount, 'provider', v.payment_provider,
                             'reviewPending', v.pg_review_at is not null);
end;
$function$;
revoke all on function nicepay_order_context(uuid) from public, anon, authenticated, service_role;
grant execute on function nicepay_order_context(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.nicepay_order_is_review_target(p_center_id uuid, p_product_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
        select p_center_id is not null and p_product_id is not null
           and exists (select 1 from centers c where c.id = p_center_id and c.is_nicepay_review and c.status = 'approved' and not c.is_internal)
           and exists (select 1 from products pr where pr.id = p_product_id and pr.center_id = p_center_id and pr.is_active and pr.is_on_sale);
    $function$;
revoke all on function nicepay_order_is_review_target(uuid,uuid) from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.nicepay_pg_approvals_append_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    raise exception '승인 기록은 수정하거나 삭제할 수 없어요' using errcode = '42501';
end;
$function$;
revoke all on function nicepay_pg_approvals_append_only() from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.nicepay_pg_cancels_append_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    raise exception '취소 확인 기록은 수정하거나 삭제할 수 없어요' using errcode = '42501';
end;
$function$;
revoke all on function nicepay_pg_cancels_append_only() from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.nicepay_record_pg_cancel(p_order_id uuid, p_pg_tid text, p_cancel_tid text, p_cancel_amount integer, p_source text, p_actor text, p_approver text DEFAULT NULL::text, p_response_digest text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v orders;
    a nicepay_pg_approvals;
    r nicepay_pg_cancels;
begin
    if p_source is null or p_source not in ('api_response', 'admin_console') then raise exception '취소 확인 출처가 올바르지 않아요'; end if;
    if p_cancel_tid is null or length(btrim(p_cancel_tid)) < 4 then raise exception '취소 거래번호를 입력해주세요'; end if;
    if p_actor is null or length(btrim(p_actor)) < 2 then raise exception '처리자를 입력해주세요'; end if;
    if p_source = 'admin_console' and (p_approver is null or length(btrim(p_approver)) < 2 or btrim(p_approver) = btrim(p_actor)) then
        raise exception '처리자와 다른 승인자가 필요해요(2인 승인)';
    end if;
    if p_source = 'api_response' and (p_response_digest is null or p_response_digest !~ '^[0-9a-f]{64}$') then
        raise exception '취소 응답 요약값이 필요해요';
    end if;
    select * into v from orders where id = p_order_id for update;
    if not found then raise exception '주문을 찾을 수 없어요'; end if;
    if v.payment_provider is distinct from 'nicepay' then raise exception 'NICEPAY 주문이 아니에요'; end if;
    select * into a from nicepay_pg_approvals where tid = p_pg_tid and order_id = p_order_id;
    if not found then raise exception '서버가 검증한 PG 승인 기록이 없는 거래예요'; end if;
    if not ((v.status = 'done' and v.pg_tid = a.tid) or (v.status = 'approving' and v.pg_claim_id = a.claim_id)) then
        raise exception '취소 확인을 기록할 수 없는 주문 상태예요';
    end if;
    if p_cancel_amount is distinct from a.amount then raise exception '전액 취소만 기록할 수 있어요'; end if;
    if btrim(p_cancel_tid) = a.tid then raise exception '취소 거래번호가 승인 거래번호와 같아요'; end if;
    select * into r from nicepay_pg_cancels where order_id = p_order_id and pg_tid = a.tid;
    if found then
        if r.cancel_tid = btrim(p_cancel_tid) then return json_build_object('already_recorded', true); end if;
        raise exception '이미 다른 취소 거래가 기록된 주문이에요';
    end if;
    insert into nicepay_pg_cancels(order_id, pg_tid, cancel_tid, cancel_amount, source, actor, approver, response_digest)
    values (p_order_id, a.tid, btrim(p_cancel_tid), p_cancel_amount, p_source, btrim(p_actor), nullif(btrim(coalesce(p_approver, '')), ''), p_response_digest);
    return json_build_object('already_recorded', false);
end;
$function$;
revoke all on function nicepay_record_pg_cancel(uuid,text,text,integer,text,text,text,text) from public, anon, authenticated, service_role;
grant execute on function nicepay_record_pg_cancel(uuid,text,text,integer,text,text,text,text) to "service_role";

CREATE OR REPLACE FUNCTION public.nicepay_record_verified_approval(p_order_id uuid, p_claim_id uuid, p_tid text, p_amount integer, p_response_digest text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v orders;
    a nicepay_pg_approvals;
begin
    if p_tid is null or length(btrim(p_tid)) < 4 or length(p_tid) > 64 then raise exception '거래번호가 올바르지 않아요'; end if;
    if p_response_digest is null or p_response_digest !~ '^[0-9a-f]{64}$' then raise exception '승인 응답 요약값이 올바르지 않아요'; end if;
    select * into v from orders where id = p_order_id for update;
    if not found then raise exception '주문을 찾을 수 없어요'; end if;
    if v.payment_provider is distinct from 'nicepay' then raise exception 'NICEPAY 주문이 아니에요'; end if;
    if v.status <> 'approving' or v.pg_claim_id is distinct from p_claim_id then raise exception '승인 선점이 일치하지 않아요'; end if;
    if v.amount is distinct from p_amount then raise exception '결제 금액이 주문 금액과 일치하지 않아요'; end if;
    select * into a from nicepay_pg_approvals where tid = p_tid;
    if found then
        if a.order_id = p_order_id and a.claim_id = p_claim_id and a.amount = p_amount then return json_build_object('already_recorded', true); end if;
        raise exception '이미 다른 주문/선점에 기록된 거래번호예요';
    end if;
    insert into nicepay_pg_approvals(order_id, claim_id, tid, amount, response_digest) values (p_order_id, p_claim_id, p_tid, p_amount, p_response_digest);
    return json_build_object('already_recorded', false);
end;
$function$;
revoke all on function nicepay_record_verified_approval(uuid,uuid,text,integer,text) from public, anon, authenticated, service_role;
grant execute on function nicepay_record_verified_approval(uuid,uuid,text,integer,text) to "service_role";

CREATE OR REPLACE FUNCTION public.nicepay_release_order(p_order_id uuid, p_claim_id uuid, p_basis text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v     orders;
    v_n   int;
begin
    if p_basis is null or p_basis not in ('approve_rejected', 'netcancel_confirmed') then
        raise exception '복귀 근거가 올바르지 않아요';
    end if;
    -- 1) 주문 행 잠금 (이후의 모든 판단은 잠금 획득 뒤의 최신 커밋 상태 기준)
    select * into v from orders where id = p_order_id for update;
    if not found then
        return false;
    end if;
    -- 2) 잠금 후 재검증: NICEPAY 주문 / 승인 중 / 같은 선점 / 거래번호 미기록 / 운영자 확인 대기 아님
    if v.payment_provider is distinct from 'nicepay' or v.status <> 'approving' or v.pg_claim_id is distinct from p_claim_id
       or v.pg_tid is not null or v.pg_review_at is not null then
        return false;
    end if;
    -- 3) 같은 트랜잭션에서 승인·취소 기록 재확인: 취소가 확인되지 않은 승인 기록이 있으면 거부
    if exists (select 1 from nicepay_pg_approvals a where a.order_id = v.id and a.claim_id = p_claim_id
                 and not exists (select 1 from nicepay_pg_cancels c where c.order_id = a.order_id and c.pg_tid = a.tid)) then
        return false;
    end if;
    perform set_config('app.nicepay_write', 'on', true);
    update orders
       set status = 'pending', pg_claim_id = null, pg_claimed_at = null
     where id = v.id and status = 'approving' and pg_claim_id = p_claim_id and pg_tid is null and pg_review_at is null;
    get diagnostics v_n = row_count;
    perform set_config('app.nicepay_write', '', true);
    if v_n = 1 then
        insert into nicepay_review_actions(order_id, claim_id, action, evidence_type, actor, status_before, status_after)
        values (v.id, p_claim_id, 'release', p_basis, 'system', 'approving', 'pending');
    end if;
    return v_n = 1;
end;
$function$;
revoke all on function nicepay_release_order(uuid,uuid,text) from public, anon, authenticated, service_role;
grant execute on function nicepay_release_order(uuid,uuid,text) to "service_role";

CREATE OR REPLACE FUNCTION public.nicepay_resolve_review(p_order_id uuid, p_action text, p_evidence_type text, p_evidence_ref text, p_actor text, p_approver text, p_note text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v orders;
begin
    if p_action not in ('release', 'cancel') then
        raise exception '지원하지 않는 처리예요';
    end if;
    if p_evidence_type is null or p_evidence_type not in ('netcancel_confirmed', 'not_approved_confirmed', 'pg_cancel_confirmed')
       or (p_action = 'release' and p_evidence_type = 'pg_cancel_confirmed') then
        raise exception '처리에 맞는 증거 유형이 필요해요';
    end if;
    if p_evidence_ref is null or length(btrim(p_evidence_ref)) < 4 then
        raise exception '증거 번호(거래번호/확인 번호)를 입력해주세요';
    end if;
    if p_actor is null or length(btrim(p_actor)) < 2 then
        raise exception '처리자를 입력해주세요';
    end if;
    if p_approver is null or length(btrim(p_approver)) < 2 or btrim(p_approver) = btrim(p_actor) then
        raise exception '처리자와 다른 승인자가 필요해요(2인 승인)';
    end if;
    select * into v from orders where id = p_order_id for update;
    if not found then raise exception '주문을 찾을 수 없어요'; end if;
    if v.payment_provider is distinct from 'nicepay' or v.status <> 'approving' or v.pg_review_at is null then
        raise exception '검토 대기 중인 NICEPAY 주문이 아니에요';
    end if;
    if v.pg_tid is not null then
        raise exception '거래번호가 기록된 주문은 수동으로 풀 수 없어요';
    end if;
    if exists (select 1 from nicepay_pg_approvals a where a.order_id = p_order_id and a.claim_id = v.pg_claim_id
                 and not exists (select 1 from nicepay_pg_cancels c where c.order_id = a.order_id and c.pg_tid = a.tid)) then
        raise exception '서버가 검증한 PG 승인이 있는 주문은 PG 취소 확인 기록 뒤에만 풀 수 있어요';
    end if;
    insert into nicepay_review_actions(order_id, claim_id, action, evidence_type, evidence_ref, actor, approver, note, status_before, status_after)
    values (p_order_id, v.pg_claim_id, 'resolve_' || p_action, p_evidence_type, btrim(p_evidence_ref), btrim(p_actor), btrim(p_approver), p_note,
            'approving', case p_action when 'release' then 'pending' else 'cancelled' end);
    perform set_config('app.nicepay_write', 'on', true);
    update orders
       set status = case p_action when 'release' then 'pending' else 'cancelled' end,
           pg_claim_id = null, pg_claimed_at = null, pg_review_reason = null, pg_review_at = null
     where id = p_order_id;
    perform set_config('app.nicepay_write', '', true);
    return json_build_object('resolved', p_action);
end;
$function$;
revoke all on function nicepay_resolve_review(uuid,text,text,text,text,text,text) from public, anon, authenticated, service_role;
grant execute on function nicepay_resolve_review(uuid,text,text,text,text,text,text) to "service_role";

CREATE OR REPLACE FUNCTION public.nicepay_review_actions_append_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    raise exception '감사 기록은 수정하거나 삭제할 수 없어요' using errcode = '42501';
end;
$function$;
revoke all on function nicepay_review_actions_append_only() from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.nicepay_review_center_allowed(p_center_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select case
        when p_center_id is null then true
        when is_platform_admin() or p_center_id in (select my_managed_center_ids()) then true
        when exists (select 1 from centers c where c.id = p_center_id and c.is_nicepay_review) then nicepay_is_reviewer()
        else not nicepay_is_reviewer() or nicepay_review_center_granted(p_center_id)
    end;
$function$;
revoke all on function nicepay_review_center_allowed(uuid) from public, anon, authenticated, service_role;
grant execute on function nicepay_review_center_allowed(uuid) to "anon";
grant execute on function nicepay_review_center_allowed(uuid) to "authenticated";
grant execute on function nicepay_review_center_allowed(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.nicepay_review_center_granted(p_center_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select nicepay_is_reviewer() and exists (
        select 1 from nicepay_review_center_grants g join centers c on c.id = g.center_id
        where g.account_id = my_account_id() and g.center_id = p_center_id
          and c.status = 'approved' and not c.is_internal and not c.is_nicepay_review);
$function$;
revoke all on function nicepay_review_center_granted(uuid) from public, anon, authenticated, service_role;
grant execute on function nicepay_review_center_granted(uuid) to "anon";
grant execute on function nicepay_review_center_granted(uuid) to "authenticated";
grant execute on function nicepay_review_center_granted(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.nicepay_review_center_member_allowed(p_center_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select case
        when p_center_id is null then true
        when is_platform_admin() then true
        when nicepay_is_reviewer() then exists (select 1 from centers c where c.id = p_center_id and c.is_nicepay_review) or nicepay_review_center_granted(p_center_id)
        else nicepay_review_center_allowed(p_center_id)
    end;
$function$;
revoke all on function nicepay_review_center_member_allowed(uuid) from public, anon, authenticated, service_role;
grant execute on function nicepay_review_center_member_allowed(uuid) to "anon";
grant execute on function nicepay_review_center_member_allowed(uuid) to "authenticated";
grant execute on function nicepay_review_center_member_allowed(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.nicepay_review_center_purchase_allowed(p_center_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select case
        when p_center_id is null then true
        when is_platform_admin() then true
        when nicepay_is_reviewer() then exists (select 1 from centers c where c.id = p_center_id and c.is_nicepay_review) or nicepay_review_center_purchase_granted(p_center_id)
        else nicepay_review_center_allowed(p_center_id)
    end;
$function$;
revoke all on function nicepay_review_center_purchase_allowed(uuid) from public, anon, authenticated, service_role;
grant execute on function nicepay_review_center_purchase_allowed(uuid) to "anon";
grant execute on function nicepay_review_center_purchase_allowed(uuid) to "authenticated";
grant execute on function nicepay_review_center_purchase_allowed(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.nicepay_review_center_purchase_granted(p_center_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select nicepay_is_reviewer() and exists (
        select 1 from nicepay_review_center_grants g join centers c on c.id = g.center_id
        where g.account_id = my_account_id() and g.center_id = p_center_id and g.can_purchase
          and c.status = 'approved' and not c.is_internal and not c.is_nicepay_review);
$function$;
revoke all on function nicepay_review_center_purchase_granted(uuid) from public, anon, authenticated, service_role;
grant execute on function nicepay_review_center_purchase_granted(uuid) to "anon";
grant execute on function nicepay_review_center_purchase_granted(uuid) to "authenticated";
grant execute on function nicepay_review_center_purchase_granted(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.nicepay_review_guard_center()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_a uuid; v_b uuid; v_row jsonb := to_jsonb(new);
begin
  if not nicepay_is_client_request() then return new; end if;
  if tg_table_name = 'reservations' then
    select c.center_id into v_a from classes c where c.id = (v_row->>'class_id')::uuid;           -- 수업의 센터
    select m.center_id into v_b from memberships m where m.id = (v_row->>'membership_id')::uuid;  -- 수강권의 센터
    if v_a is not null and v_b is not null and v_a <> v_b then raise exception '수업과 수강권의 센터가 일치하지 않아요'; end if;
  else
    v_a := nullif(v_row->>'center_id', '')::uuid;                                                  -- 행이 주장하는 센터
    select p.center_id into v_b from products p where p.id = (v_row->>'product_id')::uuid;        -- 상품의 실제 센터
    if v_a is not null and v_b is not null and v_a <> v_b then raise exception '센터와 상품이 일치하지 않아요'; end if;
  end if;
  if v_a is not null and not nicepay_review_center_purchase_allowed(v_a) then raise exception '이 센터의 상품·수업은 이용할 수 없어요'; end if;
  if v_b is not null and not nicepay_review_center_purchase_allowed(v_b) then raise exception '이 센터의 상품·수업은 이용할 수 없어요'; end if;
  return new;
end $function$;
revoke all on function nicepay_review_guard_center() from public, anon, authenticated, service_role;
grant execute on function nicepay_review_guard_center() to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.notify_expiring_passes()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    r record;
    v_count int := 0;
    v_kind text;
    v_msg text;
begin
    for r in
        select m.id as membership_id, m.profile_id, pr.account_id, m.center_id,
               ct.name as center_name,
               m.remaining_count, m.expires_at,
               coalesce(m.product_name, ct.name || ' 수강권') as pass_name
          from memberships m
          join profiles pr on pr.id = m.profile_id
          join centers ct on ct.id = m.center_id
         where m.status = 'active'
           and (
                (m.remaining_count is not null and m.remaining_count <= 0)
             or (m.expires_at is not null
                 and (m.expires_at at time zone 'Asia/Seoul')::date
                     <= (now() at time zone 'Asia/Seoul')::date)
           )
    loop
        if (r.remaining_count is not null and r.remaining_count <= 0) then
            v_kind := 'pass_used_up';
            v_msg := r.pass_name || ' 횟수를 모두 사용했어요. 재등록하고 계속 이용해보세요.';
        else
            v_kind := 'pass_expired';
            v_msg := r.pass_name || ' 이용 기간이 만료됐어요. 재등록하고 계속 이용해보세요.';
        end if;

        if exists (
            select 1 from notifications
             where recipient_account_id = r.account_id
               and kind = v_kind
               and data->>'membership_id' = r.membership_id::text
        ) then
            continue;
        end if;

        perform push_notification(
            r.account_id, v_kind, '재등록 안내', v_msg,
            r.center_id, '/center/' || r.center_id::text,
            jsonb_build_object('membership_id', r.membership_id)
        );
        v_count := v_count + 1;
    end loop;
    return v_count;
end;
$function$;
revoke all on function notify_expiring_passes() from public, anon, authenticated, service_role;
grant execute on function notify_expiring_passes() to "service_role";

CREATE OR REPLACE FUNCTION public.orders_bank_transfer_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if current_user in ('authenticated', 'anon') and (old.pay_method = 'bank_transfer' or new.pay_method = 'bank_transfer') then
        if new.pay_method is distinct from old.pay_method
           or new.deposit_bank_name is distinct from old.deposit_bank_name or new.deposit_account_number is distinct from old.deposit_account_number
           or new.deposit_account_holder is distinct from old.deposit_account_holder or new.deposit_guided_at is distinct from old.deposit_guided_at
           or new.depositor_name is distinct from old.depositor_name
           or new.deposit_confirmed_at is distinct from old.deposit_confirmed_at or new.deposit_confirmed_by is distinct from old.deposit_confirmed_by then
            raise exception '계좌이체 주문의 결제수단·입금계좌·입금자명·입금확인 정보는 바꿀 수 없어요.' using errcode = '42501';
        end if;
        if new.status is distinct from old.status and new.status in ('done', 'paid') then
            raise exception '계좌이체 주문은 주문 관리의 입금 확인 후 확정·발급으로만 완료할 수 있어요.' using errcode = '42501';
        end if;
    end if;
    if new.pay_method = 'bank_transfer' and new.status = 'done' and old.status is distinct from 'done' then
        new.deposit_confirmed_at := now();
        new.deposit_confirmed_by := public.my_account_id();
    end if;
    return new;
end;
$function$;
revoke all on function orders_bank_transfer_guard() from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.orders_bank_transfer_prepare()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_acc record;
begin
    if new.pay_method is distinct from 'bank_transfer' then
        new.deposit_bank_name := null; new.deposit_account_number := null; new.deposit_account_holder := null;
        new.deposit_guided_at := null; new.depositor_name := null; new.deposit_confirmed_at := null; new.deposit_confirmed_by := null;
        return new;
    end if;
    if new.payment_provider is not null then raise exception '계좌이체 주문에는 결제대행사를 지정할 수 없어요' using errcode = '22023'; end if;
    if new.status is distinct from 'pending' then raise exception '계좌이체 주문은 확인 대기 상태로만 접수할 수 있어요' using errcode = '22023'; end if;
    if not public.bank_transfer_enabled() then raise exception '지금은 계좌이체를 받지 않아요. 직접결제를 이용해주세요.' using errcode = 'P0001', hint = 'bank_transfer_disabled'; end if;
    select d.bank_name, d.account_number, d.account_holder_name into v_acc
      from public.center_deposit_accounts d join public.centers c on c.id = d.center_id
     where d.center_id = new.center_id and d.is_active and c.status = 'approved';
    if not found then raise exception '이 센터는 지금 계좌이체를 받을 수 없어요. 직접결제를 이용해주세요.' using errcode = 'P0001', hint = 'bank_transfer_unavailable'; end if;
    new.deposit_bank_name := v_acc.bank_name; new.deposit_account_number := v_acc.account_number; new.deposit_account_holder := v_acc.account_holder_name;
    new.deposit_guided_at := now();
    new.depositor_name := nullif(left(btrim(coalesce(new.depositor_name, '')), 30), '');
    new.deposit_confirmed_at := null; new.deposit_confirmed_by := null;
    return new;
end;
$function$;
revoke all on function orders_bank_transfer_prepare() from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.orders_force_server_fields_on_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    if auth.uid() is not null or coalesce(nullif(current_setting('role', true), ''), 'none') in ('anon', 'authenticated') then /*insert_role_guard*/
        new.verified := false;
        new.status := 'pending';
        new.paid_at := null;
    end if;
    return new;
end;
$function$;
revoke all on function orders_force_server_fields_on_insert() from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.orders_guard_expired_resolution()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if current_user not in ('authenticated', 'anon') then return new; end if;
    if old.status in ('pending', 'paid') and (
           new.payment_provider is distinct from old.payment_provider or new.pay_method is distinct from old.pay_method
        or new.product_id is distinct from old.product_id or new.product_name is distinct from old.product_name
        or new.amount is distinct from old.amount or new.center_id is distinct from old.center_id or new.profile_id is distinct from old.profile_id) then
        raise exception '대기 중인 주문의 결제수단·결제대행사·상품·금액 정보는 바꿀 수 없어요.' using errcode = '42501';
    end if;
    if new.status is distinct from old.status and old.status in ('pending', 'paid')
       and ((old.pg_tid is null and old.pg_claim_id is null) or exists (select 1 from order_expiry_resolutions r where r.order_id = old.id))
       and _order_expiry_protected(old.id, old.product_id) then
        raise exception '판매 기간이 지난 상품의 주문(또는 처리 기록이 있는 주문)이에요. 주문 관리의 "만료 상품 주문 처리"에서 수납 여부를 확인해 처리해주세요(일반 취소·확정·상태 변경 불가).' using errcode = '42501';
    end if;
    return new;
end;
$function$;
revoke all on function orders_guard_expired_resolution() from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.orders_guard_nicepay_create()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_mode text;
begin
    if new.payment_provider = 'nicepay'
       and (auth.uid() is not null or coalesce(nullif(current_setting('role', true), ''), 'none') in ('anon', 'authenticated')) then
        v_mode := nicepay_checkout_mode();
        if v_mode = 'public' then
            return new;
        end if;
        if v_mode = 'reviewer' and exists (select 1 from profiles p join accounts a on a.id = p.account_id where p.id = new.profile_id and a.nicepay_review_access and nicepay_order_is_review_target(new.center_id, new.product_id)) then
            return new;
        end if;
        raise exception 'NICEPAY 결제는 아직 사용할 수 없어요' using errcode = '42501';
    end if;
    return new;
end;
$function$;
revoke all on function orders_guard_nicepay_create() from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.orders_guard_pg_state()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    -- service_role/서버 작업은 JWT sub가 없어(auth.uid() null) 통과한다 — 기존 orders_force_server_fields_on_insert와 같은 규칙.
    -- 단, anon/authenticated 역할(PostgREST가 SET ROLE 한 클라이언트 롤)은 JWT sub가 없어도(= anon) 서버가 아니다 → 우회 불가.
    --   (SECURITY DEFINER 안에서도 `role` 설정값은 호출 세션의 롤을 유지한다. 서버 작업은 service_role 또는 role 미설정 소유자 세션이다.)
    if auth.uid() is null and coalesce(nullif(current_setting('role', true), ''), 'none') not in ('anon', 'authenticated') then
        return new;
    end if;
    if tg_op = 'INSERT' then
        new.pg_claim_id := null; new.pg_claimed_at := null; new.pg_tid := null;
        new.pg_review_reason := null; new.pg_review_at := null;
        if new.status = 'approving' then new.status := 'pending'; end if;
        return new;
    end if;
    if new.pg_claim_id is distinct from old.pg_claim_id or new.pg_claimed_at is distinct from old.pg_claimed_at
       or new.pg_tid is distinct from old.pg_tid or new.pg_review_reason is distinct from old.pg_review_reason
       or new.pg_review_at is distinct from old.pg_review_at then
        raise exception '결제 처리 상태는 서버에서만 변경할 수 있어요' using errcode = '42501';
    end if;
    if (new.status = 'approving') is distinct from (old.status = 'approving') then
        raise exception '결제 승인 중 상태는 서버에서만 변경할 수 있어요' using errcode = '42501';
    end if;
    if new.payment_provider is distinct from old.payment_provider and (old.payment_provider = 'nicepay' or new.payment_provider = 'nicepay') then
        raise exception '결제 사업자는 바꿀 수 없어요' using errcode = '42501';
    end if;
    return new;
end;
$function$;
revoke all on function orders_guard_pg_state() from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.orders_guard_status_transition()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_nicepay_write boolean := coalesce(current_setting('app.nicepay_write', true), '') = 'on';
begin
    if new.status is not distinct from old.status then
        return new;
    end if;
    if old.status = 'cancelled' then
        raise exception '이미 취소된 주문은 다시 처리할 수 없어요';
    end if;
    if old.status = 'done' then
        raise exception '이미 발급된 주문은 상태를 바꿀 수 없어요. 환불은 환불 기능을 이용해주세요';
    end if;

    if new.status = 'approving' or old.status = 'approving' or new.payment_provider = 'nicepay' then
        if not v_nicepay_write then
            if new.payment_provider = 'nicepay' and old.status = 'pending' and new.status = 'cancelled' then
                return new;
            end if;
            raise exception 'NICEPAY 주문의 결제 상태는 서버 승인 처리로만 바꿀 수 있어요' using errcode = '42501';
        end if;
        if new.payment_provider is distinct from 'nicepay' then
            raise exception 'approving 상태는 NICEPAY 주문에만 사용할 수 있어요' using errcode = '42501';
        end if;
        if old.status = 'pending' and new.status = 'approving' then return new; end if;
        if old.status = 'approving' and new.status in ('pending', 'cancelled') then return new; end if;
        if old.status = 'approving' and new.status = 'paid' and new.pg_tid is not null and new.pg_claim_id is not null then return new; end if;
        if old.status = 'paid' and new.status = 'done' then return new; end if;
        raise exception '허용되지 않는 주문 상태 변경이에요(% → %)', old.status, new.status;
    end if;

    -- 명시적 허용 전이(Mock/토스/포트원/직접결제 — 기존과 동일)
    if old.status = 'pending' and new.status in ('paid', 'done', 'cancelled') then
        return new;
    end if;
    if old.status = 'paid' and new.status in ('done', 'cancelled') then
        return new;
    end if;
    raise exception '허용되지 않는 주문 상태 변경이에요(% → %)', old.status, new.status;
end;
$function$;
revoke all on function orders_guard_status_transition() from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.payments_bank_transfer_breakdown()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    if new.order_id is not null and coalesce(new.total_amount, 0) > 0
       and coalesce(new.card_amount, 0) = 0 and coalesce(new.cash_amount, 0) = 0 and coalesce(new.transfer_amount, 0) = 0
       and coalesce(new.point_amount, 0) = 0 and coalesce(new.direct_amount, 0) = 0
       and exists (select 1 from public.orders o where o.id = new.order_id and o.pay_method = 'bank_transfer') then
        new.transfer_amount := new.total_amount - coalesce(new.unpaid_amount, 0);
    end if;
    return new;
end;
$function$;
revoke all on function payments_bank_transfer_breakdown() from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.pg_refund_context(p_membership_id uuid, p_auth_uid uuid)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_account uuid := _account_id_for_auth(p_auth_uid);
    v_mem     memberships;
    v_pay     record;
    v_provider text; /*pg_origin_context*/ v_org record;
begin
    if v_account is null then
        return null;
    end if;
    select * into v_mem from memberships
     where id = p_membership_id and profile_id in (select id from profiles where account_id = v_account);
    if not found then
        return null;
    end if;

    select order_id, total_amount, pg_transaction_id into v_pay
      from payments where membership_id = v_mem.id order by paid_at desc limit 1;
    if v_pay.order_id is not null then
        select payment_provider into v_provider from orders where id = v_pay.order_id;
    end if;
    -- pg_origin_context begin
    select pa.order_id, pa.total_amount, pa.pg_transaction_id,
           case when oa.payment_provider is not null and oa.payment_provider <> 'mock' then oa.payment_provider
                when pa.payment_provider is not null and pa.payment_provider <> 'mock' then pa.payment_provider
                else 'unknown_pg' end as prov
      into v_org
      from payments pa left join orders oa on oa.id = pa.order_id
     where pa.membership_id = v_mem.id and pa.sale_type is distinct from 'refund'
       and ((oa.payment_provider is not null and oa.payment_provider <> 'mock')
            or (pa.payment_provider is not null and pa.payment_provider <> 'mock')
            or (pa.pg_transaction_id is not null and pa.pg_transaction_id not like 'mock!_%' escape '!'))
     order by case when oa.payment_provider is not null and oa.payment_provider <> 'mock' then 0 else 1 end, pa.paid_at desc
     limit 1;
    if found then
        v_pay := v_org;
        v_provider := v_org.prov;
    elsif exists (select 1 from orders oc where oc.profile_id = v_mem.profile_id and oc.center_id = v_mem.center_id and oc.product_id = v_mem.product_id
                   and oc.status = 'done' and oc.amount > 0 and oc.payment_provider is not null and oc.payment_provider <> 'mock'
                   and not exists (select 1 from payments pc where pc.order_id = oc.id)) then
        v_provider := 'unknown_pg';
    end if;
    -- pg_origin_context end
    -- pg_origin_ambiguity begin
    if v_provider is not null and v_provider <> 'unknown_pg' and (
        (select count(*) from payments pa left join orders oa on oa.id = pa.order_id
          where pa.membership_id = v_mem.id and pa.sale_type is distinct from 'refund' and pa.total_amount > 0
            and ((oa.payment_provider is not null and oa.payment_provider <> 'mock')
                 or (pa.payment_provider is not null and pa.payment_provider <> 'mock')
                 or (pa.pg_transaction_id is not null and pa.pg_transaction_id not like 'mock!_%' escape '!'))) > 1
        or exists (select 1 from payments pr where pr.membership_id = v_mem.id and pr.sale_type = 'refund')) then
        v_provider := 'unknown_pg';
    end if;
    -- pg_origin_ambiguity end

    return json_build_object(
        'membershipId', v_mem.id,
        'status', v_mem.status,
        'blockReason', case when v_mem.status = 'refunded' then null else _refund_block_reason(v_mem) end,
        'refundPending', v_mem.pg_refund_started_at is not null,
        'orderId', v_pay.order_id,
        'provider', v_provider,
        'paymentKey', v_pay.pg_transaction_id,
        'amount', coalesce(v_pay.total_amount, 0)
    );
end;
$function$;
revoke all on function pg_refund_context(uuid,uuid) from public, anon, authenticated, service_role;
grant execute on function pg_refund_context(uuid,uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.product_fixed_expiry_passed(p_product_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    -- 주문 INSERT 정책(WITH CHECK)용: 호출자의 RLS 로 상품 행이 가려져도 만료 여부는 정확히 판정한다(SECURITY DEFINER). 상품이 없으면 false.
    select coalesce((select public.fixed_expiry_passed(p.expiry_mode, p.expiry_date) from products p where p.id = p_product_id), false);
$function$;
revoke all on function product_fixed_expiry_passed(uuid) from public, anon, authenticated, service_role;
grant execute on function product_fixed_expiry_passed(uuid) to "authenticated";
grant execute on function product_fixed_expiry_passed(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.retry_auto_book_membership_safe(p_membership_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_center_id uuid;
begin
    select center_id into v_center_id from memberships where id = p_membership_id;
    if v_center_id is null then
        raise exception '수강권을 찾을 수 없어요';
    end if;

    if not (has_permission(v_center_id, 'pass.autobook') or is_platform_admin()) then
        raise exception '요일반 자동배치를 실행할 권한이 없어요';
    end if;

    return auto_book_membership(p_membership_id);
end;
$function$;
revoke all on function retry_auto_book_membership_safe(uuid) from public, anon, authenticated, service_role;
grant execute on function retry_auto_book_membership_safe(uuid) to "authenticated";

CREATE OR REPLACE FUNCTION public.set_order_depositor_name(p_order_id uuid, p_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_order public.orders;
begin
    if auth.uid() is null then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
    select * into v_order from public.orders where id = p_order_id for update;
    if not found or v_order.profile_id not in (select public.my_profile_ids()) then raise exception '주문을 찾을 수 없어요' using errcode = '42501'; end if;
    if v_order.pay_method is distinct from 'bank_transfer' then raise exception '계좌이체 주문만 입금자명을 바꿀 수 있어요' using errcode = '22023'; end if;
    if v_order.status <> 'pending' then raise exception '확인 대기 중인 주문만 입금자명을 바꿀 수 있어요' using errcode = '22023'; end if;
    update public.orders set depositor_name = nullif(left(btrim(coalesce(p_name, '')), 30), '') where id = p_order_id;
end;
$function$;
revoke all on function set_order_depositor_name(uuid,text) from public, anon, authenticated, service_role;
grant execute on function set_order_depositor_name(uuid,text) to "authenticated";
grant execute on function set_order_depositor_name(uuid,text) to "service_role";

CREATE OR REPLACE FUNCTION public.trg_notify_new_order()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    m record;
    v_center_name text;
    v_buyer text;
begin
    select name into v_center_name from centers where id = new.center_id;
    select coalesce(pr.nickname, pr.name, '회원') into v_buyer
      from profiles pr where pr.id = new.profile_id;

    for m in
        select account_id from manager_centers
         where center_id = new.center_id and status = 'active'
    loop
        perform push_notification(
            m.account_id, 'new_order',
            '새 구매가 있어요',
            coalesce(v_buyer,'회원') || '님이 ' || coalesce(new.product_name, '상품') || ' 구매',
            new.center_id, '/manager/orders',
            jsonb_build_object('order_id', new.id)
        );
    end loop;
    return new;
end;
$function$;
revoke all on function trg_notify_new_order() from public, anon, authenticated, service_role;
grant execute on function trg_notify_new_order() to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

-- === 기타 차이 함수 ===
CREATE OR REPLACE FUNCTION public.add_holiday_safe(p_center_id uuid, p_date date, p_reason text DEFAULT NULL::text, p_force boolean DEFAULT false)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    v_class_ids  uuid[];
    v_active_cnt int;
    v_admin_id   uuid;
begin
    -- 권한 확인 (센터 관리자/오너)
    if not has_permission(p_center_id, 'schedule.own.group.delete') and not is_platform_admin() then
        raise exception '휴무일을 지정할 권한이 없어요';
    end if;

    v_admin_id := my_account_id();

    -- 그날 그 센터의 수업 id 모음 (KST 기준 날짜). 이미 폐강 처리된 수업은 다시 대상으로
    -- 잡지 않는다(재호출 시 멱등성 유지 — 기존에도 DELETE 후 재호출하면 대상이 없어 동일했음).
    select array_agg(id) into v_class_ids
    from classes
    where center_id = p_center_id
      and (start_time at time zone 'Asia/Seoul')::date = p_date
      and status <> 'cancelled';

    -- 살아있는 예약 수 (확정/대기/출석)
    v_active_cnt := 0;
    if v_class_ids is not null then
        select count(*) into v_active_cnt
        from reservations
        where class_id = any(v_class_ids)
          and status in ('confirmed','waitlisted','attended');
    end if;

    -- 예약이 있는데 강제 아님 → 확인 요청
    if v_active_cnt > 0 and not p_force then
        return json_build_object(
            'needs_confirm', true,
            'class_count', coalesce(array_length(v_class_ids, 1), 0),
            'reservation_count', v_active_cnt
        );
    end if;

    if v_class_ids is not null then
        -- [P0-6] 취소로 사라질 예약 중 실제로 수강권을 차감했던 것만 복구
        update memberships m
        set remaining_count = remaining_count + sub.cnt
        from (
            select r.membership_id, count(*) as cnt
            from reservations r
            where r.class_id = any(v_class_ids)
              and r.status in ('confirmed', 'attended')
              and r.membership_consumed
              and r.membership_id is not null
            group by r.membership_id
        ) sub
        where m.id = sub.membership_id
          and m.remaining_count is not null;

        -- [E-4/E-5 재설계] 예약을 삭제하지 않고 취소 처리로 남겨 이력을 보존한다.
        -- trg_notify_reservation_update가 이 UPDATE로 자동 발동해 회원에게 알림을 생성한다.
        update reservations
        set status = 'cancelled',
            cancel_reason = coalesce(p_reason, '센터 휴무일 지정으로 자동 취소'),
            cancel_source = 'HOLIDAY',
            cancelled_by = v_admin_id,
            cancelled_at = now()
        where class_id = any(v_class_ids)
          and status in ('confirmed', 'waitlisted', 'attended');

        -- 수업도 삭제 대신 폐강(cancelled) 처리 — 이력·스냅샷 보존, FK 문제 없음
        update classes set status = 'cancelled' where id = any(v_class_ids);
    end if;

    -- 휴무일 등록 (이미 있으면 무시)
    insert into center_holidays (center_id, holiday_date, reason)
    values (p_center_id, p_date, p_reason)
    on conflict do nothing;

    return json_build_object(
        'needs_confirm', false,
        'deleted_classes', coalesce(array_length(v_class_ids, 1), 0),
        'cancelled_reservations', v_active_cnt
    );
end;
$function$;
revoke all on function add_holiday_safe(uuid,date,text,boolean) from public, anon, authenticated, service_role;
grant execute on function add_holiday_safe(uuid,date,text,boolean) to "authenticated";
grant execute on function add_holiday_safe(uuid,date,text,boolean) to "service_role";

CREATE OR REPLACE FUNCTION public.admin_cancel_center_subscription(p_center_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if not is_platform_admin() then
        raise exception '플랫폼 운영자만 센터의 구독을 취소할 수 있어요';
    end if;

    update center_subscriptions set status = 'canceled', updated_at = now()
    where center_id = p_center_id;

    if not found then
        raise exception '이 센터의 구독 정보를 찾을 수 없어요';
    end if;
end;
$function$;
revoke all on function admin_cancel_center_subscription(uuid) from public, anon, authenticated, service_role;
grant execute on function admin_cancel_center_subscription(uuid) to "authenticated";
grant execute on function admin_cancel_center_subscription(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.admin_center_settlement_summary(p_start date, p_end date)
 RETURNS TABLE(center_id uuid, center_name text, bank_name text, account_number text, account_holder_name text, total_amount bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    if not is_platform_admin() then
        raise exception '운영자만 조회할 수 있어요';
    end if;

    return query
    select
        c.id,
        c.name,
        csa.bank_name,
        csa.account_number,
        csa.account_holder_name,
        coalesce(sum(p.total_amount), 0)::bigint
    from centers c
    left join center_settlement_accounts csa on csa.center_id = c.id
    left join payments p
        on p.center_id = c.id
       and p.status = 'paid'
       and p.payment_provider in ('toss', 'portone', 'nicepay')
       and p.paid_at::date between p_start and p_end
    group by c.id, c.name, csa.bank_name, csa.account_number, csa.account_holder_name
    having coalesce(sum(p.total_amount), 0) <> 0
    order by c.name;
end;
$function$;
revoke all on function admin_center_settlement_summary(date,date) from public, anon, authenticated, service_role;
grant execute on function admin_center_settlement_summary(date,date) to public;
grant execute on function admin_center_settlement_summary(date,date) to "authenticated";

CREATE OR REPLACE FUNCTION public.admin_reactivate_center_subscription(p_center_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    v_card_last4 text;
begin
    if not is_platform_admin() then
        raise exception '플랫폼 운영자만 센터의 구독을 재개할 수 있어요';
    end if;

    select card_last4 into v_card_last4 from center_subscriptions where center_id = p_center_id;
    if not found then
        raise exception '이 센터의 구독 정보를 찾을 수 없어요';
    end if;

    update center_subscriptions
    set status = case when v_card_last4 is not null then 'active' else 'pending_billing_setup' end,
        updated_at = now()
    where center_id = p_center_id;
end;
$function$;
revoke all on function admin_reactivate_center_subscription(uuid) from public, anon, authenticated, service_role;
grant execute on function admin_reactivate_center_subscription(uuid) to "authenticated";
grant execute on function admin_reactivate_center_subscription(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.admin_set_center_alimtalk_addon(p_center_id uuid, p_enabled boolean, p_price integer DEFAULT NULL::integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    v_existing_price int;
begin
    if not is_platform_admin() then
        raise exception '플랫폼 운영자만 센터의 알림톡 애드온을 설정할 수 있어요';
    end if;

    select alimtalk_addon_unit_price into v_existing_price
    from center_subscriptions where center_id = p_center_id;

    if not found then
        raise exception '이 센터의 구독 정보를 찾을 수 없어요';
    end if;

    if p_enabled and p_price is null and v_existing_price is null then
        raise exception '건당 요금을 입력해주세요';
    end if;

    update center_subscriptions
    set alimtalk_addon = p_enabled,
        alimtalk_addon_unit_price = coalesce(p_price, v_existing_price),
        updated_at = now()
    where center_id = p_center_id;
end;
$function$;
revoke all on function admin_set_center_alimtalk_addon(uuid,boolean,integer) from public, anon, authenticated, service_role;
grant execute on function admin_set_center_alimtalk_addon(uuid,boolean,integer) to "authenticated";
grant execute on function admin_set_center_alimtalk_addon(uuid,boolean,integer) to "service_role";

CREATE OR REPLACE FUNCTION public.admin_set_center_subscription_plan(p_center_id uuid, p_plan_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if not is_platform_admin() then
        raise exception '플랫폼 운영자만 센터의 구독 플랜을 바꿀 수 있어요';
    end if;

    if not exists (select 1 from subscription_plans where id = p_plan_id) then
        raise exception '존재하지 않는 플랜이에요';
    end if;

    update center_subscriptions set plan_id = p_plan_id, updated_at = now()
    where center_id = p_center_id;

    if not found then
        raise exception '이 센터의 구독 정보를 찾을 수 없어요';
    end if;
end;
$function$;
revoke all on function admin_set_center_subscription_plan(uuid,uuid) from public, anon, authenticated, service_role;
grant execute on function admin_set_center_subscription_plan(uuid,uuid) to "authenticated";
grant execute on function admin_set_center_subscription_plan(uuid,uuid) to "service_role";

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
revoke all on function center_cancel_own_subscription(uuid) from public, anon, authenticated, service_role;
grant execute on function center_cancel_own_subscription(uuid) to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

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
revoke all on function center_change_own_subscription_plan(uuid,uuid) from public, anon, authenticated, service_role;
grant execute on function center_change_own_subscription_plan(uuid,uuid) to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.center_review_stats(p_center_id uuid)
 RETURNS TABLE(total bigint, avg_rating numeric, no_reply bigint)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    select
        count(*),
        round(avg(rating)::numeric, 1),
        count(*) filter (where reply is null)
    from center_reviews
    where center_id = p_center_id
      and (p_center_id in (select my_managed_center_ids()) or is_platform_admin());
$function$;
revoke all on function center_review_stats(uuid) from public, anon, authenticated, service_role;
grant execute on function center_review_stats(uuid) to "authenticated";
grant execute on function center_review_stats(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.center_rows_visible(p_center_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select coalesce(
        (
            p_center_id is null
            or not exists (select 1 from public.centers c where c.id = p_center_id and c.is_internal)
            or p_center_id in (select public.my_member_center_ids())
            or p_center_id in (select public.my_managed_center_ids())
            or public.is_platform_admin()
        ) and public.nicepay_review_center_allowed(p_center_id),
        false);
$function$;
revoke all on function center_rows_visible(uuid) from public, anon, authenticated, service_role;
grant execute on function center_rows_visible(uuid) to "anon";
grant execute on function center_rows_visible(uuid) to "authenticated";
grant execute on function center_rows_visible(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.center_settings_limit_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if (tg_op = 'INSERT'
        or new.daily_book_limit_enabled is distinct from old.daily_book_limit_enabled
        or new.daily_book_limit is distinct from old.daily_book_limit)
       and coalesce(new.daily_book_limit_enabled, false)
       and (new.daily_book_limit is null or new.daily_book_limit < 1 or new.daily_book_limit > 99) then
        raise exception '일일 예약 횟수 제한을 켜려면 1~99 사이의 숫자가 필요해요';
    end if;

    if (tg_op = 'INSERT'
        or new.private_max_concurrent_enabled is distinct from old.private_max_concurrent_enabled
        or new.private_max_concurrent is distinct from old.private_max_concurrent)
       and coalesce(new.private_max_concurrent_enabled, false)
       and (new.private_max_concurrent is null or new.private_max_concurrent < 1 or new.private_max_concurrent > 99) then
        raise exception '프라이빗 동시 수업 제한을 켜려면 1~99 사이의 숫자가 필요해요';
    end if;
    return new;
end;
$function$;
revoke all on function center_settings_limit_guard() from public, anon, authenticated, service_role;
grant execute on function center_settings_limit_guard() to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.class_revenue_daily_summary(p_center_id uuid, p_from date, p_to date)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_mode   text;
    result   json;
begin
    if not (p_center_id in (select my_managed_center_ids()) or is_platform_admin()) then
        raise exception '이 센터의 수업매출을 볼 권한이 없어요';
    end if;
    if p_from > p_to then
        raise exception '시작일이 종료일보다 늦을 수 없어요';
    end if;

    select coalesce(unlimited_pass_revenue_mode, 'usage_split') into v_mode
    from center_settings where center_id = p_center_id;
    v_mode := coalesce(v_mode, 'usage_split');

    with count_sessions as (
        select
            r.membership_id,
            (c.start_time at time zone 'Asia/Seoul')::date as rev_date,
            row_number() over (partition by r.membership_id order by c.start_time) as session_index
        from reservations r
        join classes c on c.id = r.class_id and c.status <> 'cancelled'
        join memberships m on m.id = r.membership_id and m.center_id = p_center_id
        join products pr on pr.id = m.product_id and pr.product_kind = 'pass'
            and m.pass_type = 'count' and coalesce(pr.unlimited_pass, false) = false
        where r.status in ('confirmed', 'attended', 'no_show')
    ),
    membership_paid as (
        select membership_id, sum(total_amount) as paid_total
        from payments
        where center_id = p_center_id and payment_provider is distinct from 'mock' and sale_type <> 'refund'
        group by membership_id
    ),
    count_amounts as (
        select
            cs.rev_date,
            coalesce(
                msa.amount,
                floor(coalesce(mp.paid_total, 0)::numeric / nullif(m.total_count, 0))::int
                    + (case when cs.session_index <= (coalesce(mp.paid_total, 0) % nullif(m.total_count, 1)) then 1 else 0 end)
            , 0) as amount
        from count_sessions cs
        join memberships m on m.id = cs.membership_id
        left join membership_paid mp on mp.membership_id = cs.membership_id
        left join membership_session_amounts msa on msa.membership_id = cs.membership_id and msa.session_index = cs.session_index
        where cs.rev_date between p_from and p_to
    ),
    period_usage_sessions as (
        select
            r.membership_id,
            (c.start_time at time zone 'Asia/Seoul')::date as rev_date,
            count(*) over (partition by r.membership_id) as total_used,
            row_number() over (partition by r.membership_id order by c.start_time, r.id) as usage_index -- f16-remainder
        from reservations r
        join classes c on c.id = r.class_id and c.status <> 'cancelled'
        join memberships m on m.id = r.membership_id and m.center_id = p_center_id
        join products pr on pr.id = m.product_id and pr.product_kind = 'pass'
            and (m.pass_type = 'period' or coalesce(pr.unlimited_pass, false) = true)
        where r.status in ('confirmed', 'attended', 'no_show') and v_mode = 'usage_split'
    ),
    period_usage_amounts as (
        select
            pus.rev_date,
            coalesce(floor(coalesce(mp.paid_total, 0)::numeric / nullif(pus.total_used, 0))::int + (case when pus.usage_index <= (coalesce(mp.paid_total, 0) % nullif(pus.total_used, 0)) then 1 else 0 end), 0) as amount
        from period_usage_sessions pus
        left join membership_paid mp on mp.membership_id = pus.membership_id
        where pus.rev_date between p_from and p_to
    ),
    period_purchase_amounts as (
        select (p.paid_at at time zone 'Asia/Seoul')::date as rev_date, p.total_amount as amount
        from payments p
        join memberships m on m.id = p.membership_id and m.center_id = p_center_id
        join products pr on pr.id = m.product_id and pr.product_kind = 'pass'
            and (m.pass_type = 'period' or coalesce(pr.unlimited_pass, false) = true)
        where p.center_id = p_center_id and p.payment_provider is distinct from 'mock' and p.sale_type <> 'refund'
          and v_mode = 'purchase_date_full'
          and (p.paid_at at time zone 'Asia/Seoul')::date between p_from and p_to
    ),
    goods_amounts as (
        select (p.paid_at at time zone 'Asia/Seoul')::date as rev_date, p.total_amount as amount
        from payments p
        join memberships m on m.id = p.membership_id and m.center_id = p_center_id
        join products pr on pr.id = m.product_id and pr.product_kind = 'goods'
        where p.center_id = p_center_id and p.payment_provider is distinct from 'mock' and p.sale_type <> 'refund'
          and (p.paid_at at time zone 'Asia/Seoul')::date between p_from and p_to
    ),
    refund_amounts as (
        select (p.paid_at at time zone 'Asia/Seoul')::date as rev_date, p.total_amount as amount
        from payments p
        where p.center_id = p_center_id and p.payment_provider is distinct from 'mock' and p.sale_type = 'refund'
          and (p.paid_at at time zone 'Asia/Seoul')::date between p_from and p_to
    ),
    daily as (
        select
            days.date,
            coalesce((select sum(amount) from count_amounts ca where ca.rev_date = days.date), 0) as class_revenue,
            coalesce((select sum(amount) from period_usage_amounts pa where pa.rev_date = days.date), 0)
                + coalesce((select sum(amount) from period_purchase_amounts ppa where ppa.rev_date = days.date), 0) as period_pass_revenue,
            coalesce((select sum(amount) from goods_amounts ga where ga.rev_date = days.date), 0) as goods_revenue,
            coalesce((select sum(amount) from refund_amounts ra where ra.rev_date = days.date), 0) as refund_amount
        from (select gs::date as date from generate_series(p_from, p_to, interval '1 day') gs) days
    )
    select json_agg(json_build_object(
        'date', d.date,
        'classRevenue', d.class_revenue,
        'periodPassRevenue', d.period_pass_revenue,
        'goodsRevenue', d.goods_revenue,
        'refundAmount', d.refund_amount,
        'total', d.class_revenue + d.period_pass_revenue + d.goods_revenue + d.refund_amount
    ) order by d.date)
    into result
    from daily d;

    return coalesce(result, '[]'::json);
end;
$function$;
revoke all on function class_revenue_daily_summary(uuid,date,date) from public, anon, authenticated, service_role;
grant execute on function class_revenue_daily_summary(uuid,date,date) to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.class_revenue_for_date(p_center_id uuid, p_date date)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_mode  text;
    result  json;
begin
    if not (p_center_id in (select my_managed_center_ids()) or is_platform_admin()) then
        raise exception '이 센터의 수업매출을 볼 권한이 없어요';
    end if;

    select coalesce(unlimited_pass_revenue_mode, 'usage_split') into v_mode
    from center_settings where center_id = p_center_id;
    v_mode := coalesce(v_mode, 'usage_split');

    with count_sessions as (
        select
            r.membership_id, r.profile_id, c.id as class_id, c.start_time as class_start_time,
            row_number() over (partition by r.membership_id order by c.start_time) as session_index
        from reservations r
        join classes c on c.id = r.class_id and c.status <> 'cancelled'
        join memberships m on m.id = r.membership_id and m.center_id = p_center_id
        join products pr on pr.id = m.product_id and pr.product_kind = 'pass'
            and m.pass_type = 'count' and coalesce(pr.unlimited_pass, false) = false
        where r.status in ('confirmed', 'attended', 'no_show')
    ),
    membership_paid as (
        select membership_id, sum(total_amount) as paid_total
        from payments
        where center_id = p_center_id and payment_provider is distinct from 'mock' and sale_type <> 'refund'
        group by membership_id
    ),
    period_usage as ( -- f16-remainder
        select r2.id as reservation_id, r2.membership_id,
               count(*) over (partition by r2.membership_id) as total_used,
               row_number() over (partition by r2.membership_id order by c2.start_time, r2.id) as usage_index
        from reservations r2
        join classes c2 on c2.id = r2.class_id and c2.status <> 'cancelled'
        where r2.status in ('confirmed', 'attended', 'no_show')
    ),
    rows_union as (
        select
            'class'::text as type,
            c.id as class_id, c.title as class_title, c.start_time as time, c.place as place,
            null::text as product_name,
            coalesce(pf.name, '(회원)') as profile_name,
            coalesce(
                msa.amount,
                floor(coalesce(mp.paid_total, 0)::numeric / nullif(m.total_count, 0))::int
                    + (case when cs.session_index <= (coalesce(mp.paid_total, 0) % nullif(m.total_count, 1)) then 1 else 0 end)
            , 0) as amount,
            cs.membership_id as membership_id,
            cs.session_index as session_index,
            m.total_count as total_sessions
        from count_sessions cs
        join memberships m on m.id = cs.membership_id
        join classes c on c.id = cs.class_id
        left join profiles pf on pf.id = cs.profile_id
        left join membership_paid mp on mp.membership_id = cs.membership_id
        left join membership_session_amounts msa on msa.membership_id = cs.membership_id and msa.session_index = cs.session_index
        where (cs.class_start_time at time zone 'Asia/Seoul')::date = p_date

        union all

        select
            'class'::text as type,
            c.id as class_id, c.title as class_title, c.start_time as time, c.place as place,
            null::text as product_name,
            coalesce(pf.name, '(회원)') as profile_name,
            coalesce(floor(coalesce(mp.paid_total, 0)::numeric / nullif(pu.total_used, 0))::int + (case when pu.usage_index <= (coalesce(mp.paid_total, 0) % nullif(pu.total_used, 0)) then 1 else 0 end), 0) as amount,
            null::uuid as membership_id,
            null::int as session_index,
            null::int as total_sessions
        from reservations r
        join classes c on c.id = r.class_id and c.status <> 'cancelled'
        join memberships m on m.id = r.membership_id and m.center_id = p_center_id
        join products pr on pr.id = m.product_id and pr.product_kind = 'pass'
            and (m.pass_type = 'period' or coalesce(pr.unlimited_pass, false) = true)
        left join profiles pf on pf.id = r.profile_id
        left join membership_paid mp on mp.membership_id = r.membership_id
        left join period_usage pu on pu.reservation_id = r.id
        where r.status in ('confirmed', 'attended', 'no_show')
          and (c.start_time at time zone 'Asia/Seoul')::date = p_date
          and v_mode = 'usage_split'

        union all

        select
            'period_pass'::text as type,
            null::uuid, null::text, null::timestamptz, null::text,
            pr.name as product_name,
            coalesce(pf.name, '(회원)') as profile_name,
            p.total_amount as amount,
            null::uuid, null::int, null::int
        from payments p
        join memberships m on m.id = p.membership_id and m.center_id = p_center_id
        join products pr on pr.id = m.product_id and pr.product_kind = 'pass'
            and (m.pass_type = 'period' or coalesce(pr.unlimited_pass, false) = true)
        left join profiles pf on pf.id = p.profile_id
        where p.center_id = p_center_id and p.payment_provider is distinct from 'mock' and p.sale_type <> 'refund'
          and v_mode = 'purchase_date_full'
          and (p.paid_at at time zone 'Asia/Seoul')::date = p_date

        union all

        select
            'goods'::text as type,
            null::uuid, null::text, null::timestamptz, null::text,
            pr.name as product_name,
            coalesce(pf.name, '(회원)') as profile_name,
            p.total_amount as amount,
            null::uuid, null::int, null::int
        from payments p
        join memberships m on m.id = p.membership_id and m.center_id = p_center_id
        join products pr on pr.id = m.product_id and pr.product_kind = 'goods'
        left join profiles pf on pf.id = p.profile_id
        where p.center_id = p_center_id and p.payment_provider is distinct from 'mock' and p.sale_type <> 'refund'
          and (p.paid_at at time zone 'Asia/Seoul')::date = p_date

        union all

        select
            'refund'::text as type,
            null::uuid, null::text, null::timestamptz, null::text,
            null::text as product_name,
            coalesce(pf.name, '(회원)') as profile_name,
            p.total_amount as amount,
            null::uuid, null::int, null::int
        from payments p
        left join profiles pf on pf.id = p.profile_id
        where p.center_id = p_center_id and p.payment_provider is distinct from 'mock' and p.sale_type = 'refund'
          and (p.paid_at at time zone 'Asia/Seoul')::date = p_date
    )
    select json_agg(json_build_object(
        'type', type, 'classId', class_id, 'classTitle', class_title,
        'time', time, 'place', place, 'productName', product_name,
        'profileName', profile_name, 'amount', amount,
        'membershipId', membership_id, 'sessionIndex', session_index, 'totalSessions', total_sessions
    ))
    into result
    from rows_union;

    return coalesce(result, '[]'::json);
end;
$function$;
revoke all on function class_revenue_for_date(uuid,date) from public, anon, authenticated, service_role;
grant execute on function class_revenue_for_date(uuid,date) to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.consume_phone_otp_send_attempt(p_ip_hash text, p_ip_hourly_cap integer DEFAULT 10, p_global_daily_cap integer DEFAULT 500)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
    v_ip_count int;
    v_global_count int;
begin
    if p_ip_hash is null or length(p_ip_hash) = 0 then
        raise exception 'ip hash required';
    end if;

    perform pg_advisory_xact_lock(
        hashtextextended('phone_otp_send_attempts', 0)
    );

    delete from public.phone_otp_send_attempts
    where created_at < now() - interval '2 days';

    select count(*)
    into v_ip_count
    from public.phone_otp_send_attempts
    where ip_hash = p_ip_hash
      and created_at >= now() - interval '1 hour';

    if v_ip_count >= greatest(p_ip_hourly_cap, 1) then
        return 'ip_limit';
    end if;

    select count(*)
    into v_global_count
    from public.phone_otp_send_attempts
    where created_at >= now() - interval '24 hours';

    if v_global_count >= greatest(p_global_daily_cap, 1) then
        return 'global_limit';
    end if;

    insert into public.phone_otp_send_attempts (ip_hash)
    values (p_ip_hash);

    return 'ok';
end;
$function$;
revoke all on function consume_phone_otp_send_attempt(text,integer,integer) from public, anon, authenticated, service_role;
grant execute on function consume_phone_otp_send_attempt(text,integer,integer) to "service_role";

CREATE OR REPLACE FUNCTION public.create_announcement(p_center_id uuid, p_title text, p_body text, p_photos text[] DEFAULT NULL::text[], p_pinned boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_id uuid;
    v_center_name text;
    r record;
begin
    if not (has_permission(p_center_id, 'board.notice.write') or is_platform_admin()) then
        raise exception '이 센터에 공지할 권한이 없어요';
    end if;

    insert into center_announcements(center_id, title, body, photos, pinned, created_by)
    values (p_center_id, p_title, p_body, p_photos, p_pinned, my_account_id())
    returning id into v_id;

    select name into v_center_name from centers where id = p_center_id;

    -- 이 센터에 관계된 회원 전원(계정 단위 중복 제거)에게 알림
    for r in
        select distinct pr.account_id
          from memberships m
          join profiles pr on pr.id = m.profile_id
         where m.center_id = p_center_id
        union
        select distinct pr2.account_id
          from reservations rv
          join classes c on c.id = rv.class_id
          join profiles pr2 on pr2.id = rv.profile_id
         where c.center_id = p_center_id
    loop
        perform push_notification(
            r.account_id, 'announcement',
            coalesce(v_center_name, '센터') || ' 공지',
            p_title, p_center_id, '/notifications', jsonb_build_object('announcement_id', v_id)
        );
    end loop;

    return v_id;
end;
$function$;
revoke all on function create_announcement(uuid,text,text,text[],boolean) from public, anon, authenticated, service_role;
grant execute on function create_announcement(uuid,text,text,text[],boolean) to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.create_default_center_payout_account()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    insert into center_payout_accounts (center_id, status)
    values (new.id, 'not_registered')
    on conflict (center_id) do nothing;
    return new;
end;
$function$;
revoke all on function create_default_center_payout_account() from public, anon, authenticated, service_role;
grant execute on function create_default_center_payout_account() to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.create_default_center_roles()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    insert into center_roles (center_id, name, role_key, is_system, is_owner, sort_order) values
        (new.id, '스튜디오 오너', 'owner',   true, true,  0),
        (new.id, '매니저',       'manager', true, false, 1),
        (new.id, '강사',         'trainer', true, false, 2);
    return new;
end;
$function$;
revoke all on function create_default_center_roles() from public, anon, authenticated, service_role;
grant execute on function create_default_center_roles() to public;
grant execute on function create_default_center_roles() to "anon";
grant execute on function create_default_center_roles() to "authenticated";

CREATE OR REPLACE FUNCTION public.delete_class_group_safe(p_group_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    v_center_id uuid;
    v_format    text;
    v_title     text;
    v_active    int;
    v_is_own    boolean;
    v_is_past   boolean;
    v_key       text;
    v_verb      text;
begin
    select center_id, class_format, title into v_center_id, v_format, v_title
    from classes where recurring_group_id = p_group_id limit 1;
    if not found then
        raise exception '수업을 찾을 수 없어요';
    end if;

    v_is_own := not exists (
            select 1 from class_trainers ct join classes c on c.id = ct.class_id
             where c.recurring_group_id = p_group_id
        )
        or exists (
            select 1 from class_trainers ct join classes c on c.id = ct.class_id
             where c.recurring_group_id = p_group_id and ct.account_id = my_account_id()
        );
    v_is_past := exists (select 1 from classes where recurring_group_id = p_group_id and start_time < now());
    v_verb := case when v_is_past then 'past_delete' else 'delete' end;
    v_key := 'schedule.' || (case when v_is_own then 'own' else 'other' end) || '.' ||
             (case when v_format = 'private' then 'private' else 'group' end) || '.' || v_verb;
    if not has_permission(v_center_id, v_key) and not is_platform_admin() then
        raise exception '이 수업을 삭제할 권한이 없어요';
    end if;

    select count(*) into v_active from reservations
    where class_id in (select id from classes where recurring_group_id = p_group_id)
      and status in ('confirmed','waitlisted','attended');
    if v_active > 0 then
        raise exception '확정·대기·출석 예약이 있어 삭제할 수 없어요 (%건). 먼저 처리해주세요', v_active;
    end if;

    delete from reservations
    where class_id in (select id from classes where recurring_group_id = p_group_id);
    delete from classes where recurring_group_id = p_group_id;

    if not exists (select 1 from classes where center_id = v_center_id and title = v_title) then
        delete from membership_schedule_rules
        where class_title = v_title
          and product_id in (select id from products where center_id = v_center_id);
    end if;

    return json_build_object('deleted', true);
end;
$function$;
revoke all on function delete_class_group_safe(uuid) from public, anon, authenticated, service_role;
grant execute on function delete_class_group_safe(uuid) to "authenticated";
grant execute on function delete_class_group_safe(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.delete_class_safe(p_class_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    v_center_id uuid;
    v_format    text;
    v_title     text;
    v_start     timestamptz;
    v_active    int;
    v_is_own    boolean;
    v_key       text;
    v_verb      text;
begin
    select center_id, class_format, title, start_time into v_center_id, v_format, v_title, v_start
    from classes where id = p_class_id;
    if not found then
        raise exception '수업을 찾을 수 없어요';
    end if;

    v_is_own := not exists (select 1 from class_trainers where class_id = p_class_id)
             or exists (select 1 from class_trainers where class_id = p_class_id and account_id = my_account_id());
    v_verb := case when v_start < now() then 'past_delete' else 'delete' end;
    v_key := 'schedule.' || (case when v_is_own then 'own' else 'other' end) || '.' ||
             (case when v_format = 'private' then 'private' else 'group' end) || '.' || v_verb;
    if not has_permission(v_center_id, v_key) and not is_platform_admin() then
        raise exception '이 수업을 삭제할 권한이 없어요';
    end if;

    select count(*) into v_active from reservations
    where class_id = p_class_id and status in ('confirmed','waitlisted','attended');
    if v_active > 0 then
        raise exception '확정·대기·출석 예약이 있어 삭제할 수 없어요 (%건). 먼저 처리해주세요', v_active;
    end if;

    delete from reservations where class_id = p_class_id;
    delete from classes where id = p_class_id;

    if not exists (select 1 from classes where center_id = v_center_id and title = v_title) then
        delete from membership_schedule_rules
        where class_title = v_title
          and product_id in (select id from products where center_id = v_center_id);
    end if;

    return json_build_object('deleted', true);
end;
$function$;
revoke all on function delete_class_safe(uuid) from public, anon, authenticated, service_role;
grant execute on function delete_class_safe(uuid) to "authenticated";
grant execute on function delete_class_safe(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.delete_inquiry_message_safe(p_message_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_center  uuid;
    v_sender  uuid;
    v_role    text;
begin
    select t.center_id, m.sender_account_id, m.sender_role
      into v_center, v_sender, v_role
      from inquiry_messages m
      join inquiry_threads t on t.id = m.thread_id
     where m.id = p_message_id;

    if v_center is null then
        raise exception '메시지를 찾을 수 없어요';
    end if;

    if v_role <> 'manager' then
        raise exception '회원이 보낸 메시지는 이 기능으로 삭제할 수 없어요';
    end if;

    if not (
        (v_sender = my_account_id() and has_permission(v_center, 'board.inquiry.comment'))
        or has_permission(v_center, 'board.inquiry.comment_other')
        or is_platform_admin()
    ) then
        raise exception '이 댓글을 삭제할 권한이 없어요';
    end if;

    delete from inquiry_messages where id = p_message_id;
end;
$function$;
revoke all on function delete_inquiry_message_safe(uuid) from public, anon, authenticated, service_role;
grant execute on function delete_inquiry_message_safe(uuid) to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.enforce_pg_checkout_override_admin_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.pg_checkout_override is distinct from old.pg_checkout_override then
    if auth.uid() is not null and not is_platform_admin() then
      raise exception '이 값은 운영자만 변경할 수 있어요';
    end if;
  end if;
  return new;
end;
$function$;
revoke all on function enforce_pg_checkout_override_admin_only() from public, anon, authenticated, service_role;
grant execute on function enforce_pg_checkout_override_admin_only() to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.enforce_product_sale_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_max  int;
    v_sold int;
begin
    if new.product_id is null then
        return new;
    end if;
    if new.status = 'refunded' then
        return new;
    end if;

    -- UPDATE인데 상품도 안 바뀌고 이미 카운트되고 있던 행(원래도 refunded가 아니었음)
    -- 이면 한도 재확인이 필요 없다 — remaining_count 차감 등 흔한 업데이트마다 매번
    -- 다시 세면, 이미 정원이 찬 상품의 기존 보유자 행을 만지는 것만으로 잘못 차단될 수
    -- 있음(자기 자신이 이미 sold 카운트에 포함돼 있으므로).
    if TG_OP = 'UPDATE'
       and new.product_id is not distinct from old.product_id
       and old.status <> 'refunded' then
        return new;
    end if;

    -- 같은 상품에 대한 동시 발급/재지정 요청을 직렬화 — 이 잠금이 없으면 두 요청이
    -- 동시에 "아직 여유 있음"으로 판정해 정원을 넘길 수 있음(경쟁 상태).
    select max_quantity into v_max from products where id = new.product_id for update;

    if v_max is null then
        return new;
    end if;

    select count(*) into v_sold from memberships
    where product_id = new.product_id and status <> 'refunded';

    if v_sold >= v_max then
        raise exception '이 상품은 판매 수량이 모두 소진됐어요';
    end if;

    return new;
end;
$function$;
revoke all on function enforce_product_sale_limit() from public, anon, authenticated, service_role;
grant execute on function enforce_product_sale_limit() to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.evaluate_notification_rules()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    rule record;
    target record;
    v_tpl text;
    v_tplcode text;
    v_msg text;
    v_count int := 0;
begin
    for rule in
        select *
        from notification_rules
        where is_active = true
          and send_alimtalk = true
          and template_id is not null
    loop
        select content, aligo_template_code
        into v_tpl, v_tplcode
        from alimtalk_templates
        where id = rule.template_id
          and status = 'approved'
          and is_active = true;

        if v_tpl is null then
            continue;
        end if;

        if rule.trigger_type = 'count_low'
           and rule.threshold_count is not null then

            for target in
                select
                    m.id as membership_id,
                    m.profile_id,
                    coalesce(m.product_name, '수강권') as pass_name,
                    m.remaining_count,
                    pr.name as member_name
                from memberships m
                join profiles pr on pr.id = m.profile_id
                where m.status = 'active'
                  and m.center_id = rule.center_id
                  and m.remaining_count = rule.threshold_count
            loop
                continue when exists (
                    select 1
                    from messages
                    where rule_id = rule.id
                      and target_profile_ids = array[target.profile_id]
                      and created_at::date = current_date
                );

                v_msg := replace(
                    replace(
                        replace(
                            v_tpl,
                            '[[회원명]]',
                            target.member_name
                        ),
                        '[[수강권명]]',
                        target.pass_name
                    ),
                    '[[수강권 잔여횟수]]',
                    target.remaining_count::text
                );

                insert into messages (
                    center_id,
                    channel,
                    content,
                    target_profile_ids,
                    scheduled_at,
                    status,
                    rule_id,
                    aligo_template_code
                )
                values (
                    rule.center_id,
                    'alimtalk',
                    v_msg,
                    array[target.profile_id],
                    now(),
                    'scheduled',
                    rule.id,
                    v_tplcode
                );

                v_count := v_count + 1;
            end loop;


        elsif rule.trigger_type = 'membership_expiring'
          and rule.days_before is not null then

            for target in
                select
                    m.id as membership_id,
                    m.profile_id,
                    coalesce(m.product_name, '수강권') as pass_name,
                    m.expires_at,
                    pr.name as member_name
                from memberships m
                join profiles pr on pr.id = m.profile_id
                where m.status = 'active'
                  and m.center_id = rule.center_id
                  and m.expires_at = current_date + rule.days_before
            loop
                continue when exists (
                    select 1
                    from messages
                    where rule_id = rule.id
                      and target_profile_ids = array[target.profile_id]
                      and created_at::date = current_date
                );

                v_msg := replace(
                    replace(
                        replace(
                            v_tpl,
                            '[[회원명]]',
                            target.member_name
                        ),
                        '[[수강권명]]',
                        target.pass_name
                    ),
                    '[[수강권 잔여일]]',
                    rule.days_before::text
                );

                insert into messages (
                    center_id,
                    channel,
                    content,
                    target_profile_ids,
                    scheduled_at,
                    status,
                    rule_id,
                    aligo_template_code
                )
                values (
                    rule.center_id,
                    'alimtalk',
                    v_msg,
                    array[target.profile_id],
                    now(),
                    'scheduled',
                    rule.id,
                    v_tplcode
                );

                v_count := v_count + 1;
            end loop;


        elsif rule.trigger_type = 'expired_rebuy'
          and rule.days_before is not null then

            for target in
                select
                    m.id as membership_id,
                    m.profile_id,
                    coalesce(m.product_name, '수강권') as pass_name,
                    pr.name as member_name
                from memberships m
                join profiles pr on pr.id = m.profile_id
                join accounts a on a.id = pr.account_id
                where m.status = 'expired'
                  and m.center_id = rule.center_id
                  and m.expires_at = current_date - rule.days_before
                  and a.marketing_consent is true
                  and a.deactivated_at is null
            loop
                continue when exists (
                    select 1
                    from messages
                    where rule_id = rule.id
                      and target_profile_ids = array[target.profile_id]
                      and created_at::date = current_date
                );

                v_msg := replace(
                    replace(
                        v_tpl,
                        '[[회원명]]',
                        target.member_name
                    ),
                    '[[수강권명]]',
                    target.pass_name
                );

                insert into messages (
                    center_id,
                    channel,
                    content,
                    target_profile_ids,
                    scheduled_at,
                    status,
                    rule_id,
                    aligo_template_code
                )
                values (
                    rule.center_id,
                    'alimtalk',
                    v_msg,
                    array[target.profile_id],
                    now(),
                    'scheduled',
                    rule.id,
                    v_tplcode
                );

                v_count := v_count + 1;
            end loop;


        elsif rule.trigger_type = 'pause_ending'
          and rule.days_before is not null then

            for target in
                select
                    m.id as membership_id,
                    m.profile_id,
                    coalesce(m.product_name, '수강권') as pass_name,
                    pr.name as member_name
                from memberships m
                join profiles pr on pr.id = m.profile_id
                where m.status = 'paused'
                  and m.center_id = rule.center_id
                  and m.paused_until = current_date + rule.days_before
            loop
                continue when exists (
                    select 1
                    from messages
                    where rule_id = rule.id
                      and target_profile_ids = array[target.profile_id]
                      and created_at::date = current_date
                );

                v_msg := replace(
                    replace(
                        v_tpl,
                        '[[회원명]]',
                        target.member_name
                    ),
                    '[[수강권명]]',
                    target.pass_name
                );

                insert into messages (
                    center_id,
                    channel,
                    content,
                    target_profile_ids,
                    scheduled_at,
                    status,
                    rule_id,
                    aligo_template_code
                )
                values (
                    rule.center_id,
                    'alimtalk',
                    v_msg,
                    array[target.profile_id],
                    now(),
                    'scheduled',
                    rule.id,
                    v_tplcode
                );

                v_count := v_count + 1;
            end loop;


        elsif rule.trigger_type = 'birthday' then

            for target in
                select distinct
                    pr.id as profile_id,
                    pr.name as member_name
                from memberships m
                join profiles pr on pr.id = m.profile_id
                join accounts a on a.id = pr.account_id
                where m.center_id = rule.center_id
                  and pr.birth_date is not null
                  and a.marketing_consent is true
                  and a.deactivated_at is null
                  and extract(month from pr.birth_date)
                      = extract(month from (now() at time zone 'Asia/Seoul'))
                  and extract(day from pr.birth_date)
                      = extract(day from (now() at time zone 'Asia/Seoul'))
            loop
                continue when exists (
                    select 1
                    from messages
                    where rule_id = rule.id
                      and target_profile_ids = array[target.profile_id]
                      and created_at::date = current_date
                );

                v_msg := replace(
                    v_tpl,
                    '[[회원명]]',
                    target.member_name
                );

                insert into messages (
                    center_id,
                    channel,
                    content,
                    target_profile_ids,
                    scheduled_at,
                    status,
                    rule_id,
                    aligo_template_code
                )
                values (
                    rule.center_id,
                    'alimtalk',
                    v_msg,
                    array[target.profile_id],
                    now(),
                    'scheduled',
                    rule.id,
                    v_tplcode
                );

                v_count := v_count + 1;
            end loop;

        end if;
    end loop;

    return v_count;
end;
$function$;
revoke all on function evaluate_notification_rules() from public, anon, authenticated, service_role;
grant execute on function evaluate_notification_rules() to "service_role";

CREATE OR REPLACE FUNCTION public.extend_passes_after_dormant(p_center_member_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_cm   center_members;
    v_days integer;
    v_n    integer;
begin
    select * into v_cm from center_members where id = p_center_member_id for update;
    if not found then
        raise exception '회원을 찾을 수 없어요';
    end if;
    if not (has_permission(v_cm.center_id, 'customer.member.update') or is_platform_admin()) then
        raise exception '회원 상태를 변경할 권한이 없어요';
    end if;
    if v_cm.status <> 'dormant' or v_cm.dormant_since is null then
        return 0;
    end if;
    v_days := floor(extract(epoch from (now() - v_cm.dormant_since)) / 86400)::integer;

    -- 휴면 회차 소비: 연장 일수가 0이어도 이 회차는 처리된 것으로 비운다(같은 회차 재요청이 나중에 일수가 차서 연장되는 일 방지).
    update center_members set dormant_since = null where id = v_cm.id;
    if v_days <= 0 then
        return 0;
    end if;

    perform set_config('app.membership_expiry_write', 'on', true);
    update memberships set expires_at = expires_at + v_days
     where profile_id = v_cm.profile_id and center_id = v_cm.center_id
       and status = 'active' and expires_at is not null;
    get diagnostics v_n = row_count;
    perform set_config('app.membership_expiry_write', '', true);
    return v_n;
end;
$function$;
revoke all on function extend_passes_after_dormant(uuid) from public, anon, authenticated, service_role;
grant execute on function extend_passes_after_dormant(uuid) to "authenticated";
grant execute on function extend_passes_after_dormant(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.fetch_member_phones_safe(p_profile_ids uuid[], p_center_id uuid)
 RETURNS TABLE(profile_id uuid, account_phone text, profile_phone text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_can boolean;
begin
    v_can := has_permission(p_center_id, 'customer.member.phone') or is_platform_admin();

    return query
        select p.id,
               case when v_can then a.phone else null end,
               case when v_can then p.phone else null end
        from profiles p
        left join accounts a on a.id = p.account_id
        where p.id = any(p_profile_ids)
          and exists (
              select 1 from center_members cm
              where cm.center_id = p_center_id and cm.profile_id = p.id
          );
end;
$function$;
revoke all on function fetch_member_phones_safe(uuid[],uuid) from public, anon, authenticated, service_role;
grant execute on function fetch_member_phones_safe(uuid[],uuid) to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.fetch_public_storefront_product_periods(p_center_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(product_id uuid, expiry_mode text, expiry_days integer, expiry_date date, rolling_month_cutoff_day integer, rolling_month_allow_early_use boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select
        p.id,
        p.expiry_mode,
        p.expiry_days,
        p.expiry_date,
        p.rolling_month_cutoff_day,
        coalesce(p.rolling_month_allow_early_use, false)
    from products p
    join centers c on c.id = p.center_id
    where c.status = 'approved'
      and not c.is_internal
      and p.is_active
      and p.is_on_sale
      and not fixed_expiry_passed(p.expiry_mode, p.expiry_date)   -- [만료 상품] 고정 만료일(KST)이 오늘보다 이전이면 목록에서 제외
      and p.visibility_type = 'all'
      and (not coalesce(p.purchase_count_selectable, false)
           or exists (select 1 from product_count_prices t where t.product_id = p.id))
      and nicepay_review_center_member_allowed(c.id)   -- [NICEPAY 심사 분리]
      and (p_center_id is null or p.center_id = p_center_id)
    limit 500;
$function$;
revoke all on function fetch_public_storefront_product_periods(uuid) from public, anon, authenticated, service_role;
grant execute on function fetch_public_storefront_product_periods(uuid) to "anon";
grant execute on function fetch_public_storefront_product_periods(uuid) to "authenticated";

CREATE OR REPLACE FUNCTION public.fetch_public_storefront_products(p_center_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, center_id uuid, center_name text, name text, price integer, product_kind text, description text, total_count integer, unlimited boolean, unlimited_pass boolean, group_label text, remaining integer, purchase_count_selectable boolean, min_purchase_count integer, max_purchase_count integer, min_tier_price integer, max_tier_price integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select
        p.id,
        p.center_id,
        c.name,
        p.name,
        p.price,
        p.product_kind,
        p.description,
        p.total_count,
        p.unlimited,
        p.unlimited_pass,
        p.group_label,
        case
            when p.max_quantity is null then null
            else greatest(
                0,
                p.max_quantity - (
                    select count(*)::int from memberships m
                    where m.product_id = p.id and m.status <> 'refunded'
                )
            )
        end,
        coalesce(p.purchase_count_selectable, false),
        (select min(t.count) from product_count_prices t where t.product_id = p.id),
        (select max(t.count) from product_count_prices t where t.product_id = p.id),
        (select min(t.price) from product_count_prices t where t.product_id = p.id),
        (select max(t.price) from product_count_prices t where t.product_id = p.id)
    from products p
    join centers c on c.id = p.center_id
    where c.status = 'approved'
      and not c.is_internal   -- QA/내부 센터는 공개 목록에 절대 나오지 않는다
      and nicepay_review_center_member_allowed(c.id)   -- [NICEPAY 심사 분리] 심사 센터는 심사관에게만, 심사관에게는 심사 센터만
      and p.is_active
      and p.is_on_sale
      and not fixed_expiry_passed(p.expiry_mode, p.expiry_date)   -- [만료 상품] 고정 만료일(KST)이 오늘보다 이전이면 목록에서 제외
      and p.visibility_type = 'all'
      -- 횟수 선택형인데 가격표가 아직 없으면(설정 중) 공개하지 않는다
      and (not coalesce(p.purchase_count_selectable, false)
           or exists (select 1 from product_count_prices t where t.product_id = p.id))
      and (p_center_id is null or p.center_id = p_center_id)
    order by c.name asc, p.product_kind asc, p.price asc
    limit 500;
$function$;
revoke all on function fetch_public_storefront_products(uuid) from public, anon, authenticated, service_role;
grant execute on function fetch_public_storefront_products(uuid) to "anon";
grant execute on function fetch_public_storefront_products(uuid) to "authenticated";

CREATE OR REPLACE FUNCTION public.find_mergeable_account_by_my_email()
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_my_email text;
    v_other_auth_id uuid;
begin
    select email into v_my_email from auth.users where id = auth.uid();
    if v_my_email is null then
        return null;
    end if;

    select au.id into v_other_auth_id
    from auth.users au
    join accounts a on a.auth_id = au.id
    where au.email = v_my_email
      and au.id <> auth.uid()
      and a.merged_into is null
    limit 1;

    if v_other_auth_id is null then
        return null;
    end if;

    return json_build_object('email', v_my_email);
end;
$function$;
revoke all on function find_mergeable_account_by_my_email() from public, anon, authenticated, service_role;
grant execute on function find_mergeable_account_by_my_email() to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.guard_center_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    -- 서버 작업:
    -- service_role JWT 또는 SQL Editor/cron처럼 요청 JWT가 없는 DB 내부 작업.
    -- anon JWT는 trusted 경로에서 제외한다.
    if auth.uid() is null
       and coalesce(auth.jwt() ->> 'role', '') <> 'anon' then
        return new;
    end if;

    -- 플랫폼 운영자는 기존 동작 유지
    if public.is_platform_admin() then
        return new;
    end if;

    -- 일반 로그인 사용자는 승인 상태/내부 QA 여부를 직접 정할 수 없다
    new.status := 'pending';
    new.is_internal := false;

    return new;
end;
$function$;
revoke all on function guard_center_insert() from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.guard_center_status_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if new.status is distinct from old.status and not is_platform_admin() then
        raise exception '센터 승인 상태는 플랫폼 운영자만 변경할 수 있어요';
    end if;
    return new;
end;
$function$;
revoke all on function guard_center_status_change() from public, anon, authenticated, service_role;
grant execute on function guard_center_status_change() to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.kr_phone_digits(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
    select case
        when d ~ '^82' and length(d) between 11 and 13 then
            case
                when substr(d, 3) ~ '^0'
                    then substr(d, 3)
                else '0' || substr(d, 3)
            end
        else d
    end
    from (
        select regexp_replace(
            coalesce(p, ''),
            '[^0-9]',
            '',
            'g'
        ) as d
    ) x;
$function$;
revoke all on function kr_phone_digits(text) from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.manager_book_member(p_class_id uuid, p_profile_id uuid, p_membership_id uuid DEFAULT NULL::uuid, p_deduct boolean DEFAULT true)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    v_class     record;
    v_mem       record;
    v_confirmed int;
    v_existing  int;
    v_type      text;
    v_consumed  boolean;
begin
    select * into v_class from classes where id = p_class_id;
    if not found then
        raise exception '수업을 찾을 수 없어요';
    end if;

    if not (v_class.center_id in (select my_managed_center_ids()) or is_platform_admin()) then
        raise exception '이 수업에 예약할 권한이 없어요';
    end if;

    select count(*) into v_existing
    from reservations
    where class_id = p_class_id
      and profile_id = p_profile_id
      and status in ('confirmed', 'waitlisted', 'attended');
    if v_existing > 0 then
        raise exception '이미 이 수업에 예약되어 있어요';
    end if;

    if p_membership_id is not null then
        select * into v_mem from memberships
        where id = p_membership_id and profile_id = p_profile_id
        for update;
        if not found then
            raise exception '수강권을 찾을 수 없어요';
        end if;
        if p_deduct and v_mem.remaining_count is not null and v_mem.remaining_count <= 0 then
            raise exception '남은 횟수가 없어요';
        end if;
    end if;

    select count(*) into v_confirmed
    from reservations
    where class_id = p_class_id and status in ('confirmed', 'attended');

    v_consumed := (p_membership_id is not null and p_deduct);
    v_type := case when v_consumed then 'ADMIN_ASSIGNMENT' else 'ADMIN_FREE' end;

    insert into reservations (
        class_id, profile_id, membership_id, status,
        reservation_type, reservation_source, created_by_account_id,
        membership_consumed, is_capacity_override
    )
    values (
        p_class_id, p_profile_id, p_membership_id, 'confirmed',
        v_type, 'ADMIN', my_account_id(),
        v_consumed, (v_confirmed >= v_class.capacity)
    );

    if v_consumed then
        update memberships
           set remaining_count = remaining_count - 1
         where id = p_membership_id
           and remaining_count is not null;
    end if;

    return json_build_object(
        'booked', true,
        'over_capacity', v_confirmed >= v_class.capacity,
        'deducted', v_consumed
    );
end;
$function$;
revoke all on function manager_book_member(uuid,uuid,uuid,boolean) from public, anon, authenticated, service_role;
grant execute on function manager_book_member(uuid,uuid,uuid,boolean) to "authenticated";
grant execute on function manager_book_member(uuid,uuid,uuid,boolean) to "service_role";

CREATE OR REPLACE FUNCTION public.manager_grant_product(p_center_id uuid, p_profile_id uuid, p_product_id uuid, p_price integer, p_pay_method text, p_memo text DEFAULT NULL::text, p_paid_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_trainer_account_id uuid DEFAULT NULL::uuid, p_bound_day_of_week integer DEFAULT NULL::integer, p_bound_start_time time without time zone DEFAULT NULL::time without time zone, p_selected_size text DEFAULT NULL::text, p_selected_count integer DEFAULT NULL::integer)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_product       products;
    v_is_goods      boolean;
    v_unlimited     boolean;
    v_count         int;
    v_expires       date;
    v_starts        date := (now() at time zone 'Asia/Seoul')::date;
    v_rm            record;
    v_size          text;
    v_bound_dow     int;
    v_bound_time    time;
    v_sold          int;
    v_granter       text;
    v_memo          text;
    v_membership_id uuid;
    v_payment_id    uuid;
    v_granted_count int;
begin
    if not (
        (
            has_permission(p_center_id, 'customer.member.issue_pass')
            and has_permission(p_center_id, 'pass.payment.create')
        )
        or is_platform_admin()
    ) then
        raise exception '수강권/상품을 지급할 권한이 없어요';
    end if;

    if p_price is null or p_price < 0 then
        raise exception '가격을 올바르게 입력해주세요';
    end if;

    if p_pay_method not in ('card', 'cash', 'transfer', 'service') then
        raise exception '결제방법이 올바르지 않아요';
    end if;

    if p_price = 0 and p_pay_method <> 'service' then
        raise exception '가격이 0원이면 결제방법은 서비스(무상 지급)여야 해요';
    end if;

    if p_price > 0 and p_pay_method = 'service' then
        raise exception '가격이 있으면 서비스로는 지급할 수 없어요 — 결제방법을 골라주세요';
    end if;

    if not exists (
        select 1
        from center_members cm
        where cm.center_id = p_center_id
          and cm.profile_id = p_profile_id
    ) then
        raise exception '이 센터의 회원이 아니에요';
    end if;

    select *
    into v_product
    from products
    where id = p_product_id
      and center_id = p_center_id
    for update;

    if not found then
        raise exception '이 센터의 상품이 아니에요';
    end if;

    if not coalesce(v_product.is_active, false) then
        raise exception '삭제되었거나 비활성화된 상품이에요';
    end if;

    v_is_goods := v_product.product_kind = 'goods';

    if v_product.sizes is not null
       and coalesce(array_length(v_product.sizes, 1), 0) > 0 then

        v_size := nullif(btrim(coalesce(p_selected_size, '')), '');

        if v_size is null then
            raise exception '사이즈를 선택해주세요';
        end if;

        if not (v_size = any(v_product.sizes)) then
            raise exception '선택할 수 없는 사이즈예요';
        end if;
    else
        v_size := null;
    end if;

    if not v_is_goods
       and coalesce(v_product.weekday_selectable, false) then

        if p_bound_day_of_week is null
           or p_bound_day_of_week < 0
           or p_bound_day_of_week > 6 then
            raise exception '이용 요일을 선택해주세요';
        end if;

        v_bound_dow := p_bound_day_of_week;

        if coalesce(v_product.time_selectable, false) then
            if p_bound_start_time is null then
                raise exception '이용 시간을 선택해주세요';
            end if;

            v_bound_time := p_bound_start_time;
        end if;

        perform public.validate_product_schedule_selection(
            v_product.id,
            v_bound_dow,
            v_bound_time
        );
    end if;

    if v_product.max_quantity is not null then
        select count(*)
        into v_sold
        from memberships
        where product_id = v_product.id
          and status <> 'refunded';

        if v_sold >= v_product.max_quantity then
            raise exception '지급 가능한 수량이 없어요(판매 수량이 모두 소진됐어요)';
        end if;
    end if;

    v_unlimited :=
        case
            when v_is_goods
                then coalesce(v_product.unlimited, false)
            else coalesce(v_product.unlimited_pass, false)
        end;

    if coalesce(v_product.purchase_count_selectable, false) then
        if p_selected_count is null then
            raise exception '지급할 횟수를 선택해주세요';
        end if;

        if not exists (
            select 1
            from product_count_prices
            where product_id = v_product.id
              and count = p_selected_count
        ) then
            raise exception '이 상품에서 지급할 수 없는 횟수예요(%회)', p_selected_count;
        end if;

        v_count := p_selected_count;
    else
        if p_selected_count is not null then
            raise exception '이 상품은 지급 횟수를 고를 수 없어요(상품 정의의 횟수로 지급돼요)';
        end if;

        v_count :=
            case
                when v_unlimited then null
                else v_product.total_count
            end;
    end if;

    v_granted_count := v_count;

    if v_product.expiry_mode = 'rolling_month' then
        select *
        into v_rm
        from calc_rolling_month_dates(
            now(),
            v_product.rolling_month_cutoff_day
        );

        v_expires := v_rm.expires_at;

        if not coalesce(v_product.rolling_month_allow_early_use, false) then
            v_starts := v_rm.starts_at;
        end if;

    elsif v_product.expiry_mode = 'date' then
        v_expires := v_product.expiry_date;

    elsif v_product.expiry_mode = 'days' then
        v_expires :=
            (
                (
                    now()
                    + (
                        coalesce(v_product.expiry_days, 0)
                        || ' days'
                    )::interval
                )
                at time zone 'Asia/Seoul'
            )::date;

    else
        v_expires := null;
    end if;

    insert into memberships (
        profile_id,
        center_id,
        product_id,
        product_name,
        pass_type,
        total_count,
        remaining_count,
        expires_at,
        starts_at,
        status,
        bound_day_of_week,
        bound_start_time,
        selected_size
    )
    values (
        p_profile_id,
        p_center_id,
        v_product.id,
        v_product.name,
        'count',
        v_count,
        v_count,
        v_expires,
        v_starts,
        'active',
        v_bound_dow,
        v_bound_time,
        v_size
    )
    returning id into v_membership_id;

    select name
    into v_granter
    from accounts
    where id = my_account_id();

    v_memo :=
        '[관리자 지급'
        || coalesce(' · ' || v_granter, '')
        || ']'
        || coalesce(
            ' ' || nullif(btrim(coalesce(p_memo, '')), ''),
            ''
        );

    insert into payments (
        center_id,
        profile_id,
        membership_id,
        sale_type,
        revenue_category,
        card_amount,
        cash_amount,
        transfer_amount,
        point_amount,
        total_amount,
        unpaid_amount,
        trainer_account_id,
        paid_at,
        memo,
        status
    )
    values (
        p_center_id,
        p_profile_id,
        v_membership_id,
        case
            when p_pay_method = 'service'
                then 'service'
            else 'new'
        end,
        case
            when v_is_goods
                then 'etc'
            else 'membership'
        end,
        case when p_pay_method = 'card' then p_price else 0 end,
        case when p_pay_method = 'cash' then p_price else 0 end,
        case when p_pay_method = 'transfer' then p_price else 0 end,
        0,
        p_price,
        0,
        p_trainer_account_id,
        coalesce(p_paid_at, now()),
        v_memo,
        'paid'
    )
    returning id into v_payment_id;

    return json_build_object(
        'membership_id', v_membership_id,
        'payment_id', v_payment_id,
        'product_kind', v_product.product_kind,
        'selected_size', v_size,
        'granted_count', v_granted_count
    );
end;
$function$;
revoke all on function manager_grant_product(uuid,uuid,uuid,integer,text,text,timestamp with time zone,uuid,integer,time without time zone,text,integer) from public, anon, authenticated, service_role;
grant execute on function manager_grant_product(uuid,uuid,uuid,integer,text,text,timestamp with time zone,uuid,integer,time without time zone,text,integer) to "authenticated";
grant execute on function manager_grant_product(uuid,uuid,uuid,integer,text,text,timestamp with time zone,uuid,integer,time without time zone,text,integer) to "service_role";

CREATE OR REPLACE FUNCTION public.manager_set_attendance(p_reservation_id uuid, p_status text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_res      record;
    v_class    record;
    v_restored boolean := false;
    v_admin_id uuid;
    v_is_own   boolean;
    v_format   text;
    v_verb     text;
    v_key      text;
begin
    if p_status not in ('attended', 'no_show', 'confirmed', 'cancelled') then
        raise exception '잘못된 상태예요';
    end if;

    select * into v_res from reservations where id = p_reservation_id for update;
    if not found then
        raise exception '예약을 찾을 수 없어요';
    end if;

    select * into v_class from classes where id = v_res.class_id;
    if not found then
        raise exception '수업을 찾을 수 없어요';
    end if;

    if p_status in ('attended', 'no_show') then
        if not (has_permission(v_class.center_id, 'schedule.attendance') or is_platform_admin()) then
            raise exception '이 예약을 처리할 권한이 없어요';
        end if;
    else
        v_is_own := not exists (select 1 from class_trainers where class_id = v_class.id)
                 or exists (select 1 from class_trainers where class_id = v_class.id and account_id = my_account_id());
        v_format := case when v_class.class_format = 'private' then 'private' else 'group' end;
        v_verb := case when p_status = 'confirmed' then 'booking' else 'cancel' end;
        if v_class.start_time < now() then
            v_verb := 'past_' || v_verb;
        end if;
        v_key := 'schedule.' || (case when v_is_own then 'own' else 'other' end) || '.' || v_format || '.' || v_verb;
        if not (has_permission(v_class.center_id, v_key) or is_platform_admin()) then
            raise exception '이 예약을 처리할 권한이 없어요';
        end if;
    end if;

    if v_res.status = 'cancelled' then
        raise exception '이미 취소된 예약이라 출결 상태를 바꿀 수 없어요';
    end if;

    if v_res.status = 'waitlisted' and p_status in ('attended', 'no_show') then
        raise exception '대기 중인 예약은 출석/결석으로 표시할 수 없어요 — 먼저 확정돼야 해요';
    end if;

    if v_res.status = 'waitlisted' and p_status = 'confirmed' then
        raise exception '대기 예약은 이 화면에서 바로 확정으로 바꿀 수 없어요 — 정원이 비면 자동으로 승격돼요';
    end if;

    v_admin_id := my_account_id();

    if p_status = 'cancelled' then
        if v_res.status in ('confirmed', 'attended', 'no_show') and v_res.membership_id is not null then
            update memberships
               set remaining_count = remaining_count + 1
             where id = v_res.membership_id
               and remaining_count is not null;
            v_restored := true;
        end if;

        update reservations
           set status = p_status,
               cancelled_by = v_admin_id,
               cancelled_at = now(),
               updated_at = now()
         where id = p_reservation_id;
    else
        update reservations
           set status = p_status, updated_at = now()
         where id = p_reservation_id;
    end if;

    return json_build_object('status', p_status, 'restored', v_restored);
end;
$function$;
revoke all on function manager_set_attendance(uuid,text) from public, anon, authenticated, service_role;
grant execute on function manager_set_attendance(uuid,text) to "authenticated";

CREATE OR REPLACE FUNCTION public.mark_notifications_read(p_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    if p_ids is null then
        update notifications set read_at = now()
         where recipient_account_id = my_account_id() and read_at is null;
    else
        update notifications set read_at = now()
         where recipient_account_id = my_account_id() and id = any(p_ids);
    end if;
end;
$function$;
revoke all on function mark_notifications_read(uuid[]) from public, anon, authenticated, service_role;
grant execute on function mark_notifications_read(uuid[]) to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.my_managed_center_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select center_id from manager_centers
    where account_id = my_account_id() and status = 'active';
$function$;
revoke all on function my_managed_center_ids() from public, anon, authenticated, service_role;
grant execute on function my_managed_center_ids() to public;
grant execute on function my_managed_center_ids() to "anon";
grant execute on function my_managed_center_ids() to "authenticated";

CREATE OR REPLACE FUNCTION public.my_member_coupons()
 RETURNS TABLE(id uuid, status text, issued_at timestamp with time zone, used_at timestamp with time zone, coupon_id uuid, name text, center_id uuid, center_name text, discount_type text, discount_value integer, max_discount_amount integer, minimum_order_amount integer, applies_to text, valid_from timestamp with time zone, valid_until timestamp with time zone, coupon_status text, product_ids uuid[])
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select mc.id, mc.status, mc.issued_at, mc.used_at,
           c.id, c.name, c.center_id, ce.name,
           c.discount_type, c.discount_value, c.max_discount_amount, c.minimum_order_amount,
           c.applies_to, c.valid_from, c.valid_until, c.status,
           coalesce((select array_agg(cp.product_id) from coupon_products cp where cp.coupon_id = c.id), '{}'::uuid[])
    from member_coupons mc
    join coupons c on c.id = mc.coupon_id
    join centers ce on ce.id = c.center_id
    where mc.center_member_id in (
        select cm.id from center_members cm where cm.profile_id in (select my_profile_ids())
    )
    order by mc.issued_at desc;
$function$;
revoke all on function my_member_coupons() from public, anon, authenticated, service_role;
grant execute on function my_member_coupons() to "authenticated";

CREATE OR REPLACE FUNCTION public.my_profile_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select id from profiles where account_id = my_account_id();
$function$;
revoke all on function my_profile_ids() from public, anon, authenticated, service_role;
grant execute on function my_profile_ids() to public;
grant execute on function my_profile_ids() to "anon";
grant execute on function my_profile_ids() to "authenticated";

CREATE OR REPLACE FUNCTION public.my_related_center_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select center_id from memberships where profile_id in (select my_profile_ids())
    union
    select c.center_id
      from reservations r
      join classes c on c.id = r.class_id
     where r.profile_id in (select my_profile_ids())
$function$;
revoke all on function my_related_center_ids() from public, anon, authenticated, service_role;
grant execute on function my_related_center_ids() to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.my_visible_account_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select mc.account_id from manager_centers mc
    where mc.center_id in (
        select center_id from manager_centers
        where account_id = (select id from accounts where auth_id = auth.uid())
          and status = 'active'
    )
    union
    select p.account_id from profiles p
    join center_members cm on cm.profile_id = p.id
    where cm.center_id in (
        select center_id from manager_centers
        where account_id = (select id from accounts where auth_id = auth.uid())
          and status = 'active'
    );
$function$;
revoke all on function my_visible_account_ids() from public, anon, authenticated, service_role;
grant execute on function my_visible_account_ids() to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.notify_upcoming_reservations()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    r record;
    v_count int := 0;
    v_kind text;
    v_when text;
    v_days int;
begin
    for r in
        select rv.id as reservation_id, rv.profile_id, pr.account_id,
               c.center_id, c.title, c.start_time,
               (c.start_time at time zone 'Asia/Seoul')::date as class_date
          from reservations rv
          join classes c on c.id = rv.class_id
          join profiles pr on pr.id = rv.profile_id
         where rv.status = 'confirmed'
           and (c.start_time at time zone 'Asia/Seoul')::date
               in ( (now() at time zone 'Asia/Seoul')::date,
                    (now() at time zone 'Asia/Seoul')::date + 3 )
    loop
        v_days := r.class_date - (now() at time zone 'Asia/Seoul')::date;
        if v_days = 0 then
            v_kind := 'reservation_today'; v_when := '오늘';
        else
            v_kind := 'reservation_3days'; v_when := '3일 뒤';
        end if;

        -- 중복 방지: 같은 예약/같은 종류 알림이 이미 있으면 건너뜀
        if exists (
            select 1 from notifications
             where recipient_account_id = r.account_id
               and kind = v_kind
               and data->>'reservation_id' = r.reservation_id::text
        ) then
            continue;
        end if;

        perform push_notification(
            r.account_id, v_kind,
            v_when || ' 수업이 있어요',
            r.title || ' · ' || to_char(r.start_time at time zone 'Asia/Seoul', 'MM/DD HH24:MI'),
            r.center_id, '/my-reservations',
            jsonb_build_object('reservation_id', r.reservation_id)
        );
        v_count := v_count + 1;
    end loop;
    return v_count;
end;
$function$;
revoke all on function notify_upcoming_reservations() from public, anon, authenticated, service_role;
grant execute on function notify_upcoming_reservations() to "service_role";

CREATE OR REPLACE FUNCTION public.open_inquiry_thread(p_center_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_account uuid := my_account_id();
    v_id uuid;
begin
    if v_account is null then
        raise exception '로그인이 필요해요';
    end if;

    select id into v_id from inquiry_threads
     where center_id = p_center_id and member_account_id = v_account;

    if v_id is null then
        insert into inquiry_threads(center_id, member_account_id)
        values (p_center_id, v_account)
        returning id into v_id;
    end if;

    return v_id;
end;
$function$;
revoke all on function open_inquiry_thread(uuid) from public, anon, authenticated, service_role;
grant execute on function open_inquiry_thread(uuid) to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.push_notification(p_recipient uuid, p_kind text, p_title text, p_body text, p_center uuid DEFAULT NULL::uuid, p_link text DEFAULT NULL::text, p_data jsonb DEFAULT NULL::jsonb)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    insert into notifications(recipient_account_id, kind, title, body, center_id, link, data)
    values (p_recipient, p_kind, p_title, p_body, p_center, p_link, p_data);
$function$;
revoke all on function push_notification(uuid,text,text,text,uuid,text,jsonb) from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.read_inquiry_thread(p_thread_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_account uuid := my_account_id();
    v_center uuid;
    v_member uuid;
begin
    select center_id, member_account_id into v_center, v_member
      from inquiry_threads where id = p_thread_id;
    if v_center is null then return; end if;

    if v_account = v_member then
        update inquiry_threads set member_unread = 0 where id = p_thread_id;
    elsif v_center in (select my_managed_center_ids()) or is_platform_admin() then
        update inquiry_threads set manager_unread = 0 where id = p_thread_id;
    end if;
end;
$function$;
revoke all on function read_inquiry_thread(uuid) from public, anon, authenticated, service_role;
grant execute on function read_inquiry_thread(uuid) to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.remove_holiday_safe(p_holiday_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    v_center_id uuid;
    v_date      date;
    v_restored  int;
begin
    select center_id, holiday_date into v_center_id, v_date
    from center_holidays where id = p_holiday_id;
    if not found then
        raise exception '휴무일을 찾을 수 없어요';
    end if;

    if not has_permission(v_center_id, 'schedule.own.group.delete') and not is_platform_admin() then
        raise exception '휴무일을 삭제할 권한이 없어요';
    end if;

    delete from center_holidays where id = p_holiday_id;

    -- 이 휴무일 때문에 폐강 처리됐던 수업을 다시 예약 가능(open) 상태로 되돌린다.
    update classes
    set status = 'open'
    where center_id = v_center_id
      and (start_time at time zone 'Asia/Seoul')::date = v_date
      and status = 'cancelled';
    get diagnostics v_restored = row_count;

    return json_build_object('restored_classes', v_restored);
end;
$function$;
revoke all on function remove_holiday_safe(uuid) from public, anon, authenticated, service_role;
grant execute on function remove_holiday_safe(uuid) to "authenticated";
grant execute on function remove_holiday_safe(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.reply_review(p_review_id uuid, p_reply text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_center uuid;
begin
    select center_id into v_center from center_reviews where id = p_review_id;
    if v_center is null then
        raise exception '후기를 찾을 수 없어요';
    end if;
    if not (has_permission(v_center, 'facility.review.reply') or is_platform_admin()) then
        raise exception '이 후기에 답변할 권한이 없어요';
    end if;

    update center_reviews
       set reply = nullif(trim(p_reply), ''),
           replied_at = case when nullif(trim(p_reply), '') is null then null else now() end
     where id = p_review_id;
end;
$function$;
revoke all on function reply_review(uuid,text) from public, anon, authenticated, service_role;
grant execute on function reply_review(uuid,text) to "authenticated";

CREATE OR REPLACE FUNCTION public.run_autocancel_sweep()
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_class    record;
    v_res      record;
    v_restored boolean;
    v_cancelled_classes int := 0;
    v_cancelled_reservations int := 0;
    v_center_name text;
begin
    perform set_config('app.system_class_cancel', 'on', true); -- sys-cancel-dedupe: 이 스윕이 회원 알림(admin_cancelled)을 직접 보낸다
    for v_class in
        select c.*
        from classes c
        join center_settings cs on cs.center_id = c.center_id
        where c.status = 'open'
          and cs.autocancel_enabled = true
          and now() < c.start_time
          and now() >= c.start_time - make_interval(hours => cs.autocancel_hours, mins => cs.autocancel_minutes)
          and c.min_capacity > (
              select count(*) from reservations r
              where r.class_id = c.id and r.status in ('confirmed', 'attended')
          )
        for update of c
    loop
        update classes set status = 'cancelled' where id = v_class.id;
        v_cancelled_classes := v_cancelled_classes + 1;

        select name into v_center_name from centers where id = v_class.center_id;

        for v_res in
            select * from reservations
            where class_id = v_class.id and status in ('confirmed', 'waitlisted', 'attended')
            for update
        loop
            v_restored := false;
            if v_res.status = 'confirmed' then
                update memberships set remaining_count = remaining_count + 1
                where id = v_res.membership_id
                  and status not in ('refunded', 'transferred')
                  and remaining_count is not null;
                v_restored := true;
            end if;

            update reservations
            set status = 'cancelled', cancel_source = 'ADMIN', cancelled_at = now()
            where id = v_res.id;

            v_cancelled_reservations := v_cancelled_reservations + 1;

            perform push_notification(
                (select account_id from profiles where id = v_res.profile_id),
                'admin_cancelled',
                coalesce(v_center_name, '센터') || ' 수업이 폐강됐어요',
                v_class.title || ' (최소 인원 미달)' ||
                    case when v_restored then ' — 수강권 횟수가 복구됐어요' else '' end,
                v_class.center_id, '/my-reservations',
                jsonb_build_object('class_id', v_class.id)
            );
        end loop;
    end loop;

    perform set_config('app.system_class_cancel', '', true);
    return json_build_object(
        'classes_cancelled', v_cancelled_classes,
        'reservations_cancelled', v_cancelled_reservations
    );
end;
$function$;
revoke all on function run_autocancel_sweep() from public, anon, authenticated, service_role;
grant execute on function run_autocancel_sweep() to "service_role";

CREATE OR REPLACE FUNCTION public.send_inquiry_message(p_thread_id uuid, p_body text, p_photos text[] DEFAULT NULL::text[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_account uuid := my_account_id();
    v_center uuid;
    v_member uuid;
    v_role text;
    v_id uuid;
    v_preview text;
    v_center_name text;
    m record;
begin
    select center_id, member_account_id into v_center, v_member
      from inquiry_threads where id = p_thread_id;
    if v_center is null then
        raise exception '문의방을 찾을 수 없어요';
    end if;

    -- 발신자 역할 판별
    if v_account = v_member then
        v_role := 'member';
    elsif has_permission(v_center, 'board.inquiry.comment') or is_platform_admin() then
        v_role := 'manager';
    else
        raise exception '이 문의방에 메시지를 보낼 권한이 없어요';
    end if;

    insert into inquiry_messages(thread_id, sender_account_id, sender_role, body, photos)
    values (p_thread_id, v_account, v_role, coalesce(p_body, ''), p_photos)
    returning id into v_id;

    -- 미리보기 텍스트
    v_preview := left(coalesce(p_body, ''), 40);
    if v_preview = '' and p_photos is not null and array_length(p_photos, 1) > 0 then
        v_preview := '(사진)';
    end if;

    update inquiry_threads
       set last_message = v_preview,
           last_message_at = now(),
           member_unread = case when v_role = 'manager' then member_unread + 1 else member_unread end,
           manager_unread = case when v_role = 'member' then manager_unread + 1 else manager_unread end
     where id = p_thread_id;

    return v_id;
end;
$function$;
revoke all on function send_inquiry_message(uuid,text,text[]) from public, anon, authenticated, service_role;
grant execute on function send_inquiry_message(uuid,text,text[]) to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.set_center_member_status(p_center_member_id uuid, p_status text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_cm        center_members;
    v_days      integer := 0;
    v_n         integer := 0;
    v_since     timestamptz;
begin
    if p_status is null or p_status not in ('active', 'expired', 'dormant') then
        raise exception '회원 상태는 활성/만료/휴면 중 하나여야 해요';
    end if;
    select * into v_cm from center_members where id = p_center_member_id for update;
    if not found then
        raise exception '회원을 찾을 수 없어요';
    end if;
    if not (has_permission(v_cm.center_id, 'customer.member.update') or is_platform_admin()) then
        raise exception '회원 상태를 변경할 권한이 없어요';
    end if;

    v_since := v_cm.dormant_since;
    if p_status = 'dormant' then
        -- 이미 휴면이면 시작 시각 유지(재요청이 경과 일수를 지우지 않게)
        if v_cm.status <> 'dormant' or v_cm.dormant_since is null then
            v_since := now();
        end if;
    else
        if v_cm.status = 'dormant' and v_cm.dormant_since is not null then
            v_days := floor(extract(epoch from (now() - v_cm.dormant_since)) / 86400)::integer;
            if v_days > 0 then
                perform set_config('app.membership_expiry_write', 'on', true);
                update memberships set expires_at = expires_at + v_days
                 where profile_id = v_cm.profile_id and center_id = v_cm.center_id
                   and status = 'active' and expires_at is not null;
                get diagnostics v_n = row_count;
                perform set_config('app.membership_expiry_write', '', true);
            end if;
        end if;
        v_since := null;
    end if;

    update center_members set status = p_status, dormant_since = v_since where id = v_cm.id;
    return json_build_object('status', p_status, 'daysAdded', v_days, 'extendedPasses', v_n);
end;
$function$;
revoke all on function set_center_member_status(uuid,text) from public, anon, authenticated, service_role;
grant execute on function set_center_member_status(uuid,text) to "authenticated";
grant execute on function set_center_member_status(uuid,text) to "service_role";

CREATE OR REPLACE FUNCTION public.set_default_subscription_plan(p_plan_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if not is_platform_admin() then
        raise exception '플랫폼 운영자만 기본 플랜을 지정할 수 있어요';
    end if;

    update subscription_plans set is_default = false where is_default;
    update subscription_plans set is_default = true where id = p_plan_id;
end;
$function$;
revoke all on function set_default_subscription_plan(uuid) from public, anon, authenticated, service_role;
grant execute on function set_default_subscription_plan(uuid) to "authenticated";
grant execute on function set_default_subscription_plan(uuid) to "service_role";

CREATE OR REPLACE FUNCTION public.toggle_product_sale_safe(p_product_id uuid, p_on_sale boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_center_id uuid;
begin
    select center_id into v_center_id from products where id = p_product_id;
    if v_center_id is null then
        raise exception '상품을 찾을 수 없어요';
    end if;

    if not (has_permission(v_center_id, 'pass.sale_toggle') or is_platform_admin()) then
        raise exception '판매정지/재개 권한이 없어요';
    end if;

    update products set is_on_sale = p_on_sale where id = p_product_id;
end;
$function$;
revoke all on function toggle_product_sale_safe(uuid,boolean) from public, anon, authenticated, service_role;
grant execute on function toggle_product_sale_safe(uuid,boolean) to "authenticated";

CREATE OR REPLACE FUNCTION public.trg_notify_new_review()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    m record;
begin
    for m in
        select account_id from manager_centers
         where center_id = new.center_id and status = 'active'
    loop
        perform push_notification(
            m.account_id, 'new_review',
            '새 후기가 등록됐어요',
            '별점 ' || coalesce(new.rating, 0) || '점 후기가 달렸어요',
            new.center_id, '/manager/reviews',
            jsonb_build_object('review_id', new.id)
        );
    end loop;
    return new;
end;
$function$;
revoke all on function trg_notify_new_review() from public, anon, authenticated, service_role;
grant execute on function trg_notify_new_review() to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.trg_notify_reservation_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_center      uuid;
    v_center_name text;
    v_title       text;
    v_start       timestamptz;
    v_account     uuid;
    v_who         text;
    v_restored    boolean;
    m record;
begin
    if new.status = old.status then
        return new;  -- 상태 안 바뀌면 무시
    end if;

    select c.center_id, c.title, c.start_time, ct.name
      into v_center, v_title, v_start, v_center_name
      from classes c
      left join centers ct on ct.id = c.center_id
      where c.id = new.class_id;
    select pr.account_id, coalesce(pr.nickname, pr.name, '회원')
      into v_account, v_who
      from profiles pr where pr.id = new.profile_id;

    -- 대기 → 확정
    if old.status = 'waitlisted' and new.status = 'confirmed' then
        if v_account is not null then
            perform push_notification(
                v_account, 'waitlist_promoted', '대기하던 수업이 확정됐어요',
                v_title || ' · ' || to_char(v_start at time zone 'Asia/Seoul', 'MM/DD HH24:MI'),
                v_center, '/my-reservations',
                jsonb_build_object('reservation_id', new.id)
            );
        end if;

    -- 취소
    elsif new.status = 'cancelled' then
        if v_account is not null and coalesce(current_setting('app.system_class_cancel', true), '') <> 'on' then -- sys-cancel-dedupe
            if new.cancel_source = 'HOLIDAY' then
                -- [NOTIF-001 E-4] 휴무일 자동취소 전용 문구: 센터명·수업명·시간·취소사유·
                -- 수강권 복구 여부. 복구 여부는 add_holiday_safe와 동일한 조건으로 판정한다
                -- (old.status가 확정/출석이고 membership_consumed && membership_id가 있으면
                -- 그 함수가 복구했다는 뜻).
                v_restored := old.status in ('confirmed', 'attended')
                    and new.membership_consumed
                    and new.membership_id is not null;
                perform push_notification(
                    v_account, 'reservation_canceled', '센터 휴무일로 예약이 취소됐어요',
                    coalesce(v_center_name, '센터') || ' · ' || v_title || ' · ' ||
                        to_char(v_start at time zone 'Asia/Seoul', 'MM/DD HH24:MI') ||
                        coalesce(' · ' || new.cancel_reason, '') ||
                        case when v_restored then ' · 사용한 수강권 횟수는 복구됐어요' else '' end,
                    v_center, '/my-reservations',
                    jsonb_build_object('reservation_id', new.id, 'cancel_source', 'HOLIDAY')
                );
            else
                perform push_notification(
                    v_account, 'reservation_canceled', '예약이 취소됐어요',
                    v_title || ' · ' || to_char(v_start at time zone 'Asia/Seoul', 'MM/DD HH24:MI'),
                    v_center, '/my-reservations',
                    jsonb_build_object('reservation_id', new.id)
                );
            end if;
        end if;
        for m in
            select account_id from manager_centers
             where center_id = v_center and status = 'active'
        loop
            perform push_notification(
                m.account_id, 'reservation_canceled', '예약이 취소됐어요',
                v_who || '님 · ' || v_title || ' ' ||
                    to_char(v_start at time zone 'Asia/Seoul', 'MM/DD HH24:MI'),
                v_center, '/manager/classes',
                jsonb_build_object('reservation_id', new.id)
            );
        end loop;

    -- 노쇼
    elsif new.status = 'no_show' then
        for m in
            select account_id from manager_centers
             where center_id = v_center and status = 'active'
        loop
            perform push_notification(
                m.account_id, 'no_show', '노쇼가 발생했어요',
                v_who || '님이 ' || v_title || ' 수업에 오지 않았어요',
                v_center, '/manager/classes',
                jsonb_build_object('reservation_id', new.id)
            );
        end loop;
    end if;

    return new;
end;
$function$;
revoke all on function trg_notify_reservation_update() from public, anon, authenticated, service_role;
grant execute on function trg_notify_reservation_update() to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.update_class_pass_selection_mode_safe(p_class_id uuid, p_mode text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_center_id uuid;
    v_format text;
    v_orig_start timestamptz;
    v_is_own boolean;
    v_key text;
    v_verb text;
begin
    select center_id, class_format, start_time into v_center_id, v_format, v_orig_start from classes where id = p_class_id;
    if v_center_id is null then
        raise exception '수업을 찾을 수 없어요';
    end if;

    v_is_own := not exists (select 1 from class_trainers where class_id = p_class_id)
             or exists (select 1 from class_trainers where class_id = p_class_id and account_id = my_account_id());
    v_verb := case when v_orig_start < now() then 'past_update' else 'update' end;
    v_key := 'schedule.' || (case when v_is_own then 'own' else 'other' end) || '.' ||
             (case when v_format = 'private' then 'private' else 'group' end) || '.' || v_verb;
    if not (has_permission(v_center_id, v_key) or is_platform_admin()) then
        raise exception '이 수업을 수정할 권한이 없어요';
    end if;

    update classes set pass_selection_mode = p_mode where id = p_class_id;
end;
$function$;
revoke all on function update_class_pass_selection_mode_safe(uuid,text) from public, anon, authenticated, service_role;
grant execute on function update_class_pass_selection_mode_safe(uuid,text) to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.update_class_safe(p_class_id uuid, p_title text, p_description text, p_start_time timestamp with time zone, p_end_time timestamp with time zone, p_capacity integer, p_allow_goods boolean, p_room_id uuid, p_cancel_deadline_min integer, p_booking_deadline_min integer, p_class_format text, p_pass_selection_mode text, p_allow_cancel boolean DEFAULT true)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_center_id uuid;
    v_format text;
    v_orig_start timestamptz;
    v_is_own boolean;
    v_key text;
    v_verb text;
    v_old_capacity int;
    v_confirmed_count int;
    v_promoted_count int := 0;
    v_next record;
    v_next_mem record;
begin
    select
        center_id,
        class_format,
        start_time,
        capacity
    into
        v_center_id,
        v_format,
        v_orig_start,
        v_old_capacity
    from classes
    where id = p_class_id
    for update;

    if v_center_id is null then
        raise exception '수업을 찾을 수 없어요';
    end if;

    v_is_own :=
        not exists (
            select 1
            from class_trainers
            where class_id = p_class_id
        )
        or exists (
            select 1
            from class_trainers
            where class_id = p_class_id
              and account_id = my_account_id()
        );

    v_verb :=
        case
            when v_orig_start < now()
                then 'past_update'
            else 'update'
        end;

    v_key :=
        'schedule.'
        || (
            case
                when v_is_own then 'own'
                else 'other'
            end
        )
        || '.'
        || (
            case
                when v_format = 'private'
                    then 'private'
                else 'group'
            end
        )
        || '.'
        || v_verb;

    if not (
        has_permission(v_center_id, v_key)
        or is_platform_admin()
    ) then
        raise exception '이 수업을 수정할 권한이 없어요';
    end if;

    if p_capacity is not null
       and p_capacity < v_old_capacity then

        select count(*)
        into v_confirmed_count
        from reservations
        where class_id = p_class_id
          and status = 'confirmed';

        if p_capacity < v_confirmed_count then
            raise exception
                '현재 확정 예약 인원(%명)보다 적게 정원을 줄일 수 없습니다.',
                v_confirmed_count;
        end if;
    end if;

    update classes
    set
        title = p_title,
        description = p_description,
        start_time = p_start_time,
        end_time = p_end_time,
        capacity = p_capacity,
        allow_goods = coalesce(p_allow_goods, true),
        room_id = p_room_id,
        cancel_deadline_min = coalesce(p_cancel_deadline_min, 0),
        booking_deadline_min = p_booking_deadline_min,
        class_format = coalesce(p_class_format, 'group'),
        pass_selection_mode = coalesce(p_pass_selection_mode, 'all'),
        allow_cancel = coalesce(p_allow_cancel, true)
    where id = p_class_id;

    if p_capacity is not null
       and p_capacity > v_old_capacity then

        select count(*)
        into v_confirmed_count
        from reservations
        where class_id = p_class_id
          and status = 'confirmed';

        for v_next in
            select *
            from reservations
            where class_id = p_class_id
              and status = 'waitlisted'
            order by waitlist_order asc
            for update
        loop
            exit when v_confirmed_count >= p_capacity;

            select *
            into v_next_mem
            from memberships m
            where m.id = v_next.membership_id
              and m.status = 'active'
              and (
                  m.remaining_count is null
                  or m.remaining_count > 0
              )
              and (
                  m.expires_at is null
                  or m.expires_at >= (
                      now()
                      at time zone 'Asia/Seoul'
                  )::date
              )
              and (
                  m.starts_at is null
                  or m.starts_at <= (
                      now()
                      at time zone 'Asia/Seoul'
                  )::date
              )
              and is_membership_eligible_for_class(
                  m.id,
                  p_class_id
              )
            for update;

            if found then
                update reservations
                set
                    status = 'confirmed',
                    waitlist_order = null,
                    membership_consumed = true
                where id = v_next.id;

                update memberships
                set remaining_count = remaining_count - 1
                where id = v_next_mem.id
                  and remaining_count is not null;

                v_confirmed_count := v_confirmed_count + 1;
                v_promoted_count := v_promoted_count + 1;
            end if;
        end loop;
    end if;

    return json_build_object(
        'promoted_count',
        v_promoted_count
    );
end;
$function$;
revoke all on function update_class_safe(uuid,text,text,timestamp with time zone,timestamp with time zone,integer,boolean,uuid,integer,integer,text,text,boolean) from public, anon, authenticated, service_role;
grant execute on function update_class_safe(uuid,text,text,timestamp with time zone,timestamp with time zone,integer,boolean,uuid,integer,integer,text,text,boolean) to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻

CREATE OR REPLACE FUNCTION public.update_my_review(p_review_id uuid, p_rating integer, p_content text, p_photos text[] DEFAULT NULL::text[])
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_row center_reviews;
begin
    select * into v_row from center_reviews where id = p_review_id for update;
    if not found or v_row.profile_id not in (select my_profile_ids()) then
        raise exception '내 후기를 찾을 수 없어요';
    end if;
    if p_rating is null or p_rating < 1 or p_rating > 5 then
        raise exception '별점은 1~5 사이여야 해요';
    end if;
    -- 별점·내용·사진만 바꾼다. id / reply / replied_at / hidden / created_at / 보상 이력은 그대로.
    update center_reviews set rating = p_rating, content = p_content, photos = p_photos where id = p_review_id;
    return json_build_object('point', 0, 'review_id', p_review_id);
end;
$function$;
revoke all on function update_my_review(uuid,integer,text,text[]) from public, anon, authenticated, service_role;
grant execute on function update_my_review(uuid,integer,text,text[]) to "authenticated";

CREATE OR REPLACE FUNCTION public.upsert_center_deposit_account(p_center_id uuid, p_bank_name text, p_account_number text, p_account_holder_name text, p_is_active boolean DEFAULT true)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    v_old public.center_deposit_accounts; v_pending int := 0;
    v_bank text := pg_catalog.btrim(coalesce(p_bank_name, '')); v_num text := pg_catalog.btrim(coalesce(p_account_number, '')); v_holder text := pg_catalog.btrim(coalesce(p_account_holder_name, ''));
begin
    if auth.uid() is null then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
    if not (public._is_owner_of_center(p_center_id) or public.has_permission(p_center_id, 'facility.paymethod') or public.is_platform_admin()) then
        raise exception '입금계좌를 등록할 권한이 없어요' using errcode = '42501';
    end if;
    if v_bank = '' or v_num = '' or v_holder = '' then raise exception '은행명·계좌번호·예금주를 모두 입력해주세요'; end if;
    if pg_catalog.length(v_bank) > 40 or pg_catalog.length(v_holder) > 40 then raise exception '은행명·예금주는 40자 이내로 입력해주세요'; end if;
    if v_num !~ '^[0-9][0-9 -]{3,38}[0-9]$' then raise exception '계좌번호는 숫자와 하이픈(-)만 입력해주세요'; end if;
    select * into v_old from public.center_deposit_accounts where center_id = p_center_id for update;
    insert into public.center_deposit_accounts(center_id, bank_name, account_number, account_holder_name, is_active, updated_by)
    values (p_center_id, v_bank, v_num, v_holder, coalesce(p_is_active, true), public.my_account_id())
    on conflict (center_id) do update
        set bank_name = excluded.bank_name, account_number = excluded.account_number, account_holder_name = excluded.account_holder_name,
            is_active = excluded.is_active, updated_by = excluded.updated_by, updated_at = pg_catalog.now();
    -- 계좌(은행·번호·예금주)가 실제로 바뀐 경우에만, 그리고 SQL 2 의 주문 스냅샷 컬럼 3개가 모두 있을 때만 센다(SQL 2 적용 전에는 0 — 이 함수는 SQL 2 없이도 동작).
    -- 센 대상 = 스냅샷이 "변경 전 계좌"와 같은 bank_transfer 확인 대기(pending) 주문. 이미 다른 계좌로 안내된 오래된 주문·새 계좌로 접수된 주문·완료/취소 주문은 제외.
    if v_old.id is not null
       and (v_old.bank_name, v_old.account_number, v_old.account_holder_name) is distinct from (v_bank, v_num, v_holder)
       and (select pg_catalog.count(*) from pg_catalog.pg_attribute
             where attrelid = pg_catalog.to_regclass('public.orders') and not attisdropped
               and attname in ('deposit_bank_name', 'deposit_account_number', 'deposit_account_holder')) = 3 then
        execute 'select count(*)::int from public.orders where center_id = $1 and pay_method = ''bank_transfer'' and status = ''pending'' '
             || 'and deposit_bank_name = $2 and deposit_account_number = $3 and deposit_account_holder = $4'
           into v_pending using p_center_id, v_old.bank_name, v_old.account_number, v_old.account_holder_name;
    end if;
    return pg_catalog.json_build_object('ok', true, 'pending_orders_with_old_account', v_pending);
end;
$function$;
revoke all on function upsert_center_deposit_account(uuid,text,text,text,boolean) from public, anon, authenticated, service_role;
grant execute on function upsert_center_deposit_account(uuid,text,text,text,boolean) to "authenticated";
grant execute on function upsert_center_deposit_account(uuid,text,text,text,boolean) to "service_role";

CREATE OR REPLACE FUNCTION public.validate_product_schedule_selection(p_product_id uuid, p_day integer, p_time time without time zone)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    if p_day is null or not exists (
        select 1
        from membership_schedule_rules r
        where r.product_id = p_product_id
          and r.day_of_week = p_day
    ) then
        raise exception '선택할 수 없는 요일이에요. 이 상품의 예약조건에 없는 요일이에요';
    end if;

    if p_time is not null and not exists (
        select 1
        from membership_schedule_rules r
        where r.product_id = p_product_id
          and r.day_of_week = p_day
          and r.start_time = p_time
    ) then
        raise exception '선택할 수 없는 시간이에요. 이 상품의 예약조건에 없는 시간이에요';
    end if;
end;
$function$;
revoke all on function validate_product_schedule_selection(uuid,integer,time without time zone) from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.write_review(p_center_id uuid, p_profile_id uuid, p_rating integer, p_content text, p_photos text[] DEFAULT NULL::text[])
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_has_pass  int;
    v_point     int;
    v_review_id uuid;
    v_given     int := 0;
begin
    if p_profile_id not in (select my_profile_ids()) then
        raise exception '본인 프로필로만 후기를 쓸 수 있어요';
    end if;

    select count(*) into v_has_pass from memberships where profile_id = p_profile_id and center_id = p_center_id;
    if v_has_pass = 0 then
        select count(*) into v_has_pass from orders
        where profile_id = p_profile_id and center_id = p_center_id and status in ('paid', 'done');
    end if;
    if v_has_pass = 0 then
        raise exception '이 센터의 수강권을 구매한 적이 있는 회원만 후기를 쓸 수 있어요';
    end if;

    if exists (select 1 from center_reviews where center_id = p_center_id and profile_id = p_profile_id) then
        raise exception '이미 이 센터에 후기를 작성했어요';
    end if;

    insert into center_reviews (center_id, profile_id, rating, content, photos)
    values (p_center_id, p_profile_id, p_rating, p_content, p_photos)
    returning id into v_review_id;

    select coalesce(review_point, 0) into v_point from centers where id = p_center_id;
    if v_point > 0 then
        -- 통합 원장에만 기록. 같은 후기 행의 보상은 unique 인덱스로 1회만(충돌하면 0건 삽입).
        insert into point_transactions (profile_id, center_id, amount, reason, review_id)
        values (p_profile_id, p_center_id, v_point, '후기 작성 적립', v_review_id)
        on conflict (review_id) where review_id is not null do nothing;
        get diagnostics v_given = row_count;
    end if;

    return json_build_object('point', case when v_given > 0 then v_point else 0 end, 'review_id', v_review_id);
end;
$function$;
revoke all on function write_review(uuid,uuid,integer,text,text[]) from public, anon, authenticated, service_role;
grant execute on function write_review(uuid,uuid,integer,text,text[]) to "authenticated";

CREATE OR REPLACE FUNCTION public.write_review(p_center_id uuid, p_profile_id uuid, p_rating integer, p_content text)
 RETURNS json
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select write_review(p_center_id, p_profile_id, p_rating, p_content, null::text[]);
$function$;
revoke all on function write_review(uuid,uuid,integer,text) from public, anon, authenticated, service_role;
grant execute on function write_review(uuid,uuid,integer,text) to "authenticated";

