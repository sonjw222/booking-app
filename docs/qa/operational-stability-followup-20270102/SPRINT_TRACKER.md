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


## 2차 통합 Sprint 진행 (2027-01-02)
| 항목 | PR | 상태 | 메모 |
|---|---|---|---|
| A-1 #349 보안 스캔·applyProdParity | #349 | PASS(로컬) / CI 확인 중 | 민감정보 0, 운영 자동 적용 경로 없음. S2 baseline 위 applyProdParity 중단 문제 수정 |
| A-2 #350 드리프트 | #350 | PASS | #349 합본 19+ 테스트, 변경 종류별 검출 테스트 |
| A-4 #356 수업매출 모달 QA | #356 | PASS | 12/12, 결함 1건 수정 |
| B #323 정책 구현(설계·격리) | #323 | Draft, 미적용 | #323 단독은 우회 가능 발견 → SQL-2/SQL-3 + Edge 코드(미배포) |
| C #357 날짜 경계 | #357 | 진행, #292 OPEN | 호스트 UTC 요일 의존 13곳 수정, 자정 전후 실측 NOT TESTED |
| D Hook Batch 3 | #356 | PASS(1개 화면) | progress/record, 22건 남음. classes/members 파일럿 세션 소유, subscription 결제 경로 제외 |
| E #311 | #311 | Draft 유지 | 검증 매트릭스, 실기기 BLOCKED |


## Phase 3 진행 (2027-01-02, main e12fd8c6 기준)
| 항목 | PR | 상태 | 메모 |
|---|---|---|---|
| CI 누락 원인 | #350·#323 | 해소 | main 과 충돌(CHANGELOG)이라 GitHub 이 pull_request 워크플로를 만들지 않았다. 충돌 해소(main 병합) 후 전체 CI 실행됨 |
| #323 fail-closed | #323 | Draft·미적용 | RPC 미설치 503·형식불명 500·마지막 오너/관리자 409. 실 GoTrue+PostgREST+Edge 통합 테스트 W1~W4(동시 오너 탈퇴 포함) CI 통과 |
| #323 남은 위험 | #323 | TODO | 탈퇴 계정 Storage avatars 업로드 허용(관측), 센터 폐업·관리자 이전 절차 없음 |
| #349/#350 | #349·#350 | CI 통과 | 운영 읽기 전용 재조회: 새 차이 0·확장 6. 정기 CI 는 설계만 |
| #356 Batch 4 | #356 | 진행 | staff/permissions 수정(QA 6/9→9/9), set-state-in-effect 21 |
| #357 #292 | #357 | OPEN 유지 | 경계 17개 단위 테스트, 수동 반복 workflow. 실제 자정 창 실행 NOT TESTED |
| #311 | #311 | Draft | 두 탭 동시 갱신: 회귀 없음(main 대조군 동일). 실기기 BLOCKED |
| Vercel 체크 | 일부 | 외부 한도 | Deployment rate limited(24h) — 코드 무관 |
