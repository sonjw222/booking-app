# 운영 SQL 승인 패키지 (2027-01-02) — 전문 + 전체 SHA-256

**이 문서의 어떤 SQL 도 이 세션에서 운영에 실행하지 않았다.** 운영(ref `bxntqggkfwnhcczsbqtj`) 조회는 SELECT 만 했다. 실행은 ChatGPT 검토·대표 승인 후, **최초 복구 가능한 운영 백업 확인 후**에만.

각 파일의 원본은 표기한 PR 브랜치에 있다. 아래 전문은 스크립트가 그 파일에서 그대로 복사했고, 해시는 파일 바이트의 SHA-256 전체다(실행 전 `shasum -a 256` 으로 대조).

권장 실행 순서·Edge 배포 순서·롤백 순서·관찰 계획은 `HARDENING_SPRINT_20270102.md` §SQL 참고. 선행 조건: 백업 확인 → push claim 은 **SQL → verify → Edge 배포** 순서.


---

## A. #343 push claim v2 (notifications 컬럼 9개 + RPC 4개)
출처: PR #343 브랜치 fix/push-claim-20261228

| 단계 | 파일 | SHA-256 |
|---|---|---|
| 사전 점검(읽기 전용) | `preflight_fix_push_notification_claim_20261228.sql` | `e2728c2468b253ea209d28220b17be143fd4e2c964749d34ec07e0d44f9ee59a` |
| 적용 | `fix_push_notification_claim_20261228.sql` | `5825cac0ed97b985c1c5c9a098e6460dcb12062f9a3632e254496403852c7aa0` |
| 검증(읽기 전용) | `verify_fix_push_notification_claim_20261228.sql` | `2c6eaeeeb9aa5eec626d55ca060bfc624d7393a009d8696d2f9155f3cf3857a7` |
| 롤백 | `rollback_fix_push_notification_claim_20261228.sql` | `dd72d6cbd3d9cd6db9bfa5c5239261164dc2bc7286324471d1b0f69d9806f617` |

### A-사전 점검(읽기 전용): `preflight_fix_push_notification_claim_20261228.sql`
```sql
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
```

