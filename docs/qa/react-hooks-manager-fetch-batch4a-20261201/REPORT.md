# Issue #274 Batch 4A — 매니저 비목록형 마운트 fetch 4건 QA (2026-12-02)

기준: main `a054edd1`(`dpl_3syeSS79srQuoftwdUEcdggjLMLS`) → 브랜치 `refactor/react-hooks-manager-fetch-batch4a-20261201`. 격리 로컬 Supabase(`mwhabit-reviewpath`) + `next build`/`start`. 실제 결제·주문·예약 생성 없음(저장 버튼 미사용, QA 전후 orders/payments/reservations 0/0/0), 외부 호스트 차단, 공유 `mwhabit-isolated`·:3100·터널 미접촉. 정리 전 main 을 **같은 DB 상태에서** 빌드해 같은 시나리오(`tests/qa/managerFetch/batch4a.mjs`)를 비교했다.

## 1. 잔여 오류 재분류 (`react-hooks/set-state-in-effect` 45건, 현재 코드 재집계)
Issue #274 가 "매니저 비목록형 마운트 fetch 14건" 으로 적은 것을 실제 파일별 오류와 대조했다. **보고 수와 실제 파일별 수가 다르다** — 마운트 fetch(`load()` 호출) 14건 외에, 같은 파일 안에 마운트 fetch 가 아닌 오류 3건이 더 있다.

| 화면 | 파일 내 오류(줄) | 마운트 fetch | 마운트 fetch 아님 |
|---|---|---|---|
| manager/page | 2 (138, 156) | 138 `loadCenters` | 156 대시보드 요약 effect(`setDashLoading(true)`…) |
| announcements | 1 (62) | 62 | |
| center-info | 1 (145) | 145 | |
| settings | 1 (72) | 72 | |
| settlement | 1 (79) | 79 (정산 계좌 2종 조회) | |
| subscription | 2 (95, 107) | 95 | 107 `billing=fail` 쿼리 처리(URL 파생) |
| class-revenue | 2 (107, 121) | 107 기간 · 121 달력 | |
| sales | 2 (152, 172) | 172 | 152 `setFUnpaid`(상태 파생) |
| progress/record | 2 (99, 107) | 99 `loadBase` · 107 `loadHistory` | |
| staff/permissions | 1 (76) | 76 | |
| alimtalk/send | 1 (86) | 86 `loadMeta` | |
| membership-rules | 1 (168) | 168 | |
→ 12개 화면 파일 합계 **17건 = 마운트 fetch 14 + 그 외 3**. (그 밖의 매니저 `classes:327`·`members:367`·`ManagerNav:123` 은 마운트 fetch 가 아닌 다른 분류.)

## 2. Batch 4A 선정 (위험 낮음 · 같은 검증 경계 = "센터 값을 불러와 화면에 채우는 매니저 화면")
| 선정 | 이유 |
|---|---|
| **settings** (72) | 센터별 운영 설정 1건 조회 → 폼 채움. Batch 3 목록형과 같은 `load()` 형태(+ `setDirty(false)`), 수동 재조회 없음, 금액·집계 없음 |
| **center-info** (145) | 센터별 상세 1건 조회 → 폼 필드 채움(소개·주소·전화·사진·카테고리 …). 수동 재조회 없음 |
| **alimtalk/send** (86) | 센터별 등급·템플릿·애드온 여부 3건의 독립 조회(각 실패는 빈 값 폴백, 로딩/오류 상태 없음). 이전 센터 등급이 발송 대상 선택에 보일 수 있는 stale 위험 |
| **manager/page** (138) | 최초 진입 센터 목록 조회(`[]` 의존성, 센터 ID 무관) + "다시 시도" 버튼. 초기 상태가 이미 loading=true/error=null 이라 effect 안 동기 setState 가 불필요 |

