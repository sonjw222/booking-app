-- [DRAFT · 미적용 · 별도 승인 전 운영 실행 금지]
-- SQL-3: 탈퇴 시 센터 권한 회수 + 마지막 오너 탈퇴 차단 함수(서비스 롤 전용). 신규 함수 1개, 데이터 변경 없음(함수 호출 전까지).
-- 정책(2027-01-02 사용자 승인: 설계·격리 구현): ① 센터의 마지막 활성 오너는 다른 오너를 지정하기 전에는 탈퇴 불가
--   ② 스태프 탈퇴 → 센터 접근 권한 제거 ③ 플랫폼 관리자 탈퇴 → 관리자 권한 제거 ④ 예약·수강권·매출 등 이력은 삭제하지 않는다.
-- 구현: manager_centers 행은 삭제하지 않고 status='suspended' 로 바꾼다(강사·이력 참조 보존, 마지막 오너 보호 트리거가 UPDATE 에서도 다시 보호).
--   accounts.is_platform_admin / is_manager 는 false(단, 마지막 활성 플랫폼 관리자면 reason=last_platform_admin 으로 거절). 멱등(재실행 안전). 호출자는 service_role 만(ACL).
-- 이 함수는 delete-account Edge Function 이 호출해야 효과가 난다(함수 변경은 코드로만 준비, 배포는 별도 승인). 배포 순서: 이 SQL → Edge Function.
begin;

do $guard$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'withdraw_account_revoke_access') then
    raise exception '중단: withdraw_account_revoke_access 가 이미 있음'; end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'manager_centers' and column_name = 'status')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'center_roles' and column_name = 'is_owner') then
    raise exception '중단: manager_centers.status / center_roles.is_owner 없음'; end if;
end $guard$;

create function public.withdraw_account_revoke_access(p_account_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_blocked uuid[];
  v_center uuid;
  v_suspended int := 0;
  v_admin boolean := false;
begin
  if p_account_id is null or not exists (select 1 from accounts where id = p_account_id) then
    raise exception '계정을 찾을 수 없어요' using errcode = 'P0002';
  end if;

  -- 이 계정이 "다른 활성 오너가 없는" 센터의 활성 오너인지 센터별로 잠그고 확인한다(마지막 오너 보호 트리거와 같은 잠금 키).
  for v_center in
    select distinct mc.center_id
      from manager_centers mc
      join center_roles r on r.id = mc.role_id and r.center_id = mc.center_id
     where mc.account_id = p_account_id and mc.status = 'active' and r.is_owner
     order by mc.center_id
  loop
    perform pg_advisory_xact_lock(hashtextextended('manager_centers_owner:' || v_center::text, 0));
    if not exists (
      select 1 from manager_centers mc
        join center_roles r on r.id = mc.role_id and r.center_id = mc.center_id
       where mc.center_id = v_center and mc.account_id <> p_account_id and mc.status = 'active' and r.is_owner
    ) then
      v_blocked := array_append(v_blocked, v_center);
    end if;
  end loop;

  if v_blocked is not null then
    -- 아무것도 바꾸지 않고 돌려보낸다(부분 처리 없음). Edge Function 은 409 로 안내한다.
    return jsonb_build_object('ok', false, 'reason', 'last_owner', 'center_ids', to_jsonb(v_blocked));
  end if;

  -- 마지막 활성 플랫폼 관리자는 관리자 이전 없이 탈퇴할 수 없다(운영 관리 공백 방지). 전용 advisory lock 으로 두 관리자의 동시 탈퇴를 직렬화한다.
  perform pg_advisory_xact_lock(hashtextextended('platform_admin_last', 0));
  if exists (select 1 from accounts where id = p_account_id and is_platform_admin and deactivated_at is null)
     and not exists (select 1 from accounts where id <> p_account_id and is_platform_admin and deactivated_at is null) then
    return jsonb_build_object('ok', false, 'reason', 'last_platform_admin');
  end if;
  update manager_centers set status = 'suspended' where account_id = p_account_id and status <> 'suspended';
  get diagnostics v_suspended = row_count;

  select is_platform_admin into v_admin from accounts where id = p_account_id;
  update accounts set is_platform_admin = false, is_manager = false
   where id = p_account_id and (is_platform_admin or is_manager);

  return jsonb_build_object('ok', true, 'suspended_centers', v_suspended, 'admin_removed', coalesce(v_admin, false));
end;
$function$;

revoke all on function public.withdraw_account_revoke_access(uuid) from public, anon, authenticated;
grant execute on function public.withdraw_account_revoke_access(uuid) to service_role;

do $verify$
declare v record;
begin
  select p.prosecdef, coalesce(p.proconfig::text, '') cfg, pg_get_userbyid(p.proowner) own into v
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'withdraw_account_revoke_access';
  if not found or not v.prosecdef or v.cfg not like '%search_path=public%' or v.own <> 'postgres' then raise exception '검증 실패: 함수 속성'; end if;
  if has_function_privilege('anon', 'public.withdraw_account_revoke_access(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.withdraw_account_revoke_access(uuid)', 'execute') then
    raise exception '검증 실패: anon/authenticated 가 실행할 수 있음'; end if;
  if not has_function_privilege('service_role', 'public.withdraw_account_revoke_access(uuid)', 'execute') then
    raise exception '검증 실패: service_role 이 실행할 수 없음'; end if;
end $verify$;

commit;
