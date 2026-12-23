# 1차 출시 — 계좌이체(bank_transfer) 구현 설계 + SQL 초안 (2026-12-11)

**설계·초안 단계 — 앱 코드·운영 SQL·운영 DB 변경 없음, 결제 활성화 없음.** 기준 main `88e696aa`. > **[2026-12-22 갱신] 이 설계서 작성 이후 SQL 1~4 가 모두 운영에 적용됐다(현황은 `IMPLEMENTATION_REPORT.md` §7). 아래 "미적용" 표기는 작성 시점 기준이다.**

SQL 4개는 `sql/` 아래 ~~미적용 초안~~ 이며 PGlite(실제 PostgreSQL 엔진)로 동작을 검증했다(`tests/sql/bank-transfer-draft.test.mjs`, 6건 통과 — 검증 중 입금자명 30자 제한 순서 버그를 발견해 SQL 2 를 수정). 운영 호환은 각 SQL 의 precheck/verify 와 격리 Supabase 스택 검증으로 확인해야 한다.

## 1. 권장 구조 요약
- 새 결제수단 id **`bank_transfer`**(PG 의 `transfer` 와 별개). 흐름은 직접결제와 동일: 주문 접수(`pending`) → 센터 관리자가 입금 확인 → 기존 `fulfill_order`("확정·발급") → `done`. **입금 미확인 주문을 paid 로 만들거나 수강권을 자동 발급하는 경로는 없다**(서버 가드로 강제).
- 회원 입금계좌는 정산계좌와 **별도 테이블** `center_deposit_accounts`. `centers` 는 승인 센터를 비로그인도 조회할 수 있어(기존 정산계좌 파일의 경고) 컬럼 추가 금지.
- 주문 접수 시 센터 입금계좌를 **주문에 스냅샷**(서버가 기록) → 접수 후 계좌가 바뀌어도 회원이 안내받은 계좌가 남는다.
- 매출 분류(payments)는 **트리거 하나**로 `transfer_amount` 에 기록 — 여러 번 제자리 패치된 `fulfill_order` 는 건드리지 않는다.
- PG(카드·카카오페이·토스페이)는 일반 회원에게 계속 숨김(기존 PG OFF 정책), 직접결제 동작 불변.

## 2. 기존 구조 조사 결과(코드·SQL 근거)
- 주문은 클라이언트가 `orders` 에 직접 INSERT(`lib/orders.ts createOrder`, RLS "주문 본인 생성"). `pay_method` 는 검증·CHECK 가 없는 text. (`create_order_secure` RPC 도 존재하나 앱은 직접 INSERT 사용 — 두 경로 모두 BEFORE INSERT 트리거로 커버)
- 발급: `fulfill_order(uuid)` — 권한 `has_permission(center,'pass.payment.create')` 또는 플랫폼 관리자, `status='cancelled'` 거부, 서버가 금액 재검증, `payments` 에 `card/kakao/toss→card_amount`, `transfer→transfer_amount`, `direct→direct_amount`, **그 외 값은 분류 0**. → `bank_transfer` 는 분류 누락 → SQL 3 으로 보정.
- 기존 가드 `orders_guard_expired_resolution`: 대기 주문의 `pay_method` 등 변경 금지·판매 기간이 지난 상품의 대기 주문은 일반 취소·확정 불가(전용 RPC `manager_resolve_expired_order` 로만). 이 RPC 는 `direct` 만 허용 → bank_transfer 대기 주문이 만료 상품이 되면 처리 불가 → **SQL 4(선택)**.
- 주문 취소·포인트 복원·쿠폰 처리는 `pay_method` 와 무관(트리거가 status 기준) → 계좌이체도 기존 정책 그대로.
- 매니저 UPDATE 정책이 status 직접 변경을 허용하는 기존 구멍 — bank_transfer 에 한해 SQL 2 가 `done/paid` 직접 전환을 차단(발급은 `fulfill_order` 경유만).
- 결제수단 노출: `visiblePayMethodIds`(PG OFF → direct 만), `methodsForProvider`(nicepay → card·direct 만). `centers.pay_methods` 는 센터별 허용 목록(null=전체).

