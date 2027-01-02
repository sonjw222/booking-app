# push claim v2 — 운영 적용 Runbook (SQL 전문 + Edge 순서 + 관찰 계획) — 2027-01-02

**운영 SQL·Edge 배포는 이 문서 작성 중 실행하지 않았다.** 승인 후 ChatGPT/대표가 아래 순서로 실행한다.
대상 운영 project ref: `bxntqggkfwnhcczsbqtj` (실행 전 프로젝트 ref 를 눈으로 확인할 것 — 행 수로 운영 여부를 판단하지 않는다).

## 1. 운영 읽기 전용 사전 조사 (2027-01-02, SELECT 만)
| 항목 | 결과 |
|---|---|
| `notifications.push_*` 신규 컬럼 9개 | 없음(`pushed_at` 만 존재) → 충돌 없음 |
| `claim_push_batch / begin_push_attempt / complete_push_batch / release_push_batch` | 없음(미적용) |
| cron `dispatch-web-push` | active, 매 1분(`* * * * *`), send-web-push 호출 |
| 최근 1시간 cron 실행 | 60회 succeeded |
| `notifications` | 187행, 19 MB(행 수 대비 큼 — 별도 vacuum/bloat 검토 후보, 이번 적용과 무관), 미발송 0건, 1일 넘은 미발송 0건, RLS on, `idx_notifications_unpushed` 존재 |
| 푸시 대상 | 웹 구독 0, 네이티브 토큰 6 → 적용 시 영향 범위가 매우 작다 |
※ 수치가 작아도 안전 근거는 아니다. 아래 규칙으로 판단한다.

## 2. 중복 상한의 정확한 서술 (근거 없는 exactly-once 주장 금지)
- **exactly-once 는 보장하지 않는다.** FCM/웹푸시에는 멱등 키가 없다. 보장 수준은 at-least-once(+상한).
- 불변식: (I1) 외부 발송은 `begin_push_attempt(id, token)` 이 true 를 돌려준 뒤에만 시작한다. 이 RPC 는 소유(token 일치 + lease 유효) 확인과 `push_attempts + 1` 을 **한 문장으로 원자 수행**한다. (I2) `claim_push_batch` 는 `push_attempts >= max_attempts(5)` 인 행을 다시 내주지 않고 종료 처리한다. (I3) begin 1회당 발송 루프는 1회이므로 한 기기(행 n, 기기 d)에 대한 발송 횟수는 `push_attempts(n)` 이하다.
- **일반 상한 = 5**(같은 알림이 같은 기기에): 조건 — 모든 발송 worker 가 새 Edge(begin 경유)일 때. 근거: I1~I3. 테스트: "응답 유실이 계속되면 max_attempts 에서 멈춘다" — 서버는 수락했는데 클라이언트가 오류를 받는 상황을 매번 주입하면 **정확히 5회 전달 후 종료**(이전 보고서의 "상한 2"는 이 경우에 해당하지 않는다. 정정한다).
- **크래시 경로 상한 = 2**: begin 이후 프로세스가 죽어 결과를 모르는 경우(`push_sending_since` 가 남은 채 lease 만료). 재점유 시 `push_unknown_results + 1`, `max_unknown_results = 1` 이므로 두 번째 불명 결과에서는 재발송하지 않고 `unknown_result` 로 종료. 조건: 실패 유형이 "크래시/불명"뿐일 때(일시 오류 재시도와 섞이면 일반 상한 5 적용).
- 한 기기라도 delivered 면 행은 종료(다기기 부분 성공 시 실패 기기는 재시도하지 않음 = 유실 가능, 기존 정책 유지).
- **상한이 적용되지 않는 경우**: (a) 구 Edge(begin 을 안 부르는 worker)가 같은 행을 동시에 처리하는 혼합 기간 — 구 Edge 는 claim 을 모르고 `pushed_at is null` 행을 모두 읽는다. (b) 같은 내용의 알림이 생성 단계에서 2행으로 만들어진 경우(생성 책임). (c) 사용자가 기기를 여러 개 가진 경우 기기별 1회씩은 정상.
- **늦은 worker**: lease 만료 뒤 끝난 worker 는 (1) 새 행을 시작하지 못하고(`begin`=false) (2) 완료 기록이 토큰 불일치로 무시된다. 이미 시작한 행의 in-flight 발송은 막을 수 없으므로 그 행은 중복될 수 있다(상한 5 안).
- **lease 보강(이번 변경)**: 기기별 발송을 **병렬**로 바꿔 한 행의 처리 시간을 ≈ 타임아웃(10s, 웹+네이티브 순차 그룹이라 최대 ≈20s + OAuth)으로 제한했다. 순차였을 때는 응답 없는 기기 12개 이상이면 행 처리 시간이 lease(120s)를 넘겨 다른 worker 가 재점유·중복 발송할 수 있었다. 테스트: 기기 15개를 동시에 발송(순차면 실패 — 음성 대조 확인).

