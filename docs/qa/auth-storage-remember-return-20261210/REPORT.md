# Issue #296 PR-1 — 일반 로그인 remember-me · 로그인 복귀 경로 저장 실패 처리 (2026-12-10)

기준 main `287f15fc` → 브랜치 `fix/auth-storage-remember-return-20261210`. `Refs #296`(OPEN 유지). 변경: `app/login/page.tsx`(remember-me 저장 헬퍼), `lib/postLoginReturn.ts`(저장·조회 보호). OAuth state 저장·검증, Supabase 인증 저장소 어댑터, 허용 경로 검증, SQL·RLS·결제·환경변수 변경 없음.

## Issue #296 구성 (PR 분리)
- **PR-1(이 PR)**: 일반 로그인 remember-me 저장 보호 + 로그인 복귀 경로(next) 저장/조회 보호.
- **PR-2(별도 설계)**: `lib/supabaseClient.ts` 인증 저장소 어댑터 — 아래 §5 발견 사항.
- **PR-3(보안 리뷰 필수)**: 카카오·네이버 OAuth state 저장 실패 시 안전 중단·안내(fail-closed 유지).

## 1. 원인
- `handleLogin` 이 `localStorage.setItem(REMEMBER_ME_KEY…)` 를 try/catch 없이 `signInWithPassword` 앞에서 호출 → 쓰기 예외 시 인증 요청이 나가기 전에 함수가 끊기고 `setLoading(false)` 에 도달하지 못해 버튼이 "처리 중..." 으로 고착, 메시지 없음. 소셜 버튼 클릭(`handleSocial`)에도 같은 호출이 있어 remember-me 저장 실패만으로 소셜 시작이 막혔다.
- `stashPostLoginNext` 가 로그인 화면 마운트 effect 에서 `sessionStorage.setItem` 을 보호 없이 호출 → 쓰기 예외가 effect 에서 터져 화면 크래시. `consumePostLoginNext` 의 `getItem/removeItem` 도 동일.

## 2. 수정
- `saveRememberMe(on)`: `localStorage.setItem` 을 try/catch. 실패하면 저장값이 없는 것과 같다(어댑터 기본 = localStorage 기준). 정상 저장소는 기존과 동일(ON=`1`·OFF=`0`).
- `stashPostLoginNext`: 허용 경로 검증 통과 후 저장만 try/catch → 실패 시 복귀 경로 없이 진행(로그인 후 홈). `consumePostLoginNext`: 읽기·삭제를 try/catch → 실패 시 null(이동 안 함). `sanitizeNextPath`·저장 시점/이동 직전 이중 검사는 그대로.
- 카카오·네이버: **`lib/kakaoAuth.ts`·`lib/naverAuth.ts`·callback 페이지 무변경.** state 저장(sessionStorage) 실패는 기존처럼 예외로 리다이렉트가 일어나지 않는다(fail-closed).

## 3. 브라우저 QA — 수정 전(main) vs 수정 후 (`tests/qa/managerFetch/authStorage296.mjs`, 모의 인증 응답, 외부 호스트 차단, 41개 관찰)
| 시나리오 | 수정 전 | 수정 후 |
|---|---|---|
| 정상 저장소(잘못된 자격 / 500) | token 1회, 버튼 복귀, 메시지 | 동일 |
| `setItem` 차단(Quota·Security) 잘못된 자격 / 500 | **token 0회**, 버튼 "처리 중..." 비활성 고착, 메시지 없음, uncaught 1 | **token 1회**, 버튼 "로그인", 올바른 메시지(자격 오류 / 서버 오류), uncaught 0 |
| `get·set` 모두 차단 | token 0, 고착, uncaught | token 1, 버튼 복귀, 메시지 정상, 클릭 예외 0 (로드 시 예외 2는 수정 전과 동일 — 다른 코드의 getItem) |
| 연속 클릭 + 실패 후 재시도(setItem 차단) | token 0, 고착 | 더블클릭 1회 요청(중복 방지), 재시도 후 2회, 매번 메시지·버튼 복귀 |
| 로그인 중 페이지 이동 | uncaught 1 | uncaught 0 |
| 성공 응답, 정상 저장소 remember ON/OFF | `/` 이동, `sb-remember-me`=1/0, 세션 localStorage/sessionStorage | 동일(기존 정책 유지) |
| 성공 응답 + `setItem` 차단 | token 0 | token 1, 그러나 **세션 저장 불가로 `/login` 잔류**(§5 — PR-2) |
| `/login?next=/mypage`·`/reservation` | 저장 `/mypage`·`/reservation` | 동일 |
| next + 쓰기 차단 | **화면 크래시**(이메일 폼 0) | 폼 정상 렌더, 저장 없음 |
| next + 읽기 차단 | 크래시 | 크래시(§5 — `localStorage.getItem` 이 supabase-js 초기화에서 던짐, PR-2) |
| 잘못된 next · 외부 URL · 인코딩 외부 URL(`%2F%2Fevil.com`) · 백슬래시 | 저장 안 함 | 저장 안 함(동일) |
| 저장소 복구 후 재진입 | 저장 | 저장(동일) |
| 카카오·네이버 시작: 정상 | 외부 리다이렉트 1(state 파라미터 포함) | 동일 |
| 카카오·네이버: **state(sessionStorage) 저장 실패** | 리다이렉트 0 | **리다이렉트 0 (fail-closed 유지)** |
| 카카오·네이버: remember-me(localStorage)만 저장 실패 | 리다이렉트 0(remember-me 예외로 막힘) | 리다이렉트 1 — state 는 저장된 채 진행(검증 로직 불변) |
| callback: state 누락 / 불일치 / 저장 state 없음 | Edge 함수 호출 0 | 0(거부 유지) |
| callback: state 일치 | 호출 1 | 1 |
요약: 수정 전후 차이는 `setItem` 계열 차단에서 인증 요청이 나가는지·고착·uncaught·크래시뿐이며, 정상 저장소 동작과 OAuth 거부 동작은 동일.

