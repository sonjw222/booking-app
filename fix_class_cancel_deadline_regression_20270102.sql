-- 수업에 센터 취소 마감이 적용되지 않는 회귀(coalesce(cancel_deadline_min,0) 재유입)
-- 적용 SQL · 2027-01-02 파일럿 QA · **승인 전 운영 적용 금지**
-- 이미 0 으로 저장된 수업은 이 파일이 바꾸지 않는다(backfill_class_cancel_deadline_20270102.sql 참고).
-- 함수 본문만 교체(시그니처·GRANT 유지). 테이블·데이터 변경 없음. 재실행하면 아래 가드에서 중단된다.
begin;
do $guard$
begin
  if (select md5(prosrc) from pg_proc where proname='create_class_safe' and pronamespace='public'::regnamespace) is distinct from 'acfa3a39e3e4aa8754bf9d0f86384b58' then
    raise exception 'create_class_safe: 작성 기준과 다른 정의예요. 덮어쓰지 말고 다시 비교하세요';
  end if;
  if (select md5(prosrc) from pg_proc where proname='create_recurring_classes_safe' and pronamespace='public'::regnamespace) is distinct from '6c01a3ba93591816b92c5a7e71ddf943' then
    raise exception 'create_recurring_classes_safe: 작성 기준과 다른 정의예요. 덮어쓰지 말고 다시 비교하세요';
  end if;
  if (select md5(prosrc) from pg_proc where proname='update_class_safe' and pronamespace='public'::regnamespace) is distinct from 'ea30201a74c9d2dd194ad6d816b0f809' then
    raise exception 'update_class_safe: 작성 기준과 다른 정의예요. 덮어쓰지 말고 다시 비교하세요';
  end if;
end
$guard$;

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
        coalesce(p_allow_goods, true), p_room_id, p_cancel_deadline_min, p_booking_deadline_min,
        coalesce(p_class_format, 'group'), coalesce(p_pass_selection_mode, 'all'), coalesce(p_allow_cancel, true)
    ) returning id into v_id;

    return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.create_recurring_classes_safe(p_center_id uuid, p_rows jsonb, p_is_copy boolean DEFAULT false)
 RETURNS uuid[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_ids uuid[];
begin
    if not (has_permission(p_center_id, 'schedule.own.group.create') or is_platform_admin()) then
        raise exception '이 센터에 수업을 등록할 권한이 없어요';
    end if;
    if p_is_copy and not (has_permission(p_center_id, 'schedule.copy') or is_platform_admin()) then
        raise exception '일정을 복사할 권한이 없어요';
    end if;

    with inserted as (
        insert into classes (
            center_id, title, description, start_time, end_time, capacity, room_id,
            cancel_deadline_min, booking_deadline_min, recurring_group_id,
            pass_selection_mode, allow_goods, status
        )
        select
            p_center_id,
            r->>'title',
            nullif(btrim(coalesce(r->>'description', '')), ''),
            (r->>'start_time')::timestamptz,
            (r->>'end_time')::timestamptz,
            (r->>'capacity')::int,
            nullif(r->>'room_id', '')::uuid,
            nullif(r->>'cancel_deadline_min', '')::int,
            nullif(r->>'booking_deadline_min', '')::int,
            nullif(r->>'recurring_group_id', '')::uuid,
            coalesce(r->>'pass_selection_mode', 'all'),
            coalesce((r->>'allow_goods')::boolean, true),
            'open'
        from jsonb_array_elements(p_rows) as r
        returning id
    )
    select array_agg(id) into v_ids from inserted;

    return coalesce(v_ids, array[]::uuid[]);
end;
$function$;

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
        cancel_deadline_min = p_cancel_deadline_min,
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
do $post$
begin
  if not exists (select 1 from pg_proc where proname='create_class_safe' and pronamespace='public'::regnamespace and prosecdef and proconfig is not null
                  and md5(replace(prosrc, chr(13), '')) = '753dd7f8d442102e01601ba09862af46') then
    raise exception 'create_class_safe: 적용 결과가 예상과 달라 전체를 취소합니다';
  end if;
  if not exists (select 1 from pg_proc where proname='create_recurring_classes_safe' and pronamespace='public'::regnamespace and prosecdef and proconfig is not null
                  and md5(replace(prosrc, chr(13), '')) = '92aed4860252a44f57103c378ae23d43') then
    raise exception 'create_recurring_classes_safe: 적용 결과가 예상과 달라 전체를 취소합니다';
  end if;
  if not exists (select 1 from pg_proc where proname='update_class_safe' and pronamespace='public'::regnamespace and prosecdef and proconfig is not null
                  and md5(replace(prosrc, chr(13), '')) = '04ab436d5f6c7ee0b335838b23963111') then
    raise exception 'update_class_safe: 적용 결과가 예상과 달라 전체를 취소합니다';
  end if;
end
$post$;
commit;
