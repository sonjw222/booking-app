-- 보강 예약(manager_book_member)에 권한 키·센터 회원 확인이 없음
-- 적용 SQL · 2027-01-02 파일럿 QA · **승인 전 운영 적용 금지**
-- 함수 본문만 교체(시그니처·GRANT 유지). 테이블·데이터 변경 없음. 재실행하면 아래 가드에서 중단된다.
begin;
do $guard$
begin
  if (select md5(prosrc) from pg_proc where proname='manager_book_member' and pronamespace='public'::regnamespace) is distinct from 'e134daf22df4d004918b4f725ccbbfb8' then
    raise exception 'manager_book_member: 작성 기준과 다른 정의예요. 덮어쓰지 말고 다시 비교하세요';
  end if;
end
$guard$;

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

    if not can_manage_center_reservations(v_class.center_id) then   -- schedule.makeup(보강 예약) 권한
        raise exception '이 수업에 예약할 권한이 없어요';
    end if;

    if not exists (select 1 from center_members where center_id = v_class.center_id and profile_id = p_profile_id) then
        raise exception '이 센터의 회원이 아니에요';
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
commit;
