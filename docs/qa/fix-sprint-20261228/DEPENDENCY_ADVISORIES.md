# DEPENDENCY_ADVISORIES (Fix Sprint 2026-12-28, B-1)

- 기준일: 2026-12-28, 기준 커밋: origin/main `cdf2acbf`
- 범위: P1 의존성 2건(`next`, `dompurify`)의 공식 권고 대조와 최소 버전 선정 근거. 구현은 별도 Draft PR 2개(DOMPurify, Next.js)로 분리했고 이 문서는 DOMPurify PR에만 포함한다.
- 대조 출처(모두 2026-12-28에 직접 조회):
  - 최신 lockfile: `package-lock.json` (next 16.2.10, dompurify 3.4.12 설치 확인, `npm ls`)
  - npm registry: `npm view next versions`, `npm view dompurify versions`, `npm view next@16.4.5 peerDependencies`
  - GitHub Advisory Database: `gh api /advisories?ecosystem=npm&affects=<pkg>` (GHSA / CVE / 영향 범위 / first_patched_version)
  - 공식 릴리스 노트: `gh release view v16.4.5|v16.4.6 -R vercel/next.js`, `gh release view 3.5.0|3.5.1|3.5.2 -R cure53/DOMPurify`
  - `npm audit --json` (수정 전 35건: critical 4 / high 14 / moderate 17)
- 한계: Vercel 플랫폼 측 완화 여부(자체 호스팅 한정 권고)는 벤더 문서로 개별 확인하지 못했다. 해당 행은 "Vercel 호스팅이라 자체 호스팅 한정 권고는 해당 없음 추정"으로 표기한다(NOT_MEASURED).

## 1. 결론 (선택한 버전)

| 패키지 | 설치(전) | 선택 | 후보(감사 보고) | 선택 이유 |
|---|---|---|---|---|
| next, eslint-config-next | 16.2.10 | **16.4.5** (정확 고정, 기존 정책 유지) | 16.5.3 | GHSA DB에서 16.x 대상 모든 권고의 수정 버전 최댓값이 16.4.5(마지막 두 건 GHSA-pc58/rhh4 등)다. 16.4.5 이후 권고는 없다. 16.5.x는 minor 한 단계(16.4 -> 16.5)를 더 올리므로 불필요. 16.4.6은 보안 수정이 아닌 backport(route handler 응답 자동 압축 등 동작 변경 포함)라 제외 |
| dompurify | 3.4.12 (`^3.4.12`) | **3.5.2** (`^3.5.2`) | 3.5.2 | 마지막 권고 GHSA-hrxw-jjj6-2g2j의 수정 버전이 3.5.0(3.4.x 라인에는 더 이상 릴리스 없음: "There will be no further 3.4.x release"). 3.5.0과 3.5.2는 같은 minor이며 3.5.2는 권고 번호 없는 `SAFE_FOR_TEMPLATES` 우회 수정과 hardening을 포함한다. 3.5.0 단독 고정의 이점이 없어 최신 patch를 선택 |

동반 업데이트: `next` 자체가 선언한 의존성(sharp 0.34.5 -> 0.35.6, postcss 8.4.31 내부 사본 제거 -> 8.5.x, `@swc/helpers`, `baseline-browser-mapping`, `@next/*` 플랫폼 바이너리)이 lockfile에서 함께 갱신된다. React, React DOM, Capacitor, Supabase SDK는 변경하지 않았다(`next@16.4.5` peer: react `^19.0.0` 충족, `eslint-config-next@16.4.5` peer: eslint >=9, typescript >=3.3.1 충족).

## 2. Next.js 권고 (설치 16.2.10)

