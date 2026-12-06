# Issue #283 Part A — 쿠폰 지급·지정 회원 검색 비동기 경쟁 (2026-12-06)

기준 main `2e4e5d59`(PR #285 병합, Production `dpl_EC9bBNXmQjXSxZAMVQwsaHXkTam4`) → 브랜치 `fix/coupon-member-search-race-20261206`. 격리 로컬 Supabase(`mwhabit-reviewpath`) + `next build`/`start`, 수정 전 main 을 **같은 DB 상태**에서 빌드해 같은 시나리오(`tests/qa/managerFetch/memberSearch.mjs`)로 비교. 실제 쿠폰 지급 RPC 는 요청을 가로채 모의 응답(DB 변경 없음), 외부 호스트 차단, 공유 `mwhabit-isolated`·:3100·터널 미접촉. Part B(checkout 쿠폰 잔존)는 이번 범위 밖 — Issue #283 OPEN 유지.

## 1. 결함 재현 (수정 전 main) — 쿠폰 지급 시트 + membership-rules 모두 재현
| 시나리오 | 쿠폰 지급 시트 | membership-rules 지정 회원 |
|---|---|---|
| 1 A 요청 1.8초 지연 → B 먼저 완료 | **FAIL** mid=B → 최종 **A**(늦은 A 응답이 B 를 덮음 — Issue 의 D1) | **FAIL** 동일 |
| 2 A → B(응답 지연) → A 빠른 전환 | **FAIL** 최종 **B** (늦은 B 가 현재 A 를 덮음) | **FAIL** 동일 |
| 3 검색어 지우기 | **FAIL** 지운 뒤 늦은 A 응답이 결과를 **되살림** | **FAIL** 동일 |
| 4 검색 실패(500) → 재시도 | PASS(빈 결과 폴백·재검색 정상) | PASS |
| 5 센터 변경 | **FAIL** 변경 뒤 도착한 이전 센터 응답이 보임 | **FAIL** 동일 |
| 6 시트 닫고 재열기 | **FAIL** 닫힌 사이 도착한 응답이 결과를 채움(재열기 후 이전 결과) | **FAIL** 동일(재열기 직후 이전 결과) |
| 7 디바운스·요청 수 / 8 언마운트 후 응답 | PASS | PASS |
→ 10 FAIL(쿠폰 5 + 규칙 5). Issue 에는 쿠폰 지급 시트만 확정, membership-rules 는 "점검 필요"였으나 **동일 결함을 확인**해 같은 PR 에서 수정.

## 2. 실제 원인
두 화면의 검색 effect 는 `setTimeout(150ms)` 안에서 `fetchMembers(...).then(setResults).catch(() => setResults([]))` 를 호출하고 **cleanup 에서 타이머만** 지운다. 디바운스가 끝나 이미 나간 요청은 무효화되지 않아, effect 가 다시 실행되거나(검색어·센터 변경) 조건이 꺼져도(검색어 삭제·시트 닫힘·언마운트) 늦게 도착한 응답(성공·실패 모두)이 최신 상태를 덮는다. 또한 `fetchMembers` 는 센터 회원 전체를 받아 클라이언트에서 키워드로 거르므로 URL 에 검색어가 없어, 응답 도착 순서가 곧 화면 결과가 된다. 센터 변경 시에는 결과 초기화 조건(`issueSearchEnabled`/`visSearchEnabled`)에 센터가 없어 이전 센터 결과가 새 응답까지 남았다.

## 3. 수정 (가장 작은 변경 — 공통 훅 변경 없음, `useLatestRequest` 미적용)
이 effect 는 "검색어·센터·열림 상태가 바뀌면 다시 시작하는 단일 요청"이라 effect 수명에 묶인 `cancelled` 플래그가 순번 가드보다 작고 정확하다(검색 조건이 없어지는 순간 cleanup 이 곧바로 이전 요청을 무효화).
- `app/manager/coupons/page.tsx`: effect 에 `let cancelled = false`, cleanup 에서 `cancelled = true; clearTimeout(t)`, `.then`/`.catch` 에서 `if (!cancelled)` 확인. 렌더 중 초기화를 `useResetOnChange([issueSearchEnabled, centerId], () => setIssueResults([]))` 로(센터 변경 시에도 즉시 비움, 검색어만 바뀌는 A→B 에서는 기존처럼 새 응답까지 이전 결과 유지).
- `app/manager/membership-rules/page.tsx`: 같은 방식. `.finally` 의 `setVisSettledKey` 도 `cancelled` 확인(검색 중 표시 파생값이 늦은 응답으로 흔들리지 않게), 초기화는 `useResetOnChange([visSearchEnabled, centerId], () => { setVisMemberResults([]); setVisSettledKey(null); })`.
- 150ms 디바운스·`fetchMembers` 호출·결과 상한 30·회원 체크/지급 대상 ID 로직·지급 RPC·DB·권한·checkout·결제 코드 변경 없음.

## 4. 수정 전 → 후 (브라우저 QA, 동일 DB·동일 시나리오)
| | 수정 전 main | 수정 후 |
|---|---|---|
| `memberSearch.mjs` | **11 PASS · 10 FAIL** | **21 PASS · 0 FAIL · 0 BLOCKED** |
| 시나리오 1 A 지연→B 먼저 | 최종 A(결함) | 최종 B ✔ (두 화면) |
| 시나리오 2 A→B→A | 최종 B(결함) | 최종 A ✔ |
| 시나리오 3 검색어 삭제 | 지운 뒤 A 부활(결함) | 빈 상태 유지 ✔ |
| 시나리오 4 실패(500)→재시도 | 빈 결과·재검색 정상 | 동일 ✔ (기존 폴백 유지) |
| 시나리오 5 센터 변경 | 지연 응답이 이전 센터 결과 표시(결함) | 즉시 비움·지연 응답 무시 ✔ |
| 시나리오 6 시트 닫기·재열기 | 이전 결과 잔존(결함) | 입력·결과 비어 있음, 늦은 응답 무시 ✔ |
| 시나리오 7 디바운스(글자 간격 40ms) | 요청 1회 | 요청 1회 ✔ (입력 멈춘 뒤 추가 요청 0) |
| 시나리오 8 언마운트 후 응답 | pageerror 0 | pageerror 0 ✔ |
| 시나리오 9 체크 상태 = 지급 대상 ID(쿠폰, RPC 모의) | PASS | PASS: 칩 [A,B]·"선택 2명"·RPC 본문 `p_center_member_ids` 2건이 DB 의 실제 center_members id 와 일치 |

## 5. 요청 수 (center_members) 전후
시나리오별 요청 수(1: 2, 2: 3, 3: 1, 7: 1)와 전체 합계 **38 → 38**(동일). 늦은 응답을 버릴 뿐 요청을 더 보내거나 줄이지 않는다.

## 6. 검증
| 항목 | 결과 |
|---|---|
| `npx tsc --noEmit` | 0 |
| ESLint | **116 E / 28 W**(변경 전과 동일), `set-state-in-effect` 41 유지, 새 경고·오류 0, baseline 변경 없음 |
| Vitest `tests/unit` 전체 | 3,359 passed · 10 skip(기존과 동일, 테스트 수정 없음) |
| Integration 전체(새 스택) | 52 files / 328 passed · 3 skip |
| `next build` | PASS |
| 매니저 Batch 1~4A 회귀 | Batch 4A 27/27 · 센터 없는 계정 5/5 · Batch 3 목록형 64/64 · 센터 권한 전환 16/16(아래 Q13 주) · 태블릿 nav·상태 초기화 23/23 · batch2b 19/19 |
| 예약·상품·결제·NICEPAY | sheetCheckout 41 · classPasses 6 · backPolicy 6 · returnFlow 8 · reviewPath(NICEPAY 심사) 27 · backLoop 14 · sheetDrag 15 · sheetStress 26 — 이전과 동일, BLOCKED(실기기 전용 5건)도 동일 |
| GitHub CI | PR 본문 참조 |
- Q13 주: 이 시험 DB 에서 "[심사 전용]" 센터 소속이 첫 센터로 선택되면 권한 조회 500 모의가 가로챌 요청이 없어 Q13 이 실패(Batch 4A 보고서 §8 — 시험 데이터 순서 문제, 수정 전 main 도 동일). 그 소속을 격리 DB 에서 정지하고 재실행 시 수정 전 main 16/16 · 수정 후 16/16.

## 7. BLOCKED / 한계
- 실기기 전용(iOS/Android 제스처·카드사 앱 실복귀) — 이번 변경과 무관.
- Part B(checkout 상품 전환 중 이전 쿠폰 잔존)는 결제 인접이라 이번 범위 밖 → Issue #283 에 남김.
