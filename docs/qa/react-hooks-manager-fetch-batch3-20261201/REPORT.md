# Issue #274 Batch 3 — 매니저 목록형 화면 마운트 fetch QA (2026-12-01)

기준: main `f4349d78`(`dpl_Gv2TXSuYYNrPtuJwF5e5q9UAzYGj`) → 브랜치 `refactor/react-hooks-manager-fetch-batch3-20261201`. 격리 로컬 Supabase(`mwhabit-reviewpath`) + `next build`/`start`. 실제 결제·주문·예약 생성 없음(주문 화면은 빈 목록 확인만, QA 전후 orders/payments/reservations 0/0/0), 외부 호스트 차단, 공유 `mwhabit-isolated`·:3100·터널 미접촉. 정리 전 main 을 **같은 DB 상태에서** 다시 빌드해 같은 시나리오(`tests/qa/managerFetch/batch3.mjs`)를 비교했다.

## 1. 대상 확정
Issue #274 의 "마운트 시 fetch" 36건을 현재 main 에서 재분류했다(ESLint 측정: `react-hooks/set-state-in-effect` 57건 중 `useEffect(() => { load(); }, [load])` 형태 36건).

| 구분 | 건수 | 화면 |
|---|---|---|
| **이번 Batch 3 해결(매니저 목록형)** | **12** | rooms · leads · goods · holidays · reviews · coupons · orders · staff · alimtalk/rules · alimtalk/templates · progress · admin-assignments |
| 제외 — 사용자 지정 범위 밖 | 10 | 예약(224, 보류 2건과 별개) · 결제(checkout) · 장바구니 · 마이페이지 4건(calendar·coupons·points·page) · purchases · center/[id] · admin/reviews(플랫폼 관리자) |
| 제외 — 매니저지만 목록형이 아님(후속 Batch) | 14건 중 | `manager/page`(대시보드·센터 로딩), `announcements`(load 가 센터 목록과 선택까지 함께 결정), `center-info`·`settings`·`settlement`(2)·`subscription`(폼/계정), `class-revenue`(2, 기간·달력 조회), `sales`, `progress/record`(2, 기록 입력), `staff/permissions`(접근 권한 판정 + 다단계), `alimtalk/send`(발송 폼), `membership-rules`(`loadedCenterRef` 로 "같은 센터 재조회는 로딩 표시 안 함" 의미가 다름) |

(제외 사유는 "화면 모양이 달라 같은 방식이 안전하지 않음" — 예: `membership-rules` 는 ref 로 로딩 표시를 조건부로 켜는 기존 정책, `announcements` 는 `centerId` 를 load 안에서 결정. 위험이 큰 항목은 임의로 바꾸지 않고 후속으로 남겼다.)

## 2. 수정 전 구조와 문제
12개 화면이 같은 `load()` 를 가졌다:
```ts
const load = useCallback(async () => {
  if (!centerId) return;
  setLoading(true); setError(null);                         // 동기 setState
  try { setX(await fetchX(centerId)); } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
}, [centerId]);
useEffect(() => { load(); }, [load]);                         // ← react-hooks/set-state-in-effect
```
문제(브라우저 QA 로 재현, 수정 전 main 에서 **FAIL 19건**):
1. **센터 전환 직후 이전 센터 데이터가 한 프레임 노출** — 렌더 → effect → 재렌더 순이라 새 센터 칩이 선택된 첫 프레임에 이전 센터 목록이 보였다(rooms·leads·goods·holidays·reviews·coupons·templates·progress·staff 9화면, 프레임 샘플링 stale 1).
2. **늦게 도착한 이전 센터 응답이 새 센터 화면을 덮음**(같은 9화면: UX 요청 1.8초 지연 → C2 로 전환 → UX 응답이 나중에 도착하면 **화면이 UX 데이터로 오염**, 로딩 표시도 일찍 꺼짐). admin-assignments 는 필터를 연속 변경할 때 느린 이전 필터 응답이 최종 결과를 덮음(AA-3).

