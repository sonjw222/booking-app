# #274 react-hooks/set-state-in-effect — 재조사 및 Batch 1 (2026-12-23)

## 재조사(main `d7bbd67f`, `npx eslint app lib`)
- 전체: 오류 94 / 경고 27. `set-state-in-effect` **28건 · 18개 파일**(이전 보고와 동일).
- 파일별: cart 1, center/[id] 1, checkout/fail 1, checkout 2, checkout/success 1, ManagerNav 1, login 2, manager/announcements 1, class-revenue 2, classes 1, members 1, membership-rules 1, progress/record 2, sales 2, settlement 1, staff/permissions 1, subscription 2, reservation 5.

## 분류(요지)
| 분류 | 파일 |
|---|---|
| 데이터 조회 후 결과 처리(effect 가 `load()` 콜백 호출 — 컴파일러가 콜백 내 setState 를 동기로 추적) | announcements, settlement, staff/permissions, membership-rules(`load` 가 저장 후에도 재사용), class-revenue, sales, members, classes, subscription, progress/record |
| URL 파라미터/외부 복귀 처리(effect 첫 줄 동기 setState) | checkout/success·fail, checkout, cart |
| 인증·권한(변경 위험 높음) | login(#311·#318 과 파일 충돌), staff/permissions(가드 분기의 동기 setState) |
| 복합 화면 | reservation 5건, center/[id], ManagerNav |

## Batch 1 (저위험·단일 도메인 manager 초기 조회 2개 파일, 28→26건)
- `app/manager/announcements/page.tsx`, `app/manager/settlement/page.tsx`: `useCallback` 로더를 **effect 안 async 함수**로 옮기고(응답 후에만 setState) 센터 변경/언마운트 시 이전 응답을 버리는 `cancelled` 플래그를 추가. `loading` 계열 state 는 이미 `true` 로 시작하므로 초기 동작 동일. 두 로더는 effect 외에 호출되지 않음(grep 확인). disable 주석·setTimeout·queueMicrotask 사용 없음.
- 수정 전후: `set-state-in-effect` 28→**26**, 18→**16**개 파일, 전체 오류 94→92(이 규칙 2건 감소 외 변화 없음), 경고 27 동일.
- 동작 차이(의도적): 센터 변경 시 이전 요청의 응답이 늦게 도착해도 덮어쓰지 않음(경쟁 제거). 센터 변경 후 재조회 중 로딩 스피너를 다시 띄우지 않음(announcements 는 첫 로드 후 `setCenterId` 로 재실행되는 구조라 목록이 즉시 유지됨).
- 검증: tsc 0, 변경 파일 ESLint 해당 규칙 0, 전체 Vitest 3529 통과. **브라우저 QA 미수행** — 매니저 로그인·센터 데이터가 필요한 화면이라 격리 환경에서 계정/센터 시드가 필요(BLOCKED, CI E2E 가 이 화면을 직접 다루는지는 확인하지 못함).

## 보류(이유)
- reservation·center/[id]·ManagerNav·cart·checkout* : 성능·UX 감사(#315, `audit/performance-ux-20261223`)가 후속 패치 대상으로 삼을 가능성이 높은 화면 → 충돌 회피로 건드리지 않음.
- login: #311·#318 과 같은 파일 → 순차 필요.
- staff/permissions·membership-rules: 가드 분기의 동기 setState·저장 후 재조회 재사용으로 구조 변경이 필요 — Batch 2 설계 후.
- 다음 Batch 후보(저위험): class-revenue, sales, subscription(같은 manager 조회 패턴).
