# Batch C 상태 (푸시·자동 알림 안정화)

상태 값: TODO / IN_PROGRESS / PASS / BLOCKED / NOT_MEASURED / NEED_APPROVAL. PASS는 실제 검증한 항목만.

| ID | 항목 | 상태 | 근거 |
|---|---|---|---|
| C-1 | 알림 흐름 전수 조사 | PASS | NOTIFICATION_FLOW.md (저장소 코드/SQL 기준). 라이브 트리거/RPC 정의 대조는 NOT_MEASURED |
| C-2a | 모의 발송 테스트 작성·실행(37 케이스) | PASS | `npx vitest run tests/unit/notificationReliability` 통과 |
| C-2b | 재시도·타임아웃·429/5xx·폐기 토큰·설정 오류 처리 | PASS | 모의 검증, 기존 동작 정상 |
| C-2c | cron 이중 실행/응답 유실/부분 성공 시 중복·유실 없음 | NEED_APPROVAL | 결함 재현: NOTIF-R1(P1), R2/R3/R4(P2). 수정은 스키마·정책 변경 |
| C-3a | FCM 토큰 INVALID_ARGUMENT 처리 (#172) | PASS | 재구현 없음, 회귀 테스트로 확인 |
| C-3b | 다기기·계정 전환·토큰 갱신·설정 변경 | NEED_APPROVAL | NOTIF-R5/R5b/R5c/R6(P2), R7(P3). 인증 로직 수정 금지 범위, 계약 테스트만 추가 |
| C-3c | 실기기 수신·토큰 갱신 빈도 | NOT_MEASURED | 실기기/Firebase 접근 없음 |
| C-4a | cron 실행 이력(14일, 5개 job) | PASS | CRON_HEALTH_REPORT.md. 20160/20160 성공, 누락 0, 실패 0 |
| C-4b | cron 실제 HTTP 결과 | PASS(부분) | `net._http_response` 최근 약 6시간만 가능: 716 OK, 5초 타임아웃 4건. 이전 기간 NOT_MEASURED |
| C-4c | push 지연 p95 / 알림톡 실패율 | NOT_MEASURED | 최근 7일 notifications 표본 0건, 14일 messages 0건 |
| C-4d | 장애 감지 수단 | NEED_APPROVAL | NOTIF-R9(P3): 알림/집계 자동화는 운영 변경 또는 Batch A 연계 |
| C-5 | 저위험 서버 발송 버그 수정 | PASS(해당 없음) | 기준을 충족하는 수정 대상 없음 -> 서버 코드 변경 0 |
| C-6 | 발송 정책/대상/재시도 횟수 변경 | NEED_APPROVAL | NOTIFICATION_RELIABILITY_REPORT.md 4절 |
| CI | tsc / eslint(신규 파일) / vitest 전체 | 최종 보고 참조 | |

운영 DB/Storage/환경변수 변경: 없음. Edge Function 배포: 없음. 실제 발송: 없음. 자동 발송 중단: 없음.
