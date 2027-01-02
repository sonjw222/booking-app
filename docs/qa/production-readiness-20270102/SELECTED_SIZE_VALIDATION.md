# 주문 selected_size 서버 검증 v2 (E-2, 2027-01-02) — 제안·운영 미적용

기존 `add_orders_selected_size_validation_20261109_proposed.sql` 은 **재실행하지 않는다**. 새 파일 세트로 대체:
`add_orders_selected_size_validation_20270102.sql`(적용) / `preflight_…` / `verify_…` / `rollback_…`.

## 운영 현황(사용자 전달 2027-01-02, 적용 직전 재확인)
`orders_validate_selected_size` 트리거·함수 미적용. 저는 운영을 조회하지 못했다(BLOCKED). 저장소 baseline(`isolated-supabase/.../baseline_public_schema.sql`)과 대조: `orders.selected_size`, `products.sizes text[]`, `create_order_secure(p_selected_size)` 존재, orders 의 BEFORE INSERT 트리거로 `orders_force_server_fields_on_insert`, `orders_require_schedule_selection`, `orders_snapshot_product_amount` 가 있음 — 새 트리거는 이들과 독립.

## 옛 제안의 결함과 수정
| 결함 | 증상 | 수정 |
|---|---|---|
| `products.sizes` 에 NULL 원소가 있으면 `v = any(sizes)` 가 NULL → `not(NULL)` 도 NULL → 예외 없이 **통과(우회)** | 격리 DB 실측: 옛 파일은 `{M,NULL,""}` 상품에 `XXL` 주문을 받아 줌 | 유효 목록(NULL/공백 제거·trim)을 만들고 `exists (select 1 from unnest(valid) s where s = v)` 로 비교(3값 논리 없음) |
| 검증은 trim 값, 저장은 원본 | `' M '` 이 그대로 주문/수강권에 저장 | 통과 시 `NEW.selected_size` 를 trim 값(빈 값 → NULL)으로 정규화 |
| 검증~삽입 사이 상품 sizes 변경 경합 | 제거된 사이즈로 주문 가능 | 상품 행 `FOR SHARE`(주문 INSERT 1건 동안 같은 상품 수정이 대기) |
| `search_path = public` | 다른 보안 SQL 의 `public, pg_temp` 와 불일치 | `public, pg_temp` |
| `auth.uid() is null` 이면 검증 생략 | service_role/cron 경로는 우회 | 형제 트리거 `orders_require_schedule_selection` 과 같이 게이트 없이 항상 검증 |

## 시나리오 실측(임시 PostgreSQL 16, 운영 아님 — 단순화 스키마) — 새 파일
사이즈 필수 상품: `M`→OK, `' M '`→`M` 으로 정규화, 없음/공백→거절, 잘못된 값 `XL`→거절, 대소문자 `m`→거절. 사이즈 없는 상품: NULL→OK, 값→거절, 공백→NULL. **NULL 원소 포함 목록 `{M,NULL,""}`**: `XXL` 거절(옛 파일은 통과), `M` OK, 없음 거절. NULL/공백만 든 목록: 값 거절/없음 OK. `sizes IS NULL` 상품: 값 거절/없음 OK. verify: 트리거 1개 enabled, SECURITY DEFINER, `search_path=public, pg_temp`, anon/authenticated 실행 불가. rollback 후 트리거 0.

## 영향과 한계
- 신규 INSERT 만 검증한다. 기존 주문·수강권·결제는 불변(UPDATE 검증 없음).
- 정상 흐름(앱이 사이즈 선택 후 `create_order_secure`)은 영향 없음. 어긋난 주문을 만드는 경로(조작 클라이언트, 상품 sizes 를 나중에 바꾼 stale 화면)는 `사이즈를 선택해주세요`/`선택할 수 없는 사이즈예요` 로 거절됨 → stale 화면 사용자 안내 문구 확인은 NOT_TESTED.
- 직접결제·기존 주문 확정 흐름은 orders INSERT 이후 단계라 영향 없음.
- 상품 사이즈를 바꾸는 매니저 UI 는 `FOR SHARE` 때문에 동시 주문 INSERT 중 몇 ms 대기할 수 있다(교착 없음: 한 방향 잠금).
- 운영 스키마 대조·preflight P5(최근 90일 어긋난 주문 수)·앱 E2E: NOT_MEASURED/BLOCKED.

운영 SQL 실행: **NO**. 별도 승인.
