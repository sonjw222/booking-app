# #274 React Hook 개선 Batch 2 — 수업매출 화면 (2027-01-02)

## 측정 (최신 main `6f7b16b1` 기준)
| 항목 | 전 | 후 |
|---|---|---|
| `react-hooks/set-state-in-effect` | 26 | **24** |
| ESLint 오류 / 경고 (`app lib`) | 92 / 25 | **90 / 25** |
| `node scripts/lint/check.mjs` | 신규 0 | 신규 0 |
| tsc | 0 | 0 |
| Vitest 전체 | — | 316 파일·3651 통과 |
| `npm run build` | — | 성공 |

## 대상: `app/manager/class-revenue/page.tsx` (1개 화면)
선정 이유: 매니저 조회 전용 화면, 결제·인증·예약 핵심이 아님, 열린 PR·다른 Sprint 소유 파일과 겹치지 않음(열린 PR 전수 확인).

### 결함(실제 동작) — 수정 전 브라우저 QA 7건 FAIL로 재현
1. **센터 전환 직후 이전 센터 금액이 남음**: 기간 합계·캘린더가 새 센터 응답 전까지 이전 센터 값을 그대로 보여줌.
2. **늦은 응답 덮어쓰기**: A→B→A 또는 A(지연)→B 전환에서 늦게 도착한 다른 센터 응답이 현재 화면 값을 덮음.
3. **선택한 날짜·상세가 센터 전환 후에도 남음**: 센터A 날짜 상세(수업명)가 센터B 화면에 계속 표시.
4. **날짜 빠른 전환 경합**: 2일(느림) → 3일(빠름) 클릭 시 늦은 2일 응답이 3일 상세를 덮음.
5. **조회 실패 시 이전 센터 값 잔류**: B 조회 실패 후에도 A 금액이 보임.
6. (관찰) 회차별 금액 저장 후 `selectDate(selected)` 로 "재조회"하던 코드는 같은 날짜라 **토글로 패널만 닫혔다**(재조회 없음). `loadDetail` 분리로 같은 날짜를 다시 조회해 반영하도록 수정. 브라우저 QA 는 **NOT TESTED**(수정 모달 UI 경로 필요).

### 변경
- 조회 결과를 `{ key: 센터|기간, rows }` 로 보관하고 현재 key 와 같을 때만 사용(파생값). 로딩은 key 불일치로 파생. 두 조회 effect 는 `cancelled` 플래그가 있는 인라인 async 로 변경(`set-state-in-effect` 2건 제거, 중복 `useCallback` 제거).
- 선택 날짜는 `{centerId, date}` 로 센터에 묶음 → 센터 전환 시 자동 해제.
- 상세 조회는 `detailReqRef` 로 가장 최근 요청만 반영.
- 로딩·오류 UI(…, "불러오지 못했어요", 토스트)는 유지.

### 브라우저 QA (`tests/qa/classRevenueCenterSwitch/classRevenue.mjs`, 더미 Supabase 모킹)
수정 후 **11/11 PASS**, 같은 스크립트를 수정 전 코드에 돌리면 **4/11 PASS(7 FAIL)**.
첫 로드 / A→B 직후 로딩 / B 응답 / A→B→A / A(지연)→B / 날짜 선택 후 센터 전환(3) / 날짜 빠른 전환 / B 조회 실패 / 같은 날짜 재클릭 토글.
NOT TESTED: 회차별 금액 수정 모달 저장·재조회, 센터 전환 중 모달 열림, 권한 변경·로그아웃 중 전환.

## 이번 Batch 에서 제외(분석 후 보류)
| 화면 | 사유 |
|---|---|
| `manager/sales` (152, 172) | 저장·삭제 후 `reload()`·폼 상태·포인트 탭 버전과 얽혀 있어 변경 위험 큼. 별도 하네스 필요 |
| `manager/membership-rules` (168) | `load` 가 저장 후 재조회 경로와 공유됨 |
| `manager/staff/permissions` (76) | 권한 토글 저장과 공유 |
| `checkout*`, `cart`, `login`, `reservation` | 결제·인증·예약 핵심 — 이번 Sprint 제외 |
| `manager/progress/record`, `subscription`, `classes`, `members`, `ManagerNav`, `center/[id]` | 다음 Batch 후보(미분석) |

