# F3 — 구독·카드 관련 민감정보 접근 권한 (2026-12-22)

> ✅ **F3 청구키 컬럼 접근 제한은 2026-12-23 운영 적용 완료(순서 3/6).** 사용자 승인 후 ChatGPT 가 실행, 재실행 금지. 적용 순서·Verify 결과·migration 이력·롤백 조건: `docs/qa/applied-sql-20261223/APPLIED.md`. 아래 본문은 적용 전 감사·초안 원문(이력 보존).

**운영 SQL 미실행.** 초안: `sql/fix_center_subscriptions_billing_key_column_access_20261222_proposed.{sql,precheck,verify,rollback}.sql`. 운영 읽기 전용 Precheck 5개 모두 true. 실제 청구키 값은 조회·출력·기록하지 않았다(운영에서는 컬럼 존재·권한·건수만 확인, 테스트는 더미 문자열).

## 1. 참조 경로 전수 조사
| 컬럼 | 쓰는 곳(코드) | 읽는 주체 |
|---|---|---|
| `billing_key`, `billing_customer_key` | `app/api/billing/confirm`(발급·저장), `app/api/billing/charge-due`(정기 청구), `lib/payments/server/nicepay/subscriptionReviewRuntime.ts`(심사 런타임) | **전부 service_role(서버)**. 브라우저 코드 참조 0건(소스 계약 테스트로 고정). `lib/centerSubscription.ts` 는 주석에서만 언급 |
| `card_last4`, `card_company` | 서버가 저장(`confirm`), 화면: `app/manager/subscription`(오너 전용 화면), `app/admin/subscriptions`(운영자) | `lib/centerSubscription.ts` 명시 컬럼 조회(`SELECT_COLUMNS`) — 청구키 제외 |
| 기타 읽기 | `billing_review_override`(`fetchCenterBillingReviewOverride`), `alimtalk_addon`(Edge Function·service_role) | — |
- **`select *`/인자 없는 select**: 브라우저 코드 0건(소스 계약 테스트). 임베디드 조인(`center_subscriptions(...)`) 0건.
- DB 쪽 의존: `center_subscription_charges` 조회 정책(서브쿼리: id·center_id), invoker 트리거 `enforce_{product,member,room,staff}_limit`(plan_id·center_id 만), SECURITY DEFINER 구독 함수 7개(소유자 권한 — 영향 없음), 뷰 0개.

## 2. 결함(P2, 재현·확인)
운영 `authenticated`·`anon` 에 테이블 단위 SELECT 가 있고 RLS 정책 `센터 구독 조회`(센터 활성 매니저·플랫폼 관리자)만이 행을 제한 → **센터 스태프라도 REST 로 `billing_key`·`billing_customer_key` 컬럼을 읽을 수 있다**(격리 DB 재현: 오너·스태프·플랫폼 관리자). 앱 화면은 선택하지 않지만 서버가 막지 않음. 운영 현황: 청구키가 있는 행 1건(심사 센터). 청구키는 토스 시크릿 없이 단독 사용 불가이므로 즉시 악용 가능성은 낮으나 최소 노출 원칙 위반.

## 3. 접근 계약 (수정 후)
| 주체 | 상태·플랜·다음 결제일·애드온·심사 플래그 | 마스킹 카드(`card_last4`·`card_company`) | **청구키 2종** |
|---|---|---|---|
| 일반 회원 | 불가(RLS) | 불가 | 불가 |
| 일반 스태프(센터 매니저) | 자기 센터만 조회 | 자기 센터만 조회(현행 유지) | **불가(42501)** |
| 권한 보유 스태프 | 위와 동일(구독 권한 키 없음) | 동일 | **불가** |
| 센터 오너 | 자기 센터 조회, 변경은 RPC 게이트 | 조회(구독 화면 표시) | **불가** |
| 플랫폼 관리자 | 전체 조회(운영 현황) | 조회 | **불가**(필요 시 service_role 서버 경로) |
| service_role(청구 서버) | 전체 | 전체 | **읽기·쓰기 유지** |
| anon | 불가 | 불가 | 불가(테이블 SELECT 자체 회수) |

## 4. SQL 요지 및 영향
- anon·authenticated 테이블 단위 SELECT 회수 → authenticated 에 청구키 2개를 제외한 **15개 컬럼 단위 SELECT** 부여. RLS 정책·INSERT/UPDATE 권한·service_role 권한·함수·트리거 불변.
- 안전장치(같은 트랜잭션): 컬럼 구성이 감사 시점과 다르면 중단(새 컬럼이 GRANT 에서 누락되는 사고 방지), 이미 회수된 상태면 중단(재적용 방지), service_role SELECT 없으면 중단.
- **유지보수 영향**: 앞으로 `center_subscriptions` 에 컬럼을 추가하면 컬럼 단위 GRANT 도 같이 추가해야 화면에서 읽힌다(`select *` 불가). 마이그레이션 작성 규칙에 추가 필요.
- 격리 DB 8건: 재현·청구키 직접·`select *`·집계 조건 접근 거부(오너·스태프·플랫폼 관리자·타 센터·anon), 화면 컬럼·플랜 조인·RLS 범위 유지, service_role 읽기·갱신, invoker 한도 트리거·청구내역 정책·DEFINER RPC 회귀 없음, Precheck/Verify, 안전장치 2종, 롤백.

## 5. 후속(적용 대상 아님)
- 카드 마스킹 정보를 오너 전용으로 더 좁히려면 `card_*` 컬럼 GRANT 회수 + 오너 전용 조회 RPC + `lib/centerSubscription.ts`·운영자 화면 수정이 필요 → 별도 설계(P3).
- Supabase 기본 GRANT(authenticated 의 TRUNCATE·TRIGGER 등)는 PostgREST 로 노출되지 않아 악용 경로 없음 — 전반 권한 정리는 P3 별도.
- `NEXT_PUBLIC_BILLING_ENABLED`·카드결제 OFF 유지. 이 작업은 카드결제 활성화와 무관하다.

## 6. 적용 순서(승인 후 ChatGPT)
Precheck(5개 true) → SQL → Verify(7개 true) → 문제 시 Rollback(`grant select ... to anon, authenticated`). 앱 배포와 순서 무관(앱은 청구키를 읽지 않음).
**BLOCKED**: 운영 계정으로 한 REST 호출(금지)·카드결제 실거래.
