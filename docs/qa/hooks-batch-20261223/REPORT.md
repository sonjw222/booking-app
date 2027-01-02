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

## 2차 보완 — 센터 전환 회귀 수정 (후속 지시)
**발견한 결함(Batch 1 초안, 심각도 중간 — 병합 전 발견·미배포)**: 센터를 바꿔도 `*Loading` 이 true 로 돌아가지 않아 ① settlement: 이전 센터 계좌가 폼에 남은 채 새 센터에 **저장**될 수 있었음(잘못된 저장), 새 센터 조회 실패 시에도 이전 계좌 표시 ② announcements: 이전 센터 공지가 새 센터 응답 전까지 표시되어 수정·삭제 대상이 될 수 있었고, 센터 전환 시 같은 센터 공지를 2회 조회(중복 요청).

**수정**: 조회 결과·편집값·메시지를 **조회한 `centerId` 와 함께** 저장하고 렌더 중에 현재 센터와 일치할 때만 파생해 사용(`useMyEffectivePerms` 와 같은 기존 패턴).
- settlement: `manual`(상태 ok/error + 편집값 + 메시지)·`acct` 를 centerId 귀속. 로딩 = "현재 센터의 조회 결과 없음"(파생, 동기 setState 없음). 저장은 현재 센터 조회 **성공(ok)** 후에만, 저장 요청은 시작 시점의 `cid`·입력값에 귀속, 저장 완료 메시지는 그 센터 상태에만 반영, 조회 실패 시 폼 대신 오류+"다시 불러오기"(이전 센터 값 미표시).
- announcements: 센터 목록 조회(1회)와 센터별 공지 조회를 effect 두 개로 분리(중복 요청 제거), 목록은 `{centerId, rows}` 귀속, 센터 전환 시 작성 시트 닫기·오류 초기화, 저장/삭제 후 토스트·오류는 `activeCenterRef` 로 "아직 같은 센터를 보고 있을 때만", 조회 실패 시 오류 + "다시 불러오기".
- ESLint disable·setTimeout·queueMicrotask·로딩 제거·기능 삭제·테스트 완화 없음. 진단 수치는 28→26 유지(수정 전후 동일: 오류 92/경고 27, 신규 오류 0).

**격리 브라우저 QA**(`tests/qa/managerCenterSwitch/centerSwitch.mjs`, 더미 Supabase REST 전부 모킹·외부 호스트 차단, 센터별 지연/실패 주입): **17/17 PASS**. 동일 스크립트를 수정 전 코드(`dd4d8eb4`)에 돌리면 **8건 FAIL**(S2·S4·S5·S6·N2·N3·N4·N5) — 회귀 재현 확인.
- 확인한 항목: 첫 화면 / A→B(B 지연) / A→B→A 빠른 전환 / B 조회 실패 / 조회 중 저장 시도(버튼 자체 없음, 저장 요청 0) / 저장 중 센터 전환(저장은 A 1건, B 0건, B 화면 메시지 오염 없음) / 늦은 응답 무시 / 공지 중복 조회 없음(B 1회) / 삭제 요청 0.
- **NOT TESTED**: 공지 작성·수정·삭제를 UI 로 수행하는 중 센터 전환(작성 에디터·`appConfirm` 의존), 권한 변경·로그아웃 중 전환, 실제 Supabase 응답 형식 차이. 코드상 보호(`activeCenterRef`·시작 시점 `cid` 귀속)는 있으나 브라우저로 검증하지 못함.