## Batch 3 추가 (2027-01-02, 같은 PR #356) — `app/manager/progress/record/page.tsx`
| 항목 | 전 | 후 |
|---|---|---|
| `react-hooks/set-state-in-effect` | 24 | **22** (Batch 2 시작 26 → 누계 −4) |
| ESLint 오류 / 경고 | 90 / 25 | **88 / 24** |
| Vitest 전체 | 3651 | 3685 통과 (10 skip 기존 동일) |
| tsc / check.mjs 신규 / 빌드 | 0 / 0 / 성공 | 0 / 0 / 성공 |
| 브라우저 QA | 수정 전 5/9 PASS(4 FAIL) | **11/11 PASS** (`tests/qa/progressRecordCenterSwitch/progressRecord.mjs`) |

### 수정 전 재현된 결함 (심각도)
1. **(높음) 센터 전환 후 저장하면 새 센터의 기술이 이전 센터 회원에게 기록됨** — 센터B 로 전환해도 선택 회원(profileId)이 센터A 회원으로 남아, 센터B 기술(`skB`)이 센터A 회원 `a1` 에게 insert 됨(QA P5 수정 전 실제 요청 본문으로 확인).
2. (중) 센터 전환 직후 이전 센터 회원의 진도 이력이 새 센터 화면에 남음(P2c).
3. (중) 늦게 도착한 다른 센터(B) 응답이 최종 센터(A) 화면을 덮음 — A→B→A 빠른 전환(P3).
4. (중) 회원 빠른 전환 시 느린 이전 회원 이력이 최신 회원 화면을 덮음(P4).
### 변경
- 센터 기본 데이터·회원 이력을 `{centerId|profileId, 결과}` 로 보관하고 현재 키와 같을 때만 사용(파생), 두 조회 effect 는 `cancelled` 플래그 인라인 async(`set-state-in-effect` 2건 제거). 기록 대상 회원은 "고른 회원이 현재 센터 회원 목록에 있을 때만, 아니면 첫 회원"으로 파생. 센터 전환 시 선택 기술·시트·오류 초기화. 저장·삭제 뒤 이력은 `historyVersion` 으로 1회 재조회(QA P7: 저장 1건·재조회 1회, 삭제 재조회 1회).
### 제외한 후보와 사유 (Batch 3)
| 화면 | 사유 |
|---|---|
| `manager/classes`, `manager/members`, `manager/page` | 실센터 파일럿 QA 세션 소유(직접 확인·회신) — 수정 금지 |
| `manager/subscription` | 카드 구독 결제 후속 처리(`confirmCenterBilling`)·NICEPAY 심사 UI 와 결합 — 결제 경로라 제외 |
| `manager/sales`·`membership-rules`·`staff/permissions` | 저장 후 재조회 경로 공유 — Batch 2 보류 사유 동일, 하네스 선행 |
| checkout·cart·login·reservation·ManagerNav·center/[id] | 결제·인증·예약 핵심 또는 공용 — 별도 승인 |
NOT TESTED: 권한 변경·로그아웃 중 센터 전환, 수정(편집) 시트 저장, 진도 기록 추가 시트가 열린 상태의 센터 전환(오버레이가 칩 클릭을 막아 UI 로는 불가).

