# Real Center Pilot QA & Stabilization — Sprint Tracker

기준: 시작 main `91c5555e`, 작성 시점 main `6f7b16b1`(문서 병합). 환경: **격리 Postgres 17 + PostgREST**(S2 baseline #349, 미병합) + 모의 auth 게이트웨이. 운영 DB 조회·변경 없음. Realtime·Storage·Edge Function·SMS/푸시는 검증하지 않음.

## 중복 확인
이번 변경 파일과 겹치는 열린 PR 없음(2027-01-02 파일 목록 대조). 다른 세션 담당: #349·#350(스키마), #323, #317·#318(#354), #292(#357), #274(#356), #296/#311, #341·#342, #343, #352(payments 유니크), #353, 성능·a11y·마스킹·백업.

## Batch
| Batch | 상태 | 근거 / 남은 것 |
|---|---|---|
| A 합성 환경 | PASS | 2센터, 스태프 6, 회원 50, 수강권 변형. 프라이빗·쿠폰·포인트 이력 데이터 없음 |
| B 센터 초기 설정 | IN PROGRESS | 등록·룸·역할·상품·수업·휴무·설정 격리(함수). 이미지 업로드·입력 검증 UI·반복 수업 일괄 수정 NOT TESTED |
| C 기존 회원 온보딩 | FAIL(도입 제약) | 앱 계정 없는 회원 등록 불가, 일괄 가져오기 없음. 검색·등록·중복·동명이인·다중 센터는 PASS |
| D 수강권 | IN PROGRESS | 지급·연장·제한·음수 방지 PASS. 휴면 정지 NOT TESTED, 횟수 수정·회수 UI 없음, 셀프 환불 정책 FAIL |
| E 회원 예약 | FAIL→수정 | 새 센터 회원 취소 불가(수정), 취소 마감 설정 미적용(SQL) |
| F 출석 | FAIL→수정 | 비차감 취소 +1·대기 미승급(SQL), 홈 명단 시작 전 확인 누락(수정) |
| G 직접결제 | PASS | pending→확정 1회, 자동 완료 없음, 카드 메뉴 미노출. 쿠폰·포인트·환불 UI NOT TESTED |
| H 매출·정합성 | PASS(표본) | 화면 합계 = DB 합계. 월 경계·환불 혼합 NOT TESTED |
| I 권한 | FAIL→수정 | manager_book_member 권한 누락(SQL). 센터 간 접근·매출·지급 차단 PASS |
| J UI/UX | PASS(브라우저) | 320px 라이트·다크 17화면 넘침·pageerror 없음, 연타 중복 없음. 오프라인·느린 응답 NOT TESTED |
| K 규모 | FAIL→수정 | 1,000명에서 배정 대상 300명만 표시(수정). 아래 표 |
| L 실기기 | NOT TESTED | 기기 없음 |
| M 문서 | PASS | 이 폴더 |

## 결함
| ID | 등급 | 내용 | 조치 | 운영 적용 |
|---|---|---|---|---|
| D1 | P1 | 운영 설정을 저장한 적 없는 센터에서 회원 취소 실패("취소 조건을 확인하지 못했어요") (#218 이후) | `lib/cancelPreview.ts` + 단위 테스트 | 앱 배포 |
| D2 | P1 | 수업의 취소 마감이 0으로 저장돼 센터 설정 미적용 | `fix_class_cancel_deadline_regression_20270102.sql` | SQL |
| D3 | P1 | 비차감 예약 취소 시 남은 횟수 +1 | `fix_manager_attendance_cancel_integrity_20270102.sql` | SQL |
| D4 | P2 | 직원이 확정 예약 취소 시 대기 미승급 | 위와 같은 파일 | SQL |
| D5 | P1 | 권한 없는 직원이 대리 예약·차감, 비회원도 대상 | `fix_manager_book_member_permission_20270102.sql` + 버튼 숨김 | SQL+배포 |
| D6 | P2 | 예약 대상 회원이 300명에서 잘림 | `lib/classes.ts` 전량 조회 | 앱 배포 |
| D7 | P3 | 관리 홈 명단에서 시작 전 출석이 확인 없이 처리 | `app/manager/page.tsx` | 앱 배포 |
| O1 | P2 정책 | 현장 수납 수강권의 회원 셀프 환불 | 결정 필요(테스트 1건 의도적 실패로 유지) | - |
| O2 | P3 | 서버는 시작 전 출석 허용 | 기록만 | - |

## 규모 측정(로컬 단일 사용자, 운영 용량 추정 아님)
| 회원 | 회원 목록 | 배정 대상 | 월 수업 300 | 매출 목록(2×) | 대기 주문 |
|---|---|---|---|---|---|
| 30 | 530ms | 498ms | 75ms | 20ms | 491ms |
| 100 | 528ms | 515ms | 73ms | 39ms | 500ms |
| 300 | 554ms | 532ms | 78ms | 87ms | 532ms |
| 1000 | 741ms(15요청) | 589ms(수정 전, 300명만) | 72ms | 652ms | 594ms |

같은 정원 10 수업에 30명 동시 예약: 확정 10, 중복 0, 초과 차감 0.

## 재현
```
scripts/pilot-qa/reset.sh                 # 수정 전 상태(운영 동기화 정의)
PILOT_EXTRA_SQL="$(ls fix_*20270102.sql | tr '\n' ' ')" scripts/pilot-qa/reset.sh
npx vitest run --config vitest.pilot.config.ts
```
브라우저: `PILOT_BROWSER_WORLD=1` 로 40-browser 실행 → `node scripts/pilot-qa/gateway.mjs` + 게이트웨이를 가리켜 빌드한 `next start -p 3217` → `node scripts/pilot-qa/browserFlows.mjs`.

## SQL 적용 순서(승인 필요)
세 파일은 서로 다른 함수라 독립적. 각각 precheck → fix(1회) → verify. md5 가드로 기준이 다르면 중단. rollback 후 원본 md5 복원을 격리에서 확인. 선택: `sql/backfill_class_cancel_deadline_20270102.sql`(기존 수업 값, 별도 승인).

## PR (모두 Draft, 병합 안 함)
- [x] #358 예약·출석 수정 + SQL 초안 — CI 전체 통과
- [x] #360 예약 대상 회원 300명 제한 — CI 통과(E2E 1/4 는 러너 포트 충돌 후 재실행 통과)
- [x] #362 QA 자동화·문서(이 PR). 파일럿 테스트는 #358·#360 병합 전에는 해당 항목이 실패한다.

## 검증 요약
| 검증 | 결과 |
|---|---|
| TSC · build | 통과 |
| ESLint | 신규 0(기존 101) |
| Vitest | 3,652 통과 / 10 skip |
| 파일럿(격리 DB, SQL 초안 적용) | 46 통과 / 1 실패(O1 정책) / 1 skip |
| 브라우저(Chromium) | 17/17 |
| Integration · SQL 회귀 · E2E | PR CI |
