# DB 보안 강화 — SECURITY DEFINER search_path / anon 권한 (2026-12-23, 초안·운영 미적용)

> ✅ **B1·B2·B3 는 2026-12-23 운영 적용 완료(순서 2·4·5/6).** 사용자 승인 후 ChatGPT 가 실행, 재실행 금지. 적용 순서·Verify 결과·migration 이력·롤백 조건: `docs/qa/applied-sql-20261223/APPLIED.md`. 아래 본문은 적용 전 감사·초안 원문(이력 보존).

기준: main `c88ad932`, 운영 **읽기 전용** 조회(DB 쓰기 없음). 적용은 승인 후 별도 실행. 격리 PGlite 테스트 10건 통과(`tests/sql/db-hardening-20261223.test.mjs`).

## B-1. search_path 미고정 SECURITY DEFINER 15개 (전수, 소유자 모두 postgres)
모두 `public` 스키마 객체만 사용(무한정 search_path 미사용 시 `pg_temp`/타 스키마 객체 가로채기 위험). 본문 변경 없이 `ALTER FUNCTION … SET search_path = public, pg_temp` 로 고정.

| 함수 | DEFINER 사유 | 내부 검사 | 호출 경로(앱) | anon 실행 필요 | 위험 | 조치 |
|---|---|---|---|---|---|---|
| add_holiday_safe / remove_holiday_safe | RLS 우회로 예약·수업 일괄 정리 | has_permission(schedule.own.group.delete)·플랫폼관리자 | 매니저 휴무일 | 아니오 | 중 | B1+B2 |
| admin_cancel/reactivate_center_subscription, admin_set_center_subscription_plan, admin_set_center_alimtalk_addon, set_default_subscription_plan | 구독 테이블 쓰기 | is_platform_admin() | 운영자 화면 | 아니오 | 중 | B1+B2 |
| cancel_test_payment | 주문 상태 변경 | my_profile_ids()·mock 결제만 | mockPaymentApi | 아니오 | 중 | B1+B2 |
| center_review_stats | 후기 집계 | 매니저/플랫폼관리자일 때만 결과 | lib/reviews | 아니오 | 낮 | B1+B2 |
| delete_class_safe / delete_class_group_safe | 예약·수업 정리 | has_permission(schedule.*) | lib/classes | 아니오 | 중 | B1+B2 |
| manager_book_member | 예약 대리 생성 | my_managed_center_ids()·플랫폼관리자 | lib/classes | 아니오 | 중 | B1+B2 |
| manager_dashboard_summary | 매출 집계 | pass.sales.view | 매니저 홈 | 아니오 | 중 | **F1 이 소유**(search_path·anon 회수 포함) — B1/B2 제외 |
| ensure_center_member | 회원 등록 내부 헬퍼 | 없음(내부 전용) | `confirm_test_payment`/`fulfill_order` 내부만 | 아니오(이미 anon·authenticated·PUBLIC 실행 불가) | 낮 | B1 만 |
| guard_center_status_change | 센터 상태 변경 트리거 | is_platform_admin() | 트리거 `trg_guard_center_status` | 해당 없음(트리거는 호출자 EXECUTE 검사 안 함) | 낮 | B1 만 |

- `_is_owner_of_center`(SECURITY INVOKER)는 별도 초안 `docs/qa/launch-server-hardening-20261222/sql/harden_is_owner_of_center_search_path_*` 로 이미 존재(미적용). 이번 15개와 별개.
- 모든 anon 호출은 내부 검사로 이미 예외/빈 결과였다 → B2 는 **공격면 축소**이며 기능 영향 없음(authenticated·service_role 유지). 공개 조회·회원가입·OTP·예약에 쓰는 함수는 회수하지 않았다(대상 아님).

