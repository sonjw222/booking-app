-- ============================================================
-- [초안·미적용] SQL 2/4 — 계좌이체(bank_transfer) 주문: 입금계좌 스냅샷 컬럼 + 서버 강제 트리거
--
-- 선행: SQL 1(center_deposit_accounts). 이 파일은 기존 주문(pay_method direct/card/…)을 바꾸지 않는다(컬럼 추가는 NULL 기본값, 기존 행·기존 트리거 불변).
-- 새 결제수단 id `bank_transfer` 는 PG 의 `transfer` 와 별개다. 주문 접수 흐름은 직접결제와 같다: pending → 센터 관리자가 입금 확인 후 fulfill_order(확정·발급) → done.
--  · 입금계좌는 "접수 시점 스냅샷"으로 주문에 박제한다 → 접수 후 센터가 계좌를 바꿔도 회원이 안내받은 계좌가 추적된다(분쟁 대비).
--  · 계좌이체 주문은 센터에 활성 입금계좌가 있을 때만 접수된다(없으면 서버가 거부 — UI 숨김과 무관하게 강제).
--  · 클라이언트(authenticated/anon)는 스냅샷·결제수단을 바꾸거나 status 를 done/paid 로 직접 바꿀 수 없다 → 발급·매출 기록은 fulfill_order 경유만.
--  · 입금자명은 접수 시 입력하고, 접수 후에는 회원 본인이 전용 RPC(set_order_depositor_name)로 확인 대기 중에만 수정할 수 있다(관리자·직접 UPDATE 불가).
--  · 입금 확인자/시각은 done 전환 시 서버가 기록한다(deposit_confirmed_by/at). 은행 API 연동·자동 입금확인은 범위 밖.
-- 여러 번 실행해도 안전(idempotent). 신규 기능은 앱이 bank_transfer 를 보내기 전까지 동작하지 않는다.
-- ============================================================
begin;

do $$
begin
    if to_regclass('public.center_deposit_accounts') is null then raise exception 'SQL 1(center_deposit_accounts) 먼저 적용해야 해요 — 중단'; end if;
    if to_regclass('public.orders') is null then raise exception 'orders 없음 — 중단'; end if;
    if to_regprocedure('public.my_account_id()') is null then raise exception 'my_account_id() 없음 — 중단'; end if;
    if to_regprocedure('public.my_profile_ids()') is null then raise exception 'my_profile_ids() 없음 — 중단'; end if;
end $$;

alter table public.orders
    add column if not exists deposit_bank_name       text,
    add column if not exists deposit_account_number  text,
    add column if not exists deposit_account_holder  text,
    add column if not exists deposit_guided_at       timestamptz,
    add column if not exists depositor_name          text,
    add column if not exists deposit_confirmed_at    timestamptz,
    add column if not exists deposit_confirmed_by    uuid references public.accounts(id) on delete set null;

comment on column public.orders.deposit_bank_name      is 'bank_transfer 주문 접수 시점에 안내한 센터 입금계좌 스냅샷(서버가 채움, 클라이언트 값 무시)';
comment on column public.orders.depositor_name         is '회원이 입력한 입금자명(선택, 최대 30자) — 관리자가 입금 내역과 대조';
comment on column public.orders.deposit_confirmed_by   is '입금 확인(확정·발급)을 한 관리자 계정 — done 전환 시 서버 기록';

-- ① 접수(INSERT) — 스냅샷 확정 / 비-계좌이체 주문의 위조 필드 제거. SECURITY DEFINER(회원은 입금계좌 테이블을 읽을 수 없으므로 서버가 대신 읽는다).
create or replace function public.orders_bank_transfer_prepare()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_acc record;
begin
    if new.pay_method is distinct from 'bank_transfer' then
        new.deposit_bank_name := null; new.deposit_account_number := null; new.deposit_account_holder := null;
        new.deposit_guided_at := null; new.depositor_name := null; new.deposit_confirmed_at := null; new.deposit_confirmed_by := null;
        return new;
    end if;
    if new.payment_provider is not null then raise exception '계좌이체 주문에는 결제대행사를 지정할 수 없어요' using errcode = '22023'; end if;
    if new.status is distinct from 'pending' then raise exception '계좌이체 주문은 확인 대기 상태로만 접수할 수 있어요' using errcode = '22023'; end if;
    select d.bank_name, d.account_number, d.account_holder_name into v_acc
      from public.center_deposit_accounts d join public.centers c on c.id = d.center_id
     where d.center_id = new.center_id and d.is_active and c.status = 'approved';
    if not found then raise exception '이 센터는 지금 계좌이체를 받을 수 없어요. 직접결제를 이용해주세요.' using errcode = 'P0001', hint = 'bank_transfer_unavailable'; end if;
    new.deposit_bank_name := v_acc.bank_name; new.deposit_account_number := v_acc.account_number; new.deposit_account_holder := v_acc.account_holder_name;
    new.deposit_guided_at := now();
    new.depositor_name := nullif(left(btrim(coalesce(new.depositor_name, '')), 30), '');
    new.deposit_confirmed_at := null; new.deposit_confirmed_by := null;
    return new;
