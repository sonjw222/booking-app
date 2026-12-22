# 인증 안정화 — Issue #296 PR-3(OAuth state 저장 실패) + PR-2c(로그인 복귀 경로) (2026-12-22)

기준 main `c05a3a40`. 인증 저장소 어댑터(`lib/supabaseClient.ts`, PR-2b)는 변경하지 않았다. 운영 DB·환경변수·배포 변경 없음.

## PR-3 — 카카오·네이버 OAuth state 저장 실패 (fail-closed)
| 변경 | 내용 |
|---|---|
| (보완) 소비 검증 | `consumeOAuthState` 는 삭제 후 다시 읽어 값이 남아 있으면(예외 없이 무시된 `removeItem`) 거부, 삭제 후 읽기 실패도 거부. 반복 콜백·이미 소비된 state 재사용은 두 번째부터 거부(Edge Function 0회). |
| `lib/oauthState.ts`(신규) | `issueOAuthState(key)`: randomUUID → sessionStorage 저장 → **같은 값이 읽히는지 확인**한 뒤에만 반환. 저장 예외(Quota/Security)·조용한 쓰기 무시·읽기 불가·randomUUID 불가면 `null`. `consumeOAuthState(key)`: 읽기·삭제 중 하나라도 실패하면 `null`(1회성 보장 불가 → 거부). |
| `lib/kakaoAuth.ts`, `lib/naverAuth.ts` | `startXLogin()` 이 `boolean` 반환. state 를 확보 못 하면 `false` — **authorize URL 로 이동하지 않는다**. |
| `app/login/page.tsx` | `false` 면 `setSocialLoading(null)` + 안내(`OAUTH_STATE_STORAGE_ERROR_MESSAGE`) → 버튼 복구, 재시도 가능. |
| 콜백 2개 | `consumeOAuthState` 사용 + 기존 검증 `!code || !state || !savedState || state !== savedState` 유지. 저장소 읽기 예외가 처리되지 않은 reject 로 끝나던 것을 거부 경로로 편입. |
| 변경하지 않은 것 | state 생성·검증 방식, state 를 URL·쿠키·메모리로 옮기는 대체안(도입하지 않음), CSRF 검증 완화 없음. |

## PR-2c — 로그인 복귀 경로 경계
| 문제 | 수정 |
|---|---|
| next 가 없거나 유효하지 않은 `/login` 진입이 **과거에 저장된 next 를 지우지 않아**, 예전 `/login?next=/mypage` 가 나중의 일반 로그인에 재사용됨 | `stashPostLoginNext` 가 사용할 수 있는 경로가 없으면(없음·외부 URL·허용되지 않은 값) 이전 값과 시각을 정리. 삭제가 실패하면 이번 진입에서는 이전 값을 소비하지 않음. |
| 완전 새로고침 후에는 모듈 메모리 표시(`stashFailed`)가 사라져, 삭제까지 실패한 환경에서 오래된 값이 재사용될 수 있음 | 저장 시각(`post_login_next_at`)을 함께 저장, **30분 초과·비정상(숫자 아님·미래) 값은 소비하지 않음**. 시각이 없는 레거시 값은 기존대로 1회 허용(외부 URL 이면 여전히 차단). |
| 소셜 로그인 실패로 홈이 `/login?oauth_error=…` 로 되돌린 재진입에서 복귀 경로를 잃지 않아야 함 | `next` 파라미터가 없고 `oauth_error` 가 있으면 정리하지 않음. |
| (보완 2026-12-22) 단일 레코드 | 경로와 저장 시각을 한 키(`post_login_next`)의 JSON `{v:1,p,t}` 로 저장 — 두 키 불일치 제거. 시각 누락·비정상·만료·미래·버전 불일치·깨진 JSON → 홈(null)이고 저장값 삭제. 삭제는 다시 읽어 비었는지 확인(`removeItem` 조용한 무시 포함), 확인 실패 시 경로를 반환하지 않음. |
| 호환 정책 | 예전 형식(시각 없는 평문 경로, 별도 `post_login_next_at` 키)은 저장 시점을 알 수 없어 **신뢰하지 않고** 지운 뒤 홈으로 보낸다(배포 직전 로그인 도중이던 사용자만 1회 영향). |
| 변경하지 않은 것 | `sanitizeNextPath`(오픈 리다이렉트 방지), 저장·이동 직전 이중 검사, 세션 저장소 어댑터. |

