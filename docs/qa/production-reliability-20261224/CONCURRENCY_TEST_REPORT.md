# 예약 동시성 테스트 보고서 (B-1, 2026-12-24)

## 결론(요약)
- **직렬화된 모든 시나리오에서 정원 초과·활성 예약 중복·수강권 이중 차감/이중 환급이 발생하지 않음**을 운영 `reserve_class`/`cancel_reservation` 본문 스냅샷으로 확인(PASS).
- **진짜 병렬(동시 트랜잭션) 경쟁은 이번 환경에서 측정하지 못했다(NOT_MEASURED).** PGlite 는 단일 연결이라 두 트랜잭션이 동시에 진행하지 않는다. "동시성 통과"로 보고하지 않는다.
- 병렬 안전성의 **구조적 전제**는 본문에서 확인: ① `reserve_class` 가 수업 행을 `FOR UPDATE` 로 잠근 뒤 정원(count)을 계산 → 같은 수업의 동시 예약은 직렬화 ② 수강권 행 `FOR UPDATE`(READ COMMITTED 재평가로 `remaining_count > 0` 재검사) ③ 취소는 예약 행 `FOR UPDATE` 후 `status='cancelled'` 가드(중복 취소 거절) ④ DB 유니크 인덱스 `unique_active_reservation(class_id, profile_id) where status in (confirmed, waitlisted)` 가 함수 우회 INSERT 까지 차단. 이 전제는 `구조 전제` 테스트가 본문 변경(회귀) 시 깨지도록 고정한다.

## 시나리오별 결과
| 요청 시나리오 | 방법 | 결과 |
|---|---|---|
| 마지막 1자리에 여러 회원 | 순차 호출: 1번 confirmed, 2번 waitlisted | PASS(직렬). 병렬 NOT_MEASURED |
| 동일 회원 중복/연타/응답 유실 재시도 | 같은 호출 반복: 2번째부터 `이미 예약` 거절, 예약 1건·차감 1회 | PASS(직렬). 병렬은 수업 행 잠금 + 유니크 인덱스(직접 INSERT 테스트로 확인) |
| 예약↔취소 | 취소 1회 환급, 반복 취소 거절, 타인 취소 거절 | PASS(직렬). 병렬 NOT_MEASURED |
| 대기 자동 승급 | 1순위만 승급·1회 차감·순번 해제, 소진 대기자 건너뜀, 승급 불가 시 정원 비움, 대기자 자가취소 | PASS(직렬) |
| 같은 수강권 다중 예약 | 잔여 1 로 3개 수업: 1건 성공, 잔여 0 미만 없음 | PASS(직렬) |
| 임의 순서 | 시드 3개×60연산(예약/취소/타인취소/반복취소), 매 단계 불변식 검사 | PASS |
| 관리자 배치 ↔ 일반 예약 | `admin_assign_reservation` 운영 최신 본문 미확인(저장소에 `fix_private_class_capacity_and_concurrency_draft_proposed` 등 draft 다수) | NOT_MEASURED |
| 네트워크 단절 자체 | 재현 불가(재시도 시 중복 없음으로 대리 검증) | 대리 검증 PASS |

## 기존 병렬 검증(재구현하지 않음)
`tests/integration/scenarios/reservation-concurrency.test.ts`(SCN-P1-01/02/03/05/07/11: 더블클릭·마지막 자리·이중 취소·대기 승급·재시도), `waitlist-promotion.test.ts`, `admin-member-concurrency.test.ts`(정원 변경↔예약)이 **공유 DEV Supabase** 에 대해 실제 동시 호출을 한다. 공유 DEV 오염 위험(메모리: shared fixture pollution)과 운영 금지 규칙 때문에 이번 Sprint 에서는 실행하지 않았다. 로컬 Supabase(Docker) 가 가능해지면 이 시나리오를 격리 스택에서 돌리는 것이 정석(후속 과제).

## 발견
- 재현된 결함 없음. 관찰: 동일 수강권을 서로 다른 수업에서 동시에 쓰는 경우, 수업별 잠금은 서로 달라 직렬화되지 않고 수강권 행 잠금 + 조건 재평가에 의존한다(READ COMMITTED 의 `FOR UPDATE` 재평가). 설계상 안전하나 PGlite 로는 입증 불가 → 병렬 NOT_MEASURED 로 남김.

## 재현
`PGLITE_MODULE=<pglite 경로> node --test tests/sql/business-integrity-reservations.test.mjs` (CI 의 `npm run test:sql` 에 자동 포함).