## 3. 신규 DB 구조
| 객체 | 내용 |
|---|---|
| `center_deposit_accounts`(SQL 1) | center_id UNIQUE, bank_name, account_number(숫자·하이픈 형식 CHECK), account_holder_name, is_active, updated_by, 시각. RLS: **조회=센터 오너·`facility.paymethod` 스태프·플랫폼 관리자**, 쓰기 정책 없음(authenticated 쓰기 권한 REVOKE) |
| `upsert_center_deposit_account(...)`(SQL 1) | 오너/`facility.paymethod`/플랫폼 관리자만, 형식 검증, 변경 시 "예전 계좌로 안내받은 대기 주문 수" 반환(관리자 경고용) |
| `center_accepts_bank_transfer(center)`(SQL 1) | **boolean 만** 반환(계좌 정보 비노출). 승인 센터 + 활성 계좌, 로그인 사용자만(anon 불가) |
| `orders` 컬럼 7개(SQL 2) | `deposit_bank_name/account_number/account_holder`(스냅샷), `deposit_guided_at`, `depositor_name`(회원 입력, 30자), `deposit_confirmed_at/by`(입금 확인 기록) — 기존 행 NULL |
| 트리거 `orders_bank_transfer_prepare`(INSERT, SECURITY DEFINER) | bank_transfer 만: 계좌 없으면 **거부**, 스냅샷 서버 기록(클라이언트 값 무시), provider·done 접수 금지. 그 외 결제수단 주문의 deposit_* 위조값은 NULL 로 제거 |
| 트리거 `orders_bank_transfer_guard`(UPDATE) | 클라이언트는 결제수단·스냅샷·입금자명·확인정보 변경 불가, `done/paid` 직접 전환 불가(취소 가능). done 전환 시 `deposit_confirmed_at/by` 기록 |
| RPC `set_order_depositor_name`(SQL 2) | 회원 본인이 **확인 대기 중인 계좌이체 주문**의 입금자명만 수정(관리자·타인·직접 UPDATE 불가, 30자·공백 정리). 표시 이름과 실제 입금자명이 다를 수 있어 접수 후 수정을 허용 |
| 트리거 `payments_bank_transfer_breakdown`(SQL 3) | bank_transfer 주문의 분류 0 인 양수 INSERT 에 한해 `transfer_amount` 설정(환불·타 결제수단 무영향) |

## 4. 입금 확인·수강권 발급 정책
- **입금 확인 = 센터 관리자(`pass.payment.create` 보유자)가 주문 관리에서 "입금 확인 후 발급"을 누르는 행위.** 서버는 은행 입금을 알 수 없으므로(자동 입금확인·은행 API 는 범위 밖) 사람의 확인을 기록한다: 확인자·시각(`deposit_confirmed_by/at`).
- 서버 검증(기존 유지): 권한, 취소 주문 거부, 금액 재계산·쿠폰·포인트, 멱등(재클릭 `already_done`). 추가(SQL 2): 계좌이체 주문은 클라이언트가 status 를 done/paid 로 직접 바꿀 수 없다.
- 취소: 기존 취소 경로·포인트/쿠폰 복원 그대로. 접수 후 계좌 변경 → 기존 주문은 **접수 당시 계좌 유지**, 관리자에게 대기 주문 수 경고(권고: 옛 계좌를 한동안 유지하거나 대기 주문 취소 후 재접수 안내).
- 열린 정책 결정: 입금 기한·자동 취소 여부, 부분입금·초과입금 처리, 환불 계좌 수집, 입금자명 미기재 시 대조 방식.

