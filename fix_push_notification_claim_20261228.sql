-- ============================================================
-- 푸시 알림(send-web-push) 원자적 선점(claim) + lease + 재시도 상한 (2026-12-28)  — 제안 파일, 운영 미적용
-- ============================================================
-- 배경: PR #326 보고서 NOTIF-R1/R3/R4. send-web-push는 "pushed_at is null 조회 -> 외부 발송 -> 마지막에 pushed_at 일괄 기록"이라
--   cron(매분)과 5초 타임아웃으로 버려진 이전 실행이 겹치면 같은 알림을 두 실행이 모두 발송할 수 있다.
-- 변경(전부 additive, 기존 행/정책/함수 불변):
--   1) notifications 컬럼 4개: push_claim_token(worker별 점유 식별자), push_claim_expires_at(lease 만료),
--      push_attempts(점유 시도 횟수), push_last_error(마지막 실패 분류 코드 — 토큰/수신자 정보 금지)
--   2) RPC 3개(SECURITY DEFINER, service_role 전용):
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

alter table public.notifications
    add column if not exists push_claim_token uuid,
    add column if not exists push_claim_expires_at timestamptz,
    add column if not exists push_attempts integer not null default 0,
    add column if not exists push_last_error text;

comment on column public.notifications.push_claim_token is 'send-web-push worker 점유 식별자. complete/release 는 이 값이 일치할 때만 반영된다.';
comment on column public.notifications.push_claim_expires_at is 'lease 만료 시각. 이 시각이 지나면 다른 worker 가 다시 점유할 수 있다(중단된 worker 회수).';
comment on column public.notifications.push_attempts is '점유(발송 시도) 횟수. 상한 도달 시 포기(완료 처리).';
comment on column public.notifications.push_last_error is '마지막 실패 분류 코드(짧은 코드만, 200자 이내). 토큰/수신자 정보를 넣지 않는다.';

-- 점유: 후보 선택과 갱신이 한 문장이라 두 worker 가 같은 행을 가질 수 없다(SKIP LOCKED 로 대기 없이 서로 다른 행).
create or replace function public.claim_push_batch(
    p_limit integer default 200,
    p_lease_seconds integer default 300,
    p_max_attempts integer default 5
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
    if p_limit is null or p_limit < 1 or p_limit > 1000 then raise exception 'invalid p_limit'; end if;
    if p_lease_seconds is null or p_lease_seconds < 10 or p_lease_seconds > 3600 then raise exception 'invalid p_lease_seconds'; end if;
    if p_max_attempts is null or p_max_attempts < 1 or p_max_attempts > 20 then raise exception 'invalid p_max_attempts'; end if;

    -- 시도 상한에 도달했고 lease 도 끝난 행은 포기(완료 처리) — 무한 재시도/인덱스 적체 방지.
    update public.notifications n
       set pushed_at = now(), push_last_error = 'attempts_exhausted',
           push_claim_token = null, push_claim_expires_at = null
     where n.id in (
        select x.id from public.notifications x
         where x.pushed_at is null and x.push_attempts >= p_max_attempts
           and (x.push_claim_expires_at is null or x.push_claim_expires_at < now())
         order by x.created_at
         limit 1000
         for update skip locked
     );

    return query
    with cand as (
        select x.id from public.notifications x
         where x.pushed_at is null
           and x.push_attempts < p_max_attempts
           and (x.push_claim_expires_at is null or x.push_claim_expires_at < now())
         order by x.created_at
         limit p_limit
         for update skip locked
    )
    update public.notifications n
       set push_claim_token = v_token,
           push_claim_expires_at = now() + make_interval(secs => p_lease_seconds),
           push_attempts = n.push_attempts + 1
      from cand
     where n.id = cand.id
    returning n.id, n.recipient_account_id, n.kind, n.title, n.body, n.link, n.created_at, n.push_claim_token, n.push_attempts;
end $$;

-- 완료: claim_token 이 일치하는 행만 pushed_at 기록. 다른 worker 가 재점유했으면(토큰 불일치) 무시되고 반환 목록에서 빠진다.
-- lease 가 만료됐어도 아직 아무도 재점유하지 않았다면 토큰이 남아 있어 정상 완료된다(불필요한 재발송 방지).
create or replace function public.complete_push_batch(p_ids uuid[], p_claim_token uuid)
returns uuid[]
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_done uuid[];
begin
    with u as (
        update public.notifications n
           set pushed_at = now(), push_last_error = null,
               push_claim_token = null, push_claim_expires_at = null
         where n.id = any (p_ids) and n.push_claim_token = p_claim_token and n.pushed_at is null
        returning n.id
    )
    select coalesce(array_agg(u.id), '{}') into v_done from u;
    return v_done;
end $$;

-- 해제: 재시도 대상의 점유를 풀어 다음 분 cron 이 바로 다시 집게 한다(attempts 는 유지 — 상한 계산). 토큰 불일치 행은 건드리지 않는다.
create or replace function public.release_push_batch(p_ids uuid[], p_claim_token uuid, p_error text default null)
returns uuid[]
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_rel uuid[];
begin
    with u as (
        update public.notifications n
           set push_claim_token = null, push_claim_expires_at = null,
               push_last_error = left(coalesce(p_error, n.push_last_error), 200)
         where n.id = any (p_ids) and n.push_claim_token = p_claim_token and n.pushed_at is null
        returning n.id
    )
    select coalesce(array_agg(u.id), '{}') into v_rel from u;
    return v_rel;
end $$;

-- 권한: service_role 만 실행(anon/authenticated/PUBLIC 차단). 함수는 SECURITY DEFINER 라 테이블 권한은 추가로 필요 없다.
revoke all on function public.claim_push_batch(integer, integer, integer) from public, anon, authenticated;
revoke all on function public.complete_push_batch(uuid[], uuid) from public, anon, authenticated;
revoke all on function public.release_push_batch(uuid[], uuid, text) from public, anon, authenticated;
grant execute on function public.claim_push_batch(integer, integer, integer) to service_role;
grant execute on function public.complete_push_batch(uuid[], uuid) to service_role;
grant execute on function public.release_push_batch(uuid[], uuid, text) to service_role;
