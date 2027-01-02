# 푸시 알림 원자적 점유(claim) 설계·검증 보고서 (NOTIF-R1 / R3 / R4)

기준: origin/main `cdf2acbf`. 운영 SQL 적용 0건, Edge Function 운영 배포 0건, 실제 FCM/웹푸시 호출 0건(외부 API 전부 mock). **상태: NEED_APPROVAL**(SQL 운영 적용 + Edge 재배포).
보증 수준은 **at-least-once**다. **exactly-once를 보장하지 않는다.**

## 1. 설계 요약 (최소 변경)
`claimed_at` 컬럼 하나가 아니라 "점유 토큰 + lease + 토큰 조건 완료 + 시도 상한"의 4요소다.

| 요소 | 구현 |
|---|---|
| 원자 점유 | `claim_push_batch(limit, lease_s, max_attempts)` — 후보 선택+UPDATE 한 문장, `FOR UPDATE SKIP LOCKED`(대기 없이 서로 다른 행) |
| worker 식별 | 호출마다 새 `push_claim_token uuid` 하나를 그 호출이 가진 모든 행에 기록 |
| lease | `push_claim_expires_at = now() + 300s`(기본). 만료된 점유는 다른 worker가 회수 |
| 완료 | `complete_push_batch(ids, token)` — **토큰이 일치하는 행만** `pushed_at` 기록. 재점유됐으면 무시(`lostClaim`으로 로그) |
| 재시도 | `release_push_batch(ids, token, error)` — 토큰 일치 행의 점유를 풀어 다음 분 재시도 |
| 상한 | `push_attempts`(점유마다 +1), 5회 도달 + lease 종료 시 `pushed_at` 기록 + `push_last_error='attempts_exhausted'`(포기). 기존 30분 expired 규칙(`pushOutcome.ts`)은 그대로 |
| 권한 | 3개 RPC 모두 SECURITY DEFINER, `service_role`만 EXECUTE (anon/authenticated/PUBLIC 회수) |
| 인덱스 | **새 인덱스 없음.** 기존 `idx_notifications_unpushed(created_at) WHERE pushed_at IS NULL`이 후보를 created_at 순으로 제공(점유 중 행은 배치 상한 이하). 10만 행 + 미발송 300건 EXPLAIN: `Index Scan using idx_notifications_unpushed`, Seq Scan 없음, claim(200) 9ms(합성 스키마·로컬, 운영 성능 NOT_MEASURED) |

RPC 이름에 `push_notification` 부분 문자열을 넣지 않았다(기존 감사 테스트 `refundManagerNotification.test.ts`가 `rpc(...push_notification...)` 호출을 금지하는 정규식을 사용).

Edge Function(`send-web-push/index.ts`) 변경: 조회 → `claimBatch` RPC로 교체, 알림별 발송 본문은 `deliverOne`으로 분리(동작 동일), 결과는 `runClaimedBatch`가 complete/release. 사전 단계(구독/토큰/계정 조회) 실패 시 점유를 즉시 release. 로직은 `_shared/pushClaim.ts`(Deno 비의존)로 분리해 Deno 없이 테스트한다. **RPC가 없으면(스키마 미적용) 기존 방식으로 폴백**하고 `claim_rpc_missing_legacy_mode` 경고 로그를 남긴다. `testToken` 경로는 변경 없음.

## 2. 결과 불확실성 (C-2) — exactly-once 아님
| 상황 | 점유만으로 | 결과 |
|---|---|---|
| 두 worker 동시 실행(R1) | 해결 | 같은 행을 두 번 점유 못함 |
| FCM이 수락했는데 응답 유실/타임아웃(R3) | **해결 안 됨** | `transient`로 재시도 → 같은 기기 2회 도달 가능(테스트가 이를 고정) |
| 발송 성공 후 완료 UPDATE 실패(R4) | 부분 완화 | 구 코드: 다음 분 즉시 재발송. 신 코드: lease(5분) 동안 재점유 불가, 만료 후 재발송(중복 가능) |
| worker가 발송 중 사망 | 회수는 됨 | lease 만료 후 재점유 → 이미 받은 기기에 중복 |
| 다기기 부분 성공(R2) | 변경 없음 | 하나라도 성공하면 완료(실패 기기 재시도 없음, 기존 정책 유지) |

