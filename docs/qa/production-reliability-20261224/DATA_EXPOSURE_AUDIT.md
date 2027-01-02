# DATA_EXPOSURE_AUDIT (Batch E-2)

- 기준일: 2026-12-24, 기준 커밋: origin/main `2e539076` (추적 파일 3,074개)
- 범위: 읽기 전용 정적 점검. 코드/설정/시크릿/환경변수/운영 데이터 변경 없음.
- 원칙: 실제 민감값은 이 문서에 복사하지 않는다. 경로, 노출 유형, 범위, 검출 근거(패턴명과 건수), 대응 계획만 기록한다.
- 저장소 가시성: **PUBLIC** (`gh repo view` 확인). 저장소 내 모든 내용은 외부에 공개된 것으로 간주한다.
- GitHub 설정(읽기 전용 조회): secret scanning enabled, push protection enabled, secret scanning 열린 알림 0건. non-provider patterns, validity checks는 disabled.

## 1. 점검 방법과 패턴

`git grep`(추적 파일 한정, `package-lock.json`과 `graphify-out` 제외)으로 다음 패턴을 검색하고 파일 단위로 집계했다.

| 패턴명 | 추적 파일 검출 | 판정 |
|---|---|---|
| JWT 형태 `eyJ...eyJ...` | 4개 파일 (tests/unit 3, tools 1) | 테스트 입력값(마스킹 검증 용도). 디코드한 payload에 실제 프로젝트 service_role 클레임 없음. 실값 아님으로 판단 |
| `sb_secret_*` | 1개 파일 (tests/unit/schemaDumpCheck.test.ts) | 덤프 검사기를 시험하는 더미 입력 |
| `sb_publishable_*` | 0 | - |
| PEM 개인키 헤더 | 1개 파일 (같은 schemaDumpCheck 테스트) | 더미 입력 |
| Google API key `AIza*` | 0 | - |
| GitHub/Slack 토큰 | 0 | - |
| DB 연결 문자열 `postgres://user:pw@` | 4개 파일 (tests/rls-real, tests/ui-real, nicepay realpg) | 호스트가 127.0.0.1, `qa-rls-pg`, `qa-ui-pg`인 로컬 컨테이너용 자격증명. 운영 DB 아님 |
| `service_role` 문자열 | tests 92, docs 100여, lib 7, app/api 6 등 | 대부분 설명/문서/테스트. 코드 사용은 서버 전용(아래 3절) |
| 한국 휴대폰 번호 형태 | 추적 파일 약 60개, 그 중 약 193건은 `1234/0000/5678` 등 명백한 더미 | 나머지는 아래 4절 |
| 개인 메일 도메인(gmail/naver) 이메일 | 13개 파일 (add_qa_center_alimtalk_test.sql, docs/payments 6, docs/CHANGELOG.md, docs/TODO.md, tests 2) | **발견 사항 F-1** |
| Supabase 프로젝트 ref | 약 30개 파일 | 공개 식별자(anon 키와 함께 클라이언트에 노출되는 값). 비밀 아님 |

NEXT_PUBLIC 및 서버 환경변수명은 코드에서 열거해 비교했다(2.1절).

## 2. 발견 사항

우선순위 정의: P0 즉시 조치, P1 단기, P2 중기, P3 개선. 시크릿 폐기/재발급/환경변수 변경은 모두 NEED_APPROVAL이며 이 배치에서 실행하지 않았다.

### F-1 (P1) 운영자/심사 계정 이메일이 공개 저장소에 평문 존재

- 경로: `add_qa_center_alimtalk_test.sql`(운영 SQL 파일, 4곳), `docs/payments/NICEPAY_*.md` 6개 파일, `docs/CHANGELOG.md` 1곳, `docs/TODO.md` 1곳, `tests/unit/qaCenterSql.staticCheck.test.ts` 1곳, `tests/unit/schemaDumpCheck.test.ts` 2곳.
- 노출 유형: 개인 이메일 주소(대표자 소유 gmail 1개, naver 1개). naver 주소는 `docs/CHANGELOG.md`에 "법적 고지에 노출하는 연락처로 교체"라고 기록되어 있어 일부는 의도적 공개 연락처일 수 있으나, 운영 테스트 계정/심사 계정으로의 역할과 `auth.users` 조회 조건이 함께 노출된다.
- 범위: 공개 저장소 전체 열람자. 스팸/피싱/계정 대상 공격(운영 계정 식별) 근거가 될 수 있다. 해당 계정이 매니저/관리자 권한을 가진다는 서술(`docs/payments/NICEPAY_P3_PREREVIEW_20261031.md`)이 있어 표적 가능성이 높아진다.
- 검출 근거: 정규식 `[A-Za-z0-9._%+-]+@(gmail|naver|daum|kakao|hanmail|nate|icloud).com`, 13개 파일 검출(값 비기록).
- 대응 계획(코드 변경은 이 배치 범위 밖):
  1. 운영 계정 이메일을 플레이스홀더로 교체하는 문서 PR (git 이력에는 남으므로 이력 재작성 여부는 별도 승인 필요).
  2. 해당 계정에 MFA/강한 비밀번호 확인(대시보드 점검, 사용자 수행).
  3. QA/심사 전용 별도 계정 분리(이미 `NICEPAY_REVIEW_CENTER` 문서에서 권장).
