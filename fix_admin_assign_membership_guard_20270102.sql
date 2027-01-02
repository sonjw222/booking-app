-- 직접배치(admin_assign_reservation)가 수강권의 센터·환불 상태를 함수에서 확인하지 않음
-- 적용 SQL · 2027-01-02 파일럿 QA · **승인 전 운영 적용 금지**
-- 함수 본문만 교체(시그니처·GRANT 유지). 테이블·데이터 변경 없음. 재실행하면 아래 가드에서 중단된다.
begin;
do $guard$
begin
  if (select md5(prosrc) from pg_proc where proname='admin_assign_reservation' and pronamespace='public'::regnamespace) is distinct from 'e2d02903841285e022debc60a87ea002' then
    raise exception 'admin_assign_reservation: 작성 기준과 다른 정의예요. 덮어쓰지 말고 다시 비교하세요';
  end if;
end
$guard$;

CREATE OR REPLACE FUNCTION public.admin_assign_reservation(p_class_id uuid, p_profile_id uuid, p_assignment_type text, p_membership_id uuid DEFAULT NULL::uuid, p_reason_code text DEFAULT NULL::text, p_reason_detail text DEFAULT NULL::text, p_force_capacity boolean DEFAULT false)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_class            record;
    v_mem              record;
    v_confirmed        int;
    v_is_override      boolean := false;
    v_reason_detail    text;
    v_reservation_id   uuid;
    v_admin_id         uuid;
    v_target_withdrawn boolean;
    v_target_status    text;
