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
