-- 수강권 지급·결제 등록의 요청 단위 멱등성 — 적용 SQL · 2027-01-02 파일럿 QA Phase 3 · **승인 전 운영 적용 금지**
-- 새 객체만 추가: 테이블 grant_requests, 함수 manager_grant_product_once / register_payment_once. 기존 함수·RLS·데이터 변경 없음.
--  · 같은 request_id 재전송 → 새로 발급하지 않고 처음 결과를 돌려준다. 같은 id 에 다른 내용·다른 관리자 → 거절.
--  · 서로 다른 request_id 는 막지 않는다(같은 회원에게 같은 상품을 또 지급하는 정상 업무).
--  · 두 함수 모두 SECURITY INVOKER — 권한은 기존 그대로(manager_grant_product 의 검사, memberships/payments RLS)다.
--  · 발급·매출·요청 기록이 한 트랜잭션이라 중간에 실패하면 아무것도 남지 않고 같은 id 로 다시 시도할 수 있다.
begin;

create table public.grant_requests (
    request_id       uuid primary key,
    actor_account_id uuid not null references public.accounts(id),
    center_id        uuid not null references public.centers(id),
    kind             text not null check (kind in ('grant', 'payment')),
    payload          jsonb not null,
    result           jsonb,
    created_at       timestamptz not null default now()
);
alter table public.grant_requests enable row level security;
revoke all on public.grant_requests from public, anon, authenticated;
grant select, insert, update on public.grant_requests to authenticated;
grant all on public.grant_requests to service_role;
create policy "본인 지급 요청만" on public.grant_requests for all to authenticated
    using (actor_account_id = public.my_account_id())
    with check (actor_account_id = public.my_account_id());