## B-2. anon 테이블 권한 실측
- public 객체 106개(테이블 103, 뷰 3) 중 87개에 anon 테이블 단위 SELECT, 대부분에 INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER까지 부여(Supabase 기본 GRANT). **RLS 가 유일한 방어선.**
- anon 으로 실제 행이 보이는 테이블(롤백 트랜잭션 안 count 조회): `classes`, `home_banners`, `products`, `rooms`, `service_categories`, `subscription_plans`, `product_sale_counts`(뷰) — 공개 센터·수업·카테고리·배너 조회에 필요 → **유지**. 나머지는 0행, `accounts`·`contracts`·`membership_transfers`·`profiles` 는 정책 하위쿼리 때문에 anon 이 42501(권한 오류)로 접근 불가.
- 쓰기 정책 130개는 모두 `auth.uid()/my_*()/has_permission()` 기반이라 anon 쓰기 불가(RLS). GRANT 만 과다.
- **B3**: anon 의 INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER 회수, authenticated 의 TRUNCATE/REFERENCES/TRIGGER(RLS 비적용 권한) 회수. SELECT 와 authenticated DML 은 **불변**. 테이블별 정확한 스냅샷(md5 `5bc5dd41…`)을 가드·롤백에 사용(권한 비균일 — 일부 테이블은 원래 권한이 없어 일괄 GRANT 롤백은 부정확).
- **미포함(의도적):** anon SELECT 일괄 회수 — RLS 정책 하위쿼리가 anon 으로 평가되어 공개 조회 정책이 깨질 수 있음(위 42501 사례). 별도 설계 필요(P3).
- 미래 테이블의 기본 GRANT(`ALTER DEFAULT PRIVILEGES`)는 변경하지 않음(권고만).

## 적용 순서·의존성 (2026-12-23 보완)
- **F1 이 `manager_dashboard_summary` 의 search_path 고정과 PUBLIC·anon 실행 회수까지 소유**한다. 따라서 B1(14개)·B2(12개)는 이 함수를 대상에서 **제외**했다. 결과: F1→B1→B2 와 B1→B2→F1 **어느 순서로 실행해도 충돌하지 않고**(F1 의 md5 가드도 깨지지 않음), B1·B2 롤백이 F1 의 설정을 되돌리지 않는다. 각 precheck/verify 는 dashboard 상태(`pre_F1` 감사 정의 / `post_F1` 고정+anon 회수)만 확인하고 그 외(`UNKNOWN`)면 false.
- 권장 순서: F1 → B1 → F3 → B2 → B3 → F2. 롤백은 정확한 역순(F2 → B3 → B2 → F3 → B1 → F1; 개별 장애는 의존성 분석 후 필요한 SQL 만). 각 단계: precheck → apply → verify → (문제 시) rollback. 앱 배포와 무관.
- B2 대상 12개(관리자·매니저 RPC), B1 대상 14개(위 12개 + `ensure_center_member`, `guard_center_status_change`).
- **B3 변경 범위(2개 역할):** anon 의 INSERT·UPDATE·DELETE·TRUNCATE·REFERENCES·TRIGGER 회수 **및 authenticated 의 TRUNCATE·REFERENCES·TRIGGER 회수**(authenticated 의 SELECT·INSERT·UPDATE·DELETE 불변). 컬럼 단위 권한(운영 29개: `centers` anon·authenticated SELECT 컬럼, `center_reviews`·`reservations.member_memo`·`messages` 상태 컬럼 등)은 건드리지 않는다.
- **유효 권한 검증:** `has_table_privilege`/`has_function_privilege`(PUBLIC·역할 상속 반영)로 apply 안의 사후 검증(실패 시 트랜잭션 취소)과 verify 모두 수행. 운영 실측: PUBLIC 쓰기 grant 0건, anon/authenticated 의 다른 역할 멤버십 없음.
- 오탐 수정: verify 가 `reservations` 테이블 단위 UPDATE 를 기대했으나 운영은 컬럼 단위(`member_memo`)만 허용 → 컬럼 단위 확인으로 교정(격리 테스트가 발견).
- Precheck 운영 실행(읽기 전용, pre_F1 상태): B1 16/16, B2 5/5, B3 3/3 true. Verify 는 미적용 상태라 일부 false(정상).
- 격리 DB 테스트 10건: 전체 순서 2종, 부분 적용·재적용·롤백, 드리프트 중단, 상속 역할, 공개 조회(anon: classes·products·centers 공개 컬럼)·anon 쓰기 차단·가입(accounts INSERT)·인증 사용자 컬럼 단위 쓰기 유지·TRUNCATE 차단, 정확한 스냅샷 롤백.
- SQL 은 `docs/qa`·`tests/sql` 에만 있고 migrations·워크플로·package scripts 어디에서도 실행되지 않음(테스트로 확인).
