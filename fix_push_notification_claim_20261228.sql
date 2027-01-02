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
