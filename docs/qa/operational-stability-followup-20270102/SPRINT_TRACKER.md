# 운영 안정화 후속 Sprint 트래커 (2027-01-02)

상태: TODO / IN PROGRESS / PASS / BLOCKED / NOT TESTED. 시작 main `c226b84f`(이후 다른 세션 병합으로 전진).
원칙: 운영 DB 읽기 전용, 운영 SQL·Edge 배포·환경변수 변경 없음, 카드/계좌이체 OFF 유지, NICEPAY #254/#260/#263 미변경, Colima/볼륨 미변경(가드 규칙 준수).

| 작업 | PR | 상태 | 메모 |
|---|---|---|---|
| A-1 운영↔baseline 차이 조사 | #349 | PASS | 669건 → 6건(확장). 공유 DEV 비교는 BLOCKED |
| A-2 baseline 동기화 | #349 | IN PROGRESS | PGlite 검증 PASS, CI 격리 스택 결과 대기 |
| B 드리프트 검사 자동화 | #350 | PASS(로컬) | 정기 CI 는 승인 필요 |
| C #323 보완 | #323 | TODO | |
| D 가입·탈퇴 브라우저 QA | - | TODO | |
| E #292 날짜 경계 | - | TODO | A CI 통과 후 |
| F #274 Hook Batch 2 | - | TODO | |
| G #311 후속 | #311 | TODO | 병합 금지(실기기·정책 승인) |
