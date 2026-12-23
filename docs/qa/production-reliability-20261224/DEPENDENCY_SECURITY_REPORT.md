# DEPENDENCY_SECURITY_REPORT (Batch E-1)

- 기준일: 2026-12-24, 기준 커밋: origin/main `2e539076`
- 범위: 감사 및 설계 전용. `package.json`, `package-lock.json` 변경 없음. `npm audit fix` 미실행.
- 방법: `npm ci --ignore-scripts` 후 읽기 전용 `npm audit --json`, `npm outdated`, `npm ls`. 네트워크 접근 성공(npm registry advisory DB).
- 한계: npm advisory DB(GitHub Advisory 미러) 기준이다. 각 벤더의 별도 공식 권고 페이지(nextjs.org, capacitorjs.com, supabase 등)와 개별 대조하지 못했다. 해당 항목은 NOT_MEASURED로 표시한다.

## 1. 요약

npm audit 총 35건: critical 4, high 14, moderate 17. 직접 의존성 영향은 `next`, `dompurify`, `vitest`, `@capacitor/cli`, `@capacitor/assets` 5개다.
`prod` 의존성 37개 중 취약 판정을 받은 것은 `next`와 `dompurify`, 그리고 next를 통해 들어오는 `postcss`, `sharp`, `nanoid`다. 나머지 대부분은 dev/빌드 도구 체인이며 운영 런타임(Vercel)에 배포되지 않는다.

| 우선순위 | 항목 | 운영 영향 가능성 |
|---|---|---|
| P1 | next 16.2.10 (권고 다수, 수정 16.5.3 minor) | 사용 경로가 좁아 즉시 악용 가능성은 낮으나 critical 등급이라 업데이트 필요 |
| P1 | dompurify 3.4.12 (수정 3.5.2) | 사용자 HTML 렌더 경로에 직접 사용. 악용 조건은 현 사용 방식과 대부분 불일치 |
| P2 | Capacitor 8.5.1 -> 8.7.2 (patch/minor) | 보안 권고 없음. 네이티브 앱 재빌드 필요 |
| P3 | 빌드/테스트 체인(vite, vitest, tar, glob 등) | 운영 미배포. CI/개발자 PC 한정 |
| P3 | @capacitor/assets, @capacitor/cli 하위(tar, sharp, xcode, uuid) | 개발자 PC에서 아이콘 생성/cap sync 시에만 실행 |

## 2. 직접 의존성과 현재 버전 (lockfile 기준)

| 패키지 | 선언 | 설치 | 최신(npm outdated) | audit |
|---|---|---|---|---|
| next | 16.2.10 | 16.2.10 | 16.5.3 | critical (수정: 16.5.3, semver-minor) |
| react / react-dom | 19.2.4 | 19.2.4 | 19.3.1 | 권고 없음 |
| @supabase/supabase-js | ^2.110.5 | 2.110.8 | 2.121.0 | 권고 없음 |
| dompurify | ^3.4.12 | 3.4.12 | 3.5.2 | high |
| @capacitor/core, android, ios, cli | ^8.5.1 | 8.5.1 | 8.7.2 (major 9.2.1) | cli: high (tar 경유, 개발 도구) |
| @capacitor/app, haptics, network, push-notifications, share, splash-screen, status-bar | ^8.x | 8.0.x~8.1.x | 동일 major 내 patch 존재 | 권고 없음 |
| @capacitor/assets (dev) | ^3.0.5 | 3.0.5 | 4.0.0 (major) | high (sharp, css-select 등, 개발 도구) |
| vitest (dev) | ^4.1.10 | 4.1.10 | 4.1.12 | moderate (@vitest/mocker) |
| eslint / eslint-config-next / typescript-eslint | ^9 / 16.2.10 | 9.39.5 | - | moderate (typescript-eslint -> minimatch) |
| jsdom (dev) | ^30.0.1 | 30.0.1 | 30.1.3 | undici 8.9.0 high (dev 테스트 전용) |
| Edge Function 의존성 | jsr:@supabase/supabase-js@2, npm:web-push@3.6.7, npm:jose@5.9.6 | - | - | NOT_MEASURED (npm audit 대상 아님, Deno 런타임에서 해석) |

## 3. 핵심 항목별 사용 경로 분석

### 3.1 next 16.2.10 (critical, 권고 약 27건)

npm audit이 반환한 권고 제목을 기능 단위로 묶고, 이 앱의 실제 사용 여부를 코드로 확인했다.

