-- ROLLBACK · add_center_refund_record_20270102 v2
-- 실행 조건: 적용 후 결함이 확인되어 "환불 기록"을 더 쓰지 못하게 해야 할 때.
-- 함수·트리거만 제거한다. membership_refund_records 와 이미 만든 환불 매출 행, 'refunded' 수강권, 권한 키는 지우지 않는다:
--  · 실제로 돈이 나간 기록이라 지우면 장부와 현금이 어긋난다.
--  · 기록의 status_before/remaining_before 가 잘못된 건을 건별로 바로잡는 유일한 근거다(sql/correct_center_refund_record_20270102.md).
begin;
drop function if exists public.center_refund_membership(uuid, int, int, int, int, text, uuid, boolean);
drop function if exists public.center_refund_preview(uuid);
drop trigger if exists reservations_block_refunded_membership on public.reservations;
drop function if exists public.reservations_block_refunded_membership();
commit;
