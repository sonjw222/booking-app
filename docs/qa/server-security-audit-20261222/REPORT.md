# 서버 보안 감사 — 카드 구독·유료 알림톡 서버 게이트 및 RLS (2026-12-22)

> ✅ **F1(`manager_dashboard_summary`)은 2026-12-23 운영 적용 완료(순서 1/6). 나머지 감사 항목은 해당 폴더 보고서 본문 참고.** 사용자 승인 후 ChatGPT 가 실행, 재실행 금지. 적용 순서·Verify 결과·migration 이력·롤백 조건: `docs/qa/applied-sql-20261223/APPLIED.md`. 아래 본문은 적용 전 감사·초안 원문(이력 보존).

기준 main `c05a3a40`, Production DB `bxntqggkfwnhcczsbqtj`(**읽기 전용 조회만**). 운영 SQL·데이터·환경변수·배포 변경 없음, 실제 결제·알림톡·SMS 발송 없음.
범위 밖: NICEPAY(Draft #254·#260·#263), 계좌이체 스위치(OFF 유지), 결제 승인 API(`/api/payments/*`)의 PG 로직.

## 결론 요약
| 심각도 | 건수 | 비고 |
|---|---|---|
| **P0** (실제 권한 우회·민감정보 노출) | **0** | 확인되지 않음 |
| **P1** (악용 가능한 서버 권한 결함) | **0** | 구독·알림톡 서버 게이트는 UI 우회 호출을 차단함 |
| **P2** (잠재적 보안 개선) | **3** | F1 매출 통계 RPC 권한 세분화(수정 SQL 초안·테스트 포함), F2 알림톡 규칙·템플릿 쓰기 권한 세분화, F3 구독 행의 카드 컬럼 조회 범위 |
| **P3** (문서·테스트·위생) | **3** | F4~F6 |
- 취약점이 있다고 단정하지 않았다. F1 은 정의 + 격리 DB(PGlite) 재현으로 "구조적으로 확인", 운영 계정으로 실제 호출은 하지 않았다. F2·F3 은 정책 정의만 확인(재현 안 함).

## 1. 카드 구독 서버 권한 (B-2)
| # | 질문 | 결과 | 근거 |
|---|---|---|---|
| 1 | 일반 센터 오너가 직접 RPC 로 플랜 변경? | **불가**(42501) | 운영 `center_change_own_subscription_plan` 에 출시 게이트: 플랫폼 운영자이거나 `center_subscriptions.billing_review_override=true` 센터만 통과. PGlite 회귀 6건 |
| 2 | 일반 센터 오너가 직접 구독 취소? | **불가**(42501) | 운영 `center_cancel_own_subscription` 동일 게이트 |
| 3 | BILLING OFF 에서 API 직접 호출 차단? | **차단** | `/api/billing/confirm`: 호출자 JWT 검증 + 센터 오너 확인 → 전역 OFF 이면 심사 센터만 통과, 그 외 403 `billing_disabled`(Toss 호출·DB claim 이전). `/api/billing/charge-due`: `x-cron-secret` 불일치 401, 전역 OFF 면 청구·상태 변경 없이 200 |
| 4 | 플랫폼 관리자 기능 유지? | **유지** | `admin_set_center_subscription_plan`·`admin_cancel/reactivate_center_subscription`·`admin_set_center_alimtalk_addon` 모두 `is_platform_admin()` 필요 |
| 5 | 심사 예외가 일반 사용자로 확장? | **아님** | 예외는 행 단위 플래그(현재 1개 센터). 플래그 변경은 트리거 `enforce_billing_review_override_admin_only`(운영자만)와 테이블 쓰기 정책 부재로 오너가 직접 켤 수 없음(PGlite) |
| 6 | 결제 수단 변조로 서버 결제 시작? | **불가** | `customerKey === center-${centerId}` 재확인 + 오너 확인 + 게이트가 Toss 호출보다 먼저 |
| 7 | 다른 센터 ID 지정? | **거부** | RPC: `_is_owner_of_center(p_center_id)`(심사 센터 오너가 일반 센터 ID 를 지정해도 거부 — PGlite), API: 센터 오너 확인 |
| 8 | 기존 구독·결제 이력 영향? | **없음** | 감사에서 쓰기 없음. `center_subscriptions` 는 쓰기 정책 없음(SELECT 만) |

## 2. 유료 알림톡 권한 (B-3)
| # | 질문 | 결과 | 근거 |
|---|---|---|---|
| 1 | 일반 센터 관리자가 API 직접 호출로 발송? | **권한(`message.alimtalk.view`) 없으면 불가** | `send-alimtalk` v23(2026-10-28 배포, 커밋 `8b9430ed` 시각과 일치): JWT → 계정 → 센터 활성 매니저 → 호출자 JWT 로 `has_permission` → 애드온(`center_subscriptions.alimtalk_addon`) 확인. 단위 테스트 `sendAlimtalkPermission.test.ts` |
| 2 | 권한 없는 스태프? | 403 | 위와 동일(조회 오류는 500 fail-closed) |
| 3 | 다른 센터 대상? | 403 | 대상 센터의 활성 매니저만. 공통 템플릿은 플랫폼 운영자만 |
| 4 | UI OFF 와 서버 권한 일치? | **일치** | 서버는 UI 플래그가 아니라 권한·애드온으로 판단. 애드온은 운영자 RPC 로만 설정 |
| 5 | 기존 시스템 자동 알림 차단 위험? | 없음 | service_role(크론) 경로는 별도 신뢰. 이번 감사는 변경 없음 |
| 6 | 운영자·심사 경로 정상? | 정상 | 플랫폼 운영자 통과 |
- 큐 직접 INSERT 우회: `messages` INSERT 정책은 `sms/lms`(`message.sms.send`)·`push`(`message.push.send`)뿐이고 **알림톡 채널 INSERT 정책 없음** → 클라이언트가 알림톡 행을 만들 수 없음. 규칙 평가 함수 `evaluate_notification_rules` 는 `anon`·`authenticated` 실행 불가(크론 전용).
- TODO 의 "send-alimtalk 배포 승인 대기" 는 **이미 배포됨**(위) — TODO 정정.

## 3. RLS 감사 (Issue #18) — 운영 읽기 전용
| 점검 | 결과 |
|---|---|
| RLS 꺼진 public 테이블 | **0** |
| `true`/무조건 쓰기 정책(INSERT/UPDATE/DELETE/ALL) | **0**, `anon` 대상 쓰기 정책 **0** |
| `anon` 이 민감 테이블 조회 | accounts·profiles·reservations 권한 거부, center_members·payments·orders·memberships·messages·center_payout_accounts·center_settlement_accounts·center_subscriptions·account_center_permissions·manager_centers·point_accounts·coupons·notification_logs **0행** |
| 인증 없이 열린 SELECT 정책 | 13개 — 공개 카탈로그(`home_banners`·`service_categories`·`subscription_plans`) 및 `center_rows_visible` 등 가시성 함수 경유(`rooms`·`center_reviews`·로그인 사용자 한정 정책) |
| `reservations` 회원 UPDATE | `member_memo` 컬럼 권한만(2026-10-03 QA 결함 해소) |
| 구독 RPC | 위 §1 |
| 교차 센터·권한 상승(로그인 사용자) | 정책 정의상 `my_managed_center_ids()`/`has_permission()` 경유. **운영 계정으로 실제 교차 센터 호출은 하지 않음(BLOCKED)** — 저장소의 PGlite 권한 테스트(`staff-account-search-privacy`·`reservations-*privileges*`·`center-insert-guard` 등)가 해당 격리 검증을 담당 |

## 4. 발견 사항
### F1 (P2) 매출 통계 RPC `manager_dashboard_summary` — 매출 조회 권한 미검사
- 운영 정의: 호출자가 센터의 **활성 매니저이기만 하면**(`my_managed_center_ids`) 오늘·월·기간 매출·미수금·결제수단별 합계를 반환. 화면은 `pass.sales.view` 로 카드를 숨기지만 서버는 막지 않음. `payments` 직접 조회에는 `pass.sales.view` 가 필요 → **불일치**.
- 범위: 같은 센터 내부 스태프(합계만, 개별 결제·타 센터 아님). 타 센터 매니저·비로그인은 이미 거부.
- 재현: PGlite 에 운영 정의 원문을 올려 권한 없는 스태프·`deny` 스태프가 합계를 받는 것을 확인(테스트 `tests/sql/dashboard-summary-permission.test.mjs`).
- 수정 SQL 초안(미적용): `docs/qa/server-security-audit-20261222/sql/fix_manager_dashboard_summary_sales_permission_20261222_proposed.{sql,precheck.sql,verify.sql,rollback.sql}` — `has_permission(p_center_id,'pass.sales.view') OR is_platform_admin()` + `search_path` 고정 + `anon` 실행 회수. 오너·권한 보유 스태프·운영자 결과는 수정 전과 동일(테스트). 화면은 이미 카드를 숨기므로 사용자에게 보이는 변화 없음.
- **운영 적용 필요**: 예(P2, 출시 차단은 아님). 적용은 별도 승인 후 ChatGPT 가 실행.

### F2 (P2) 알림톡 자동 규칙·템플릿 쓰기 권한 세분화 부족
- `notification_rules`(ALL)·`alimtalk_templates`(INSERT/UPDATE/DELETE) 정책이 `my_managed_center_ids()` 만 요구 — `message.alimtalk.*` 권한이 없는 스태프도 자동 규칙을 만들면 시스템이 `messages` 를 생성해 발송 큐에 올릴 수 있음(발송 시점에 애드온·템플릿 승인은 확인). 센터의 애드온이 켜진 경우에만 비용 발생. 화면은 `useCenterPermissionGate` 로 가림.
- 재현하지 않았고 SQL 도 작성하지 않았다 — 규칙이 알림톡 외 채널을 쓰는지, 권한 키 체계(`message.alimtalk.view` 하나로 쓰기까지 허용할지)에 대한 제품 결정이 필요. 결정 후 정책 교체 SQL 을 별도 작성 권장.

### F3 (P2) 구독 행의 카드 관련 컬럼이 센터 매니저 전원에게 조회됨
- `center_subscriptions` SELECT 정책 `센터 구독 조회` = 활성 매니저 전원 + 컬럼 권한이 전체. 청구키(`billing_key`·`billing_customer_key`), `card_last4`, `card_company` 포함. 현재 `billing_key` 가 있는 행 **1건**(심사 센터). 청구키는 Toss 시크릿 없이는 사용할 수 없지만 최소 노출 원칙에 어긋남.
- 권장: 청구키 컬럼에서 `authenticated` SELECT 회수 또는 오너 전용 조회 RPC. 카드 구독 UI 노출 전(BILLING ON 전)에 처리. 이번에는 SQL 작성하지 않음(앱의 `lib/centerSubscription.ts` 컬럼 사용 영향 분석 필요).

### F4 (P3) SECURITY DEFINER 함수 위생
- 211개 중 `search_path` 미고정 15개(그중 14개는 `anon` 실행 가능, 모두 내부 권한 검사 있음 — `admin_*`·`manager_*`·`add_holiday_safe` 등), `anon` 실행 가능 92개(권한 검사 참조 없음 92 중 다수가 트리거·공개 조회·OTP 함수). 고정된 `search_path = public` 도 `pg_temp` 를 후순위로 두지 않아 임시 객체 가림 가능성이 이론상 있으나, 클라이언트가 임의 SQL·DDL 을 실행할 경로가 없어(PostgREST) 악용은 확인되지 않음.
- 권장: 후속 일괄 위생 SQL(미고정 15개 고정, 사용하지 않는 `anon` 실행 회수). 별도 승인.

### F5 (P3) 저장소–운영 기록 불일치
- 운영에 적용한 구독 RPC 게이트 SQL(`fix_owner_subscription_rpc_launch_gate_20261222_proposed.*`)이 `main` 에 없고 `docs/launch-server-hardening-20261222` 브랜치에만 있음 → 문서 PR 로 병합 권장. 이 PR 은 운영 정의 스냅샷(`tests/sql/live-subscription-rpcs-20261222.sql`)과 회귀 테스트를 추가해 보완.
- `check-signup-email` 은 `verify_jwt=false` 공개 엔드포인트(가입 전 이메일 확인 의도) — 계정 열거 가능성 점검 권장(미검증).

### F6 (P3) `anon` 컬럼 권한이 넓음(방어 심층)
- 민감 테이블에 `anon` 컬럼 SELECT 권한이 넓게 남아 있으나 RLS 정책이 없어 실제로는 0행/거부. 권한 회수로 방어 심층 강화 가능(별도 SQL).

## 5. 이번 PR 의 변경
- 테스트(앱 코드 변경 없음): `tests/sql/subscription-rpc-launch-gate.test.mjs`(6), `tests/sql/dashboard-summary-permission.test.mjs`(9), 운영 정의 스냅샷 `tests/sql/live-subscription-rpcs-20261222.sql`.
- 문서·SQL 초안: 이 보고서, `docs/qa/server-security-audit-20261222/sql/*`(미적용).
- TODO 정정 + 신규 P2 항목, CHANGELOG.

## 6. 적용 순서(승인 후)
1. (선택·P2) F1 수정 SQL: `precheck` → 본문 → `verify`. 문제 시 `rollback`.
2. F2·F3 은 제품 결정 후 별도 SQL.
3. F5: `docs/launch-server-hardening-20261222` 브랜치 문서 PR 병합.

## BLOCKED / 한계
- 운영 계정으로 한 로그인 사용자 교차 센터·권한 상승 실호출, 알림톡·결제 실발송, Toss 결제는 하지 않았다.
- `/api/payments/*`·NICEPAY 경로는 이번 범위가 아니다.
