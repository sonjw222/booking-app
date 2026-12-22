# 1차 출시 — 결제·알림톡 기능 노출 제한 (2026-12-11, Draft)

기준 main `88e696aa`, 브랜치 `feat/launch-payment-feature-visibility-20261211`. **계좌이체(오프라인 입금)는 BLOCKED**(§3) — 그래서 Draft PR. 카드결제·알림톡 노출 제한은 독립적으로 구현·검증했다. SQL·RLS·서버 결제/발송 코드·환경변수 변경 없음, 기존 구현 파일 삭제 없음.

## 1. 현재 결제 구조(코드 확인)
| 수단 | 정체 | 현재 노출 |
|---|---|---|
| `direct`(직접결제) | PG 미사용. 주문을 `pending` 으로 접수, 센터가 매니저 주문 화면 **"확정·발급"** 으로 결제 확인 후 수강권 발급 | PG OFF 에서 일반 회원에게 **유일하게** 보임 |
| `card` | NICEPAY v3 결제창(서버 승인은 카드 3001만 허용) | PG 게이트(`NEXT_PUBLIC_PG_CHECKOUT_ENABLED`, 심사 계정 `pg_checkout_override`)가 켜질 때만 |
| `kakao`/`toss`/`transfer` | 레거시 PG 항목. `methodsForProvider(…, "nicepay")` 가 **`card`·`direct` 외 전부 제외** | NICEPAY 에서는 어떤 경우에도 보이지 않음 |
- `transfer`(계좌이체)는 **PG 기반 온라인 계좌이체 항목**이며 NICEPAY 에서는 노출·승인 경로가 없다 → "결제수단 목록에 추가"만으로는 동작하지 않는다.
- 서버: `POST /api/payments/nicepay/prepare` → **503 `nicepay_not_active`**(운영 확인, 변경 없음). 결제 상태 전이는 서버 게이트(`runtime.ts`: DB 모드 off/reviewer/public)와 `nicepay_review_access` 로 보호.
- 회원 화면은 이미 "숨겨진 수단이 선택돼 있어도(React 상태·저장값·URL) 실행되지 않음"을 보장한다: 결제 클릭 시 `resolveSelectedPayMethod(payMethod, visibleMethodIds)` 로 허용 수단으로 보정 후 `direct` 분기가 PG 분기보다 먼저 판정되고, 장바구니도 같은 함수를 쓴다(URL·localStorage 로 결제수단을 받는 코드 없음 — 확인).

## 2. 이번 PR 의 변경(UI 진입점만)
| 대상 | 변경 | 일반 센터 관리자 | 플랫폼 관리자 |
|---|---|---|---|
| `lib/launchPolicy.ts`(신규) | 노출 정책 단일 지점. 기본 숨김, `NEXT_PUBLIC_LAUNCH_PAID_MESSAGING_UI` / `NEXT_PUBLIC_LAUNCH_CARD_BILLING_UI` = `true` 로 코드 수정 없이 재활성화 | — | — |
| `useLaunchVisibility`·`LaunchFeatureGate`(신규) | 플랫폼 관리자(`accounts.is_platform_admin`) 예외, **권한 확인 중·실패는 숨김** | — | — |
| 관리자 홈 / 데스크톱 사이드바 | 알림톡 행, 플랫폼 구독 행 | **숨김** | 표시 |
| `/manager/alimtalk/**`(홈·보내기·템플릿·자동발송 규칙·설정) 직접 URL | 게이트 레이아웃 | "지금은 이용할 수 없는 화면이에요" | 기존 화면 |
| 회원 목록의 "알림톡 발송"(선택 모드·상세 시트) | `canDo(...) && launch.paidMessaging` | **숨김** | 표시 |
| `/manager/subscription`(카드 등록·자동결제·플랜 변경·구독 취소·사업자 정보 영역) | 일반 오너는 안내만, **NICEPAY 공식 심사 화면(`NicepaySubscriptionReview`)은 그대로 렌더**, 전역 `BILLING_ENABLED`·센터 심사 override 는 기존대로 열림 | 숨김(안내) | 기존 화면 |
유지(변경 없음): 주문 조회·"확정·발급"·직접결제 확인·수강권 수동 발급·회원·예약·쿠폰·포인트·매출·정산계좌 화면.
일반 회원에게 숨길 항목: **이미 PG OFF 정책으로 숨겨져 있음**(카드·카카오페이·토스페이·PG 계좌이체·카드 준비 중 안내 없음) — 회원 화면 코드는 변경하지 않고 단위 테스트로 계약을 고정했다(§5).