## 5. 앱 변경 계획(구현 PR — 승인 후)
| 영역 | 변경 |
|---|---|
| `lib/payMethods.ts` | `BANK_TRANSFER_METHOD_ID="bank_transfer"`, 가시 목록 = PG OFF 에서 `direct` + (센터가 `center_accepts_bank_transfer` true 이고 `pay_methods` 가 null 이거나 포함이면) `bank_transfer`. `resolveSelectedPayMethod` 로 숨겨진 선택값은 `direct` 보정(기존 재사용) |
| `app/checkout/page.tsx`·`app/cart/page.tsx` | 결제수단 버튼 "계좌이체"(기존 선택 버튼·`bank` 아이콘 재사용) 추가, `direct` 분기와 같은 접수 흐름 + `payMethod:"bank_transfer"` + 입금자명 입력, 접수 후 화면에 스냅샷 계좌·금액·입금 안내·"입금 확인 대기" 표시. 계좌 미등록 센터는 항목 숨김, 접수 거부 시(서버) 직접결제 안내 |
| `lib/checkoutCopy.ts` | bank_transfer 는 `order_request` 모드 + 입금 안내 문구(청구·발급 시점 명확화) |
| `lib/orders.ts` | `createOrder` 에 `depositorName`, 주문 조회에 deposit_* 컬럼 |
| 센터 관리자 | 입금계좌 등록 화면(정산계좌와 분리, 오너·`facility.paymethod`), `center-info` 결제수단 선택에 "계좌이체(입금)" |
| `app/manager/orders/page.tsx` | 결제수단 라벨(계좌이체/직접결제), 입금자명·안내 계좌 스냅샷 표시, 버튼 "입금 확인 후 발급"(확인 대화상자: 주문번호·금액·입금자명), 확인자·시각 표시 |
| 구매내역(회원) | bank_transfer 대기 주문에 "입금 확인 대기" 표시, 결제 완료로 표시하지 않음 |

## 6. SQL 초안(작성 시점 기준 미적용 — 현재는 전부 적용 완료) — 적용 순서와 항목별 설명
운영 적용은 **SQL 1개 사전 검토 → 사용자 승인 → 사용자 실행 → 결과 확인 → 다음 SQL**. 각 파일 옆에 `.precheck.sql`(적용 전, 읽기 전용) · `.verify.sql`(적용 후, 읽기 전용) · `.rollback.sql` 이 있다.
| # | 파일 | 적용 대상 | 활성화되는 기능 | 기존 주문·수강권·정산 영향 |
|---|---|---|---|---|
| 1 | `sql/add_center_deposit_accounts_20261211.sql` | 신규 테이블 `center_deposit_accounts` + RLS + 함수 2개 | 없음(저장소만, 앱이 호출하기 전까지 무동작) | 없음 |
| 2 | `sql/add_orders_bank_transfer_20261211.sql` | `orders` 컬럼 7개 + 트리거 2개 | `bank_transfer` 주문 접수 규칙(앱이 보내기 전까지 무동작) | 기존 행 NULL·기존 트리거(`orders_guard_expired_resolution`)와 공존·다른 결제수단 주문 불변(위조 deposit_* 만 제거) |
| 3 | `sql/add_payments_bank_transfer_breakdown_20261211.sql` | `payments` BEFORE INSERT 트리거 | bank_transfer 발급 시 매출 분류 | bank_transfer 주문이 없으면 무영향, 정산(PG 기준 `payment_provider`)에는 영향 없음(계좌이체는 센터 직접 수납) |
| 4(선택) | `sql/fix_manager_resolve_expired_order_bank_transfer_20261211.sql` | 함수 `manager_resolve_expired_order` 재정의(조건 1줄) | 만료 상품 bank_transfer 대기 주문 처리 | 본문 원본과 2줄만 다름(diff 테스트), 직접결제 동작 불변 |
- 1 → 2 → 3 순서 필수(2 는 1 의 테이블이 있어야 하고, 3 은 2 이후 의미가 있음). 4 는 선택(만료 상품 처리가 필요할 때).
- **롤백**: 역순(4 → 3 → 2 → 1). SQL 2 롤백은 컬럼 삭제로 입금 안내 이력이 사라지므로 롤백 파일 상단의 백업 쿼리를 먼저 실행. SQL 1 롤백은 입금계좌 데이터가 삭제된다.
- **운영 데이터 가정(precheck 로 확인)**: 헬퍼 함수 `_is_owner_of_center/has_permission/is_platform_admin/my_account_id` 존재, `payments` 컬럼 8개, `orders` 기존 컬럼, bank_transfer 주문 0건, 트리거 이름 미사용. 실제 운영 정의는 이 환경에서 조회할 수 없어(운영 DB 접근 금지) 격리 스택/운영 읽기 전용 precheck 로 먼저 확인해야 한다.