| 권고 영역 | 이 앱의 사용 여부 (코드 근거) | 판단 |
|---|---|---|
| Server Actions DoS, Server Function 엔드포인트 노출, Server Actions SSRF | `"use server"` 사용 0건 (app, lib grep) | 노출 경로 없음 추정 |
| Image Optimization (SVG DoS, AVIF/SVG RCE, SSRF, SVG 우회) | `next/image` 사용 0건. 단, `/_next/image` 엔드포인트는 Next 기본으로 존재. `next.config.ts`에 `images` 설정 없음(기본값: remotePatterns 없음, SVG 비허용) | 기본값이 방어하는 구조이나 엔드포인트 자체는 존재. 확인 필요 |
| next/og ImageResponse RCE | `next/og`, `opengraph-image` 사용 0건 | 해당 없음 |
| `use cache` 관련(typed array RCE, 캐시 누출) | `use cache`, `cacheComponents` 사용 0건 | 해당 없음 |
| Middleware/Proxy 우회 (Turbopack + 단일 locale) | `middleware.ts`, `proxy.ts` 없음. 접근 통제는 RLS와 Supabase JWT가 담당 | 해당 없음(인증 우회 경로 아님) |
| Edge runtime (HttpOnly 쿠키 노출, Server Action 페이로드) | `runtime = "edge"` 0건. `runtime = "nodejs"` 2건 | 해당 없음 |
| rewrites SSRF | `next.config.ts`에 rewrites 없음 | 해당 없음 |
| SSG/ISR 캐시 오염, 응답 본문 캐시 혼동, 자체 호스팅 교차 사용자 응답 | 호스팅은 Vercel(자체 호스팅 아님). 응답 헤더로 `x-vercel-cache`, Cloudflare 프록시 확인. API 라우트가 사용자별 응답을 반환함(`app/api/payments/*`, `app/api/billing/*`) | 가장 신중히 볼 영역. 자체 호스팅 한정 권고가 다수라 Vercel에서는 완화됨 추정, 단 벤더 권고로 개별 확인 필요 (NOT_MEASURED) |
| dev 서버 MCP 정보 노출 | 개발 서버 한정 | 운영 해당 없음 |
| App Router 메타데이터 이미지 라우트 정보 노출 | 메타데이터 이미지 라우트 사용 없음(`opengraph-image` 0건) | 해당 없음 추정 |

결론: 운영 영향 가능성은 낮음~중간. critical 등급이지만 이 앱은 Server Actions, next/og, use cache, middleware, edge runtime, rewrites, next/image를 쓰지 않는다. 남는 위험은 (a) 프레임워크 기본 `/_next/image` 엔드포인트, (b) 캐시 관련 권고의 Vercel 플랫폼 완화 여부다.
권고: 16.5.3(npm이 `isSemVerMajor:false`로 표시한 수정 버전)으로 올리는 PR을 별도로 만든다. 다만 현재 성능/UX 스프린트가 `package.json`과 lockfile을 건드릴 수 있어, 이 배치는 변경하지 않는다. 업그레이드 시 `npm run build`, 단위/통합/E2E 전체 회귀와 Vercel Preview 확인이 필요하다. Capacitor 앱은 `server.url` 모드(운영 도메인 로딩)라 웹 배포만으로 반영된다.

### 3.2 dompurify 3.4.12 (high, 권고 7건, 수정 3.5.2)

사용 위치: `lib/security.ts` `sanitizeRichText()`. 공지/리뷰/답글 등 사용자 입력 HTML을 저장 전에 정화하고, 표시 시 `dangerouslySetInnerHTML`(12곳: `app/center/[id]/page.tsx`, `app/manager/reviews/page.tsx`, `app/manager/announcements/page.tsx`, `app/notifications/page.tsx`, `app/admin/reviews/page.tsx` 등. JSON-LD와 layout 인라인 스크립트 2건은 고정 문자열)로 렌더한다.

권고별 이 앱의 사용 방식과의 대조:

| 권고 | 전제 조건 | 이 앱 |
|---|---|---|
| IN_PLACE 훅 제거 서브트리 XSS (2건) | `IN_PLACE: true` 사용 | 사용 안 함 (`sanitize(string, {ALLOWED_TAGS, ALLOWED_ATTR, ALLOW_DATA_ATTR, ALLOW_ARIA_ATTR})`) |
| SMIL attributeName=href 가드 우회 | `PARSER_MEDIA_TYPE=application/xhtml+xml` | 사용 안 함 |
| SAFE_FOR_TEMPLATES 우회 (3건) | `SAFE_FOR_TEMPLATES: true` | 사용 안 함 |
| rawtext 루트 재파싱 | IN_PLACE | 사용 안 함 |