## 3. 계좌이체 — BLOCKED (정확한 사유)
- **오프라인 계좌이체(무통장입금) 기능은 코드·DB 에 존재하지 않는다.** `transfer` 는 PG 온라인 계좌이체였고 NICEPAY 연동 범위 밖이라 노출되지 않는다. 센터의 은행 정보(`settlement`/`payouts`)는 **플랫폼이 센터에 정산하는 계좌**이지 회원이 입금할 계좌가 아니다.
- 직접결제를 "계좌이체"로 이름만 바꾸는 것, 입금 미확인 상태를 결제 완료로 표시하는 것은 금지 — 하지 않았다.
- **재사용 가능한 기존 구조**: 주문 `pending` 접수 → 매니저 "확정·발급"(입금 확인 담당자 = `pass.order.fulfill` 권한자) → 수강권 발급. 정산 계산은 `pay_method in ('card','kakao','toss')` 일 때만 PG 수납액으로 잡고 그 외는 0 이므로(`add_order_fulfillment.sql` 등) 새 수단 id(예: `bank_transfer`)가 `direct` 처럼 취급된다.
- **필요한데 없는 것(= 별도 승인 필요)**: ① 센터가 회원에게 보여줄 **입금 계좌 정보 저장소**(예: `centers` 입금계좌 은행·번호·예금주 컬럼 — SQL, 공개 조회 RLS/컬럼 노출 범위 결정) ② 주문 `pay_method` 허용값 확장 검토(현재 제약 없음, 서버 RPC 가 `card/kakao/toss` 외를 0 처리) ③ 센터별 결제수단 설정(`pay_methods`)에 신규 id 추가 시 기존 센터 호환 ④ 회원 결제 화면/구매 완료 화면에 "입금 안내"(계좌·금액·입금자명)와 "입금 확인 후 발급" 문구 ⑤ 매니저 주문 화면에 수단 라벨·입금자명 표시.
- **안전한 최소 구현안**: 새 수단 `bank_transfer` — `direct` 와 동일 흐름(주문 pending, 매니저 확정·발급) + 센터 입금 계좌 안내 표시. DB 스키마(센터 입금계좌 컬럼)가 필요하므로 **승인 전 구현·SQL 작성 안 함**. 입금 확인 전 "결제 완료"·수강권 발급 표시는 하지 않는다(발급은 기존처럼 매니저 확정 후).
- 결정이 필요한 정책: 입금자명 대조 방식, 입금 기한·자동 취소 여부, 부분입금·환불 계좌, 센터가 입금계좌를 등록하지 않았을 때 수단 숨김.

## 4. 서버 측 보호 / 알림톡·자동 알림 영향
- 서버 코드 무변경: NICEPAY prepare 503, 승인·콜백·카드 정기결제 서버 게이트, mock 경로 그대로. 이번 PR 은 UI 진입점과 직접 URL 화면만 막는다 — 서버 API 는 별도(권한·플랫폼 게이트)로 이미 보호되며 변경 시 영향 분석이 필요해 손대지 않았다.
- **알림톡/SMS 백엔드(예약 알림·자동 발송 규칙·`send-alimtalk` Edge Function)는 중지하지 않았다.** 일반 관리자가 UI 로 새로 발송·설정할 수 없을 뿐, 이미 구성된 자동 발송과 예약 알림은 그대로 동작한다. 자동 발송까지 끄려면 Edge Function/DB 설정·비용 영향 검토가 필요(요금: SMS/알림톡 건당 비용은 센터 애드온 계약 기준) — 별도 승인 후 설계.
- 직접 URL 로 알림톡 API 를 직접 호출하는 것은 UI 와 무관하게 서버(`message.alimtalk.view` 권한 + 센터 애드온 확인)가 거부/허용한다 — 이번 변경 없음.

## 5. 검증
- 브라우저(`tests/qa/managerFetch/launchVisibility.mjs`, 모의 응답, 수정 전 main vs 수정 후, 22개 관찰):
  - 일반 센터 오너: 관리자 홈 알림톡·플랫폼 구독 행 **표시 → 숨김**, 데스크톱 사이드바 동일, `/manager/alimtalk`·`send`·`templates`·`rules` 직접 URL **기능 화면 → 안내**, `/manager/subscription` 카드·구독 UI → 안내(심사 화면 컴포넌트 유지), 회원 목록 "알림톡 발송" **표시 → 숨김**, 주문·매출·수업 화면은 변경 없이 유지.
  - 플랫폼 관리자: 모든 메뉴·화면 수정 전과 동일(알림톡 직접 URL 안내 없음, 사이드바·홈 행 표시).
