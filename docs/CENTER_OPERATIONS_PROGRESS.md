# 센터 운영 진행 현황

## Batch 상태

| Batch | Task ID | PR | HEAD | 상태 | SQL | 운영 반영 |
|---|---|---|---|---|---|---|
| Phase 0 | OPS-001·002 | 이 문서 PR | — | PR_OPEN | NO | — |
| A 회원 UX·성능 | OPS-101~106,108,109 | #364 | 990d4ffd | PR_OPEN | NO | 미반영 |
| B CSV | OPS-107, 501, 507 | #365 (#364 위) | 7ddc82bb | PR_OPEN | NO | 미반영 |
| C~E 데이터 이전 | OPS-201~212 | — | — | DESIGNING | YES | 미반영 |
| F~H 수강권 | OPS-301~311 | — | — | DESIGNING | YES | 미반영 |
| I~K | OPS-602·603, 508~512, 407·408 | — | — | NOT_STARTED | 일부 | 미반영 |

## 다른 세션과의 분리

| PR | 영역 | 이 Sprint 의 처리 |
|---|---|---|
| #358 #360 #362 | 예약 취소·출석·대리 예약·회원 300명·환불 | `app/manager/classes`, `lib/classes.ts`, `app/manager/page.tsx` 수정하지 않음 |
| #356 | 수업매출 Hook | `class-revenue` 수정하지 않음 |
| #347 | 터치 영역 | `globals.css` 수정하지 않음 |
| #343 | push claim | 발송 엔진 수정하지 않음 |
| #311 | 인증 저장소 | 인증 코드 수정하지 않음 |
