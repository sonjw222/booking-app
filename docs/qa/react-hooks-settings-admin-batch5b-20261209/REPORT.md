# Issue #274 Batch 5B — 설정 화면·운영자 후기 신고 QA (2026-12-09)

기준 main `9bf7e33d`(PR #291 병합, Production `dpl_6TcmuF2YuwjCLYWDn2p54n2feiee`) → 브랜치 `refactor/react-hooks-settings-admin-batch5b-20261209`. 격리 환경: 별도 Colima VM `mwhabit-b5b`(`DOCKER_HOST` 로만 지정, docker context 는 `colima` 유지), 프로젝트 `mwhabit-b5b`, API 54xxx+700, 앱 3510·프록시 3511 — 기본 VM 디스크가 98% 라 같은 VM 에 스택을 더 띄우지 않았다(고아 볼륨 미삭제). 쓰기 액션(신고 처리·삭제)·결제·주문은 실행하지 않았다.

## 1. 대상과 실제 오류 (현재 ESLint 재확인: 기대 4건 = 실제 4건 + 로그인 2건)
| 파일 | 줄 | 분류 | 이번 Batch |
|---|---|---|---|
| `app/settings/notifications/page.tsx` | 47 | localStorage 알림 설정 복원 — effect 안 동기 `setPrefs` | **수정** |
| `app/settings/theme/page.tsx` | 79 | localStorage 테마 복원 — effect 안 동기 `setTheme` | **수정** |
| `app/settings/theme/page.tsx` | 97 | `matchMedia` 현재값 복사 — effect 안 동기 `setSystemDark` | **수정** |
| `app/admin/reviews/page.tsx` | 56 | 탭(상태) 변경 시 `load()` — 로딩 표시 동기 setState | **수정** |
| `app/login/page.tsx` | 77, 126 | Apple 버튼 플랫폼 판정 / URL 파라미터 메시지 | **분석만**(코드 미변경) → `LOGIN_ANALYSIS.md` |
→ 4건 해결(33 → 29). 설정 화면과 관리자 리뷰는 서로 얽히지 않아 한 PR 에 포함(위험 낮음·구조 독립).

## 2. 수정 전 동작 기록 → 수정 후 구조
**알림 설정**: 기본값(예약·대기 승격·리마인더 켜짐, 혜택 꺼짐)으로 서버/첫 하이드레이션 렌더 후, effect 가 localStorage(`noti_prefs`)를 읽어 즉시 상태로 복사. → 수정 후: 같은 파일 방식(홈·검색과 동일)의 **마운트 직후 한 번, 마이크로태스크로** 복원(`Promise.resolve().then(setPrefs)`). 저장소에서 파생하지 않은 이유: 저장 실패(사생활 모드) 시 토글이 세션 안에서만 반영되는 기존 동작을 유지하기 위해. 서버/첫 렌더는 기본값, 마운트 뒤 저장값 — 동일.
**테마 설정**: ① 저장 테마 복원 — 같은 마이크로태스크 방식 + **저장소 접근 실패 시 기본값("system")으로 폴백(try/catch)**. 수정 전에는 `localStorage.getItem` 의 예외가 effect 에서 그대로 던져져 **화면이 크래시**했다(QA T6 FAIL → PASS: 기존 결함의 부수 개선, 기능·디자인 변경 아님). ② `matchMedia("(prefers-color-scheme: dark)")` — **`useSyncExternalStore`**(구독 내용은 예전 effect 와 동일: `change` 이벤트 시 갱신, 서버 스냅샷 `false` = 예전 초기값 → 하이드레이션 불일치 없음). 다크 모드·테마 기능을 비활성화/신규 활성화하지 않았고 `applyTheme`/`resolveEffectiveTheme`/레이아웃 인라인 스크립트는 그대로.
**운영자 후기 신고**: 두 effect(마운트 후 운영자 확인→조회, 상태 변경 시 재조회, 둘 다 `eslint-disable react-hooks/exhaustive-deps`)와 가드 없는 `load()` → 수정 후: `checkPlatformAdmin` 은 그대로 먼저 수행(비운영자는 신고 조회 요청 0건 유지)하고, 운영자일 때만 `[isAdmin, status]` 하나의 effect 가 `useLatestRequest` 로 조회(최신 요청만 반영, 상태/재요청/언마운트 시 이전 응답 폐기), 탭 변경은 `useResetOnChange([status])` 로 같은 렌더에서 로딩·오류 초기화, 처리(확인/기각/삭제) 직후 재조회는 기존 `load` 래퍼(로딩 → 오류 초기화 → 조회) 유지. 조회 시점·요청 수 동일(운영자 최초 진입 신고 목록 1회). 기존 `eslint-disable` 주석 2개는 구조 정리로 불필요해져 사라졌다(새 disable 추가 없음).

## 3. 결과
| 항목 | 전 | 후 |
|---|---|---|
| `set-state-in-effect` | 33 | **29**(4건 해결, 남은 중 로그인 2건은 분석만) |
| ESLint Error / Warning | 108 / 27 | **104 / 27**(신규 0, baseline 87 → 83 키 증가 0) |
| `npx tsc --noEmit` | 0 | **0** |
| Vitest `tests/unit` | 3,372 passed | **3,372 passed** · 10 skip(테스트 수정 없음) |
| Integration 전체(새 스택, 17:28 KST) | — | **52 files / 328 passed** · 3 skip |
| `next build` | — | PASS |

## 4. 브라우저 QA (`tests/qa/managerFetch/settingsAdminBatch5b.mjs`) — 수정 전 main 21/22 → 수정 후 **22/22**, OBS 동일(아래 개선 제외)
- **알림 설정**(N1·N2·N3·N5·N6): 저장 없음=기본값·하이드레이션 오류 0 · 저장값(예약 꺼짐·혜택 켜짐 등) 마운트 뒤 반영·하이드레이션 0 · 토글 저장→새로고침→다른 화면 이동 뒤 재진입 유지 · 계정 변경(A→B) 후에도 기기 저장 값 동일 · 저장소 접근 실패(getItem/setItem 예외 주입): 크래시 없이 기본값, 토글 세션 내 반영.
- **테마 설정**(T1·T2·T4·T5·T6·T8): 저장 없음='시스템 설정 따르기' · 저장 다크='다크 모드' 선택·`data-theme=charcoal` · 라이트 선택→저장·적용·새로고침 유지 · OS 다크/라이트 변경 시 system 상태 `data-theme` 따라감 · 라이트 모드 카드 스타일 지문(배경·글자·테두리·스와치) 동일 · **저장소 접근 실패: 수정 전 크래시(FAIL) → 수정 후 정상 열림(PASS)**.
- **운영자 후기 신고**(R1~R9): 비운영자(TEST_USER_A) 접근 불가 안내·신고 조회 요청 0 · 운영자 최초 조회(대기 2건) · 탭 전환마다 해당 상태만·조회 1회씩(3회) · 500 실패→오류 표시→다른 탭에서 복구 · **이전 응답 1.8초 지연 후 빠른 탭 전환: 수정 전 main 은 늦게 온 '대기' 응답이 마지막 선택(기각) 목록을 덮어써 최종 '대기'가 표시(실제 결함 재현, FAIL) → 수정 후 최종 '기각'만(PASS)** · 언마운트 후 늦은 응답 pageerror 0 · 요청 수 동일(운영자 최초 진입 `review_reports` 1회, `accounts` 2회).
- 하이드레이션 오류 전 과정 0건(수정 전·후). **Issue #275(로그인 상태 404 화면 React #418)와 별개** — `/settings/*`·`/admin/reviews` 신규 오류 없음. 쓰기 요청 0건.
- 정직한 한계: 테마 화면의 `systemDark` 값은 현재 UI 에 보이는 결과가 없다(`system` 옵션 스와치는 고정 반반, 다른 옵션은 id 로 고정) — 값 변화 자체가 아니라 구독·`data-theme` 적용·크래시 없음으로 검증. 관리자 신고 화면의 처리(확인/기각/삭제) 액션은 쓰기 동작이라 실행하지 않음(`load` 래퍼 재사용은 코드 동일 구조).

## 5. 회귀 (수정 반영 빌드, 전용 환경)
Part A `memberSearch` 21 · Part B `checkoutCoupon` 17 · `checkoutPayload` 8 · Batch 4A 27 · 센터 없는 계정 5 · Batch 3 64 · 센터 권한 전환 16(※) · 상태 초기화 23 · batch2b 19 · **sheetCheckout 41/41** · classPasses 6 · backPolicy 6 · returnFlow 8 · **reviewPath(NICEPAY) 27/27** · backLoop 14 · sheetDrag 15 · sheetStress 26 · Batch 4B 마이페이지 40 · Batch 5A 공개 화면 25. BLOCKED 는 실기기 전용(backPolicy 1·backLoop 2·sheetDrag 1·sheetStress 1). 예약·Checkout·NICEPAY 계약은 Vitest unit 포함 PASS. ※ Q13 은 "[심사 전용]" 소속 순서 문제(Batch 4A 보고서 §8) — 정지 후 재실행 16/16.
- 스위트 중 NICEPAY·sheet 계열은 원본이 `mwhabit-reviewpath` 컨테이너·3216/3217 을 하드코딩해 **저장소 밖 임시 복사본(컨테이너·포트만 치환)** 으로 실행(원본·다른 스택 미접촉). Issue #292(날짜 경계) 간헐 실패는 이번 실행(15:12~17:25 KST, 자정 무관)에서 나타나지 않았다.

## 6. BLOCKED / 한계
- 실기기 전용(iOS/Android) 항목, 로그인 두 건의 모의 플랫폼(Capacitor Android) QA 는 분석 단계라 미실행.
- 정리: 전용 VM·스택은 PR 후 삭제(`colima delete mwhabit-b5b`).
