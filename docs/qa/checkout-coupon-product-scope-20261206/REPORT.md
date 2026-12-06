# Issue #283 Part B — checkout 쿠폰 목록 상품 범위 (2026-12-06)

기준 main `20b71eb1`(PR #286 병합, Production `dpl_4kjkHFDzYX9CqifGSrzSqAVihq2Z`) → 브랜치 `fix/checkout-coupon-product-scope-20261206`. 격리 로컬 Supabase(`mwhabit-reviewpath`) + `next build`/`start`, 수정 전 main 을 **같은 DB 상태**에서 빌드해 같은 시나리오(`tests/qa/managerFetch/checkoutCoupon.mjs`)로 비교. 결제 버튼 미사용, 주문·결제·쿠폰 사용 요청 0건(조회만), 외부 호스트 차단, 공유 `mwhabit-isolated`·:3100·터널 미접촉.

## 1. 결함 재현 (수정 전 main)
같은 checkout 페이지 컴포넌트에서 `product` 쿼리만 바뀌는 전환(History API)을 프레임 단위(rAF)로 기록 — 화면에 보이는 상품·쿠폰 목록·선택 상태·할인 행.
- **A→B 전환(시나리오 2)**: 프레임 시퀀스 `P1:[A전용,공통] → 로딩 → **P2:[A전용,공통]** → P2:[B전용,공통]` — **B 상품 화면에 A 전용 쿠폰이 보이는 구간**(Issue 의 `[A]→[]→[A]→[B]`).
- **B 응답 1.8초 지연(시나리오 4)**: B 쿠폰 응답을 지연시키면 B 상품 화면이 새 응답까지(약 1.8초) A 전용 쿠폰을 그대로 보임(시퀀스 `P2:[A전용,공통]`).
- **선택 상태(시나리오 10)**: A 전용 쿠폰 선택 후 B 로 가면 아무 항목도 선택되지 않은 상태(`쿠폰 사용 안 함` 도 비선택)가 되고, **A 로 돌아오면 이전 선택이 되살아남**(선택 id 가 상태에 남아 있음).
- 정상이던 것: 가능→불가 전환(시나리오 7)·A→B→A 최종 결과(늦은 응답이 덮지는 않음)·실패 폴백·언마운트.
→ 수정 전 13 PASS · **4 FAIL**(시나리오 2·4·9·10; 9 는 "상품 전용 쿠폰만 상품 따라 바뀜" 검사에 2 와 같은 잔존 프레임이 걸림).

## 2. 기존 코드의 정확한 문제점
`app/checkout/page.tsx` 는 쿠폰 목록을 `applicableCoupons` 상태에 그대로 저장하고, 결과를 비우는 렌더 중 초기화(`useResetOnChange([couponsApplicable])`)는 **쿠폰 적용 가능 → 불가로 바뀔 때만** 동작했다. 적용 가능한 상품끼리(A → B) 바뀌면 새 응답이 올 때까지 이전 상품 목록이 새 상품 화면에 남았다(주석에도 "예전처럼 유지"로 보존). 또 선택 id(`selectedMemberCouponId`)는 목록이 바뀌어도 해제되지 않아, 새 목록에 없는 쿠폰 id 가 상태에 남았다(화면은 아무것도 선택 안 된 상태, A 로 복귀하면 되살아남).

## 3. 수정 설계 — 식별 키 = `센터|상품 id`
- 조회 결과를 `{ key, list }` 로 저장하고, **현재 센터·상품의 key(`${centerId}|${product.id}`)와 같을 때만** 목록을 표시(파생값). 쿠폰 적용 불가 상품·상품 없음은 key 가 null 이라 항상 빈 목록. 상품이 바뀌면 이전 key 의 결과는 같은 렌더에서 곧바로 제외되고, 새 응답이 저장되면 그 상품 목록만 표시.
- 쿠폰 적용 가능성에 영향을 주는 입력은 `product.id`·**금액(횟수 선택)**·센터인데, **금액은 key 에 넣지 않았다**: 같은 상품에서 횟수만 바꾸면 예전처럼 새 응답까지 목록이 유지돼 깜빡임이 없고(횟수 변경 시 선택은 기존 코드가 이미 해제), 최종 자격은 서버 재검증. 효과 의존성에는 `centerId` 를 추가(`[product, baseAmount, centerId]` — key 와 일치, 요청 수는 동일).
- 늦은 응답: effect 의 `mounted` 플래그(기존)로 상품/금액 변경·언마운트 시 이전 응답 무시 + key 비교로 이중 보호.
- 선택 정리: ① 새 목록이 도착했을 때 **현재 선택 id 가 그 목록에 없으면 해제**(현재 상품에 유효한 선택은 유지 — 공통 쿠폰 선택은 상품이 바뀌어도 유지), 조회 실패(빈 목록) 시도 해제 ② 쿠폰 적용 불가 상품·상품 없음으로 바뀌면 렌더 중 초기화(`useResetOnChange([couponScopeKey])`)로 해제. 모두 `.then/.catch` 콜백 또는 렌더 중 초기화에서만 상태를 바꿔 `set-state-in-effect` 신규 오류 없음.
- 공통 훅 변경 없음(`useResetOnChange` 재사용, `useLatestRequest` 는 effect 수명(`mounted`)으로 충분해 미적용).
- **변경하지 않은 것**: 금액 계산·`previewDiscount`·`fetchApplicableCoupons`·서버 재검증·주문 생성·NICEPAY 호출·결제 payload(`memberCouponId`/`discountAmount` 인자 줄은 그대로).

## 4. 수정 전 → 후 (동일 DB·동일 시나리오, `checkoutCoupon.mjs`)
| 시나리오 | 수정 전 main | 수정 후 |
|---|---|---|
| 1 A 진입(A 전용+공통) | PASS | PASS |
| 2 A→B: B 화면에 A 쿠폰 프레임 | **FAIL(1구간)** | PASS — 시퀀스 `P1:[A,공통] → 로딩 → P2:[B,공통]` (0프레임) |
| 3 B 조회 완료 후 B 전용+공통 | PASS | PASS |
| 4 A→B→A + B 응답 1.8초 지연 | **FAIL**(P2 화면이 A 쿠폰 1.8초 노출) | PASS — `P2:∅ → 로딩 → P1:[A,공통]`, B 쿠폰이 A 화면에 보인 프레임 0 |
| 6 A 응답 지연 → B 먼저 완료 | PASS | PASS — 늦은 A 응답 무시(최종 B만) |
| 7 가능 → 불가 | PASS | PASS(불가 상품 화면에 목록 0프레임) |
| 8 불가 → 가능 | PASS | PASS |
| 9 공통+전용 | **FAIL**(잔존 프레임) | PASS — A=[공통,A전용], B=[공통,B전용] |
| 10 A 전용 선택 후 B | **FAIL**(비선택 상태·A 복귀 시 되살아남) | PASS — B: "쿠폰 사용 안 함"만 선택, A 복귀 후에도 선택 안 됨, 할인 행 불일치 0 |
| 10b 공통 쿠폰 선택 후 B | PASS(유지) | PASS(유지 — 현재 상품에 유효한 선택) |
| 11 B 조회 실패(500)→재조회 | PASS(빈 폴백) | PASS(동일) |
| 12 이탈·재진입 / 13 언마운트 후 응답 | PASS | PASS |
| 14 전환 중 '선택 쿠폰 ↔ 할인 행' 일치 | PASS | PASS |
| X 쓰기 요청 0 / pageerror 0 / 외부 호스트 차단 | PASS | PASS |
→ 수정 전 **13 PASS · 4 FAIL** → 수정 후 **17 PASS · 0 FAIL · 0 BLOCKED**.

## 5. 요청 수
`my_member_coupons`(쿠폰 조회) 요청: 시나리오 전체 **26 → 26**(시나리오 1: 1회, 시나리오 2: 1회 동일). 늦은 응답을 버리고 표시만 바꾸므로 추가 요청 없음.

## 6. 검증
| 항목 | 결과 |
|---|---|
| `npx tsc --noEmit` | 0 |
| ESLint | **116 E / 27 W**(경고 28 → 27: effect 의존성 `centerId` 추가로 `exhaustive-deps` 1건 해소), `set-state-in-effect` **41 유지**, 신규 오류·경고 0, baseline 변경 없음(`npm run lint` 신규 0) |
| Vitest `tests/unit` 전체 | 3,359 passed · 10 skip(기존과 동일, 테스트 수정 없음) |
| Integration 전체(새 스택) | 52 files / 328 passed · 3 skip |
| `next build` | PASS |
| Part A 회귀 `memberSearch.mjs` | 21/21 |
| 매니저 Batch 1~4A | Batch 4A 27/27 · 센터 없는 계정 5/5 · Batch 3 64/64 · 센터 권한 전환 16/16 · 태블릿 nav·상태 초기화 23/23 |
| checkout·예약·NICEPAY | sheetCheckout **41/41** · classPasses 6 · backPolicy 6 · returnFlow 8 · reviewPath(NICEPAY 심사 경로) 27 · backLoop 14 · sheetDrag 15 · sheetStress 26 — 이전과 동일, BLOCKED(실기기 전용 5건)도 동일 |
| 기존 checkout 쿠폰 QA `stateReset/batch2b.mjs` | 19/19 PASS(아래 주 참고) |
| GitHub CI | PR 본문 참조 |
- batch2b 주: 이번 QA 를 위해 격리 DB 에 "[QA] 쿠폰-공통"(전체 상품 적용)을 추가 지급했더니 batch2b 의 A1·A2·A4 가 "전용 쿠폰 1개만 표시"를 가정해 공통 쿠폰 때문에 실패(수정 코드의 회귀가 아니라 **추가한 시험 데이터 때문**, 시퀀스는 더 깨끗해짐). 공통 쿠폰 지급 행을 격리 DB 에서 삭제하고 재실행 → 19/19. 기존 테스트 수정·삭제·skip 없음.
- Q13 주: "[심사 전용]" 소속이 첫 센터로 선택되면 Q13 모의가 무효(Batch 4A 보고서 §8) — 정지 후 재실행 16/16.

## 7. BLOCKED / 한계
- 실기기 전용(iOS/Android 제스처·카드사 앱 실복귀) — 이번 변경과 무관.
- 같은 상품에서 횟수(금액)만 바뀔 때의 짧은 목록 유지(예전과 동일)는 의도적으로 유지 — 쿠폰 자격은 서버가 재검증.
- 상품 전환 직후(수십 ms) 결제 버튼을 누르면 선택 id 가 새 목록 도착 전까지 남아 있는 구간이 있으나, 결제 payload 코드는 변경하지 않았고 금액·쿠폰 자격은 서버가 재검증(페이지 내 상품 전환은 뒤로/앞으로 이동으로만 발생).