## 3. 보류한 화면과 이유 (고위험 — 수정하지 않음)
- **announcements**: `load` 가 센터 목록 조회와 **센터 선택(`setCenterId`) 자체를 함께 결정**하고 의존성이 `[centerId]` 라 자기 자신이 바꾼 값에 의존한다 → 구조 재설계 필요.
- **settlement**: 정산 계좌 2종(수기/지급)을 병렬 조회·표시 — 금액·계좌 표시 의미 변경 금지 → 별도 검토.
- **class-revenue / sales**: 매출 집계·합계 계산(기간·달력 2중 조회, 합계 파생 상태) → 표시 의미 변경 금지 범위.
- **staff/permissions**: 권한 판정(오너/`facility.role_permission`) + 다단계 조회(`mcId/roleId/centerId` 3키) → 권한 정책 보호.
- **membership-rules**: `loadedCenterRef` 로 "같은 센터를 재조회할 때 로딩 표시를 생략"하는 기존 정책 → 로딩 정책 단순화 금지.
- **subscription**: 카드 등록·정기결제 화면(빌링 플래그·심사 오버라이드 포함) — 결제 인접.
- **progress/record**: `loadBase` 가 선택된 회원(`profileId`)·`preProfile` 에 의존하는 클로저 로직 + `loadHistory` 가 회원 선택에 의존 → 선택 상태 설계 필요.
- (이번 범위 밖) 예약 보류 2건·결제·장바구니·마이페이지·Issue #283.

## 4. 수정 전 → 후
- 전: 각 화면의 `load()`/`loadMeta()` 가 effect 에서 호출되며 함수 본문에 상태 변경(`setLoading(true)`·`setX(await …)`)이 있고, 이전 요청을 무효화하지 않아 ① 센터 전환 직후 이전 센터 값 노출 ② 늦은 이전 센터 응답이 새 센터 값을 덮음(settings·center-info·alimtalk/send 가 수정 전 main 에서 **실제로 재현**) — 특히 발송 화면은 이전 센터 등급이 남을 수 있음.
- 후:
  - **settings / center-info**: Batch 3 와 같은 구조 — `useLatestRequest` + 조회 함수를 Promise 체인(상태 변경은 최신 요청일 때만 then/catch/finally 콜백 안) + `useResetOnChange([centerId])` 로 센터 전환 시 같은 렌더에서 로딩 표시. center-info 는 여러 필드 채움·후속 카테고리 조회 사이마다 최신 요청 재확인. 수동 재조회는 원래 없어 `load` 래퍼를 만들지 않음.
  - **alimtalk/send**: `fetchMeta` 가 순서(등급 → 템플릿 → 애드온)와 각 조회의 실패 폴백(빈 목록/애드온 허용)을 그대로 유지하되 **센터가 이미 바뀌었으면 남은 조회를 시작하지 않고**, 응답은 최신 요청일 때만 반영. 추가로 `useResetOnChange([centerId])` 로 센터 전환 시 등급·템플릿·애드온을 **첫 진입과 같은 초기값**(`[]`, `[]`, 애드온 `true` — 확인 전 막지 않는 기존 정책)으로 되돌려 이전 센터 등급이 한 프레임도 남지 않게 함(수정 전 stale 3프레임 → 0).
  - **manager/page**: 최초 진입은 초기 상태에서 `fetchCenters()` 를 바로 호출(effect 안 동기 setState 없음), "다시 시도" 는 예전처럼 로딩 표시 → 오류 초기화 → 조회(`loadCenters`). `useLatestRequest` 로 언마운트·재시도 겹침 시 최신 요청만 반영.
- 센터 ID 가 null: settings/center-info 는 `centerId` null 이면 조회·초기화를 하지 않고(예전과 동일), 발송 화면의 reset 도 `centerId` 가 있을 때만 실행. 이 화면들의 센터 선택은 목록 중 하나로만 바뀌며 non-null → null 경로는 없다.