- 상태: NEED_APPROVAL (이력 재작성, 계정 정책).

### F-2 (P1) 운영 SQL, 운영 구조 상세가 공개 저장소에 포함

- 경로: 저장소 루트 `add_*.sql`, `fix_*.sql` 다수(CLAUDE.md 규칙에 따라 루트 배치), `docs/payments/*`, `docs/security/*`, `docs/qa/applied-sql-*`.
- 노출 유형: 스키마, RLS 정책, pg_cron 스케줄(예: 정기 청구가 `https://mwhabit.com/api/billing/charge-due`를 `x-cron-secret` 헤더로 호출), Vault 시크릿 이름(`billing_cron_secret`), 결제 흐름, 운영 점검 절차. 시크릿 값은 SQL 안에서 `__PASTE_SAME_VALUE_AS_...__` 플레이스홀더로 처리되어 있음을 확인했다(값 노출 없음).
- 범위: 공격자의 정찰을 쉽게 한다. RLS 허점이 있으면 곧바로 악용 경로로 이어진다. 자체로 취약점은 아니다.
- 검출 근거: `cron.schedule`, `vault.decrypted_secrets`, `x-cron-secret` 검색.
- 대응 계획: (a) RLS/RPC 권한 점검을 우선(이미 `docs/security`, `db-hardening` 작업 존재). (b) 구조 은닉에 의존하지 않도록 `charge-due` 인증이 서버 측 시크릿 비교임을 재확인. (c) 저장소를 비공개로 전환할지는 사용자 결정 사항(NEED_APPROVAL).

### F-3 (P2) 클라이언트에서 원본 오류 객체를 콘솔에 출력

- 경로: `lib/userError.ts:66` `console.error("[toUserMessage]", error)`.
- 노출 유형: Supabase/PostgREST 오류 객체 원본(details, hint에 입력값이 섞일 수 있음. 예: 중복 키 오류의 `Key (...)=(값)`에 이메일/전화번호).
- 범위: 해당 사용자의 브라우저/Xcode 콘솔/원격 디버거. 공유 기기, 지원 요청 시 스크린샷으로 유출 가능. 서버 로그로는 전송되지 않는다.
- 검출 근거: `console.error` 전수 조사(app, lib 합계 45건 중 이 1건이 원본 오류 객체를 통째로 출력). 같은 저장소의 `lib/errorReporting.ts`는 이미 JWT, Bearer, 이메일, 전화번호, `?token=` 마스킹 `REDACTIONS` 규칙을 가지고 있어 재사용 가능.
- 대응 계획: `toUserMessage` 콘솔 출력을 `sanitizeText`를 거치게 하는 저위험 개선(공통 로깅 유틸리티가 다른 세션과 겹칠 수 있어 이 배치는 설계만 한다).

### F-4 (P2) 서버/Edge API 응답에 DB/서버 오류 메시지 원문 전달

- 경로: `app/api/billing/charge-due/route.ts:158`, `app/api/billing/confirm/route.ts:126,153,190`, `supabase/functions/delete-account/index.ts:188-227`, `kakao-login`/`naver-login`(`linkErr.message`), `dispatch-autocancel`(`error.message`), `send-phone-otp:112`(`recentErr.message`), `send-alimtalk`(`e.message`, 템플릿 API 3곳).
- 노출 유형: 내부 DB 오류 문구, 테이블/제약 이름, 외부 API 오류 문구. 비밀값이 직접 들어갈 가능성은 낮으나 정보 노출(스키마 정찰)이다. `check-signup-email` 함수는 "사용자에게는 항상 안전한 한글 문구만" 원칙을 지킨다(양호 사례).
- 범위: 호출자(인증된 사용자 또는 cron). `charge-due`는 `x-cron-secret`이 필요한 경로라 위험이 낮다.
- 대응 계획: 오류 코드(예: `E_DB`, `E_UPSTREAM`)와 요청 ID만 응답하고 원문은 서버 로그에만 기록. A-2 오류 로그 설계와 같이 진행.

