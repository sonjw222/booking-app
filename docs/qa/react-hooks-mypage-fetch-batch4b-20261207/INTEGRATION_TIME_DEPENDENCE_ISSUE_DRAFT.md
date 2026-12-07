# [P3] 로컬 격리 스택 Integration 이 KST 자정 전후 간헐 실패 — manager-set-attendance-membership-integrity 등 (기존, 수정 전 main 동일)

**우선순위**: P3(시험 인프라). 앱 동작·결제·운영 데이터 영향 없음.

## 증상
`npm run test:integration`(로컬 격리 스택, 새 스택 직후)이 KST 자정 전후(23:40~00:03)에 다음처럼 실패한다.
- 2026-12-06 23:58(main `20b71eb1`): 6개 파일 20건(auto-book-membership-security, class-cancel-deadline-override, daily-book-limit-wiring 등)
- 2026-12-07 00:03(main): `manager-set-attendance-membership-integrity.test.ts` 10건
- 오류: `테스트 수강권 생성 실패: new row violates row-level security policy for table "memberships"` (`tests/integration/setup.ts:698`)
같은 코드가 다른 시각에는 통과: 12-06 오후 328/328, 23:51·23:54 통과, 12-07 16:53 328/328. GitHub CI(UTC 러너)는 같은 시각에도 통과했다.

## 재현 조건
새 스택(`scripts/qa/reviewPath/stack.sh down → up`, `scripts/isolated/bootstrapEphemeral.mjs`) 직후 전체 실행, 위 시각대. 해당 파일만 단독 실행하면 시각과 무관하게 실패(파일 순서 의존).

## 관찰
- 실패 지점은 `userB` 세션의 `createTestMembership`(회원은 `memberships` INSERT RLS 가 없어 "통합테스트 수강권" 행이 이미 있어야 admin UPDATE 경로로 통과). 앞선 파일이 그 행을 만들어 둔다는 순서 의존.
- PR/브랜치와 무관(수정 전 main 에서 동일).

## 가설(미확정)
(1) 순서 의존 픽스처 + 자정 부근에서 앞선 파일의 수업·수강권 생성이 달라짐(`hoursFromNow`·KST 일자 계산) (2) 시각대별 DB 상태 차이.

## 제안
시각을 고정(가짜 시계 또는 날짜 주입)한 재현으로 원인 확정 → 파일 독립 픽스처(각 파일이 필요한 수강권을 스스로 보장)로 수정. 시각을 바꿔 돌리는 것만으로 해결로 보지 않는다.

참고: `docs/TODO.md`(P3 통합 테스트 시각 의존), `docs/qa/react-hooks-mypage-fetch-batch4b-20261207/REPORT.md` §7.