## 5. ESLint (전 → 후, `npx eslint .`)
| 항목 | 전 | 후 |
|---|---|---|
| 전체 Error / Warning | 120 / 28 | **116 / 28** |
| `react-hooks/set-state-in-effect` | 45 | **41** (Batch 4A 4건 모두 해결) |
| 새 오류·경고 / 다른 파일로 이동 | — | 0 / 0 |
baseline(`scripts/lint/baseline.json`)은 `updateBaseline.mjs` 로 재생성만(99 → 95 키, 120 → 116건, 증가 0, 완화 없음). eslint-disable·규칙 변경 없음.

## 6. 검증
| 항목 | 결과 |
|---|---|
| `npx tsc --noEmit` | 0 |
| `npm run lint` / `lint:strict` | 새 에러 0 / 116 E·28 W |
| Vitest `tests/unit` 전체 | **3,359 passed**(변경 전과 동일, 기존 테스트 수정 없음), 10 skip |
| Integration 전체(새 스택) | 아래 최종 수치 |
| 브라우저 QA `managerFetch/batch4a.mjs` | **수정 후 27 PASS · 0 FAIL · 0 BLOCKED / 수정 전 main 22 PASS · 5 FAIL**(settings A→B→A 1 · center-info stale·A→B→A 2 · alimtalk/send stale·A→B→A 2 — 모두 수정 후 PASS) |
| 요청 수(REST/RPC) 수정 전 → 후 | settings 38 → 38 · manager/page 32 → 32(동일). center-info 48 → 46, alimtalk/send 79 → 75 — **빠른 센터 전환 시나리오에서만 감소**(센터가 이미 바뀌었으면 후속 카테고리·템플릿·애드온 조회를 시작하지 않음). 증가 0, 정상 사용(느리게 전환)에서는 동일. |
| Batch 3 매니저 목록형 회귀(`managerFetch/batch3.mjs`) | **64 PASS · 0 FAIL · 0 BLOCKED** |
| 센터 권한 전환 회귀(`managerPerms`) | 15/16 — Q13(권한 조회 실패 토스트) 1건은 이 시험 DB 에서 수정 전 main 도 동일하게 실패(Batch 1~3 과 같은 환경 이슈) |
| 태블릿 nav + 상태 초기화(`stateReset` batch2) · 보강(batch2b) | 23/23 · 19/19 PASS |
| 예약·상품·결제·NICEPAY·뒤로가기·시트 드래그 | sheetCheckout 41 · classPasses 6 · backPolicy 6(+1 BLOCKED) · returnFlow 8 · reviewPath 27 · backLoop 14(+2 BLOCKED) · sheetDrag 15(+1 BLOCKED) · sheetStress 26(+1 BLOCKED) — 이전 결과와 동일 |
| NICEPAY·iOS 네이티브 계약 | Vitest unit 포함 PASS |

### 브라우저 시나리오 (`batch4a.mjs`)
최초 진입 · 새로고침 · 센터 A→B(이전 센터 값 노출 프레임 수) · **이전 요청 2초 지연 + 빠른 A→B→A**(최종 A 값만, 늦은 B 응답이 덮지 않음) · 조회 실패(500) → 오류 표시 → 재시도(센터 재진입) 후 복구(발송 화면은 기존 정책대로 오류 표시 없이 빈 목록 폴백 → 재진입 후 복구) · 데이터 없는 센터("[QA] 빈 센터") 렌더링 · 빠른 페이지 이동 + 언마운트 후 응답 pageerror 없음 · manager/page 센터 칩 표시·새로고침·센터 목록 500 → "다시 시도" → 복구 · 스태프(제한/확장 역할) 센터별 센터 정보 조회 + 이전 센터 값 없음.

