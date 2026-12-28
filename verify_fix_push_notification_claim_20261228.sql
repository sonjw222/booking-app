-- 적용 후 확인(읽기 전용). 기대값은 각 쿼리 주석.
begin read only;
-- 컬럼 4개 존재(기대 4)
select count(*) as new_columns from information_schema.columns where table_schema='public' and table_name='notifications'
   and column_name in ('push_claim_token','push_claim_expires_at','push_attempts','push_last_error');
-- 함수 3개 + SECURITY DEFINER(기대 3 / 3)
select count(*) as fn_count, count(*) filter (where p.prosecdef) as definer_count from pg_proc p join pg_namespace s on s.oid=p.pronamespace
 where s.nspname='public' and p.proname in ('claim_push_batch','complete_push_batch','release_push_batch');
-- 실행 권한(기대: service_role t, anon f, authenticated f)
select has_function_privilege('service_role','public.claim_push_batch(integer,integer,integer)','execute') as svc_claim,
       has_function_privilege('anon','public.claim_push_batch(integer,integer,integer)','execute') as anon_claim,
       has_function_privilege('authenticated','public.complete_push_batch(uuid[],uuid)','execute') as auth_complete,
       has_function_privilege('authenticated','public.release_push_batch(uuid[],uuid,text)','execute') as auth_release;
-- 기존 행 불변(기대: 기존 미발송 행의 attempts=0, 점유 없음 — 새 함수 첫 호출 전)
select count(*) filter (where push_attempts <> 0) as touched_rows, count(*) filter (where push_claim_token is not null) as claimed_rows from public.notifications;
-- 새 컬럼 NOT NULL/기본값(기대: push_attempts is_nullable=NO, default 0)
select column_name, is_nullable, column_default from information_schema.columns where table_schema='public' and table_name='notifications' and column_name='push_attempts';
-- 인덱스 사용(읽기 전용 EXPLAIN, 기대: idx_notifications_unpushed 사용)
explain select id from public.notifications where pushed_at is null and push_attempts < 5
   and (push_claim_expires_at is null or push_claim_expires_at < now()) order by created_at limit 200;
rollback;