## 3. 호환성 매트릭스 (각각 테스트/근거)
| 상태 | 동작 | 근거 |
|---|---|---|
| SQL 적용 전, **새 Edge** 먼저 배포(잘못된 순서) | RPC 없음 → `PUSH_CLAIM_MODE` 미설정이면 **503, 발송 0**, 알림은 큐에 남음(유실·중복 없음). 구 방식으로 보내려면 `PUSH_CLAIM_MODE=legacy_allowed` 를 **명시**해야 함(설정하지 말 것) | mockSend "fail-closed" |
| SQL 적용 후, **구 Edge** 그대로 | 구 Edge 는 새 컬럼/RPC 를 모른다. `pushed_at is null` 조회 → 발송 → `pushed_at` 기록, 이전과 동일. 새 컬럼은 null 허용·기본값 있음 | real-PG "구/신 혼재", 컬럼 nullable |
| SQL 적용 후, 새 Edge 배포 | claim 경로 정상 | real-PG 31건 |
| 새 Edge 를 **구 Edge 로 롤백**(SQL 유지) | 구 Edge 정상 동작. 단, 롤백 시점에 새 worker 가 점유·발송 중이던 행은 구 Edge 가 다시 읽어 **그 행만** 중복 발송 가능(≤ 롤백 시점 진행 중 행). lease 종료(≥ 2분) 후에는 소멸 | real-PG "구/신 혼재" |
| 롤백 SQL(컬럼/함수 삭제) | **Edge 를 구 버전으로 되돌린 뒤** 실행. 새 Edge 가 살아 있는 채로 실행하면 새 Edge 가 RPC 없음 → 503(발송 중단, 유실·중복 없음) | rollback 파일 + 503 테스트 |
- 적용 중 cron 이 분당 실행되므로 SQL 적용 창(수 초)과 Edge 배포 사이에는 구 Edge 가 계속 발송한다(중단 없음).

## 4. 적용 순서 / 롤백 순서
**적용**
1. (읽기) `preflight` 실행 → 기대값 확인(아래 파일 1).
2. 운영 미발송 큐 확인: `select count(*) from public.notifications where pushed_at is null;` (0 이 가장 좋음. 많으면 한가한 시간으로 연기)
3. `apply` 실행(파일 2, 단일 트랜잭션). 실패하면 전체 롤백 — 운영은 원래 상태.
4. (읽기) `verify` 실행(파일 3) → 전부 기대값.
5. **새 Edge 배포**: `supabase functions deploy send-web-push --project-ref bxntqggkfwnhcczsbqtj` (별도 승인). `PUSH_CLAIM_MODE` 는 **설정하지 않는다**.
6. 관찰(섹션 5).

**롤백(역순)**
1. 새 Edge 를 직전 버전으로 되돌린다(Dashboard → Edge Functions → send-web-push → 이전 버전 재배포 또는 이전 커밋으로 deploy).
2. 2분 이상 대기(lease 종료, 진행 중 행 소멸) 후 미발송/점유 상태 확인.
3. `rollback`(파일 4) 실행. 데이터 삭제 없음(알림 본문/pushed_at 불변, 새 컬럼과 함수만 제거).
- 롤백 조건: 503 이 3분 이상 지속, 미발송 알림 나이 > 10분이 연속 3회, 중복 발송 신고, `claim_finalize_failed` 로그 반복.

