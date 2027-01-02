-- 회원·보유 수강권 일괄 이전 (제안·운영 미적용). 선행: foundation → add_offline_members_20270103.sql
-- 스위치 center_ops_flags.member_import 와 offline_members (기본 OFF).
-- payments·orders·points·coupons 를 만들지 않는다(기존 매출 중복 집계 없음). 이전분은 membership_adjustments(action='import')로 구분한다.
begin;

create table if not exists public.member_import_jobs (
  id               uuid primary key default gen_random_uuid(),
  center_id        uuid not null references public.centers(id),
  request_key      text not null,
  actor_account_id uuid not null references public.accounts(id),
  result           jsonb not null,           -- 행 번호·상태·안내문만. 이름·전화번호 원문은 저장하지 않는다.
  created_at       timestamptz not null default now(),
  unique (center_id, request_key)
);
alter table public.member_import_jobs enable row level security;
revoke all on public.member_import_jobs from anon, authenticated;
grant select on public.member_import_jobs to authenticated;
grant select, insert, update, delete on public.member_import_jobs to service_role;
drop policy if exists "가져오기 이력 조회" on public.member_import_jobs;
create policy "가져오기 이력 조회" on public.member_import_jobs for select to authenticated
  using (has_permission(center_id, 'customer.member.create') or is_platform_admin());

create or replace function public._import_membership(
  p_center_id uuid, p_profile_id uuid, p_pass jsonb, p_reason text, p_request_key text
) returns text language plpgsql security definer set search_path to 'public'
as $$
declare
  v_product products; v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_total integer; v_remaining integer; v_starts date; v_expires date; v_type text; v_meta jsonb; v_id uuid;
begin
  select * into v_product from products where id = (p_pass->>'productId')::uuid and center_id = p_center_id and product_kind = 'pass';
  if not found then raise exception '이 센터의 수강권 상품을 골라주세요'; end if;
  if coalesce(v_product.weekday_selectable, false) then raise exception '요일 선택형 상품은 회원 화면에서 하나씩 지급해주세요'; end if;
  v_starts := coalesce((p_pass->>'starts')::date, v_today);
  v_expires := (p_pass->>'expires')::date;
  if v_expires is not null and v_expires < v_starts then raise exception '만료일이 시작일보다 빨라요'; end if;
  if v_expires is not null and v_expires < v_today then raise exception '이미 만료된 수강권은 옮기지 않아요'; end if;
  v_type := case when v_product.pass_type = 'period' then 'period' else 'count' end;
  if coalesce(v_product.unlimited_pass, false) or v_type = 'period' then
    if v_expires is null and v_type = 'period' then raise exception '기간권은 만료일이 필요해요'; end if;
    v_total := null; v_remaining := null;
  else
    v_total := (p_pass->>'total')::integer; v_remaining := (p_pass->>'remaining')::integer;
    if v_total is null or v_remaining is null then raise exception '전체 횟수와 남은 횟수를 입력해주세요'; end if;
    if v_total < 1 or v_total > 10000 or v_remaining < 0 or v_remaining > v_total then raise exception '남은 횟수는 0 이상, 전체 횟수 이하여야 해요'; end if;
  end if;
  v_meta := jsonb_build_object('productId', v_product.id, 'starts', v_starts, 'expires', v_expires, 'total', v_total,
    'issued', coalesce((p_pass->>'issued')::date, v_starts), 'importedRemaining', v_remaining);
  if exists (select 1 from membership_adjustments j where j.center_id = p_center_id and j.profile_id = p_profile_id and j.action = 'import'
              and j.metadata->>'productId' = v_product.id::text and j.metadata->>'starts' is not distinct from v_starts::text
              and j.metadata->>'expires' is not distinct from v_expires::text and j.metadata->>'total' is not distinct from v_total::text) then
    return 'duplicate';
  end if;
  insert into memberships(profile_id, center_id, product_id, product_name, pass_type, total_count, remaining_count, starts_at, expires_at, issued_at, status)
    values (p_profile_id, p_center_id, v_product.id, v_product.name, v_type, v_total, v_remaining, v_starts, v_expires,
            coalesce((p_pass->>'issued')::date, v_starts), 'active') returning id into v_id;
  insert into membership_adjustments(center_id, profile_id, membership_id, action, after_remaining, after_status, after_expires_at,
      reason, actor_account_id, request_key, metadata)
    values (p_center_id, p_profile_id, v_id, 'import', v_remaining, 'active', v_expires, p_reason, my_account_id(), p_request_key, v_meta);
  return 'created';
end;
$$;

-- p_rows: [{row, name, phone, grade, memo, profileId?, passes?: [{productId,total,remaining,starts,expires,issued}]}]
-- p_dry_run=true 는 같은 검증을 실행한 뒤 행마다 되돌린다(미리보기). 행 단위 실패는 다른 행에 영향을 주지 않는다.
create or replace function public.manager_import_members(
  p_center_id uuid, p_rows jsonb, p_reason text, p_request_key text, p_dry_run boolean default true
) returns jsonb language plpgsql security definer set search_path to 'public'
as $$
declare
  v_row jsonb; v_pass jsonb; v_results jsonb := '[]'::jsonb; v_prev jsonb;
  v_profile uuid; v_status text; v_msg text; v_passes jsonb; v_idx integer; v_no integer := 0;
  v_name text; v_digits text; v_grade uuid; v_candidates uuid[]; v_result jsonb;
