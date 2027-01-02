# 운영 안정화 후속 Sprint 트래커 (2027-01-02)

상태: TODO / IN PROGRESS / PASS / BLOCKED / NOT TESTED. 시작 main `c226b84f`(이후 다른 세션 병합으로 전진).
원칙: 운영 DB 읽기 전용, 운영 SQL·Edge 배포·환경변수 변경 없음, 카드/계좌이체 OFF 유지, NICEPAY #254/#260/#263 미변경, Colima/볼륨 미변경(가드 규칙 준수).

| 작업 | PR | 상태 | 메모 |
|---|---|---|---|
| A-1 운영↔baseline 차이 조사 | #349 | PASS | 669건 → 6건(확장). 공유 DEV 비교는 BLOCKED |
| A-2 baseline 동기화 | #349 | PASS | PGlite + CI 전 구간 통과(Integration·E2E 4/4·SQL 회귀) |
| B 드리프트 검사 자동화 | #350 | PASS | CI 전 구간 통과. 운영 대상 정기 CI 는 승인 필요 |
| C #323 보완 | #323 | PASS(Draft) | SQL 보강·테스트 11/11·CI 통과. 운영 미적용, 정책 2건 승인 대기 |
| D 가입·탈퇴 브라우저 QA | #354 | PASS | 24/24, 결함 없음. OTP·실기기 BLOCKED |
| E #292 날짜 경계 | #357 | IN PROGRESS | 운영=baseline 시간 판정 동일, 테스트 17→34. 원인 미확정·자정 전후 실측 NOT TESTED |
| F #274 Hook Batch 2 | #356 | PASS(1개 화면) | 26→24. 나머지 화면은 보류 |
| G #311 후속 | #311 | PASS(Draft) | main 병합·QA 19/19. 병합 금지(실기기·정책 승인) |