공통: 이 앱은 Server Actions(`"use server"` 0건), `next/image`(0건, 단 `/_next/image` 기본 엔드포인트는 존재, `images` 설정 없음 = 기본값), `next/og`/`opengraph-image`(0건), `use cache`/`cacheComponents`(0건), middleware/proxy 파일(없음), `runtime = "edge"`(0건), `rewrites`(없음)를 사용하지 않는다. 운영 호스팅은 Vercel이다. "운영 런타임 사용 여부"는 "해당 기능이 운영 빌드에 존재하는가"를 뜻한다.

| Advisory ID | 영향 버전 (16.x) | 수정 버전 | 설치 | 운영 런타임 사용 | 모하빗 도달 가능성 | 패치 후 잔여 위험 |
|---|---|---|---|---|---|---|
| GHSA-p293-qw3h-jr36 (critical, Windows 호스팅 서버 RCE) | >=16.0.0 <16.3.3 | 16.3.3 | 16.2.10 | Next 서버(Vercel Linux) | 낮음: Windows 호스팅 아님 | 없음 |
| GHSA-2xp9-vwfh-vxw4 (critical, Image Optimization AVIF RCE) | >=16.0.0 <16.3.3 | 16.3.3 | 16.2.10 | `/_next/image` 기본 엔드포인트 존재, `next/image` 미사용 | 낮음: `remotePatterns`/`localPatterns` 미설정이라 외부 원본 처리 불가, 앱 코드가 호출하지 않음 | 없음 |
| GHSA-2464-fhr4-w9xw (critical, Image Optimization SVG RCE) | >=16.0.0 <=16.4.0 | 16.4.1 | 16.2.10 | 위와 동일 | 낮음: SVG 비허용 기본값 | 없음 |
| GHSA-673q-mjm6-r5xr (critical, `use cache` typed array RCE) | >=16.0.0 <=16.4.0 | 16.4.1 | 16.2.10 | `use cache` 0건 | 해당 없음 | 없음 |
| GHSA-vcvr-r3jv-pc5j (critical, `next/og` ImageResponse RCE) | >=16.2.0 <16.3.6 | 16.3.6 | 16.2.10 | `next/og` 0건 | 해당 없음 | 없음 |
| GHSA-6gpp-xcg3-4w24 (high, Turbopack + 단일 locale Middleware/Proxy 우회) | >=16.0.0 <16.2.11 | 16.2.11 | 16.2.10 | middleware/proxy 없음 (접근 통제는 RLS + Supabase JWT) | 해당 없음 | 없음 |
| GHSA-m99w-x7hq-7vfj, GHSA-p3m5-59mp-jv5r (high, Server Actions DoS) | <16.2.11 / <=16.4.0 | 16.2.11 / 16.4.1 | 16.2.10 | Server Actions 0건 | 해당 없음 | 없음 |
| GHSA-89xv-2m56-2m9x (high, Server Actions SSRF, custom server) | >=16.0.0 <16.2.11 | 16.2.11 | 16.2.10 | custom server 미사용 | 해당 없음 | 없음 |
| GHSA-p9j2-gv94-2wf4 (high, rewrites SSRF) | >=16.0.0 <16.2.11 | 16.2.11 | 16.2.10 | `rewrites` 없음 | 해당 없음 | 없음 |
| GHSA-cjq9-62q9-8jv4 (high, Image Optimization SSRF) | >=16.0.0 <16.3.8 | 16.3.8 | 16.2.10 | `/_next/image` 존재 | 낮음: 허용 원본 미설정 | 없음 |
| GHSA-68g3-v927-f742, GHSA-4633-3j49-mh5q (moderate, 본문 있는 요청의 응답 캐시 혼동) | >=16.0.0 <16.2.11 | 16.2.11 | 16.2.10 | 운영 API는 POST 위주(`app/api/**`) | 낮음~중간: 캐시 계층(Vercel/Cloudflare)과의 상호작용은 NOT_MEASURED. 패치로 해소 | 없음 |
| GHSA-4c39-4ccg-62r3 (moderate, Edge Server Action 페이로드) | <16.2.11 | 16.2.11 | 16.2.10 | edge runtime 0건 | 해당 없음 | 없음 |
| GHSA-q8wf-6r8g-63ch (moderate, SVG Image Optimization DoS) | <16.2.11 | 16.2.11 | 16.2.10 | `/_next/image` 존재 | 낮음 | 없음 |
| GHSA-955p-x3mx-jcvp (moderate, 내부 Server Function 엔드포인트 노출) | <16.2.11 | 16.2.11 | 16.2.10 | Server Functions 0건 | 해당 없음 | 없음 |
| GHSA-4jqv-mc3x-m676, GHSA-mcj8-r9mp-w47p (moderate, SSG/ISR 캐시 오염, 자체 호스팅) | <16.3.8 | 16.3.8 | 16.2.10 | 호스팅은 Vercel, ISR 사용 없음(`revalidate` 0건) | 낮음(자체 호스팅 한정 추정, 벤더 확인 NOT_MEASURED) | 없음 |
| GHSA-39w2-rjm5-chcv (low, dev 서버 MCP 정보 노출) | <16.3.8 | 16.3.8 | 16.2.10 | dev 서버 한정 | 운영 해당 없음 | 없음 |
| GHSA-f87g-xv8r-7p7x (moderate, 메타데이터 이미지 라우트 정보 노출) | <16.3.8 | 16.3.8 | 16.2.10 | 메타데이터 이미지 라우트 0건 | 해당 없음 | 없음 |
| GHSA-vc7v-qv4w-wrv8, GHSA-mfr8-8qww-v76h, GHSA-vvgp-ww4w-46vf, GHSA-rhh4-g77r-r9qj (moderate, `use cache`/Cache Components 캐시 누출) | <=16.4.4 (각 시작 버전 상이) | 16.4.5 | 16.2.10 | `use cache`, `cacheComponents` 0건 | 해당 없음 | 없음 |
| GHSA-pc58-hwjq-p385 (moderate, 자체 호스팅 응답 교차 주입) | >=16.0.0 <=16.4.4 | 16.4.5 | 16.2.10 | Vercel 호스팅 | 낮음(자체 호스팅 한정 추정) | 없음 |
| GHSA-7qx7-33qx-rqx2 (moderate, SVG 거부 우회) | >=16.0.0 <=16.4.4 | 16.4.5 | 16.2.10 | `/_next/image` 존재 | 낮음 | 없음 |
| GHSA-f3mh-rxg3-f5g2 (moderate, Edge runtime HttpOnly 쿠키 노출) | >=16.0.0 <=16.4.4 | 16.4.5 | 16.2.10 | edge runtime 0건 | 해당 없음 | 없음 |

