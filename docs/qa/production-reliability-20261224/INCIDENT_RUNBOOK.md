# 장애 대응 및 복구 매뉴얼 (A-4)

공통 원칙: 먼저 영향 범위 확인 -> 읽기 전용 진단 -> 가장 작은 되돌림. 운영 SQL, 환경변수 변경, Edge Function 배포, 시크릿 재발급은 담당자 승인 후에만 실행한다. 기능을 제거/축소해서 장애를 숨기지 않는다. 결제(카드/계좌이체)와 유료 알림톡은 장애 대응 중에도 켜지 않는다. 이 매뉴얼의 절차는 실제 장애 유발 시험으로 검증하지 않았다(문서 검토 수준).

## 0. 1차 확인 (3분)
```bash
node scripts/ops/statusCheck.mjs --base https://mwhabit.com   # 홈/로그인/상품/TLS
gh api repos/sonjw222/booking-app/deployments --jq '[.[]|select(.environment=="Production")][0:3]|map({created_at,sha:.sha[0:8]})'
vercel ls                       # 최근 배포 상태
gh run list --limit 8           # CI
supabase projects list          # Production 프로젝트 status
```
응답 헤더에 `server: cloudflare`, `x-vercel-id` 가 보이면 Cloudflare -> Vercel 경로. 5xx 의 출처가 Cloudflare(52x)인지 Vercel 인지 먼저 구분한다.

## 1. Vercel 배포 후 장애
- 증상: 배포 직후 오류율 증가/화면 오류.
- 확인: 최신 Production 배포 SHA 와 직전 SHA(위 명령). 빌드 로그, 함수 로그.
- 조치: 직전 Ready Production 배포로 Instant Rollback(대시보드 또는 `vercel rollback`, 승인 후). 원인 커밋은 Git revert PR 로 정정(main 직접 푸시 금지 규칙 준수).
- 주의: DB 마이그레이션이 같이 나갔다면 코드 롤백이 DB 와 호환되는지 확인(각 SQL 에 rollback_*.sql 존재 여부).
- 사후: 롤백 사유와 시각 기록, 재발 방지 테스트 추가.

## 2. Supabase DB 장애
- 증상: 전 화면 데이터 로드 실패, 500/타임아웃.
- 확인: `supabase projects list` 의 status, 대시보드 Reports(NOT_MEASURED), Supabase status 페이지. 연결 한도/느린 쿼리 여부.
- 조치: 외부 장애면 대기 및 공지. 느린 쿼리/락이면 해당 세션 종료(승인 후, 읽기 전용 진단 먼저). 데이터 복원은 BACKUP_RECOVERY.md 의 확인 선행. 로그에 DB URL/키가 섞이지 않게 공유 시 마스킹.
- 주의: 마이그레이션 중 장애면 3장 "잘못된 SQL" 로 이동.

## 3. 잘못된 SQL 적용
- 확인: 적용한 파일과 시각, `verify_*.sql` 결과.
- 조치: 해당 파일의 `rollback_*.sql` 을 사전 점검 후 실행(승인). `CREATE OR REPLACE FUNCTION` 은 이후 마이그레이션이 같은 함수를 덮어썼는지 확인한 뒤 재적용(옛 fix 파일 재적용 시 최신 정의가 퇴행할 수 있음).
- 금지: DROP/TRUNCATE/WHERE 없는 DELETE 를 즉흥 실행. 데이터 훼손 의심 시 먼저 쓰기를 멈추고 백업 상태 확인(BACKUP_RECOVERY.md).

