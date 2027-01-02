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
