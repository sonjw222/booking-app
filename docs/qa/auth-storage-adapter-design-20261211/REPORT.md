# Issue #296 PR-2 — Supabase 인증 저장소 어댑터 분석·설계 (2026-12-11)

**설계 단계 — 인증 코드는 수정하지 않았다.** 기준 main `88e696aa`(PR-1 #297 병합 후, Production `dpl_2iQVVQCJYgJWmWFfusbudZZwVx8R`). 분석 근거는 설치된 `@supabase/supabase-js` **2.110.8** / `@supabase/auth-js` **2.110.8**(package.json `^2.110.5`, 락 기준) 소스와 격리 실험이다. 토큰은 전부 모의 고정 문자열이고 로그에는 존재 여부·라벨만 있다. 실험 스크립트·로그: `experiments/`, `logs/`.

## 0. 요약(핵심 5가지)
1. **getItem 크래시는 우리 어댑터가 아니라 auth-js 모듈 평가 시점(`lib/locks.js`)의 `supabase.gotrue-js.locks.debug` 읽기에서 난다.** `supportsLocalStorage()`는 쓰기 프로브만 하므로 "쓰기는 되고 읽기만 던지는" 비현실적 저장소에서만 import 시 예외 → 앱 전체(`/login`·`/`) 크래시. 어댑터 수정으로는 못 고치며, 실제 브라우저에서 이런 조합은 거의 없다(P3, 문서화·업스트림 보고).
2. **쓰기 차단 + 인증 성공 = `signInWithPassword` 가 반환이 아니라 예외를 던진다.** `handleLogin` 에는 try/catch 가 없어 **버튼이 "처리 중..."에 영구 고착 + uncaught** — **PR-1 은 "인증 응답 실패"만 검증했고 이 경로는 검증하지 못했다(PR-1 의 공백, 정직하게 기록).** 서버에는 세션이 만들어지지만 클라이언트는 저장 못 하고 앱은 비로그인으로 판정한다(가짜 로그인은 없음 = fail-closed).
3. **remember-me 어댑터는 저장소 오류와 무관하게 구조 결함이 있다**: 선택 플래그가 전역 단일 스위치라 로그인 후 플래그가 바뀌거나(다른 탭 OFF 로그인 등) 과거 세션이 다른 저장소에 남으면 **세션이 다른 저장소에 고립되고 로그아웃이 지우지 못한 채 잔존**한다. 정상 환경에서 재현된다 → 저장소 실패 처리보다 우선순위가 높다.
4. **탭 한정 메모리 폴백(방법 B)은 이 앱에서 효과가 없다.** 로그인 성공 직후 `window.location.replace("/")` 로 전체 문서를 다시 로드하고 이후 대부분의 이동도 전체 로드라 메모리 세션이 즉시 사라진다. 인증을 가장하지 않고 **명시적으로 실패시키는 방식(A)** 이 맞다.
5. **권고: C(저장소 선택 고정·양쪽 정리) + A(명시적 실패·핸들러 보호), B 는 채택하지 않음.** 3단계로 분리(§8).

## 1. 실제 호출 경로 확정

### 1-1. `localStorage.getItem` 만 차단 → 크래시(브라우저 실측, 호출 스택 계측)
- 첫 번째 차단 호출은 테마 초기화 인라인 스크립트의 `app_theme` 읽기(별개, 보호됨)이고, 그다음 **`supabase.gotrue-js.locks.debug` @ module evaluation**(번들 `…js:11:55279`, `lib/locks.js:25-27`).
- 코드(2.110.8): `internals.debug = !!(globalThis && supportsLocalStorage() && globalThis.localStorage && globalThis.localStorage.getItem('supabase.gotrue-js.locks.debug') === 'true')`. `supportsLocalStorage()`(`lib/helpers.js:53-84`)는 `setItem`/`removeItem` **쓰기 프로브**가 성공해야 true → 그때만 `getItem` 이 호출되고 거기서 던지면 **모듈 평가 단계 예외** → 번들 로드 실패 → 에러 바운더리("화면을 불러오지 못했어요"). 이 플래그는 라이브러리가 "@deprecated, 클라이언트 효과 없음"으로 표기한 것이다.
- 브라우저 실측(B2): `ls.get` 만 차단 → `/login`·`/` 둘 다 크래시, `ls.get+ss.get` → 둘 다 크래시, `ss.get` 만 → 렌더(어댑터는 OFF 일 때만 sessionStorage 를 읽음), `ls.rm` 만·`ls.set` 만 → 렌더.

### 1-2. 읽기·쓰기 모두 차단 → 렌더되는 이유
쓰기 프로브가 실패해 `supportsLocalStorage()`=false → 위 `getItem` 이 아예 호출되지 않아 모듈 평가는 통과. 이후 어댑터 `pickAuthStorage()` 의 `localStorage.getItem(REMEMBER_ME_KEY)` 가 **런타임**에 던지지만 라이브러리 내부 `_recoverAndRefresh`(`console.error` 후 return)·`initialize().catch` 가 일부 삼키고, 일부(`onAuthStateChange` 의 초기 세션 방출 등)는 **처리 안 된 Promise 거부**로 새 나온다(브라우저 `pageerror` 3건 "get blocked", Node `unhandledRejection` 2건). 로그인 호출 자체는 어댑터 get 에서 `signInWithPassword` 가 SecurityError 를 던진다(Node X1).
→ **크래시/렌더의 차이는 어댑터가 아니라 "쓰기 프로브 → 모듈 평가 시 getItem 호출 여부"** 이다.

### 1-3. 단계별 귀속
| 단계 | 읽기 예외 시 | 쓰기 예외 시 |
|---|---|---|
| ① 클라이언트 초기화(createClient) | 던지지 않음 | 던지지 않음 |
| ② auth-js 모듈 평가(`locks.debug`) | **크래시**(쓰기 정상일 때만) | 프로브 실패로 건너뜀 |
| ③ `pickAuthStorage()` REMEMBER_ME 조회 | 초기화 복구·getSession·onAuthStateChange 에서 던짐(일부 처리 안 됨) | — |
| ④ 세션 getItem | ③과 같은 경로(어댑터가 먼저 던짐) | — |
| ⑤ 페이지 effect | PR-1 이후 remember/복귀 경로는 보호됨 | PR-1 이후 보호됨 |
| ⑥ 복구 경로 | 없음(에러 바운더리 "다시 시도"는 같은 결함 재발) | 로그인 핸들러에 없음(§2) |

## 2. 쓰기 실패 → 세션 저장 문제
auth-js `signInWithPassword`(2.110.8 `GoTrueClient.js:914~`): 서버 성공 → `await this._saveSession(session)` → `setItemAsync` → 어댑터 `setItem` 예외 → `catch` 에서 `isAuthError`가 아니면 **다시 throw**(예외 반환이 아님). `_notifyAllSubscribers('SIGNED_IN')` 는 실행되지 않는다.

| 측정(Node X1 = 라이브러리 + 어댑터 복사, 브라우저 B1 = 실제 앱) | 결과 |
|---|---|
| 인증 API(`/auth/v1/token`) | **1회, 성공(모의)** |
| `signInWithPassword` | **THROW**(`SecurityError`/`QuotaExceededError`) |
| Supabase 내부 세션 | 저장 안 됨(`getSession` → 없음) |
| 앱 로그인 판정(`/` 의 `getSession()`) | **비로그인**(세션 토큰이 실린 요청 0) — 거짓 로그인 없음 |
| 로그인 화면(B1) | **버튼 "처리 중..." 영구 고착, uncaught 1, `/login` 잔류**(`ls.set`·`ls+ss.set`·`ss.set`+OFF) |
| `ss.set` 만 차단 + remember **ON** | 정상(ls 에 저장) |
| `ls.rm` 만 차단 | 로그인 정상(삭제 실패는 로그인 경로에 영향 없음) |
| 서버 측 | 세션이 발급되었으나 클라이언트가 보유하지 못함(고아 세션, 로그아웃 요청 없음 — 만료까지 서버에만 존재, 토큰은 외부에 노출되지 않음) |
→ `handleLogin` 은 `await supabase.auth.signInWithPassword(...)` 를 try 없이 호출하므로 `setLoading(false)` 가 실행되지 않는다. **PR-1 의 "로딩 고착 해소"는 인증 실패 응답에만 해당**했다.

## 3. remember-me ON/OFF 정책 분석
현재 정책: 플래그 `sb-remember-me`(항상 localStorage). `"0"`→sessionStorage, 그 외(없음·`"1"`)→localStorage, Node→메모리. **저장소 선택(`pickAuthStorage`)이 get/set/remove 호출마다 평가된다.**
- 저장소 오류 시 OFF 미반영: 플래그 쓰기(PR-1 `saveRememberMe`)가 실패하면 값이 없어 localStorage(ON 동작)를 선택한다. 다만 같은 상황에서 세션 쓰기도 localStorage 오류로 실패하므로 **정책 위반 상태의 세션이 실제로 저장되지는 않는다**(fail-closed). `ss.set` 만 막힌 OFF 는 쓰기 실패로 명시 실패(Node X1).
- 기존 사용자 호환: 플래그가 없는 기존 로그인·Playwright storageState 는 localStorage 를 계속 사용해야 한다(supabaseClient.ts 주석 — 변경 시 E2E 가 조용히 깨진다).

## 4. 저장소 선택 일관성(10개 시나리오) — Node X1~X4
| # | 시나리오 | 관찰(재현) | 위험 |
|---|---|---|---|
| 1 | 로그인 도중 ON→OFF | 세션이 sessionStorage 에 저장(플래그 읽는 시점에 따름) | 의도와 다른 저장소, 낮음 |
| 2 | 세션 저장 중 저장소 접근 실패 | `signIn` THROW, 고아 서버 세션(§2) | UX·핸들러 |
| 3 | ls 정상 / ss 만 실패 | ON: 정상, OFF: 쓰기 실패(THROW) | OFF 는 명시 실패가 정책에 부합 |
| 4 | ss 정상 / ls 만 실패 | ON: 세션 쓰기 THROW. OFF 선택도 플래그(ls)를 저장하지 못해 ON 취급 → THROW (브라우저 B1 `ls.set 차단`, Node X1) | OFF 선택이 반영되지 않고 명시 실패 |
| 5 | 세션 저장 후 remember 변경(ON→OFF) | **ls 의 세션은 `getSession` 에 안 보이고 `signOut` 도 지우지 못해 ls 에 잔존**(X4) | **중간~높음**: 플래그 제거·재설정 시 세션 부활 |
| 6 | 토큰 갱신 직전·직후 저장 오류 | `refreshSession` THROW, 로컬은 구 세션 유지, 서버는 refresh token 회전(공식 동작 — **미실측**) → 다음 갱신 실패 가능 | 로그아웃으로 귀결, 중간 |
| 7 | 로그아웃 중 removeItem 실패 | **`signOut` THROW(서버 로그아웃 요청은 이미 전송), 로컬 세션 잔존, 저장소 복구 시 `getSession` 이 세션 복원**(X3). 액세스 토큰은 만료까지 로컬에서 유효처럼 보임. `lib/mypage.ts logout()` 은 `await signOut()` 를 보호하지 않아 `/login` 이동 자체가 중단 | **높음**(보안: 로그아웃 불완전) |
| 8 | 기존 저장소에 과거 세션 | OFF 로그인 시 ls 의 과거 세션 `tok-OLD` 가 **계속 남음**, 로그아웃해도 ls 는 그대로(X4) | **중간~높음** |
| 9 | 두 탭이 서로 다른 remember | 플래그는 origin 전역(localStorage). 탭 B 가 OFF 로그인하면 탭 A(ON 세션은 ls)의 `getSession` 이 sessionStorage 를 읽어 **A 가 로그아웃된 것처럼 동작**, A 의 ls 세션은 고립 잔존 | 중간 |
| 10 | 저장소 실패 후 복구 | `set` 차단 → 복구 후 재로그인 시 정상(서버 토큰 요청 2회, 첫 번째는 고아) | 낮음 |
BroadcastChannel(브라우저 전용, auth-js)은 이벤트 알림만 전달하고 **세션 상태 일치는 저장소 읽기에 의존** — 위 결함은 알림으로 해소되지 않는다(Node 실험은 `isBrowser()` 아님이라 미모사; 브라우저 2탭 실험은 이번 범위에서 미실시 — 한계).

## 5. 해결 방식 비교
| 항목 | A. 예외 처리 + 명시적 실패 | B. 탭 메모리 폴백 | C. 저장소 선택 고정·양쪽 정리 |
|---|---|---|---|
| 개념 | 어댑터 get 은 실패 시 null(= 비로그인), set 실패는 위로 전달, 로그인·로그아웃 핸들러에서 try/catch + 안내 | set 실패 시 모듈 메모리 Map 에 보관 | 세션을 저장한 쪽을 단일 진실로 취급: get 은 선호 저장소 우선 후 반대편 조회, set 은 선택 저장소에 쓰고 반대편 삭제, remove 는 양쪽 삭제 |
| 이 앱에서의 효과 | 거짓 로그인 없음, 고착 해소, 사용자 안내 | **로그인 후 `location.replace("/")` 전체 로드로 메모리 소멸 → 효과 없음**(대부분 이동이 전체 로드) | 고립·잔존·탭 간 불일치 해소, 로그아웃 완전성 ↑ |
| 보안 | fail-closed | 토큰이 메모리에만 있어 XSS 노출은 sessionStorage 와 유사하나 **새로고침마다 소멸 → 의도치 않은 반복 로그인 유도**, remember-ON 사용자에게 영속성 오해, 저장 실패 사실 은폐 | 반대편 읽기 허용은 "세션 한 벌만 존재"를 보장하는 set/remove 규칙과 함께여야 안전(과거 세션 부활 차단) |
| 기존 사용자 영향 | 없음 | 중간(동작 차이 은폐) | 낮음(플래그 없음→ls, `0`→ss 유지; 기존 ls 세션은 그대로 읽힘) |
| remember OFF 정책 | 위반 없음(ss 불가 시 실패) | 위반 가능(OFF 인데 메모리, ON 인데 메모리) | 유지(OFF 는 ss 만 사용, 반대편에 남은 세션 정리) |
| 수정 범위 | 작음(핸들러 + 어댑터 get) | 중간 | 중간(어댑터 + 신규 테스트) |
| 판정 | **채택(필수 부분)** | **비채택** | **채택(별도 단계)** |

## 6. 권장 설계
**A + C. B 는 채택하지 않는다.** (메모리 폴백이 정답이라는 가정을 검증한 결과, 전체 로드 중심 네비게이션에서 효과가 없고 저장 실패를 가리므로 기각.)
1. **로그인 핸들러(`app/login/page.tsx`)** — `signInWithPassword` 를 try/catch 로 감싸 예외 시 `setLoading(false)` + 오류 메시지("브라우저 저장소를 사용할 수 없어 로그인 상태를 유지할 수 없어요. 사생활 보호 모드·저장소 차단 설정을 확인해 주세요"). 인증 성공을 가장하지 않음. 소셜 시작 버튼의 스피너 정리는 PR-3.
2. **어댑터 `get`**: try/catch → null(= 비로그인, 앱 fail-closed 유지) — 처리 안 된 Promise 거부 제거. **`set` 은 삼키지 않는다**(실패를 핸들러가 알아야 함). `remove` 는 양쪽 저장소를 각각 시도하고 하나라도 실패하면 마지막에 던지되 나머지는 계속 삭제.
3. **저장소 선택 고정(C)**: `get`: 플래그 선호 저장소 → 없으면 반대편 조회(과거 세션 마이그레이션 호환) / `set`: 선호 저장소에 쓰고 **반대편 동일 키 삭제** / `remove`: 양쪽 삭제. 플래그 읽기 실패 시 localStorage 선호(기존 기본). 키 중 `…-auth-token`·`-user`·`-code-verifier`(implicit 흐름이라 현재 미사용) 전부 동일 규칙.
4. **로그아웃(`lib/mypage.ts logout`, SessionWatcher, accountDeletion 등 `signOut` 호출부)**: signOut 예외를 잡고 `window.location.href="/login"` 를 계속 진행, 로컬 세션 정리(`scope:'local'` 재시도 또는 어댑터 remove 재호출)를 시도.
5. **getItem 모듈 크래시(§1-1)**: 어댑터로 해결 불가 — 비현실적 환경이므로 수정하지 않고 문서화, 필요 시 업스트림 이슈 보고(`locks.debug` 읽기 보호).
6. **복귀 경로 한계(§8)**는 PR-2 와 별도 소형 PR 권고.

## 7. 보안·정책 불변 조건 점검
| 조건 | 충족 방식 |
|---|---|
| 토큰을 URL·로그에 쓰지 않음 | 변경 없음(실험·로그도 가짜 라벨) |
| CSRF state 검증 우회 금지 | OAuth state 코드 불변(PR-3 범위) |
| RLS 불변 | 변경 없음 |
| 로그아웃 후 이전 세션 복원 방지 | C 의 양쪽 삭제 + 로그아웃 핸들러 정리 — **현재는 불충족(X3)** → 개선 대상 |
| remember OFF 보호 | OFF 는 sessionStorage 에만 쓰고 불가하면 실패, 반대편 세션 삭제 |
| 미인증 사용자를 로그인 상태로 표시 금지 | 현재 충족(`getSession` 저장소 기반), 설계도 get 실패=null |
| 저장 실패와 인증 성공 구분 | 핸들러 try/catch 로 별도 메시지 |
| 웹·iOS·Android 보호 | 어댑터 변경은 모든 경로에 영향 → 실기기 회귀 필수(§9) |

## 8. 구현 PR 분할 권고
- **PR-2a(낮은 위험)**: 로그인 핸들러 try/catch·메시지, 로그아웃 호출부 보호(`lib/mypage.ts`, `SessionWatcher`), 어댑터 `get` null 처리. 테스트: 단위(핸들러 분기)·브라우저 QA(B1 재실행: 버튼 복귀·메시지·uncaught 0).
- **PR-2b(인증 저장 방식 변경 — 승인 필수)**: 저장소 선택 고정(C). Node 실험 X1~X4 를 계약 테스트로 승격, E2E storageState 호환, 실기기.
- **PR-2c(소형)**: 복귀 경로 §9-2 후속(저장 시 항상 이전 값 정리). 
- getItem 모듈 크래시는 문서·업스트림만.

## 9. PR-1 복귀 경로 한계 재현(`experiments/returnPath.mjs`, 모듈 인스턴스 재생성 = 완전 새로고침 모사)
| 항목 | 결과 |
|---|---|
| 한계 A: `set`·`remove` 모두 실패 → 완전 새로고침 → 저장소 복구 → consume | **`/mypage`(이전 경로) 반환 — 재현됨**. 같은 문서 내에서는 `null`(PR-1 의 `stashFailed` 보호). `set` 만 실패하면 이전 값이 삭제되어 `null` |
| 한계 B: 이전 `/mypage` + 유효하지 않은 next(`https://evil.com`) → consume | **`/mypage` 반환 — 재현됨**(외부 URL 이 아닌 과거 *내부* 경로) |
| 한계 B 변형: 이전 `/mypage` + `next` 없는 `/login` | **`/mypage` 반환**(같은 탭 sessionStorage 의 과거 의도가 남음) |
| 외부 URL 이 저장소에 있어도 consume | `null`(허용 경로 검증 유지) |
| OAuth 외부 리다이렉트 복귀 모사(stash → 새 문서 → consume, 정상 저장소) | 정상 복귀 `/reservation` |
이메일 로그인(같은 문서에서 `/` 로 이동은 전체 로드 → 모듈 재초기화)과 OAuth(외부 이동 후 복귀)는 둘 다 consume 시점에 **새 문서**이므로 `stashFailed` 는 어느 쪽에도 도달하지 못한다 — 한계 A 는 사실상 "저장소가 쓰기·삭제 모두 불가인데 이전 경로가 남아 있는" 경우로 한정되고 실제로는 거의 발생하지 않는다. **권고: PR-2c 로 "저장 시도 전 이전 값 삭제(또는 next 가 없거나 유효하지 않으면 키 삭제)"를 분리**(우선순위 P3, 보안 영향 낮음 — 외부 이동 아님).

## 10. OAuth·네이티브 인증 영향
- **카카오·네이버**: `verifyOtp` 로 세션 확보 → 동일 `_saveSession`/어댑터 경유. 쓰기 실패 시 callback 페이지가 오류를 처리하는지 PR-3 에서 함께 확인. state(sessionStorage) 로직은 불변.
- **구글·애플 웹**: `signInWithOAuth` + implicit(`flowType: 'implicit'`, 해시 토큰) — `_initialize` 가 URL 에서 세션을 읽고 `_saveSession`; 저장 실패는 `AuthUnknownError` 로 삼켜져 **사용자는 조용히 비로그인 상태로 돌아옴**(안내 없음) — 별도 UX 과제.
- **네이티브(구글·애플 `signInWithIdToken`)**: 같은 어댑터. WKWebView/Android WebView 저장소는 일반적으로 정상 — 어댑터 변경(C)은 실기기 로그인·재실행 복원 QA 필수(BLOCKED 항목).
- **보조 클라이언트**: `lib/accountLinking.ts` 의 `scratch` 클라이언트는 `persistSession:false` 라 어댑터와 무관.

## 11. 필요한 테스트 목록(구현 단계)
Vitest(어댑터 단위, 가짜 Storage): get/set/remove 저장소 선택·양쪽 삭제·마이그레이션·플래그 읽기 실패·Node 메모리; Node 통합(실제 supabase-js, 본 `adapterNode.mjs` 시나리오 X1~X4 계약화); 브라우저(B1·B2 재실행): 쓰기 차단 로그인 안내·고착 해소, remember ON/OFF, 새 탭, 로그아웃(removeItem 차단), 토큰 갱신; 기존 계약(`loginPage.*`, `postLoginReturn*`, Apple/Google noOAuthFallback); E2E storageState 호환; 실기기 iOS/Android 로그인·재실행·로그아웃.

## 12. 한계·미실시
- 브라우저 다중 탭·탭 종료·새 탭 실험은 Node 의미론 분석으로 대체(실브라우저 2탭 실험 미실시).
- 서버 refresh token 회전·재사용 허용 창은 공식 동작 기준이며 실측하지 않았다.
- 실기기(iOS/Android WebView) 검증 불가(BLOCKED).
- `getItem`-only 차단의 실제 브라우저 발생 빈도는 확인하지 못했다(이론적 근거: `globalThis.localStorage` 접근 자체가 던지는 환경은 `supportsLocalStorage()` 가 false 로 처리).

## 13. 구현 PR-2 착수 시 필요한 승인 사항
1. PR-2a(로그인·로그아웃 핸들러 보호) 구현 승인(인증 UI 로직 변경).
2. PR-2b(저장소 선택 고정 — 인증 세션 저장 방식 변경) 별도 승인 + 보안 검토, 실기기 QA 계획.
3. 방법 B(메모리 폴백) 비채택 확정.
4. 안내 문구(사용자 메시지) 확정.
5. 복귀 경로 후속(PR-2c)·업스트림 보고 여부.
6. 격리 환경·Colima 사용 범위(기존 VM·볼륨 보존).