### A-적용: `fix_push_notification_claim_20261228.sql`
```sql
-- ============================================================
-- 푸시 알림(send-web-push) 원자적 선점(claim) + lease + 행별 소유 재검증 (2026-12-28, v2 2027-01-02)  — 제안 파일, 운영 미적용
-- ============================================================
-- 배경: PR #326 보고서 NOTIF-R1/R3/R4. send-web-push는 "pushed_at is null 조회 -> 외부 발송 -> 마지막에 pushed_at 일괄 기록"이라
--   cron(매분)과 5초 타임아웃으로 버려진 이전 실행이 겹치면 같은 알림을 두 실행이 모두 발송할 수 있다.
-- 변경(전부 additive, 기존 행/정책/함수 불변):
--   1) notifications 컬럼 9개(v2): push_claim_token(worker별 점유 식별자), push_claim_expires_at(lease 만료),
--      push_attempts(발송 시도 횟수), push_last_error(마지막 실패 분류 코드 — 토큰/수신자 정보 금지),
--      push_sending_since / push_prepare_failures / push_unknown_results / push_retry_after / push_outcome
--   2) RPC 4개(SECURITY DEFINER, service_role 전용; claim_push_batch / begin_push_attempt / complete_push_batch / release_push_batch):
--      claim_push_batch  — FOR UPDATE SKIP LOCKED 로 원자 점유 후 행 반환(상한 도달 행은 완료 처리)
--      complete_push_batch       — claim_token 이 일치하는 행만 pushed_at 기록(늦게 끝난 worker 무시)
--      release_push_batch        — claim_token 이 일치하는 행의 점유를 풀어 다음 분 재시도
--   3) 새 인덱스는 만들지 않는다: 기존 idx_notifications_unpushed(created_at) WHERE pushed_at IS NULL 이 후보를 created_at 순으로
--      제공하고 lease/attempts 는 그 위 필터로 충분하다(점유 중 행은 배치 상한 이하). EXPLAIN 은 docs/qa/fix-sprint-20261228/push-claim/ 참고.
-- 보장 수준: at-least-once(중복 가능, 유실 최소화). exactly-once 아님 — 외부 발송 성공 후 완료 기록 실패/응답 유실/점유 만료 후 재점유 시
--   일부 기기에 중복 전달 가능. 문서의 비교표 참고.
-- 구 버전 호환: 구 Edge Function 은 새 컬럼/함수를 모르고 기존대로 동작(점유를 존중하지 않으므로 배포 전환 구간엔 중복 가능). 새 Edge Function 은
--   RPC 가 없으면(42883/PGRST202) 기존 방식으로 폴백한다.
-- 롤백: rollback_fix_push_notification_claim_20261228.sql   검증: verify_fix_push_notification_claim_20261228.sql
-- ⚠ Claude Code 세션에서 실행되지 않았다 — 운영 적용은 별도 승인 후 사용자가 직접(Supabase SQL Editor).
-- ============================================================

-- 트랜잭션 + 잠금 대기 상한(2027-01-02 추가): notifications 는 예약/취소 등에서 INSERT 되는 테이블이라, 긴 트랜잭션 뒤에서
-- ALTER TABLE(ACCESS EXCLUSIVE) 이 줄을 서면 그 뒤 INSERT 까지 막힐 수 있다. 3초 안에 잠금을 못 얻으면 전체 실패(롤백) — 재시도하면 된다.
-- 컬럼 추가는 NULL/상수 DEFAULT 라 테이블 재작성이 없다(PG11+ 메타데이터 변경).
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

-- v2 설계 요약 (2027-01-02 보완)
--  · 점유(claim)와 "실제 외부 발송 시도"를 분리한다. push_attempts 는 begin_push_attempt 가 발송 직전에만 올린다(점유/준비 실패로는 올리지 않음).
--  · 행마다 begin_push_attempt 로 "아직 내 점유인가"를 원자적으로 확인하고 lease 를 연장한 뒤에만 외부 발송한다(늦은 worker 의 추가 발송 차단).
--  · 발송 직후 행별로 complete_push_batch 를 호출해 완료를 기록한다(중간에 죽어도 이미 끝난 행은 재발송되지 않는다).
--  · pushed_at 은 기존대로 "큐에서 종료됨" 표식이다(구 Edge 호환). 성공 여부는 push_outcome 으로 구분한다: delivered / nothing_to_send / permanent / expired / attempts_exhausted / prepare_failed_exhausted / unknown_result.
--    pushed_at 을 읽는 코드는 send-web-push 와 부분 인덱스뿐이다(앱 화면·통계·다른 함수 없음, 전수 grep).
--  · 결과 불명(발송 시작 표식 push_sending_since 만 있고 완료/해제가 없는 채 lease 만료)은 1회까지만 재시도하고 이후 종료(unknown_result): 이 경로의 중복 상한 = 2회. 일반(전송 실패/응답 유실 반복) 경로의 상한은 max_attempts(5)이며, 구 Edge 가 동시에 돌거나 알림 행 자체가 중복 생성된 경우는 이 상한 밖이다(exactly-once 아님).
--  · 재시도 백오프: release(retry) 가 push_retry_after 를 1,2,4,8분…(최대 10분)으로 설정. 5회 시도가 약 15분 안에 끝나 30분 재시도 창(pushOutcome.RETRY_WINDOW_MS)과 양립.

alter table public.notifications
    add column if not exists push_claim_token uuid,
    add column if not exists push_claim_expires_at timestamptz,
    add column if not exists push_attempts integer not null default 0,
    add column if not exists push_last_error text,
    add column if not exists push_sending_since timestamptz,
    add column if not exists push_prepare_failures integer not null default 0,
    add column if not exists push_unknown_results integer not null default 0,
    add column if not exists push_retry_after timestamptz,
    add column if not exists push_outcome text;

comment on column public.notifications.push_claim_token is 'send-web-push worker 점유 식별자. begin/complete/release 는 이 값이 일치할 때만 반영된다.';
comment on column public.notifications.push_claim_expires_at is 'lease 만료 시각. 지나면 다른 worker 가 다시 점유할 수 있다.';
comment on column public.notifications.push_attempts is '실제 외부 발송 시도 횟수(begin_push_attempt 가 발송 직전에 증가). 점유/준비 실패로는 증가하지 않는다.';
comment on column public.notifications.push_last_error is '마지막 실패 분류 코드(짧은 코드만, 200자 이내). 토큰/수신자 정보를 넣지 않는다.';
comment on column public.notifications.push_sending_since is '발송 시작 표식. 완료/해제 없이 lease 가 만료되면 "결과 불명"으로 취급한다.';
comment on column public.notifications.push_prepare_failures is '발송 준비 단계(수신자/토큰 조회 등) 실패 횟수. 발송 시도가 아니다.';
comment on column public.notifications.push_unknown_results is '결과 불명(발송 시작 후 기록 없이 lease 만료) 횟수.';
comment on column public.notifications.push_retry_after is '일시 실패 재시도 백오프: 이 시각 전에는 다시 점유하지 않는다.';
comment on column public.notifications.push_outcome is '종료 사유(pushed_at 이 채워진 이유). delivered 만 성공이다.';

-- 점유. 발송 시도 횟수는 올리지 않는다.
create or replace function public.claim_push_batch(
    p_limit integer default 50,
    p_lease_seconds integer default 120,
    p_max_attempts integer default 5,
    p_max_prepare_failures integer default 30,
    p_max_unknown_results integer default 1
) returns table (
    id uuid, recipient_account_id uuid, kind text, title text, body text, link text,
    created_at timestamptz, claim_token uuid, push_attempts integer
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_token uuid := gen_random_uuid();
begin
    if p_limit is null or p_limit < 1 or p_limit > 500 then raise exception 'invalid p_limit'; end if;
    if p_lease_seconds is null or p_lease_seconds < 10 or p_lease_seconds > 900 then raise exception 'invalid p_lease_seconds'; end if;
    if p_max_attempts is null or p_max_attempts < 1 or p_max_attempts > 20 then raise exception 'invalid p_max_attempts'; end if;
    if p_max_prepare_failures is null or p_max_prepare_failures < 1 or p_max_prepare_failures > 1000 then raise exception 'invalid p_max_prepare_failures'; end if;
    if p_max_unknown_results is null or p_max_unknown_results < 0 or p_max_unknown_results > 5 then raise exception 'invalid p_max_unknown_results'; end if;

    -- (1) lease 가 끝났는데 "발송 시작 표식"이 남은 행 = 결과 불명. 횟수를 올리고 표식을 지운다(아래 종료/재시도 판정에 쓰임).
    update public.notifications n
       set push_unknown_results = n.push_unknown_results + 1,
           push_sending_since = null, push_claim_token = null, push_claim_expires_at = null,
           push_last_error = 'unknown_result'
     where n.id in (
        select x.id from public.notifications x
         where x.pushed_at is null and x.push_sending_since is not null
           and x.push_claim_expires_at is not null and x.push_claim_expires_at < now()
         order by x.created_at limit 1000 for update skip locked);

    -- (2) 상한 도달 행은 "성공이 아닌" 사유로 종료한다(pushed_at 은 큐 종료 표식, push_outcome 으로 구분).
    update public.notifications n
       set pushed_at = now(), push_claim_token = null, push_claim_expires_at = null, push_sending_since = null,
           push_outcome = case when n.push_unknown_results > p_max_unknown_results then 'unknown_result'
                               when n.push_attempts >= p_max_attempts then 'attempts_exhausted'
                               else 'prepare_failed_exhausted' end,
           push_last_error = case when n.push_unknown_results > p_max_unknown_results then 'unknown_result'
                                  when n.push_attempts >= p_max_attempts then 'attempts_exhausted'
                                  else 'prepare_failed_exhausted' end
     where n.id in (
        select x.id from public.notifications x
         where x.pushed_at is null
           and (x.push_claim_expires_at is null or x.push_claim_expires_at < now())
           and (x.push_attempts >= p_max_attempts or x.push_unknown_results > p_max_unknown_results or x.push_prepare_failures >= p_max_prepare_failures)
         order by x.created_at limit 1000 for update skip locked);

    return query
    with cand as (
        select x.id from public.notifications x
         where x.pushed_at is null
           and x.push_attempts < p_max_attempts
           and x.push_unknown_results <= p_max_unknown_results
           and x.push_prepare_failures < p_max_prepare_failures
           and (x.push_claim_expires_at is null or x.push_claim_expires_at < now())
           and (x.push_retry_after is null or x.push_retry_after <= now())
         order by x.created_at
         limit p_limit
         for update skip locked
    )
    update public.notifications n
       set push_claim_token = v_token,
           push_claim_expires_at = now() + make_interval(secs => p_lease_seconds)
      from cand
     where n.id = cand.id
    returning n.id, n.recipient_account_id, n.kind, n.title, n.body, n.link, n.created_at, n.push_claim_token, n.push_attempts;
end $$;

-- 발송 직전 호출: 아직 내 점유인 행만 true. 시도 횟수 +1, 발송 시작 표식, lease 연장을 한 문장으로 원자 처리한다.
-- false 면 호출부는 이 행을 발송하지 않는다(다른 worker 가 재점유했거나 이미 종료됨).
create or replace function public.begin_push_attempt(p_id uuid, p_claim_token uuid, p_lease_seconds integer default 120)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_ok boolean;
begin
    if p_lease_seconds is null or p_lease_seconds < 10 or p_lease_seconds > 900 then raise exception 'invalid p_lease_seconds'; end if;
    update public.notifications n
       set push_attempts = n.push_attempts + 1,
           push_sending_since = now(),
           push_claim_expires_at = now() + make_interval(secs => p_lease_seconds)
     where n.id = p_id and n.push_claim_token = p_claim_token and n.pushed_at is null
    returning true into v_ok;
    return coalesce(v_ok, false);
end $$;

-- 완료: 토큰이 일치하는 행만 종료 기록. p_outcome 은 허용 목록만(delivered 만 성공).
create or replace function public.complete_push_batch(p_ids uuid[], p_claim_token uuid, p_outcome text default 'delivered')
returns uuid[]
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_done uuid[];
begin
    if p_outcome is null or p_outcome not in ('delivered','nothing_to_send','permanent','expired') then raise exception 'invalid p_outcome'; end if;
    with u as (
        update public.notifications n
           set pushed_at = now(), push_outcome = p_outcome, push_last_error = null,
               push_claim_token = null, push_claim_expires_at = null, push_sending_since = null
         where n.id = any (p_ids) and n.push_claim_token = p_claim_token and n.pushed_at is null
        returning n.id
    )
    select coalesce(array_agg(u.id), '{}') into v_done from u;
    return v_done;
end $$;

-- 해제: p_kind = 'unstarted'(발송 안 함: 마감/소유 상실 — 카운터 불변) | 'prepare_failed'(준비 실패 +1) | 'retry'(발송 후 일시 실패: 백오프).
create or replace function public.release_push_batch(p_ids uuid[], p_claim_token uuid, p_error text default null, p_kind text default 'retry')
returns uuid[]
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_rel uuid[];
begin
    if p_kind is null or p_kind not in ('unstarted','prepare_failed','retry') then raise exception 'invalid p_kind'; end if;
    with u as (
        update public.notifications n
           set push_claim_token = null, push_claim_expires_at = null, push_sending_since = null,
               push_prepare_failures = n.push_prepare_failures + case when p_kind = 'prepare_failed' then 1 else 0 end,
               push_retry_after = case when p_kind = 'retry'
                   then now() + make_interval(secs => least(600, 60 * power(2, greatest(n.push_attempts - 1, 0))::int)) else n.push_retry_after end,
               push_last_error = left(coalesce(p_error, n.push_last_error), 200)
         where n.id = any (p_ids) and n.push_claim_token = p_claim_token and n.pushed_at is null
        returning n.id
    )
    select coalesce(array_agg(u.id), '{}') into v_rel from u;
    return v_rel;
end $$;

revoke all on function public.claim_push_batch(integer, integer, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.begin_push_attempt(uuid, uuid, integer) from public, anon, authenticated;
revoke all on function public.complete_push_batch(uuid[], uuid, text) from public, anon, authenticated;
revoke all on function public.release_push_batch(uuid[], uuid, text, text) from public, anon, authenticated;
grant execute on function public.claim_push_batch(integer, integer, integer, integer, integer) to service_role;
grant execute on function public.begin_push_attempt(uuid, uuid, integer) to service_role;
grant execute on function public.complete_push_batch(uuid[], uuid, text) to service_role;
grant execute on function public.release_push_batch(uuid[], uuid, text, text) to service_role;

-- PostgREST 스키마 캐시 즉시 갱신(새 Edge 가 "함수 없음"으로 오인하지 않게)
notify pgrst, 'reload schema';

commit;
```

