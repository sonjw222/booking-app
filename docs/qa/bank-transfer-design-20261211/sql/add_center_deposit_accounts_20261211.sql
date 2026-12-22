-- ============================================================
-- [초안·미적용] SQL 1/4 — 센터 입금계좌(회원이 계좌이체로 입금할 계좌) 테이블 + RLS + 등록/조회 RPC   (rev2: 보안 보완)
--
-- 정산계좌(center_settlement_accounts, 플랫폼→센터 정산용)와 완전히 별개의 테이블이다. 정산계좌를 회원에게 노출하지 않는다.
-- 보안(add_center_settlement_accounts.sql 과 같은 이유): centers 테이블은 승인된 센터를 비로그인도 조회할 수 있어 계좌번호 컬럼을 centers 에 추가하면 즉시 공개된다 → 별도 테이블 + 좁은 RLS.
-- 회원에게는 (a) 계좌 등록 여부(boolean)만 사전에 알려 주고, (b) 계좌 정보 자체는 "주문 접수 시점 스냅샷"(SQL 2)으로만 본인 주문에서 보인다.
-- 이 파일은 신규 기능을 켜지 않는다(테이블·함수만 추가, 앱 코드가 호출하기 전까지 아무 일도 일어나지 않음).
--
-- rev2 보완 요약
--  · SECURITY DEFINER 함수 2개의 search_path 를 고정하고 본문의 모든 객체를 public./pg_catalog./auth. 로 한정(Supabase 린터 0011).
--      - center_accepts_bank_transfer: set search_path = ''(Supabase 권장, 다른 함수를 부르지 않음).
--      - upsert_center_deposit_account: set search_path = public, pg_temp — 기존 helper 4개를 호출하는데, 저장소의 _is_owner_of_center 는 SECURITY DEFINER 도 자체 search_path 도 없고
--        본문이 manager_centers/accounts 를 스키마 없이 참조한다. ''로 고정하면 그 빈 경로가 helper 안으로 이어져 항상 실패한다(계좌 노출은 없지만 기능 불가). 기존 함수를 고치지 않고 이 방식을 택했다.
--        대신 anon/authenticated/PUBLIC 이 public 스키마에 객체를 만들 수 없음을 아래 DO 블록과 .precheck.sql 에서 확인한다(만들 수 있으면 중단).
--  · "이미 같은 이름의 객체가 있으면 무조건 덮어쓴다"는 가정 제거: 기존 테이블 컬럼 구조·정책·함수 시그니처가 예상과 다르면 DO 블록이 예외로 중단한다(부분 적용 방지).
--    (구조가 완전히 같을 때만 재실행이 안전하다. 그 외에는 .precheck.sql 로 먼저 확인.)
--  · 기본 권한(Supabase default privileges)이 anon/authenticated 에 주는 테이블·함수 권한을 명시적으로 회수.
--  · 대기 주문 수: "변경 전 계좌로 안내된 확인 대기 주문"만 계산(주문 스냅샷 3컬럼이 모두 있을 때만, 없으면 0).
-- 운영 적용 순서: 이 파일(1) → 검증 → (2) → 검증 → (3) → 검증 → (선택 4). 한 번에 하나씩, 사용자 승인 후.
-- ============================================================
begin;

