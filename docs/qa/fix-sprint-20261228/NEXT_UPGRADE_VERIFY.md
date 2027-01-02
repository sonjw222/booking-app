# NEXT_UPGRADE_VERIFY (Fix Sprint B-3)

- 변경: `next` 16.2.10 -> **16.4.5**, `eslint-config-next` 16.2.10 -> 16.4.5 (정확 고정 유지). React/React DOM/Capacitor/Supabase SDK 변경 없음.
- 버전 선정 근거와 권고 표: DOMPurify PR의 `DEPENDENCY_ADVISORIES.md` 참고(충돌 방지를 위해 한 PR에만 둠). 요약: GHSA DB 기준 16.x 대상 모든 권고의 최대 수정 버전이 16.4.5이며 후보였던 16.5.3은 불필요한 minor 상승, 16.4.6은 보안 수정 없는 backport(route handler 응답 자동 압축 등 동작 변경)라 제외.
- 동반 변경(next 자체 의존성으로 lockfile에서 자동 갱신): sharp 0.34.5 -> 0.35.6(+libvips 1.2.4 -> 1.3.5), next 내부 postcss 8.4.31 사본 제거, `@swc/helpers`, `baseline-browser-mapping`, `@next/*` 플랫폼 바이너리, `@next/eslint-plugin-next` 하위 `@eslint-community/eslint-utils`/`eslint-visitor-keys` 사본.
- `next.config.ts` 변경 없음(headers만 사용, images/rewrites/experimental 설정 없음). 16.4.5 빌드 로그에 경고 0건.

## 검증 결과 (모두 로컬, mock env)