begin
    if p_assignment_type not in ('ADMIN_ASSIGNMENT', 'ADMIN_FREE') then
        raise exception '잘못된 배치 방식이에요';
    end if;
    if p_reason_code is not null and p_reason_code not in (
        'MEMBER_REQUEST', 'MAKEUP_CLASS', 'TRIAL', 'EVENT',
        'SERVICE_COMPENSATION', 'CENTER_OPERATION', 'VIP_INVITATION',
        'ERROR_CORRECTION', 'OTHER'
    ) then
        raise exception '잘못된 배치 사유예요';
    end if;

    v_admin_id := my_account_id();

    select * into v_class from classes where id = p_class_id for update;
    if not found then
        raise exception '수업을 찾을 수 없어요';
    end if;
    if v_class.status = 'cancelled' then
        raise exception '수업이 취소되었어요';
    end if;
    if v_class.status = 'closed' then
        raise exception '현재 배치할 수 없는 수업이에요';
    end if;
    if v_class.start_time <= now() then
        raise exception '수업이 이미 시작되었어요';
    end if;

    if not can_manage_center_reservations(v_class.center_id) then
        raise exception '관리자 권한이 없어요';
    end if;

    if not is_profile_assignable(p_profile_id) then
        raise exception '해당 회원을 찾을 수 없어요';
    end if;

    -- [P1-10] 탈퇴/휴면 회원은 customer.member.assign_any_status 권한이 있어야 배치 가능
    select
        (a.deactivated_at is not null),
        cm.status
    into v_target_withdrawn, v_target_status
    from profiles pr
    join accounts a on a.id = pr.account_id
    left join center_members cm on cm.center_id = v_class.center_id and cm.profile_id = pr.id
    where pr.id = p_profile_id;

    if (coalesce(v_target_withdrawn, false) or v_target_status = 'dormant')
       and not has_permission(v_class.center_id, 'customer.member.assign_any_status') then
        raise exception '이용정지·탈퇴·휴면 회원은 이 권한이 있어야 직접배치할 수 있어요';
    end if;

    if exists (
        select 1 from reservations
        where class_id = p_class_id and profile_id = p_profile_id
          and status in ('confirmed', 'waitlisted', 'attended')
    ) then
        raise exception '이미 이 수업에 예약된 회원이에요';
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

            if coalesce(v_pmc_enabled, false) and v_pmc_limit is not null then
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

    if p_assignment_type = 'ADMIN_ASSIGNMENT' then
        if p_membership_id is null then
            raise exception '사용할 수강권을 선택해주세요';
        end if;
        select * into v_mem from memberships
        where id = p_membership_id and profile_id = p_profile_id
        for update;
        if not found then
            raise exception '수강권을 찾을 수 없어요';
        end if;
        if v_mem.center_id is distinct from v_class.center_id then
            raise exception '수업과 수강권의 센터가 일치하지 않아요';
        end if;
        if v_mem.status in ('refunded', 'transferred') then
            raise exception '환불·양도된 수강권은 사용할 수 없어요';
        end if;
    else
        p_membership_id := null;
    end if;

    select count(*) into v_confirmed
    from reservations
    where class_id = p_class_id and status in ('confirmed', 'attended');

    if v_confirmed >= v_class.capacity then
        if v_class.class_format = 'private' then
            raise exception '이미 다른 회원이 예약한 프라이빗 수업이라 추가로 배치할 수 없어요';
        end if;
        if not p_force_capacity then
            return json_build_object('needs_capacity_confirm', true);
        end if;
    end if;
    v_is_override := v_confirmed >= v_class.capacity;

    if p_assignment_type = 'ADMIN_FREE' and p_reason_code is null then
        raise exception '무료 추가 배치 사유를 선택해주세요';
    end if;
    if v_is_override and p_reason_code is null then
        raise exception '정원 초과 배치 사유를 입력해주세요';
    end if;
    v_reason_detail := nullif(trim(coalesce(p_reason_detail, '')), '');
    if p_reason_code = 'OTHER' and v_reason_detail is null then
        raise exception '기타 사유를 입력해주세요';
    end if;
    if v_reason_detail is not null and char_length(v_reason_detail) > 200 then
        v_reason_detail := left(v_reason_detail, 200);
    end if;

    insert into reservations (
        class_id, profile_id, membership_id, status,
        reservation_type, reservation_source, created_by_account_id,
        admin_reason_code, admin_reason_detail, is_capacity_override, membership_consumed
    ) values (
        p_class_id, p_profile_id, p_membership_id, 'confirmed',
        p_assignment_type, 'ADMIN', v_admin_id,
        p_reason_code, v_reason_detail, v_is_override, (p_assignment_type = 'ADMIN_ASSIGNMENT')
    ) returning id into v_reservation_id;

    if p_assignment_type = 'ADMIN_ASSIGNMENT' then
        update memberships set remaining_count = remaining_count - 1
        where id = p_membership_id and remaining_count is not null;
    end if;

    insert into admin_action_logs (
        center_id, reservation_id, action_type, reservation_type, reservation_source,
        admin_id, member_profile_id, class_id, membership_id, source_unassigned_id,
        reason_code, reason_detail, capacity_override, membership_consumed,
        member_name_snapshot, class_title_snapshot, class_start_snapshot, after_state
    )
    select
        v_class.center_id, v_reservation_id,
        case when p_assignment_type = 'ADMIN_ASSIGNMENT' then 'CREATE_ASSIGNMENT' else 'CREATE_FREE' end,
        p_assignment_type, 'ADMIN',
        v_admin_id, p_profile_id, p_class_id, p_membership_id,
        case when p_assignment_type = 'ADMIN_ASSIGNMENT' then p_membership_id else null end,
        p_reason_code, v_reason_detail, v_is_override, (p_assignment_type = 'ADMIN_ASSIGNMENT'),
        coalesce(pr.nickname, pr.name, '회원'), v_class.title, v_class.start_time,
        json_build_object('reservation_id', v_reservation_id, 'status', 'confirmed')
    from profiles pr where pr.id = p_profile_id;

    return json_build_object(
        'reservation_id', v_reservation_id,
        'status', 'confirmed',
        'over_capacity', v_is_override
    );
end;
$function$;
do $post$
begin
  if not exists (select 1 from pg_proc where proname='admin_assign_reservation' and pronamespace='public'::regnamespace and prosecdef and proconfig is not null
                  and md5(replace(prosrc, chr(13), '')) = 'fd4d1e996828a5ed80d76823072731f6') then
    raise exception 'admin_assign_reservation: 적용 결과가 예상과 달라 전체를 취소합니다';
  end if;
end
$post$;
commit;