## 4. 로그인 장애
- 확인: /login 응답 실측, Supabase Auth 상태, 소셜(kakao-login / naver-login Edge Function ACTIVE 여부 `supabase functions list`), 세션 저장소 관련 최근 배포.
- 조치: 최근 배포 롤백 후보 검토(1장). 소셜만 실패하면 해당 제공자 장애/시크릿 만료 여부 확인(시크릿 교체는 승인). 이메일 로그인이 되는지로 범위를 좁힌다. 실제 계정으로 로그인 시험은 하지 않고 테스트 환경에서 재현.
- 참고: 인증 안정화는 별도 작업(#311 등) 범위이므로 코드 수정은 그쪽과 조율.

## 5. 예약/취소 장애
- 확인: 오류 문구 유형(권한/정원/마감/타임아웃), 최근 `reserve_*`/`cancel_*` 함수 마이그레이션, DB 락.
- 조치: 코드 문제면 1장 롤백. DB 함수 문제면 3장. 정원 초과·중복 차감 의심 시 읽기 전용 집계로 범위만 파악(개별 회원 식별자를 보고서에 남기지 않음), 보정은 승인 후 별도 SQL.
- 대기 승급/자동 취소 지연이면 8장 cron 과 `dispatch-autocancel` 확인.

## 6. 이미지 Storage 장애
- 확인: 공개 이미지 URL GET 상태, Supabase Storage 상태, 버킷 정책 변경 이력(`fix_storage_bucket_*`).
- 조치: 일시 장애는 대기. 정책 오류면 rollback SQL(승인). 파일 삭제/버킷 변경 금지. 파일 복구 가능성은 NOT_MEASURED(BACKUP_RECOVERY.md).

## 7. 알림 발송 장애 (푸시/알림톡)
- 확인: `supabase functions list` 에서 send-web-push / send-alimtalk ACTIVE, cron 3개(`dispatch-web-push`, `dispatch-alimtalk` 매분) 최근 성공(2장 쿼리 후보), 미발송 적체 집계.
- 동작 이해: 푸시는 `pushOutcome.ts` 규칙에 따라 일시 실패는 30분까지 재시도, 전부 stale/영구 실패면 종료, FCM 시크릿 누락/인증 실패는 `unavailable` 로 재시도 대상. 따라서 FCM 설정 문제는 "적체 증가" 로 나타난다.
- 조치: Firebase 서비스계정 키 만료/폐기 확인(콘솔, NOT_MEASURED). 시크릿 교체는 승인. 테스트용 실제 발송 금지(실제 사용자에게 도달함).
- 알림톡: 유료 기능 비활성 정책 유지. 발송 프록시(ALIGO_PROXY_*) 장애는 외부 서비스 장애로 분류.

## 8. cron(pg_cron) 장애
- 확인: `select jobname, schedule, active from cron.job;`(5개 기대) 와 runid 제한 조회. `succeeded` 는 큐 적재 성공일 수 있음.
- 조치: 비활성/삭제 시 해당 `add_*scheduler.sql` 로 재등록(승인; 같은 이름 재호출은 덮어씀). 대량 실행 후 일괄 알림 폭주 가능성 확인.

## 9. 운영 도메인 장애
- 확인: statusCheck(HTTP/TLS), `dig +short mwhabit.com`, 응답 헤더로 Cloudflare/Vercel 구분, 인증서 만료일(현재 2027-02-04).
- 조치: DNS 변경은 승인 필요. Vercel 도메인 설정/Cloudflare 설정 확인(접근 권한 NOT_MEASURED). 인증서 만료 21일 전부터 경고 대상. 최후 수단으로 Vercel 기본 도메인(*.vercel.app)을 임시 공지에 사용 가능(소셜 로그인 리다이렉트/결제 return URL 은 동작하지 않을 수 있음).

## 10. GitHub 접근 장애
- 영향: PR/CI/배포 연동 불가. 이미 배포된 서비스는 영향 없음.
- 조치: GitHub status 확인. 긴급 수정 필요 시 로컬에서 빌드 검증 후 `vercel` CLI 수동 배포(승인 필요, Production 직접 배포는 정책상 별도 승인). 저장소 사본은 모든 개발 PC 의 클론이 보유.

## 11. 소통
사용자 공지 문구는 사실만(증상, 영향 기능, 진행 중). 원인 미확정 상태에서 데이터 안전을 단정하지 않는다. 사후 보고에 NOT_MEASURED 항목 명시.