### A-검증(읽기 전용): `verify_fix_push_notification_claim_20261228.sql`
```sql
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
```

### A-롤백: `rollback_fix_push_notification_claim_20261228.sql`
```sql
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
```

---

## B. #352 payments.order_id 부분 유니크 인덱스
출처: PR #352 브랜치 sql/payments-order-unique-20270102

| 단계 | 파일 | SHA-256 |
|---|---|---|
| 사전 점검(읽기 전용) | `preflight_payments_order_new_paid_unique_20270102.sql` | `0ef6c3fa112d70a1b87a13f3300cc465c01a5e240c8bb392afc02ea88552c103` |
| 적용(단일 트랜잭션, 기본안) | `fix_payments_order_new_paid_unique_20270102.sql` | `f38a226a02e4c5c5a4069b2cd97e11045d9e7a35690023624649bb72807ad30d` |
| 검증(읽기 전용) | `verify_payments_order_new_paid_unique_20270102.sql` | `2dfeb5155b5e8b25f0c149e57338dd5b802fff65b916efd8f29466bebe8feee3` |
| 롤백 | `rollback_payments_order_new_paid_unique_20270102.sql` | `5725a818664caf0702b043fe3bbd9ca931bdb523cff6efc0c6888db4029cc465` |

### B-사전 점검(읽기 전용): `preflight_payments_order_new_paid_unique_20270102.sql`
```sql
-- PRECHECK (읽기 전용) — uq_payments_order_new_paid 적용 전. 실제 적용 직전에 반드시 다시 실행한다.
-- 운영 프로젝트 ref 를 확인한 연결에서만 실행(행 개수로 운영 여부를 판정하지 않는다).
begin read only;
-- P1) 중복 그룹(기대 0). 0 이 아니면 적용 금지 — 자동 삭제하지 말고 별도 승인.
select count(*) as dup_groups from (
  select order_id from public.payments
   where order_id is not null and sale_type = 'new' and status = 'paid'
   group by order_id having count(*) > 1) d;
-- P2) 같은 정의/이름의 기존 인덱스(정의까지 본다: 이름만 같다고 올바른 정의가 아니다). 기대: 0행, 또는 1행이며 WHERE 절이 아래와 정확히 같음
select i.indexname, i.indexdef, x.indisunique, x.indisvalid, x.indisready
  from pg_indexes i
  join pg_class c on c.relname = i.indexname
  join pg_namespace n on n.oid = c.relnamespace and n.nspname = i.schemaname
  join pg_index x on x.indexrelid = c.oid
 where i.schemaname = 'public' and i.tablename = 'payments'
   and (i.indexname = 'uq_payments_order_new_paid' or (x.indisunique and i.indexdef ilike '%(order_id)%'));
-- P3) 기대 정의(참고): CREATE UNIQUE INDEX uq_payments_order_new_paid ON public.payments USING btree (order_id) WHERE ((order_id IS NOT NULL) AND (sale_type = 'new'::text) AND (status = 'paid'::text))
-- P4) 규모(인덱스 생성 시간/잠금 가늠)와 status/sale_type 분포
select count(*) as payments_rows, pg_size_pretty(pg_total_relation_size('public.payments')) as total_size from public.payments;
select sale_type, status, count(*) filter (where order_id is not null) as with_order, count(*) as total from public.payments group by 1,2 order by 1,2;
-- P5) 한 주문에 새 결제 외 행이 있는 패턴(환불/서비스 등은 부분 조건 밖이라 영향 없음 — 참고 집계)
select count(*) as orders_with_multiple_payment_rows from (
  select order_id from public.payments where order_id is not null group by order_id having count(*) > 1) d;
-- P6) 최근 1시간 신규 주문 결제 유입(적용 중 신규 중복 가능성 가늠)
select count(*) as new_paid_last_hour from public.payments where sale_type='new' and status='paid' and paid_at > now() - interval '1 hour';
rollback;
```

