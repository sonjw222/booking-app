-- ============================================================
-- [초안·미적용] SQL 1/4 — 센터 입금계좌(회원이 계좌이체로 입금할 계좌) 테이블 + RLS + 등록/조회 RPC
--
-- 정산계좌(center_settlement_accounts, 플랫폼→센터 정산용)와 완전히 별개의 테이블이다. 정산계좌를 회원에게 노출하지 않는다.
-- 보안(add_center_settlement_accounts.sql 과 같은 이유): centers 테이블은 승인된 센터를 비로그인도 조회할 수 있어 계좌번호 컬럼을 centers 에 추가하면 즉시 공개된다 → 별도 테이블 + 좁은 RLS.
-- 회원에게는 (a) 계좌 등록 여부(boolean)만 사전에 알려 주고, (b) 계좌 정보 자체는 "주문 접수 시점 스냅샷"(SQL 2)으로만 본인 주문에서 보인다.
-- 이 파일은 신규 기능을 켜지 않는다(테이블·함수만 추가, 앱 코드가 호출하기 전까지 아무 일도 일어나지 않음). 여러 번 실행해도 안전(idempotent).
-- 운영 적용 순서: 이 파일(1) → 검증 → (2) → 검증 → (3) → 검증 → (선택 4). 한 번에 하나씩, 사용자 승인 후.
-- ============================================================
begin;

-- 의존 함수 확인(없으면 중단 — 잘못된 환경에서 부분 적용 방지)
do $$
begin
    if to_regprocedure('public._is_owner_of_center(uuid)') is null then raise exception '_is_owner_of_center(uuid) 없음 — 중단'; end if;
    if to_regprocedure('public.has_permission(uuid,text)') is null then raise exception 'has_permission(uuid,text) 없음 — 중단'; end if;
    if to_regprocedure('public.is_platform_admin()') is null then raise exception 'is_platform_admin() 없음 — 중단'; end if;
    if to_regprocedure('public.my_account_id()') is null then raise exception 'my_account_id() 없음 — 중단'; end if;
end $$;

create table if not exists public.center_deposit_accounts (
    id                   uuid primary key default gen_random_uuid(),
    center_id            uuid not null unique references public.centers(id) on delete cascade,
    bank_name            text not null check (length(btrim(bank_name)) between 1 and 40),
    account_number       text not null check (account_number ~ '^[0-9][0-9 -]{3,38}[0-9]$'),
    account_holder_name  text not null check (length(btrim(account_holder_name)) between 1 and 40),
    is_active            boolean not null default true,
    updated_by           uuid references public.accounts(id) on delete set null,
    created_at           timestamptz not null default now(),
    updated_at           timestamptz not null default now()
);

comment on table public.center_deposit_accounts is
    '회원 계좌이체 입금용 센터 계좌(bank_transfer). 정산계좌(center_settlement_accounts)와 별개. 계좌 전체번호를 저장하므로 RLS 를 오너/결제수단 권한자/운영자로만 좁게 유지하고 centers 처럼 공개 SELECT 정책을 절대 추가하지 말 것';

alter table public.center_deposit_accounts enable row level security;

-- 조회: 센터 오너, 결제수단 설정 권한(facility.paymethod) 보유 스태프, 플랫폼 관리자 (회원·타 센터·비로그인은 조회 불가)
drop policy if exists "입금계좌 관리자 조회" on public.center_deposit_accounts;
create policy "입금계좌 관리자 조회" on public.center_deposit_accounts for select
    using (public._is_owner_of_center(center_id) or public.has_permission(center_id, 'facility.paymethod') or public.is_platform_admin());
-- insert/update/delete 정책 없음 — 쓰기는 아래 RPC 로만(권한·형식 검증·변경 추적을 한 곳에서). authenticated 에는 테이블 쓰기 권한을 주지 않는다.
revoke all on public.center_deposit_accounts from anon, authenticated;
grant select on public.center_deposit_accounts to authenticated;
grant select, insert, update, delete on public.center_deposit_accounts to service_role;

-- 등록/수정(없으면 생성, 있으면 갱신). 반환: 이 센터에서 "예전 계좌로 안내받은 채 대기 중인" bank_transfer 주문 수 — 변경 후 관리자에게 경고를 보여 주기 위함(SQL 2 적용 전에는 0).
create or replace function public.upsert_center_deposit_account(
    p_center_id uuid, p_bank_name text, p_account_number text, p_account_holder_name text, p_is_active boolean default true)
returns json
language plpgsql security definer set search_path = public as $$
declare
    v_old public.center_deposit_accounts; v_pending int := 0;
    v_bank text := btrim(coalesce(p_bank_name, '')); v_num text := btrim(coalesce(p_account_number, '')); v_holder text := btrim(coalesce(p_account_holder_name, ''));
begin
    if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
    if not (public._is_owner_of_center(p_center_id) or public.has_permission(p_center_id, 'facility.paymethod') or public.is_platform_admin()) then
        raise exception '입금계좌를 등록할 권한이 없어요' using errcode = '42501';
    end if;
    if v_bank = '' or v_num = '' or v_holder = '' then raise exception '은행명·계좌번호·예금주를 모두 입력해주세요'; end if;
    if v_num !~ '^[0-9][0-9 -]{3,38}[0-9]$' then raise exception '계좌번호는 숫자와 하이픈(-)만 입력해주세요'; end if;
    select * into v_old from public.center_deposit_accounts where center_id = p_center_id for update;
    insert into public.center_deposit_accounts(center_id, bank_name, account_number, account_holder_name, is_active, updated_by)
    values (p_center_id, v_bank, v_num, v_holder, coalesce(p_is_active, true), public.my_account_id())
    on conflict (center_id) do update
        set bank_name = excluded.bank_name, account_number = excluded.account_number, account_holder_name = excluded.account_holder_name,
            is_active = excluded.is_active, updated_by = excluded.updated_by, updated_at = now();
    -- SQL 2 가 적용돼 있으면(주문 스냅샷 컬럼이 있으면) 계좌가 바뀐 경우 대기 중 주문 수를 센다. 동적 SQL 이라 SQL 2 이전에도 이 함수가 동작한다.
    if v_old.id is not null and (v_old.bank_name, v_old.account_number, v_old.account_holder_name) is distinct from (v_bank, v_num, v_holder)
       and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'deposit_account_number') then
        execute 'select count(*)::int from public.orders where center_id = $1 and pay_method = ''bank_transfer'' and status = ''pending''' into v_pending using p_center_id;
    end if;
    return json_build_object('ok', true, 'pending_orders_with_old_account', v_pending);
end;
$$;
revoke all on function public.upsert_center_deposit_account(uuid, text, text, text, boolean) from public, anon;
grant execute on function public.upsert_center_deposit_account(uuid, text, text, text, boolean) to authenticated, service_role;

-- 회원 화면용: 이 센터가 계좌이체를 받을 수 있는지(boolean 만 반환 — 계좌 정보는 반환하지 않는다). 승인된 센터 + 활성 입금계좌가 있을 때만 true. 로그인한 사용자만.
create or replace function public.center_accepts_bank_transfer(p_center_id uuid)
returns boolean
language sql stable security definer set search_path = public as $$
    select auth.uid() is not null
       and exists (
            select 1 from public.center_deposit_accounts d join public.centers c on c.id = d.center_id
             where d.center_id = p_center_id and d.is_active and c.status = 'approved')
$$;
revoke all on function public.center_accepts_bank_transfer(uuid) from public, anon;
grant execute on function public.center_accepts_bank_transfer(uuid) to authenticated, service_role;

commit;
