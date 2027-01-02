# 운영 모니터링 현황 및 설계 (A-1 / A-2 / A-3)

작성 기준: origin/main 2e539076. 실측값은 STATUS_CHECK_REPORT.md. 신규 유료 모니터링 서비스 결제 및 자동 스케줄 등록은 하지 않았다.

## 1. 운영 구성 요약
- 웹: Next.js 앱, Vercel 배포(Production = main). 도메인 mwhabit.com 은 Cloudflare 앞단을 거친다(응답 헤더 실측).
- 백엔드: Supabase(Postgres/Auth/Storage/Realtime) + Edge Functions 8개 + pg_cron 5개 + pg_net.
- 푸시: `send-web-push` Edge Function 이 웹푸시(VAPID)와 FCM(HTTP v1, Firebase 서비스계정 시크릿)을 함께 발송. 알림톡: `send-alimtalk`(Aligo 프록시 경유).
- CI: GitHub Actions `Test` 워크플로(일회용 Supabase 스택). 스케줄(cron) 트리거 워크플로는 없다.
- Vercel `vercel.json` 에는 Vercel Cron 정의가 없다(저장소에 파일 없음). 정기 작업은 전부 pg_cron.

## 2. 감지 능력 매트릭스 (A-1)

| 감지 대상 | 현재 가능한 수단 | 자동 알림 | 상태 |
|---|---|---|---|
| HTTP 500/서버 오류 | Vercel 함수 로그(수동). 클라이언트 렌더 오류는 `lib/errorReporting.ts`(console 기본 sink) | 없음 | 수동만 가능 |
| 배포 실패 | Vercel 대시보드/CLI `vercel ls`, GitHub deployments API | GitHub/Vercel 기본 이메일(설정은 NOT_MEASURED) | 부분 |
| Edge Function 실패 | Supabase 대시보드 Function 로그(수동). CLI `functions list` 는 상태/버전만 | 없음 | NOT_MEASURED(로그 접근 없음) |
| DB 연결 오류 | 클라이언트에서 오류 문자열로만 확인. 구분 코드 없음 | 없음 | 설계 필요(5장) |
| DB 리소스 | 대시보드 | 없음 | NOT_MEASURED |
| API 사용량/제한 | 대시보드 | 없음 | NOT_MEASURED |
| 스케줄러 실패 | `cron.job_run_details`(읽기 전용 SELECT). 분 단위 3개 작업 최근 실패 0 확인 | 없음 | 부분(일일 2개 NOT_MEASURED) |
| 이메일/푸시/알림톡 외부 장애 | `pushOutcome.ts` 가 전송 결과를 delivered/stale/permanent/transient/unavailable 로 분류해 재시도(30분 창). 집계 대시보드 없음 | 없음 | 로직 존재, 관측 없음 |
| DNS/SSL 만료 | `statusCheck.mjs` 의 TLS 만료 점검(실측: 2027-02-04 만료) | 없음(스크립트 수동 실행) | PASS |
| 최근 정상 배포/롤백 대상 | `gh api repos/<repo>/deployments`, `vercel ls` | - | PASS(STATUS_CHECK_REPORT) |

### 읽기 전용 업무 지표 쿼리 후보 (승인 후 운영 사용; 식별자·PII 출력 없음, 집계만)
```sql
-- 푸시 적체: 5분 넘게 미발송(재시도 창 30분)
select count(*) as stuck_5m
from notifications where pushed_at is null and created_at < now() - interval '5 minutes';

-- cron 최근 실패(분 단위 작업 포함). runid 범위로 제한해 timeout 방지
select jobid, count(*) filter (where status = 'failed') as failed, max(start_time) as last_start
from cron.job_run_details
where runid > (select max(runid) - 3000 from cron.job_run_details)
group by jobid;
```
(컬럼명은 add_notifications.sql / pushOutcome 사용 코드 기준 추정. 실행 전 컬럼 존재를 SELECT 로 확인할 것. 이번에 notifications 쿼리는 실행하지 않았다.)

## 3. 점검 스크립트 (A-3)
`scripts/ops/statusCheck.mjs` — 상세는 STATUS_CHECK_REPORT.md 마지막 장.
- 대상: 홈, /login, /products, HTTPS 인증서 만료, 선택 provider 주입(GitHub CI, Vercel 최신 배포, cron 최근 성공).
- 제한: 요청당 8s 타임아웃, 재시도 2회(총 3회, 상한 6회), 5xx/429/timeout/dns/connection 만 재시도, tls/auth/4xx 는 재시도 안 함.
- 안전: GET 만 사용, redirect 수동, URL query/hash 제거, 오류 문구 마스킹, https 아닌 base 거부.
- 미구현(보류): GitHub/Vercel/cron provider 실제 구현(토큰 취급 정책 결정 필요). 자동 스케줄 등록 없음.