## 7. QA 설계(격리 환경만, 실제 이체·운영 주문 금지)
- 단위(PGlite, 이번에 완료): RLS(오너·권한 스태프·회원·타 센터·익명), 계좌 등록 검증, `center_accepts_bank_transfer`(미등록/비활성/미승인), 접수(계좌 없음 거부·스냅샷 강제·위조 제거·provider/done 접수 금지·입금자명), 변경 가드(스냅샷·결제수단 변경 불가·done/paid 직접 전환 불가·취소 가능·직접결제 불변), 계좌 변경 시 기존 스냅샷 보존·대기 주문 수 경고, 발급(확인자/시각·매출 분류·직접결제/카드 분류 불변·환불 행 불변·멱등), 재실행 안전.
- 격리 Supabase 스택(구현 후): 실제 `fulfill_order`·쿠폰·포인트·자동예약과 조합, 장바구니·상품 구매 시트·Checkout 브라우저 흐름(계좌 등록/미등록 센터, 일반 회원, 다른 센터 회원, 오너·스태프·플랫폼 관리자), 입금 확인→수강권 발급, 주문 취소(포인트·쿠폰 복원), 계좌 변경, 만료 상품 대기 주문(SQL 4), 오래된 주문, 직접결제 회귀, 카드 OFF 유지(NICEPAY prepare 503), 결제 완료로 잘못 표시되는 곳 없는지.

## 8. 별도 승인이 필요한 항목
1. SQL 1~3(+선택 4) 각각의 운영 적용 — 1개씩 승인·실행·확인.
2. 입금 기한·자동 취소·부분입금·환불 계좌 정책.
3. 입금자명 수집 여부(필수/선택), 안내 문구.
4. 센터 입금계좌 등록 UI 권한(오너 + `facility.paymethod`)과 기존 센터들의 `pay_methods` 처리(null=전체 허용 센터는 계좌 등록만 하면 자동 노출).
5. 구현 PR(앱 코드) 착수 승인, 실기기(WebView) 확인 범위.
6. 운영 환경변수·결제 활성화는 이 기능과 무관하게 변경하지 않음.

## 9. 운영 정책 확정(2026-12-11 사용자 지시)
자동 입금 확인 없음, **자동 만료·자동 취소 없음**, 부분·초과 입금은 관리자 수동 처리, 자동 환불 없음, 계좌 미등록 센터는 계좌이체 선택 불가, 직접결제 유지, 카드 OFF 유지. 입금자명은 접수 시 입력 + 접수 후 확인 대기 중 본인 수정(SQL 2 RPC). SQL 1 상세 검토: `SQL1_REVIEW.md`.

## SQL 1번 rev2 (2026-12-22) — 보안 보완
SQL 1번은 `SQL1_REVIEW.md` 의 rev2 로 대체됐다(search_path 고정·기존 객체 충돌 시 중단·대기 주문 수 정정·롤백 안전장치·운영 읽기 전용 Precheck P1~P5). 위 §3 표의 SQL 1 항목 설명은 rev2 기준으로 읽는다. 운영 미적용 상태는 그대로다.