## 4. 회귀
tsc 0 · ESLint 104 E / 27 W(변경 없음), `set-state-in-effect` 29 · Vitest 296 files / 3,377 passed(신규 `postLoginReturn.storageFailure.test.ts` 5건, 기존 `postLoginReturn*`·OAuth·Apple/Google 계약·Checkout/NICEPAY 포함) · Integration 52 files / 328 passed(전용 VM·스택) · `next build` PASS.

## 5. PR-2 로 넘기는 발견 사항 (이 PR 에서 수정하지 않음)
1. **`localStorage.getItem` 만 차단하면 로그인 화면이 크래시**(수정 전·후 동일): supabase-js 초기화가 어댑터(`pickAuthStorage` → `localStorage.getItem(REMEMBER_ME_KEY)`)·`supabase.gotrue-js.locks.debug` 를 읽다 던짐 → 에러 바운더리("화면을 불러오지 못했어요"). (`get·set` 모두 차단하면 렌더되는 비일관 동작도 있음.)
2. **쓰기 차단 + 인증 성공 시 세션을 저장하지 못해 `/login` 에 머문다**: 어댑터가 커스텀 storage 라 supabase-js 의 자동 메모리 폴백이 꺼져 있다. 인증 성공을 가장하지 않았고, 이 PR 은 로그인 요청이 나가고 오류/상태가 정확히 표시되는 데까지만 해결한다. 세션을 이 탭에서만 유지할 메모리 폴백 여부는 인증 저장 정책 변경이라 PR-2 에서 보안 영향 분석 후 결정.
3. 저장 실패 시 remember-me **OFF** 선택은 반영되지 않는다(저장값 없음 → 어댑터 기본 localStorage). 저장소가 막힌 환경에서는 어차피 세션 저장도 실패하므로 실질 영향은 PR-2 와 함께 판단.

## 6. 미해결/보고
- Capacitor iOS·Android 실기기 인증 경로: 이 PR 은 웹 로그인 화면 코드(저장 보호)만 변경 — 네이티브 경로 무변경, 실기기 재확인은 BLOCKED(기존 네이티브 계약 테스트는 PASS).
- Issue #292(날짜 경계) 간헐 실패는 이번 실행에서 나타나지 않았다.

## 7. 추가 수정(병합 전 리뷰, 2026-12-11) — `consumePostLoginNext` 경계 2건
- **A. removeItem 실패**: 읽은 경로를 삭제하지 못했는데 catch 가 값을 유지한 채 그 경로를 반환할 수 있었다(1회성 소비 보장 불가). → 삭제 실패 시 `null`(기본 경로).
- **B. 이전 경로 재사용**: sessionStorage 에 `/mypage` 가 남아 있고 `/login?next=/reservation` 진입에서 새 `setItem` 이 실패하면, 로그인 뒤 `consume` 이 과거 `/mypage` 를 반환했다. → 저장 실패 시 모듈 표시(`stashFailed`) + 이전 값 `removeItem` 시도 — `removeItem` 도 실패해도 다음 `consume` 은 `null`(표시는 1회 사용 후 해제).
- 재현: 수정 전 코드에 보강 테스트를 돌리면 4건 실패(removeItem 실패 반환, 이전 경로+setItem 실패, setItem·removeItem 동시 실패 2건), 수정 후 전부 통과. 단위 테스트 5 → 9건(+ 허용 경로 검증 유지·저장소 복구 뒤 복귀 포함, 반환값까지 검증).
- **한계**: `stashFailed` 는 모듈 메모리라 페이지가 완전히 새로 로드되면(예: 카카오·네이버로 나갔다 돌아옴) 사라진다 — setItem·removeItem 이 모두 실패하는 저장소에 이전 경로가 남아 있는 경우에만 해당. 브라우저 재시작·모듈 재초기화는 단위 테스트로 재현하지 못한다. 유효하지 않은 next(`?next=https://…`)로 진입하면 기존처럼 저장을 건너뛰어 이전 값이 남을 수 있는 점은 이번 범위 밖(기존 동작, 변경 안 함).
- 회귀: 기존 로그인·OAuth 브라우저 QA 41개 관찰 수정 직전 결과와 동일, Vitest 296 files / 3,382 passed, Integration 328, tsc 0, ESLint 104E/27W(Hook 29), build PASS.