end;
$$;
revoke all on function public.orders_bank_transfer_prepare() from public, anon, authenticated;
drop trigger if exists orders_bank_transfer_prepare on public.orders;
create trigger orders_bank_transfer_prepare before insert on public.orders for each row execute function public.orders_bank_transfer_prepare();

-- ② 변경(UPDATE) 가드 + 입금 확인 기록. SECURITY INVOKER(현재 실행 역할 판별 — 기존 orders_guard_expired_resolution 과 같은 방식: RPC/fulfill_order/service_role 은 대상 아님).
create or replace function public.orders_bank_transfer_guard()
returns trigger language plpgsql set search_path = public as $$
begin
    if current_user in ('authenticated', 'anon') and (old.pay_method = 'bank_transfer' or new.pay_method = 'bank_transfer') then
        if new.pay_method is distinct from old.pay_method
           or new.deposit_bank_name is distinct from old.deposit_bank_name or new.deposit_account_number is distinct from old.deposit_account_number
           or new.deposit_account_holder is distinct from old.deposit_account_holder or new.deposit_guided_at is distinct from old.deposit_guided_at
           or new.depositor_name is distinct from old.depositor_name
           or new.deposit_confirmed_at is distinct from old.deposit_confirmed_at or new.deposit_confirmed_by is distinct from old.deposit_confirmed_by then
            raise exception '계좌이체 주문의 결제수단·입금계좌·입금자명·입금확인 정보는 바꿀 수 없어요.' using errcode = '42501';
        end if;
        if new.status is distinct from old.status and new.status in ('done', 'paid') then
            raise exception '계좌이체 주문은 주문 관리의 입금 확인 후 확정·발급으로만 완료할 수 있어요.' using errcode = '42501';
        end if;
    end if;
    if new.pay_method = 'bank_transfer' and new.status = 'done' and old.status is distinct from 'done' then
        new.deposit_confirmed_at := now();
        new.deposit_confirmed_by := public.my_account_id();
    end if;
    return new;
end;
$$;
revoke all on function public.orders_bank_transfer_guard() from public, anon, authenticated;
drop trigger if exists orders_bank_transfer_guard on public.orders;
create trigger orders_bank_transfer_guard before update on public.orders for each row execute function public.orders_bank_transfer_guard();

-- ③ 입금자명 수정(회원 본인, 접수 후 확인 대기 중일 때만). 표시 이름과 실제 입금자명이 다를 수 있어 접수 후에도 고칠 수 있어야 하지만, 클라이언트의 직접 UPDATE 는 ②가 막으므로
--    전용 RPC 로만 허용한다(주문 소유 확인·상태·결제수단 검증). 관리자는 수정할 수 없다(대조 기준이 바뀌는 것 방지).
create or replace function public.set_order_depositor_name(p_order_id uuid, p_name text)
returns void language plpgsql security definer set search_path = public as $$
declare v_order public.orders;
begin
    if auth.uid() is null then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
    select * into v_order from public.orders where id = p_order_id for update;
    if not found or v_order.profile_id not in (select public.my_profile_ids()) then raise exception '주문을 찾을 수 없어요' using errcode = '42501'; end if;
    if v_order.pay_method is distinct from 'bank_transfer' then raise exception '계좌이체 주문만 입금자명을 바꿀 수 있어요' using errcode = '22023'; end if;
    if v_order.status <> 'pending' then raise exception '확인 대기 중인 주문만 입금자명을 바꿀 수 있어요' using errcode = '22023'; end if;
    update public.orders set depositor_name = nullif(left(btrim(coalesce(p_name, '')), 30), '') where id = p_order_id;
end;
$$;
revoke all on function public.set_order_depositor_name(uuid, text) from public, anon;
grant execute on function public.set_order_depositor_name(uuid, text) to authenticated, service_role;

commit;
