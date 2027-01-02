-- 적용 전 확인(읽기 전용, 집계만 — 개인정보/토큰 조회 없음). begin read only 로 감싸 실행.
begin read only;
-- 1) 선행 객체: notifications.pushed_at, 기존 미발송 인덱스
select (select count(*) from information_schema.columns where table_schema='public' and table_name='notifications' and column_name='pushed_at') as has_pushed_at,
       (select count(*) from pg_indexes where schemaname='public' and indexname='idx_notifications_unpushed') as has_unpushed_index;
-- 2) 이미 새 컬럼/함수가 있는지(재실행 안전성 확인) — 기대값 0 / 0
select (select count(*) from information_schema.columns where table_schema='public' and table_name='notifications'
          and column_name in ('push_claim_token','push_claim_expires_at','push_attempts','push_last_error','push_sending_since','push_prepare_failures','push_unknown_results','push_retry_after','push_outcome')) as existing_new_columns,
       (select count(*) from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public'
          and p.proname in ('claim_push_batch','begin_push_attempt','complete_push_batch','release_push_batch')) as existing_new_functions;
-- 3) 현재 적체/규모(락 영향 가늠)
select count(*) filter (where pushed_at is null) as pending_unpushed,
       count(*) filter (where pushed_at is null and created_at < now() - interval '30 minutes') as pending_older_than_30m,
       count(*) as total_rows
  from public.notifications;
-- 4) 같은 계정·같은 제목의 미발송 중복 행(R8 — 생성 단계 중복 후보) 건수만
select count(*) as duplicate_pending_groups from (
  select recipient_account_id, kind, title, link from public.notifications where pushed_at is null
  group by 1,2,3,4 having count(*) > 1) d;
-- 5) 최근 cron 호출 중복 후보: pg_cron 활성 여부(건수만)
select count(*) as web_push_cron_jobs from cron.job where jobname = 'dispatch-web-push';
rollback;

-- 6) notifications 규모/RLS 상태(락·컬럼 추가 영향 가늠; 기본값 있는 NOT NULL int 추가는 PG11+ 메타데이터 변경)
begin read only;
select c.relrowsecurity as rls_enabled, c.reltuples::bigint as approx_rows, pg_size_pretty(pg_total_relation_size(c.oid)) as total_size from pg_class c where c.oid = 'public.notifications'::regclass;
select current_setting('server_version') as pg_version;
rollback;