결론: 현재 호출 옵션으로는 6~7건 모두 전제 조건이 맞지 않아 악용 가능성은 낮다. 다만 XSS 방어 라이브러리이고 `uponSanitizeAttribute` 훅을 쓰므로 3.5.2(minor, lockfile 갱신만으로 가능, `^3.4.12` 범위 내)로 올리는 것을 P1로 권한다. 위험이 낮은 변경이라 업그레이드 후 `tests/unit`의 sanitizer 테스트만 돌려도 1차 검증이 된다.
추가 관찰: 렌더 시점에는 재정화하지 않고 저장 시 정화값을 신뢰한다. 정화 이전에 저장된 레거시 데이터가 있다면 표시 시점 방어가 없다 (NOT_MEASURED: 운영 DB 조회 금지).

### 3.3 Supabase SDK, React

`@supabase/supabase-js` 2.110.8, `react`/`react-dom` 19.2.4는 audit 권고 없음. 최신(2.121.0, 19.3.1)보다 뒤처졌으나 이는 보안 이슈가 아니라 유지보수 이슈다. 인증 세션 저장소는 병렬 작업(#311)이 다루므로 이 배치에서 권고하지 않는다.

### 3.4 Capacitor 및 네이티브

- JS: core/android/ios/cli 8.5.1, 플러그인 8.0.x~8.1.x. 모두 동일 major 내 patch/minor 존재(8.7.2 등). 보안 권고는 없다. `@capacitor/cli`의 high 판정은 cli가 쓰는 `tar`/`rimraf`/`xcode` 경유이며 개발자 PC에서 `cap sync` 실행 시에만 관련된다. 신뢰할 수 없는 tar를 풀지 않는 한 영향은 작다.
- Android: `android/variables.gradle` — compileSdk/targetSdk 36, minSdk 24, androidx core 1.17.0, appcompat 1.7.1, credentials 1.5.0, googleid 1.2.0, `com.google.firebase:firebase-messaging:25.0.1`, AGP 8.13.0, google-services 4.4.4. 이들에 대한 Google 공식 보안 공지(Android Security Bulletin, Maven 메타데이터 대조)는 이번 조사에서 확인하지 못했다: NOT_MEASURED.
- Android 매니페스트: `allowBackup="false"`, 권한은 INTERNET, ACCESS_COARSE/FINE_LOCATION, POST_NOTIFICATIONS. 런처 Activity만 exported(NICEPAY 앱 복귀 URL은 정확한 형식만 통과시키는 파서가 있다고 주석에 기술).
- iOS: `ios/App/CapApp-SPM/Package.swift`가 `capacitor-swift-pm` 8.5.1을 `exact`로 고정하고 플러그인은 `node_modules` 경로 참조. 고정 버전이므로 npm 쪽 Capacitor 버전과 SPM 버전을 항상 같이 올려야 한다(불일치 시 빌드 실패 가능). CocoaPods Podfile은 없다. iOS 네이티브 의존성의 공식 권고 대조는 NOT_MEASURED.
- `capacitor.config.ts`: `server.url=https://mwhabit.com`, `cleartext:false`, `allowNavigation`에 와일드카드 `*.kakao.com`, `*.naver.com`, `*.google.com`, `*.apple.com`이 있다. 이 목록은 WebView 최상위 이동 허용 범위이므로 OAuth 외 용도로 과도하면 오픈 리다이렉트 성격의 위험이 될 수 있다. 정밀 검토는 P3로 제안한다(변경은 이 배치 범위 밖, 앱 재빌드 필요).

## 4. 전이 의존성 (npm audit, 운영 경로 여부)

| 패키지(경로) | 심각도 | 분류 | 운영 경로 |
|---|---|---|---|
| postcss 8.4.31 (next 내부) | high | next 번들 의존. sourceMappingURL 파일 읽기 권고는 CSS를 서버에서 처리하는 경우 | next 업그레이드로 함께 해소 기대. 이 앱은 사용자 CSS를 postcss로 처리하지 않음 |
| sharp 0.34.5 (next) | high | libvips/libheif 권고. next/image 미사용 | 낮음. next 업그레이드로 함께 확인 |
| nanoid 3.3.16 (postcss) | high | 사용자 입력 size=0 조건 | 해당 없음 |
| vite 8.1.5, @vitest/mocker, vitest | critical/moderate | 테스트 도구. vite dev 서버 권고(네트워크 노출 시 RCE 등) | 운영 미배포. `vitest`는 dev 서버 모드를 쓰지 않음(`vitest run`). CI/PC 한정 |
| tar 6.2.1 / 7.5.22 (@capacitor/cli, assets) | critical | 개발 도구 | 운영 미배포 |
| cross-spawn, glob, minimatch, brace-expansion, js-yaml, semver, uuid, zod, parse5, undici 8.9.0(jsdom), css-what, domutils 등 | high/moderate | 린트, 테스트, 아이콘 생성 도구 체인 | 운영 미배포. 대부분 ReDoS/DoS 성격, 신뢰되지 않은 입력을 처리하지 않음 |

운영 번들 대상 확인: `.next/static` 산출물에 위 개발 도구는 포함되지 않는다(번들 스캔 결과는 DATA_EXPOSURE_AUDIT.md 참고).

## 5. 이 저장소의 공급망 관련 관찰

| 항목 | 근거 | 우선순위 |
|---|---|---|
| Dependabot 알림, 보안 업데이트가 비활성 | `gh api .../dependabot/alerts` -> "disabled" | P2 (저장소 설정 변경은 사용자 승인 필요: NEED_APPROVAL) |
| CI에 `npm audit` 단계 없음 | `.github/workflows/*`, `package.json` scripts에 audit 없음 | P2: 정보 제공용(non-blocking) 단계를 별도 PR로 제안 |
| GitHub Actions를 태그로 고정(`actions/checkout@v4`, `setup-node@v4`, `upload-artifact@v4`) | `.github/workflows/test.yml` | P3: SHA 고정 권장 |
| 워크플로 `permissions: contents: read` 설정됨 | 5개 워크플로 모두 | 양호 |
| Leaflet을 `unpkg.com`에서 SRI 없이 런타임 로드(`leaflet@1.9.4`) | `app/components/MapPreview.tsx`, `app/manager/center-info/MapPicker.tsx` | P2: 공급망 위험. 번들 포함 또는 `integrity` 추가 권장 |
| Kakao 우편번호 스크립트를 외부(`t1.daumcdn.net`)에서 로드 | `lib/daumPostcode.ts` | P3: 공식 배포 방식이라 대안이 제한적 |
| CSP 및 보안 헤더 부재 | `next.config.ts`에 CSP 없음. 운영 응답에 HSTS는 있으나 CSP/X-Frame-Options/X-Content-Type-Options는 응답 헤더에서 확인되지 않음(`curl -I https://mwhabit.com`) | P2: DOMPurify와 별개의 XSS 2중 방어. 도입은 외부 스크립트(Kakao, NICEPAY, Toss, unpkg)가 많아 Report-Only로 시작 권장 |
| Edge Function의 `jsr:@supabase/supabase-js@2` 범위 미고정 | `supabase/functions/*/index.ts` | P3: 메이저 고정(@2)이라 위험은 낮으나 재배포 시 minor가 바뀜 |

## 6. 권장 조치 로드맵 (이 배치에서는 구현하지 않음)

1. P1 `dompurify` -> 3.5.2 (lockfile 한정 갱신 가능). 영향 작음.
2. P1 `next` -> 16.5.3. 성능/UX 스프린트와 파일 충돌 회피를 위해 병합 순서를 조율한 뒤 단독 PR. Vercel Preview와 `/_next/image` 동작 확인 포함.
3. P2 Leaflet 번들 포함 또는 SRI 추가.
4. P2 Dependabot 알림 활성화(승인 필요), CI `npm audit` 참고용 단계 추가.
5. P2 CSP Report-Only 도입 설계.
6. P2 Capacitor 8.7.2 patch/minor 정렬(npm과 `capacitor-swift-pm` 동시). 앱 재빌드와 스토어 재제출 판단은 별도.
7. P3 dev 도구(vitest 4.1.12, jsdom 30.1.3, `@capacitor/assets` 4.0.0 major) 정리.
8. P3 `allowNavigation` 와일드카드 축소 검토.

`npm audit fix --force`는 사용하지 않는다. `@capacitor/assets` 4.0.0, `typescript` 7 등 major 변경이 동반되기 때문이다.

## 7. 미측정 항목

- NOT_MEASURED: 벤더 공식 권고 페이지와 npm advisory의 1:1 대조(Next.js, Capacitor, Supabase, Firebase Android SDK, Apple SDK).
- NOT_MEASURED: Android/iOS 네이티브 라이브러리(androidx, firebase-messaging 25.0.1, AGP)의 Google 공식 보안 공지 대조.
- NOT_MEASURED: Edge Function(Deno, npm:web-push, npm:jose) 의존성의 취약점 점검.
- NOT_MEASURED: 운영에 실제 배포된 Next.js 버전(배포본의 lockfile/빌드 메타데이터 미조회).
- NOT_MEASURED: Vercel 플랫폼 수준의 완화(캐시/이미지 최적화 권고에 대한 플랫폼 패치 여부).