## 3. 수정 후 구조
- `app/components/useLatestRequest.ts`(신규): `start()` 가 이전 요청을 무효화하고 "내가 아직 최신인가" 함수를 반환, `cancel()` 은 모두 무효화. 가드 객체는 컴포넌트 수명 동안 같은 참조(`lib/classes.ts createLatestGuard` 와 같은 개념, 무거운 import 회피).
- 각 화면:
```ts
const latest = useLatestRequest();
const fetchData = useCallback(() => {                           // 조회 — 상태 변경은 then/catch/finally 콜백 안에서만, 최신 요청일 때만
  if (!centerId) return Promise.resolve();
  const current = latest.start();
  return fetchX(centerId).then((list) => { if (current()) setX(list); })
    .catch((e) => { if (current()) setError(...); }).finally(() => { if (current()) setLoading(false); });
}, [centerId, latest]);
const load = useCallback(async () => { if (!centerId) return; setLoading(true); setError(null); await fetchData(); }, [centerId, fetchData]);  // 수동 재조회(저장·삭제 후) — 기존 호출부 그대로
useResetOnChange([centerId], () => { if (centerId) { setLoading(true); setError(null); } });   // 센터 전환 시 같은 렌더에서 로딩 표시(Batch 2 훅)
useEffect(() => { void fetchData(); return () => latest.cancel(); }, [fetchData, latest]);     // 언마운트·센터 변경 시 이전 요청 무효화
```
  (참고: ESLint 규칙은 effect 가 호출하는 함수 본문의 직접 `setState` 도 동기로 본다 → 조회 함수는 Promise 체인으로 두고 상태 변경은 콜백 안에 둔다. 단순히 규칙만 피한 것이 아니라 "요청 키 기반 최신 요청 판정" 이 실제 동작 개선이다.)
- 유지: 조회 시점(`centerId` 변경 — admin-assignments 는 센터·필터 변경), 요청 종류·수, 권한 정책(권한 훅 `useMyEffectivePerms` 그대로), 로딩·오류·재시도(수동 `load()`), 센터 선택/빈 센터 처리. 새 센터로 바뀌면 이전 센터 오류도 같이 비움(예전 load 시작과 동일).
- 부수 정리: admin-assignments 는 수동 호출부가 없어 `load` 래퍼를 두지 않았다.

## 4. ESLint (전 → 후, `npx eslint .`)
| 항목 | 전 | 후 |
|---|---|---|
| 전체 Error / Warning | 132 / 28 | **120 / 28** |
| `react-hooks/set-state-in-effect` | 57 | **45** (Batch 3 12건 중 **12건 해결**) |
| 새 오류·경고 / 다른 파일로 이동 | — | 0 / 0 (일시적 미사용 `load` 경고 1건은 즉시 제거) |
baseline(`scripts/lint/baseline.json`)은 `updateBaseline.mjs` 로 재생성만(111 → 99 키, 132 → 120건, 증가 0, 완화 없음). eslint-disable·규칙 변경·tsconfig 완화 없음.

