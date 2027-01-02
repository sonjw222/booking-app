# B. 예약·수강권·주문 데이터 정합성 — 상태표 (2026-12-24)

상태: TODO / IN_PROGRESS / PASS / BLOCKED / NOT_MEASURED / NEED_APPROVAL. **PASS 는 실제 실행으로 검증한 것만.**
격리 환경: PGlite(단일 연결) — Docker/Colima 미실행 상태라 건드리지 않았고, 로컬 Supabase 가 필요한 항목은 NOT_MEASURED. 운영 DB 는 어떤 쓰기도 하지 않았고 읽기 조회도 하지 못했다(아래 BLOCKED).

| ID | 항목 | 상태 | 근거 / 비고 |
|---|---|---|---|
| B-0 | 기존 테스트·적용 SQL 전수 대조 | PASS | 대조표: BUSINESS_INTEGRITY_REPORT.md §1. 중복 구현 회피 |
| B-1a | 마지막 정원 1자리(직렬화 순서) | PASS | `business-integrity-reservations.test.mjs` (운영 본문 스냅샷) |
| B-1b | 동일 회원 중복·연타·응답 유실 재시도(직렬) | PASS | 동 파일. 유니크 인덱스 직접 INSERT 방어 포함 |
| B-1c | 같은 수강권 다수 예약 | PASS(직렬) | 동 파일 |
| B-1d | 예약↔취소, 대기 자동 승급, 승급 건너뛰기 | PASS(직렬) | 동 파일 + 시드 3개×60연산 불변식 시퀀스 |
| B-1e | 진짜 병렬 경쟁(동시 트랜잭션) 전 항목 | NOT_MEASURED | PGlite 단일 연결. 기존 live-DEV 시나리오(`tests/integration/scenarios/*`)가 있으나 공유 DEV DB 쓰기라 이번에 실행하지 않음 — CONCURRENCY_TEST_REPORT.md |
| B-1f | 관리자 배치 vs 회원 예약 경합 | NOT_MEASURED | `admin_assign_reservation` 의 운영 최신 본문 미확인(저장소에 draft 가 여럿) — 운영 정의 대조 필요 |
| B-2a | 수강권 불변식: 예약/취소/반복취소/승급/환불·양도 수강권/무제한 | PASS | 동 파일 |
| B-2b | 강제취소·출석/노쇼·휴일취소·양도·만료·수동조정 | NOT_MEASURED | 운영 본문 미확인 또는 기존 live-DEV 통합 테스트가 담당(보고서 §2). 새로 만들지 않음 |
| B-3a | 직접결제 이중 확정/재시도/취소↔확정/금액·쿠폰·포인트 | PASS(직렬) | `business-integrity-orders.test.mjs` (저장소 SQL 본문) |
| B-3b | 두 관리자 진짜 동시 확정 | NOT_MEASURED | 행 잠금 + 상태 가드의 존재만 확인 |
| B-3c | selected_size 서버검증 SQL 을 운영 최신 정의와 대조 | BLOCKED | 이 워크트리/환경에 Supabase 링크 없음(`supabase db query --linked` → project ref 없음), 운영 프로젝트 ref 확정 불가 → 읽기 조회 못 함. 저장소 문서(`PRODUCTION_MAIN_SYNC_20261117.md`)는 "제안, 미적용". 대조용 읽기 쿼리는 보고서 §4 |
| B-4a | 읽기 전용 진단 SQL 설계 | PASS | `sql/business_integrity_checks_count_only_readonly.sql`(21개 check) + 상세(승인 필요) 파일 |
| B-4b | 진단 SQL 격리 검증 | PASS | `business-integrity-diagnostics.test.mjs` (정상=0, 이상치 검출, 합법 예외 비오탐) |
| B-4c | 운영 집계 COUNT 실행 | NOT_MEASURED | B-3c 와 같은 이유 + 승인 전. 실행하지 않음 |
| B-5 | 발견 결함 수정 | 해당 없음 | 확정 결함 0건 → 수정 SQL 초안 없음(`sql/DRAFT_NOT_APPLIED/` 는 빈 예약 폴더) |

## 실행한 검증
- `node --test --test-concurrency=1 tests/sql/business-integrity-*.test.mjs` → 33/33 pass
- `npx tsc --noEmit` → 오류 0 (TS 변경 없음)
- `node scripts/lint/check.mjs` → 신규 오류 0 (기존 baseline 101)