- Vitest `tests/unit/launchPolicy.test.ts` 11건(정책 함수·회원 결제수단 계약·진입점 소스 계약): PG OFF → direct 만, NICEPAY → `card`·`direct` 만, 숨겨진 선택값(`card/kakao/toss/transfer/bogus`) → `direct` 보정.
- tsc 0, ESLint 104E/27W(변경 없음, Hook 29), Vitest 297 files / 3,393 passed, build PASS. Integration: 같은 전용 스택에서 두 번째 실행이라 `auth-account-bootstrap` 이 "User already registered" 로 실패(기존 테스트가 일회용 계정을 재사용하는 인프라 성질, 앱 코드 무관) — 나머지 51 files PASS, **GitHub CI 의 신규 스택 Integration 으로 최종 확인**.
- **미검증(한계)**: 회원 결제 화면의 브라우저 비교(상품·센터 데이터 모의 부족)는 코드 경로 확인 + 단위 계약 테스트로 대체. 일반 센터 관리자 실계정·권한 세분화(스태프) 케이스, 실기기, 실제 알림톡/카드/입금은 미실행(요구에 따라 실행 금지).

## 6. 재활성화 방법
빌드 환경변수 `NEXT_PUBLIC_LAUNCH_PAID_MESSAGING_UI=true`(알림톡 메뉴·보내기·템플릿·규칙·회원 발송 버튼) / `NEXT_PUBLIC_LAUNCH_CARD_BILLING_UI=true`(플랫폼 구독 카드 UI) → 재배포. 카드 결제 자체(회원)는 기존 `NEXT_PUBLIC_PG_CHECKOUT_ENABLED` 와 서버 `NICEPAY_*`/DB 모드로 제어(이번 PR 무관). 코드 삭제 없음.

## 7. 보완(2026-12-11 리뷰) — 플랫폼 관리자 캐시·계정 전환, 카드 UI 게이트
- **결함**: `useLaunchVisibility` 의 모듈 전역 `adminCache`(성공 결과만 캐시, 계정 키 없음)가 같은 문서에서 계정이 바뀌어도 이전 사용자의 판정을 재사용할 수 있었고, 늦게 도착한 이전 계정 응답이 새 계정 화면에 반영될 수 있었다.
- **수정**: `lib/platformAdminCheck.ts`(신규) — 캐시 키는 계정 id, 인증 상태 변경(`onAuthStateChange`)마다 `invalidate()`(캐시 비움 + 진행 중 확인 무효화), 무효화된 응답은 `null` 로 버림, 확인 중·실패·비로그인은 `false`(fail-closed, 실패는 캐시하지 않음). 훅은 인증 이벤트 때 즉시 숨김으로 되돌린 뒤 새 계정을 다시 확인한다.
- **카드 구독 화면**: 이전에는 `!cardUi.visible && !billingEnabled` 일 때만 가려서 전역 `BILLING_ENABLED`·센터 심사 override 가 켜지면 일반 오너에게 카드 UI 가 열릴 수 있었다 → `!cardUi.visible` 이면 항상 가린다(예외는 플랫폼 관리자뿐). NICEPAY 공식 심사 화면은 그대로 렌더.
- **단위 테스트**(`platformAdminCheck.test.ts` 9건 + 정책 계약 2건): 일반→플랫폼 전환, 플랫폼→일반 전환, 무효화 알림이 늦어도 계정 id 키로 재사용 안 함, 로그아웃, 지연, 실패 후 재시도, A 의 늦은 응답 폐기(확인 도중 계정 변경 2종), 새로고침(새 인스턴스)·재로그인.
- **브라우저 QA**(`launchVisibility.mjs` 확장, 수정 전 main vs 수정 후; 다른 탭 로그인 알림 = `BroadcastChannel` 로 같은 문서 안 계정 전환 모사):
  | 시나리오 | 수정 전 | 수정 후 |
  |---|---|---|
  | 스태프(알림톡 권한 보유) 홈·사이드바 | 알림톡 표시 | **숨김** |
  | 일반(A) → 플랫폼(B) → 일반(A) → B → 로그아웃 | 전부 표시(로그아웃만 숨김) | A 숨김 → **B 표시** → A 숨김 → B 표시 → 로그아웃 숨김 |
  | A(플랫폼, 3초 지연) 확인 중 B(일반)로 전환 | 전부 표시 | 확인 중 숨김, **최종 숨김**(A 의 늦은 true 무시) |
  | 판정 API 실패(플랫폼 계정) → 새로고침 후 성공 | 표시 | 실패 시 **숨김(fail-closed)**, 새로고침 후 표시 |
  플랫폼 관리자·일반 오너의 나머지 시나리오(알림톡 4개 직접 URL, 구독 직접 URL, 회원 발송 버튼, 주문·매출·수업 유지)는 이전 결과와 동일.
- 서버 권한과의 구분: 이 정책은 **프런트 노출만** 숨긴다. 서버(`message.alimtalk.view` 권한 + 센터 애드온 확인, NICEPAY prepare 503, 결제 게이트)는 무변경이며 알림톡 발송·자동 발송은 중지하지 않았다.

