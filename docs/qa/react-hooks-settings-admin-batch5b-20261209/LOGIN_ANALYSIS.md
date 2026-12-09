# `app/login/page.tsx` — set-state-in-effect 2건 분석 (Issue #274 Batch 5B, **분석만 · 코드 미변경**)

기준 main `9bf7e33d`. 로그인·OAuth·세션·리다이렉트 코드는 이번 Batch 에서 수정하지 않았다. 아래는 다음 Batch 에서 안전하게 다룰 수 있는지 판단하기 위한 기록이다.

## 오류 위치와 동작
| 줄 | 코드 | 성격 |
|---|---|---|
| 77 | `useEffect(() => { setShowAppleButton(shouldShowAppleSignInButton()); }, [])` | **플랫폼 판정을 마운트 뒤 상태로 복사** |
| 126 | `useEffect(() => { const params = new URLSearchParams(window.location.search); if (expired==="1") setMessage(...) else if (withdrawn==="1") ... else if (oauth_error) ...; stashPostLoginNext(params.get("next")); }, [])` | **URL 파라미터에서 파생되는 안내 메시지 + 부수효과(sessionStorage 에 next 저장)** |

## 77번 — Apple 버튼 표시
- `shouldShowAppleSignInButton()` = `!(Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android")` — **Android 네이티브 앱에서만 숨김**, 웹·iOS 네이티브(플러그인)에서는 표시. 값은 앱 실행 중 변하지 않는 **정적 플랫폼 사실**이다.
- 서버 렌더·첫 하이드레이션은 `Capacitor.isNativePlatform()` 이 항상 false(window 없음/웹) → 초기값 `false`(숨김)로 시작해 마운트 후 실제 값으로 갱신하는 구조(코드 주석: "판정 전엔 안전한 쪽"). 웹에서는 마운트 직후 버튼이 나타나는 한 프레임이 존재한다(의도된 동작).
- 안전한 수정 후보: `useSyncExternalStore(() => () => {}, shouldShowAppleSignInButton, () => false)` — 구독이 필요 없는 정적 값이라 가장 작은 변경이고, 서버 스냅샷 `false` 로 현재 서버/첫 렌더(숨김)와 동일해 하이드레이션 불일치가 없다. 위험: 낮음(로그인 흐름·OAuth 코드는 건드리지 않음). 단 `designSystem.contract`·`appleAuth.noOAuthFallback` 등 login 소스를 읽는 구조 테스트가 있어(`tests/unit/appleAuth.noOAuthFallback.test.ts`, `designSystem.contract.test.ts`) 변경 시 문자열 단언을 같은 의도로 갱신해야 한다.
- 실기기 확인이 필요한 부분: Capacitor iOS/Android 에서 첫 프레임 표시/숨김 순서(웹 QA 로는 Android 분기를 재현하기 어려움 — 모의 플랫폼 필요).

## 126번 — URL 파라미터에서 파생되는 메시지 + next 저장
- `?expired=1`(세션 만료로 SessionWatcher 가 보냄)·`?withdrawn=1`(탈퇴 완료)·`?oauth_error=...`(소셜 로그인 콜백 실패 — app/page.tsx 가 `#error=` 를 감지해 이 화면으로 돌려보낼 때 실음) 로 안내 문구를 만든다. 우선순위는 expired → withdrawn → oauth_error.
- **같은 effect 가 `stashPostLoginNext(params.get("next"))` 로 sessionStorage 에 값을 쓴다(부수효과)** — `/login?next=...` 로 온 경우 로그인 성공 후 어느 경로(이메일/구글/애플/카카오/네이버)로 끝나도 홈에 도착하면 app/page.tsx 가 `consumePostLoginNext()` 로 한 곳에서 이동시키는 흐름의 시작점이다. 이 effect 의 **부수효과는 메시지 상태와 분리하면 안 되고**(마운트 시 정확히 한 번 실행되어야 함, 리다이렉트 복귀 안정성), 상태만 파생값으로 빼는 것은 가능하다.
- 하이드레이션: 서버 렌더는 쿼리를 모르므로 메시지 없음 → 마운트 후 표시(현재 동작). `useSearchParams` 로 바꾸면 Suspense 경계 요구와 서버/클라이언트 첫 렌더 차이(정적 생성 시 쿼리 없음)가 생기고, 코드 주석대로 이 파일은 일부러 `window.location` 직접 읽기 방식을 쓴다.
- 안전한 수정 후보(미착수): 메시지를 렌더에서 파생하되(`useSyncExternalStore` 로 `location.search` 구독, 서버 스냅샷 빈 문자열) **`stashPostLoginNext` 부수효과 effect 는 그대로 유지**. 위험: 중간 — OAuth 복귀(`oauth_error`)·세션 만료 안내·탈퇴 완료 안내와 직접 연결되고, 메시지가 사용자가 입력 중에 덮어써지는 경로(`setMessage` 호출 다수)와 같은 상태를 공유한다. 파라미터 파생 메시지와 사용자 동작 메시지를 분리하는 설계가 필요해 **이번 Batch 에서는 보류**.

## OAuth 복귀·Capacitor 와 웹 차이 요약
- 웹: Google/Apple/Kakao/Naver 모두 브라우저 리다이렉트(OAuth) → 홈 `/` 에 도착해 app/page.tsx 가 `next` 이동 처리. 복귀 시 이 화면은 새로 로드된다.
- iOS 네이티브: Google·Apple 은 네이티브 플러그인(리다이렉트 없음), Android 네이티브: Apple 버튼 숨김. WKWebView bfcache 복원 시 `socialLoading` 이 굳는 사고를 막는 pageshow/visibilitychange effect(80~110줄)가 있으며 오류 대상이 아니다.
- 권고: 다음 Batch 에서 77번만 먼저 `useSyncExternalStore`(정적 값) 로 정리하고, 126번은 메시지 파생과 사용자 메시지 상태 분리 설계 후 별도 작업. 두 건 모두 로그인 QA(이메일 로그인·소셜 버튼 노출·만료/탈퇴/oauth_error 안내·next 복귀)와 실기기(iOS/Android) 확인이 필요하다.
