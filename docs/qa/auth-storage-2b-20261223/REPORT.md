# Issue #296 PR-2b — 인증 세션 저장소 어댑터 후보 (Draft · 승인 전 병합/배포 금지)

기준: main `c88ad932`. 변경: `lib/authSessionStorage.ts`(신규), `lib/supabaseClient.ts`(어댑터 교체), `app/login/page.tsx`(OFF 저장 실패 차단). 운영 DB·환경변수 변경 없음, SQL 없음.

## 1. 결함 재현(격리 단위 테스트 — `tests/unit/authSessionStorage.test.ts`, 기존 어댑터 기준 재현은 설계 문서 `docs/qa/auth-storage-adapter-design-20261211` 참고)
| # | 시나리오 | 기존 | 후보 |
|---|---|---|---|
| 1 | ON→OFF 후 로그인, 기존 localStorage 세션 | 잔존(고립) | 쓰기 전에 반대편 삭제·확인, 실패 시 쓰기 거부 |
| 2 | OFF 로그아웃 후 이전 ON 세션 | 삭제 못 해 재등장 | 양쪽 삭제 후 재확인 |
| 3 | 양 저장소 동시 세션 | 플래그 쪽만 읽음(반대편 방치) | 읽기는 선택 저장소만, 쓰기 때 반대편 제거 → 동시 존재 상태 생성 안 함 |
| 4 | 한쪽만 삭제 | 로그아웃 "성공" 표시 가능 | 예외(isStorageError) → 로그아웃 완료 미표시(PR-2a 핸들러가 안내) |
| 5 | 다른 계정 로그인 | 반대편에 이전 계정 잔존 | 제거 |
| 8 | 쓰기/삭제 실패 | 일부 무시 | fail-closed(영속 저장소로 임의 대체 없음) |
| 9 | 저장소 복구 후 과거 세션 | 재등장 가능 | 읽기 비선택 + 쓰기 때 제거(복구된 저장소의 과거 세션은 선택 저장소가 아니면 읽히지 않음) |
| 12 | 손상 JSON | SDK 처리 | 어댑터는 해석하지 않음(SDK 처리 유지) |
| — | remember OFF 저장 실패 | 기본값(localStorage)으로 로그인 → 세션 영속 저장 | 로그인/소셜 시작 차단 + 안내(OFF 의도를 영속 저장으로 바꾸지 않음) |

## 2. 보존된 정책 / 변경된 정책 (승인 경계)
- 보존: ON=localStorage, OFF=sessionStorage, 플래그 없음=localStorage(E2E storageState·기존 사용자 호환), Node 메모리 저장소(window 없을 때만), 쿠키·URL·메모리 폴백 도입 없음.
- **정책 변경(승인 필요):** (a) 쓰기 시 반대편 저장소 세션 삭제 (b) 삭제 시 양쪽 삭제 (c) OFF 플래그 저장 실패 시 로그인 차단 (d) 삭제·정리 실패 시 로그인/토큰 갱신 쓰기 실패(= 로그인 성공 미처리).
- 로그인 직후 `getSession()`으로 세션 확보 확인은 PR-2a에 이미 있음(그대로). 로그인 사용자와 저장 세션 사용자 일치 검증은 `getSession` 존재 확인 수준 — 별도 id 비교는 SDK 가 같은 호출에서 저장하므로 미추가(필요 시 후속).

