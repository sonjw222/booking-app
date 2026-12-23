# DB 보안 강화 — SECURITY DEFINER search_path / anon 권한 (2026-12-23, 초안·운영 미적용)

기준: main `c88ad932`, 운영 **읽기 전용** 조회(DB 쓰기 없음). 적용은 승인 후 별도 실행. 격리 PGlite 테스트 5건 통과(`tests/sql/db-hardening-20261223.test.mjs`).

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
| manager_dashboard_summary | 매출 집계(F1 별도 PR 적용 예정) | pass.sales.view | 매니저 홈 | 아니오 | 중 | B1(F1 적용 **후**)+B2 |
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

## 적용 순서(전부 승인 후, 각각 독립)
1. F1(#307 SQL) 적용 후 B1 (`manager_dashboard_summary` 의 설정이 CREATE OR REPLACE 로 초기화되는 것을 피하기 위함)
2. B2 → B3. 각 단계: precheck → apply → verify → (문제 시) rollback. 앱 배포와 순서 무관.
- Precheck 운영 실행 결과(읽기 전용): B1 16/16 true, B2 4/4 true, B3 3/3 true.