-- ① 환경·기존 객체 확인(하나라도 예상과 다르면 중단 — 잘못된 환경/충돌 상태에서 부분 적용 방지)
do $$
declare v_cols text; v_expected text := 'account_holder_name:text,account_number:text,bank_name:text,center_id:uuid,created_at:timestamp with time zone,id:uuid,is_active:boolean,updated_at:timestamp with time zone,updated_by:uuid';
begin
    if to_regprocedure('public._is_owner_of_center(uuid)') is null then raise exception '_is_owner_of_center(uuid) 없음 — 중단'; end if;
    if to_regprocedure('public.has_permission(uuid,text)') is null then raise exception 'has_permission(uuid,text) 없음 — 중단'; end if;
    if to_regprocedure('public.is_platform_admin()') is null then raise exception 'is_platform_admin() 없음 — 중단'; end if;
    if to_regprocedure('public.my_account_id()') is null then raise exception 'my_account_id() 없음 — 중단'; end if;
    if to_regclass('public.centers') is null or to_regclass('public.accounts') is null then raise exception 'centers/accounts 없음 — 중단'; end if;
    if not exists (select 1 from pg_catalog.pg_attribute where attrelid = 'public.centers'::regclass and attname = 'status' and not attisdropped) then raise exception 'centers.status 없음 — 중단'; end if;
    if to_regrole('anon') is null or to_regrole('authenticated') is null or to_regrole('service_role') is null then raise exception 'anon/authenticated/service_role 역할 없음 — 중단'; end if;
    -- search_path = public 을 쓰는 RPC 가 바꿔치기당하지 않으려면 일반 사용자가 public 스키마에 객체를 만들 수 없어야 한다.
    if has_schema_privilege('anon', 'public', 'CREATE') or has_schema_privilege('authenticated', 'public', 'CREATE') or has_schema_privilege('public', 'public', 'CREATE') then
        raise exception 'anon/authenticated/PUBLIC 이 public 스키마에 CREATE 할 수 있어요 — search_path 바꿔치기 위험, 중단'; end if;

    -- 같은 이름의 함수가 다른 시그니처로 이미 있으면(오버로드 혼동·반환형 충돌) 중단. 시그니처가 정확히 같으면 create or replace 로 교체되므로 허용.
    if exists (select 1 from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'upsert_center_deposit_account'
                  and p.oid is distinct from to_regprocedure('public.upsert_center_deposit_account(uuid,text,text,text,boolean)')) then
        raise exception 'upsert_center_deposit_account 가 다른 시그니처로 이미 있음 — 중단'; end if;
    if exists (select 1 from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'center_accepts_bank_transfer'
                  and p.oid is distinct from to_regprocedure('public.center_accepts_bank_transfer(uuid)')) then
        raise exception 'center_accepts_bank_transfer 가 다른 시그니처로 이미 있음 — 중단'; end if;
    if to_regprocedure('public.upsert_center_deposit_account(uuid,text,text,text,boolean)') is not null
       and (select prorettype from pg_catalog.pg_proc where oid = to_regprocedure('public.upsert_center_deposit_account(uuid,text,text,text,boolean)')) <> 'json'::regtype then
        raise exception 'upsert_center_deposit_account 반환형이 json 이 아님 — 중단'; end if;
    if to_regprocedure('public.center_accepts_bank_transfer(uuid)') is not null
       and (select prorettype from pg_catalog.pg_proc where oid = to_regprocedure('public.center_accepts_bank_transfer(uuid)')) <> 'boolean'::regtype then
        raise exception 'center_accepts_bank_transfer 반환형이 boolean 이 아님 — 중단'; end if;

    -- 테이블이 이미 있으면: 컬럼 구조가 정확히 같고, 정책이 우리 것 하나뿐이어야 한다(다른 허용 정책이 남아 있으면 계좌번호가 새어 나갈 수 있음).
    if to_regclass('public.center_deposit_accounts') is not null then
        select string_agg(a.attname || ':' || pg_catalog.format_type(a.atttypid, a.atttypmod), ',' order by a.attname) into v_cols
          from pg_catalog.pg_attribute a where a.attrelid = 'public.center_deposit_accounts'::regclass and a.attnum > 0 and not a.attisdropped;
        if v_cols is distinct from v_expected then raise exception 'center_deposit_accounts 가 이미 있으나 컬럼 구조가 달라요(%) — 중단', v_cols; end if;
        if exists (select 1 from pg_catalog.pg_policies where schemaname = 'public' and tablename = 'center_deposit_accounts' and policyname <> '입금계좌 관리자 조회') then
            raise exception 'center_deposit_accounts 에 예상 밖의 RLS 정책이 있어요 — 중단'; end if;
    end if;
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
-- insert/update/delete 정책 없음 — 쓰기는 아래 RPC 로만(권한·형식 검증·변경 추적을 한 곳에서).
-- Supabase 의 기본 권한(default privileges)이 새 테이블에 anon/authenticated 권한을 자동 부여할 수 있으므로 PUBLIC 포함 전부 회수한 뒤 필요한 것만 다시 부여한다.
revoke all on public.center_deposit_accounts from public, anon, authenticated;
grant select on public.center_deposit_accounts to authenticated;
grant select, insert, update, delete on public.center_deposit_accounts to service_role;

-- 등록/수정(없으면 생성, 있으면 갱신).
-- SECURITY DEFINER 인 이유: 쓰기 정책을 authenticated 에 열지 않고(직접 INSERT/UPDATE 차단) 권한 검사·형식 검증·변경 추적(updated_by)·"안내받은 계좌가 바뀐 대기 주문 수" 집계(스태프는 orders 전체를 못 볼 수 있음)를 한 곳에서 하기 위해서다.
--   대안(SECURITY INVOKER + 쓰기 RLS 정책)은 쓰기 경로가 테이블 정책으로 퍼지고, 대기 주문 집계가 호출자의 orders 조회 권한에 좌우돼 결과가 달라진다.
-- search_path = public, pg_temp : 호출자가 search_path 를 바꿔 같은 이름의 객체로 바꿔치기하는 공격 방지(Supabase 린터 0011 은 search_path 가 고정돼 있는지 본다). 본문의 모든 객체는 스키마를 명시하고,
--   pg_temp 를 맨 뒤에 둬 임시 객체가 우선되지 않게 한다. ''(빈 값)가 아닌 이유는 파일 머리말 참고 — 호출하는 기존 helper 가 스키마 없는 참조를 쓴다.
-- 반환: 이 센터에서 "변경 전 계좌로 안내받은 채 확인 대기 중인" bank_transfer 주문 수(경고용). 계좌 정보는 반환하지 않는다.
create or replace function public.upsert_center_deposit_account(
    p_center_id uuid, p_bank_name text, p_account_number text, p_account_holder_name text, p_is_active boolean default true)