## 8. 보완(2026-12-11 2차 리뷰) — 결제 후속 처리(`billing=success`) 노출 경계
- **결함**: `/manager/subscription` 의 후속 처리 effect(`billing=success` + `authKey` + `customerKey` → `confirmCenterBilling()`)가 마운트 즉시(권한 확인·화면 숨김과 무관하게) 실행돼, 숨겨진 일반 관리자도 URL 로 결제 확정 호출을 시작할 수 있었고 쿼리도 확인 전에 소비됐다. 구독 정보 읽기도 숨김 여부와 무관하게 실행됐다.
- **수정**: effect 를 "플랫폼 관리자 확인이 끝났고(`cardUi.ready`) 카드 UI 가 보이는 사용자"로 한정(`billingHandled` ref 로 1회). 숨겨진 사용자는 쿼리만 소비(새로고침 중복 방지)하고 **`confirmCenterBilling` 호출 0**, 확인 전에는 쿼리를 지우지 않음. `loadSubscription` 도 숨겨진 사용자에게는 구독 정보를 읽지 않는다.
- **브라우저 QA**(`launchVisibility.mjs` v3, 수정 전 main vs 수정 후, 로그 `launchVisibility.v3.*`):
  | 시나리오 | 결제확정 API 호출 | 구독정보 읽기 | 구독 쓰기 | 화면 |
  |---|---|---|---|---|
  | 일반 오너 `?billing=success&authKey&customerKey` — **수정 전** | **1** | 3 | 0 | 구독 화면 |
  | 일반 오너 `?billing=success…` — **수정 후** | **0** | **0** | 0 | "지금은 이용할 수 없는 화면", 쿼리는 소비 |
  | 일반 오너 `?billing=fail` — 수정 전 → 후 | 0 → 0 | 3 → **0** | 0 | 카드 관련 안내 → 숨김 |
  | 플랫폼 관리자 `?billing=success` / `fail` | 1 / 0 (수정 전과 동일) | 3 | 0 | 기존 흐름 유지 |
  스태프·계정 전환·지연·판정 실패 시나리오는 이전과 같은 결과(A 일반 숨김 → B 플랫폼 표시 → A 숨김 → B 표시 → 로그아웃 숨김 / A 의 늦은 true 무시 / 판정 실패 시 숨김 → 새로고침 후 표시). 확인 중에는 `confirmCenterBilling` 이 시작되지 않는다.
- **서버 측 권한(읽기 전용 조사 — 프런트 가드만으로 안전하다고 보지 않음)**
  | 경로 | 서버 검사 | 평가 |
  |---|---|---|
  | `POST /api/billing/confirm` | Bearer 인증 + **센터 오너 확인**(`authorizeBillingConfirm`) → `NEXT_PUBLIC_BILLING_ENABLED` 가 아니면 운영자 지정 심사 센터(`billing_review_override`)만 통과, 아니면 **403 `billing_disabled`** → Toss 키 검사·금액은 서버 플랜 가격 | 현재(BILLING OFF)는 일반 오너 호출도 서버에서 거부. **전역 BILLING 이 켜지면 일반 오너가 호출 가능** — 노출 제한(UI)과 별개로 켜기 전에 재검토 필요 |
  | RPC `center_change_own_subscription_plan` | 센터 오너 확인만(`_is_owner_of_center`), **결제/출시 게이트 없음** | **서버 갭**: 일반 오너가 REST/RPC 로 직접 플랜 변경 가능(UI 는 가렸지만 서버는 허용). 카드 결제는 일으키지 않으나 구독 상태·한도를 바꾼다 |
  | RPC `center_cancel_own_subscription` | 센터 오너 확인만(UI 는 `billingEnabled` 일 때만 버튼 동작) | **서버 갭**: 직접 호출 시 구독이 `canceled` 로 바뀜 |
  → 결제(카드 승인)는 서버가 막고 있으나, **플랜 변경·구독 취소 RPC 는 서버 게이트가 없다.** 이 PR 은 서버·SQL 을 바꾸지 않았다(영향 분석 후 별도 승인 필요: RPC 에 `BILLING` 상태/운영자 승인 조건 추가 등, SQL 변경).
- **독립 출시 의견**: 이 PR 의 UI 노출 제한(알림톡·카드 구독 숨김, 계정별 관리자 확인, 후속 처리 가드)은 계좌이체 코드와 파일이 겹치지 않아 **독립 출시가 가능**하다. 다만 ① 위 서버 갭(플랜 변경·구독 취소 RPC)은 UI 숨김으로 막히지 않으므로 "일반 관리자가 구독 상태를 못 바꾼다"고 보장하지는 못한다, ② Integration·CI 통과 후, ③ 회원 결제 화면 브라우저 비교 미실시 한계를 승인자가 수용할 때 가능하다. 지금은 Draft 유지.