## 7. BLOCKED / 한계
- manager/page 의 "센터 없는 계정" 빈 상태: 격리 DB 의 오너·스태프 모두 센터를 가져 재현하지 않았다(코드 경로는 `list.length === 0` 일 때 센터를 선택하지 않는 기존 분기 그대로).
- settings/center-info "저장 후 수동 재조회": 두 화면은 저장 후 `load()` 를 다시 호출하지 않고(원래 수동 재조회 없음) 이번 변경도 그 동작을 바꾸지 않았다. 저장 버튼은 실제 데이터 변경이라 시험에서 누르지 않음.
- 실기기 전용(변경과 무관): iOS rubber-band·가장자리 제스처, Android back, 카드사 앱 실복귀.
- 시험 DB 메모: 11/28 만료 고정일 시험 상품은 12/2 현재 만료되어 격리 DB 에서만 만료일을 늘려 NICEPAY 심사 경로 시험을 진행했다(심사 경로 27/27 PASS). 쿠폰 RPC(`add_my_member_coupons_rpc_20261022.sql`, 이미 운영에 적용된 기존 SQL)는 격리 DB 에만 적용. 운영 SQL·데이터 변경 아님.

## 8. 병합 전 추가 QA (2026-12-06) — 센터 없는 계정 · Q13 원인 규명
격리 스택을 새로 올려(같은 DB 상태) 수정 전 main(`a054edd1`) 빌드와 PR 빌드(`efa74166`)에 같은 시나리오를 돌렸다. 앱 코드 변경 없음, 시험 스크립트(`tests/qa/managerFetch/noCenter.mjs`)와 로그만 추가.

### A. 센터 없는 계정 (`noCenter.mjs`, 5/5 PASS — 수정 전 main 과 OBS 동일)
스태프 계정의 manager_centers 소속을 격리 DB 에서만 일시 suspended 로 만들고 확인한 뒤 active 로 복구.
- 이 앱은 active 소속 0건이면 `lib/manager.ts`(ACL-005)가 "매니저 권한이 없는 계정이에요" 오류로 막아 **오류 안내 화면 + "다시 시도"** 가 나온다(빈 상태 "관리할 센터가 없어요" 는 소속은 있으나 센터 행을 읽지 못할 때만). 둘 다 정상으로 판정.
- 무한 로딩 없음 · 오류 토스트 0 · 6초 유휴 동안 추가 요청 0(센터 목록 1회, 기타 6회 — 수정 전과 동일) · 새로고침 후 동일 화면 · 소속 복구 후 **새로고침 없이 "다시 시도"** 로 센터 칩 표시·정상 진입(요청 2회 — 수정 전과 동일) · pageerror 0.

### B. Q13(권한 조회 500 토스트) — 신규 회귀 아님, 시험 DB 순서 문제
- 수정 전 main 도 PR 과 **똑같이** 실패(toast="")했고, 원인은 앱이 아니라 시험 데이터였다: 스태프 B 에게 `setupRealCenter` 가 만든 "[심사 전용] …" 센터 소속(role_id 없음)이 있어, PostgREST 순서상 이 센터가 첫 센터로 선택되면 `role_permissions` 조회 자체가 일어나지 않아 모의 500 이 가로채는 요청이 없었다(요청 목록으로 확인: `account_center_permissions` 만 호출).
- 그 소속을 격리 DB 에서 suspended 로 두고 재실행 → **수정 전 main 16/16, PR 16/16**, Q13 둘 다 PASS(토스트 "권한을 불러오지 못했어요: boom-perm-error"). 이후 전체 스위트 재실행에서도 managerPerms 16/16.
- 결론: 기존 시험 데이터 순서 의존(PR 무관). 로그: `managerPerms.before-main*.log`, `managerPerms.after*.log`(`.fixture-order-fail` 은 소속이 있던 첫 실행 — 양쪽 동일 실패).

### C. 최종 회귀 (PR 빌드, 새 스택)
batch4a 27/0/0 · noCenter 5/0/0 · Batch 3 목록형 64/0/0 · managerPerms 16/0/0 · 태블릿 nav/상태 초기화 23/0/0 · batch2b 19/0/0 · sheetCheckout 41 · classPasses 6 · backPolicy 6(+1 BLOCKED) · returnFlow 8 · reviewPath(NICEPAY) 27 · backLoop 14(+2 BLOCKED) · sheetDrag 15(+1 BLOCKED) · sheetStress 26(+1 BLOCKED). BLOCKED 는 실기기 전용 항목(이전과 동일).