전달 보증 전략 비교(선택 필요):
| 전략 | 보증 | 중복 | 유실 | 비용/변경 | 판단 |
|---|---|---|---|---|---|
| A. 현행+점유(이 PR) | at-least-once | R3/R4/사망 시 소수 | 최소(재시도·30분 윈도) | SQL 1개 + 함수 | **제안안** |
| B. 발송 전 `pushed_at` 기록(at-most-once) | at-most-once | 없음 | 발송 실패/사망 시 영구 유실 | 정책 변경(재시도 포기) | 알림 유실이 중복보다 나쁘다고 판단되면만 |
| C. `push_deliveries(notification_id, device_id, status, provider_msg_id)` 기기별 기록 | 기기 단위 at-least-once, 부분 성공 기기만 재시도 가능 | 기기당 R3 창만 | 최소 | 새 테이블 + RLS/GRANT + 함수 대폭 수정 | R2 해결 후보(R1 이후 별도 승인) |
| D. 알림 tag/collapse key | 보증 아님, 클라이언트 중복 표시 완화 | 표시상 병합 | 없음 | `public/sw.js` `showNotification({tag})`, payload에 notification id, FCM `collapse_key`/APNs `apns-collapse-id` | A와 병행 가능한 저위험 후보. 이번 PR 미포함(클라이언트/네이티브 실기기 QA 필요) |
재시도 정책 변경은 하지 않았다(30분 윈도·transient 재시도 유지, 시도 상한 5회만 추가). 상한/lease 값 변경은 승인 사항.

