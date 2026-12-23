# Batch A 상태 (운영 모니터링 및 장애 대응)

상태 값: TODO / IN_PROGRESS / PASS / BLOCKED / NOT_MEASURED / NEED_APPROVAL. PASS 는 실제로 검증한 항목만.
기준: origin/main 2e539076, 2026-12-23 18:5x UTC 조회.

| 항목 | 상태 | 근거 |
|---|---|---|
| A-1 모니터링 전수 조사 | PASS (조사 완료, 일부 지표 NOT_MEASURED) | MONITORING.md, STATUS_CHECK_REPORT.md |
| A-2 오류 로그 개선 설계 | PASS (설계 문서만, 구현 보류) | MONITORING.md 5장 |
| A-3 상태 점검 스크립트 | PASS (모킹 HTTP 단위 테스트 12건 통과; 실서버는 읽기 전용 GET 1회 수행) | scripts/ops/statusCheck.mjs, tests/unit/opsStatusCheck.test.ts |
| A-4 장애 대응 매뉴얼 | PASS (문서 작성; 실제 장애 유발/복원 시험 없음) | INCIDENT_RUNBOOK.md |
| A-4 백업 현황 | PASS (Supabase 관리 API 조회 결과 기록) / 요금제·복구 가능성은 NOT_MEASURED | BACKUP_RECOVERY.md |
| 일일 cron(daily-notifications, dispatch-center-billing) 최근 성공 | NOT_MEASURED | job_run_details 테이블이 약 423MB 로 커서 전체 조회가 statement timeout |
| Firebase 콘솔/FCM 쿼터 | NOT_MEASURED | 콘솔 접근 불가 |
| Vercel 로그/오류율/Speed Insights | NOT_MEASURED | CLI 로 런타임 로그 조회 미수행(범위 외) |
| Supabase DB 리소스(CPU/메모리/디스크) | NOT_MEASURED | 대시보드 지표 접근 없음 |
| 도메인 등록 만료일(WHOIS) | NOT_MEASURED | 조회 안 함 |
| 요금제/실제 백업 보존 기간 | NOT_MEASURED | 결제 정보 미접근 |
| 모니터링 신규 서비스 결제/스케줄 등록 | 하지 않음 | - |