## 검증
| 항목 | 결과 |
|---|---|
| `tsc --noEmit` | 오류 0 |
| ESLint | 변경·신규 파일 신규 오류 0 (`app/login/page.tsx` 는 main 과 동일한 기존 3건: set-state-in-effect 2·any 1 — 줄 번호만 이동) |
| Vitest `tests/unit` | 305 파일 통과 / 1 skip, 3489 통과 / 10 skip (신규: oauthState 20·staleBoundary 11·loginPage 구조 4, 기존 CSRF 소스 계약 테스트는 새 구조에서 **더 엄격하게** 갱신) |
| `npm run test:sql` | 391/391 |
| Production build | 통과(placeholder env) |
| 브라우저 QA(모의 Supabase, 외부 호스트 차단) | 아래 |

### 브라우저 QA 결과 (실제 OAuth·결제·알림톡 0건)
- 카카오·네이버 정상 시작: authorize URL 로 이동, URL 의 `state` 가 UUID, `redirect_uri` 정상, 이전 state 없음.
- 저장 실패(QuotaExceededError / SecurityError) 및 저장소 읽기 불가: **외부 이동 0건**, 안내 표시, 버튼 비활성 고착 없음, 재시도·중복 클릭 후에도 이동 0건.
- 콜백(카카오·네이버): state 일치 → Edge Function 1회 호출 / **state 불일치·URL state 누락·저장 state 없음·code 누락 → Edge Function 0회 + 오류 표시**. 저장소 읽기 전체 차단 → Edge Function 0회, 일반 오류 화면(고착 없음).
- 복귀: `?next=/mypage` 저장(시각 포함) → next 없는 `/login` 진입 시 정리 → 외부 URL next 저장 안 됨 → `oauth_error` 재진입은 유지 → 31분 지난 값은 홈에서 이동하지 않음 → `setItem` 차단 상태에서도 로그인 화면 정상(이메일 입력칸 표시, 예외 0).
- 이메일 로그인: 정상·`setItem` 전부 차단 모두 토큰 요청 1회, 오류 안내 표시, 버튼 고착 없음(PR #297·#299 동작 유지).

## 잔여 위험 (해결로 보고하지 않음)
- 저장소 **삭제가 불가능**한 상태에서 완전 새로고침(모듈 메모리 표시 소실) 후 저장소가 복구되면, TTL(30분) 이내에 정상 저장됐던 이전 경로가 다시 반환될 수 있다. 저장소를 신뢰할 수 없는 한 기술적으로 완전 차단 불가(테스트로 현상을 문서화). 반환 경로는 항상 `sanitizeNextPath` 를 통과한 같은 출처 내부 경로라 외부 이동은 불가.
- 삭제가 조용히 무시되는 환경에서는 복귀 경로 기능이 동작하지 않고 홈으로 간다(안전 쪽 실패).

## 보완 후 재검증 (2026-12-22)
tsc 0 · 신규 ESLint 0 · Vitest 3504 통과 · SQL 391/391 · Production build 통과 · 브라우저 QA 재실행: Google·Apple 시작(authorize 요청 provider 일치, 그 외 외부 호스트 0), 카카오·네이버 정상/저장 실패/콜백 위조 거부, 복귀 레코드 형식, 이메일 로그인 회귀 모두 이전과 동일.

## BLOCKED / 한계
- 실제 카카오·네이버 인증 서버·실기기 인앱 브라우저 확인은 하지 않았다(모의 흐름만). 
- 페이지 완전 새로고침 + 삭제 실패 조합은 단위 테스트로 재현 불가 → 시각(TTL) 기준으로 완화(위 PR-2c).
- 콜백에서 `getItem` 자체가 전부 막히면 인증은 거부되지만 안내는 일반 오류 화면("화면을 불러오지 못했어요")이다(다른 모듈의 저장소 접근 때문).

## 남은 인증 문제
- **PR-2b**: `lib/supabaseClient.ts` 인증 저장소 어댑터의 쓰기 실패 시 메모리 폴백 여부(세션 영속성·보안 영향 분석 필요) — 이번 범위 아님.
- Capacitor iOS/Android 네이티브 인증 경로 실기기 확인.