## 3. 분리한 항목
- **R5/R5b/R6(다기기 로그아웃 토큰 삭제, FCM 토큰 갱신 저장)**: 인증 Sprint(#311/#317/#318/#323) 및 `lib/authAccount.ts` 영역과 겹치고 실기기 검증이 필요해 이번 범위에서 제외. 인증 병합 + 실기기 QA 이후 별도.
- R2(기기별 재시도), R7(서버측 선호도), R8(생성 단계 유일 인덱스): 별도 승인.

## 4. 호환성
| 조합 | 동작 |
|---|---|
| 구 Edge Function + 신 스키마 | 정상 동작(새 컬럼/함수를 모름, `pushed_at`만 사용). 단 점유를 존중하지 않으므로 전환 구간에 신 worker와 겹치면 중복 가능 |
| 신 Edge Function + 구 스키마(RPC 없음) | `legacy_required` → 기존 방식 폴백(경고 로그). 테스트로 확인 |
| 신 스키마 적용 전부터 있던 행 | 새 컬럼은 null/0 기본값이라 즉시 점유 가능. 테스트로 확인 |
| 롤백 후 | 컬럼/함수 제거, `pushed_at` 불변, 미발송 행은 구 함수가 그대로 집음. 재적용도 안전(멱등) |

## 5. 배포 순서 / 롤백 순서 (운영 — 승인 후 사용자가 직접)
배포: (1) `preflight_fix_push_notification_claim_20261228.sql`(읽기 전용) → (2) `fix_push_notification_claim_20261228.sql` 적용 → (3) `verify_...sql` → (4) `supabase functions deploy send-web-push` → (5) 다음 분 cron 호출 후 Edge 로그에서 `claim_rpc_missing_legacy_mode`/`claim_lost`/`claim_finalize_failed` 건수 확인(없거나 극소) → cron 변경 없음.
장애 시 롤백: (1) Edge Function을 직전 배포 버전으로 되돌림(구 함수는 새 스키마에서 동작) → (2) 필요할 때만 `rollback_...sql`. SQL을 먼저 롤백하면 신 함수는 폴백하므로 단독 롤백도 안전하나 위 순서를 권장.
Edge를 SQL보다 먼저 배포해도 폴백으로 동작하지만 점유 보호는 SQL 적용 후부터 유효하다.

## 6. 테스트 결과 (실제 PostgreSQL 16 컨테이너, 독립 커넥션)
파일: `tests/sql/real-pg/push-claim.realpg.test.ts` (+ `helpers/isolatedPg.ts`, `vitest.realpg.config.ts`, `.github/workflows/push-claim-real-pg.yml`). 21/21 통과(연속 3회 이상 통과).
- 각 worker는 **별도 `pg.Client`(서로 다른 `pg_backend_pid`)**, `Promise.all`로 동시 실행. 2 worker(커넥션 2개), 5 worker(커넥션 5개), 잠금 대기 검증은 커넥션 2개(+관리 연결 1개).
- 컨테이너: `fixsprint-notif-<랜덤>`, 포트는 `127.0.0.1::5432`(동적 할당, 54710~ 고정 포트 미사용 → CI 포트 충돌 없음), tmpfs 데이터, 종료 시 본인 컨테이너만 `rm -fv`. `REAL_PG_URL`이 있으면 loopback만 허용.
- 시나리오: 2/5 worker 동시, 점유 트랜잭션 미커밋 중 다른 연결 claim(SKIP LOCKED), 발송 전 중단, 발송 중 중단, lease 만료 회수, 늦게 끝난 worker(토큰 불일치 무시 / 재점유 전이면 정상 반영), release 후 즉시 재시도, 외부 429/500 후 재시도, 시도 상한 5, 응답 유실, 성공 후 complete RPC 실패, 다기기 부분 성공, deliverOne 예외, 토큰 삭제 경합, 탈퇴 계정 차단, 배치 상한 200(오래된 순), RPC 권한, 구/신 스키마 호환·롤백·재적용, EXPLAIN/처리량.
- **음성 대조(negative control)**: `FOR UPDATE SKIP LOCKED`를 제거한 변형에서 "미커밋 점유 중 다른 연결 claim" 테스트가 시간 초과로 실패(잠금 대기). 즉 이 테스트가 잠금 동작을 실제로 구분한다. 반면 2/5 worker 스트레스 테스트는 claim 문장이 밀리초 단위라 SKIP LOCKED 제거 변형에서도 통과했다 — **이 스트레스 테스트 자체는 경합을 강제하지 못하며**, 결정적 증거는 미커밋 점유 테스트다.
- lease 만료는 `push_claim_expires_at`을 과거로 당겨 모사했다(실시간 대기 아님). 실제 FCM/Edge Runtime/pg_cron/pg_net 경로, 운영 규모 부하는 NOT_TESTED/NOT_MEASURED.
- 스키마는 운영 재현본이 아닌 **합성 스키마**(accounts/notifications/토큰 테이블 필수 컬럼만). 운영과 다를 수 있는 점: RLS/정책/트리거, 실제 인덱스 상태, service_role 권한 — 스키마 재현성 PR #324가 병합되면 그 스키마로 재검증 필요.
- 로컬 확인: `npx tsc --noEmit` 통과, `npm run lint` 신규 오류 0(기존 101 유지), `npx vitest run tests/unit` 3562 통과. 앱 코드(app/lib) 변경 없음 → `npm run build` 영향 없음(미실행).
- 로컬 Colima 디스크 포화(다른 볼륨)로 첫 실행이 "No space left"로 실패 → 테스트가 남긴 본인 anonymous 볼륨을 정리했고(이후 방침: docker 볼륨은 어떤 것도 삭제하지 않고 tmpfs만 사용), 헬퍼는 tmpfs를 쓴다.

## 7. 알려진 한계 / 주의
- #326은 main에 병합됨. `sendWebPush.mockSend.test.ts`의 mock admin에 `rpc`를 추가해 정합했다(기본은 PGRST202 → 폴백 경로로 기존 케이스 불변, `claimMode`에서 claim/complete/release 메모리 구현으로 R1/R4 점유 경로 케이스 3건 추가). 기존 [KNOWN_GAP] 테스트는 폴백(구 스키마) 동작 고정으로 유지.
- 새 workflow 추가로 `tests/unit/liveTestEntrypoints.audit.test.ts`의 분류 목록에 한 줄을 추가했다(다른 PR이 workflow를 추가하면 같은 줄에서 충돌 가능).
- `pg`는 package.json 의존성이 아니다(의존성 담당 범위 밖). CI는 `npm i --no-save pg@8`, 타입은 `tests/sql/real-pg/helpers/pg.d.ts` 최소 선언.
- 사용자(authenticated)는 RLS상 본인 알림 UPDATE가 가능하다면 점유 컬럼을 조작해 자기 푸시만 재발송/지연시킬 수 있다(영향 자기 자신, 기존에도 `pushed_at` 조작 가능). 컬럼 단위 권한 정비는 운영 grant 확인이 필요해 이번에 하지 않음.
- 점유 중 lease(5분)보다 배치 처리 시간이 길어지면 같은 행이 재점유될 수 있다(배치 200건, 외부 호출 10초 제한 → 최악 이론상 초과 가능). lease 연장 RPC는 추가하지 않았다(필요 시 후속).
- 이미 공개 Git 이력/Draft PR에 포함된 내용은 파일 수정으로 지워지지 않는다. 이 문서에는 토큰/계정/운영 식별자가 없다.

## 8. CHANGELOG 항목 초안 / TODO 후보
- CHANGELOG(2026-12-28): 푸시 알림 원자적 점유(claim_push_batch/complete/release, push_claim_token·lease·attempts) 제안 SQL + send-web-push 점유 방식 전환(RPC 부재 시 폴백). 운영 미적용. 실제 PG 독립 커넥션 동시성 테스트 추가.
- TODO P1: 승인 후 운영 SQL 적용 → Edge 배포 → 로그 모니터링. P2: notification tag/collapse key(D), push_deliveries(C), lease 연장, #326 mock 테스트 정합, #324 스키마로 재검증, 컬럼 권한 점검. P3: R5/R6(인증 Sprint 이후).

## 9. SQL 전문

### `fix_push_notification_claim_20261228.sql`

```sql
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
```

### `preflight_fix_push_notification_claim_20261228.sql`

```sql
-- 적용 전 확인(읽기 전용, 집계만 — 개인정보/토큰 조회 없음). begin read only 로 감싸 실행.
begin read only;
-- 1) 선행 객체: notifications.pushed_at, 기존 미발송 인덱스
select (select count(*) from information_schema.columns where table_schema='public' and table_name='notifications' and column_name='pushed_at') as has_pushed_at,
       (select count(*) from pg_indexes where schemaname='public' and indexname='idx_notifications_unpushed') as has_unpushed_index;
-- 2) 이미 새 컬럼/함수가 있는지(재실행 안전성 확인) — 기대값 0 / 0
select (select count(*) from information_schema.columns where table_schema='public' and table_name='notifications'
          and column_name in ('push_claim_token','push_claim_expires_at','push_attempts','push_last_error')) as existing_new_columns,
       (select count(*) from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public'
          and p.proname in ('claim_push_batch','complete_push_batch','release_push_batch')) as existing_new_functions;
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
```

### `verify_fix_push_notification_claim_20261228.sql`

```sql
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
```

### `rollback_fix_push_notification_claim_20261228.sql`

```sql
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
```

---

# v2 보완 (Production Readiness Sprint D, 2027-01-02)
운영 SQL 실행·Edge 배포는 하지 않았다. 운영 확인 사실(사용자 전달, 2027-01-02): `claim_push_batch` 미적용 — 적용 직전 `preflight_…sql` 로 다시 확인한다.

## D-1 lease 기간 — 방법 비교와 채택
배치 200 × 행당 기기 N × 기기당 최대 5초(타임아웃)는 300초 lease 안에 끝난다는 보장이 없었다(예: 200행 × 2기기 × 0.8초 ≈ 5분).
| 방법 | 장점 | 한계 | 채택 |
|---|---|---|---|
| 작은 배치 | lease 초과 확률↓, 실패 폭↓ | 적체 처리량↓(분당 50, 다중 worker 로 보완) | **50** |
| lease 연장(길게) | 단순 | 죽은 worker 회수가 늦어짐(지연↑), 초과 자체는 못 막음 | 120초로 **단축**+행마다 연장 |
| 발송 전 소유권 재검증 | 소유를 잃은 worker 의 **추가 외부 발송 차단** | 검증~발송 사이 창(1행)은 남음 | **채택**: `begin_push_attempt`(원자: 소유 확인+시도+1+lease 연장) |
| 처리 시간 제한 | Edge 실행 한도 안전 | 남은 행 지연 | **90초 예산**, 초과 시 남은 행을 `unstarted` 로 반환(카운터 불변) |
| 행별 완료 기록 | 중간 사망 시 이미 끝난 행은 재발송 안 함 | RPC 왕복↑(행당 2~3회) | **채택** |
늦은 worker 의 DB 완료 기록만 막는 것으로는 외부 중복이 해결되지 않는다 → 발송 **전** 소유권 확인이 핵심이며 real-PG 테스트(D-1 늦은 worker)로 확인하고, 그 검사를 제거한 변이에서 테스트가 실패함을 확인했다(음성 대조). 남는 창: 검증 직후~발송 완료 사이에 lease 가 만료되고 다른 worker 가 같은 행을 집는 경우(행 1개 단위, 중복 최대 1).

## D-2 상태 구분
| 상태 | 표현 |
|---|---|
| 점유 성공 | `push_claim_token`+`push_claim_expires_at`(시도 불변) |
| 발송 준비 실패 | `release(kind=prepare_failed)` → `push_prepare_failures`+1, 시도 불변. 30회(≈30분)면 `prepare_failed_exhausted` 종료 |
| 실제 외부 발송 시도 | `begin_push_attempt` → `push_attempts`+1, `push_sending_since` |
| 일시 실패 | `release(kind=retry)` → 백오프 `push_retry_after`(1,2,4,8분…≤10분), 시도 5회 ≈15분 안에 소진 → 30분 재시도 창과 양립 |
| 영구 실패 | `complete(outcome=permanent)` |
| 발송 성공 | `complete(outcome=delivered)` — **성공은 이것뿐** |
| 결과 불명 | 발송 시작 표식만 있고 lease 만료 → `push_unknown_results`+1, 1회 재시도 후 `unknown_result` 종료 |
| 상한 도달 | `attempts_exhausted` |
**`pushed_at` 의 의미**: 원래부터 "큐에서 종료됨"이었고(성공뿐 아니라 permanent/expired/nothing_to_send 도 기록) 이 변경에서 바꾸지 않았다. 종료 사유는 새 `push_outcome` 으로 구분. 전수 grep 결과 `pushed_at` 을 읽는 곳은 `send-web-push` 와 부분 인덱스 `idx_notifications_unpushed` 뿐이며 앱 화면·통계·다른 함수·CI 는 없다(테스트·문서 제외). 따라서 기존 소비 경로가 깨지지 않는다.
30분 만료와 시도 상한의 관계: 상한 5회가 백오프 덕에 약 15분에 소진되어 30분 창(`RETRY_WINDOW_MS`)보다 먼저 닫히는 경우가 일반적이고, 창이 먼저 지나면 기존대로 `expired`(decideNotificationOutcome) 로 종료한다.

## D-3 레거시 fallback
- 새 Edge 는 기본 **fail-closed**: claim RPC 가 없으면 발송하지 않고 503 + 로그(`claim_rpc_missing_fail_closed`). 알림은 큐에 남아 지연될 뿐 중복·유실되지 않는다. `PUSH_CLAIM_MODE=legacy_allowed` 를 **명시**했을 때만 구 방식으로 폴백(권장하지 않음; 전환 중 임시용). 환경변수는 이번에 설정하지 않았다.
- 적용 SQL 끝에 `notify pgrst, 'reload schema'` 를 넣어 스키마 캐시 지연으로 "함수 없음"이 나는 창을 줄였다.
- 구/신 worker 혼재(배포 전환 구간): 구 worker 는 점유를 무시하므로 중복 가능(테스트로 고정: 신이 점유 중인 행을 구가 보내면 신은 begin 에서 종료된 행임을 알고 발송하지 않음). 창은 구 invocation 1회의 실행 시간(수십 초~수 분)이다. 완화: 저트래픽 시각 배포.

## D-4 실제 병렬 검증(독립 DB 연결, 외부 발송 전부 mock) — 31/31
기존 21 + 신규 10: 늦은 worker(소유 상실 후 추가 발송 0), 처리 예산 초과, 준비 실패 반복(시도 0, 상한 종료), 종료 사유 구분, 결과 불명(중복 상한 2, 이후 unknown_result), **250건 적체 + 5 worker + 배치 50 → 전부 정확히 1회**, 다기기 부분 성공, 탈퇴 계정+토큰 삭제 경합, 구/신 혼재, RPC 권한(anon/authenticated 차단). 음성 대조: `begin_push_attempt` 의 토큰 검사를 제거하면 늦은 worker·혼재 테스트가 실패.
- 로컬 확인: tsc 0, `npm run lint` 신규 0(기준 101), vitest 3657 passed(10 skipped), mock 핸들러 테스트에 fail-closed/준비 실패/begin 실패/백오프 케이스 추가(기존 기대값 완화 없음; 재시도 테스트는 백오프 경과를 명시적으로 모사하도록 변경).
- 여전히 NOT_MEASURED: 실제 FCM/웹푸시 서버, Edge 런타임 한도(시간), pg_cron/pg_net 동작, 운영 스키마(합성 스키마), 운영 부하.
- **정확히 한 번(exactly-once)은 보장하지 않는다**: FCM/웹푸시에는 멱등 키가 없다. "서버는 수락했지만 응답 유실"은 재시도 시 중복되고(테스트로 고정), 결과 불명은 1회 재시도로 중복 상한 2. 대안 비교: 유실 시 재발송 안 함(at-most-once: 알림 유실 가능) vs 재발송(중복 가능) → 알림 특성상 **유실보다 중복을 택했으나 횟수를 1회로 제한**. 후속 후보(미구현): 웹푸시 `Topic`/FCM `collapse_key`·`apns-collapse-id` 로 **미전달 중복**을 push 서비스 단에서 합치기(이미 표시된 알림의 중복은 못 막음).

## D-5 운영 적용 준비(미실행)
파일(모두 저장소 루트): `preflight_fix_push_notification_claim_20261228.sql` → `fix_push_notification_claim_20261228.sql`(적용) → `verify_fix_push_notification_claim_20261228.sql` → (문제 시) `rollback_fix_push_notification_claim_20261228.sql`. 전문은 각 파일(최종 보고에 붙임).
- 스키마 영향: `notifications` 에 컬럼 9개 추가(NOT NULL 은 기본값 있는 int 2개 — PG11+ 메타데이터 변경, 긴 재작성 없음). 기존 정책/RLS/인덱스 불변. 새 함수 4개는 SECURITY DEFINER, `service_role` 만 EXECUTE(verify 가 anon/authenticated 차단과 컬럼 권한 확인).
- **적용 순서**: ① preflight → ② SQL 적용(구 Edge 는 새 컬럼을 몰라도 그대로 동작) → ③ verify → ④ 새 Edge `supabase functions deploy send-web-push`(환경변수 변경 없음; `PUSH_CLAIM_MODE` 미설정=fail-closed) → ⑤ 첫 3분 cron 응답/로그 확인(`claim_rpc_missing_fail_closed` 없어야 함, `processed/sent`), verify 의 집계 재확인.
- **롤백 순서**(반대 금지): ① Edge 를 이전 커밋 버전으로 재배포 → ② `rollback_…sql`. 새 Edge 를 두고 SQL 만 먼저 롤백하면 발송이 503 으로 멈춘다(유실/중복은 없음).

## 2027-01-02 정정 (Controlled Production Integration Sprint G-4)
- 위 v2 절의 "중복 상한 2" 는 **크래시/결과 불명 경로에만** 성립한다(`max_unknown_results=1`). 응답 유실·일시 오류(타임아웃/5xx/429)가 반복되면 같은 기기에 **최대 `max_attempts`=5회**까지 전달될 수 있다(테스트로 고정). 일반 상한은 5 이며, exactly-once 는 보장하지 않는다.
- 기기별 발송을 병렬화해 한 행의 처리 시간이 lease(120s)를 넘기지 않게 했다(순차였을 때는 응답 없는 기기 12개 이상에서 초과 가능).
- 적용/롤백 순서, 호환성 매트릭스, 관찰 계획, SQL 전문: `PUSH_CLAIM_APPLY_RUNBOOK.md`.
