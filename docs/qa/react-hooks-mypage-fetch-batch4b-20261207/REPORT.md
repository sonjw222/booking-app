# Issue #274 Batch 4B — 마이페이지·구매내역 마운트 fetch 5건 QA (2026-12-07)

기준 main `b8cad441`(PR #287 병합, Production `dpl_3AXm7n2iQz7rtznvYYhXGhz7Khc4`) → 브랜치 `refactor/react-hooks-mypage-fetch-batch4b-20261207`. 격리 로컬 Supabase(`mwhabit-reviewpath`) + `next build`/`start`, 수정 전 main 을 **같은 DB 상태**에서 빌드해 같은 시나리오(`tests/qa/managerFetch/mypageBatch4b.mjs`)로 비교. 환불·취소·쿠폰 사용 등 쓰기 액션은 실행하지 않았고(쓰기 요청 0건 확인), 외부 호스트 차단, 공유 `mwhabit-isolated`·:3100·터널 미접촉.

## 1. 대상 확정 (Issue #274 기록 vs 현재 ESLint)
`npx eslint app/mypage app/purchases` 로 `react-hooks/set-state-in-effect` 를 재집계 — Issue 기록(마이페이지 4 + purchases)과 **일치: 5건, 화면당 1건**.
| 화면 | 오류 줄 | 마운트 fetch | 위험도 |
|---|---|---|---|
| `mypage/page.tsx` | 83 | `load()`(+ 앱 복귀 `background` 재조회, 환불 뒤 재조회) | 중(복귀 재조회와 겹침) |
| `mypage/calendar/page.tsx` | 44 | `load()` — 월 이동은 받아 둔 목록을 거를 뿐 재조회 없음 | 낮음 |
| `mypage/coupons/page.tsx` | 46 | `load()` + "다시 시도" 버튼 | 낮음 |
| `mypage/points/page.tsx` | 42 | 포인트 내역·잔액 2건 병렬 | 낮음 |
| `purchases/page.tsx` | 59 | `load()` + "다시 시도" + 환불/주문취소 직후 재조회 | 중(액션과 인접) — **조회 함수만 변경, 환불·취소 로직 미변경** |
5건 모두 같은 구조(조회 키는 세션 — `fetchMy*` 가 현재 로그인 계정으로 조회하고 화면 안에서 계정이 바뀌는 경로 없음)라 한 PR 에 포함했고, 보류한 화면은 없다.

## 2. 수정 전 문제
`load()`(async 함수)가 effect 에서 호출되며 본문에 `setLoading(true)`·`setX(await …)` 같은 상태 변경이 들어 있어 `set-state-in-effect` 오류. 이전 요청을 무효화하는 장치가 없어 언마운트·재요청(다시 시도·환불 직후 재조회·앱 복귀 재조회)이 겹치면 늦은 응답이 상태를 덮을 수 있는 구조. (격리 QA 에서 수정 전 main 은 계정 전환·지연·실패·언마운트 시나리오 40/40 정상 — 즉 **결함 수정이 아니라 규칙 정리 + 겹침 방어**.)

## 3. 수정 후 구조 (Batch 3·4A 와 동일 패턴, 신규 훅 없음)
- `useLatestRequest`(기존) — 조회 함수 `fetchData` 를 Promise 체인으로 두고 **최신 요청일 때만** `then/catch/finally` 콜백 안에서 상태 반영, effect cleanup 에서 `cancel()`(언마운트 때 늦은 응답 무시).
- 첫 진입은 초기 상태(`loading=true`, `error=null`)에서 `fetchData()` 를 바로 호출(effect 안 동기 setState 없음). 수동 재조회가 있는 화면(coupons·purchases·mypage)은 `load` 래퍼(로딩 표시 → 오류 초기화 → `fetchData`)를 그대로 유지 — "다시 시도"·환불/취소 직후 재조회 동작 불변.
- `mypage/page.tsx`: 앱 복귀 재조회(`useResumeRefresh`, PERF-013)는 `fetchData({ background: true })`(스피너·오류 화면 없이 조용히 교체, 실패 시 기존 화면 유지) — 가장 최근 요청이 끝나면 로딩 표시를 내려, 복귀 재조회가 아직 안 끝난 초기 조회를 대체해도 스피너가 남지 않는다.
- `useResetOnChange` 는 쓰지 않음: 이 화면들은 센터·계정 등 의존값이 없어(세션 기준) 의존값 변경 시 초기화할 상태가 없다.
- 쿠폰·포인트·구매내역의 서버 응답 의미·계산·표시 정책·UI 변경 없음.

## 4. 결과
| 항목 | 전 | 후 |
|---|---|---|
| `set-state-in-effect` | 41 | **36**(5건 해결 — 대상 5건 모두) |
| ESLint Error / Warning | 116 / 27 | **111 / 27**(신규 0, 기존 `no-explicit-any` 3건 위치만 이동) |
| `npx tsc --noEmit` | 0 | **0** |
| `npm run lint` | — | 신규 0 / 기존 111(baseline 재생성만: 95 → 90 키, 증가 0) |
| Vitest `tests/unit` | 3,359 passed | **3,359 passed** · 10 skip(기존 테스트 수정 없음) |
| Integration 전체(새 스택, 16:53 KST) | — | **52 files / 328 passed** · 3 skip |
| `next build` | — | PASS |

## 5. 브라우저 QA (`mypageBatch4b.mjs`) — 수정 전 main 40/40 · 수정 후 **40/40 (OBS 프레임 시퀀스·요청 수 동일)**
화면 5개 × 시나리오 7 + mypage 전용 2 + 공통 3. 계정 A·B 는 서로 다른 마커(수강권 "B4B수강권-A/B", 주문 "B4B주문-A/B", 예약 이번 달 10일=A·12일=B, 포인트 "B4B적립-A/B", 쿠폰 "[B4B] 쿠폰A/B"), 계정 C 는 데이터 없음.
1. 최초 진입 — A 데이터 표시·B 데이터 노출 0(rAF 프레임 전수) 2. 새로고침 3. **조회 실패(500)**: 크래시 없음, 다시 시도(쿠폰은 버튼)/재진입 후 정상 복구 4. **빠른 화면 전환·언마운트**(요청 1.5초 지연 후 이탈): pageerror 0 5. **6초 유휴: 추가 조회 요청 0**(무한 렌더링·재조회 없음) 6. **실제 UI 로그아웃 → B 로그인 → 같은 화면, 이전 계정(A) 요청 2초 지연 포함**: **B 화면에 A 데이터가 한 프레임도 없음**(rAF 전 프레임), B 데이터 표시 7. 데이터 없는 계정 C: 다른 계정 데이터 노출 0, 크래시 없음 8. mypage 앱 복귀 재조회(시각 조작으로 `useResumeRefresh` 발화): 수강권 조회 1회 추가, 스피너·빈 화면 프레임 0 9. 초기 조회(2초 지연) 중 복귀 재조회 겹침: 스피너가 남지 않고 A 수강권 표시.
- **요청 수 전후**: 화면별 진입·새로고침 요청 수가 OBS 로 동일(예: 마이페이지 8, 유휴 6초 추가 0). 
- 시나리오 9 만 **관찰값이 다름(개선)**: 수정 전 main 은 초기 조회(2초 지연)가 끝날 때까지 스피너(수정 전 표시까지 1,759ms), 수정 후는 최근 요청(복귀 재조회)이 끝나면 표시(199ms). 두 요청이 **겹치는 드문 경우**에만 해당, 데이터는 같다.
- 쓰기 요청 0 · pageerror 0 · 외부 호스트 차단.

## 6. 회귀 (수정 반영 빌드)
Issue #283 Part A `memberSearch` 21/21 · Part B `checkoutCoupon` 17/17 · `checkoutPayload` 8/8 · Batch 4A 27 · 센터 없는 계정 5 · Batch 3 목록형 64 · 센터 권한 전환 16/16 · 태블릿 nav·상태 초기화 23 · batch2b 19/19 · sheetCheckout **41/41** · classPasses 6 · backPolicy 6 · returnFlow 8 · reviewPath(NICEPAY 심사 경로) **27/27** · backLoop 14 · sheetDrag 15 · sheetStress 26. BLOCKED 는 실기기 전용 5건(변경 없음). iOS 계약: Vitest unit(3,359) 포함 PASS.
- 시험 데이터 주(수정 무관): 이번 QA 용 마커 데이터(B4B 쿠폰·수강권·수업·주문·포인트, 공통 쿠폰 지급)가 batch2b·classPasses·checkoutCoupon·Q13 의 "표시 항목 집합" 가정과 충돌해 첫 실행에서 실패(예: classPasses 의 "운영 중인 수업 (5)"에 B4B 수업 포함) — 마커 데이터를 격리 DB 에서 정리한 뒤 재실행해 19/19·6/6·17/17·16/16 통과. 기존 테스트 수정·삭제·skip 없음. 재실행 로그와 오염 시 로그를 함께 보관.
- NICEPAY 심사 스위트 중 classPasses 1회 `mwhabit.com` 프록시 접속 타임아웃(서버 재기동 후 정상) — 인프라 일시 오류.

## 7. Integration 자정 시각 의존 — 조사 기록 (이번 Batch 에서 테스트 수정 안 함)
- 증상: KST 자정 전후(23:40~00:03)에 로컬 격리 스택 `npm run test:integration` 이 `manager-set-attendance-membership-integrity.test.ts` 10건(+ 때에 따라 다른 파일) 실패 — `테스트 수강권 생성 실패: new row violates row-level security policy for table "memberships"`(`tests/integration/setup.ts:698` `createTestMembership` 의 insert).
- **수정 전 main 도 같은 시각에 동일 실패**(2026-12-06 23:58: 6개 파일 20건, 12-07 00:03: 같은 파일 10건), PR/브랜치 코드 유무와 무관(통합 테스트는 `app/*` 화면 코드를 import 하지 않음). 같은 코드가 다른 시각에는 통과: 12-06 오후 328/328, 23:51(main)·23:54(PR) 통과, **12-07 16:53 KST 328/328**. 같은 시간대 안에서도 통과·실패가 섞여 있어 "시각 창"만으로는 설명되지 않는 간헐성(스택 재기동 후 첫 실행도 포함).
- 재현 조건: 새 스택(`stack.sh down → up → bootstrapEphemeral`) 직후 전체 실행, 위 시각대. 단독 실행(해당 파일만)은 **언제든 실패** — 이 파일은 `userB` 세션으로 `createTestMembership`(회원은 `memberships` INSERT RLS 없음 → 이미 존재하는 "통합테스트 수강권" 행이 있어야 admin UPDATE 경로로 통과)를 호출하므로 앞선 파일이 그 행을 만들어 두는 **파일 순서 의존**이 있다.
- 원인 가설(미확정): (1) 파일 순서 의존 픽스처 + 자정 부근 시각에서 앞선 파일의 수강권/수업 생성이 달라짐(`hoursFromNow`·KST 일자 계산) (2) 시각대별 DB 상태 차이. 확정하려면 시각을 고정(예: 가짜 시계)한 재현이 필요 — 시각을 바꾸는 것만으로 해결로 판단하지 않았고 테스트는 수정하지 않았다.
- GitHub Issue 중복 확인: `integration 시각/자정`·`manager-set-attendance-membership-integrity` 검색 결과 **중복 없음**(열린 이슈 #274, #275 만 존재) → **별도 Issue 등록 권장**(초안은 `docs/qa/react-hooks-mypage-fetch-batch4b-20261207/INTEGRATION_TIME_DEPENDENCE_ISSUE_DRAFT.md`). 현재는 TODO P3 로만 기록되어 있다.

## 8. BLOCKED / 한계
- 실기기 전용(iOS/Android 제스처·카드사 앱 실복귀) — 이번 변경과 무관.
- 환불·주문 취소 액션은 쓰기 동작이라 QA 에서 실행하지 않았다(`load()` 재조회 래퍼는 코드 동일 구조, 쓰기 요청 0 확인).
