-- 롤백: fix_push_notification_claim_20261228.sql (v2) — 함수 4개 + 컬럼 9개 제거.
-- 순서: (1) Edge Function 을 이전(claim 이전) 버전으로 되돌린다 (2) 이 SQL 실행. 반대 순서 금지: 새 Edge 는 RPC 가 없으면 발송을 중단(fail-closed)한다.
-- 조건: 컬럼 삭제는 점유/시도/종료 사유 정보를 잃는다(pushed_at 은 영향 없음). 미발송 행은 그대로 pushed_at is null 이라 구 함수가 다시 집는다.
-- ⚠ 운영 실행은 별도 승인 후 사용자가 직접.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';
drop function if exists public.claim_push_batch(integer, integer, integer, integer, integer);
drop function if exists public.begin_push_attempt(uuid, uuid, integer);
drop function if exists public.complete_push_batch(uuid[], uuid, text);
drop function if exists public.release_push_batch(uuid[], uuid, text, text);
alter table public.notifications
    drop column if exists push_claim_token, drop column if exists push_claim_expires_at, drop column if exists push_attempts,
    drop column if exists push_last_error, drop column if exists push_sending_since, drop column if exists push_prepare_failures,
    drop column if exists push_unknown_results, drop column if exists push_retry_after, drop column if exists push_outcome;
notify pgrst, 'reload schema';
commit;