begin
  if not (center_ops_enabled('member_import') and center_ops_enabled('offline_members')) then raise exception '아직 사용할 수 없는 기능이에요'; end if;
  if not (has_permission(p_center_id, 'customer.member.create') or is_platform_admin()) then
    raise exception '회원을 등록할 권한이 없어요' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 500 then
    raise exception '한 번에 1~500명까지 가져올 수 있어요';
  end if;
  if pg_column_size(p_rows) > 1000000 then raise exception '파일이 너무 커요'; end if;
  if coalesce(char_length(btrim(p_reason)), 0) not between 1 and 200 then raise exception '이전 사유를 1~200자로 입력해주세요'; end if;
  if coalesce(char_length(p_request_key), 0) not between 8 and 80 then raise exception '요청 식별값이 올바르지 않아요'; end if;
  if exists (select 1 from jsonb_array_elements(p_rows) r where jsonb_array_length(coalesce(r->'passes', '[]'::jsonb)) > 0)
     and not (has_permission(p_center_id, 'customer.member.issue_pass') or is_platform_admin()) then
    raise exception '수강권을 옮길 권한이 없어요' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('member_import:' || p_center_id::text, 0));
  select result into v_prev from member_import_jobs where center_id = p_center_id and request_key = p_request_key;
  if found and not p_dry_run then return v_prev || jsonb_build_object('replayed', true); end if;

  -- 미리보기(dry run)는 전체를 실제처럼 실행한 뒤 한꺼번에 되돌린다(파일 안 중복 행도 실행 결과와 같게 보인다).
  begin
  for v_row in select value from jsonb_array_elements(p_rows) loop
    v_no := v_no + 1; v_profile := null; v_status := null; v_msg := null; v_passes := '[]'::jsonb; v_candidates := null;
    begin
      v_name := btrim(coalesce(v_row->>'name', ''));
      v_digits := coalesce(kr_phone_digits(v_row->>'phone'), '');
      select array_agg(cm.profile_id) into v_candidates
        from center_members cm join profiles p on p.id = cm.profile_id left join accounts a on a.id = p.account_id
       where cm.center_id = p_center_id and p.deleted_at is null and p.name = v_name
         and coalesce(kr_phone_digits(coalesce(a.phone, p.phone)), '') = v_digits;
      if v_row ? 'profileId' and v_row->>'profileId' is not null then
        -- 관리자가 미리보기에서 "기존 회원"을 직접 확인한 경우에만 그 회원에게 붙인다(이름·번호 일치만으로 자동 연결하지 않음).
        v_profile := (v_row->>'profileId')::uuid;
        if not exists (select 1 from center_members where center_id = p_center_id and profile_id = v_profile) then
          raise exception '이 센터의 회원이 아니에요';
        end if;
        v_status := 'matched';
      elsif v_candidates is not null then
        v_status := 'duplicate'; v_msg := '이름과 번호가 같은 회원이 있어요. 확인 후 선택해주세요';
      else
        if nullif(btrim(coalesce(v_row->>'grade', '')), '') is not null then
          select id into v_grade from member_grades where center_id = p_center_id and name = btrim(v_row->>'grade') limit 1;
          if v_grade is null then raise exception '없는 등급 이름이에요'; end if;
        else v_grade := null;
        end if;
        v_profile := register_offline_member(p_center_id, v_name, v_row->>'phone', v_grade, v_row->>'memo', null, false);
        v_status := 'created';
      end if;
      if v_status <> 'duplicate' then
        v_idx := 0;
        for v_pass in select value from jsonb_array_elements(coalesce(v_row->'passes', '[]'::jsonb)) loop
          v_idx := v_idx + 1;
          v_passes := v_passes || to_jsonb(_import_membership(p_center_id, v_profile, v_pass, btrim(p_reason),
                        p_request_key || ':' || v_no || ':' || v_idx));
        end loop;
      end if;
    exception
      when raise_exception then v_status := 'error'; v_msg := sqlerrm; v_passes := '[]'::jsonb; v_profile := null;
      when others then v_status := 'error'; v_msg := '처리할 수 없는 값이 있어요'; v_passes := '[]'::jsonb; v_profile := null;
    end;
    v_results := v_results || jsonb_build_object(
      'row', coalesce((v_row->>'row'), v_no::text), 'status', v_status, 'message', v_msg, 'passes', v_passes,
      'profileId', case when p_dry_run and v_status = 'created' then null else v_profile end,
      'candidates', case when v_status = 'duplicate' then to_jsonb(v_candidates) else null end);
  end loop;
  if p_dry_run then raise exception using errcode = 'P0D01', message = 'dry run'; end if;
  exception when sqlstate 'P0D01' then null;   -- 변수(v_results)는 남고 쓰기만 되돌아간다
  end;

  if p_dry_run then   -- 되돌려진 임시 프로필 id 는 후보에서 뺀다
    select coalesce(jsonb_agg(case when jsonb_typeof(e.r->'candidates') = 'array' then jsonb_set(e.r, '{candidates}',
             coalesce((select jsonb_agg(c) from jsonb_array_elements_text(e.r->'candidates') c
                        where exists (select 1 from center_members where center_id = p_center_id and profile_id = c::uuid)), '[]'::jsonb))
           else e.r end order by e.o), '[]'::jsonb) into v_results
      from jsonb_array_elements(v_results) with ordinality e(r, o);
  end if;

  v_result := jsonb_build_object('dryRun', p_dry_run, 'replayed', false, 'rows', v_results);
  if not p_dry_run then
    insert into member_import_jobs(center_id, request_key, actor_account_id, result) values (p_center_id, p_request_key, my_account_id(), v_result);
  end if;
  return v_result;
end;
$$;
revoke all on function public._import_membership(uuid,uuid,jsonb,text,text) from public, anon, authenticated;
revoke all on function public.manager_import_members(uuid,jsonb,text,text,boolean) from public, anon;
grant execute on function public.manager_import_members(uuid,jsonb,text,text,boolean) to authenticated;

commit;
