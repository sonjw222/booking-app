-- ROLLBACK · add_grant_request_idempotency_20270102
-- 실행 조건: 새 함수에 결함이 확인됐을 때. 함수를 지우면 앱은 자동으로 기존 경로(멱등성 없음, 안내만)로 돌아간다.
-- grant_requests 는 남긴다(처리 이력). 이미 발급된 수강권·매출은 바뀌지 않는다.
begin;
drop function if exists public.manager_grant_product_once(uuid, uuid, uuid, uuid, integer, text, text, timestamptz, uuid, integer, time, text, integer);
drop function if exists public.register_payment_once(uuid, uuid, uuid, jsonb, jsonb);
drop function if exists public._grant_request_claim(uuid, uuid, text, jsonb);
commit;
