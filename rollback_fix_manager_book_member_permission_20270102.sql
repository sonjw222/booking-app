-- 보강 예약(manager_book_member)에 권한 키·센터 회원 확인이 없음
-- 롤백(적용 전 정의 복원) · 2027-01-02 파일럿 QA · **승인 전 운영 적용 금지**
begin;
do $guard$
begin
  if (select md5(replace(prosrc, chr(13), '')) from pg_proc where proname='manager_book_member' and pronamespace='public'::regnamespace) is distinct from 'ca2d8179fc07ef6733673d9431f59d31' then
    raise exception 'manager_book_member: 적용 SQL 결과와 다른 정의예요. 되돌리지 말고 다시 비교하세요';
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
commit;
