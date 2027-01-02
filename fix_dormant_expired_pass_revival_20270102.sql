-- 휴면 전에 이미 만료된 수강권이 휴면 복귀로 되살아나는 문제
-- 적용 SQL · 2027-01-02 파일럿 QA Phase 3 · **승인 전 운영 적용 금지**
-- 함수 본문만 교체(시그니처·GRANT 유지). 이미 늘어난 만료일은 바꾸지 않는다.
begin;
do $guard$
begin
  if (select md5(prosrc) from pg_proc where proname='set_center_member_status' and pronamespace='public'::regnamespace) is distinct from 'e8316c763be6a5572a08a33248fffa4b' then
    raise exception 'set_center_member_status: 작성 기준과 다른 정의예요. 덮어쓰지 말고 다시 비교하세요';
  end if;
end
$guard$;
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
                   and status = 'active' and expires_at is not null
                   -- dormant_expired_guard: 휴면을 시작할 때 이미 만료된 수강권은 늘리지 않는다
                   and expires_at >= (v_since at time zone 'Asia/Seoul')::date;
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
do $post$
begin
  if not exists (select 1 from pg_proc where proname='set_center_member_status' and pronamespace='public'::regnamespace and prosecdef and md5(replace(prosrc, chr(13), '')) = '8abbbe53ce0bb460bfdbe4d31e720725') then
    raise exception 'set_center_member_status: 적용 결과가 예상과 달라 전체를 취소합니다';
  end if;
end
$post$;
do $guard$
begin
  if (select md5(prosrc) from pg_proc where proname='extend_passes_after_dormant' and pronamespace='public'::regnamespace) is distinct from '2955faacaa82be3e09f55e33f075f7f8' then
    raise exception 'extend_passes_after_dormant: 작성 기준과 다른 정의예요. 덮어쓰지 말고 다시 비교하세요';
  end if;
end
$guard$;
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
       and status = 'active' and expires_at is not null
       -- dormant_expired_guard: 휴면을 시작할 때 이미 만료된 수강권은 늘리지 않는다
       and expires_at >= (v_cm.dormant_since at time zone 'Asia/Seoul')::date;
    get diagnostics v_n = row_count;
    perform set_config('app.membership_expiry_write', '', true);
    return v_n;
end;
$function$;
do $post$
begin
  if not exists (select 1 from pg_proc where proname='extend_passes_after_dormant' and pronamespace='public'::regnamespace and prosecdef and md5(replace(prosrc, chr(13), '')) = '0b1be53a2b60c86527316c4fd463c49d') then
    raise exception 'extend_passes_after_dormant: 적용 결과가 예상과 달라 전체를 취소합니다';
  end if;
end
$post$;
commit;