### B-적용(단일 트랜잭션, 기본안): `fix_payments_order_new_paid_unique_20270102.sql`
```sql
-- 적용(기본) — 같은 주문(order_id)에 신규 매출 결제(sale_type='new', status='paid')가 2건 이상 생기지 않게 DB 가 막는다(방어 심층화). 제안·운영 미적용.
-- 단일 트랜잭션. 운영 규모(2027-01-02 조회: payments 20행, 696 kB)에서 일반 CREATE UNIQUE INDEX 는 밀리초 단위이고 실패 시 INVALID 잔해 없이 전체 롤백된다.
-- 잠금: 생성 중 payments 쓰기가 잠시 대기(SHARE 잠금). lock_timeout 3s — 긴 트랜잭션 뒤에 줄서서 다른 쓰기를 막지 않도록, 못 얻으면 실패(재시도).
-- 데이터는 절대 삭제·병합·수정하지 않는다. 중복이 있으면 그룹 수만 알리고 중단한다.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

do $$
declare v_def text; v_dups int;
begin
  if to_regclass('public.payments') is null then raise exception '중단: public.payments 없음'; end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='payments' and column_name='order_id' and data_type='uuid')
     or not exists (select 1 from information_schema.columns where table_schema='public' and table_name='payments' and column_name='sale_type')
     or not exists (select 1 from information_schema.columns where table_schema='public' and table_name='payments' and column_name='status') then
    raise exception '중단(드리프트): payments.order_id(uuid)/sale_type/status 정의가 기대와 다름';
  end if;
  -- 같은 이름의 기존 인덱스가 있으면 정의가 정확히 같을 때만 통과(이름만 보고 판단하지 않는다), 유효하지 않으면 중단
  select pg_get_indexdef(c.oid) into v_def from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='uq_payments_order_new_paid';
  if v_def is not null then
    if v_def <> 'CREATE UNIQUE INDEX uq_payments_order_new_paid ON public.payments USING btree (order_id) WHERE ((order_id IS NOT NULL) AND (sale_type = ''new''::text) AND (status = ''paid''::text))' then
      raise exception '중단(드리프트): 같은 이름의 인덱스가 다른 정의로 이미 있음 — %', v_def;
    end if;
    if exists (select 1 from pg_index x join pg_class c on c.oid=x.indexrelid where c.relname='uq_payments_order_new_paid' and not x.indisvalid) then
      raise exception '중단: 같은 이름의 INVALID 인덱스 잔해가 있음 — rollback 파일로 제거 후 재시도';
    end if;
  end if;
  -- 중복 그룹이 있으면 자동 정리하지 않고 중단(원인 분석 후 사람이 결정)
  select count(*) into v_dups from (select order_id from public.payments where order_id is not null and sale_type='new' and status='paid' group by order_id having count(*)>1) d;
  if v_dups > 0 then raise exception '중단: 같은 주문에 new/paid 결제가 2건 이상인 그룹 %개 — 삭제/병합하지 말고 원인 분석(preflight P1)', v_dups; end if;
end $$;

create unique index if not exists uq_payments_order_new_paid
  on public.payments (order_id)
  where order_id is not null and sale_type = 'new' and status = 'paid';

-- 같은 트랜잭션 사후 검증: 실패하면 전체 롤백
do $$
begin
  if not exists (select 1 from pg_index x join pg_class c on c.oid=x.indexrelid where c.relname='uq_payments_order_new_paid' and x.indisunique and x.indisvalid and x.indisready) then
    raise exception '검증 실패: uq_payments_order_new_paid 가 유효한 유니크 인덱스가 아님';
  end if;
end $$;
commit;
```

