# SQL 1번 상세 검토 — `add_center_deposit_accounts_20261211.sql` (2026-12-11, 운영 미적용)

**이 문서는 검토 자료다. 운영 Supabase 에서 실행하지 않았고, 승인 전에는 실행하지 않는다.** GitHub 에 보관하는 것(이 브랜치)과 Supabase 에 적용하는 것은 별개다. 이 SQL 은 신규 테이블·함수만 추가하며 앱이 호출하기 전까지 아무 기능도 켜지지 않는다.

## 1. 대상
| 구분 | 내용 |
|---|---|
| 신규 테이블 | `public.center_deposit_accounts` — id, `center_id`(UNIQUE, centers 삭제 시 CASCADE), `bank_name`, `account_number`(숫자·공백·하이픈 형식 CHECK 5~40자), `account_holder_name`, `is_active`, `updated_by`(accounts, 삭제 시 SET NULL), `created_at`, `updated_at` |
| 신규 RPC | `upsert_center_deposit_account(center, bank, number, holder, is_active)` → json `{ok, pending_orders_with_old_account}`, `center_accepts_bank_transfer(center)` → boolean |
| 신규 RLS 정책 | `"입금계좌 관리자 조회"`(SELECT 1개). INSERT/UPDATE/DELETE 정책 없음 + authenticated 쓰기 권한 REVOKE |
| 기존 객체 변경 | **없음**(`centers`·`orders`·`payments`·`center_settlement_accounts`·기존 함수·트리거 불변) |
| 의존 | 기존 함수 `_is_owner_of_center(uuid)`, `has_permission(uuid,text)`, `is_platform_admin()`, `my_account_id()`, 테이블 `centers`, `accounts` — 없으면 `do $$` 블록이 예외로 중단(부분 적용 방지) |

## 2. 권한 모델 (오너·스태프·플랫폼 관리자·회원)
| 주체 | 테이블 직접 조회 | 등록·수정(RPC) | 사전 판정 RPC |
|---|---|---|---|
| 센터 오너 | O(자기 센터) | O | O |
| 스태프 + `facility.paymethod` | O(자기 센터) | O | O |
| 스태프(그 권한 없음) | **X**(0행) | **X**(42501) | O |
| 다른 센터 관리자 | **X** | **X** | O(해당 센터 boolean 만) |
| 플랫폼 관리자 | O(전체) | O(전체) | O |
| 일반 회원 | **X** | **X** | O(boolean 만) |
| 비로그인(anon) | **X**(테이블 권한 자체 없음) | **X** | **X**(execute 없음) |
- `has_permission(center,'facility.paymethod')` 는 센터 정보 화면의 결제수단 변경 권한과 같은 키(기존 `centers.pay_methods` 변경 가드와 동일 기준).

## 3. RLS·RPC 이중 방어 분석 (권한 확인이 실패하면 계좌번호가 나가는가?)
- **RLS(테이블)**: 정책식 `_is_owner_of_center OR has_permission OR is_platform_admin` 이 모두 false/NULL 이거나 함수가 오류를 내면 **행이 반환되지 않거나 쿼리가 실패**한다(기본 거부). 계정 행이 없는 로그인 사용자도 `my_account_id()` 가 NULL → 0행(PGlite 테스트 `계정이 없는 로그인 사용자`). 쓰기는 RLS 정책 자체가 없고 권한도 REVOKE.
- **RPC `upsert`**: SECURITY DEFINER 이지만 첫 줄에서 로그인·권한을 검사하고(`42501`), **반환값에 계좌 정보를 담지 않는다**(성공 여부와 대기 주문 수만). 오류 메시지에도 계좌번호를 넣지 않는다.
- **RPC `center_accepts_bank_transfer`**: boolean 만 반환. 승인된 센터 + 활성 계좌 + 로그인 사용자일 때만 true. 계좌·은행·예금주 정보는 절대 반환하지 않는다.
- 두 SECURITY DEFINER 함수 모두 `set search_path = public`, 객체는 `public.` 로 한정, `revoke all from public, anon` 후 authenticated/service_role 에만 execute.
- 한 계층(RLS 또는 RPC)이 실패해도 다른 계층이 계좌번호를 돌려주지 않는다: RPC 는 애초에 계좌를 반환하지 않고, 테이블은 RLS 로만 열린다.

