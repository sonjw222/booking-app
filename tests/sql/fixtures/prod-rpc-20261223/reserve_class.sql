-- Production 함수 정의 스냅샷(2026-12-23 읽기 전용 pg_get_functiondef). 테스트 전용 — 운영 적용 경로 아님. 본문 md5 는 tests/sql/kst-rpc-boundaries.test.mjs 가 운영 값과 대조한다.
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
$function$
;