### B-검증(읽기 전용): `verify_payments_order_new_paid_unique_20270102.sql`
```sql
-- VERIFY (읽기 전용) — 적용 후
begin read only;
-- V1) 정의 확인(기대 1행, WHERE 절이 preflight P3 와 같음)
select indexdef from pg_indexes where schemaname='public' and indexname='uq_payments_order_new_paid';
-- V2) 유효성(기대 indisunique=t, indisvalid=t, indisready=t). indisvalid=f 면 생성 실패 잔해 → rollback 파일로 제거 후 재시도
select x.indisunique, x.indisvalid, x.indisready
  from pg_index x join pg_class c on c.oid = x.indexrelid where c.relname = 'uq_payments_order_new_paid';
-- V3) 중복 그룹(기대 0)
select count(*) as dup_groups from (select order_id from public.payments where order_id is not null and sale_type='new' and status='paid' group by order_id having count(*)>1) d;
-- V4) 기존 정상 흐름 영향 없음 확인: 직전 1시간 신규 결제 건수가 0 이 아니면 그 기간 정상 INSERT 가 계속 들어온 것(적용 후 앱 주문 결제 1건을 관찰)
select count(*) as new_paid_last_hour from public.payments where sale_type='new' and status='paid' and paid_at > now() - interval '1 hour';
rollback;
```