-- 요청 자리를 잡는다. 새 요청이면 null, 이미 처리된 같은 요청이면 저장된 결과. 동시 요청은 유니크 키에서 앞 트랜잭션을 기다린다.
create function public._grant_request_claim(p_request_id uuid, p_center_id uuid, p_kind text, p_payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $function$
declare
    v_rows int;
    v_prev grant_requests;
begin
    if my_account_id() is null then
        raise exception '로그인이 필요해요';
    end if;
    if p_request_id is null then
        raise exception '요청 식별값이 필요해요';
    end if;
    insert into grant_requests (request_id, actor_account_id, center_id, kind, payload)
    values (p_request_id, my_account_id(), p_center_id, p_kind, p_payload)
    on conflict (request_id) do nothing;
    get diagnostics v_rows = row_count;
    if v_rows = 1 then
        return null;
    end if;
    select * into v_prev from grant_requests where request_id = p_request_id;
    if not found or v_prev.center_id <> p_center_id or v_prev.kind <> p_kind or v_prev.payload <> p_payload or v_prev.result is null then
        raise exception '같은 요청 식별값이 다른 내용에 사용됐어요. 화면을 새로 고친 뒤 다시 시도해주세요';
    end if;
    return v_prev.result || jsonb_build_object('replayed', true);
end;
$function$;

create function public.manager_grant_product_once(
    p_request_id uuid, p_center_id uuid, p_profile_id uuid, p_product_id uuid, p_price integer, p_pay_method text,
    p_memo text default null, p_paid_at timestamptz default null, p_trainer_account_id uuid default null,
    p_bound_day_of_week integer default null, p_bound_start_time time default null,
    p_selected_size text default null, p_selected_count integer default null)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $function$
declare
    v_prev   jsonb;
    v_result jsonb;
begin
    -- p_paid_at 은 비교하지 않는다(재시도 때 앱이 새 시각을 보낸다).
    v_prev := _grant_request_claim(p_request_id, p_center_id, 'grant', jsonb_build_array(
        p_profile_id, p_product_id, p_price, p_pay_method, p_memo, p_trainer_account_id,
        p_bound_day_of_week, p_bound_start_time, p_selected_size, p_selected_count));
    if v_prev is not null then
        return v_prev;
    end if;
    v_result := manager_grant_product(p_center_id, p_profile_id, p_product_id, p_price, p_pay_method, p_memo, p_paid_at,
        p_trainer_account_id, p_bound_day_of_week, p_bound_start_time, p_selected_size, p_selected_count)::jsonb;
    update grant_requests set result = v_result where request_id = p_request_id;
    return v_result || jsonb_build_object('replayed', false);
end;
$function$;

-- 매출 화면의 "결제 등록"(수강권 발급 포함)을 한 트랜잭션으로. p_memberships 의 첫 항목이 main=true 면 결제가 그 수강권에 연결된다.
create function public.register_payment_once(
    p_request_id uuid, p_center_id uuid, p_profile_id uuid, p_payment jsonb, p_memberships jsonb default '[]'::jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $function$
declare
    v_prev       jsonb;
    v_item       jsonb;
    v_id         uuid;
    v_main       uuid := nullif(p_payment->>'membership_id', '')::uuid;
    v_payment_id uuid := gen_random_uuid();
    v_result     jsonb;
begin
    -- expires_at 은 앱이 "오늘" 기준으로 계산하므로 자정을 넘긴 재시도를 위해 비교에서 뺀다.
    v_prev := _grant_request_claim(p_request_id, p_center_id, 'payment', jsonb_build_array(p_profile_id, p_payment,
        (select coalesce(jsonb_agg(e - 'expires_at'), '[]'::jsonb) from jsonb_array_elements(p_memberships) e)));
    if v_prev is not null then
        return v_prev;
    end if;

    for v_item in select * from jsonb_array_elements(p_memberships) loop
        v_id := gen_random_uuid();
        insert into memberships (id, profile_id, center_id, product_id, product_name, pass_type, total_count, remaining_count, expires_at, status)
        values (v_id, p_profile_id, p_center_id, (v_item->>'product_id')::uuid, v_item->>'product_name', 'count',
                (v_item->>'total_count')::int, (v_item->>'total_count')::int, (v_item->>'expires_at')::date, 'active');
        if coalesce((v_item->>'main')::boolean, false) then
            v_main := v_id;
        end if;
    end loop;

    insert into payments (id, center_id, profile_id, membership_id, sale_type, revenue_category,
                          card_amount, cash_amount, transfer_amount, point_amount, total_amount, unpaid_amount,
                          trainer_account_id, paid_at, memo, status)
    values (v_payment_id, p_center_id, p_profile_id, v_main, p_payment->>'sale_type', 'membership',
            (p_payment->>'card_amount')::int, (p_payment->>'cash_amount')::int, (p_payment->>'transfer_amount')::int,
            (p_payment->>'point_amount')::int, (p_payment->>'total_amount')::int, (p_payment->>'unpaid_amount')::int,
            nullif(p_payment->>'trainer_account_id', '')::uuid, (p_payment->>'paid_at')::timestamptz, p_payment->>'memo', 'paid');

    v_result := jsonb_build_object('payment_id', v_payment_id, 'membership_id', v_main);
    update grant_requests set result = v_result where request_id = p_request_id;
    return v_result || jsonb_build_object('replayed', false);
end;
$function$;

revoke all on function public._grant_request_claim(uuid, uuid, text, jsonb) from public, anon;
grant execute on function public._grant_request_claim(uuid, uuid, text, jsonb) to authenticated;
revoke all on function public.manager_grant_product_once(uuid, uuid, uuid, uuid, integer, text, text, timestamptz, uuid, integer, time, text, integer) from public, anon;
grant execute on function public.manager_grant_product_once(uuid, uuid, uuid, uuid, integer, text, text, timestamptz, uuid, integer, time, text, integer) to authenticated;
revoke all on function public.register_payment_once(uuid, uuid, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.register_payment_once(uuid, uuid, uuid, jsonb, jsonb) to authenticated;
commit;
