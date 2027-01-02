-- ROLLBACK — 조건: 정상 주문이 이 트리거 때문에 거절된다는 보고. 기존 주문 데이터 변경 없음(신규 INSERT 검증만 제거).
begin;
drop trigger if exists orders_validate_selected_size on public.orders;
drop function if exists public.orders_validate_selected_size();
commit;