### B-롤백: `rollback_payments_order_new_paid_unique_20270102.sql`
```sql
-- ROLLBACK(기본) — 조건: 정상 결제 흐름이 이 인덱스 때문에 23505 로 거절된다는 보고. 데이터 영향 없음(인덱스만 제거).
begin;
set local lock_timeout = '3s';
drop index if exists public.uq_payments_order_new_paid;
commit;
```

---

## C. #353 orders.selected_size 서버 검증 v2
출처: PR #353 브랜치 sql/selected-size-20270102

| 단계 | 파일 | SHA-256 |
|---|---|---|
| 사전 점검(읽기 전용) | `preflight_add_orders_selected_size_validation_20270102.sql` | `48da56a9b179d44aa8574a4fa8bd7547357e63e1bd3324b7aa5a2568f7eee402` |
| 적용 | `add_orders_selected_size_validation_20270102.sql` | `8bd7c73935aac53b0b6b234c2214a831c297cc9300a80acf71d2d61238da98d1` |
| 검증(읽기 전용) | `verify_add_orders_selected_size_validation_20270102.sql` | `3db4920a8833ca5629a1a880ec49bb558402218388bd3a8deae639b0ac8c7f41` |
| 롤백 | `rollback_add_orders_selected_size_validation_20270102.sql` | `85243f173a2c2433f741263375e21f948a4adbb0d6123316f70ff2664c5ae901` |