| 항목 | 결과 |
|---|---|
| `npx tsc --noEmit` | PASS (오류 0) |
| `npm run lint` | PASS (신규 0, baseline 101 유지) |
| 전체 vitest (unit) | PASS: 311 파일 통과 / 1 skip, 3562 통과 / 10 skip |
| `npm run build` | PASS (Turbopack, 정적 102페이지). 경고 0 |
| 라우트 표 (`app/` 전체) | 16.2.10 빌드와 **동일**(diff 없음), API 라우트 20개 동일 |
| mock UI (Playwright desktop+mobile chromium, 프로덕션 서버) | 156 통과, 6 실패. 6건은 16.2.10(main)에서도 동일하게 실패(수업 상세 3 spec x 2 프로젝트, 기존 이슈) |
| 콘솔 (프로덕션 서버, 7개 화면 `/`,`/search`,`/login`,`/mypage`,`/checkout`,`/reservation`,`/manager`) | 16.2.10과 동일: mock 환경의 Supabase Realtime WebSocket 실패와 `/checkout`의 "로그인이 필요해요" 로그만. hydration 오류(#418/#423/#425) 없음 |
| 응답 헤더 (`/`,`/login`,`/mypage`,`/manager`,`/checkout`,`/search`, 404, API GET) 16.2.10 vs 16.4.5 | **동일** (`Cache-Control`, `X-Robots-Tag` 포함) |
| 결제 게이트 | `POST /api/payments/nicepay/prepare` -> 503 `nicepay_not_active` 유지(카드/계좌이체 OFF 유지). 결제 관련 unit 테스트 전체 통과 |
| 통합/E2E(격리 스택), Vercel Preview | CI 결과로 확인(이 PR의 체크 참고). Preview URL은 로그인 보호일 수 있음 |
| Capacitor WebView | 정적 점검만: `capacitor.config.ts`는 `server.url` 모드로 웹 배포 반영, 네이티브 번들과 무관. 실기기 **NOT_TESTED** |

## 캐시 정책 점검 (계정 간 캐시 혼입)

- 모든 `app/**` 페이지는 클라이언트 렌더이며 사용자별 데이터는 브라우저에서 Supabase(JWT/RLS)로 가져온다. 정적 페이지 셸(`Cache-Control: s-maxage=31536000`, `x-nextjs-cache: HIT`)에는 사용자별 내용이 없다. `/manager`만 동적(`private, no-store`).
- `app/api/**` 20개 route 중 GET은 2개(`registration-review/result`, `review-window/result`): 고정 응답이며 `Cache-Control: no-store` 확인. 나머지 18개는 POST(캐시 대상 아님). `use cache`, `unstable_cache`, `revalidate`, `force-cache` 사용 0건.
- 일부 POST 응답에는 `Cache-Control`이 없다(기존 동작, 업그레이드로 변하지 않음). POST는 공유 캐시 대상이 아니며 변경하지 않았다.

## npm audit 전/후

| | critical | high | moderate | 합계 |
|---|---|---|---|---|
| main (next 16.2.10, dompurify 3.4.12) | 4 | 14 | 17 | 35 |
| 이 PR (next 16.4.5) | 3 | 13 | 17 | 33 |
| 참고: DOMPurify PR만 | 4 | 13 | 17 | 34 |
| 참고: 두 PR 병합 시(산술 추정, 미실측) | 3 | 12 | 17 | 32 |

이 PR로 해소: `next`(critical, 25개 권고) 및 next 경유 `postcss`(high). 남은 항목은 이번 범위 밖(운영 미배포 개발/빌드 도구 체인):

| 패키지 | 심각도 | 경로 | 이번 범위 밖 이유 |
|---|---|---|---|
| vite | critical | vitest 경유(`launch-editor`) | 테스트 도구, 운영 미배포 |
| tar | critical | `@capacitor/cli`, `@capacitor/assets` | 개발자 PC 도구 |
| cross-spawn | critical | 린트/빌드 도구 체인 | 개발 도구 |
| `@capacitor/cli`, `@capacitor/assets`, sharp, css-select, domutils, node-html-parser | high | Capacitor 개발 도구 | major 업그레이드 필요(`audit fix --force` 금지) |
| brace-expansion, js-yaml, nanoid, parse5, source-map-js, undici, zod | high | 테스트/린트 도구 체인 | 운영 미배포 |
| dompurify | high | 직접 | DOMPurify PR에서 해소 |
| 그 외 moderate 17 | moderate | typescript-eslint, vitest, minimatch 등 | 개발 도구 |

## 롤백

PR revert 커밋 또는 `package.json`/`package-lock.json`을 이전 커밋으로 복원 후 `npm ci`. 롤백은 알려진 취약 버전(16.2.10)으로의 복귀다. 운영 배포는 이 PR로 수행하지 않았다.

## 2027-01-02 재확인 (Production Readiness Sprint C-2)

### 권고 재조회
GitHub Advisory DB(`affects=next`)를 다시 조회했다. 16.x 에 대한 가장 높은 수정 버전은 **16.4.5**(GHSA-f3mh-rxg3-f5g2, -7qx7-33qx-rqx2, -pc58-hwjq-p385, -rhh4-g77r-r9qj, -vvgp-ww4w-46vf; 범위 `>=16.0.0 <=16.4.4`, 2026-11-19 공개). 그 이후 공개된 next 권고는 조회 시점에 없다. 최근 critical(GHSA-673q…, -2464…, 범위 `<=16.4.0`)은 16.4.1 에서 수정 → 16.4.5 에 포함. npm `latest` 는 16.5.3 이지만 16.4.5 로 모든 공개 권고가 해소되므로 불필요한 minor 상승을 하지 않는다(최소 검증 버전).

### 기존 mock UI 실패 — 원인 조사 (업그레이드와 무관)
동일 조건(`playwright.mock.config.ts`, desktop-chromium, `audit`/`center`/`requirements` 3개 스펙, next dev)으로 **main(16.2.10)과 이 브랜치(16.4.5)를 나란히** 실행했다.

| | 16.2.10 (main) | 16.4.5 (이 PR) |
|---|---|---|
| 결과 | 53 passed / 3 failed / 4 skipped | 53 passed / 3 failed / 4 skipped |
| 실패 목록 | 동일 3건 | 동일 3건 |

실패 3건(× 프로젝트 수 = 이전에 본 6건): `audit.spec.ts:102`(수강권 없음 다이얼로그), `center.spec.ts:78`(수업 상세 실제 데이터만 표시), `requirements.spec.ts:256`(로그인+지정 수업 허용 수강권 칩). 모두 같은 단언: 칩/다이얼로그에 **"하타 10회권"** 이 보여야 한다는 기대.
- 실제 표시: "하타", "기간제 1개월". mock 응답은 `products.name = "하타 10회권"`.
- 원인: `lib/classDetail.ts` 가 허용 수강권 이름을 `mergePassNamesForDisplay()` 로 **표시용으로 합쳐 회수 접미사를 정리**한다. 스펙 단언이 이 표시 규칙 변경 이전의 기대값으로 남은 **오래된 테스트 기대값**이다. Next 버전과 무관하다(양쪽 동일 실패가 증거).
- 조치: 이 PR 에서 **테스트를 고치거나 완화하지 않았다**(보안 업데이트와 섞지 않음). 별도 수정 후보로 남긴다(기대값을 현재 표시 규칙에 맞추는 것이 옳은지는 제품 판단).

### #341(DOMPurify)과 결합 검증
두 PR 은 `package.json` 인접 줄에서 충돌한다(`dompurify` 와 `next`). 한쪽을 덮어쓰지 않고 **두 줄 모두 유지**하는 해결: `dompurify ^3.5.2`, `next 16.4.5`; `package-lock.json` 은 이 브랜치 것을 기준으로 `npm install dompurify@3.5.2 --package-lock-only` 로 dompurify 항목만 갱신(lock 차이 = dompurify 4줄, 다른 패키지 변화 없음, 3.5.3 으로 흘러가지 않음).
결합 상태에서 `npm ci` → `tsc --noEmit` 0 오류 → `vitest run` **3846 passed / 10 skipped** → `npm run build` 성공. (검증용 임시 브랜치였고 병합 대상 아님, 삭제함.) **병합 순서 권고: #341 먼저 → 이 PR 을 main 으로 갱신하며 위 규칙으로 충돌 해결.**

### 부수 관찰
- Next 16.4.x 의 `next dev` 는 저장소 루트에 `AGENTS.md` 를 **자동 생성**한다(이 조사에서 확인, 커밋하지 않고 삭제). `.gitignore` 에 없다면 실수로 커밋될 수 있으니 업그레이드 시 주의.
- 배포 승인 전 상태라 Vercel Preview·OAuth 콜백·WebView 는 이번에도 NOT_TESTED.

## 2027-01-02 추가 검증 (Controlled Production Integration Sprint C)
환경: 최신 main 병합 후 Next 16.4.5 production build(mock env, 가짜 Supabase) + `next start`. 운영/DEV 접속 없음.
| 항목 | 결과 |
|---|---|
| Production build | 성공 |
| SSR + hydration | 18개 경로(홈/로그인/검색/예약/내 예약/마이페이지/장바구니/체크아웃/약관/소개/센터 상세/매니저/관리자/알림/구매/없는 경로) 전부 HTTP 200(없는 경로 404), **hydration 경고 0, pageerror 0** |
| OAuth 콜백 계약 | `/login/kakao-callback`, `/login/naver-callback` 는 세션 없는 코드로 접근 시 `/login` 으로 복귀(오류 없음). 실제 OAuth 교환은 NOT_TESTED(제공자·실 Supabase 필요) |
| 로그인 필요 라우트 | 무세션 접근이 렌더 오류 없이 처리됨(목 환경에서 로그인 유도/빈 상태) |
| API 응답 | `payments/confirm|refund|cancel`: 서버 키 없음 → 500 JSON(목 환경 기대). `billing/confirm`: 400 JSON. `public/business-address`: 404 + `Cache-Control: no-store` |
| 로그인·예약/취소·관리자 권한 | mock UI 전체 스위트 + 기존 단위/통합(3846) 기준. 실제 Supabase 권한 E2E 는 CI 격리 스택 결과(전체 성공) |
| 캐시 동작 | `no-store` 유지 확인(1개 라우트). 페이지 캐시·ISR 동작의 Preview/운영 대조는 NOT_MEASURED |
| 카드결제/계좌이체 OFF | 코드 변경 없음(게이트 단위 테스트가 3846 안에서 통과). Preview 화면 확인은 NOT_TESTED |
| Vercel Preview | **NOT_TESTED**(이 세션에서 Vercel 인증 없음). 병합 전 Preview URL 확인 필요 |
| 수업 상세 mock UI 3개 스펙 | 버전 무관·표시 정책과의 기대값 불일치로 확인 → 별도 PR #359 (기대값 정정, 제품 코드 무변경). #359 기대값을 적용하면 16.4.5 에서 3파일 56 통과/0 실패 |
- 발견(별도 후보, 이 PR 범위 밖): 결제 API 의 500 응답 메시지에 환경변수 이름(`TOSS_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`)이 그대로 노출된다. 값은 아니지만 서버 내부 정보이므로 일반 문구로 바꾸는 것을 #339 후속 후보로 기록.
- #341 병합 후 main 을 다시 병합해 `package.json`/lock 충돌 없이 재검증할 준비: 이전 합본 결과(dompurify ^3.5.2 + next 16.4.5, lock 차이는 dompurify 항목만)를 그대로 재현하면 된다.