## 3. 미해결·한계(해결로 보고하지 않음)
- **SDK getItem 단독 차단 크래시:** @supabase/auth-js 2.110.8 모듈 로드 시 `locks.debug` 읽기 — 설치 버전 기준 재조사 결과 설계 문서와 동일, 어댑터로 해결 불가(업스트림/문서화).
- **다중 탭:** 플래그가 localStorage 공유 값이라 한 탭의 로그인이 다른 탭의 읽기 저장소를 바꾼다. 다른 탭의 메모리 세션은 새로고침/갱신 때까지 유지 → 이후 갱신 쓰기가 선택 저장소로 이동. 탭 간 동기화(BroadcastChannel 등)는 정책 설계 필요(범위 밖).
- **갱신 vs 로그아웃 경합:** SDK 락이 직렬화하나 로그아웃 직후 늦은 갱신 쓰기가 세션을 재저장할 수 있는 이론적 틈은 SDK 동작에 의존 — 실기기 확인 필요.
- 두 저장소 쓰기/삭제는 원자적이지 않다. 순서(반대편 삭제→선택 쓰기)로 "동시 존재"만 방지.
- 이전 버전에서 sessionStorage 에 남아 있던 OFF 세션: 업데이트 직후 ON 사용자는 읽기 대상이 localStorage 이므로 영향 없음. OFF 사용자는 플래그 유지로 동일 저장소 사용 → 세션 호환.

## 4. 영향 범위·검증
- 영향: 모든 supabase 세션 읽기/쓰기(전 앱). 변경 크기는 작지만 **인증 전 경로**이므로 실기기 QA 후 병합.
- 검증: 신규 17 테스트, Vitest 전체 308 files / 3524 pass, tsc 0, ESLint 대상 3파일 신규 진단 0(login 기존 3 errors 동일).
- 실기기 체크리스트: `docs/qa/pre-launch-device-qa-20261223/DEVICE_QA_CHECKLIST.md`. 실기기 미수행 → **BLOCKED(PASS 아님)**.

## 5. 2차 보완 (2026-12-23) — 추가 검증·설계 결과
**분류: 기존 ON/OFF 정책 변경 vs 단순 오류 처리**
| 변경 | 분류 |
|---|---|
| 쓰기 전 반대편 저장소 세션 삭제(두 곳 동시 존재 방지) | **정책 변경(승인 필요)** |
| 로그아웃 시 양쪽 삭제 | **정책 변경(승인 필요)** |
| OFF 선택 저장 실패 시 로그인 시작 차단(영속 저장소 대체 금지) | **정책 변경(승인 필요)** |
| remember 플래그 **읽기 실패(unknown)** → 읽기 null·쓰기 예외(영속 저장소 임의 선택 금지) | 정책 변경(기존: 읽기 실패 시 localStorage 사용) — 승인 필요 |
| 쓰기 후 같은 값 읽혔는지 확인(조용한 쓰기 무시·손상 값 → 예외+정리) | 단순 오류 처리 |
| 조용한 삭제 무시 → 재읽기로 감지 | 단순 오류 처리 |
| 로그아웃 완료 판정에 양쪽 저장소 세션 키 스캔(`hasPersistedAuthSessionKey`) 추가 — `mypage.logout`·`signOutVerified` | 단순 오류 처리(완료를 더 보수적으로 판정) |
- 플래그 값이 **없음**(기존 사용자·Playwright `storageState`)·"1" → 영속 저장소: 기존 정책 유지. Node 환경(window 없음) 메모리 저장소 유지(통합 테스트 호환), 브라우저 메모리 폴백 없음.

**추가 검증(자동화)**
- 단위 29건(`authSessionStorage`): unknown 플래그, 조용한 쓰기·삭제 무시, 손상 값, 양쪽 존재 시 실패·복구, SDK 보조 키(code-verifier) 동일 정책, 어댑터가 건드리는 키 범위(OAuth state·복귀 경로·remember 플래그·다른 sb- 키 불변), 키 스캔. `mypageLogout`·`signOutVerified` 에 반대편 저장소 잔존 케이스 추가.
- 다중 탭·저장소 실패 브라우저 QA(`tests/qa/authPaths/multiTabRemember.mjs`, 더미 Supabase·외부 호스트 차단): **수정 전 main 4 FAIL / 수정 후 0 FAIL(7/7)** — 탭 A ON 로그인 후 탭 B OFF 로그인(다른 계정) 시 영속 저장소의 이전 세션 잔존(전) → 제거(후), 탭 A 새로고침 시 이전 계정 재등장(전) → 없음(후), 과거 ON 세션+OFF 로그인, OFF 저장 실패 시 로그인 요청 1건 전송(전) → 0건(후), 세션 쓰기 실패 시 영속 대체 저장 없음, storageState 호환.
- 이전 계정 세션 재사용·다중 탭 remember 충돌은 위 시나리오로 재현·해소 확인. **토큰 갱신 vs 로그아웃 경합**은 SDK 내부 락·타이밍에 의존해 자동화로 안정적으로 재현하지 못함 → BLOCKED(실기기/장시간 세션 확인 항목으로 체크리스트에 있음).
- 다른 storage key 영향: 어댑터는 전달된 키만 다룬다. OAuth state(`oauthState`)·복귀 경로(`post_login_next`)·소셜 이름 stash·remember 플래그는 어댑터를 거치지 않는 직접 저장이라 영향 없음(테스트로 확인). SDK 보조 키(`...-auth-token-code-verifier`)는 같은 정책을 따른다(반대편 정리·양쪽 삭제).
- 실기기 인증 QA·설계 승인 전까지 **Draft 유지, 병합·배포 금지**. #296 OPEN.