returns json
language plpgsql security definer set search_path = public, pg_temp as $$
declare
    v_old public.center_deposit_accounts; v_pending int := 0;
    v_bank text := pg_catalog.btrim(coalesce(p_bank_name, '')); v_num text := pg_catalog.btrim(coalesce(p_account_number, '')); v_holder text := pg_catalog.btrim(coalesce(p_account_holder_name, ''));
begin
    if auth.uid() is null then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
    if not (public._is_owner_of_center(p_center_id) or public.has_permission(p_center_id, 'facility.paymethod') or public.is_platform_admin()) then
        raise exception '입금계좌를 등록할 권한이 없어요' using errcode = '42501';
    end if;
    if v_bank = '' or v_num = '' or v_holder = '' then raise exception '은행명·계좌번호·예금주를 모두 입력해주세요'; end if;
    if pg_catalog.length(v_bank) > 40 or pg_catalog.length(v_holder) > 40 then raise exception '은행명·예금주는 40자 이내로 입력해주세요'; end if;
    if v_num !~ '^[0-9][0-9 -]{3,38}[0-9]$' then raise exception '계좌번호는 숫자와 하이픈(-)만 입력해주세요'; end if;
    select * into v_old from public.center_deposit_accounts where center_id = p_center_id for update;
    insert into public.center_deposit_accounts(center_id, bank_name, account_number, account_holder_name, is_active, updated_by)
    values (p_center_id, v_bank, v_num, v_holder, coalesce(p_is_active, true), public.my_account_id())
    on conflict (center_id) do update
        set bank_name = excluded.bank_name, account_number = excluded.account_number, account_holder_name = excluded.account_holder_name,
            is_active = excluded.is_active, updated_by = excluded.updated_by, updated_at = pg_catalog.now();
    -- 계좌(은행·번호·예금주)가 실제로 바뀐 경우에만, 그리고 SQL 2 의 주문 스냅샷 컬럼 3개가 모두 있을 때만 센다(SQL 2 적용 전에는 0 — 이 함수는 SQL 2 없이도 동작).
    -- 센 대상 = 스냅샷이 "변경 전 계좌"와 같은 bank_transfer 확인 대기(pending) 주문. 이미 다른 계좌로 안내된 오래된 주문·새 계좌로 접수된 주문·완료/취소 주문은 제외.
    if v_old.id is not null
       and (v_old.bank_name, v_old.account_number, v_old.account_holder_name) is distinct from (v_bank, v_num, v_holder)
       and (select pg_catalog.count(*) from pg_catalog.pg_attribute
             where attrelid = pg_catalog.to_regclass('public.orders') and not attisdropped
               and attname in ('deposit_bank_name', 'deposit_account_number', 'deposit_account_holder')) = 3 then
        execute 'select count(*)::int from public.orders where center_id = $1 and pay_method = ''bank_transfer'' and status = ''pending'' '
             || 'and deposit_bank_name = $2 and deposit_account_number = $3 and deposit_account_holder = $4'
           into v_pending using p_center_id, v_old.bank_name, v_old.account_number, v_old.account_holder_name;
    end if;
    return pg_catalog.json_build_object('ok', true, 'pending_orders_with_old_account', v_pending);
end;
$$;
revoke all on function public.upsert_center_deposit_account(uuid, text, text, text, boolean) from public, anon;
grant execute on function public.upsert_center_deposit_account(uuid, text, text, text, boolean) to authenticated, service_role;

-- 회원 화면용: 이 센터가 계좌이체를 받을 수 있는지(boolean 만 반환 — 계좌 정보는 반환하지 않는다). 승인된 센터 + 활성 입금계좌가 있을 때만 true. 로그인한 사용자만.
-- SECURITY DEFINER 인 이유: 회원은 입금계좌 테이블을 읽을 수 없으므로(RLS), 존재 여부만 대신 확인해 boolean 으로 돌려준다. 대안(공개 뷰·centers 컬럼)은 계좌번호가 공개될 위험이 있어 채택하지 않았다.
create or replace function public.center_accepts_bank_transfer(p_center_id uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
    select auth.uid() is not null
       and exists (
            select 1 from public.center_deposit_accounts d join public.centers c on c.id = d.center_id
             where d.center_id = p_center_id and d.is_active and c.status = 'approved')
$$;
revoke all on function public.center_accepts_bank_transfer(uuid) from public, anon;
grant execute on function public.center_accepts_bank_transfer(uuid) to authenticated, service_role;

commit;