### C-사전 점검(읽기 전용): `preflight_add_orders_selected_size_validation_20270102.sql`
```sql
-- PRECHECK (읽기 전용, 적용 직전 재실행). 운영 project ref 를 확인한 연결에서만.
begin read only;
-- P1) 이미 적용됐는지(기대: 트리거 0, 함수 0) — 운영은 2027-01-02 기준 미적용으로 전달받음
select (select count(*) from pg_trigger where tgname='orders_validate_selected_size' and not tgisinternal) as trg,
       (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='orders_validate_selected_size') as fn;
-- P2) 선행 객체(기대 1/1/1)
select (select count(*) from information_schema.columns where table_schema='public' and table_name='products' and column_name='sizes') as products_sizes,
       (select count(*) from information_schema.columns where table_schema='public' and table_name='orders' and column_name='selected_size') as orders_selected_size,
       (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='create_order_secure') as create_order_secure;
-- P2b) 드리프트 가드와 같은 조건(기대 t). f 이면 create_order_secure 가 2027-01-02 운영 조회 시점과 다르니 적용 전 검토
select exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='create_order_secure' and md5(p.prosrc)='3abc04d97fca19a803f054587b68526c') as create_order_secure_matches_2027_01_02;
-- P3) 기존 orders 트리거 목록(이름만) — 새 트리거와 BEFORE INSERT 순서 확인용(알파벳 순 실행: ..._snapshot → ..._validate)
select tgname from pg_trigger where tgrelid='public.orders'::regclass and not tgisinternal order by tgname;
-- P4) products.sizes 의 NULL/공백 원소 보유 상품 수(이전 제안의 우회 결함이 실제 데이터에서 발현 가능했는지)
select count(*) as products_with_blank_or_null_size_elems from public.products p
 where exists (select 1 from unnest(coalesce(p.sizes,'{}')) s where nullif(btrim(coalesce(s,'')),'') is null) and cardinality(p.sizes) > 0;
-- P5) 최근 90일 주문 중 새 규칙으로 거절될 건수(기대 0; 0 이 아니면 어떤 경로가 어긋난 주문을 만들었는지 먼저 확인)
with v as (
  select o.id, nullif(btrim(coalesce(o.selected_size,'')),'') as sz,
         (select coalesce(array_agg(btrim(s)), '{}') from unnest(coalesce(p.sizes,'{}')) s where nullif(btrim(coalesce(s,'')),'') is not null) as valid
    from public.orders o join public.products p on p.id = o.product_id
   where o.created_at > now() - interval '90 days')
select count(*) filter (where cardinality(valid) > 0 and sz is null) as size_required_but_missing,
       count(*) filter (where cardinality(valid) > 0 and sz is not null and not (sz = any(valid))) as size_not_in_product,
       count(*) filter (where cardinality(valid) = 0 and sz is not null) as size_on_sizeless_product,
       count(*) as total_checked
  from v;
-- P6) 저장된 값에 앞뒤 공백이 있는 기존 주문 수(참고: 기존 행은 수정하지 않음)
select count(*) as orders_with_untrimmed_size from public.orders where selected_size is not null and selected_size <> btrim(selected_size);
rollback;
```