## 6. 실기기 QA 준비 보완 (2026-12-23 후속)
**상태: 실기기가 없으면 모두 BLOCKED — PASS 로 보고하지 않는다.** 체크리스트 본문: `docs/qa/pre-launch-device-qa-20261223/DEVICE_QA_CHECKLIST.md`.

### 필요 준비물
- 기기: iPhone(iOS 최신·직전 메이저 각 1, WKWebView 앱) · Android(최신·구형 각 1, 앱 WebView) · 각 기기의 모바일 브라우저(Safari/Chrome, 사생활 보호 모드 포함)
- 계정: 이메일 테스트 계정 2개(A·B, 서로 다른 센터 회원) · 소셜(구글/카카오/네이버/애플) 테스트 계정 — **운영 실계정·결제 사용 금지**, 탈퇴 시나리오는 일회용 계정만
- 환경: 격리 스택 또는 DEV 빌드(운영 데이터 변경 금지), 네트워크 차단·복구를 흉내낼 비행기 모드 토글

### 토큰 갱신 ↔ 로그아웃 경합 검증 방법(자동화 불가 → 실기기/장시간)
1. 액세스 토큰 만료 직전(수명 만료 1~2분 전, 앱을 켠 채 대기)에 로그아웃을 누르고, 직후 앱을 백그라운드→포그라운드로 전환 반복(갱신 타이머와 로그아웃이 겹치게).
2. 기대: 로그아웃 후 어떤 저장소에도 `sb-*-auth-token` 이 남지 않음(웹뷰 원격 디버깅 Application 탭), 새로고침해도 로그인 화면 유지.
3. 두 탭/두 웹뷰(앱 + Safari)에서 한쪽 로그아웃 중 다른 쪽 갱신 — 되살아남 여부 확인. 실패 시 로그: 저장소 키 목록 스냅샷(값은 기록 금지).
4. 개발 보조: `hasPersistedAuthSessionKey()` 결과를 원격 디버깅 콘솔에서 호출해 true/false 확인.

### 신규 확인 항목(이번 보완)
- remember-me 플래그 읽기 실패(사생활 보호 모드·저장소 차단) 시 로그인이 영속 저장소로 폴백되지 않고 안내가 뜨는가
- OFF 로그인 후 앱 종료·재실행 시 세션이 남지 않는가 / ON 은 유지되는가
- 로그아웃 완료 판정: 한쪽 저장소만 막은 상태에서 "로그아웃 완료"로 이동하지 않는가
- 탈퇴(일회용 계정) 후 세션 정리 실패 흐름 — PR #317 과 함께 확인

