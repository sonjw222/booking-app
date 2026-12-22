# 수강권 예약조건 강제 — 독립 QA 결과 (2026-10-03)

기준: `origin/main` = `8fcd775`. QA 전용 브랜치 `qa/reservation-rules-matrix-20261003` (앱 코드 수정 없음, 테스트/QA helper/문서만).
판정 원칙: 예약조건이 있는 수강권 = whitelist(규칙 사이 OR, 필드 null=와일드·아니면 정확 일치, bound 요일/시간은 AND). 규칙 0개 = 자유이용.

## 예약 flow (Production 라이브 함수 정의 기준)
- UI 후보: `usable_memberships_for_classes`(예약 모달) — 수업명 **정확 일치**(`r.class_title = cls.title`), `product_kind='pass'`, status active, 횟수/기간/시작일, bound 일치.
- 달력 필터: `filter_eligible_class_ids` → `is_membership_eligible_for_class` — 수업명 **LIKE '%규칙%'** (부분 일치).
- 서버 예약: `reserve_with_membership`(지정) / `reserve_class`(자동 선택) → `is_membership_eligible_for_class` + 센터/상태/횟수/기간. 관리자 경로 `manager_book_member`/`admin_assign_reservation`은 규칙을 보지 않음(권한 필요, 회원 호출은 거부됨).
- reservations: 회원 INSERT 정책 없음(직접 INSERT 차단), 그러나 **본인 row UPDATE 정책(메모용)이 전체 컬럼 UPDATE를 허용**.

## Findings
| ID | 등급 | 내용 |
|---|---|---|
| F1 | CRITICAL(스펙 §8 기준: UI 숨김·서버 허용) | 서버 판정이 수업명을 LIKE 부분 일치로 비교. 규칙 `정규반`이 `정규반 심화`를 허용, 규칙 `정규`·`%`·`_`는 사실상 전체/부분 허용. UI 후보(`usable_memberships_for_classes`)는 정확 일치라 숨기지만 서버 reserve는 성공. 재현: Production QA S1~S4, PGlite FINDING-F1/F1b. 위치: `is_membership_eligible_for_class`(add_membership_rules.sql 계열 LIKE). |
| F2 | HIGH / 제품 정책 결정 필요 | `pass_selection_mode='selected'` 수업에서 허용 목록에 있는 상품은 예약조건을 무시(P1-17 override). 규칙(월 19 정규)과 다른 수업(월 20 정규, 화 19 정규)도 예약됨. UI 후보도 동일하게 허용(일치). |
| F3 | CRITICAL(UI 숨김·서버 허용) | 대여권(goods) 수강권으로 수업 예약 가능, 대여권 횟수가 수업 예약에 차감됨. `is_membership_eligible_for_class`/`reserve_*`에 `product_kind` 검사 없음(UI 후보는 pass만). |
| F4 | CRITICAL | 회원이 본인 `reservations` row를 PostgREST UPDATE로 `class_id`(다른 요일/다른 센터 수업 포함), `membership_id`, `status`를 변경 가능. 취소 후 `status='confirmed'` 되살리면 횟수 차감 없이 예약 부활. 원인 추정: `reservations` 본인 메모 수정 UPDATE 정책 + authenticated 전 컬럼 UPDATE grant, 컬럼 가드 트리거 없음. |
| F5 | MEDIUM | 만료/시작일 비교가 DB `current_date`(UTC) 기준 — KST 00~09시에 KST 어제 만료 수강권이 예약됨. |
| F6 | MEDIUM(관찰) | `manager_grant_product`는 상품 규칙에 없는 bound 요일(예: 규칙은 월/수인데 화)도 지급 → 어떤 수업에도 못 쓰는 수강권 발급 가능. |
| F7 | LOW(관찰) | `usable_memberships`(단수형)는 `starts_at` 미검사/`expires_at` null 제외 등 `usable_memberships_for_classes`와 조건이 다르나 앱에서 호출하지 않음. 달력(`filter_eligible_class_ids`, 부분 일치)과 모달(정확 일치)이 서로 다른 수업명 기준. |

통과(0 mismatch): 17개 수강권 × 22개 수업 matrix(다른 요일/시간/제목/요일+시간 bound/모든 시간·요일 wildcard/혼합/기간권/무제한/횟수 선택형), 다른 회원 수강권·프로필, 다른 센터, expired/paused/refunded/transferred(지정+reserve_class 자동선택), remaining 0, 시작일 미래, 기간 만료(3일 전), 회원 직접 INSERT/memberships UPDATE/규칙·허용목록 변경 차단, 관리자 RPC 직접 호출 거부, 구매 시 요일/시간 변조(주문 트리거 거부), bound 저장, 규칙 변경 후 UI==서버(live rules, snapshot 없음), 판매정지·soft delete 후 기존 보유자 정상 + 신규 구매/지급 차단, 중복/동시 예약(1건·1회 차감), remaining=1 동시 3곳(1건), 대기(미사용 거부/사용 시 waitlisted·미차감), 취소 복구(이중 취소·관리자 이중 취소 +1 한 번), KST 자정 경계.

## 실행
`npm run qa:production:reservation-rules` (환경: `QA_ENV_FILE`, `QA_TARGET_PROJECT_REF`, `QA_PRODUCTION_ACK=1`).
격리 QA 센터(is_internal)와 보조 QA 센터 안에서만 fixture 생성, 실행 id로만 정리(afterAll try/finally), 정리 후 잔여 행 0 검증. 보고 JSON은 `.qa-state/reservation-rules-report.json`(gitignore).
PGlite: `PGLITE_MODULE=… node --test tests/sql/reservation-rules-live-defs.test.mjs` (라이브 함수 스냅샷 `tests/sql/live-eligibility-defs-20261003.sql`, FINDING 항목은 todo).

## 2026-12-22 갱신
- Findings F1(수업명 부분 일치)·F1b(LIKE 와일드카드)·F2(지정 상품 override)·F3(product_kind 미검사)는 운영에서 수정됨(`is_membership_eligible_for_class` 읽기 전용 확인). 스냅샷을 `tests/sql/live-eligibility-defs-20261222.sql` 로 갱신하고 해당 테스트 4건의 todo 를 제거해 회귀 테스트(`FIXED-*`)로 전환.
- `reservations` 본인 UPDATE 는 운영에서 컬럼 권한(`member_memo` 만)으로 제한돼 있음.
