# 운영 상태 점검 결과 (읽기 전용)

조회 시각: 2026-12-23 약 18:50~18:55 UTC (= 2026-12-24 03:50 KST). 모든 조회는 GET/HEAD/SELECT 또는 CLI 목록 조회이며 로그인·구매·예약·알림은 실행하지 않았다. 계정/프로젝트 식별자와 토큰은 기록하지 않는다.

## 실측 결과

| 점검 | 결과 | 상태 |
|---|---|---|
| https://mwhabit.com/ | HTTP 200, 0.70s | PASS |
| /login | HTTP 200, 0.73s | PASS |
| /products | HTTP 200, 0.84s | PASS |
| HSTS 헤더 | `max-age=63072000` 확인 | PASS |
| TLS 인증서 | 발급: Google Trust Services (WE1), 만료 2027-02-04 (약 42일 남음) | PASS (경고 기준 21일 미만이므로 정상) |
| DNS | 2개 A 레코드, Cloudflare 대역으로 해석(앞단 프록시 사용). 응답 헤더에 `server: cloudflare` 와 `x-vercel-id` 동시 존재 | PASS (연결 확인) |
| GitHub deployments (Production) | 최근 성공 배포 SHA 2e539076(= 현재 main), 직전 818455dd, 그 전 d7bbd67f, 9753c6c9. 최신 상태 `success` | PASS |
| Vercel CLI `ls` | 최근 Production 배포 Ready(빌드 1m). 직전 Production 배포가 롤백 후보(GitHub deployments 목록의 818455dd) | PASS |
| GitHub Actions `Test` 최근 실행 | main 실행 1건 in_progress, 다수 PR 실행 queued/in_progress, 완료분은 success. 실패 연속 없음(최근 8건 기준) | PASS(관측 시점) |
| Supabase 프로젝트 상태 | Production 프로젝트 `ACTIVE_HEALTHY`, ap-south-1, PG 17 | PASS |
| Edge Functions 목록 | 8개 모두 ACTIVE: check-signup-email, send-web-push, dispatch-autocancel, kakao-login, send-alimtalk, delete-account, naver-login, send-phone-otp | PASS |
| pg_cron 작업 정의 | 5개 active: daily-notifications(`0 0 * * *`), dispatch-alimtalk / dispatch-autocancel / dispatch-web-push (`* * * * *`), dispatch-center-billing(`0 1 * * *`) | PASS |
| pg_cron 최근 실행(분 단위 3개 작업) | 최근 run 3000건(작업당 1000건 ≈ 최근 약 17시간) 전부 `succeeded`, 실패 0, 마지막 실행 18:52 UTC | PASS (단, 아래 주의) |
| pg_cron 일일 작업 2개 | 최근 3000 run 구간에 없어 판정 불가. 전체 조회는 statement timeout | NOT_MEASURED |
| 백업 | `walg_enabled: true`, `pitr_enabled: false`, 관리 API `backups` 목록 비어 있음 | 상세는 BACKUP_RECOVERY.md |

주의(중요): pg_cron 의 `succeeded` 는 "HTTP 요청을 pg_net 큐에 넣는 SQL 이 끝났다"는 뜻일 수 있어 Edge Function 의 실제 성공을 보장하지 않는다(이 저장소의 스케줄러는 net.http_post 방식). Edge Function 실행 결과 확인은 Supabase 대시보드 Function 로그가 필요하며 이번에는 NOT_MEASURED.

## NOT_MEASURED 목록과 이유
- Vercel 런타임 5xx 비율/함수 로그/사용량: 이번 조사에서 로그 조회 미수행.
- Supabase DB CPU/메모리/디스크/연결 수, API 사용량·한도: 대시보드 지표 접근 없음.
- Firebase FCM 쿼터·전송 실패율: 콘솔 접근 없음. (앱 코드 쪽 분류 로직은 supabase/functions/_shared/pushOutcome.ts 에 존재)
- Edge Function 개별 호출 성공률/지연: 로그 접근 없음.
- 일일 cron 2개의 최근 성공 시각: job_run_details 부하로 timeout (아래 발견 사항 참고).
- 도메인 등록 만료일, 요금제, 이메일(Auth SMTP) 발송 상태.
- Cloudflare 설정(WAF/캐시/SSL 모드): 접근 없음.

## 발견 사항
1. (P1) `cron.job_run_details` 가 매우 크다(테이블 전체 크기 약 423MB). 정리 작업이 없는 것으로 보이며 전체 조회가 statement timeout 으로 실패했다. 모니터링 쿼리는 `runid` 범위로 제한해야 하고, 보존 정책(예: 7일) 정리 작업 도입을 제안한다. 운영 SQL 이므로 별도 승인 필요(이번에는 SQL 파일을 만들지 않음).
2. (P1) cron 성공 지표가 Edge Function 실제 성공을 반영하지 않을 수 있다. 알림 발송 지연/실패는 `notifications.pushed_at IS NULL` 적체 수 같은 업무 지표로 봐야 한다(읽기 전용 집계 쿼리 제안은 MONITORING.md).
3. (P2) 외부 오류 수집기(Sentry 등) 없음. `lib/errorReporting.ts` 의 reporter 훅은 있으나 기본 sink 는 console 뿐이라 서버/Edge 오류는 Vercel/Supabase 로그를 직접 열어야 한다.
4. (P2) `send-alimtalk` Edge Function 의 배포 소스 경로가 개발자 로컬 워크트리로 기록되어 있다(배포 이력 추적성 낮음). 버전 23, 다른 함수는 CI 임시 경로. 배포 SHA 를 알 수 없으므로 "배포 버전 불일치" 감지가 어렵다.
5. (P3) 백업 목록이 비어 있고 PITR 비활성. BACKUP_RECOVERY.md 참고.
6. (P3) Vercel 이 아니라 Cloudflare 가 앞단에서 응답한다. Vercel 장애와 Cloudflare 장애를 구분하는 절차는 INCIDENT_RUNBOOK.md 에 추가.


## 스크립트 검증
- `scripts/ops/statusCheck.mjs`: 타임아웃(AbortSignal.timeout), 재시도(기본 총 3회, 상한 6회), 오류 분류(timeout/dns/tls/connection/http_5xx/http_429/auth/http_4xx), 비밀 마스킹(JWT/Bearer/키/이메일/전화/DB URL/쿼리 토큰), GET 만 사용. `tests/unit/opsStatusCheck.test.ts` 12건 모두 모킹 HTTP 로 통과.
- 실행: `node scripts/ops/statusCheck.mjs --base https://mwhabit.com` (읽기 전용, 스케줄 등록 없음). GitHub CI/Vercel/cron 항목은 주입 provider 가 없으면 NOT_MEASURED 로 출력한다(구현 보류 항목).