## 4. 다른 센터 데이터 접근 방지
- 정책이 행의 `center_id` 와 호출자의 오너/권한 관계를 직접 평가하므로 센터 간 분리가 행 단위로 강제된다(타 센터 관리자 조회 0행, 쓰기 거부 — 테스트 확인). `center_id UNIQUE` 로 센터당 1계좌.
- 회원이 알 수 있는 것: (a) 사전: 특정 센터의 "계좌이체 가능 여부" boolean — 승인된 센터는 이미 공개 조회 대상이라 새 정보 노출이 아님(활성 계좌 존재 여부만 추가), (b) 주문 접수 후: SQL 2 가 기록한 **본인 주문**의 스냅샷만(이 SQL 범위 밖).

## 5. 주문 전 계좌번호 비공개
- 회원 role(authenticated)은 이 테이블에 대한 RLS 정책이 없어 주문 접수 **전**에는 계좌번호·은행·예금주를 조회할 수 없다. 사전 화면에는 boolean 만 쓰고, 주문 접수 후 본인 주문의 스냅샷으로 보여준다.

## 6. 기존 정산계좌와의 격리
- 별도 테이블·별도 정책·별도 RPC. `center_settlement_accounts`(플랫폼→센터 정산용)와 `admin_center_settlement_summary` 는 건드리지 않고 읽지도 않는다. 정산계좌를 회원에게 노출하는 경로는 만들지 않는다.
- `centers` 에 컬럼을 추가하지 않는다(승인 센터는 비로그인도 조회 가능 — 기존 정산계좌 파일이 경고한 사고 방지).

## 7. 로그·분석 노출 방지
- 이 SQL 은 계좌번호를 `raise exception`/notice 메시지에 넣지 않는다. 앱 구현 시에도 계좌 정보를 console/분석 이벤트에 보내지 않는다(구현 PR 체크리스트). 변경 이력 테이블은 만들지 않았다(전체 계좌번호 이력을 늘리지 않기 위해) — 대신 `updated_by/updated_at` 만 기록하고 주문 스냅샷이 분쟁 증거가 된다.

## 8. 운영 데이터·기존 기능 영향
- 신규 객체뿐이라 기존 주문·수강권·정산·정산계좌·결제 흐름에 영향 없음. 적용 직후 테이블은 비어 있고(verify 의 `no_rows_yet`), 앱이 호출하지 않으면 동작 변화 없음. 락: `create table`/`create function` 은 짧은 메타데이터 락뿐(기존 테이블 ALTER 없음). 재실행해도 안전(idempotent: `if not exists`, `drop policy if exists`, `create or replace`).
- 확인 필요(운영 읽기 전용 precheck 로): 헬퍼 함수 4개 존재·시그니처, `centers.status` 컬럼, `accounts` 테이블. 이 환경에서는 운영 정의를 볼 수 없어 **precheck 결과를 사용자가 확인한 뒤에만** 적용한다.

## 9. SQL 2·3·4 와의 의존성
- SQL 1 은 단독 적용 가능(선행 없음). SQL 2 는 SQL 1 이 있어야 하고(`center_deposit_accounts` 존재 확인 후 중단), SQL 3 은 `orders.pay_method` 만 읽어 SQL 1·2 와 독립이지만 bank_transfer 주문은 1·2 이후에만 생긴다. SQL 4 는 `add_expired_order_resolution_20261031.sql` 적용본에 의존(선택). **SQL 2·3·4 는 아직 적용 검토 단계로 넘기지 않는다.**
- SQL 1 의 `upsert` 는 SQL 2 의 `orders.deposit_account_number` 컬럼이 있을 때만 대기 주문 수를 센다(`information_schema` 로 확인하는 동적 SQL — SQL 2 이전에도 동작, 이후에는 경고 숫자 반환).

## 10. 검증 현황
- PGlite 실제 엔진 + 스텁 스키마 테스트 8건 통과(`tests/sql/bank-transfer-draft.test.mjs`): RLS(오너·권한 스태프·회원·타 센터·익명·계정 없는 사용자), 쓰기 거부, 형식 검증, `center_accepts_bank_transfer`(미등록/비활성/미승인/익명), 재실행 안전.
- 미검증: 운영 실제 함수 정의·기본 권한(default privileges)과의 상호작용 → precheck/verify 로 확인.

