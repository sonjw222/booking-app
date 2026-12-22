-- ============================================================
-- [롤백] SQL 2 되돌리기 — ⚠ 접수된 계좌이체 주문이 있으면 무손실이 아니다: orders 의 deposit_* 컬럼 삭제로 입금 안내(스냅샷)·입금자명·입금 확인자/시각 기록이 사라진다.
--
-- 안전 장치(걸리면 예외로 중단되고 아무것도 바뀌지 않는다):
--  1) SQL 3 이 적용돼 있으면 중단(payments 트리거가 bank_transfer 주문을 본다 — SQL 3 을 먼저 롤백).
--  2) pay_method='bank_transfer' 주문이나 deposit_* 값이 들어 있는 주문이 있으면 중단 — 아래 백업을 만들고(영구 보관) 의도한 삭제일 때만 set_config 한 줄의 주석을 풀어 같은 실행에 포함한다.
--     백업: create table public.orders_bank_transfer_backup_20261211 as select id, center_id, profile_id, pay_method, status, amount, deposit_bank_name, deposit_account_number, deposit_account_holder, depositor_name, deposit_guided_at, deposit_confirmed_at, deposit_confirmed_by from public.orders where pay_method = 'bank_transfer' or deposit_bank_name is not null;
--  3) 서버 스위치 테이블(bank_transfer_settings)도 함께 삭제된다 — 롤백 후에는 앱이 bank_transfer 를 보내도 서버가 트리거 없이 그대로 받으므로, 롤백 전에 앱의 화면 스위치(NEXT_PUBLIC_BANK_TRANSFER_ENABLED)가 꺼져 있고 bank_transfer 를 보내는 배포가 없는지 확인한다.
-- 롤백은 SQL 4 → 3 → 2 → 1 순서. 이 파일은 SQL 1 의 테이블을 건드리지 않는다.
-- ============================================================
begin;

-- 계좌이체 주문 기록 삭제를 이해하고 승인한 경우에만 아래 줄의 주석(--)을 제거한다:
-- select set_config('app.confirm_bank_transfer_order_data_loss', 'yes', true);

do $$
declare v_rows bigint := 0;
begin
    if to_regprocedure('public.payments_bank_transfer_breakdown()') is not null then
        raise exception 'SQL 3 이 적용돼 있어요 — SQL 3 을 먼저 롤백한 뒤 실행해 주세요(중단)'; end if;
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'deposit_bank_name') then
        execute 'select count(*) from public.orders where pay_method = ''bank_transfer'' or deposit_bank_name is not null or deposit_account_number is not null or depositor_name is not null or deposit_confirmed_at is not null' into v_rows;
        if v_rows > 0 and coalesce(current_setting('app.confirm_bank_transfer_order_data_loss', true), '') <> 'yes' then
            raise exception '계좌이체 관련 주문 % 건의 입금 안내·입금자명·확인 기록이 삭제돼요(복구 불가). 백업 후 의도한 삭제면 위의 set_config 줄 주석을 풀고 다시 실행해 주세요(중단)', v_rows; end if;
    end if;
end $$;

drop function if exists public.bank_transfer_checkout_available(uuid);
drop function if exists public.bank_transfer_enabled();
drop function if exists public.set_order_depositor_name(uuid, text);
drop trigger if exists orders_bank_transfer_guard on public.orders;
drop trigger if exists orders_bank_transfer_prepare on public.orders;
drop function if exists public.orders_bank_transfer_guard();
drop function if exists public.orders_bank_transfer_prepare();
drop table if exists public.bank_transfer_settings;
alter table public.orders drop column if exists deposit_confirmed_by, drop column if exists deposit_confirmed_at, drop column if exists depositor_name,
    drop column if exists deposit_guided_at, drop column if exists deposit_account_holder, drop column if exists deposit_account_number, drop column if exists deposit_bank_name;
commit;