## 4. 개선 제안 (우선순위)
- P1: cron 결과가 pg_net 큐 적재 성공만 뜻하므로 업무 지표(적체 수)로 보완. `cron.job_run_details` 보존 정리(운영 SQL, 별도 승인).
- P1: Edge Function 오류 로그 확인 절차를 INCIDENT_RUNBOOK 에 고정(작성함).
- P2: 무료 범위의 외부 알림 연결(예: GitHub Actions 스케줄에서 statusCheck 실행 후 실패 시 이슈/이메일). 스케줄 등록은 승인 후.
- P2: 서버 측 구조화 오류 로그(5장 설계) 도입 후 reporter 훅 연결.
- P3: Edge Function 배포 SHA 기록(배포 시 환경값 또는 헤더로 노출).

## 5. A-2 오류 로그 개선 설계 (설계만, 구현 보류)
구현 보류 이유: `lib/errorReporting.ts`, 인증 안정화(#311/#317/#318/#323)와 성능 작업이 `lib/` 공통 모듈과 오류 처리 경로를 병렬로 수정 중이어서 충돌 위험이 있다.

### 현재 상태(조사)
- `lib/errorReporting.ts`: 클라이언트 렌더 오류용. 필드 {source, name, message, digest, stack, path, at}. 이메일/전화/JWT/Bearer/키/query 마스킹 있음. 오류 코드·기능·요청 ID·배포 SHA·재시도 여부 없음.
- `lib/userError.ts`, `lib/authStorageError.ts`: 사용자 표시 메시지 변환. 원인 구분 코드 없음.
- 서버 API(`app/api/**`) 와 Edge Function 은 `console.error` 문자열 위주. 요청 추적 ID 사용처 없음(`requestId` 는 UI 레이스 방지용 변수뿐).
- Sentry 등 SDK 는 package.json 에 없음.

### 오류 코드 체계 (제안)
`<DOMAIN>_<CLASS>` 형식의 닫힌 집합. 문자열 매칭 대신 분류 함수 한 곳에서 결정.

| 구분 | 코드 | 재시도 |
|---|---|---|
| 서버 내부 오류 | `SERVER_INTERNAL` | 예(제한) |
| DB 연결 실패 | `DB_UNAVAILABLE` | 예 |
| 요청 시간 초과 | `REQUEST_TIMEOUT` | 예(멱등 요청만) |
| 권한 거부(RLS/403) | `PERMISSION_DENIED` | 아니오 |
| 외부 API 장애 | `UPSTREAM_<NAME>_FAILED` (FCM/ALIGO/NICEPAY/KAKAO/NAVER) | 외부 분류에 따름(pushOutcome 과 일치) |
| 잘못된 사용자 입력 | `VALIDATION_FAILED` | 아니오 |
| 배포 버전 불일치 | `DEPLOY_VERSION_MISMATCH` (클라이언트 빌드 SHA != 서버 SHA, 청크 로드 실패 등) | 새로고침 안내 |

### 레코드 스키마 (제안)
```ts
type OpsErrorRecord = {
  code: OpsErrorCode;          // 위 표
  at: string;                  // ISO UTC
  feature: string;             // "reservation" | "auth" | "order" | "push" | ... 닫힌 집합
  traceId: string;             // 요청 단위 UUID, 클라이언트 -> API -> Edge 로 헤더 x-trace-id 전달
  deploySha: string;           // Vercel 의 VERCEL_GIT_COMMIT_SHA 를 빌드 시 NEXT_PUBLIC_ 로 노출(현재 노출 여부 NOT_MEASURED)
  retryable: boolean;
  httpStatus?: number;
  message: string;             // sanitizeText 통과분만
};
```
- 금지 필드: 이메일, 전화번호, 계좌, 토큰, 요청 본문, 사용자 식별자(필요하면 해시 앞 8자리), 전체 URL(경로만).
- 마스킹은 기존 `sanitizeText` 규칙(+ DB URL 패턴)을 재사용하고 단위 테스트로 고정(statusCheck 의 masker 가 같은 규칙 집합).

### 단계적 도입
1. (충돌 없음) 순수 분류 함수 + 스키마 + 마스킹 테스트를 새 파일로 추가.
2. (병렬 작업 종료 후) `errorReporting.ts` 의 레코드에 필드 추가, 서버 라우트에 `traceId` 미들웨어 적용.
3. Edge Function 공통 헬퍼(`_shared`)에 같은 JSON 한 줄 로그.
4. 외부 sink 연결은 비용 승인 후.

### 검증 계획
분류 함수 단위 테스트(오류 객체 -> 코드/retryable), 마스킹 회귀 테스트(토큰·이메일·전화·DB URL 비포함), Edge 로그 샘플에 PII 없음을 확인하는 정적 검사.
