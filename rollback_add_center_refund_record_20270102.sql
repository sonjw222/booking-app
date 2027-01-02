-- ROLLBACK · add_center_refund_record_20270102 · 실행 조건: 적용 후 "환불 기록" 기능에 결함이 있어 더 쓰지 못하게 해야 할 때.
-- 함수만 제거한다. membership_refund_records 는 감사 이력이므로 지우지 않는다(이미 만들어진 환불 매출 행·수강권 상태도 그대로).
begin;
drop function if exists public.center_refund_membership(uuid, int, text);
commit;
