-- [롤백] SQL 2 되돌리기. 이미 접수된 bank_transfer 주문이 있으면 스냅샷 컬럼 삭제로 입금 안내 이력이 사라진다 → 먼저 백업 쿼리로 보존.
-- 백업(선택): create table public.orders_bank_transfer_backup_20261211 as select id, center_id, pay_method, status, amount, deposit_bank_name, deposit_account_number, deposit_account_holder, depositor_name, deposit_guided_at, deposit_confirmed_at, deposit_confirmed_by from public.orders where pay_method = 'bank_transfer';
begin;
drop function if exists public.set_order_depositor_name(uuid, text);
drop trigger if exists orders_bank_transfer_guard on public.orders;
drop trigger if exists orders_bank_transfer_prepare on public.orders;
drop function if exists public.orders_bank_transfer_guard();
drop function if exists public.orders_bank_transfer_prepare();
alter table public.orders drop column if exists deposit_confirmed_by, drop column if exists deposit_confirmed_at, drop column if exists depositor_name,
    drop column if exists deposit_guided_at, drop column if exists deposit_account_holder, drop column if exists deposit_account_number, drop column if exists deposit_bank_name;
commit;