참고: GHSA-267c-6grr-h53f, GHSA-26hh-7cqf-hhc6, GHSA-492v-c6pp-mqqv(16.2.5/16.2.6에서 수정)는 설치 버전 16.2.10보다 낮은 버전에서 이미 수정되어 해당 없음.
보증 범위: 위 표는 npm audit과 GitHub Advisory DB에서 `next` 16.x에 적용되는 모든 항목이다. 16.4.5 이후 버전에 걸치는 권고는 조회 시점에 없다(그 이후 새 권고가 나오면 별도 확인 필요).

## 3. DOMPurify 권고 (설치 3.4.12)

DOMPurify는 `lib/security.ts` `sanitizeRichText()`에서만 사용한다(아래 4절). 호출 옵션은 `ALLOWED_TAGS`(7종), `ALLOWED_ATTR: ["style"]`, `ALLOW_DATA_ATTR/ALLOW_ARIA_ATTR: false`이고 `uponSanitizeAttribute` 훅 1개를 쓴다. `IN_PLACE`, `SAFE_FOR_TEMPLATES`, `PARSER_MEDIA_TYPE`, `CUSTOM_ELEMENT_HANDLING`, `RETURN_DOM*`, `WHOLE_DOCUMENT`, `FORCE_BODY`는 사용하지 않는다. 브라우저(클라이언트)에서만 호출된다(서버/Node 호출 시 의도적으로 에러). 프레임워크는 React이며 Vue/AngularJS 템플릿 평가는 없다.

