# 운영 SQL 6건 적용 완료 기록 (2026-12-23)

사용자 승인 후 **ChatGPT 가 Supabase Production 에 실행**했다(이 저장소·Claude 세션은 실행하지 않음). 아래 순서로 적용, 총 Precheck 40/40·최종 Verify 41/41 통과. 모든 적용 후 6개 Verify 를 재실행해 전체 통과를 확인했고 Supabase migration 이력이 생성됐다. **이 SQL 들은 재실행 금지**(가드가 중단시키지만 실행하지 않는다).

| 순서 | SQL | 파일(원문 보존) | Precheck | Verify | migration 이력 |
|---|---|---|---|---|---|
| 1 | F1 매출 조회 권한 강화(`manager_dashboard_summary`) | `docs/qa/server-security-audit-20261222/sql/fix_manager_dashboard_summary_sales_permission_20261222_proposed.*` | 4/4 | 9/9 | 20261223071529 `fix_manager_dashboard_summary_sales_permission_20261222` |
| 2 | B1 SECURITY DEFINER search_path 고정 14개 | `docs/qa/db-hardening-20261223/sql/harden_definer_search_path_20261223_proposed.*` | 16/16 | 5/5 | 20261223072012 `harden_definer_search_path_20261223` |
| 3 | F3 카드 청구키 컬럼 접근 제한 | `docs/qa/f3-billing-columns-20261222/sql/fix_center_subscriptions_billing_key_column_access_20261222_proposed.*` | 5/5 | 7/7 | 20261223072018 `fix_center_subscriptions_billing_key_column_access_20261222` |
| 4 | B2 관리자 RPC 12개 anon·PUBLIC 실행 회수 | `docs/qa/db-hardening-20261223/sql/revoke_anon_execute_manager_admin_rpcs_20261223_proposed.*` | 5/5 | 5/5 | 20261223072024 `revoke_anon_execute_manager_admin_rpcs_20261223` |
| 5 | B3 테이블 쓰기·구조 권한 회수(anon 6종, authenticated TRUNCATE·REFERENCES·TRIGGER) | `docs/qa/db-hardening-20261223/sql/revoke_anon_table_write_grants_20261223_proposed.*` | 3/3 | 9/9 | 20261223072029 `revoke_anon_table_write_grants_20261223` |
| 6 | F2 알림톡 규칙·템플릿 쓰기 권한 강화 | `docs/qa/f2-alimtalk-permissions-20261222/sql/fix_alimtalk_rules_templates_write_permission_20261222_proposed.*` | 7/7 | 6/6 | 20261223072146 `fix_alimtalk_rules_templates_write_permission_20261222` |

## Git 대조 (2026-12-23 읽기 전용 재검증, main `9753c6c9` 기준)
- 6개 `.verify.sql` 을 운영에 읽기 전용으로 재실행: **9/9 · 5/5 · 7/7 · 5/5 · 9/9 · 6/6 = 41/41 true**.
- `supabase_migrations.schema_migrations` 에 위 6개 이름이 20261223071529~20261223072146 로 존재.
- 추가 확인: SECURITY DEFINER 중 search_path 미고정 **0개**(적용 전 15개); `manager_dashboard_summary` search_path=`public, pg_temp`·anon 실행 회수·NULL 방어; 공개 조회 anon SELECT(`classes`·`products`·`home_banners`·`subscription_plans`·`rooms`·`service_categories`, `centers` 공개 컬럼) 유지; authenticated 의 `accounts`·`profiles`·`center_members` DML 유지; 청구키 2컬럼 authenticated 조회 불가·`card_last4` 조회 가능·service_role 유지; 알림톡 쓰기 정책 4개가 `message.alimtalk.view` 사용·크론 `evaluate_notification_rules` 는 DEFINER 유지; 계좌이체 서버 스위치 OFF·입금계좌 0건.
- **F1 실제 운영 함수 NULL 방어 확인(ChatGPT 읽기 전용 직접 확인)**: 권한 검사 구문은 `if not (coalesce(has_permission(p_center_id, 'pass.sales.view'), false) or coalesce(is_platform_admin(), false)) then` — 정확한 NULL 방어 구문 검사 true, anon 실행 차단 true. 앞서 Claude 의 추가 문자열 검사 false 는 검색 문자열이 실제 구문과 달랐던 **검사 방식 불일치**이며 운영 함수 수정은 필요 없다.
- 실제 토큰·청구키·개인정보는 조회하지 않았다(권한 여부·정의 구문만).

## 롤백 조건·경로 (적용 후에도 유효)
| SQL | 롤백 파일 | 조건 |
|---|---|---|
| **전체 역순: F2 → B3 → B2 → F3 → B1 → F1** (적용 순서 F1 → B1 → F3 → B2 → B3 → F2 의 정확한 역순) | 각 `*.rollback.sql` | 적용 후 `permission denied`·`relation does not exist`·로그인/예약/가입 실패 등 정상 기능 장애, 또는 Verify 재실행 false |
- **개별 장애 원칙**: 전체를 되돌리지 않는다. 장애 원인 SQL 의 의존성(어느 SQL 이 어느 객체를 소유하는지 — 예: F1 이 `manager_dashboard_summary` 소유, B1·B2 는 제외, B3 는 테이블 권한)을 분석해 **필요한 SQL 만** 롤백한다. 롤백 SQL 도 운영 실행 전 사용자 승인 필요.
- F1 롤백은 매출 권한 결함(P2)을 복구시키므로 마지막 수단. B1·B2 롤백은 F1 설정을 되돌리지 않는다. B3 롤백은 적용 전 테이블별 권한 스냅샷(md5 `5bc5dd41…`) 기준으로 정확히 복구.

## 격리 환경(CI) 재현 범위
`docs/qa/applied-sql-20261223/ISOLATED_ENV.md` 참고.
