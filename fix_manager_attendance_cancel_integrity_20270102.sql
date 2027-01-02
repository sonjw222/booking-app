-- 미차감 예약 취소 시 횟수 증가 + 스태프 취소 시 대기자 미승격
-- 적용 SQL · 2027-01-02 파일럿 QA · **승인 전 운영 적용 금지**
-- 함수 본문만 교체(시그니처·GRANT 유지). 테이블·데이터 변경 없음. 재실행하면 아래 가드에서 중단된다.
begin;
do $guard$
begin
  if (select md5(prosrc) from pg_proc where proname='manager_set_attendance' and pronamespace='public'::regnamespace) is distinct from '1a4db4d7e38167749eecdd018bdae937' then
    raise exception 'manager_set_attendance: 작성 기준과 다른 정의예요. 덮어쓰지 말고 다시 비교하세요';
  end if;
  if (select md5(prosrc) from pg_proc where proname='cancel_reservation' and pronamespace='public'::regnamespace) is distinct from '7f92d21c98f7cbf0927311f240b5d63d' then
    raise exception 'cancel_reservation: 작성 기준과 다른 정의예요. 덮어쓰지 말고 다시 비교하세요';
  end if;
end
$guard$;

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
    v_next     record;
    v_next_mem record;
    v_settings record;
    v_promoted boolean := false;
begin
    if p_status not in ('attended', 'no_show', 'confirmed', 'cancelled') then
        raise exception '잘못된 상태예요';
    end if;

    select * into v_res from reservations where id = p_reservation_id for update;
    if not found then
        raise exception '예약을 찾을 수 없어요';
    end if;

    select * into v_class from classes where id = v_res.class_id for update;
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
        if v_res.status in ('confirmed', 'attended', 'no_show') and v_res.membership_id is not null
           and v_res.membership_consumed then
            update memberships
               set remaining_count = remaining_count + 1
             where id = v_res.membership_id
               and remaining_count is not null
               and status not in ('refunded', 'transferred');
            v_restored := true;
        end if;

        update reservations
           set status = p_status,
               cancelled_by = v_admin_id,
               cancelled_at = now(),
               updated_at = now()
         where id = p_reservation_id;
        -- 확정 자리가 비었으면 대기 1순위를 승격한다(cancel_reservation()과 같은 자격 조건·마감 설정).
        if v_res.status = 'confirmed' and v_class.start_time > now() then
            select * into v_settings from center_settings where center_id = v_class.center_id;
            if (coalesce(v_settings.waitlist_auto_hours, 0) = 0 and coalesce(v_settings.waitlist_auto_minutes, 0) = 0)
               or now() < v_class.start_time - make_interval(hours => coalesce(v_settings.waitlist_auto_hours, 0), mins => coalesce(v_settings.waitlist_auto_minutes, 0)) then
                for v_next in
                    select * from reservations
                    where class_id = v_res.class_id and status = 'waitlisted'
                    order by waitlist_order asc
                    for update
                loop
                    select * into v_next_mem from memberships m
                    where m.id = v_next.membership_id
                      and m.status = 'active'
                      and (m.remaining_count is null or m.remaining_count > 0)
                      and (m.expires_at is null or m.expires_at >= (now() at time zone 'Asia/Seoul')::date)
                      and (m.starts_at is null or m.starts_at <= (now() at time zone 'Asia/Seoul')::date)
                      and is_membership_eligible_for_class(m.id, v_res.class_id)
                    for update;
                    if found then
                        update reservations set status = 'confirmed', waitlist_order = null, membership_consumed = true where id = v_next.id;
                        update memberships set remaining_count = remaining_count - 1 where id = v_next_mem.id and remaining_count is not null;
                        v_promoted := true;
                        exit;
                    end if;
                end loop;
            end if;
        end if;
    else
        update reservations
           set status = p_status, updated_at = now()
         where id = p_reservation_id;
    end if;

    return json_build_object('status', p_status, 'restored', v_restored, 'waitlist_promoted', v_promoted);
end;
$function$;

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

    -- 출석/노쇼로 처리된 예약을 회원이 취소하면 횟수 복구 없이 출결 기록만 사라진다 — 센터에서 정정해야 한다.
    if v_res.status in ('attended', 'no_show') then
        raise exception '이미 출결 처리된 예약은 취소할 수 없어요. 센터에 문의해주세요';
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
        -- 차감한 적 없는 예약(관리자 무료 배치 등)은 취소해도 횟수를 돌려주지 않는다.
        if not v_skip_refund and v_res.membership_consumed then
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
do $post$
begin
  if not exists (select 1 from pg_proc where proname='manager_set_attendance' and pronamespace='public'::regnamespace and prosecdef and proconfig is not null
                  and md5(replace(prosrc, chr(13), '')) = 'a81e23a5053dd083d7d7b396ede6657d') then
    raise exception 'manager_set_attendance: 적용 결과가 예상과 달라 전체를 취소합니다';
  end if;
  if not exists (select 1 from pg_proc where proname='cancel_reservation' and pronamespace='public'::regnamespace and prosecdef and proconfig is not null
                  and md5(replace(prosrc, chr(13), '')) = '815d43d798e9ffc112d529f4d6820a8f') then
    raise exception 'cancel_reservation: 적용 결과가 예상과 달라 전체를 취소합니다';
  end if;
end
$post$;
commit;