| Advisory ID | 영향 버전 | 수정 버전 | 설치 | 운영 런타임 사용 | 모하빗 도달 가능성 | 패치 후 잔여 위험 |
|---|---|---|---|---|---|---|
| GHSA-55q2-fjhq-7xh7 (moderate, IN_PLACE 훅 제거 후 분리 서브트리 XSS) | <=3.4.12 | 3.4.13 | 3.4.12 | 예(저장 전 정화) | 없음: `IN_PLACE` 미사용 | 없음 |
| GHSA-p98j-92pf-mc4p, GHSA-mrv2-3pqr-j5jr (low, IN_PLACE 훅 불완전 수정) | <=3.4.15 / <=3.4.16 | 3.4.16 / 3.4.17 | 3.4.12 | 예 | 없음: `IN_PLACE` 미사용 | 없음 |
| GHSA-6688-9rhm-gjv2 (low, IN_PLACE rawtext 루트 재파싱) | <=3.4.15 | 3.4.16 | 3.4.12 | 예 | 없음 | 없음 |
| GHSA-c6gr-qvv4-5v3f (low, SMIL href 가드, xhtml 파서) | <=3.4.16 | 3.4.17 | 3.4.12 | 예 | 없음: `PARSER_MEDIA_TYPE` 미사용 | 없음 |
| GHSA-cg2g-xh64-v4q7 (low, SAFE_FOR_TEMPLATES 우회, shadow root) | >=3.4.4 <=3.4.16 | 3.4.17 | 3.4.12 | 예 | 없음: `SAFE_FOR_TEMPLATES` 미사용 | 없음 |
| GHSA-qm7q-q8h9-jg8q (moderate, SAFE_FOR_TEMPLATES 우회, 중첩 form) | <3.4.18 | 3.4.18 | 3.4.12 | 예 | 없음: 미사용. 단 출력에 `{{...}}` 텍스트는 그대로 남는다(React 렌더라 평가되지 않음) | 템플릿 엔진을 도입하면 재검토 |
| GHSA-hrxw-jjj6-2g2j (high, SAFE_FOR_TEMPLATES 우회, 중첩 form) | <3.5.0 | **3.5.0** | 3.4.12 | 예 | 없음: 미사용 | 없음 |
| GHSA-94h2-9755-qfgp, GHSA-jxrp-r7gx-q4j8 | (withdrawn: 위 항목의 중복) | - | - | - | - | - |
| (번호 없음, 3.5.2 릴리스 노트) SAFE_FOR_TEMPLATES 표 콘텐츠 우회 | 3.5.1 이하 | 3.5.2 | 3.4.12 | 예 | 없음: 미사용 | 없음 |

3.5.x 동작 변경(릴리스 노트)과 모하빗 영향: `SAFE_FOR_TEMPLATES`/`IN_PLACE`/DOM 노드 입력/`CUSTOM_ELEMENT_HANDLING`/`ADD_TAGS`/`TRUSTED_TYPES_POLICY`/`RETURN_DOM` 관련 변경뿐이며 모두 이 앱이 쓰지 않는 옵션이다. 실제 영향 없음은 5절 corpus 비교(3.4.12와 3.5.2 출력 글자 단위 동일)로 확인했다.

## 4. DOMPurify 호출 지점 전수 (grep)

`grep -rn "dompurify\|sanitizeRichText\|dangerouslySetInnerHTML" app lib` 결과. 직접 import는 `lib/security.ts` 1곳뿐이다.

저장/조회 시 정화(`sanitizeRichText` 호출):
| 위치 | 대상 |
|---|---|
| `lib/announcements.ts:84,98` | 공지사항 본문(저장 RPC 인자, 응답) |
| `lib/center.ts:142` | 센터/수업 소개 텍스트 블록 `html` |
| `lib/reviews.ts:67,88,101,112,204,226,321` | 리뷰 본문, 사업자 답글, 관리자 리뷰 목록(`reviewContent`) |

