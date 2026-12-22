-- [읽기 전용] SQL 3 적용 후 확인.
select 'trigger_present_enabled' as check_name, exists (select 1 from pg_trigger where tgrelid='public.payments'::regclass and tgname='payments_bank_transfer_breakdown' and tgenabled='O') as ok;
select 'existing_payments_unchanged(트리거는 INSERT 에만 작동 — 계좌이체 주문이 없는 동안 transfer_amount 합계는 0)' as check_name,
       coalesce(sum(transfer_amount),0) as transfer_sum,
       coalesce(sum(transfer_amount),0) = 0 as ok
  from public.payments;
select 'function_not_executable_by_clients' as check_name, not has_function_privilege('authenticated','public.payments_bank_transfer_breakdown()','EXECUTE') as ok;
-- 격리 환경 기능 확인(운영에서는 실행하지 말 것): bank_transfer 테스트 주문을 fulfill_order 한 뒤
--   select transfer_amount, total_amount from public.payments where order_id = '<테스트 주문 id>';   -- transfer_amount = total_amount 여야 함