## 11. 적용 절차(승인 후, 한 번에 이 SQL 하나만)
1) `.precheck.sql` 실행 → 결과 공유 → 2) 승인 → 3) 본 SQL 실행 → 4) `.verify.sql` 실행 → 결과 공유 → 5) (필요 시) `.rollback.sql`.

---
## 부록 A — SQL 1 전문 (`sql/add_center_deposit_accounts_20261211.sql`)
```sql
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
```

## 부록 B — 실행 전 검사 (`sql/add_center_deposit_accounts_20261211.precheck.sql`)
```sql
-- [읽기 전용] SQL 1 적용 전 검사 — 모든 행이 expected 와 같아야 적용한다.
select 'helper_functions_present' as check_name,
       (to_regprocedure('public._is_owner_of_center(uuid)') is not null
        and to_regprocedure('public.has_permission(uuid,text)') is not null
        and to_regprocedure('public.is_platform_admin()') is not null
        and to_regprocedure('public.my_account_id()') is not null) as ok, 'true' as expected;
select 'table_not_exists_yet' as check_name, (to_regclass('public.center_deposit_accounts') is null) as ok, 'true(이미 있으면 idempotent 이므로 false 여도 재실행 가능)' as expected;
select 'centers_has_status_column' as check_name, exists (select 1 from information_schema.columns where table_schema='public' and table_name='centers' and column_name='status') as ok, 'true' as expected;
select 'settlement_account_table_untouched' as check_name, (to_regclass('public.center_settlement_accounts') is not null) as ok, 'true(참고: 이 파일은 정산계좌를 건드리지 않음)' as expected;
select 'accounts_table_present' as check_name, (to_regclass('public.accounts') is not null) as ok, 'true' as expected;
```

## 부록 C — 롤백 (`sql/add_center_deposit_accounts_20261211.rollback.sql`)
```sql
-- [롤백] SQL 1 되돌리기 — 입금계좌 데이터가 삭제된다(주문 스냅샷은 SQL 2 의 orders 컬럼에 따로 보존되므로 영향 없음). SQL 2·3 을 먼저 롤백한 뒤 실행.
begin;
drop function if exists public.center_accepts_bank_transfer(uuid);
drop function if exists public.upsert_center_deposit_account(uuid, text, text, text, boolean);
drop table if exists public.center_deposit_accounts;
commit;
```

## 부록 D — 실행 후 검증 (`sql/add_center_deposit_accounts_20261211.verify.sql`)
```sql
-- [읽기 전용] SQL 1 적용 후 확인 — 모두 true 여야 한다.
select 'rls_enabled' as check_name, relrowsecurity as ok from pg_class where oid = 'public.center_deposit_accounts'::regclass;
select 'only_select_policy' as check_name, (select count(*) from pg_policies where schemaname='public' and tablename='center_deposit_accounts') = 1 as ok;
select 'authenticated_has_no_write' as check_name,
       not (has_table_privilege('authenticated','public.center_deposit_accounts','INSERT') or has_table_privilege('authenticated','public.center_deposit_accounts','UPDATE') or has_table_privilege('authenticated','public.center_deposit_accounts','DELETE')) as ok;
select 'anon_has_no_access' as check_name, not has_table_privilege('anon','public.center_deposit_accounts','SELECT') as ok;
select 'rpc_execute_authenticated_only' as check_name,
       has_function_privilege('authenticated','public.upsert_center_deposit_account(uuid,text,text,text,boolean)','EXECUTE')
       and not has_function_privilege('anon','public.upsert_center_deposit_account(uuid,text,text,text,boolean)','EXECUTE')
       and has_function_privilege('authenticated','public.center_accepts_bank_transfer(uuid)','EXECUTE')
       and not has_function_privilege('anon','public.center_accepts_bank_transfer(uuid)','EXECUTE') as ok;
select 'no_rows_yet(신규 기능 비활성)' as check_name, (select count(*) from public.center_deposit_accounts) = 0 as ok;
```