## 7. 3차 보완 (2026-12-24 후속 지시)
- **latest main 병합**(충돌 없음) 후 #317·#318 과 **의미 충돌 시험 병합**(커밋하지 않고 중단): 각각 충돌 0, `tsc` 0 오류, 단위 테스트 전체 통과(#317 병합 시 3583, #318 병합 시 3574). #317 의 `clearLocalSessionAfterDeletion` 은 `signOutVerified`(이 PR 이 양쪽 저장소 키 스캔으로 강화)를 그대로 호출 — 정리 성공 판정이 더 엄격해질 뿐 호출 규약은 동일. 저장소 실패로 `getSession` 이 세션을 못 읽으면 #317 은 탈퇴 요청 자체를 보내지 않는다(대상 계정 특정 불가 → failed).
- **토큰 갱신 ↔ 로그아웃 경합 — 자동화 가능 범위 확인**: `tests/qa/authPaths/refreshLogoutRace.mjs`(더미 Supabase, 갱신 응답 4초 지연). **5/5 PASS**.
  - 관찰: 갱신이 진행 중이면 앱이 "화면을 준비하고 있어요"에 머물러 **로그아웃 UI 에 도달할 수 없다**(SDK 락으로 직렬화) — UI 경로로는 "갱신 중 로그아웃" 창이 열리지 않는다.
  - 갱신 완료 후 로그아웃 → 영속·세션 저장소에 세션 없음, 로그아웃 뒤 추가 갱신 요청 0.
  - **여전히 자동화하지 못한 부분(NOT TESTED)**: 로그아웃이 먼저 시작되고 그 뒤에 늦은 갱신 응답이 도착하는 순서(다른 탭의 갱신·백그라운드 타이머·네이티브 앱 복귀 시 갱신). 다중 탭 락 경쟁과 모바일 WebView 의 타이머 정지/재개는 실기기 항목으로 유지.
