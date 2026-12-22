-- ============================================================
-- [초안·미적용] SQL 3/4 — 계좌이체 주문 발급 시 매출 원장(payments)의 결제수단 분류를 transfer_amount 로 기록
--
-- 배경: fulfill_order(운영 현재 정의)는 payments 를 만들 때 pay_method 로 카드/계좌이체/직접결제 금액을 나눈다 —
--   card/kakao/toss → card_amount, 'transfer' → transfer_amount, 'direct' → direct_amount, 그 외 값(bank_transfer 포함)은 전부 0 이라
--   total_amount 만 있고 분류 금액이 0 인 행이 생겨 매출 분류(byMethod)에서 계좌이체 금액이 누락된다.
-- 선택한 방식: fulfill_order(여러 번 제자리 패치된 복잡한 함수)를 건드리지 않고, payments BEFORE INSERT 트리거 하나로 보정한다.
--   대상: order_id 가 bank_transfer 주문이고, 분류 금액이 모두 0 이며 total_amount > 0 인 INSERT 만. 환불(음수)·기존 행·다른 결제수단은 영향 없음.
-- 선행: SQL 2 불필요(orders.pay_method 만 읽음) — 다만 bank_transfer 주문은 SQL 1·2 이후에만 생긴다. 여러 번 실행해도 안전.
-- ============================================================
begin;
do $$
begin
    if to_regclass('public.payments') is null then raise exception 'payments 없음 — 중단'; end if;
    if (select count(*) from information_schema.columns where table_schema='public' and table_name='payments'
          and column_name in ('order_id','card_amount','cash_amount','transfer_amount','point_amount','direct_amount','total_amount','unpaid_amount')) <> 8 then
        raise exception 'payments 컬럼이 예상과 달라요 — 중단'; end if;
end $$;

create or replace function public.payments_bank_transfer_breakdown()
returns trigger language plpgsql security definer set search_path = public as $$
begin
    if new.order_id is not null and coalesce(new.total_amount, 0) > 0
       and coalesce(new.card_amount, 0) = 0 and coalesce(new.cash_amount, 0) = 0 and coalesce(new.transfer_amount, 0) = 0
       and coalesce(new.point_amount, 0) = 0 and coalesce(new.direct_amount, 0) = 0
       and exists (select 1 from public.orders o where o.id = new.order_id and o.pay_method = 'bank_transfer') then
        new.transfer_amount := new.total_amount - coalesce(new.unpaid_amount, 0);
    end if;
    return new;
end;
$$;
revoke all on function public.payments_bank_transfer_breakdown() from public, anon, authenticated;
drop trigger if exists payments_bank_transfer_breakdown on public.payments;
create trigger payments_bank_transfer_breakdown before insert on public.payments for each row execute function public.payments_bank_transfer_breakdown();
commit;
