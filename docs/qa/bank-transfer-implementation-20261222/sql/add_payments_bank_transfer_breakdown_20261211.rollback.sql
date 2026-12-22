-- [롤백] SQL 3 되돌리기 — 이후 발급되는 계좌이체 주문의 분류 금액이 0 으로 기록되므로, 이미 만들어진 행은 그대로 남는다(필요하면 아래 보정 쿼리로 수동 정정).
begin;
drop trigger if exists payments_bank_transfer_breakdown on public.payments;
drop function if exists public.payments_bank_transfer_breakdown();
commit;
-- 이미 기록된 계좌이체 행을 되돌리려면(선택, 분류만 0 으로):
--   update public.payments p set transfer_amount = 0 from public.orders o where o.id = p.order_id and o.pay_method = 'bank_transfer';
