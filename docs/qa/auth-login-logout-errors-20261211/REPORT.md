# Issue #296 PR-2a — 로그인·로그아웃 저장소 예외 처리 (2026-12-11)

기준 main `88e696aa`(PR-1 #297 병합 후) → 브랜치 `fix/auth-storage-login-logout-errors-20261211`, `Refs #296`(OPEN 유지). **인증 저장소 어댑터(`lib/supabaseClient.ts`/`pickAuthStorage`)·세션 저장 위치·remember-me 정책·토큰 갱신·OAuth state·Google/Apple·`lib/postLoginReturn.ts`·SQL·RLS 변경 없음. 메모리 폴백 없음.**

## 1. 기존 결함 재현(수정 전 main, 설계 단계 + 이번 QA)
- 쓰기 차단 + 인증 성공 응답: `/auth/v1/token` 1회 성공 → `signInWithPassword` 가 오류 객체가 아니라 **예외**를 던짐 → `handleLogin` 에 try/catch 없음 → **버튼 "처리 중..." 영구 고착 + uncaught(`set blocked`) + `/login` 잔류**(`ls.set`(Quota/Security)·`ls+ss.set`·`ss.set`+OFF 4조합).
- 로그아웃: `ls.removeItem` 차단 시 `signOut` 이 서버 로그아웃 요청 후 예외 → `lib/mypage.ts logout()` 이 `await signOut()` 를 보호하지 않아 **uncaught(`rm blocked`) + 안내 없음**, 로컬 세션 잔존, 화면은 `/mypage` 에 그대로(버튼이 죽은 것처럼 보임). 중복 클릭 시 서버 로그아웃 요청 2회.

## 2. 수정
| 영역 | 변경 |
|---|---|
| `app/login/page.tsx` `handleLogin` | `signInWithPassword` 를 try/catch. **예외**(저장소 쓰기 실패) → `setLoading(false)` + "로그인 정보를 저장하지 못했어요. 브라우저의 저장소 설정을 확인한 후 다시 시도해 주세요."(비저장소 예외는 `toUserMessage`). **오류 객체 반환**(자격 증명·네트워크·500)은 기존 분기·메시지 그대로. 성공 응답 후 `getSession()` 으로 세션이 실제로 읽히는지 확인 — 읽히지 않으면 이동하지 않고 같은 안내(서버 인증 성공 ≠ 앱 로그인 성공). |
| `lib/authStorageError.ts`(신규) | 안내 문구 상수 + `isStorageError`(SecurityError·QuotaExceededError 등). |
| `lib/mypage.ts` `logout()` | **푸시 토큰(FCM) 해제 → signOut 순서·기존 정책 그대로.** `{ ok } | { ok:false, message }` 반환. `signOut` 이 오류를 반환하거나 던지면 **실제 로컬 세션 상태를 `getSession()` 으로 확인**: 세션이 없으면(supabase-js 는 서버 오류에서도 로컬 세션을 지움) 이동, **세션이 남아 있거나 상태를 알 수 없으면 `/login` 으로 이동하지 않고 실패 반환**(재시도 가능, 남은 세션을 정상 종료로 처리하지 않음). 중복 호출은 같은 요청에 합류. |
| `app/mypage/page.tsx` | 로그아웃 결과 실패 시 기존 `toast`(새 UI 아님)로 "로그아웃을 완료하지 못했어요. …" 표시. |
| `app/mypage/info/page.tsx` | "로그아웃하고 다시 로그인하기"가 인라인 `disableNativePush → signOut → /login` 중복 구현이라 같은 `logout()` 으로 통일(실패는 기존 `linkMessage` 로 표시). 순서·정책 동일. |

### signOut error 반환 vs throw 구분
| 상황 | supabase-js 동작 | 서버 세션 | 로컬 세션 | 이 PR 의 처리 |
|---|---|---|---|---|
| 정상 | 반환(error 없음) | 폐기 | 삭제 | 이동 |
| 서버 오류·네트워크 장애(`{ error }` 반환) | 로컬 세션은 **삭제**한 뒤 오류 반환 | 폐기 미확인(실패) | 삭제 | 로컬 세션 없음 확인 → 이동(이 기기는 로그아웃됨). *서버 폐기 실패는 관측 불가 — 아래 §6 한계* |
| 저장소 `removeItem` 예외(throw) | 서버 로그아웃 요청 **이후** 삭제 단계에서 예외 | 폐기됨 | **잔존** | 세션 남음 확인 → **이동하지 않고 실패 안내**, 저장소 복구 후 재시도하면 남은 세션 삭제(서버 401 은 라이브러리가 무시) |
| `getSession()` 도 예외 | — | — | 알 수 없음 | 완료로 단정하지 않고 실패 |

## 3. 브라우저 QA — 수정 전(main) vs 수정 후 (`tests/qa/managerFetch/authLoginLogout296b.mjs`, 모의 인증, 23개 관찰)
**로그인**: 정상(ON/OFF) 이동·세션 저장 동일, 잘못된 비밀번호·500·네트워크 실패 메시지 동일, `/login?next=/mypage` 성공 후 `/mypage` 복귀 동일(PR-1 회귀 없음).
| 시나리오(성공 응답 + 저장소 쓰기 차단) | 수정 전 | 수정 후 |
|---|---|---|
| `ls.set` Quota / Security, `ls+ss.set`, `ss.set`+OFF | 서버 인증 1회 · 버튼 "처리 중..." 비활성 **고착** · 메시지 없음 · uncaught 1 · `/login` | 서버 인증 1회 · 버튼 "로그인" 복귀 · **저장 실패 안내** · uncaught 0 · `/login` · 세션 저장 없음(로그인 성공으로 표시하지 않음) |
| 저장 실패 → 저장소 복구 → 재시도 | 첫 시도 고착 | 첫 시도 안내 → 재시도 시 `/` 이동, 세션 저장됨(서버 인증 합계 2) |
| `ls.get` 차단 | 모듈 평가 단계 크래시 | 동일(PR-2b/업스트림 범위, 이번 PR 비수정) |
| 빠른 연속 클릭(잘못된 비밀번호) | 서버 요청 1 | 동일 |
**로그아웃**(`/mypage`, 시드 세션 — 가짜 토큰, 실제 계정·푸시 토큰 없음):
| 시나리오 | 수정 전 | 수정 후 |
|---|---|---|
| 정상 / 서버 500 / 네트워크 장애 | `/login`, 로컬 세션 삭제 | 동일(서버 오류에서도 로컬 세션이 없으므로 이동) |
| `ls.removeItem` 차단(Security·Quota) | uncaught 1, 안내 없음, `/mypage` 잔류, 로컬 세션 잔존 | uncaught 0, **실패 토스트**, `/mypage` 잔류, 로컬 세션 잔존(완료로 처리하지 않음) → 저장소 복구 후 새로고침해도 세션 유지 → **재시도 시 `/login`·세션 삭제** |
| `ss.removeItem` 차단(세션은 ls) | 정상 | 정상 |
| 중복 클릭 | 서버 로그아웃 요청 **2** | **1** |
FCM 순서: 단위 테스트가 `push → signOut` 순서와 푸시 해제 실패 시에도 signOut 진행을 고정(웹은 `isNativePushSupported` false 라 즉시 통과).

## 4. 실제 세션 저장 성공·실패 판정
로그인 판정은 **서버 인증 응답 → Supabase 클라이언트 세션(저장소에서 `getSession` 으로 읽힘) → 앱 로그인 상태(홈의 `getSession` 기반)** 를 구분한다. 쓰기 차단 + 성공 응답에서는 서버 인증은 성공이지만 클라이언트 세션이 없으므로 앱은 비로그인이며 화면도 로그인 성공으로 표시하지 않는다(안내만). 서버에는 발급 후 저장하지 못한 고아 세션이 남지만 토큰은 클라이언트에 없다(§6).

## 5. 다른 인증 진입점 분석(수정하지 않음 — 추가 작업 후보)
| 위치 | 위험 | 비고 |
|---|---|---|
| `app/login/page.tsx` 회원가입 자동 로그인(`signInWithPassword`, `finally` 가 로딩은 해제) · 임시 `signOut()` | 저장소 예외가 uncaught 로 전파(로딩은 해제), 가입 후 `signOut` 실패 시 로그인 화면 전환 중단 | 후보 PR-2a-2 |
| `app/components/SessionWatcher.tsx` `handleCancelOnboarding` | `signOut().catch(()=>{}) → /login` — 실패해도 무조건 이동(금지 패턴과 동일) | 후보, 정책 결정 필요(온보딩 취소 의미) |
| `lib/accountDeletion.ts` | 탈퇴 후 `signOut()` 무보호 | 후보 |
| `app/reset-password/confirm/page.tsx` | 비밀번호 변경 후 `signOut()` 무보호 | 후보 |
| `lib/accountLinking.ts` `scratch` | `persistSession:false` 라 저장소 무관 | 안전 |

## 6. 한계·미해결(보고)
- `signOut` 서버 오류(500·네트워크)에서 라이브러리가 로컬 세션을 지우므로 이 PR 은 "로컬 세션 없음 → 이동"으로 처리한다. **서버 쪽 세션이 폐기되지 않았을 가능성**은 클라이언트에서 관측·재시도할 수 없다(토큰이 이미 없음) — 서버 세션은 만료까지 존재. 별도 보완(서버 측 폐기 재시도·사용자 안내)은 설계 필요.
- 쓰기 차단 + 인증 성공 시 서버에 고아 세션이 남는다(토큰은 클라이언트에 없음).
- 세션 저장 방식 자체(저장소 선택 고정·양쪽 정리·로그아웃 후 세션 부활 방지)는 PR-2b 로 보류.

## 7. PR-2b 사전 위험 분석(어댑터 미변경 — 설계 보완)
`experiments`(Node 라이브러리 실험)와 위 QA 로 확인된 사항:
1. **반대쪽 저장소의 기존 세션 재발견**: OFF 로그인 시 localStorage 의 과거 세션(`tok-OLD`)이 그대로 남고, 로그아웃(sessionStorage 쪽 삭제)으로도 지워지지 않는다. 이후 플래그가 사라지거나 ON 이 되면 **과거 세션이 되살아난다**. 기존 사용자는 대부분 플래그가 없어 localStorage 를 쓰므로, 읽기 우선순위 변경 시 호환을 반드시 유지해야 한다.
2. **로그아웃 후 세션 부활**: `removeItem` 이 실패하면(이번 PR 은 완료로 처리하지 않지만) 복구 후 세션이 복원된다 — 양쪽 삭제 + 삭제 확인(재조회)이 필요.
3. **저장소 간 이동의 원자성**: 브라우저 저장소에는 트랜잭션이 없다. "쓰기 후 반대편 삭제" 중 한쪽만 성공하면 세션이 두 곳에 남을 수 있어, 순서를 "새 저장소 쓰기 성공 확인 → 반대편 삭제"로 하고 삭제 실패는 다음 읽기에서 한 벌만 인정(최신 `expires_at`)하는 규칙이 필요.
4. **한쪽 삭제 성공·반대쪽 실패**: 로그아웃은 실패로 보고하고 재시도 시 남은 쪽만 삭제하도록(이번 PR 의 `hasLocalSession` 이 어느 쪽이든 남아 있으면 실패를 돌려주는 방식과 정합).
5. **다중 탭의 remember-me 충돌**: 플래그는 origin 전역(localStorage). 탭 B 의 OFF 로그인이 탭 A(ON, localStorage 세션)의 `getSession` 대상을 sessionStorage 로 바꿔 A 가 로그아웃된 것처럼 보인다. 세션별로 "어느 저장소에 저장됐는지"를 세션과 함께 기억하거나 읽기를 양쪽에서 하는 설계가 필요.
6. **refresh token 갱신과 세션 삭제의 경합**: auth-js 는 삭제 시 epoch 로 갱신 완료 후 재저장을 막지만(`_sessionRemovalEpoch`), 저장소 쓰기·삭제가 부분 실패하면 갱신된 새 refresh token 만 남거나 폐기된 것만 남을 수 있다.
7. **기존 로그인 사용자 호환**: 플래그 없음 = localStorage(현재 사용자 대다수, Playwright storageState 포함), `"0"` = sessionStorage. 어떤 변경도 두 경우의 기존 세션을 읽을 수 있어야 하고 강제 로그아웃이 없어야 한다.
→ PR-2b 는 별도 승인·보안 검토·실기기 QA 후 진행.

## 8. 보완(2026-12-11 리뷰) — getSession 이 오류 객체를 반환하는 경우
- **결함**: `hasLocalSession()` 은 `getSession()` 이 던지는 경우만 "남아 있음"으로 취급했고, `{ data.session: null, error }` 처럼 **오류 객체를 반환**하면 세션 없음으로 읽어 로그아웃 완료로 단정할 수 있었다. 로그인 성공 후 확인도 `error` 를 보지 않고 `!!session` 만 봤다.
- **수정**: `hasLocalSession()` — `error` 가 있으면 "남아 있음"(판단 불가), 세션 없음이 **확인된 경우(error 없음 + session null)만** 완료로 본다. 로그인 후 확인은 `!r.error && !!r.data.session`(오류 반환·예외·세션 없음 모두 "확보 못 함" → 이동하지 않고 안내).
- **단위 테스트 추가**: getSession 오류 반환(실패), signOut 오류 반환 + 정상 확인(이동), signOut 정상이면 getSession 미호출, signOut 예외 + 세션 없음 확인(이동), 저장소 복구 후 재시도(첫 시도 getSession 오류 → 두 번째 정상), 로그인 확인의 error 처리(소스 계약). 기존 케이스(정상·FCM 순서·signOut 오류/예외·getSession 예외·중복 호출)는 유지.

## 9. 최종 HEAD(`89b257f3`) 브라우저 QA 재실행(2026-12-11) — 병합 전 검증
- 기존 23개 시나리오(정상/잘못된 비밀번호/500/네트워크/쓰기 차단 4조합/재시도/연속 클릭/`?next=/mypage` 복귀/로그아웃 정상·서버 500·네트워크·removeItem 차단·재시도·중복 클릭)는 직전 QA 와 **차이 없음**(로그 `…final-head-89b257f3.after.log`).
- 신규(getSession 오류 반환·예외 — 보완 커밋 대상):
  | 시나리오 | 수정 전(main) | 최종 HEAD |
  |---|---|---|
  | 로그인 성공 + **만료된 세션 + 갱신 실패 → `getSession` 이 `{session:null, error}`** | `/` 로 이동(로그인 성공 처리) | **이동하지 않고** 저장 실패 안내, 버튼 복귀, `/login` |
  | 로그인 성공 + `getSession` 예외 → 읽기 복구 후 재시도 | (이동) | 안내 → 재시도 시 `/` 이동(서버 인증 합계 2) |
  | 로그아웃: signOut 예외 + `getSession` 예외 | uncaught·무안내 | 토스트·`/mypage` 유지·로컬 세션 판단 불가(잔존 취급) → 읽기 복구 후 재시도 시 `/login`·세션 삭제 |
  | 로그아웃: signOut 오류 반환 + `getSession {session:null,error}`(만료 임박 세션 + 갱신 실패) | — | 토스트·`/mypage` 유지·세션 잔존 → 재시도 시 `/login`·삭제 |
- FCM 순서·중복 호출·getSession 정상/세션 없음/오류 반환/예외·signOut 오류/예외·저장소 복구 후 재시도는 단위 테스트(16건)로 확인. 인증 저장소 어댑터·OAuth state·복귀 경로 파일 변경 없음(`git diff origin/main` 에 해당 파일 없음).
- 검증: tsc 0 · ESLint 104E/27W(Hook 29) · Vitest 298 files / 3,398 · Integration 52 files / 328(전용 VM) · build PASS · GitHub CI 11 pass.
