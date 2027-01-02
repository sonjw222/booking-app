# 센터 운영 진행 현황

## Batch 상태

| Batch | Task ID | PR | HEAD | 상태 | SQL | 운영 반영 |
|---|---|---|---|---|---|---|
| Phase 0 | OPS-001·002 | 이 문서 PR | — | PR_OPEN | NO | — |
| A 회원 UX·성능 | OPS-101~106,108,109 | #364 | 990d4ffd | PR_OPEN | NO | 미반영 |
| B CSV | OPS-107, 501, 507 | #365 (#364 위) | 7ddc82bb | PR_OPEN | NO | 미반영 |
| C~E 데이터 이전 | OPS-201~212 | #368 (#367 위), 화면 #371 (#365 위) | 1a877b8b · 0e5576fd | PR_OPEN (초안, 계정 연결은 승인 필요) | YES | 미반영 |
| F~H 수강권 | OPS-301~307 | #367 | 40bbb619 | PR_OPEN (SQL만) | YES | 미반영 |
| I 일괄 변경 | OPS-602·603 | #374 (#364 위) | ab72a582 | PR_OPEN (기본 OFF) | NO | 미반영 |
| J 장부 내보내기 | OPS-508~510 (511·512 미착수) | #373 (#365 위) | — | PR_OPEN (기본 OFF) | NO | 미반영 |
| K 변경 알림 | OPS-408 (407 미착수) | #372 (#367 위) | 265a16d7 | PR_OPEN (SQL만) | YES | 미반영 |
| Phase 5 통합 검증 | SQL 시나리오만 | #368 위 통합 테스트 PR | — | 부분 (화면 E2E 미검증) | — | — |

## SQL 적용 순서 (승인 후, 모두 기본 OFF)

1. #358 의 `fix_admin_assign_membership_guard_20270102.sql` (다른 세션) — add_offline_members 보다 먼저. 반대 순서면 #358 가드가 중단
2. `add_center_ops_foundation_20270103.sql`
3. `add_membership_management_20270103.sql`
4. `add_offline_members_20270103.sql`
5. `add_member_import_20270103.sql`
6. `add_class_change_notify_20270103.sql`

각 단계의 precheck·verify·rollback 파일은 해당 PR 에 있다.

## 다른 세션과의 분리

| PR | 영역 | 이 Sprint 의 처리 |
|---|---|---|
| #358 #360 #362 | 예약 취소·출석·대리 예약·회원 300명·환불 | `app/manager/classes`, `lib/classes.ts`, `app/manager/page.tsx` 수정하지 않음 |
| #369 #370 | 직접결제 환불, 지급 안내 (파일럿 QA) | 환불 코드 수정하지 않음 |
| #356 | 수업매출 Hook | `class-revenue` 수정하지 않음 |
| #347 | 터치 영역 | `globals.css` 수정하지 않음 |
| #343 | push claim | 발송 엔진 수정하지 않음 |
| #311 | 인증 저장소 | 인증 코드 수정하지 않음 |