표시(`dangerouslySetInnerHTML`, 정화된 값을 렌더 시점에 재정화하지는 않음):
| 위치 | 대상 |
|---|---|
| `app/center/[id]/page.tsx:723,796,810` | 센터 소개 블록, 리뷰 본문, 리뷰 답글 |
| `app/manager/announcements/page.tsx:215` | 공지 본문 |
| `app/notifications/page.tsx:236` | 공지 열람 |
| `app/manager/reviews/page.tsx:195,213,244` | 리뷰/답글 |
| `app/admin/reviews/page.tsx:169` | 관리자 리뷰 |
| `app/layout.tsx:92`, `app/about/page.tsx:39` | 고정 인라인 스크립트/JSON-LD (사용자 입력 아님) |

잔여 관찰(변경 없음): 렌더 시점 재정화가 없어 정화 이전에 저장된 레거시 데이터는 방어되지 않는다(운영 DB 조회 금지라 NOT_MEASURED). 별도 후속 과제.

## 5. DOMPurify 검증 방법과 결과

- `tests/unit/security.dompurify-upgrade.test.ts` + `tests/unit/fixtures/sanitizeCorpus.ts`(정상 18 / 실제 콘텐츠 7 / XSS 벡터 44 / 링크 7 / 경계 7 = 83건)
- golden: 업데이트 전(3.4.12)에서 같은 corpus로 생성한 출력을 `fixtures/sanitizeGolden.dompurify-3.4.12.json`으로 커밋. 3.5.2에서 **83건 모두 글자 단위로 동일**(허용 태그/속성 유지, 정상 콘텐츠 손실 없음, 차단 결과 불변).
- 불변식: 모든 corpus 출력에 허용 7태그 외 요소 없음, `style` 외 속성 없음, style은 color/font-size만, 재정화 시 출력 불변(멱등).
- 링크: `<a>`는 허용 태그가 아니라 href/target/rel 없이 텍스트만 남는다. `javascript:`/`data:` URL, `img`(추적 픽셀)은 남지 않는다. 즉 외부 링크는 기능 자체가 제공되지 않으며 이번 업데이트로 달라지지 않는다.
- 기존 `security.test.ts`, `center.introSanitize`, `reviews.*Sanitize` 등 전체 vitest 통과.

## 6. 롤백

- DOMPurify: PR revert 커밋(또는 `package.json`/`package-lock.json`을 이전 커밋으로 복원 후 `npm ci`). golden 테스트는 3.4.12 출력이 기준이라 롤백해도 통과한다.
- Next.js: 동일. 롤백은 알려진 취약 버전으로의 복귀임을 인지할 것.
- 이미 Draft PR 이력/브랜치에 노출된 정보가 있어도 현재 파일 수정으로 삭제되지 않는다(Git 이력 재작성은 하지 않음). 이 문서에는 개인정보/시크릿/로컬 경로를 넣지 않았다.