### C-적용: `add_orders_selected_size_validation_20270102.sql`
```sql
-- ============================================================
-- 주문 생성 시 "선택 사이즈" 서버 검증 v2 (2027-01-02) — 제안(PROPOSED)·운영/공유 DEV 미실행.
-- 이전 제안(add_orders_selected_size_validation_20261109_proposed.sql)은 **재실행하지 않는다**(아래 결함 2개를 고친 새 파일).
--   결함 1) products.sizes 배열에 NULL 원소가 있으면 `v = any(sizes)` 가 NULL 이 되어 `not (...)` 검사가 통과 — 잘못된 사이즈가 우회됨.
--   결함 2) 검증은 trim 값으로 하고 저장은 원본(앞뒤 공백 포함)이라 ' M ' 이 그대로 주문/수강권에 들어감.
-- 동작(BEFORE INSERT ON orders, 새 함수 1개 + 새 트리거 1개; 기존 행·정책·다른 트리거 불변):
--   유효 사이즈 목록 = products.sizes 에서 NULL/공백-only 원소를 제외하고 trim 한 값.
--   목록이 비어 있지 않으면 selected_size(trim) 는 필수이고 목록 중 하나(정확히 일치)여야 한다. 목록이 비면 selected_size 는 NULL/공백이어야 한다.
--   통과 시 NEW.selected_size 를 trim 값(빈 값이면 NULL)으로 정규화한다.
--   서버 함수 create_order_secure(auth.uid 있음)와 클라이언트 직접 INSERT 모두 적용. auth.uid 가 없는 service_role/cron 경로도 같은 규칙(형제 트리거 orders_require_schedule_selection 과 동일하게 게이트 없음).
--   상품 행을 FOR SHARE 로 읽어, 주문 INSERT 트랜잭션이 끝나기 전에 같은 상품의 sizes 가 바뀌는 경합(검증~삽입 사이)을 막는다(상품 수정이 주문 INSERT 1건 시간만큼 대기).
-- 적용 전: preflight_add_orders_selected_size_validation_20270102.sql (기존 주문 중 어긋난 건수 — 기존 행은 건드리지 않음)
-- 확인: verify_add_orders_selected_size_validation_20270102.sql / 되돌리기: rollback_add_orders_selected_size_validation_20270102.sql
-- ⚠ Claude Code 세션에서 운영/공유 DEV 에 실행되지 않았다.
-- ============================================================
BEGIN;

do $$
begin
  if to_regclass('public.orders') is null or to_regclass('public.products') is null then
    raise exception '주문 사이즈 검증: orders/products 테이블이 없습니다 — 중단';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='products' and column_name='sizes' and data_type='ARRAY') then
    raise exception '주문 사이즈 검증: products.sizes(text[]) 가 없습니다 — 중단';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='orders' and column_name='selected_size' and data_type='text') then
    raise exception '주문 사이즈 검증: orders.selected_size(text) 가 없습니다 — 중단';
  end if;
  -- 드리프트 가드: 2027-01-02 운영 읽기 전용 조회 기준. 서버 경로 create_order_secure 본문(md5)이 달라졌으면 중단하고 검토한다.
  -- (이 SQL 은 그 함수를 수정하지 않지만, 트리거가 '선택 사이즈를 그대로 INSERT 하는' 현재 동작을 전제로 한다.)
  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname='public' and p.proname='create_order_secure'
       and pg_get_function_identity_arguments(p.oid) = 'p_product_id uuid, p_pay_method text, p_selected_size text, p_point_used integer, p_auto_book boolean, p_provider text'
       and md5(p.prosrc) = '3abc04d97fca19a803f054587b68526c') then
    raise exception '중단(드리프트): create_order_secure 정의가 2027-01-02 운영 조회 시점과 다릅니다 — 검토 후 진행';
  end if;
end $$;

create or replace function public.orders_validate_selected_size()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_sizes text[];
  v_valid text[];
  v_size  text := nullif(btrim(coalesce(new.selected_size, '')), '');
begin
  if new.product_id is null then
    new.selected_size := v_size;
    if v_size is not null then raise exception '이 상품은 사이즈를 선택할 수 없어요'; end if;
    return new;
  end if;
  select p.sizes into v_sizes from public.products p where p.id = new.product_id for share;
  if not found then
    return new;                                 -- 없는 상품은 FK/다른 트리거가 처리
  end if;
  -- NULL/공백 원소를 제거하고 trim: NULL 이 섞여도 비교가 NULL 이 되지 않는다.
  select coalesce(array_agg(btrim(s)), '{}') into v_valid
    from unnest(coalesce(v_sizes, '{}')) as s
   where nullif(btrim(coalesce(s, '')), '') is not null;

  if cardinality(v_valid) > 0 then
    if v_size is null then
      raise exception '사이즈를 선택해주세요';
    end if;
    if not exists (select 1 from unnest(v_valid) as s where s = v_size) then   -- exists 는 NULL 3값 논리를 타지 않는다
      raise exception '선택할 수 없는 사이즈예요(%)', left(v_size, 40);
    end if;
  elsif v_size is not null then
    raise exception '이 상품은 사이즈를 선택할 수 없어요';
  end if;
  new.selected_size := v_size;                  -- 정규화(trim, 빈 값 → NULL)
  return new;
end;
$$;
revoke all on function public.orders_validate_selected_size() from public, anon, authenticated;

drop trigger if exists orders_validate_selected_size on public.orders;
create trigger orders_validate_selected_size
  before insert on public.orders
  for each row execute function public.orders_validate_selected_size();

COMMIT;
```

### C-검증(읽기 전용): `verify_add_orders_selected_size_validation_20270102.sql`
```sql
-- VERIFY (읽기 전용) — 적용 후
begin read only;
select count(*) as trg_count, bool_or(tgenabled = 'O') as enabled from pg_trigger where tgname='orders_validate_selected_size' and tgrelid='public.orders'::regclass and not tgisinternal;   -- 1 / t
select p.prosecdef as security_definer, p.proconfig as config from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='orders_validate_selected_size';   -- t / {search_path=public, pg_temp}
select has_function_privilege('anon','public.orders_validate_selected_size()','execute') as anon_exec, has_function_privilege('authenticated','public.orders_validate_selected_size()','execute') as auth_exec;   -- f / f
select tgname from pg_trigger where tgrelid='public.orders'::regclass and not tgisinternal order by tgname;   -- preflight P3 + orders_validate_selected_size
-- 기능 확인(쓰기 없음 — 실제 INSERT 시험은 격리 DB 에서만 했다): 앱에서 사이즈 상품 주문 1건이 정상 생성되는지 관찰.
rollback;
```

### C-롤백: `rollback_add_orders_selected_size_validation_20270102.sql`
```sql
-- ROLLBACK — 조건: 정상 주문이 이 트리거 때문에 거절된다는 보고. 기존 주문 데이터 변경 없음(신규 INSERT 검증만 제거).
begin;
drop trigger if exists orders_validate_selected_size on public.orders;
drop function if exists public.orders_validate_selected_size();
commit;
```
