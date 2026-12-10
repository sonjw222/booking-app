# Issue #294 — 테마 설정 `choose()` 의 localStorage 쓰기 실패 처리 (2026-12-09)

기준 main `50a1a76e`(PR #293 병합, Production `dpl_2Qk6a4oZ52SUKP5Ja2NJbzL49yt2`) → 브랜치 `fix/theme-storage-write-failure-20261209`. 앱 코드 변경은 `app/settings/theme/page.tsx` 의 `choose()` 한 곳(3줄). 로그인·OAuth·결제·RLS·SQL·UI 디자인 변경 없음.

## 1. 기존 결함 재현 (수정 전 main)
`choose(t)` = `setTheme(t); localStorage.setItem("app_theme", t);` — `setItem` 이 예외(QuotaExceededError·SecurityError)를 던지면 클릭 핸들러에서 **잡히지 않은 예외(pageerror)** 가 발생한다. 상태는 `setItem` 앞에서 바뀌므로 화면 선택·`<html data-theme>` 은 세션 내 반영되지만, 저장은 안 되고 콘솔에 uncaught 예외가 남는다. `tests/qa/managerFetch/themeStorage294.mjs` 수정 전: **6 PASS · 5 FAIL**(setItem 만 차단 Quota/Security · 둘 다 차단 Security/Quota 각 클릭 3회 모두 pageerror 3건, 저장 실패 후 새로고침 시나리오의 클릭 예외 1건).

## 2. 수정
```ts
function choose(t: Theme) {
  setTheme(t);
  try { localStorage.setItem("app_theme", t); } catch { /* 저장 실패 — 이 세션에서만 적용 */ }
}
```
알림 설정 `toggle` 의 저장 실패 처리와 같은 방식. 흐름(① 선택 ② 상태 반영 ③ 저장 시도 ④ 실패는 안전 처리 ⑤ 실제 테마·네이티브 WebView 동작은 기존대로)과 라이트·다크·시스템 동작·디자인은 그대로이며, 새 토스트·배너·UI 는 추가하지 않았다. 저장 가능한 환경에서는 예전처럼 영구 저장된다. (저장 테마 복원 `getItem` 쪽 폴백은 PR #293 에서 이미 추가.)

## 3. 브라우저 QA 결과 (수정 전 main 6/5 FAIL → 수정 후 **11/11**)
| 시나리오 | 수정 전 | 수정 후 |
|---|---|---|
| 1 정상 저장(다크/라이트 선택 → 저장값·`data-theme`, 새로고침·재진입 유지, 클릭 예외 0) | PASS | PASS |
| 8·9 시스템 선택, OS 다크/라이트 변경 → `data-theme` 따라감 | PASS | PASS |
| 2·4 `setItem` 만 차단 · QuotaExceededError (클릭 3회) | **FAIL**(pageerror 3) | **PASS**(pageerror 0, 선택 세션 내 적용) |
| 5 `setItem` 만 차단 · SecurityError | **FAIL**(3) | **PASS**(0) |
| 3 `getItem`·`setItem` 모두 차단 · SecurityError | **FAIL**(3) | **PASS**(0) |
| 3 변형 · QuotaExceededError | **FAIL**(3) | **PASS**(0) |
| 10 저장 실패(기존 저장값=라이트) 후 새로고침 → 기존 저장값 복원 | **FAIL**(클릭 예외 1) | **PASS**(다크 세션 내 적용 → 새로고침하면 라이트 복원) |
| 10 저장 실패(저장값 없음) 후 새로고침 → 기본(시스템) 복원 | PASS | PASS |
| 12 SSR/하이드레이션 오류 0, 라이트 모드 스타일 지문(3개 옵션) | PASS | PASS(동일) |
- 선택 결과(`aria-checked`·`data-theme`)와 새로고침 복원 값은 **수정 전·후 모두 동일**하고 달라진 것은 클릭 시 uncaught 예외 유무(3건 → 0)뿐이다. 크래시 0, 하이드레이션 오류 0, 외부 호스트 차단. 실 Supabase env 로 빌드한 서버에서도 11/11.
- 회귀: Batch 5B 브라우저(`settingsAdminBatch5b.mjs`, 알림·테마·운영자 후기 신고) **22/22**, Vitest 3,372(네이티브 테마 `nativeTheme.statusBarStyleSync`·`themeSettings.resolvePreviewMode` 등 계약 테스트 포함), Integration 52 files / 328 passed(전용 스택, 18:11 KST), tsc 0, ESLint 104 E / 27 W(변경 없음, baseline 증가 0), `set-state-in-effect` 29(증가 없음), `next build` PASS.

## 4. 다른 `localStorage.setItem` 호출부 읽기 전용 점검 (이번 PR 에 포함하지 않음)
앱·lib 에서 `localStorage|sessionStorage.setItem` 18곳 중 try/catch 로 보호되지 않은 후보 5곳(휴리스틱 + 개별 확인; `lib/payments/reviewHistory.ts:45` 는 바깥 try 안이라 보호됨):
| 위치 | 용도 | 비고 |
|---|---|---|
| `app/login/page.tsx:200`, `:335` | `REMEMBER_ME_KEY` 저장(이메일 로그인 시작·소셜 로그인 전) | **로그인** — 저장 실패 시 `handleLogin` 이 `signInWithPassword` 전에 throw → 로그인이 막힐 수 있음 |
| `lib/naverAuth.ts:15`, `lib/kakaoAuth.ts:15` | OAuth CSRF `state` 를 sessionStorage 에 저장 후 리다이렉트 | **OAuth** — 실패 시 소셜 로그인 시작 불가 |
| `lib/postLoginReturn.ts:45` | `stashPostLoginNext`(next 경로 저장) — 로그인 화면 마운트 effect 에서 호출 | **로그인 복귀** — 쓰기 실패 시 effect 예외 |
모두 로그인·OAuth·세션 복귀 경로라 이번 요청("OAuth·로그인 변경 금지")의 범위 밖이다 — 저장소가 완전히 막힌 환경은 Supabase 세션 저장(localStorage)도 실패하므로 로그인 자체가 불가능한 환경일 가능성이 크지만(쓰기만 막힌 경우는 별도), **별도 Issue 후보**로 보고한다(수정하지 않음). 설정 계열(`notifications` `toggle`)은 이미 보호돼 있다.

## 5. 개발 환경 정리 기록 (코드 변경 아님)
기본 Colima VM 도커 디스크(`/var/lib/docker` 9.8GB, 99%)에서 **승인된 미사용 이미지 3개만** 정확한 ID 로 개별 삭제(`docker image rm`, `--force` 없음): `postgres-meta:v0.98.0`(ID `cef71ba90175`), `vector:0.53.0-alpine`(`ca92d617e905`), `alpine:latest`(`be2656061b53`). 삭제 전 확인: context=`colima`, 실행 컨테이너 8개(전부 `mwhabit-isolated`, 중지 컨테이너 0), 세 이미지를 참조하는 컨테이너 0, 진행 중 QA·빌드 프로세스 0. 결과: 사용 9.1G → **8.4G**, 여유 147MB → **883MB**(99% → 91%). 실행 컨테이너 8개·볼륨 68개(미사용 익명 PostgreSQL 볼륨 65개 포함)·컨테이너·QA 데이터는 그대로이고, `docker system prune`·`volume prune`·`image prune -a`·VM 삭제/재생성·context 변경은 하지 않았다.