## 2027-01-02 재확인 (Production Readiness Sprint C-1)
GitHub Advisory DB(`gh api /advisories?ecosystem=npm&affects=dompurify`) 와 npm 레지스트리를 다시 조회했다.
- 공개된 dompurify 권고는 모두 `< 3.5.0` 이하 범위다. **가장 높은 수정 버전은 3.5.0**(GHSA-hrxw-jjj6-2g2j, high, `SAFE_FOR_TEMPLATES` 우회). 3.5.x 를 영향 범위로 하는 권고는 조회 시점에 없다.
- 설치 버전 **3.5.2**(2026-12-20) ≥ 3.5.0 → 모든 공개 권고 범위 밖. 이 저장소의 직접 의존성이며 런타임 사용(`lib/security.ts` 의 `sanitizeRichText`, 브라우저 전용).
- npm `latest` 는 **3.5.3**(2026-12-31, 권고 없음: `IN_PLACE`·hook·프로토타입 오염 허용목록 등 버그/하드닝). 최소 범위 원칙과 공개 2일차라는 점 때문에 이 PR 에서는 올리지 않는다(후속 후보).
- `patched_versions` 가 비어 있는 일부 항목(GHSA-94h2…, GHSA-jxrp…, GHSA-x4vx…)은 GHSA 상 범위가 `< 3.4.18`, `<= 3.4.11`, `<= 3.4.6` 이고 모두 3.5.2 가 벗어난다(중복/철회 표기 포함).
- **권고 유형별 회귀 테스트 추가**: `tests/unit/security.dompurify-advisories.test.ts` (21개). golden 동일성만으로 보안 수정 완료를 확정하지 않고, 권고 유형(mXSS 네임스페이스 혼동, 템플릿 표현식 재조립, selectedcontent, 테이블 조각, NUL·주석 분리, clobbering, URL 난독화, style 공격, 프로토타입 오염, 대량·깊은 중첩)을 앱 설정에 직접 넣어 허용 태그만·style 외 속성 없음·위험 URL/핸들러 없음·재직렬화 불변·멱등을 검증한다. 음성 대조 포함. 3.4.12 에서의 동일 실행은 측정하지 않았다(NOT_MEASURED).
- 한계: 앱은 `SAFE_FOR_TEMPLATES/IN_PLACE/WHOLE_DOCUMENT/FORCE_BODY` 를 쓰지 않아 해당 옵션 전용 우회는 도달 불가이며, 허용 목록이 b/i/u/br/div/span/p 로 좁아 대부분의 권고 경로는 태그 단계에서 제거된다. 이것은 "수정 완료 확정"이 아니라 **잔여 위험이 낮다는 근거**다.

## 2027-01-02 재확인 (Controlled Production Integration Sprint B)
- GitHub Advisory DB(`gh api /advisories?ecosystem=npm&affects=dompurify`, 2027-01-02): 최고 수정 버전은 **3.5.0**(GHSA-hrxw-jjj6-2g2j, high, SAFE_FOR_TEMPLATES 우회). 20개 항목 모두 취약 범위가 `< 3.5.0` 이하이며 3.5.x 를 포함하는 advisory 는 없다. `first_patched_version` 이 null 인 3건(GHSA-94h2-…, -jxrp-…, -x4vx-…)도 범위 상한이 `<3.4.18`/`<=3.4.11`/`<=3.4.6` 이라 3.5.2 는 범위 밖이다.
- `npm audit --omit=dev`(이 브랜치): dompurify 항목 0건. 남은 항목은 next(→ #342).
- npm `latest` 는 3.5.3 (advisory 없음, 버그/하드닝). 3.5.2 가 모든 advisory 를 덮으므로 **최소 범위 원칙으로 3.5.2 유지**. 3.5.3 은 별도 판단.
- 앱 사용 방식: `lib/security.ts` 의 `sanitizeRichText` 한 곳(b/i/u/br/div/span/p + style 의 color/font-size 화이트리스트). 사용처: 공지(`lib/announcements.ts`), 센터 소개(`lib/center.ts`), 후기(`lib/reviews.ts`). SAFE_FOR_TEMPLATES·IN_PLACE·WHOLE_DOCUMENT·FORCE_BODY 미사용.
- 회귀 확인: sanitize 코퍼스 83 + advisory 클래스 21건(SVG/MathML/noscript/이벤트 속성/javascript·data URL/프로토타입 오염, 재파싱 안정·멱등) + 사용처 테스트 — 관련 14파일 319건 통과. 최신 main 병합 후 CI 전체 성공.
- NOT_TESTED: Vercel Preview 에서 저장된 HTML(공지/센터 소개/후기) 실제 화면, 관리자 화면 육안 확인(Preview 접근 불가).
