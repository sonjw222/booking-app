# 운영 신뢰성 Sprint 트래커 (2026-12-24)

상태: TODO / IN_PROGRESS / PASS / BLOCKED / NOT_MEASURED / NEED_APPROVAL. **PASS 는 실제로 검증한 항목만.** 모든 PR 은 Draft(병합·운영 반영 금지). 시작 main `2e539076`. 각 Batch 상세는 해당 PR 의 `*_STATUS.md` 참고(공통 문서 CHANGELOG/TODO 는 이 트래커 PR 에서만 다룸).

| Batch | PR | 상태 | 요약 |
|---|---|---|---|
| A 운영 모니터링·장애 대응 | #328 | PASS(문서·스크립트·mock 테스트) / 일부 NOT_MEASURED | 읽기 전용 점검 스크립트(GET 전용·timeout·재시도·마스킹, vitest 12/12), 모니터링·런북·백업 문서 |
| B 예약·수강권·주문 정합성 | #327 | PASS(직렬화 PGlite 33/33) / 병렬 경합·운영 대조 NOT_MEASURED·BLOCKED | 확인된 결함 0건, 읽기 전용 점검 SQL 2종(운영 실행은 승인 필요) |
| C 알림 안정화 | #326 | PASS(mock 테스트 37개) / 실기기·Edge 로그 NOT_MEASURED | 결함 R1~R9 재현만(수정 없음, 전부 NEED_APPROVAL) |
| D QA 자동화 | #329 | PASS(preflight 24 테스트) / Docker 경로 NOT_MEASURED | 호스트 자동화 이슈 2건 NEED_APPROVAL |
| E 의존성·개인정보 | #325 | PASS(감사) / 벤더 권고 대조 NOT_MEASURED | 패키지·이력 변경은 NEED_APPROVAL |

## 우선순위 발견 사항 (수정·운영 조치는 하나도 하지 않음)
- **P1** `send-web-push` 행 점유(claim) 없음 → cron 중첩 시 중복 발송 가능(NOTIF-R1), pg_net 5초 timeout 4/720건 관측. 수정은 스키마+Edge 재배포 → NEED_APPROVAL.
- **P1** QA 호스트 자동화: 오래된 `github-access` 알림이 약 6시간마다 ntfy 로 반복 발송, 발송 실패 시 15초 간격 재시도(백오프 없음). 호스트 설정 변경 → NEED_APPROVAL(즉시 완화안은 D 보고서).
- **P1** `cron.job_run_details` 약 423MB·보존 정책 없음, 백업 목록 비어 있음·PITR 꺼짐(플랜/권한 여부 미확인 — 대시보드 확인 필요).
- **P1** next 16.2.10 critical 권고(수정 16.5.3), dompurify 3.4.12 high(3.5.2) — 앱 사용 경로상 영향 낮음~중간 평가, 업그레이드는 별도 PR·승인.
- **P1** 공개 저장소에 운영자 개인 이메일 13개 파일·운영 SQL/RLS/cron 구조 노출 → 이력 정리·비공개 전환은 NEED_APPROVAL.
- **P2** 수강/주문: `payments.order_id` 유니크 제약 없음(경로상 락으로 보호, 운영 중복 여부 미확인), 알림 R2~R6, 오류 응답에 raw `error.message`, CSP/SRI 없음, 외부 오류 수집기 없음.
- **BLOCKED** B: `selected_size` SQL 운영 정의 대조와 운영 COUNT 진단 — 이 워크트리에서 Supabase 링크 없음(운영 ref 확정 불가).

## 이번 Sprint 에서 하지 않은 것
운영 SQL·데이터·Storage·env 변경, 실제 푸시/알림톡/SMS/ntfy 발송, Edge 배포, 스케줄 등록, 패키지·lockfile 변경, Colima/볼륨 변경, 테스트 삭제·완화.