## 5. 검증
| 항목 | 결과 |
|---|---|
| `npx tsc --noEmit` | 0 |
| `npm run lint` / `lint:strict` | 새 에러 0 / 120 E·28 W |
| Vitest `tests/unit` 전체 | **3,359 passed**(기존 3,351 + `useLatestRequest` 훅 8건), 10 skip |
| Integration 전체(새 스택) | **52 files / 328 passed**, 3 skipped |
| `next build` | PASS |
| 소스 문자열 단언 테스트 1건 갱신 | `perfManagerProductsSales` staff — 의도(조회 함수가 `activeRoleId` 에 의존하지 않아 첫 진입 3요청 중복 방지)를 새 코드(`}, [centerId, latest]);` · effect `[fetchData, latest]`)에 맞게 변경. 삭제·skip 없음 |
| 브라우저 QA `managerFetch/batch3.mjs` | **수정 후 55 PASS · 0 FAIL · 2 BLOCKED** / **수정 전 main 36 PASS · 19 FAIL · 2 BLOCKED**(같은 DB, 클린 실행) |
| 요청 수(REST/RPC) 수정 전 → 후 | **12개 화면 모두 동일, 합계 375 → 375**(중복 요청·무한 렌더링 증가 없음, pageerror 0) |
| 기존 센터 권한 전환 QA(`managerPerms`) | 15/16 — Q13(권한 조회 실패 토스트) 1건은 이 시험 DB 에서 정리 전 main 도 동일하게 실패(Batch 1·2 와 같은 환경 이슈) |
| 태블릿 nav + 상태 초기화(`stateReset` batch2) | 23/23 PASS(태블릿 nav 펼침·접힘·이동·같은 경로·빠른 연속·화면 크기·새로고침·권한별 메뉴) |
| 보강 QA(`stateReset` batch2b: checkout 쿠폰·admin-assignments·일정 충돌·비동기 경쟁) | 19/19 PASS |
| 기존 예약·상품·결제·NICEPAY·뒤로가기·시트 드래그 | sheetCheckout 41 · classPasses 6 · backPolicy 6(+1 BLOCKED) · returnFlow 8 · reviewPath 27 · backLoop 14(+2 BLOCKED) · sheetDrag 15(+1 BLOCKED) · sheetStress 26(+1 BLOCKED) — 이전 결과와 동일 |
| NICEPAY·iOS 네이티브 계약 | Vitest unit 포함 PASS |

### 브라우저 시나리오 (`managerFetch/batch3.mjs`, 화면 9곳은 센터별 서로 다른 데이터를 시드)
- **-1 목록 표시**: UX 센터 데이터만 표시(오너). **-2 센터 전환 데이터 격리**: C2 칩이 선택된 모든 프레임에서 UX 데이터 0프레임(수정 전 1프레임). **-3 이전 요청 지연 → 새 요청 먼저 → 이전 요청 나중 도착**: 최종 화면이 새 센터 데이터만(수정 전 오염). **-4 조회 실패(500) → 오류 표시 → 센터 재진입(재조회) 후 정상·오류 해제**. **-5 화면을 떠난 뒤 늦은 응답 도착**: pageerror 없음.
- **AA** admin-assignments: 센터 격리(UX 45 / C2 3건), 필터 연속 변경 + 이전 필터 응답 지연 → 최종 결과가 마지막 필터(23건). **PB** 스태프: 센터별 목록 + 권한별 관리 버튼(UX 제한=없음, C2 확장=있음).

## 6. BLOCKED / 한계
- `orders`·`alimtalk-rules` 의 "조회 실패 → 오류 표시" 시나리오(-4): 주문은 컬럼 폴백·보조 조회를 거쳐 단일 실패 주입으로 오류 경로를 재현하지 못하고, 자동 발송 규칙 화면은 센터 애드온 게이트 뒤라 시험 데이터로 재현 불가(수정 전·후 동일하게 BLOCKED). 두 화면도 -1(렌더링)·-5(언마운트)·요청 수 동일은 확인.
- `orders`·`alimtalk-rules` 는 센터별 서로 다른 데이터가 없어(-2/-3) 데이터 격리 프레임 시험은 제외(같은 구조의 다른 9화면과 훅 단위 테스트로 대체).
- 실기기 전용(변경과 무관): iOS 실제 rubber-band·가장자리 제스처, Android 시스템 back, 카드사 앱 실복귀.
- 시험 DB 메모(시험 환경 보정): 11/28 만료 고정일 시험 상품은 12/1 현재 만료되어 격리 DB 에서만 만료일을 늘려 NICEPAY 심사 경로 시험을 진행했다(심사 경로 27/27 PASS 확인). 운영 SQL·데이터 변경 아님.
