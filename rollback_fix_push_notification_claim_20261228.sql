-- 롤백: fix_push_notification_claim_20261228.sql  — 함수 3개 + 컬럼 4개 제거.
-- 순서: (1) Edge Function 을 이전 버전으로 되돌린다(또는 새 함수의 RPC 폴백에 맡긴다) (2) 이 SQL 실행.
-- 조건: 컬럼 삭제는 점유 상태/시도 횟수/오류 코드 정보를 잃는다(pushed_at 은 영향 없음). 미발송 행은 그대로 pushed_at is null 이라 구 함수가 다시 집는다.
-- ⚠ 운영 실행은 별도 승인 후 사용자가 직접.
drop function if exists public.claim_push_batch(integer, integer, integer);
drop function if exists public.complete_push_batch(uuid[], uuid);
drop function if exists public.release_push_batch(uuid[], uuid, text);
alter table public.notifications
    drop column if exists push_claim_token,
    drop column if exists push_claim_expires_at,
    drop column if exists push_attempts,
    drop column if exists push_last_error;