## 5. 관찰 계획 (cron 1분, pg_net 5초 타임아웃은 cron 이 응답을 기다리지 않음 → 실행이 겹칠 수 있음; lease 120s, 배치 예산 90s, 재시도 창 30분, 백오프 1/2/4/8/10분, 최대 5회)
| 시점 | 확인 |
|---|---|
| +3분 | Edge 로그에 503 없음, `claim_issue` 없음, 테스트 알림 1건(본인 계정) → `push_outcome='delivered'`, `push_attempts=1` |
| +15분 | 미발송 0 또는 최근 2분 이내만, `push_claim_token is not null and push_claim_expires_at < now() - interval '5 minutes'` 0건 |
| +35분 | 재시도 창(30분) 경과: 배포 전에 시작된 모든 행이 delivered/nothing_to_send/permanent/expired/unknown_result 로 종료 |
| +2시간 | outcome 분포, `push_unknown_results>0` 건수, 사용자 중복 신고 |
| +24시간 | 일일 알림 배치(`daily-notifications` 00:00 UTC)와 겹친 부하 확인, bloat(19 MB/187행) 재확인 |
관찰 쿼리(읽기 전용):
```sql
select push_outcome, count(*) from public.notifications where created_at > now() - interval '24 hours' group by 1 order by 2 desc;
select count(*) as stuck_claims from public.notifications where pushed_at is null and push_claim_token is not null and push_claim_expires_at < now() - interval '5 minutes';
select count(*) as old_unpushed from public.notifications where pushed_at is null and created_at < now() - interval '10 minutes';
select count(*) filter (where push_unknown_results > 0) as unknown_results, max(push_attempts) as max_attempts_seen from public.notifications where created_at > now() - interval '24 hours';
```

## 6. 파일 해시 (sha256)
| 파일 | sha256 |
|---|---|
| `preflight_fix_push_notification_claim_20261228.sql` | `e2728c2468b253ea209d28220b17be143fd4e2c964749d34ec07e0d44f9ee59a` |
| `fix_push_notification_claim_20261228.sql` | `5825cac0ed97b985c1c5c9a098e6460dcb12062f9a3632e254496403852c7aa0` |
| `verify_fix_push_notification_claim_20261228.sql` | `2c6eaeeeb9aa5eec626d55ca060bfc624d7393a009d8696d2f9155f3cf3857a7` |
| `rollback_fix_push_notification_claim_20261228.sql` | `dd72d6cbd3d9cd6db9bfa5c5239261164dc2bc7286324471d1b0f69d9806f617` |

## 7. SQL 전문
(2027-01-02 갱신: 적용·롤백 SQL 을 `begin; set local lock_timeout='3s'` 트랜잭션으로 감쌌고, 머리말의 낡은 수치(컬럼 4/RPC 3, 중복 상한 2)를 정정했다. 아래 해시는 갱신본 기준.)

### 파일 1 — preflight: `preflight_fix_push_notification_claim_20261228.sql`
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

### 파일 2 — apply: `fix_push_notification_claim_20261228.sql`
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

### 파일 3 — verify: `verify_fix_push_notification_claim_20261228.sql`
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

### 파일 4 — rollback: `rollback_fix_push_notification_claim_20261228.sql`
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


## 8. 운영 잠금 위험과 Edge 버전 격차 (2027-01-02 재검증 추가)
- **잠금**: 적용 SQL 의 `ALTER TABLE notifications ADD COLUMN ...`(9개)은 ACCESS EXCLUSIVE 를 잡지만 컬럼이 NULL 또는 상수 DEFAULT 라 테이블 재작성이 없다(PG17 메타데이터 변경, 운영 187행/19 MB). 위험은 작업 시간이 아니라 **긴 트랜잭션 뒤에서 줄서며 그 뒤 INSERT(예약·취소 알림)까지 막는 것**이다 → 적용·롤백 SQL 을 `begin; set local lock_timeout='3s'; ... commit;` 으로 감쌌다. 3초 안에 잠금을 못 얻으면 전체 실패(롤백)하며 아무것도 남지 않는다 → 한가한 시간에 재시도.
- **Edge 버전 격차(읽기 전용 확인)**: 운영 `send-web-push` 는 v18(2026-09-20 배포)이고, main 에는 그 이후 커밋 3건(2026-09-21 large icon, 2026-10-08 success-only FCM 완료·pushOutcome, 2026-10-09 INVALID_ARGUMENT 토큰 보존)이 있다 → **새 Edge 를 배포하면 이 3건도 함께 나간다.** 운영 `notifications` 컬럼(`id,recipient_account_id,kind,title,body,center_id,link,data,read_at,created_at,pushed_at,pinned`)과 대조하면 main 의 Edge 코드는 기존 컬럼만 사용해 **현재 DB 와 호환**된다(SQL 선행 불필요). 배포 후 첫 관찰에서 '완료된 알림만 pushed_at 기록(재시도 대상은 다음 분에 재집)' 동작 변화도 함께 본다.
- 구 Edge(v18)는 점유를 모르므로 SQL 적용~새 Edge 배포 사이 구간은 기존 수준의 중복 가능성이 그대로다(악화되지 않음).
