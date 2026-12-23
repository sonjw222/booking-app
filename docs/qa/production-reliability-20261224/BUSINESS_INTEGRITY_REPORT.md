# 예약·수강권·주문 데이터 정합성 보고서 (B, 2026-12-24)

범위: 테스트·진단 SQL·문서만 추가. 앱 코드·정책·SQL 정책·기존 테스트/fixture(#324 baseline, #292 `kst-rpc-boundaries*`) 변경 없음. 운영 DB·Storage·환경변수 변경/조회 없음. SQL 실행 필요: **NO**.

## 1. 기존 검증 대조(중복 구현 회피)
| 영역 | 이미 있는 검증 | 이번에 추가한 것 |
|---|---|---|
| 예약 KST 경계·마감·승급 날짜 | `tests/sql/kst-rpc-boundaries.test.mjs`(#292, 운영 md5 대조) | 건드리지 않음. 같은 운영 스냅샷 fixture 를 **읽기 전용**으로 재사용 |
| 예약 자격·수강권 규칙 | `reservation-integrity`, `reservation-rules-live-defs`, `waitlist-membership-consumed`(PGlite) | 불변식(정원/중복/차감) 시퀀스 검증 |
| 병렬 경쟁 | `tests/integration/scenarios/reservation-concurrency|waitlist-promotion|admin-member-concurrency`(공유 DEV 대상) | 실행하지 않음(NOT_MEASURED). 직렬 불변식 + 구조 전제 고정 |
| 출결/수강권 무결성 | `manager-set-attendance-membership-integrity.test.ts`(ATT-SEC-A~K, live DEV), `cancel-reservation-refunded-membership.test.ts` | 재구현 안 함 |
| 주문·결제 | `tests/unit/orderIssuanceAndAutoBooking|orderPointLifecycle|pgPaymentLifecycle`(**SQL 문자열 정적 검사**), `payment-lifecycle`·`order-amount-verification`(live DEV) | **동작 검증(PGlite)** 신규: 이중 확정·쿠폰·포인트·취소 경합 |
| selected_size 검증 | `tests/unit/ordersSelectedSizeValidation.pglite.test.ts` | 재구현 안 함 |

## 2. B-2 수강권 횟수 불변식 매트릭스
| 이벤트 | 상태 | 근거 |
|---|---|---|
| 예약(차감 1) / 대기(차감 0) | PASS | reservations 테스트 |
| 취소 환급 1회 / 반복 취소 거절 | PASS | 동 |
| 대기 승급 시 차감 1회 | PASS | 동 |
| 환불·양도 수강권의 취소 환급 제외 | PASS | 동(+기존 live 테스트) |
| 무제한(NULL) 유지 | PASS | 동 |
| 늦은 취소 차감(환급 없음) | PASS(기존) | kst-rpc-boundaries |
| 강제취소(`admin_cancel_reservation`) | NOT_MEASURED | 운영 본문 미확인 |
| 출석/노쇼/되돌리기 | 기존 live DEV 테스트(ATT-SEC-F/G/H) — 이번 미실행 | NOT_MEASURED(내가 실행 안 함) |
| 휴일 취소·휴일 삭제 복원 | NOT_MEASURED | 별도 함수·fixture 필요 |
| 수강권 양도·환불·만료·수동 조정 | NOT_MEASURED | 운영 본문 대조 필요. 진단 SQL DI-03/DI-08c 로 사후 탐지 설계 |

## 3. 주문·결제 결과(저장소 SQL 본문 실행, 직렬)
PASS: 정상 발급(수강권1·결제1·done) / 이중 확정·재시도는 `already_done`(수강권·결제 불변) / 금액 불일치 거절 후 pending 유지 / 상품 가격 변경 후에도 snapshot 금액 / 취소↔확정 어느 방향도 한쪽만 성립(`cancelled→done` 불가, `done→cancelled` 불가) / 쿠폰 이중 사용 거절·타 회원·타 센터 쿠폰 거절 / 포인트: 주문당 1회 차감(already_used)·부족 거절·원장 없는 points_used 주문 거절·취소 시 1회 복원·재취소 이중 복원 없음·취소 주문에 재사용 불가 / 주문↔수강권↔결제 1:1 및 매출 합계 일치.

### 관찰(결함 단정 아님, 정책 판단 필요)
| # | 우선순위(제안) | 내용 | 근거 | 현재 대응 |
|---|---|---|---|---|
| O-1 | P3 | 같은 회원·상품의 pending 주문 2건이 모두 발급 가능(중복 주문 제약 없음). 재구매가 합법일 수 있어 정책 사안 | `[CHARACTERIZATION]` 테스트 | 수정 안 함. 진단 SQL 로 가시화만 |
| O-2 | P2 | `payments.order_id` 유니크 제약 없음 → 함수 밖(수기 등록 등)에서 같은 주문 결제가 중복되면 DB 가 막지 않음. 발급 함수 경로는 주문 행 잠금+done 가드로 안전 | `[CHARACTERIZATION]` 테스트, 저장소 SQL grep(유니크 없음) | **운영에 실제 중복이 있는지는 미확인**(DI-07 미실행). 있으면 부분 유니크 인덱스 제안(별도 승인) |
| O-3 | 정보 | `fulfill_order` 는 만료된 고정일 상품 pending 주문도 발급 — **의도된 설계**(fix_expired_fixed_date_products_20261031.sql 헤더) | 헤더 + 테스트 | 변경 없음 |
확정 결함(재현된 오작동): **0건**. 따라서 expected-fail 테스트도 없다.

## 4. selected_size 서버 검증 — 운영 최신 정의 대조 (B-3)
- 저장소 상태: `add_orders_selected_size_validation_20261109_proposed.sql`(+rollback/verify) = **제안·미적용**(docs/TODO.md, `PRODUCTION_MAIN_SYNC_20261117.md`). PGlite 단위 테스트 존재.
- 운영 대조: **BLOCKED** — 이 환경은 Supabase 미링크(`Cannot find project ref`)이고 계정에 프로젝트 2개가 보이나(하나는 INACTIVE CI) 운영 ref 를 확정할 수 없어 조회하지 않았다. 추측으로 링크/조회하지 않음. **적용 여부 불명 → "TODO 정정 필요 여부" 판단 보류.**
- 승인 후 읽기 전용으로 확인할 쿼리(SELECT 만):
```sql
select exists (select 1 from pg_trigger where tgname='orders_validate_selected_size' and not tgisinternal) as trigger_exists,
       (select md5(prosrc) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='orders_validate_selected_size') as fn_md5;
```
  트리거가 있으면 TODO 의 "미적용" 기록을 정정하고 verify 파일을 읽기 전용으로 재실행(재적용 금지). 없으면 현행 "제안" 유지.

## 5. B-4 진단 SQL
- `sql/business_integrity_checks_count_only_readonly.sql` — 21개 check(DI-01~12), **COUNT 만 출력**(식별자·PII 없음), 각 check 에 합법 예외 주석. 운영 실행은 아직 안 함(NOT_MEASURED), 승인 후 1회 실행 권장.
- `sql/business_integrity_checks_detail_readonly_NEEDS_APPROVAL.sql` — 식별자(UUID)만, 행당 20건 제한. **운영 실행 금지, 승인 후 필요한 check 만.**
- `tests/sql/business-integrity-diagnostics.test.mjs` — 정상=0, 심은 이상치 검출, ADMIN_FREE·환불 결제행 비오탐, SELECT 전용·개인정보 컬럼 미조회 정적 검사.
- 자동 수정 없음. 수정 SQL 은 `sql/DRAFT_NOT_APPLIED/`(현재 비어 있음)에만, 승인 전 미적용.
- 한계: 진단 SQL 의 컬럼명은 저장소 SQL 기준이며 운영 실제 스키마와 다를 수 있다 → 운영 실행 전 컬럼 존재를 읽기 전용으로 확인.

## 6. 남은 위험/후속
1. (P2) 운영에서 DI-07·DI-09b·DI-01~03 집계를 승인 후 1회 실행해 실데이터 중복/초과 여부 확인.
2. (P2) 로컬 Supabase(Docker) 가능 시 기존 병렬 시나리오를 격리 스택에서 실행(공유 DEV 오염 회피).
3. (P3) `payments(order_id)` 부분 유니크 인덱스, 중복 pending 주문 정책 — 정책 결정 필요.
4. admin_assign_reservation / admin_cancel_reservation / 휴일·양도·조정 RPC 의 운영 최신 본문 확보 후 동일 방식 불변식 테스트 추가.