### F-5 (P2) 목업 메시지 공급자가 수신자 번호를 로그에 출력

- 경로: `lib/messaging/MockMessageProvider.ts:29` (`to: input.to`).
- 범위: `NEXT_PUBLIC_MESSAGE_PROVIDER`가 mock일 때만 동작하는 개발 경로. 운영에서 mock이 활성인지는 Vercel 환경변수를 읽지 않아 확인하지 못했다: NOT_MEASURED.
- 대응 계획: 운영 빌드에서 mock 선택 불가 여부 확인, 번호 마스킹.

### F-6 (P2) 소셜 로그인 암묵적(implicit) 흐름의 URL 해시 토큰과 localStorage 세션

- 경로: `app/page.tsx:197` 주변(OAuth 해시 처리 주석에 "암묵적 흐름, 해시 프래그먼트 토큰"이라고 명시), `lib/supabaseClient.ts:39` (세션을 `localStorage` 또는 "로그인 유지 안 함"일 때 `sessionStorage`에 저장).
- 노출 유형: access/refresh 토큰이 URL 해시와 Web Storage에 존재. XSS가 발생하면 탈취 가능.
- 범위: 로그인한 모든 사용자.
- 비고: 인증 세션 저장소는 병렬 세션(#311, #323 등)의 작업 영역이므로 이 배치에서는 권고 수준만 남기고 구현하지 않는다. DOMPurify 업데이트(F-8)와 CSP 도입이 완화책이다.
- 상태: 별도 세션 소관.

### F-7 (P2) 외부 스크립트 SRI 부재, CSP 부재

- 경로: `app/components/MapPreview.tsx`, `app/manager/center-info/MapPicker.tsx`(unpkg Leaflet), `lib/daumPostcode.ts`. 운영 응답 헤더에 CSP, X-Frame-Options, X-Content-Type-Options 없음(HSTS는 있음).
- 노출 유형: 외부 CDN 침해 시 세션 토큰 접근이 가능한 스크립트 실행.
- 대응 계획: DEPENDENCY_SECURITY_REPORT.md 5절 참고.

### F-8 (P1) DOMPurify 업데이트 지연

DEPENDENCY_SECURITY_REPORT.md 3.2절 참고. 토큰이 Web Storage에 있으므로 XSS 방어 계층의 유지가 중요하다.

### F-9 (P3) 결제 복귀 URL 쿼리의 토큰/결제 파라미터

- 경로: `app/api/payments/nicepay/return`, `review-window/*`(`rt` 서명 토큰), `app/checkout/success|fail`(paymentKey 등), `app/login/kakao-callback`, `naver-callback`(`code`, `state`).
- 완화 확인: `next.config.ts`가 `/checkout/success`, `/checkout/fail`에 `Referrer-Policy: no-referrer`를 설정. 오류 보고는 URL의 query/hash를 제거(`errorReporting.ts`).
- 추가 확인: `app/api/payments/nicepay/*` 라우트 응답은 `Referrer-Policy: no-referrer`와 `Cache-Control: no-store`를 설정한다. 잔여: OAuth 콜백 페이지(`kakao-callback`, `naver-callback`)와 Toss 복귀 페이지의 Referrer-Policy는 확인하지 못했다. 서버 접근 로그(Vercel)에 쿼리가 남는지는 NOT_MEASURED.
- URL에 사용자 식별자가 들어가는 화면: `?profile=<id>`(`app/manager/members`, `app/manager/progress/record`, `app/reservation`). UUID로 추정되며 이름/연락처는 아님(코드상 `searchParams.get("profile")` 후 조회). 위험 낮음.

### F-10 (P3) 법인/대표자 정보가 코드와 테스트에 포함

- 경로: `lib/businessInfo.ts`, `app/legal/privacy|refund`, `tests/unit/startupsCompanyVerification.test.ts`.
- 내용: 고객센터 번호, 통신판매업 정보 등. 법적 고지로 공개 의무가 있는 정보라 의도된 공개이며 비밀 아님. 테스트가 대표자 성명, 사업자번호, 주소 문자열을 기대값으로 직접 포함한다는 점만 기록한다(P3, 필요 시 상수 참조로 변경).

## 3. 서버 비밀의 클라이언트 번들 유출 점검

방법: 로컬에서 **더미 카나리 값**(운영 값이 아님)을 서버 환경변수에 주입하고 `npm run build`를 수행한 뒤, 산출물을 검색했다. 빌드 환경은 이 워크트리의 로컬 한정이며 Vercel/운영 환경변수는 읽지 않았다.

| 검사 | `.next/static`(클라이언트 번들) | `.next/server` |
|---|---|---|
| SUPABASE_SERVICE_ROLE_KEY 카나리 | 0 | 0 |
| TOSS_SECRET_KEY / TOSS_BILLING_SECRET_KEY 카나리 | 0 | 0 |
| PAYMENT_RETURN_TOKEN_SECRET 카나리 | 0 | 0 |
| BILLING_CRON_SECRET 카나리 | 0 | 0 |
| NEXT_PUBLIC_* 카나리(대조군, 기대 노출) | 2개 파일 | 13개 파일 |
| JWT 형태, `service_role` 문자열, PEM 헤더, DB URL | 0 | - |
| `sb_secret_` 문자열 | 1개 파일 | - (supabase-js 라이브러리의 키 접두어 검사 코드로 확인, 값 아님) |
| 환경변수명 (FIREBASE_PRIVATE_KEY, VAPID_PRIVATE, ALIGO_PROXY_TOKEN 등) | 0 | - |
| 소스맵(`*.map`) 파일 | 0 | - |

- 서버 전용 변수(`SUPABASE_SERVICE_ROLE_KEY`, `TOSS_*`, `PAYMENT_RETURN_TOKEN_SECRET`, `BILLING_CRON_SECRET`)는 `app/api/*`, `lib/payments/server/*`에서만 참조된다(`process.env.*` 전수 조사). `"use client"` 컴포넌트가 이 모듈들을 import하지 않음이 번들 결과로 확인된다.
- 판정: PASS (로컬 빌드 한정). 운영 Vercel 환경에서 같은 결과임은 운영 배포본 산출물을 조회하지 않았으므로 NOT_MEASURED.

### 3.1 공개 환경변수(NEXT_PUBLIC_*) 목록 점검

코드에서 사용되는 NEXT_PUBLIC 변수: `SUPABASE_URL`, `SUPABASE_ANON_KEY`(공개 설계), `TOSS_CLIENT_KEY`, `TOSS_BILLING_CLIENT_KEY`(토스 클라이언트 키, 공개 설계), `NAVER_CLIENT_ID`, `KAKAO_CLIENT_ID`, `GOOGLE_*_CLIENT_ID`, `PORTONE_STORE_ID`, `VAPID_PUBLIC_KEY`(공개 키), 그리고 기능 플래그(`PG_CHECKOUT_ENABLED`, `PAYMENT_PROVIDER`, `BILLING_ENABLED`, `BANK_TRANSFER_ENABLED`, `ALLOW_MOCK_PAYMENT`, `LAUNCH_*`, `PAYOUTS_ENABLED`, `MESSAGE_PROVIDER` 등).

- 이름 상 비밀이 의심되는 NEXT_PUBLIC 변수는 없음(`*SECRET*`, `*PRIVATE*`, `*SERVICE*` 패턴 0건).
- 주의: `NEXT_PUBLIC_ALLOW_MOCK_PAYMENT`는 운영에서 `true`이면 mock 결제가 가능해진다(`lib/payments/PaymentProviderFactory.ts:33`). 운영 환경변수는 읽지 않았으므로 현재 값은 NOT_MEASURED. 결제 OFF 상태 유지 확인은 사용자(Vercel 대시보드) 확인이 필요하다.
- NICEPAY는 서버 전용이며 활성화에 코드 상수 `NICEPAY_CHECKOUT_ACTIVATED`가 필요하다(환경변수만으로 못 켬). 설계상 양호.

## 4. 위치별 점검 결과

| 위치 | 결과 |
|---|---|
| 서버 로그 | `lib/payments/server/deps.ts:81`, `nicepay/runtime.ts:32`는 구조화 JSON로 `[PG_*]` 이벤트를 남기며 "결제키는 마스킹된 값만"이라고 주석. 필드 전수 확인은 미실시(NOT_MEASURED: 호출부별 `log(...)` 필드 검증은 별도 테스트로 보강 권장). Edge Function 로그(`send-alimtalk` 등)는 `messageId`, 코드 위주이며 전화번호/토큰 출력 없음을 코드로 확인. `delete-account`는 아바타 경로 키를 로그에 출력(사용자 ID 포함 경로, P3) |
| 클라이언트 콘솔 | `console.*` 45건. `nativePush.ts`는 "토큰 값 자체는 절대 로그에 남기지 않음"으로 토큰 미출력 확인. `appleAuth.ts`/`googleAuth.ts`는 `hasIdentityToken: boolean`만 출력(토큰 값 미출력). 예외: F-3, F-5 |
| API 에러 응답 | F-4 |
| URL query/hash | F-6, F-9 |
| localStorage/sessionStorage | 키 사용처 약 15종: Supabase 세션(auth), `REMEMBER_ME_KEY`, 테마, 최근 검색, 알림 설정, `mwhabit_pending_pg_order`(sessionStorage, `orderId`+시각만), 푸시 등록 플래그. 전화번호, 계좌, 결제키는 저장하지 않음(키/값 정의 확인). 세션 토큰은 F-6 |
| QA 목업/테스트 로그 | `tests/` 내 휴대폰 번호 형태는 반복 숫자/연번 패턴(`0000`, `1111`, `2222`, `5678` 등)으로 합성값으로 판단(샘플 마스킹 확인, 개별 값 비기록). 실번호 여부의 전수 수동 검토는 미실시. `tests/unit/startupsCompanyVerification.test.ts`는 공개 사업자 정보. `docs/qa/**` 결과 파일에서 휴대폰 형태 검출은 1건(해시 문자열 부분 일치로 보이는 오탐) |
| 빌드 산출물 | 3절 PASS(로컬 한정) |
| 저장소 SQL/문서 | F-1, F-2. 계좌번호 형태, 청구키(`billingKey`) 실값 검출 0건(코드의 `billing_key` 컬럼명과 테스트용 가짜 키 `TEST_MERCHANT_KEY_NOT_REAL`만 확인) |
| 네이티브 | `google-services.json`은 `android/.gitignore`로 제외되고 추적 안 됨. `.jks`, `.keystore`, `.p8`, `.p12`, `.mobileprovision`, `GoogleService-Info.plist` 추적 파일 0건. `ios/App/App/App.entitlements` 존재(시크릿 아님) |
| 환경 파일 | 추적된 `.env*`는 `.env.local.example`, `.env.test.local.example` 2개뿐이며 값은 플레이스홀더 설명(값 비복사) |

## 5. 시크릿 보관 설계 점검 (읽기 전용)

- pg_cron -> `net.http_post`로 `https://mwhabit.com/api/billing/charge-due` 호출, 시크릿은 `vault.decrypted_secrets`에서 읽어 `x-cron-secret` 헤더로 전달. Vercel `BILLING_CRON_SECRET`과 동일해야 한다(SQL 주석). 교체 시 양쪽 동시 갱신이 필요한 결합이다(EXTERNAL_SERVICE_INVENTORY.md 참고).
- Edge Function 비밀: `FIREBASE_PRIVATE_KEY`, `VAPID_PRIVATE_KEY`, `ALIGO_PROXY_TOKEN`, `KAKAO/NAVER_CLIENT_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`는 `Deno.env`로만 읽음. 코드에 하드코딩 없음.
- `supabase/config.toml`의 `check-signup-email`만 `verify_jwt = false`(주석상 의도된 공개 엔드포인트, `rate-limit RPC` 포함). 다른 함수는 기본값(JWT 필수) 유지.

## 6. 조치 로드맵

| 우선순위 | 조치 | 상태 |
|---|---|---|
| P1 | F-1 이메일 정리 및 이력 처리 방침 결정 | NEED_APPROVAL |
| P1 | F-8 DOMPurify 3.5.2 업데이트 | TODO (별도 PR) |
| P1 | 운영 `NEXT_PUBLIC_ALLOW_MOCK_PAYMENT`, `NEXT_PUBLIC_MESSAGE_PROVIDER` 값 확인 | NEED_APPROVAL (환경변수 조회는 사용자 확인) |
| P2 | F-3 콘솔 오류 마스킹, F-4 API 오류 응답 정리 (A-2 설계와 병행) | TODO (공통 로깅과 충돌 확인 후) |
| P2 | F-7 CSP Report-Only, Leaflet SRI/번들화 | TODO |
| P2 | GitHub secret scanning non-provider patterns 활성화, Dependabot 알림 활성화 | NEED_APPROVAL |
| P3 | F-9 결제/OAuth 복귀 라우트의 Referrer-Policy 점검, Vercel 접근 로그의 쿼리 보존 여부 | NOT_MEASURED |
| P3 | F-10 테스트의 법인 정보 하드코딩 정리 | TODO |

## 7. 한계

- 이 점검은 정규식 기반이며 모든 비밀 유형을 보장하지 않는다. 운영 환경변수, Vercel 로그, Supabase 로그, Storage 객체, DB 행은 조회하지 않았다.
- 시크릿 폐기, 재발급, 환경변수 변경은 실행하지 않았다.
- 점검 시점 이후 병합되는 PR은 포함되지 않는다.