## 수업매출 "회차별 금액 수정" 모달 QA 보강 (2027-01-02) — `tests/qa/classRevenueCenterSwitch/classRevenueEdit.mjs` (12/12, 수정 전 11/12)
이전 NOT TESTED 였던 항목을 브라우저 QA 로 검증. 결과: 저장 후 같은 날짜 재조회·패널 유지 PASS, 조회 실패→재시도 PASS, 저장 실패→입력 보존→재시도 PASS, 권한 없는 스태프 버튼 미노출 PASS(오너는 노출).
**결함 1건 재현·수정(중)**: 수강권1 수정 모달을 열어(느린 응답) 배경을 눌러 닫고 수강권2 를 열면, 늦게 도착한 수강권1 응답이 수강권2 모달의 금액·총액을 덮어씀(수강권2 모달에 수강권1 의 10,000×3·30,000원 표시). 서버가 합계를 검증해 잘못된 저장은 거부되지만 사용자는 틀린 금액을 보고 수정하게 됨. `editReqRef` 로 최신 요청만 반영하고 닫기 시 무효화(`closeSessionEdit`). 경합이 실제로 성립했는지는 요청 시작/종료 시각(E2pre)으로 단언.
NOT TESTED: 저장 요청 중 센터 전환(모달 오버레이가 센터 칩을 가려 UI 로는 불가 — 코드상 저장은 클릭 시점 수강권 id 로 고정), 실제 서버의 합계 검증 거절 응답 문구.

## Batch 4 (2027-01-02, Phase 3) — `app/manager/staff/permissions/page.tsx` + 잔여 21건 분류
**측정(최신 main 병합 후)**: set-state-in-effect 22 → **21**, ESLint 오류 88 → 87, `check.mjs` 신규 0, tsc 0, Vitest 3911 통과, 빌드 성공.
**결함(수정 전 브라우저로 재현 — 같은 라우트에서 `mc` 쿼리만 바뀌면 컴포넌트가 재사용됨)**
1. (중) 직원1 응답이 느릴 때 직원2 로 전환하면 늦게 온 직원1 응답이 직원2 화면을 덮어씀(A2 FAIL → PASS). 그 화면을 보고 직원2 의 권한을 바꿀 수 있어 잘못된 판단·저장으로 이어짐.
2. (중) 직원1 권한 변경 요청 중 직원2 로 전환하면 그 요청 결과가 직원2 화면 상태에 반영됨(A3a FAIL → PASS). 서버 쓰기는 클릭 당시 직원1 대상이 맞음(A3b).
3. (저) 접근 권한 확인 중 오류(내 센터 조회 실패)가 나면 로딩이 영원히 유지됨(A6 FAIL → PASS) → 오류 안내로 변경.
**수정**: 결과를 (센터|역할|직원) 키와 함께 저장하고 화면은 현재 키의 결과만 표시(키가 다르면 로딩). 인라인 async effect + `cancelled` 플래그, 저장 결과·진행 중 표시·오류도 키로 묶음. `useCallback` 제거.
**QA** `tests/qa/staffPermissionsKey/staffPermissions.mjs`: 수정 전 6/9(A2·A3a·A6 FAIL), 수정 후 **9/9**. 정상 순환 저장(허용→차단→역할따름)·권한 없는 매니저 안내·역할 권한 조회 실패 배너·잘못된 URL 안내 회귀 없음.
**남은 21건 분류 (변경 없음, 이유 명시)**
| 파일(건수) | 분류 | 이유 |
|---|---|---|
| `manager/classes`(1), `manager/members`(1) | 제외 | 실센터 파일럿 세션 소유 |
| `manager/subscription`(2), `checkout`(2)·`checkout/success`·`checkout/fail`, `cart` | 제외 | 결제·구독 경로(카드/이체 OFF 정책과 결합, 결제 확인 흐름 변경 위험) |
| `reservation`(5) | 보류 | 예약 핵심 흐름·파일럿 세션 변경 가능성. 별도 Batch 로 계측 후 |
| `login`(2) | 보류 | 인증 흐름(#311 과 의미 충돌 가능) |
| `center/[id]`(1) | 보류 | 회원 공개 센터 화면, 결제 연결 |
| `manager/sales`(2), `manager/membership-rules`(1), `components/ManagerNav`(1) | 다음 Batch 후보 | sales 는 집계 경합 QA 필요, membership-rules 는 1053줄, ManagerNav 는 모든 관리자 화면에 영향(영향 반경 최대) |
#274 는 남은 결함이 있으므로 OPEN 유지.