- **실기기 체크리스트 보완 항목**: (1) 앱 백그라운드 → 만료 후 복귀 직후 로그아웃 시 세션 부활 없음, (2) 두 탭에서 동시 로그아웃·로그인 교차, (3) 탈퇴 직후 기존 탭의 토큰이 저장소에 남지 않는지(#317 `clearLocalSessionAfterDeletion` 경로), (4) 저장소 쓰기 불가(시크릿 모드/용량 초과) 상태에서 가입·로그인·탈퇴 안내 문구 확인, (5) iOS/Android 에서 "로그인 상태 유지" OFF 후 앱 완전 종료·재실행 시 세션 소멸.
- **상태**: Draft 유지, **#311 은 정책 승인과 iOS/Android 실기기 QA 전 병합 금지**. #296 OPEN 유지.

## 2027-01-02 후속 검증 (main 병합 후, 충돌 없음)
- main 병합(#317·#318·#305 포함) 충돌 0, tsc 0, Vitest 318 파일·3684 통과.
- 브라우저 QA(더미 Supabase): refreshLogoutRace 5/5, multiTabRemember 7/7, **신규 logoutFirstLateRefresh 7/7** — 갱신 요청이 먼저 시작되고 응답이 로그아웃 클릭 ~3.4초 뒤 도착해도 저장소에 세션이 되살아나지 않음, 로그아웃 1회·갱신 1회.
- 참고: 첫 실행에서는 visibilitychange 트리거가 갱신을 시작시키지 못해(L1 FAIL) 경합이 성립하지 않았고, SDK 자동 갱신 주기(약 30초) 대기로 트리거를 바꿔 성립시킨 뒤 통과를 기록했다.
- NOT TESTED: 실제 iOS/Android 기기, 백그라운드 복귀 실기, 실제 OAuth code-verifier 왕복. #311 은 Draft 유지, 정책 승인·실기기 QA 전 병합 금지.

## 2027-01-02 검증 매트릭스 (실측만 PASS, 나머지는 NOT TESTED/BLOCKED 로 명시)
| 시나리오 | 상태 | 근거 |
|---|---|---|
| 같은 탭 로그아웃 후 세션 부활 없음 | PASS | `refreshLogoutRace.mjs` R3·R4(5/5) |
| 갱신 요청이 먼저 시작 → 로그아웃 → 늦은 갱신 응답(≈3.4초 뒤) | PASS | `logoutFirstLateRefresh.mjs` L1~L6(7/7), 경합 성립을 L6 로 단언. 첫 실행은 트리거 실패(L1 FAIL)로 경합 미성립 → 트리거를 SDK 자동 갱신 주기로 바꿔 재실행 |
| 갱신 응답 대기 중 UI 도달 | PASS(관찰) | R1: 갱신 중에는 "화면을 준비하고 있어요"에 머물러 로그아웃 UI 에 도달 불가 — SDK 락 직렬화 |
| 다른 탭: ON/OFF 전환·이전 계정 세션 부활 없음 | PASS | `multiTabRemember.mjs` M1~M6(7/7), 같은 BrowserContext 두 탭 |
| remember-me 쓰기·삭제 실패 fail-closed | PASS | 유닛 `authSessionStorage.test.ts` 다수 + M4·M5 |
| 저장소 오류(쓰기 무시·삭제 무시·읽기 실패) | PASS(유닛) | `authSessionStorage.test.ts` |
| OAuth code-verifier 키도 같은 정책 | PASS(유닛) | "SDK 보조 키" 테스트. **실제 OAuth 왕복은 NOT TESTED** |
| 서로 다른 두 탭에서 동시에 갱신 시도 | NOT TESTED | 두 탭 동시 갱신·락 경합 스크립트 없음 |
| 백그라운드 복귀(visibilitychange) 시 갱신 | NOT TESTED | 합성 visibilitychange 로는 갱신이 시작되지 않았고(L1 첫 실행), 실제 앱 백그라운드→포그라운드 동작은 실기기에서만 확인 가능 |
| iOS/Android WebView 저장소 동작(ITP·프로세스 종료·세션 저장소 수명) | BLOCKED | 실기기 QA 전 — `DEVICE_QA_CHECKLIST.md` |
| #317(탈퇴)·#318(가입)·#305 와 의미 충돌 | 충돌 없음(텍스트 병합 0, 병합 후 Vitest 3684·QA 19/19) | 단, 탈퇴 직후 로컬 정리 경로(`clearLocalSessionAfterDeletion`)와 어댑터 양쪽 삭제의 상호작용은 유닛·QA 로만 확인 |
정책 확인: 메모리 폴백·쿠키·URL 저장을 추가하지 않았다(정적 계약 테스트 `authSessionStorage.test.ts` 유지). #311 은 Draft 유지 — 실기기 QA·정책 승인 전 병합 금지.

## 2027-01-02 Phase 3 추가 검증
| 시나리오 | 상태 | 근거 |
|---|---|---|
| 두 탭 동시 토큰 갱신(같은 BrowserContext, remember-me ON) | **PASS(회귀 없음) + 관측** | `tests/qa/authPaths/twoTabConcurrentRefresh.mjs` 6/6. 두 탭이 동시에 갱신을 시작하면 갱신 요청이 2회(같은 옛 refresh token r1) 나간다 — **어댑터가 없는 main 기본 저장소에서도 동일(대조군 2회·[r1,r1])** 이라 #311 회귀가 아니라 SDK·하네스의 기존 동작이다. 갱신 뒤 저장소는 새 세션(r2)으로 수렴하고 두 탭 모두 로그인 유지. 실제 GoTrue 의 재사용 허용(reuse interval) 동작은 **NOT TESTED**(더미 서버) |
| #323 권한 차단과 의미 충돌 | 충돌 없음(코드 경로 분리) | #311 은 클라이언트 토큰 저장소, #323 은 서버 RPC·RLS·Edge. 탈퇴 후 클라이언트 정리(`clearLocalSessionAfterDeletion`)는 어댑터의 양쪽 삭제를 쓰며 #323 의 409(last_owner) 응답은 "failed" 상태로 세션을 유지한다(계정이 살아 있으므로 정상) |
| 앱 백그라운드 복귀 | NOT TESTED | 합성 visibilitychange 는 갱신 트리거용으로만 사용. 실제 OS 수준 백그라운드→포그라운드는 실기기 필요(BLOCKED) |
| 실제 iOS/Android, OAuth code-verifier 왕복, 비밀번호 재설정 실왕복 | BLOCKED / NOT TESTED | 실기기·실서버 |
Draft 유지·메모리 폴백 없음·실기기 QA 전 병합 금지 — 변경 없음.
