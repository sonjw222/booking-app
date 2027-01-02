-- 적용 후 확인(읽기 전용). 기대값은 각 쿼리 주석.
begin read only;
-- 컬럼 9개 존재(기대 9)
select count(*) as new_columns from information_schema.columns where table_schema='public' and table_name='notifications'
   and column_name in ('push_claim_token','push_claim_expires_at','push_attempts','push_last_error','push_sending_since','push_prepare_failures','push_unknown_results','push_retry_after','push_outcome');
-- 함수 4개 + SECURITY DEFINER(기대 4 / 4)
select count(*) as fn_count, count(*) filter (where p.prosecdef) as definer_count from pg_proc p join pg_namespace s on s.oid=p.pronamespace
 where s.nspname='public' and p.proname in ('claim_push_batch','begin_push_attempt','complete_push_batch','release_push_batch');
-- 실행 권한(기대: service_role t, anon f, authenticated f)
select has_function_privilege('service_role','public.claim_push_batch(integer,integer,integer,integer,integer)','execute') as svc_claim,
       has_function_privilege('anon','public.claim_push_batch(integer,integer,integer,integer,integer)','execute') as anon_claim,
       has_function_privilege('anon','public.begin_push_attempt(uuid,uuid,integer)','execute') as anon_begin,
       has_function_privilege('service_role','public.begin_push_attempt(uuid,uuid,integer)','execute') as svc_begin,
       has_function_privilege('authenticated','public.complete_push_batch(uuid[],uuid,text)','execute') as auth_complete,
       has_function_privilege('authenticated','public.release_push_batch(uuid[],uuid,text,text)','execute') as auth_release;
-- 기존 행 불변(기대 0 / 0 / 0 — 새 함수 첫 호출 전)
select count(*) filter (where push_attempts <> 0) as touched_rows, count(*) filter (where push_claim_token is not null) as claimed_rows, count(*) filter (where push_outcome is not null) as outcome_rows from public.notifications;
-- RLS/테이블 권한 불변: anon/authenticated 가 새 컬럼을 직접 읽거나 쓸 수 없어야 한다(기대 f / f)
select has_column_privilege('anon','public.notifications','push_claim_token','select') as anon_sel_token, has_column_privilege('authenticated','public.notifications','push_claim_token','update') as auth_upd_token;
-- 새 컬럼 NOT NULL/기본값(기대: push_attempts is_nullable=NO, default 0)
select column_name, is_nullable, column_default from information_schema.columns where table_schema='public' and table_name='notifications' and column_name='push_attempts';
-- 인덱스 사용(읽기 전용 EXPLAIN, 기대: idx_notifications_unpushed 사용)
explain select id from public.notifications where pushed_at is null and push_attempts < 5
   and (push_claim_expires_at is null or push_claim_expires_at < now()) order by created_at limit 200;
rollback;
