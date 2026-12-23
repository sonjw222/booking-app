-- Production 함수 정의 스냅샷(2026-12-23 읽기 전용 pg_get_functiondef). 테스트 전용 — 운영 적용 경로 아님. 본문 md5 는 tests/sql/kst-rpc-boundaries.test.mjs 가 운영 값과 대조한다.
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
$function$
;
