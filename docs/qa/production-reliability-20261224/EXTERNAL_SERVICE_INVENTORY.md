# EXTERNAL_SERVICE_INVENTORY (Batch E-3)

- 기준일: 2026-12-24, 기준 커밋: origin/main `2e539076`
- 방법: 코드, SQL, 설정 파일의 정적 분석과 공개 URL 헤더 1회 조회(`curl -I https://mwhabit.com`). 운영 대시보드, 환경변수, 로그, 요금제는 조회하지 않았다.
- 표기: "확인됨"은 코드/설정 근거가 있는 것, "NOT_MEASURED"는 대시보드나 계정 접근이 필요해 확인하지 못한 것이다. 자격증명 만료 주기는 대부분 저장소에서 알 수 없으므로 NOT_MEASURED로 둔다.

## 1. 서비스 목록

| # | 서비스 | 역할 (근거) | 장애 시 영향 기능 | 재시도/오류 감지 (코드 근거) | 자격증명/교체 | 대체 경로 |
|---|---|---|---|---|---|---|
| 1 | Supabase (Postgres, Auth, Storage, Realtime, Edge Functions, pg_cron, pg_net, Vault) | 앱 전체의 백엔드. `lib/*.ts`가 직접 호출, RLS가 접근 통제. 프로젝트 ref는 공개 식별자 | 전체 기능(로그인, 예약, 수강권, 알림, 이미지, 정기 청구 스케줄) | 클라이언트는 `supabase-js` 기본 동작. 오류는 `toUserMessage`로 사용자 문구 변환, 렌더 예외는 `errorReporting.ts`가 console sink로만 기록(외부 수집기 미연결). DB 가동 감시/알림 장치는 저장소에 없음 | anon key(공개), service_role(Vercel 서버, Edge Function). 교체 주기 NOT_MEASURED. JWT 서명 키 로테이션 정책 NOT_MEASURED | 없음(단일 장애점). 백업/복구 범위는 A 배치 BACKUP_RECOVERY.md 소관, 요금제 확인 필요 |
| 2 | Vercel | Next.js 호스팅. 정기 청구 등 `app/api/*` 라우트 실행 | 웹/앱(WebView가 `mwhabit.com` 로딩) 전체, 결제 API, 정기 청구 | 배포 실패/런타임 오류 알림은 저장소에서 확인 안 됨. 운영 응답에 `x-vercel-id`, `x-vercel-cache` 확인. `vercel.json` 없음(기본 설정) | Vercel 계정/팀 접근, 환경변수(서버 비밀 다수). 교체 주기 NOT_MEASURED | 이전 배포로 롤백 가능(A 배치 문서 소관). 다른 호스트 대체 경로는 없음 |
| 3 | Cloudflare (DNS/프록시) | 운영 응답에 `server: cloudflare`, `cf-ray`, `cf-cache-status: DYNAMIC`가 확인됨. Vercel 앞단 프록시로 보임(추정) | `mwhabit.com` 접속 전체, SSL 종단 | 감지 장치 없음. HSTS(`max-age=63072000`) 응답 헤더 확인됨 | Cloudflare 계정, DNS 레코드. 인증서 만료 주기 NOT_MEASURED(A-3 점검 스크립트 대상) | 없음 |
| 4 | GitHub (저장소, Actions, PR) | 소스, CI. 저장소는 PUBLIC. 워크플로 5개, `permissions: contents: read` | 배포 파이프라인(Vercel Git 연동 시 배포 트리거 가능, NOT_MEASURED), CI/QA | 테스트 워크플로에 동시성 그룹이 공유되어 장기 작업이 대기열을 막을 수 있음(내부 메모에 기록됨). 워크플로 시크릿은 `TEST_MANAGER_A_*`, `TEST_USER_A_*`만 확인 | PAT/secret 교체 주기 NOT_MEASURED. Dependabot 비활성, secret scanning과 push protection은 활성 | 로컬 클론으로 빌드는 가능하나 CI/배포 연동 대체 경로 없음 |
| 5 | Firebase Cloud Messaging (FCM HTTP v1) | 네이티브 푸시. `send-web-push` Edge Function이 서비스 계정 JWT로 `oauth2.googleapis.com/token` 후 `fcm.googleapis.com/v1/...` 호출 | 앱 푸시 알림(웹푸시와 별개 경로) | `_shared/pushOutcome.ts`가 응답 분류: UNREGISTERED/NOT_FOUND는 토큰 행 삭제, 인증 오류는 설정 오류, 일시 오류는 재시도 대상. 요약 로그는 `delivery_issue`/`config_error` 이벤트로 출력(console). 알림 자체의 외부 감시 없음 | 서비스 계정 키(`FIREBASE_PRIVATE_KEY`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PROJECT_ID`). 교체 주기 NOT_MEASURED. 앱에는 `google-services.json`(추적 제외) 필요 | 인앱 알림(DB)과 웹푸시는 독립. FCM 장애 시 네이티브 푸시만 영향 |
| 6 | Web Push (VAPID, 브라우저 푸시 서비스) | `send-web-push`에서 `npm:web-push@3.6.7` 사용. pg_cron 1분 주기로 Edge Function 호출(`add_web_push.sql`) | 웹 푸시 | 404/410은 구독 삭제, 400/413은 영구 오류, 429/5xx/네트워크는 일시 오류로 분류(`pushOutcome.ts`) | `VAPID_PRIVATE_KEY/PUBLIC_KEY/SUBJECT`. 교체 시 모든 기존 구독이 무효화됨(키 변경 영향 큼) | FCM과 독립 |
| 7 | Aligo(SMS/알림톡) via 자체 프록시 `aligo-proxy.mwhabit.com` (Oracle 호스트로 주석에 기재) | 휴대폰 OTP(`send-phone-otp`), 알림톡(`send-alimtalk`). 프록시는 고정 IP 확보 목적으로 보임(추정) | 휴대폰 인증 기반 가입/본인확인, 알림톡 발송 | 프록시 URL/토큰 미설정 시 "프록시가 아직 연동되지 않았어요" 오류로 중단. 알림톡 오류는 `dispatch_error` 로그와 메시지 상태 저장. OTP는 레이트리밋 RPC 포함. 프록시 가동 감시 없음(NOT_MEASURED) | `ALIGO_PROXY_TOKEN`, Aligo 계정 키(프록시 측). 교체 주기 NOT_MEASURED. 이 프록시 서버는 별도 호스트이므로 이 저장소 밖의 운영 대상 | 프록시 장애 시 대체 벤더 없음. 유료 알림톡은 현재 OFF 방침 |
| 8 | Kakao 로그인 (`kauth.kakao.com`, `kapi.kakao.com`) | `kakao-login` Edge Function이 코드 교환 후 Supabase 세션 발급 | 카카오 로그인 | 오류는 `{error: 세션 발급 실패...}` 응답(F-4), 재시도 없음 | `KAKAO_CLIENT_ID/SECRET`. 앱 내 `NEXT_PUBLIC_KAKAO_CLIENT_ID`. 교체 주기 NOT_MEASURED | 이메일, Google, Apple 로그인 |
| 9 | Naver 로그인 (`nid.naver.com`, `openapi.naver.com`) | `naver-login` Edge Function | 네이버 로그인 | 위와 동일 | `NAVER_CLIENT_ID/SECRET` | 다른 로그인 수단 |
| 10 | Google 로그인 (Android Credential Manager, iOS), `accounts.google.com` | 네이티브 ID 토큰을 `signInWithIdToken`으로 교환 | Google 로그인 | 클라이언트 `console.error`만 | OAuth 클라이언트 ID(공개). 서비스 설정 NOT_MEASURED | 다른 로그인 수단 |
| 11 | Apple 로그인 (`appleid.apple.com`) | iOS 네이티브 `signInWithIdToken` | Apple 로그인(iOS) | 클라이언트 콘솔 로그 | 서비스 ID/키 만료 주기(Apple 키) NOT_MEASURED | 다른 로그인 수단 |
| 12 | Toss Payments (`api.tosspayments.com`, `js.tosspayments.com`) | 결제 승인/취소, 정기 청구(`app/api/billing/*`, `app/api/payments/*`) | 결제, 환불, 센터 구독 정기 청구 | 정기 청구 실패는 `retry_count`와 `past_due`로 다음 날 재시도(최대 7회), 영구 실패 코드는 즉시 `payment_failed`(`charge-due/route.ts`). 결제 로그는 `[PG_*]` 구조화 로그. 서버 호출 타임아웃은 Toss 경로에서 별도 확인 못함 | `TOSS_SECRET_KEY`, `TOSS_BILLING_SECRET_KEY`, `BILLING_CRON_SECRET`, `PAYMENT_RETURN_TOKEN_SECRET`. 교체 주기 NOT_MEASURED. 결제 기능은 현재 OFF 방침 | 결제 OFF 시 직접결제 흐름만. 대체 PG 없음 |
| 13 | NICEPAY (`*.nicepay.co.kr`) | 대체 PG. 코드 상수와 환경변수 이중 조건으로 비활성(`config.ts`). `allowNavigation`에는 결제창 호스트만 정확히 허용 | 활성화 전에는 영향 없음 | `TIMEOUT_MS=30_000` abort, 허용 호스트 화이트리스트(`NICEPAY_ALLOWED_API_HOSTS`). 현재 Draft PR #254/#260/#263 영역이라 이 배치는 변경 금지 | `NICEPAY_*` 서버 변수. 미설정 상태 | 비활성이 기본 |
| 14 | PortOne | `NEXT_PUBLIC_PORTONE_STORE_ID` 변수만 존재 | 확인되지 않음(실사용 코드 경로 미확인) | NOT_MEASURED | 확인 불가 | - |
| 15 | OpenStreetMap Nominatim (`nominatim.openstreetmap.org`) | 센터 위치 주소/좌표 변환(`lib/geocoding.ts`, 클라이언트에서 직접 호출) | 관리자 센터 위치 설정 화면 | 키 없음. 무료 공용 서비스라 사용 정책(요청 빈도 제한, 식별 헤더)과 가용성 보장이 없음. 재시도/캐시 없음(코드 확인 범위) | 키 없음 | Daum 우편번호로 주소 입력은 가능(좌표 없이) |
| 16 | unpkg CDN (Leaflet 1.9.4) | 지도 미리보기(`MapPreview`, `MapPicker`)를 런타임에 외부 로드 | 센터 지도 표시 | 로드 실패 처리 확인 안 됨. SRI 없음 | 해당 없음 | 없음. 번들 포함 권장(E-1 참고) |
| 17 | Kakao 우편번호(`t1.daumcdn.net`, `postcode.map.daum.net`) | 주소 검색(`lib/daumPostcode.ts`) | 회원가입/주소 입력 | 스크립트 로드 실패 시 동작 NOT_MEASURED | 해당 없음 | 수동 입력 여부 NOT_MEASURED |
| 18 | 지도 링크(Google Maps, Kakao Map, Naver Map) | 딥링크로만 사용(`https://www.google.com/maps/...`, `map.kakao.com`, `map.naver.com`) | 길찾기 링크 | 외부 이동이므로 장애가 앱 기능에 영향 없음 | 해당 없음 | - |
| 19 | App Store / Google Play, Apple Push(APNs via FCM) | 앱 배포와 푸시 전달. 출시/심사 작업은 이번 스프린트 범위 외 | 앱 설치/업데이트, iOS 푸시 | NOT_MEASURED | Apple 개발자 인증서, 푸시 키, Play 서명 키 만료 NOT_MEASURED | - |
| 20 | 이메일 발송 (Supabase Auth 이메일) | 가입 확인, 비밀번호 재설정 등. 별도 SMTP 공급자 코드는 저장소에 없음(`smtp`, `resend`, `sendgrid` 검색 0건) | 이메일 인증/재설정 | Supabase 기본 메일러 사용 여부, 일일 발송 한도, 커스텀 SMTP 설정은 NOT_MEASURED | Supabase 대시보드 설정 | 없음 |
| 21 | ntfy / 외부 모니터링(Sentry, Datadog 등) | 저장소에서 사용 흔적 없음(검색 0건). `errorReporting.ts`에 "향후 Sentry 등 연결 지점" 주석 | 해당 없음 | 운영 오류의 외부 수집/알림 없음 | - | - |

## 2. 연결 구조(요약)

1. 사용자 -> Cloudflare -> Vercel(Next.js, `app/api/*`) -> Supabase(PostgREST/RPC, service_role은 서버만).
2. Supabase pg_cron -> `pg_net.http_post` -> (a) Edge Function(`send-web-push` 1분 주기, `dispatch-autocancel`, 알림 스케줄러), (b) Vercel `/api/billing/charge-due`(매일 01:00 UTC, `x-cron-secret`은 Vault에서 조회).
3. Edge Function -> FCM, Web Push 서비스, Aligo 프록시, Kakao/Naver API.
4. 모바일 앱(Capacitor)은 `server.url=https://mwhabit.com`을 WebView로 로딩. 웹 배포가 곧 앱 반영이며 네이티브 번들은 플러그인(푸시, 로그인)과 `allowNavigation`만 포함.

## 3. 공통 위험과 근거

| 위험 | 근거 | 영향 |
|---|---|---|
| 모든 외부 호출의 장애 감시, 알림 채널이 없음 | `errorReporting.ts`는 console sink만, 모니터링 SDK/설정 없음, 알림 서비스 사용 흔적 0건 | 장애를 사용자 신고로만 인지 |
| 스케줄러(pg_cron) 실패 감지 부재 | cron 등록 SQL은 있으나 실패 알림 없음. 최근 성공 시각 점검은 A-3 스크립트 소관 | 알림/자동취소/정기 청구가 조용히 멈출 수 있음 |
| 시크릿 짝 결합 | `BILLING_CRON_SECRET`(Vercel) = Vault `billing_cron_secret`. VAPID 키 교체 시 구독 전체 무효화 | 교체 시 순서/동시성 실수로 장애 |
| 비공식/무료 서비스 의존 | Nominatim(클라이언트 직접 호출), unpkg(SRI 없음) | 가용성/정책 위반/공급망 위험 |
| 단일 공급자 | 이메일, 알림톡(Aligo+자체 프록시), DB 모두 대체 없음 | 장애 시 해당 기능 중단 |
| 자체 프록시 서버(aligo-proxy) 운영 부담 | 저장소 외부 호스트(Oracle로 주석에 기재), 패치/가동 감시 NOT_MEASURED | OS/보안 패치 누락 가능 |

## 4. 개선 제안 (우선순위)

P1
1. 외부 의존 가동 감시: A-3 상태 점검 스크립트 후보에 Aligo 프록시 헬스(읽기 전용 GET), `mwhabit.com`, Supabase REST 헬스를 포함하도록 협의. 신규 유료 모니터링 도입은 승인 필요(NEED_APPROVAL).
2. pg_cron 최근 성공 시각 점검과 알림(`cron.job_run_details` 읽기 전용 쿼리). 실행은 승인된 읽기 전용 접근으로만.
3. 시크릿 교체 런북: 서비스별 교체 순서와 영향(VAPID 구독 무효화, `billing_cron_secret` 쌍, FCM 서비스 계정, Aligo 프록시 토큰)을 INCIDENT_RUNBOOK와 연결해 문서화. 실제 교체는 NEED_APPROVAL.

P2
4. Nominatim 직접 호출을 서버 프록시 + 캐시 + 식별 User-Agent로 전환하거나 Kakao 지도 API로 대체 검토(정책 준수).
5. Leaflet 번들 포함(unpkg 제거)과 CSP Report-Only 도입.
6. 이메일: Supabase 기본 메일러의 한도와 커스텀 SMTP 사용 여부 확인(사용자 대시보드 확인 필요).
7. 알림 외부 장애 요약: `delivery_issue` 이벤트를 운영자 알림으로 연결(유료 서비스 없이 Supabase Edge 로그 조회 절차 문서화부터).
8. Toss 서버 호출에 명시적 타임아웃/재시도 정책 점검(NICEPAY는 30초 abort 있음). 결제 OFF 상태이므로 코드 변경은 승인 후.

P3
9. PortOne 변수 사용 여부 확인 및 미사용 시 정리.
10. 자격증명 만료 일정 표(Apple 키, FCM 서비스 계정, Play/App Store 인증서, 도메인 갱신일)를 사용자가 채워 넣는 템플릿으로 추가.
11. Aligo 프록시 서버의 패치/백업/대체 후보 문서화.

## 5. 미측정(NOT_MEASURED) 목록

- 모든 서비스의 요금제, 사용량 한도, 자격증명 만료일과 교체 주기.
- Vercel 알림/배포 보호 설정, Cloudflare 설정(WAF, 캐시 규칙), 도메인 만료일과 인증서 만료일(A 배치 소관).
- Supabase 백업(PITR 포함) 요금제 및 보존 기간, Auth 이메일 설정.
- Aligo 프록시 서버의 상태와 패치 수준.
- PortOne 사용 여부.
