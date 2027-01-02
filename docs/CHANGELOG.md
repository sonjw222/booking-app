# CHANGELOG

## 2027-01-02 (Phase 3) — #323 delete-account fail-closed·마지막 플랫폼 관리자 보호·실스택 검증(W1~W4)
- Edge: `ok:true` 외 모두 탈퇴 중단(미설치 503·형식불명 500·마지막오너/관리자 409). SQL-3: 마지막 활성 플랫폼 관리자 거절. 일회용 CI 스택에만 #323 SQL 적용 단계 추가(운영 미적용). 실 GoTrue+PostgREST+Edge 통합 테스트 W1~W4(동시 오너 탈퇴 포함).

## 2027-01-02 — #323 보강: 탈퇴 JWT 우회 발견 + SQL-2(deactivated_at 불변 트리거)·SQL-3(권한 회수/마지막 오너 차단)·Edge 코드 (미적용·미배포, Draft)
- S2 baseline 실제 RLS 로 "#323 단독은 deactivated_at 되돌리기로 우회 가능" 재현. 신규 SQL 2종(각 precheck/fix/verify/rollback)과 delete-account 권한 회수 단계(배포 별도 승인). 테스트 9+4개. 운영 SQL·배포 없음.

## 2027-01-02 — #323 SQL 안전장치 보강 (`security/withdrawn-account-jwt-20261224`, 문서·테스트·미적용 SQL 초안만 — 운영 DB 변경 없음, Draft)
- my_account_id 차단 초안: 운영 본문 해시 드리프트 가드, 적용+사후 검증 단일 트랜잭션(어긋나면 전체 롤백), 소유자·ACL·search_path 보존 검증, 운영 원본(CRLF) 해시 복원 롤백. 테스트 11개(드리프트·원자성·롤백 포함), 운영 동기화 baseline 위 실제 RLS 확인.
## 2027-01-02 — 스키마 재현성 S2: CI 격리 baseline 을 운영 카탈로그로 동기화 (`feat/schema-sync-s2-20270102`, 격리 마이그레이션·테스트·문서 — 운영 DB 변경 없음, Draft)
- `isolated-supabase/supabase/migrations/2027010200000{1..5}_sync_*.sql`: 운영 대비 차이 669건(테이블 12·컬럼 106·함수 127·정책 38·GRANT 267 등)을 의존성 순서로 멱등 반영 → PGlite 기준 잔여 6건(확장, 환경 고유). 기존 baseline 4개 파일은 수정하지 않음. 생성기 `scripts/isolated/sync/`, 회귀 `tests/sql/isolated-baseline-sync.test.mjs`(11). 보고서 `docs/qa/schema-sync-s2-20270102/REPORT.md`.
## 2027-01-02 — Controlled Production Integration 스프린트 결과 문서 (`CONTROLLED_INTEGRATION_20270102.md`)
- 운영 읽기 전용 조사 요약, 정정 3건, 권장 병합 순서, #323 적용 조건, 백업 체크리스트, 실센터 도입 차단 사항. 코드·SQL 변경 없음.

## 2027-01-02 — Production Readiness 스프린트 상태 문서 (`docs/qa/production-readiness-20270102/STATUS_20270102.md`)
- PR/이슈 실제 상태, #323 정렬 결과, 백업 재조회(운영 ref 명시, 읽기 전용) 해석, G 항목 상태를 기록. 코드·SQL 변경 없음.
## 2027-01-02 — 수업 상세 칩 테스트 기대값을 2026-11-09 표시 정책에 맞춤 (테스트만)
- mock UI 3개 스펙이 '하타 10회권'을 기대했으나 `lib/passNameDisplay.ts`(2026-11-09, 횟수 표기 합침·개월 유지)가 의도한 표시는 '하타'/'기간제 1개월'. 기대값을 정책대로 정정하고(10회권 미노출까지 단언) 정책 단위 테스트 4건 추가. 제품 코드 변경 없음.
## 2027-01-02 — 공지·답글·센터 소개 HTML 읽기 시점 정화 (저장된 XSS 방어 심층화)
- 저장 시점에만 sanitize 되던 공지 본문/후기 답글/센터 소개 블록을 읽기 시점에도 `sanitizeRichText` 로 정화. 테스트 5건. 상세 `docs/qa/production-readiness-20270102/READ_TIME_SANITIZE.md`.
## 2027-01-02 — Docker 보호 가드를 QA 스크립트에 연결 (#348)
- `dockerSafeStack.mjs` 추가, `tests/rls-real/run.sh`·`tests/ui-real/run.sh`·`tests/real-concurrency/lib.mjs` 의 고정 이름 `docker rm -f` 를 소유 입증 삭제로 교체, 가드의 network rm 무검사 통과 수정. 테스트 34건.

## 2027-01-02 — Docker/Colima 자원 보호 가드 + 사고 기록 (`fix/docker-resource-guard-20270102`, 스크립트·문서만 — 앱·SQL·호스트 변경 없음, Draft)
- 2026-12-28 anonymous 볼륨 7개가 소유 미입증 상태로 삭제된 사고를 읽기 전용으로 조사(`docs/qa/production-readiness-20270102/COLIMA_VOLUME_INCIDENT.md`). 영향 없음으로 단정하지 않음.
- `scripts/qa/dockerResourceGuard.mjs`(+테스트 22개): prune·`compose down -v`·`colima delete` 무조건 거부, 삭제는 세션 manifest + 라벨 일치 자원만. CLAUDE.md 14번 규칙 추가. 기존 헬퍼 적용은 TODO.

## 2026-12-24 — 접근성: `<main>` landmark 보강 (`a11y/main-landmark-20261224`, 앱 코드 — SQL·데이터 변경 없음, Draft·운영 미반영)
- 28개 페이지 루트 `div.app-shell` → `main.app-shell`(클래스 동일)로 main landmark 가 없던 라우트 26개에 추가(80개 라우트 중 main 1개: 44→70, 중복 0). 입력 8곳 aria-label 추가. 시각 회귀 없음(48쌍 스크린샷, 차이는 목 타임스탬프뿐). #311/#263/#254 소유 파일(login, products, legal)은 제외(BLOCKED). 상세·우선순위 목록: `docs/qa/performance-patch-20261223/A11Y_REPORT.md`.

## 2026-12-24 — 홈 CLS 개선 (PERF-010, `perf/cls-home-category-head-20261224`, 앱 코드(홈 page.tsx + CSS 2줄)만 — SQL·데이터 변경 없음, Draft·운영 미반영)
- 원인(측정): ① 종목 도착 후 "전체 종목" 토글(44px)이 생겨 종목 헤더 +18px ② `.header-icons` min-height 40px 인데 로그인 링크·알림 버튼은 44px 라 상태 확정 후 +4px. 토글이 없는 모든 상태에 같은 크기의 aria-hidden 자리를 유지하고 헤더 아이콘 영역을 44px 로 선확보. mock 측정: 모바일 회원 9개 CLS 0.309→0.0187, 비로그인 0. 768px 이상은 부분 개선(9개 0.46→0.27)·종목 수 변화에 따른 그리드 높이 이동은 미해결, 종목 1개·실기기·Lighthouse 는 NOT MEASURED. 상세: `docs/qa/performance-patch-20261223/CLS_REPORT.md`.

## 2026-12-23 — 성능·UX 감사 Phase 1 (`audit/performance-ux-20261223`, 기준 `c88ad932`, 문서·측정 스크립트만 — 앱 코드·SQL 변경 없음, 운영 미반영)
- `docs/qa/performance-ux-audit-20261223/` 에 감사 보고(REPORT/FINDINGS/METHODOLOGY)·기준선 CSV·번들/메모리/이동 경로 측정·스크린샷·재현 스크립트(`experiments/`) 추가. 목(mock) Supabase·production 빌드 기준, 실기기·실DB 지연·INP 는 NOT MEASURED/BLOCKED. 로드맵: `docs/PERF_UX_ROADMAP_20261223.md`.

## 2026-12-23 — 출시 전 안정화 Sprint (인증·DB 보안·재조사, 기준 `c88ad932`, 운영 SQL 미적용)
- 병합: #307(F1 매니저 홈 매출 RPC 게이트, 앱 변경만 반영), #308(운영 SQL↔Git 동기화 문서), #309(F2 알림톡 쓰기 정책 SQL 초안), #310(F3 청구키 컬럼 접근 SQL 초안). **F1·F2·F3 SQL 은 운영 미적용**(2026-12-23 읽기 전용 확인).
- 병합: #312(B1 14개 search_path 고정·B2 12개 anon 실행 회수·B3 anon/authenticated 권한 회수 SQL 초안 — F1 소유 함수 제외로 순서 무관, 운영 미적용), #313(가입·비밀번호 재설정·온보딩 취소 로그아웃 결과 확인 + 비밀번호 재설정 확정 화면 보완, Production 배포 `d60a403f`), #314(이 PR — #274·#292 재조사, 정책 후속 설계 5건, KST 시계 고정 PoC 테스트 추가).
- Draft: #311(Issue #296 PR-2b 세션 저장소 어댑터 후보 — 정책 변경·실기기 QA·승인 전 병합 금지).
- 유지: 카드결제 OFF, 계좌이체 서버·화면 스위치 OFF(입금계좌 0·계좌이체 주문 0 재확인), 일반 관리자 카드 구독·유료 알림톡 UI 숨김. Issue #296·#274·#292 OPEN.

## 2026-12-11 — 로그인·로그아웃 저장소 예외 처리 PR-2a (Issue #296, `fix/auth-storage-login-logout-errors-20261211`, 기준 `88e696aa`, 운영 미반영 — PR 단계)
- 결함(기존): 저장소 쓰기가 막힌 환경에서 서버 인증이 성공해도 `signInWithPassword` 가 예외를 던져 로그인 버튼이 영구 고착, `logout()` 은 `removeItem` 실패 예외가 화면으로 새고 안내 없음·중복 클릭 시 서버 요청 2회. 수정: `handleLogin` try/catch + 저장 실패 안내 + 성공 응답 후 세션 확인(서버 인증 성공 ≠ 앱 로그인 성공), `logout()` 은 푸시 토큰 해제 → signOut 순서 유지·로컬 세션이 실제로 남으면 이동하지 않고 실패 안내/재시도(서버 오류로 로컬 세션이 지워졌으면 이동)·중복 호출 합류, `mypage/info` 로그아웃 경로 통일. 어댑터·세션 저장 위치·remember-me·OAuth·복귀 경로 불변, 메모리 폴백 없음.
- 검증: `tests/qa/managerFetch/authLoginLogout296b.mjs` 수정 전후 23개 관찰(성공 응답+쓰기 차단 4조합 고착→안내, 로그아웃 removeItem 실패 uncaught→토스트·재시도 성공, 중복 클릭 2→1), 단위 8+2건, Vitest 3,392, Integration 328, tsc 0, ESLint 104E/27W(Hook 29). PR-2b 사전 위험·다른 인증 진입점 후보는 `docs/qa/auth-login-logout-errors-20261211/REPORT.md`. SQL·RLS·결제 변경 없음.
- 보완(리뷰): `hasLocalSession()` 이 `getSession()` 의 오류 반환(session null + error)을 "확인 못 함"으로 보고 로그아웃 완료로 단정하지 않게, 로그인 성공 후 세션 확인도 `error` 를 무시하지 않게 수정. 단위 테스트 +6건.

## 2026-12-11 — 1차 출시 결제·알림톡 기능 노출 제한 (`feat/launch-payment-feature-visibility-20261211`, 기준 `88e696aa`, Draft PR — 계좌이체 BLOCKED, 운영 미반영)
- 일반 센터 관리자에게 유료 알림톡(메뉴·보내기·템플릿·자동발송 규칙·회원 발송 버튼)과 플랫폼 구독 카드 UI 를 숨김(`lib/launchPolicy.ts` 단일 스위치, 플랫폼 관리자 예외, 권한 확인 중 숨김, 직접 URL 게이트 `LaunchFeatureGate`). NICEPAY 공식 심사 화면·서버 결제/발송·자동 알림·기존 구현 파일 무변경. 재활성화는 환경변수 2개. 회원 결제수단은 PG OFF 에서 직접결제만(기존 정책)으로 단위 테스트 고정.
- 계좌이체는 오프라인 입금 기능 부재(기존 transfer 는 PG 항목)로 BLOCKED — 센터 입금계좌 저장 SQL 별도 승인 필요, 최소 구현안은 `docs/qa/launch-payment-feature-visibility-20261211/REPORT.md` §3. 수정 전후 브라우저 QA 22개 관찰, Vitest 3,393. SQL·RLS·결제 변경 없음.
- 보완(리뷰): 플랫폼 관리자 판정을 계정별 확인기(`lib/platformAdminCheck.ts`, 인증 상태 변경 시 무효화·늦은 응답 폐기·fail-closed)로 교체하고, 플랫폼 구독 카드 UI 는 전역 billingEnabled/심사 override 와 무관하게 정책으로 가림. 스태프·계정 전환·지연·실패 QA 추가.
- 보완 2: `/manager/subscription` 의 결제 후속 처리(`billing=success`→`confirmCenterBilling`)와 구독 정보 읽기를 권한 확인이 끝나고 카드 UI 가 보이는 사용자에게만 시작. 서버 권한 읽기 전용 조사(plan 변경·구독 취소 RPC 서버 게이트 없음 — 별도 승인 필요).

## 2026-12-10 — 일반 로그인 저장소 오류 개선 PR-1 (Issue #296, `fix/auth-storage-remember-return-20261210`, 기준 `287f15fc`, 운영 미반영 — PR 단계)
- 결함(기존): `handleLogin` 의 `localStorage.setItem(REMEMBER_ME_KEY)` 가 보호 없이 `signInWithPassword` 앞에서 실행돼 쓰기 차단 환경에서 인증 요청 0회·버튼 "처리 중..." 고착, `stashPostLoginNext` 의 sessionStorage 쓰기 예외로 `/login?next=…` 화면 크래시. 수정: remember-me 저장(`saveRememberMe`, 일반·소셜 버튼 공통)과 `postLoginReturn` 저장·조회·삭제를 try/catch — 저장 실패해도 로그인 요청 진행, 복귀 경로는 없으면 홈. `sanitizeNextPath`·OAuth state 저장/검증(카카오·네이버 fail-closed)·Supabase 어댑터 불변.
- 검증: `tests/qa/managerFetch/authStorage296.mjs`(수정 전후 41개 관찰: 쓰기 차단 token 0→1·고착 해소·크래시 해소, OAuth callback 거부 유지), 신규 단위 5건, Vitest 3,377, Integration 328, tsc 0, ESLint 104E/27W 유지. PR-2 로 이관: 어댑터(localStorage.getItem 차단 시 로그인 화면 크래시, 쓰기 차단 시 세션 미저장). 상세 `docs/qa/auth-storage-remember-return-20261210/REPORT.md`. SQL·RLS·결제 변경 없음.
- 추가 수정(2026-12-11, 병합 전 리뷰): `consumePostLoginNext` — removeItem 실패 시 읽은 경로를 반환하지 않고 null, 새 경로 setItem 실패 시 저장소에 남은 이전 경로(예 `/mypage`)를 재사용하지 않도록 `stashFailed` 표시 + 이전 값 삭제 시도(삭제도 실패해도 null). 단위 테스트 5→9건, 정상 복귀·허용 경로 검증 불변.

## 2026-12-09 — 테마 설정 저장 실패 처리 (Issue #294, `fix/theme-storage-write-failure-20261209`, 기준 `50a1a76e`, 운영 미반영 — PR 단계)
- 결함(기존): `app/settings/theme/page.tsx` `choose()` 의 `localStorage.setItem` 이 try/catch 없이 호출돼 저장소 쓰기가 막힌 환경(사생활 모드·용량 초과·정책 차단)에서 클릭마다 uncaught 예외 발생(선택은 세션 내 반영되나 콘솔 오류·미저장). 수정: `setItem` 을 try/catch 로 보호(알림 설정 `toggle` 과 같은 방식) — 선택은 세션 내 적용, 저장 실패 시 새로고침 뒤 기존 저장값/기본값으로 복원, 저장 가능한 환경은 기존과 동일. 새 UI·토스트 없음, 디자인·다크 모드 기능·네이티브 테마 동작 불변.
- 검증: `tests/qa/managerFetch/themeStorage294.mjs` 수정 전 6/5 FAIL → 수정 후 11/11(쓰기만/읽기·쓰기 차단 × Quota/Security 클릭 예외 3 → 0, 선택·새로고침 복원 값 동일, 하이드레이션 오류 0), Batch 5B 회귀 22/22, Vitest 3,372, Integration 328/328, tsc 0, ESLint 104 E/27 W 유지. 다른 `setItem` 호출부 점검: 보호되지 않은 곳은 모두 로그인·OAuth 경로(remember-me·네이버/카카오 state·next 저장)라 범위 밖(보고만). 미사용 Docker 이미지 3개 정리(볼륨·컨테이너 보존). 상세 `docs/qa/theme-storage-write-failure-20261209/REPORT.md`. SQL·RLS·결제·로그인 변경 없음.

## 2026-12-09 — 설정 화면·운영자 후기 신고 조회 정리 (Issue #274 Batch 5B, `refactor/react-hooks-settings-admin-batch5b-20261209`, 기준 `9bf7e33d`, 운영 미반영 — PR 단계)
- `react-hooks/set-state-in-effect` **33 → 29**(4건 해결), ESLint 에러 108 → **104**, 경고 27 유지, 신규 0. 대상: `app/settings/notifications`(저장 알림 설정 복원 → 마운트 직후 마이크로태스크, 홈·검색과 같은 방식), `app/settings/theme`(저장 테마 복원 동일 + 저장소 접근 실패 시 기본값 폴백, 시스템 다크 여부는 `useSyncExternalStore`), `app/admin/reviews`(탭 변경 조회 → `useLatestRequest` + `useResetOnChange([status])`, 두 effect 를 하나로 합치고 기존 `eslint-disable` 2개 제거). 로그인(`app/login`) 2건은 **분석만**(`docs/qa/react-hooks-settings-admin-batch5b-20261209/LOGIN_ANALYSIS.md`, 코드 미변경).
- 기존 결함 해소: ① 운영자 후기 신고에서 늦게 온 이전 탭 응답이 마지막 선택 탭 목록을 덮던 문제(수정 전 main 재현) ② 저장소 접근 실패 시 테마 설정 화면 크래시. 다크 모드·테마 기능·디자인·접근 권한(운영자 확인)·요청 수 변경 없음.
- 검증: 별도 Colima VM·프로젝트·포트에서 `tests/qa/managerFetch/settingsAdminBatch5b.mjs` 수정 전 21/22 → 수정 후 22/22(하이드레이션 오류 0, 요청 수 동일), 회귀(Part A·B, Batch 1~5A, sheetCheckout 41/41, NICEPAY 27/27 등) 동일, Vitest 3,372, Integration 328/328. 상세 `docs/qa/react-hooks-settings-admin-batch5b-20261209/REPORT.md`. SQL·RLS·결제·로그인 변경 없음.

## 2026-12-08 — 공개 화면 3곳 마운트 조회·복원 정리 (Issue #274 Batch 5A, `refactor/react-hooks-public-pages-batch5a-20261207`, 기준 `f4558598`, PR #291 병합 `9bf7e33d` → Production `dpl_6TcmuF2YuwjCLYWDn2p54n2feiee` READY, Issue #274 OPEN 유지)
- `react-hooks/set-state-in-effect` **36 → 33**(3건 해결), ESLint 에러 111 → **108**, 경고 27 유지, 신규 0. 대상: `app/page.tsx`(홈 캐시 복원 → 마운트 때 한 번 읽는 lazy 초기 state, 서버/첫 하이드레이션 렌더는 항상 빈 캐시라 일치, effect 는 캐시와 무관하게 항상 새로 조회), `app/search/page.tsx`(최근 검색어 localStorage 복원 → 같은 파일의 기존 방식인 마운트 직후 마이크로태스크, 서버/첫 렌더는 빈 목록이고 마운트 뒤 채워지는 동작 동일), `app/center/[id]/page.tsx`(센터 상세 조회 → `useLatestRequest` 로 최신 요청만 반영 + `useResetOnChange([centerId])` 로 센터 변경 시 첫 진입 상태로 초기화; 조회 순서·필수/선택 실패 정책 불변). **center/[id] 의 `?buy=1` 구매 시트 자동 열기(1건)는 분석만 하고 보류**(구조 변경 위험 — 별도 Batch).
- 테스트: `tests/unit/homePage.reentryCache.test.ts` 의 구현 문자열 단언 1케이스를 같은 의도(TTL 이내 캐시를 먼저 보여주고 항상 새로 조회)의 새 구조 단언 2케이스로 갱신(삭제·skip 없음).
- 검증: 별도 Colima VM·프로젝트 ID·포트(#289 자정 검증과 완전 분리)에서 `tests/qa/managerFetch/publicPagesBatch5a.mjs` 수정 전·후 25/25(프레임·요청 수 동일, 하이드레이션 오류 0), 회귀(Part A·B, Batch 1~4B, sheetCheckout 41/41, NICEPAY 27/27 등) 동일, Integration 328/328. 상세 `docs/qa/react-hooks-public-pages-batch5a-20261207/REPORT.md`. SQL·RLS·결제 변경 없음.

## 2026-12-07 — Integration `manager-set-attendance` memberships fixture 순서 의존 수정 (Issue #289, `fix/integration-membership-fixture-order-20261207`, 기준 `f4558598`, PR #290 병합 `3816a44e` → Production `dpl_4A8QrgBW3vPVzb9ox4ss5ihssEdy` READY, Issue #289 CLOSED; 날짜 경계 간헐 실패는 Issue #292 OPEN)
- 결함(테스트 fixture, 앱 RLS 결함 아님): `tests/integration/manager-set-attendance-membership-integrity.test.ts` 가 회원(userB) 세션으로 `createTestMembership` 을 호출 — 회원에게는 `memberships` INSERT RLS 가 없어, 다른 파일이 같은 "통합테스트 수강권" 행을 미리 만들어 둔 경우에만 통과하고 새 DB 단독 실행은 `new row violates row-level security policy for table "memberships"` 로 10건 실패. 전수 추적 결과(108회 호출 중) **회원 세션에서 이 헬퍼를 부르는 파일은 이 파일 하나**(나머지 20개 파일은 매니저 세션).
- 수정(테스트 전용): `createTestMembership` 에 `fixtureAdmin` 옵션 추가(기본 false = 기존 동작 그대로, 매니저 세션 호출부 영향 없음) — true 면 찾기·만들기를 fixture admin(service_role)으로 수행, 반환값에 `created` 추가. 이 파일만 `fixtureAdmin:true` 로 직접 준비하고 **이 파일이 새로 만든 수강권 행만 id 로 추적해 afterAll 에서 정리**(다른 파일이 만든 공유 행 보존). 만료일 계산을 `tests/helpers/fixtureDates.ts`(`testMembershipExpiryDate`, 동작 동일)로 분리하고 고정 시각 단위 테스트(`tests/unit/integrationFixtureDates.test.ts`, KST 오후·23:59·00:01·UTC/KST 날짜 상이·월말·연말·윤년) 추가. 앱 코드·SQL·RLS·결제 변경 없음.
- 검증: 수정 전 main 새 DB 단독 실행 10건 실패 재현 → 수정 후 단독 11/11 ×3(같은 DB 연속), 전체 Integration 52 files/328 passed(기본·셔플 시드 1·2·3·7), 단독 후 전체 328, 누수 0(수강권·수업·예약 행 수 불변), Vitest 3,371, tsc 0, ESLint 111 E/27 W 유지·`set-state-in-effect` 36, build PASS. 자정(KST) 전후 실제 시계 검증과 순서 의존 vs 날짜 경계 분리 결과는 QA 보고서 `docs/qa/integration-membership-fixture-order-20261207/REPORT.md`. 관련 #279(다른 파일), 이전 Batch 4B 조사 기록(Issue #289 등록 완료).

## 2026-12-07 — 마이페이지·구매내역 마운트 fetch 5건 정리 (Issue #274 Batch 4B, `refactor/react-hooks-mypage-fetch-batch4b-20261207`, 기준 `b8cad441`, PR #288 병합 `f4558598` → Production `dpl_GraYCPUYHaFsZqaSNy6Rk7mrJHPd` READY)
- `react-hooks/set-state-in-effect` **41 → 36**(5건 해결), ESLint 에러 116 → **111**, 경고 27 유지, 신규 0. 대상: `mypage/page`·`mypage/calendar`·`mypage/coupons`·`mypage/points`·`purchases`.
- Batch 3·4A 의 `useLatestRequest` 재사용: 조회 함수를 Promise 체인으로 두고 최신 요청일 때만 상태 반영, 언마운트 시 늦은 응답 무시, 첫 진입은 초기 상태(loading=true)에서 바로 조회. 수동 재조회(다시 시도·환불/주문취소 직후)는 `load` 래퍼로 유지. 마이페이지의 앱 복귀 재조회(PERF-013)는 `fetchData({ background: true })`(조용히 교체) — 겹침 시 최근 요청 완료 기준으로 로딩 표시를 내림. 환불·취소·주문 상태 변경 로직, 쿠폰·포인트·구매내역 응답 의미·계산·UI 변경 없음.
- 검증: 격리 브라우저 QA `tests/qa/managerFetch/mypageBatch4b.mjs` 수정 전·후 40/40(프레임 시퀀스·요청 수 동일, 계정 A→B 전환 시 A 데이터 노출 0프레임 — 이전 계정 요청 2초 지연 포함), 회귀(Part A·B, Batch 1~4A, NICEPAY 27/27, sheetCheckout 41/41 등) 동일, Integration 328/328(16:53 KST). Integration 자정 시각 의존은 수정 전 main 에서도 동일 — 조사 기록은 QA 보고서 §7, 별도 Issue #289 로 등록(2026-12-07). SQL·RLS·결제 변경 없음.

## 2026-12-06 — checkout 쿠폰 목록 상품 범위 수정 (Issue #283 Part B, `fix/checkout-coupon-product-scope-20261206`, 기준 `20b71eb1`, PR #287 병합 `b8cad441` → Production `dpl_3AXm7n2iQz7rtznvYYhXGhz7Khc4` READY, Issue #283 CLOSED)
- 결함(기존, 수정 전 main 에서 재현): 쿠폰 적용 가능 상품끼리(A→B) 같은 checkout 화면에서 바뀔 때 B 의 쿠폰 조회 완료 전까지 A 전용 쿠폰이 B 화면에 남았고(응답이 느리면 수 초), A 전용 쿠폰을 골라 둔 채 B 로 가면 선택 id 가 남아 화면은 비선택 상태가 되고 A 로 돌아오면 선택이 되살아났다.
- 수정: 조회 결과를 `{ key: 센터|상품 id, list }` 로 저장하고 현재 key 와 같을 때만 표시(파생값, 적용 불가·상품 없음은 항상 빈 목록). 새 목록에 없는 쿠폰 선택은 해제(현재 상품에 유효한 공통 쿠폰 선택은 유지), 쿠폰 적용 불가 상품이면 렌더 중 초기화로 선택 해제. 효과 의존성에 `centerId` 추가. 주문 payload 의 쿠폰 id(`memberCouponId`)는 원본 선택 상태가 아니라 "현재 센터·상품 목록에 실제로 있는 선택"(파생값 `selectedMemberCouponId`)을 읽게 해, 상품 전환 직후 새 목록 도착 전에 결제해도 이전 상품 전용 쿠폰 id 가 B 주문에 실리지 않는다(원안 `e7eb4e64` 에서 응답 전 결제 payload 검사로 발견 — 수정 전 main 은 A 쿠폰 id·할인이 B 주문에 실렸음). 금액·할인 계산·쿠폰 자격 판정·서버 재검증·주문 생성·NICEPAY 호출·payload 구성 코드·공통 훅 변경 없음. 금액(횟수)은 key 에 넣지 않음(횟수만 바뀔 때 깜빡임 방지, 기존 동작 유지).
- 검증: 수정 전 main 13 PASS/4 FAIL → 수정 후 `tests/qa/managerFetch/checkoutCoupon.mjs` 17/17 + 응답 전 결제 payload 검사 `checkoutPayload.mjs` 8/8(수정 전 main·원안 6/2), 쿠폰 조회 요청 26 → 26, ESLint 116 E/27 W(경고 28→27)·`set-state-in-effect` 41 유지, sheetCheckout 41/41·NICEPAY 심사 경로 27/27·Part A 21/21·매니저 Batch 1~4A 회귀 동일. SQL·RLS·결제 변경 없음. Part A(PR #286, 병합 `20b71eb1`, Production `dpl_4kjkHFDzYX9CqifGSrzSqAVihq2Z`)와 함께 Issue #283 완료 조건 — 병합 확인 후 종료.

## 2026-12-06 — 쿠폰 지급·지정 회원 검색 비동기 경쟁 수정 (Issue #283 Part A, `fix/coupon-member-search-race-20261206`, 기준 `2e4e5d59`, PR #286 병합 `20b71eb1` → Production `dpl_4kjkHFDzYX9CqifGSrzSqAVihq2Z` READY)
- 결함(기존, 수정 전 main 에서 재현): 쿠폰 지급 시트(`manager/coupons`)와 수강권 공개범위 "지정 회원"(`manager/membership-rules`) 검색 effect 가 cleanup 에서 **타이머만** 지워, 이미 나간 이전 요청의 늦은 응답이 ① 최신 검색(B) 결과를 덮고(A→B) ② A→B→A 의 최종 결과를 B 로 바꾸고 ③ 검색어를 지운 뒤 결과를 되살리고 ④ 센터 변경 뒤 이전 센터 결과를 보이고 ⑤ 닫은 시트를 다시 열었을 때 이전 결과가 남았다.
- 수정: 각 effect 에 `cancelled` 플래그(cleanup 에서 true) 를 두어 성공·실패·완료 표시 모두 effect 가 살아 있을 때만 반영하고, 렌더 중 초기화 조건에 `centerId` 를 추가(`useResetOnChange([검색 조건, centerId])`)해 센터 변경 시 결과를 즉시 비움. 150ms 디바운스·요청 수·체크/지급 대상 ID 로직·지급 RPC·DB 변경 없음. 공통 훅 변경 없음(`useLatestRequest` 대신 기존 이 화면의 "effect 수명" 패턴이 가장 작은 수정).
- 검증: 수정 전 main 10 FAIL(쿠폰 5 + 규칙 5) → 수정 후 21/21 PASS(`tests/qa/managerFetch/memberSearch.mjs`), 요청 수 증가 0, ESLint 116 E/28 W·`set-state-in-effect` 41 유지. 남은 Issue #283 결함 2(checkout 상품 전환 중 이전 쿠폰 잔존)는 별도 PR(Part B), 이슈 OPEN 유지.

## 2026-12-02 — 매니저 비목록형 마운트 fetch 4건 정리 (Issue #274 Batch 4A, `refactor/react-hooks-manager-fetch-batch4a-20261201`, PR #285 병합 `2e4e5d59` → Production `dpl_EC9bBNXmQjXSxZAMVQwsaHXkTam4` READY, 2026-12-06 확인)
- `react-hooks/set-state-in-effect` **45 → 41**(4건 해결), ESLint 에러 120 → **116**, 경고 28 유지, 새 경고·이동 0. 대상: `manager/settings`·`manager/center-info`(센터별 값 조회 폼), `manager/alimtalk/send`(등급·템플릿·애드온 메타 조회), `manager/page`(센터 목록 최초 조회).
- Batch 3 훅 재사용(`useLatestRequest`·`useResetOnChange`). settings·center-info·manager/page 는 조회 함수를 Promise 체인으로 두고 최신 요청일 때만 상태 반영, 센터 전환 로딩은 렌더 중 표시. 알림톡 발송은 조회 순서·실패 폴백(빈 목록/애드온 허용)을 유지하고 센터가 바뀌면 남은 조회를 시작하지 않으며 센터 전환 시 등급·템플릿·애드온을 첫 진입 값으로 되돌림.
- 수정 전 main 브라우저 QA 로 재현한 결함 해소(5건 FAIL → 0): settings·center-info·alimtalk/send 에서 빠른 A→B→A 시 늦은 이전 센터 응답이 덮음, center-info·alimtalk/send 센터 전환 직후 이전 센터 값 1프레임 이상 노출.
- 보류(고위험): announcements·settlement·class-revenue·sales·staff/permissions·membership-rules·subscription·progress/record — 사유는 QA 보고서. 검증: tsc 0, `npm run lint` 새 에러 0, Vitest 3,359, `next build`, Integration, 브라우저 QA `tests/qa/managerFetch/batch4a.mjs` 27/0/0(수정 전 22/5), Batch 3 회귀 64/0/0, 요청 수 증가 0. 상세 `docs/qa/react-hooks-manager-fetch-batch4a-20261201/REPORT.md`. SQL·RLS·결제 변경 없음.

## 2026-12-01 — 매니저 목록형 화면 마운트 fetch 12건 정리 `useLatestRequest` (Issue #274 Batch 3, `refactor/react-hooks-manager-fetch-batch3-20261201`, PR #284 병합 `a054edd1` → Production `dpl_3syeSS79srQuoftwdUEcdggjLMLS`)
- `react-hooks/set-state-in-effect` **57 → 45**(12건 해결), ESLint 에러 132 → **120**, 경고 28 유지, 새 경고·이동 0. 대상: rooms·leads·goods·holidays·reviews·coupons·orders·staff·alimtalk/rules·alimtalk/templates·progress·admin-assignments.
- 공통 훅 `app/components/useLatestRequest.ts`(최신 요청만 반영·cancel 로 무효화) + `useResetOnChange`(센터 전환 시 같은 렌더에서 로딩 표시). 조회 함수는 Promise 체인으로 두고 상태 변경은 최신 요청일 때만 then/catch/finally 콜백에서 수행, 수동 재조회 `load()`·권한 훅·요청 수는 그대로.
- 동작 개선(수정 전 main 브라우저 QA 로 재현한 기존 결함 해소): 센터 전환 직후 이전 센터 데이터 1프레임 노출 제거, 늦게 도착한 이전 센터/이전 필터 응답이 새 화면을 덮던 문제 제거(수정 전 19건 FAIL → 0).
- 검증: tsc 0, `npm run lint` 새 에러 0, Vitest 전체·Integration 52 files/328·`next build`, 브라우저 QA `tests/qa/managerFetch/batch3.mjs` 64/0/0(수정 전 main 은 센터 격리·늦은 응답·A→B→A 시나리오 FAIL), **요청 수 375 → 375 동일**, 기존 회귀(태블릿 nav·센터 권한·예약·결제·NICEPAY) 동일. 소스 문자열 단언 테스트 1건(`perfManagerProductsSales` staff)은 같은 의도를 새 코드에 맞게 갱신. 상세 `docs/qa/react-hooks-manager-fetch-batch3-20261201/REPORT.md`. SQL·RLS·결제 변경 없음.

## 2026-11-25 — 의존값 변경 시 상태 초기화 13건 정리 `useResetOnChange` (Issue #274 Batch 2, `refactor/react-hooks-state-reset-batch2-20261125`, PR #282 병합·운영 반영)
- `react-hooks/set-state-in-effect` **70 → 57**(Batch 2 대상 15건 중 **13건 해결**, 예약 화면 2건은 위험 항목으로 보류), ESLint 에러 145 → **132**, 경고 28 유지, 새 경고·이동 0.
- 공통 훅 `app/components/useResetOnChange.ts`(React 공식 "렌더 중 이전 렌더 정보로 상태 조정" 패턴, deps 비교는 useEffect 와 같은 Object.is): `useExpandableNavRail`(2건), `MemberAddSheet`, `admin-assignments`, `classes`(2), `coupons`, `membership-rules`(2), `manager/page`, `search`, `checkout`(쿠폰 목록). `CountPriceEditor` 는 effect 없이 파생값(입력 중 글자 `maxDraft` + 평소엔 실제 행 수). `membership-rules` 회원 검색의 "검색 중…" 표시는 완료 키 비교로 파생(150ms 안에 검색어를 지우면 "검색 중…" 이 남던 기존 문제도 함께 해소).
- 동작 유지: 초기화 조건·내용 동일(렌더 중에 바로 실행돼 이전 값이 한 프레임도 커밋되지 않음), ref 갱신·타이머·네트워크는 effect 에 그대로, 사용자 입력 보존 정책 유지. 소스 문자열을 단언하는 기존 테스트 2건(`releaseQaFollowup`·`releaseQaRaceAndAutoName`)은 같은 의도를 새 코드에 맞게 갱신(삭제·skip 없음).
- 검증: tsc 0, `npm run lint` 새 에러 0, Vitest 3,348(훅 단위 7건 추가), `next build`, Integration 52 files/328, 격리 브라우저 QA `tests/qa/stateReset/batch2.mjs` 23/23(정리 전 main 도 23/23, 관찰값·API 요청 수 동일). 상세 `docs/qa/react-hooks-state-reset-batch2-20261125/REPORT.md`. SQL·RLS·결제 변경 없음.

## 2026-11-24 — 매니저 권한 초기화 공통 훅 `useMyEffectivePerms` (Issue #274 Batch 1, `refactor/manager-permissions-hook-batch1-20261124`, PR #281 병합·운영 반영)
- 매니저 18개 화면(`app/manager/**/page.tsx`)이 똑같이 복사해 쓰던 "내 유효 권한 조회" `useEffect`(effect 본문 동기 `setMyPerms(null)` 2곳)를 `app/components/useMyEffectivePerms.ts` 한 곳으로 통합. 조회 결과를 "어느 센터 기준인지(key)"와 함께 저장하고 반환값을 렌더 중에 파생 → `react-hooks/set-state-in-effect` **88 → 70**(18건 해결), ESLint 에러 163 → **145**, 경고 28 유지, 새 경고·이동 0.
- 동작 유지: 오너 null(전권)·비오너 조회 중 null(메뉴 숨김)·`[center]` 의존성(객체가 바뀔 때 재조회)·실패 시 각 화면 `setError`·권한 조회 요청 수 동일(화면당 4회). 개선: 센터 전환 직후 이전 센터 권한이 한 렌더 남던 현상 제거(격리 브라우저 QA 에서 정리 전 main 은 센터 전환 후 stale 1프레임, 수정 후 0).
- 검증: tsc 0, `npm run lint` 새 에러 0, Vitest 전체 통과(훅 단위 테스트 9건 추가), `next build`, 격리 브라우저 QA `tests/qa/managerPerms/batch1.mjs` 16/16(정리 전 main 은 15/16). 상세: `docs/qa/manager-perms-batch1-20261124/REPORT.md`. SQL·RLS·결제 변경 없음.

## 2026-11-24 — Integration 테스트 fixture 순서 의존 제거 (Issue #279, 테스트만 변경, 앱 코드·SQL 없음)
- `class-trainers-and-pass-selection-mode.test.ts` 의 `instructorNames` describe 가 회원 A 의 `center_members`(내부 QA 센터 RLS 조건)와 활성 `memberships`(`fetchMonthData` 조건)를 스스로 만들고(이미 있으면 재사용), 새로 만든 행만 `afterAll` 에서 정리하도록 수정. 파일 단독 실행·순서 셔플·전체 실행 모두 통과. #277 의 KST 월 경계 수정은 유지.

## 2026-11-24 — Integration 테스트 UTC/KST 월 경계 시한성 실패 수정 (Issue #277, 테스트만 변경, 앱 코드·SQL 없음)
- `class-trainers-and-pass-selection-mode.test.ts` 의 `instructorNames` 2건이 "now+905h 수업 + 러너(UTC) `getMonth()`" 때문에 UTC 월말·KST 다음 달 초 실행 시각에 실패하던 문제 수정: 수업을 KST 기준 다음 달 15일 12:00(`tests/helpers/kstMonth.ts kstMidMonthFuture`)에 만들고 조회 월도 같은 KST 기준(`kstYearMonth`)으로 계산. `createFutureTestClass` 에 `startAt` 옵션 추가. 결정적 검증 `tests/unit/integrationKstMonthBoundary.test.ts`(22건, 2026~2029 매시간 전수 포함).

## 2026-11-24 — 기능 회귀 QA 결과·영향 시험 스크립트 추가 (`test/regression-qa-20261124`, 기준 main `527fe07e`, 앱 코드 변경 없음)
- `tests/qa/regression20261117/impact.mjs`(ESLint 정리 영향·화면 스모크 시험)와 `docs/qa/regression-20261117/`(보고서·로그) 추가. 기존 결함(로그인 상태 404 화면 React #418)은 정리 전 빌드와 동일해 신규 회귀 아님 → Issue #275.

## 2026-11-17 — TypeScript·ESLint 기술 부채 정리 (PR #267~#272, 운영 동작 변경 없음)
- TypeScript: `tsc --noEmit` 63건(전부 `tests/`) → **0건**(PR #268, 테스트 13개 파일만 변경; `@ts-ignore`/`any`/제외/삭제/strict 완화 없음).
- ESLint: 에러 **1,481 → 163**, 경고 **196 → 28**(PR #269 tests/unit·#270 tests/integration 외·#271 lib/scripts/supabase·#272 app). 규칙 비활성화·eslint-disable·설정 축소 없음, baseline 은 `scripts/lint/updateBaseline.mjs`(PR #267)로 재생성(증가 0). `no-explicit-any` 1,282 → 26.
- 검증: tsc 0, Vitest 3,310 통과(10 skip), `next build` 성공, 각 PR CI 전부 통과(E2E 러너 docker 네트워크 flake 2회는 `--failed` 재실행으로 통과). 병합마다 Vercel 운영 배포 Ready·mwhabit.com 200·`/api/payments/nicepay/prepare` 503(결제 OFF 유지) 확인. SQL·RLS·환경변수 변경 없음.
- 런타임에 닿는 변경(app/): `catch (e)` + `errMsg(e)` 헬퍼, 렌더 중 ref 대입 → `useLayoutEffect`(3곳), 링크 2건 `<Link>`, 미사용 코드 제거. 상세·잔여 부채: `docs/TS_ESLINT_CLEANUP_20261117.md`.
- GitHub 정리: #264 닫음(#265 와 완전 중복), Draft #254/#260/#263 유지(분류·사유 코멘트), Issue 7건 코멘트(종료 없음). 상세 같은 문서.

## 2026-11-17 — Production ↔ main 동기화 (`integration/production-main-sync-20261117`)
- main(368aa3e1)에 운영 소스(Vercel `dpl_6EEzhpHRoHBqj8Qm9ftHgzqkXRUo`, 통합 `1ace864b`)를 병합: NICEPAY 심사 경로(#259/#264/#265)·구독 심사(33bc408c)·iOS Build 12 네이티브·UX 통합·수강권 안내창 개선. 이 문서 이전의 "운영 미반영" 표기 항목들은 이 병합 시점에 운영 반영 상태다. 앱 코드 신규 변경 없음(문서만). 상세: `docs/PRODUCTION_MAIN_SYNC_20261117.md`.

## 2026-11-16 — 수강권 안내창 드래그 부드러움·간헐적 흰 레터박스 (`fix/product-sheet-ios-bounce-smooth-20261116`, 기준 `4093ee62`, 운영 미반영)
- 웹: 드래그 이벤트를 window 에서 수신(요소 소실·touchend 누락 시에도 종료)+복구 장치(touchcancel/blur/pagehide/정지 타임아웃/새 터치), 아래 플릭 닫기(≥0.5px/ms), 레이아웃 읽기 제거·transform 기반·본문 overflow 잠금·감속 곡선, snap-back 중 재드래그, 키보드 때만 visualViewport 보정, 진단 로그(옵션).
- 네이티브(iOS): 기존 NavigationPolicy 플러그인에 `setVerticalBounceEnabled` — 시트가 열린 동안만 WebView 세로 바운스 off, 닫힘/로드/백그라운드에서 복원(앱 전역 bounces=true 유지). **새 iOS 빌드 필요**(1.0.3 (12) 이상). SQL·결제 변경 없음. 상세·한계: `docs/qa/sheet-bounce-20261116/ANALYSIS.md`.

## 2026-11-16 — 수강권 안내창 드래그 닫기·가장자리 스와이프·오버스크롤 (`fix/product-sheet-drag-dismiss-20261116`, 기준 `132ec548`, 운영 미반영)
- 왼쪽 가장자리 스와이프가 안내창을 닫던 동작 제거(`data-edge-swipe-block` + edge 입구 `blocked-by-overlay`; Android back·‹·다른 시트·일반 화면 back 은 기존 그대로). 본문 맨 위에서 아래로 끌면 시트 전체가 따라 내려가 닫힘(35% 규칙), 시트 밖·스크롤 끝단 touchmove 는 막아 WebView 바운스(흰 빈 영역)를 차단. 수강권 안내창에만 적용(`contentDrag` opt-in). 네이티브·SQL·결제 변경 없음(웹 배포만). 상세: `docs/qa/sheet-drag-20261116/ANALYSIS.md`.

## 2026-11-11 — 결제 ↔ 센터 뒤로가기 무한 반복 수정 (`fix/checkout-back-loop-20261111`, 기준 `eca9e24f`, 운영 미반영)
- 원인: 결제 화면 헤더 ‹ 가 고정 href 앵커(push)라 센터 ‹(router.back)와 왕복. 구매 시트 이동이 전체 문서 로드라 이동 기록 소실, 딥링크 폴백이 push 였고, NICEPAY 종료 후 `location.replace` 가 결제창 entry 뒤에 결제 화면을 놓음.
- 수정: 결제 ‹ → `BackButton`, 구매 이동 `router.push`, 폴백 `router.replace`, NICEPAY 종료 시 `history.go(-n)`(열기 직전 anchor 기록). 네이티브·SQL·결제 로직 변경 없음(웹 배포만). 상세: `docs/qa/back-loop-20261111/ANALYSIS.md`.

## 2026-11-09 — 릴리스 전 최종 점검 (`integration/ux-native-review-20261109`, 운영 미반영)
- 운영 배포본(`61b10ab9`)과 origin/main 비교: main 에 없던 운영 커밋 3개(`d23eac7c`·`5843e1e2`·`61b10ab9`, 정기상품 카탈로그)는 통합 브랜치에 patch-id 동일로 보존(`git cherry` 3건 모두 `-`), 해당 파일 3개 동일. 운영 대비 삭제된 파일 0.
- #264 유입 TypeScript 오류 1건(`nicepay.qaPreflight.test.ts` 불필요한 `@ts-expect-error`) 제거 → tsc 63건(전부 기존 `tests/` 오류, 신규 0). `nicepayNativeParity` 가 주석의 `"*.nicepay.co.kr"` 문자열로 우연히 통과하던 것을 실제 항목 3개 고정으로 교체.
- NICEPAY 호스트 정책 점검: `docs/payments/NICEPAY_NATIVE_HOST_POLICY_20261109.md`. SQL 점검: `docs/payments/RELEASE_SQL_REVIEW_20261109.md`(새 SQL 필요 없음; 주문 selected_size 서버 검증은 별도 제안 SQL + PGlite·격리 DB 검증, 미실행). 읽기 전용 상태 점검 SQL: `audit_release_sql_status_readonly_20261109.sql`.
- iOS 1.0.3 (11).

## 2026-11-09 — 통합 브랜치 `integration/ux-native-review-20261109` (운영 미반영)
- `origin/main` + PR #265 + PR #264 + UX 변경(결제창 복귀·구매 시트 역할 분리·수강권 이름 병합·뒤로가기 단일 정책·옵션 검증·TestFlight 1.0.3(10) 버전). 충돌: `capacitor.config.ts` 는 #264 의 `*.nicepay.co.kr` 와일드카드 대신 정확한 호스트 3개만 유지, CHANGELOG/TODO 는 양쪽 기록 보존.
- QA: `scripts/qa/uxPreview/localUxFixture.sql` 시험 데이터 + `tests/qa/uxIntegration/*.mjs`(격리 브라우저 QA 61항목) + 심사경로 27항목 통과. `scripts/qa/reviewPath/stack.sh` 에 `REVIEWPATH_PORT_OFFSET` 추가(5462x 임시 포트 충돌로 Colima 포워딩이 실패하던 원인 회피). 결과: `docs/qa/ux-integration-20261109/REPORT.md`.

## 2026-11-09 — 릴리스 전 QA: 주문 옵션 검증 강화·결제창 복귀 선택값 유지 (운영 미반영)
- 사이즈·횟수 옵션을 주문 생성 전에 현재 상품 정의와 대조(`lib/orderOptions.ts`): 장바구니 일괄 주문·결제 화면 공통. 사이즈 미선택/옛 사이즈/불필요한 사이즈·횟수 미선택/가격표에 없는 횟수/고정 상품의 횟수를 모두 막는다(DB·상품·가격 데이터 변경 없음, 최종 금액·횟수는 기존대로 서버가 확정).
- 결제 화면에서 고른 횟수·사이즈를 주소(`?count=&size=`)에 `history.replaceState` 로 반영 → NICEPAY 결제창 종료 후 "결제 화면으로 돌아가기"가 같은 선택으로 복원. 복귀 버튼은 저장 값을 지워 재진입 시 재사용하지 않는다. 사이즈에 공백·슬래시 허용.
- `back-header` 전수 정적 감사 테스트(`backHeaderAudit`) 추가. 서버측 사이즈 검증(주문 트리거)은 SQL 변경이라 이번 범위 밖 — docs/TODO.md 참고.

## 2026-11-09 — 수강권 횟수별 중복 표시 통합 (표시 전용, 운영 미반영)
- 고객용 "사용 가능한 수강권" 목록에서 이름 끝 횟수 표기(1·4·8·12회)만 합쳐 한 이름으로 표시(`lib/passNameDisplay.ts`). 개월 수강권은 합치지 않음. 데이터·가격·자격 변경 없음.
- `fetchClassAllowedPasses` 를 수업 이름이 아닌 class_id 기준으로 조회, 조회 실패/비로그인은 "모든 수강권 가능" 대신 "수업 상세에서 확인"으로 표시.

## 2026-11-09 — NICEPAY 결제창 종료 후 "결제 화면으로 돌아가기" (`feat/ux-nicepay-return-20261109`, 운영 미반영)
- 문제: 심사 결제창을 X로 닫으면 앱 종료 화면의 주 버튼이 "마이페이지로 돌아가기"라 구매 흐름(센터·상품·옵션)이 끊겼다.
- 수정: 결제창을 열기 직전 현재 `/checkout?…` 경로를 허용 목록(센터·상품·횟수·옵션·예약 진입·필터 키, 값 형식 제한)으로 검증해 localStorage(30분)에 저장하고, 서버가 만드는 종료 화면의 해시 고정 스크립트가 같은 규칙으로 재검증해 `location.replace` 로 복귀한다(NICEPAY 재호출·주문·결제 생성 없음). 저장 경로가 없으면 서명된 시도의 센터 상세(`/center/<id>`), 그것도 없으면 홈. 서명 토큰(ReturnURL 500B 제한)·외부 DOM은 건드리지 않는다. 취소/인증확인/확인불가 문구는 그대로 구분, 성공 표현 없음. SQL·네이티브 변경 없음.

## 2026-11-09 — 수강권 선택 화면/결제 화면 역할 분리 (`feat/ux-purchase-sheet-20261109`, 운영 미반영)
- 문제: 센터 구매 Bottom Sheet 와 결제 화면(·장바구니)이 모두 횟수 dropdown 을 가져 선택 시점이 중복(sheet 에서 고른 횟수가 URL/장바구니로 흘러가 어긋날 여지, 장바구니 재담기는 고른 횟수를 덮어씀).
- 수정: sheet 는 "무엇을 살지"만 — 횟수/사이즈 select·합계 제거, "N원부터"(가격표 최저가)+안내문구만, 담기=최저 횟수 기본값(이미 담긴 row 는 `keepExisting` 으로 보존), 구매=count/size 없이 checkout. checkout 은 가격표에 없는 count 면 가격표 최소 횟수로 시작하고 횟수 변경 시 쿠폰 선택을 풀어 재계산. 조회 전용 링크 문구 "결제 화면 확인 (구매 불가)". `product_count_prices`·서버 검증·SQL·PG 불변. 정적 하니스 `tests/qa/purchaseSheet/shots.mjs`, `docs/qa/ux-purchase-sheet-20261109/`.

## 2026-11-09 — iOS NICEPAY 결제창 상단 Safe Area 잘림 수정 (`qa/nicepay-ios-safearea-20261109`, 기준 `c2c59bf5`, 운영 미반영)
- 원인: `contentInset=never`+`StatusBar.overlaysWebView=true` 로 WebView 가 상태바 뒤까지 덮는데 NICEPAY 외부 페이지는 안전 영역을 처리하지 않아 상단 헤더·X 버튼이 가려짐(시뮬레이터 실측 재현).
- 수정: NICEPAY 호스트(정확히 3개)에 있는 동안에만 `contentInsetAdjustmentBehavior=.always`, 앱으로 돌아오면 `.never` 복원(`NicepaySafeAreaObserver`). 전역 StatusBar/모하빗 CSS 불변, iOS 전용. **iOS 앱 재빌드 필요.** `docs/qa/nicepay-ios-safearea-20261109/REPORT.md`.

## 2026-11-08 — iOS 실기기 NICEPAY 결제창이 외부 Safari 로 나가 오류 나는 문제 진단·최소 수정 (`qa/nicepay-ios-nav-20261108`, 기준 `fd659321`, 운영 미반영)
- 원인: goPay 모바일 결제창은 `pg-web.nicepay.co.kr/v3/gwPayment.jsp` 로의 form POST 최상위 이동인데, 설치 앱의 Capacitor 는 allowNavigation 에 없는 호스트를 `UIApplication.open(URL)`+취소 처리해 POST 본문이 사라진다.
- 수정: `capacitor.config.ts` allowNavigation 에 정확한 호스트 `pg-web`·`dc1-web`·`web`(.nicepay.co.kr) 추가(와일드카드 없음). **iOS(·Android) 앱 재빌드·재설치 필요.** 상세·검증·실기기 QA 절차: `docs/qa/nicepay-ios-webview-nav-20261108/REPORT.md`.

## 2026-11-08 — PR #265 Lint 신규 오류 3건 수정 (`integration/nicepay-review-path-20261106`)
- `NicepayReviewWindow.tsx`: 렌더 중 `notify.current` 대입(react-hooks/refs) → effect 로 이동, effect 본문의 동기 `setState`(react-hooks/set-state-in-effect) 제거(초기 상태·로그인 변경 처리기가 이미 같은 값으로 맞춤). `lib/center.ts`: `any[]` → 응답 행 타입(`PublicStorefrontRow`). ESLint 규칙 비활성화·baseline 추가 없음. 상태 전달·중복 호출 차단·비동기 취소·조회 전용 구매 차단 동작 불변(테스트 보강, 격리 브라우저 QA 27/27 재통과).

## 2026-11-07 — 심사 경로 격리 브라우저 QA 27/27 PASS + 결함 2건 수정 (`integration/nicepay-review-path-20261106`, 운영 미반영)
- `/products` 전체 상품 목록: 허용 센터가 있는 심사관에게는 허용 센터 상품만(별도 심사 센터 테스트 상품 제외). 인증창 대상 판정이 심사 센터 행 존재에 의존하지 않도록 분리.
- QA 도구: `scripts/qa/reviewPath/{stack.sh,httpsProxy.mjs}`, `tests/qa/reviewPath/browserQa.mjs`(운영 연결 없는 세 번째 격리 스택·실제 Chromium). `setupLocal.sh`/`setupRealCenter.sh` 는 `ISO_DB_CONTAINER` 로 컨테이너 이름을 바꿀 수 있다(기본값 불변). 결과: `docs/qa/nicepay-review-path-20261106/`.

## 2026-11-06 — NICEPAY 심사 경로: 실제 센터 상품 조회 + 카드 결제창 확인 (통합 브랜치 `integration/nicepay-review-path-20261106`, 운영 미반영)
- 인증창 확인(review-window) 대상을 심사 센터 상품 외에 **심사관에게 허용된 실제 센터 상품**(`nicepay_review_center_grants` 행·승인된 비내부 센터·판매 중 미만료 상품)으로 확장(시도 토큰에 센터 포함, 반환 시 같은 센터로 재검증). 승인·주문·이용권 없음, 허용 테이블이 없으면 기존 동작.
- 허용 센터가 있으면 심사관 탐색(홈·검색 등)은 그 센터만 보임(별도 심사 센터 제외). 조회 전용 센터 상품 행에 "결제 화면 · 카드 결제창 확인" 진입 추가.
- 신규 SQL(미실행): `audit_nicepay_review_path_readonly_20261106.sql`, `grant_nicepay_review_real_center_20261106_proposed.sql`, `rollback_grant_nicepay_review_real_center_20261106.sql`. 설계·순서: `docs/payments/NICEPAY_REVIEW_PATH_20261106.md`.

## 2026-11-05 — 결제창 확인 UI 보완 3건 (커밋 e522248 검토 반영, 로컬 `fix/nicepay-review-window-ui-20261105`, 운영 미반영)
- 계정 판별 중(resolving) 상태 추가: 초기값·인증 변경 직후는 hidden 이 아니라 resolving — checkout 은 세션 확인이 끝나 일반 회원(hidden)으로 확정되기 전에는 카드(비-direct) 실제 결제 버튼을 잠그고 handlePay 는 주문 생성 전에 중단(ref 로 클릭 시점 최신값). 세션 조회 실패는 denied(잠금). 직접결제는 그대로.
- review-window 요청(check/open)에 12초 제한 시간(AbortController)과 "준비 취소" 버튼. 열기 시도마다 식별자·abort 를 두어 초기화·취소·재시도 뒤에 늦게 도착한 이전 응답/오류가 goPay 호출이나 새 상태 덮어쓰기를 하지 못한다.
- `nicepayV3Window.ts`: 열기 시도별 id, 닫기 유예 타이머를 정리 시 취소, 전역 핸들러(nicepaySubmit/nicepayClose)는 소유자만 삭제, 정리된 시도의 submit 무시, 새 창 열기 시 이전 시도 폐기.
- 서버 route·HMAC·MID·게이트·결제 비활성화는 변경 없음. 승인·망취소·환불 호출 0회.

## 2026-11-05 — 기존 앱 NICEPAY 결제창 확인 UI·버튼 충돌·로딩 복구 수정 (로컬 `fix/nicepay-review-window-ui-20261105`, 운영 미반영)
- UI: 테스트 영역을 주문 상품 카드와 같은 여백·테두리·라운드의 안내 카드로 정리하고 버튼은 AppButton 사용(정의 없던 `secondary-btn`/`menu-section` 제거). 준비 중/열림/닫음/복귀/오류/확인 중/사용 불가 상태를 구분.
- 충돌: 지정 심사 계정이 카드 결제를 고르면 하단 실제 결제 버튼을 잠그고 handlePay 도 주문 생성 전에 중단 — 권한 확인 중·허용·확인 실패 모두 실제 결제 경로로 fallback 하지 않는다(직접결제·일반 회원은 그대로).
- 복구: goPay 후 닫기 콜백이 없어도 앱/탭 복귀(visibility)·bfcache(pageshow)·수동 "상태 초기화"로 준비 중에서 빠져나온다(성공 처리 아님). 서명 발급 응답 오류·창 열기 예외는 오류 문구 + "다시 시도".
- 서버 route·HMAC·MID·승인 관련 코드는 변경 없음. 승인·망취소·환불 호출 0회.
## 2026-11-06 — 홈 NICEPAY 심사관 전용 섹션 문구 정리 (로컬 `fix/nicepay-home-wording-20261106`, 운영 미배포)
- 심사관에게만 보이는 홈 섹션: 제목·aria-label "심사 전용 센터" → "수강권 및 결제 확인 센터", 부제 "심사용 수강권 및 결제 과정 확인" → "테스트 센터 · 수강권 및 결제 과정 확인". 노출 조건(`fetchMyNicepayReviewAccess`)·접근 제어·결제 플래그·상품 데이터는 변경 없음.
- 운영 DB 센터·상품 문구는 `fix_nicepay_review_wording_20261105.sql` 로 이미 승인 후 적용 완료 — 이 변경에 SQL 은 없고 재실행하지 않는다.
- 회귀 테스트: 이용자 화면 코드의 '심사용' 계열 문구 재유입 방지(`nicepayReviewWording.test.ts`), 홈 렌더(심사관/일반 회원/비로그인/빈 목록, `nicepayHomeReviewSection.render.test.ts`).
## 2026-11-03 — 실제 센터 허용 롤백 SQL 보완 (로컬, 운영 SQL 미실행)
- 롤백: 복원 전 함수 3개 현재 MD5 가 (적용본|이미 복원된 원본)이 아니면 변경 없이 중단, 복원 후 MD5 가 원본과 다르면 WARNING 이 아니라 EXCEPTION(트랜잭션 전체 취소), 허용 행이 있으면 계정/센터 목록을 보여 주며 중단하고 전체 삭제 대신 계정·센터를 지정한 개별 해제 절차 문서화. PGlite SQL 시험 6건(적용·롤백·재적용·변조 중단·원자적 취소).

## 2026-11-03 — 실제 센터 허용 목록 SQL 2차 보완 (로컬, 운영 SQL 미실행)
- preflight 를 함수 정의 MD5 전체 비교(운영 기준값)로 강화, 허용 센터가 승인 취소·내부 전환되면 허용 즉시 무효, 조회 전용 UI(구매·담기·예약 버튼 숨김·결제 화면 비활성), 롤백이 목록 RPC 를 되돌리던 결함 수정(함수 3개만 복원), 생애주기 시험 30건·접근 시험 57건·브라우저 6건 추가.

## 2026-11-03 — NICEPAY 심사관에게 실제 센터(A10TION) 상품을 보여 주는 허용 목록 (로컬 `feat/nicepay-real-products-review-20261103`, 운영 SQL 미실행)
- 신규 `add_nicepay_review_real_center_grants_20261103.sql`(+rollback·verify·읽기 전용 점검 SQL): 심사관 계정↔실제 센터 허용 목록(`nicepay_review_center_grants`, 기본 조회 전용·`can_purchase` 별도), 가시성·구매 가드 함수 교체. 카드 결제 게이트는 불변(허용 센터 카드 결제 불가). 앱: `nicepayDiscoveryScope()`/`narrowToReviewCenters()`(허용 센터 id 는 DB RPC 로 중앙 관리, SQL 전 배포 안전), 홈 심사관 섹션 문구. 격리 DB 41건·브라우저 5건·기존 회귀 통과. 문서 `docs/payments/NICEPAY_REAL_CENTER_REVIEW_20261103.md`.

## 2026-11-02 — NICEPAY Batch 2: 인증 복귀·앱(WebView) 결합 QA (로컬 `qa/nicepay-native-return-20261102`, SQL·운영 변경 없음)
- #255 네이티브 구현을 auth-only QA 브랜치 위로 통합(충돌 4건 해결), 앱+auth-only 결합 시험 `authOnlyApp.spec.ts`(5) 추가, #258 이후 낡은 단위 시험 1건 갱신. iOS xcodebuild·Android assembleDebug·JUnit·Swift 검사 통과. 실제 카드 인증·실기기는 BLOCKED. 문서 `docs/payments/NICEPAY_BATCH2_AUTH_RETURN_QA_20261102.md`.

## 2026-10-30 — NICEPAY v3 테스트 결제창 격리 QA(auth-only) 환경 (`qa/nicepay-auth-only-20261030`, SQL·운영 변경 없음)
- 공용 테스트 MID(`nicepay00m`) 또는 `NICEPAY_QA_AUTH_ONLY=true` 이면 서버가 인증 결과 검증 뒤 승인 API 를 호출하지 않고 주문을 정리(`qaAuthOnly.ts`, lifecycle/flow/result 화면). 운영 MID·운영 Supabase·production 환경·일반회원 결제 ON 이면 NICEPAY 설정 거부, 서버 fetch 는 NICEPAY 호스트로 나가지 못하게 차단(`guardFetch`).
- 사전 점검 `scripts/qa/nicepayAuthOnlyPreflight.mjs`, 실제 결제창 로컬 러너 `scripts/isolated/nicepayQa/realWindow.sh`(키 미보유 시 BLOCKED), 격리 QA `tests/nicepay-qa/authOnly.spec.ts`(11)·단위 19건. 문서 `docs/payments/NICEPAY_AUTH_ONLY_QA_20261030.md`. 실제 외부 결제창은 테스트 MerchantKey 가 없어 BLOCKED.
## 2026-10-30 — NICEPAY v3 모바일 앱(WebView) 결제 복귀 구현 — Issue #255 (로컬 커밋, 결제 OFF·앱 복귀 설정 OFF 기본, 운영 SQL 미실행)
- 공식 문서(결제창 `WapUrl`/`IspCancelUrl`, APP WebView 연동) 기준으로 서버·웹·iOS·Android 구현: 서버 설정이 켜진 앱 요청에만 `WapUrl`/`IspCancelUrl`(서버 scheme + DB 주문 UUID) 전송, 클라이언트는 어느 앱인지 힌트만, 웹 브라우저·설정 OFF(기본)에는 필드 없음(기존 흐름 유지). 앱 복귀는 결제 성공이 아니며 결과 화면이 서버(DB `done`)만 믿는다(rt 없이 로그인 세션, `cancel=1` 은 본인 pending 만 취소).
- iOS: 기존 Google URL scheme 유지 + 제안 복귀 scheme, `LSApplicationQueriesSchemes` 29개, `NicepayAppBridgePlugin`(카드사 앱 호출·미설치 안내·결제 문맥 임의 scheme 차단), SceneDelegate 는 Google → NICEPAY → Capacitor 순서. Android: `queries` 24개, deep link 1개, `intent://`·`market://` 허용 패키지 검증(component/selector/flags/extras 제거), MainActivity 복귀 처리. ATS·cleartext·와일드카드 허용 없음.
- 검증: vitest(앱 복귀 17·네이티브 동일성 11 등), Swift 순수 로직 검사, Android JUnit 9 + `assembleDebug`, `xcodebuild`(iOS 시뮬레이터, 코드서명 없음) 성공, 격리 브라우저 QA(앱 모의). 실기기 카드사 인증·복귀는 BLOCKED. scheme·값 형식·카드사 도메인은 NICEPAY 확인 전 미확정. 문서 `docs/payments/NICEPAY_NATIVE_WEBVIEW_RETURN_20261030.md`.

## 2026-10-30 — 만료 주문 처리 E2E 격리 CI 추가·QA 증빙 정리 (PR #253 QA 보완, 운영 SQL 미실행)
- 신규 workflow `.github/workflows/expired-order-qa.yml`: `tests/expired-order-qa/member-to-manager.spec.ts`(desktop+mobile 16 tests)를 러너 안의 일회용 Supabase 스택에서만 자동 실행. Secrets·공유 DEV·운영·실제 PG/알림 자격증명 없음, 앱 서버 :3021(기본 :3000 과 분리), 별도 러너·concurrency 그룹이라 기존 test.yml 과 무관. 운영과 같은 함수 정의 상태는 `scripts/isolated/expiredOrder/applyProdParity.sh` 가 러너의 로컬 컨테이너에만 적용.
- spec 이 새 스택에서도 돌도록 센터 매니저 행을 없으면 생성(기존엔 사전 시드 가정). playwright 설정에 로컬 Supabase·실결제 자격증명 가드와 CI 전용 webServer 추가. 계약 테스트 `tests/unit/expiredOrderQaWorkflow.contract.test.ts` 추가, workflow 분류 목록(`liveTestEntrypoints.audit`)에 등록.
- QA 증빙: `isolated-run/screenshots` 50장(본문 `screenshots/`와 바이트 동일·미참조) 삭제, 상품 목록 전/후 스크린샷(02/06)을 같은 기준 행으로 재촬영해 만료 상품 행의 존재/부재가 보이게 개선.

## 2026-10-31 — 만료 상품 주문 처리 최종 우회 점검: 정체성 컬럼 변경·일반 취소·내부 설정 위조 차단 (로컬, 운영 SQL 미실행)
- 재현: `authenticated` 에 orders 전 컬럼 UPDATE 권한이 있어 payment_provider/pay_method 를 바꾼 뒤(또는 한 PATCH 로) done 처리, 기록 없는 만료 주문의 관리자·회원 일반 취소가 가능했음. 트리거 `orders_guard_expired_resolution` 을 클라이언트 직접 UPDATE(authenticated/anon) 전용 가드로 재설계 — 대기 주문의 제공자·결제수단·상품·금액 잠금 + 만료/처리 기록 주문의 모든 상태 변경 차단(OLD 기준). 세션 설정(GUC) 인증을 폐지하고 내부 인증 테이블 `order_expiry_authz`(txid 범위, 클라이언트 접근 불가)로 대체 → fulfill_order 적용 후 해시 `935b66be…`.

## 2026-10-31 — 만료 상품 주문 처리 보강: 일반 취소/상태 변경 경로 우회 차단 (로컬, 운영 SQL 미실행)
- 재현: 환불 예정(refund_planned) 주문을 관리자·회원이 REST PATCH(`orders` UPDATE 정책)로 pending→cancelled 로 닫을 수 있었고, 만료 상품 pending 주문을 REST 로 done 처리해 ‘확정·발급’ 차단을 우회할 수 있었음. `add_expired_order_resolution_20261031.sql` 에 트리거 `orders_guard_expired_resolution`(처리 기록 주문은 전용 RPC 밖에서 상태 변경 불가, 만료 상품 직접결제 주문의 paid/done 변경 차단)을 추가. fulfill_order 해시 불변.

## 2026-10-31 — 만료 상품 기존 pending 주문 처리 기능 (로컬 구현·검증, 운영 SQL 미실행)
- `/manager/orders` 에서 판매 기간이 지난 상품의 대기 주문을 ‘미수납 확인→취소 / 수납 확인→환불(환불 예정→환불 완료 확인) / 수납 확인→이용기간 조정(해당 수강권 1건만) / 수납 불명→대기 유지’로 처리. 서버 RPC `manager_resolve_expired_order`(원자적, `pass.payment.create` 권한 재사용)와 이력 테이블 `order_expiry_resolutions`, `fulfill_order` 제자리 패치(만료 상품 직접 발급 우회 차단)는 제안 SQL `add_expired_order_resolution_20261031.sql` 세트로만 제공(운영·공유 DEV 미적용). 환불 경로는 payments 행을 만들지 않는다(가짜 매출·원장 중복 없음). 설계·절차: `docs/EXPIRED_ORDER_RESOLUTION_20261031.md`.

## 2026-10-31 — 만료 상품 자동 노출 종료·신규 구매 차단 (로컬 구현·검증, 운영 SQL 미실행)
- 고정 만료일(`expiry_mode='date'`, KST)이 지난 상품을 비회원·회원 목록에서 제외하고 신규 주문을 거부(제안 SQL 세트 `*_fix_expired_fixed_date_products_20261031.sql`). 오늘·미래·days·rolling_month·none 불변, 데이터 불변(조회 시점 계산). `member_can_purchase_product` 는 결제 확정·발급 의존이라 변경하지 않음. 클라이언트 방어선·날짜 롤오버(`useKstToday`). 상세 `docs/EXPIRED_PRODUCT_HIDE_20261031.md`.

## 2026-10-31 — 홈·공개 상품 하단 사업장 소재지를 환경변수 플래그(기본 꺼짐)로 제한 + 결제 비활성 매트릭스 (로컬)
- 새로 노출되는 곳은 홈 푸터·`/products` 푸터뿐(기존 공개 범위는 `/legal/business`·관리자 구독 화면). 이제 `NEXT_PUBLIC_SHOW_BUSINESS_ADDRESS_IN_FOOTER=true` 일 때만 서버 라우트(`/api/public/business-address`)에서 받아 표시하며, 꺼진 빌드(기본·Preview·Production)의 홈·상품 번들·HTML 에는 주소가 없다(빌드 산출물로 확인). 주소 값은 `lib/businessAddress.ts` 로 분리했다.
- 결제 비활성 3중 잠금 검증 추가: 코드 상수·DB 게이트·PG 결제수단 OFF(+레거시 PG 상수) — 환경변수 없는 Preview 빌드 포함(`tests/unit/nicepay.paymentOff.matrix.test.ts`, 브라우저 `NPQA_CONSTANT_OFF=1`).
## 2026-10-31 — NICEPAY 최종 병합 준비: origin/main(8b9430e, PR #247 포함) 병합·레거시 PG 어댑터 보존·P3 운영 스키마 사전 검토 (로컬, 운영 쓰기 없음)
- 브랜치 `feat/nicepay-final-merge-prep-20261031`: 통합 브랜치 + origin/main 병합(충돌은 .gitignore·CHANGELOG·TODO 뿐, #247 파일 모두 유지). Toss/PortOne 클라이언트 어댑터·`tossPaymentApi`·테스트를 main 본으로 복원하고 `LEGACY_PG_CHECKOUT_ACTIVATED=false` 잠금(toss/portone/미지원 값은 disabled, mock 폴백 없음). 오래된 QA 스크린샷 약 16MB 제거.
- P3: 운영 스키마 읽기 전용 대조(`docs/payments/NICEPAY_P3_PREREVIEW_20261031.md`), 제안 시드·심사관 지정 SQL(미실행).
## 2026-10-31 — NICEPAY v3 결제창 통합(최신 main 기준)·격리 브라우저 QA (로컬, 운영·실제 PG 호출 없음)
- `feat/nicepay-main-integration-20261031`: origin/main(f0df513) + NICEPAY 통합 브랜치 병합(문서 충돌만 해소). 결과·충돌 분석·결함 7건 수정: `docs/payments/NICEPAY_MAIN_INTEGRATION_20261031.md`.
- 수정: 복귀 토큰 게이트의 토스 규칙 → NICEPAY 게이트, 결과 화면 invalid 오표시, 서버 거절 시 즉시 실패 안내, NICEPAY 결제수단 카드 전용, returnUrl EUC-KR 해석, 앱 게이트의 심사 대상 소속 선검사, sandbox 전용 localhost 복귀 주소.
- 격리 Chromium QA 23건 PASS(모의 SDK·모의 승인 서버, 외부 호출 0): `scripts/isolated/nicepayQa/run.sh`.
## 2026-10-31 — 관리자 QA 후속 #248: switch 접근성 전수 + 알림톡·매출 화면 권한 게이트 (SQL·서버 정책 변경 없음)
- 이름 없는 `button.switch` 전수(role/aria-checked/aria-label), 정적 테스트로 재발 방지.
- `/manager/alimtalk/*`(`message.alimtalk.view`)·`/manager/sales`(`pass.sales.view`) 직접 접근 시 권한 없음 안내. 권한 조회 중·실패는 허용이 아님(fail-closed). 권한 키·서버 정책 불변.
- #239 범위 대조·정책 메모(`docs/ADMIN_POLICY_NOTES_20261031.md`), 근거 `docs/qa/admin-followup-248-20261031/`.

## 2026-10-30 — 관리자 QA #238/#239: 격리 실브라우저 QA 매트릭스 + 결함 3건 수정 (운영·공유 DEV 미변경)
- #238: 공유 DEV 읽기 전용 재확인(센터 8·플랫폼 관리자 0 → 실환경 QA BLOCKED). 격리 스택 + 같은 러너로 ON 9/OFF 5 PASS(OFF 의 4 는 ON 전용 BLOCKED, 정상). 이슈는 실환경 QA 전까지 열어 둔다.
- #239: `tests/admin-qa/`(수동 실행, `scripts/isolated/adminQa/run.sh`) Chromium 54건 PASS — 오너 전 액션, 제한 직원 UI·서버 거부, 플랫폼 관리자 /admin/*, 접근성·키보드, 모바일 폭 에뮬레이션. 환불은 관리자 UI 미제공(N/A), 실기기는 BLOCKED. 결과 `docs/qa/admin-qa-238-239-20261030/`.
- 수정: ① `send-alimtalk` 이 알림톡 권한(message.alimtalk.view) 없이도 센터 소속만으로 발송 허용 → 권한 검사 추가(+회원 목록·발송 화면 숨김). **Edge Function 배포는 별도 승인.** ② 수업 등록 시트 등 폼 컨트롤 접근 가능한 이름(스위치 role/aria, AM/PM select, 쿠폰 날짜, 공지 제목). ③ 수강권 지급 직후 회원 상세 상태 칩 갱신.

## 2026-10-30 — 보안 후속: 운영 적용 기록 + 격리 스택에 accounts INSERT 보호 자동 설치
- **문서**: `docs/security/ACCOUNTS_INSERT_PRIVILEGE_20261030.md` 에 운영 적용 기록(병합 SHA·배포·CI·SQL 해시·적용 시각·적용 후 검증)과 "현재 상태 의심 항목 없음 / 과거 악용 여부 확인 불가"의 구분을 추가.
- **격리 환경 구성 변경**: PR #245 병합 후 새로 만든 격리 스택에 보호가 없음을 확인(검증 24/47) → `isolated-supabase/supabase/migrations/20261030000000_accounts_insert_privileged_columns.sql` 추가(루트 SQL 과 동일 본문), 동일성 시험·parity 도구 허용 목록·환경 구축 문서 반영. 운영 DB·운영 마이그레이션 이력은 변경 없음.
## 2026-10-30 — 보안: accounts INSERT 시점 특권 컬럼(is_platform_admin·pg_checkout_override·merged_into) 우회 차단
- **문제**: 특권 컬럼 보호 트리거가 모두 UPDATE 전용이라, 신규 가입 INSERT 에 값을 끼워 넣으면 플랫폼 관리자 권한·토스 심사 우회·다른 계정 사칭(merged_into)이 가능했다(로컬 재현, 운영 동일 구성 읽기 전용 확인).
- **수정**: `fix_accounts_insert_privileged_columns_20261030.sql` — BEFORE INSERT 트리거 1개(서버·SQL Editor·정상 가입·계정 연동은 통과). 기존 행·정책·트리거 불변, 이미 만들어진 비정상 값은 복구하지 않음(운영 읽기 전용 점검 결과 의심 항목 없음).
- **검증**: PGlite 회귀(CI Unit)·일회용 Supabase 실제 인증·REST 47/47·브라우저 가입(OTP 포함)·변조 가입 시도 차단·보호 제거 시 검증 실패 확인. 상세 `docs/security/ACCOUNTS_INSERT_PRIVILEGE_20261030.md`.
## 2026-10-30 — NICEPAY 심사 종료 후 내부 센터 노출 예외 수정: P2 롤백 노출 증가 검사 (로컬 수정·검증만, 운영·공유 DEV 미실행)
- 문제: 기존 센터 조회 정책이 내부 센터도 `center_members` 등록 회원에게 허용 → 심사 센터에 일반 회원이 있으면 P2 롤백 뒤 심사 센터·상품·수업이 노출(로컬 재현 0/0/0/0/0 → 1/3/1/3/0).
- `rollback_add_nicepay_review_center_isolation_20261028.sql`: 정책 제거 전후 계정별(관계 보유 계정·매니저·최근 30·anon) 실제 가시성(센터/상품/수업/구매 RPC/공개 RPC)을 측정해 늘면 전체 롤백·중단. 회원 데이터는 변경하지 않음. 수정 전 11/11(결함 재현) → 수정 후 22/22.
- `close_nicepay_review_20261029.sql`: 순서 정리(게이트 off → approving 알림 → 권한 해제 → 센터 비공개 → 대기 주문 정리 → 회원 관계 확인). 신규 읽기 전용 `check_nicepay_review_rollback_readiness_20261030.sql`.
## 2026-10-30 — NICEPAY P2 롤백 결함·P2b 심사 대상 조건·P2b 롤백 안전·운영 현황 정정 (로컬 수정·검증만, 운영·공유 DEV 미실행)
- **P2 롤백 결함 수정**: 롤백이 남기는 accounts 보호 트리거가 호출하는 `nicepay_is_client_request()` 를 삭제해 롤백 뒤 권한 컬럼 변경이 모두 "function does not exist" 로 실패 → 함수 유지(수정 전 20/26 → 26/26). 롤백 시험이 놓친 이유와 새 시험(S2d·R4b·R4c·post-rollback accountsFlagGuard)은 `NICEPAY_SQL_FINAL_REVIEW.md` 머리말.
- P2b `nicepay_order_is_review_target`: 상품 NULL 제외 + 승인·비내부 심사 센터 + 판매 중 상품만 대상. 수정 전 21/28 → 28/28.
- P2b 롤백: 승인 선점 중(approving) NICEPAY 주문이 있으면 중단(mode=off 에 추가).
- 운영 현황 정정: `trg_accounts_insert_privileged_columns` 는 PR #245 로 운영 적용 완료(읽기 전용 재확인, 함수 해시 일치). 브랜치의 다른 초안 파일을 적용본으로 교체하고 중복 적용 안내·TODO 항목 제거. 로컬 격리 DB(`setupLocal.sh`)도 운영과 같게 이 트리거를 먼저 적용.
## 2026-10-30 — NICEPAY P2·P2b SQL 독립 리뷰 지적사항 반영 (로컬 수정·검증만, 운영·공유 DEV 미실행)
- P2 `nicepay_review_guard_center()`: 센터↔상품(주문·수강권·장바구니·구매신청), 수업↔수강권 센터(예약) **일치 검사** 추가 — 운영 센터끼리 ID 를 섞어도 거부(NULL 허용 흐름은 비교 제외). 기존 제약으로는 보장되지 않음을 확인(FK/CHECK 없음, 매니저 RPC 는 수강권을 id 로만 조회). 수정 전 13/19(6건 결함 재현) → 수정 후 19/19.
- P2b: `reviewer` 모드에서 전용 권한뿐 아니라 **주문의 실제 센터·상품이 심사 대상**인지 확인(`nicepay_order_is_review_target`), `nicepay_claim_order` 도 동일. off/public·서버(service_role)·진행 중(approving) 주문 처리 유지. 17/17.
- 롤백 안전: P2b 롤백은 게이트 mode ≠ off 면 중단, P2 롤백은 P2b 가 남아 있으면 중단. 심사 종료 SQL 의 대기 주문 취소는 선점·거래·검토 흔적이 없는 pending 만.
- 실행 시점 점검: P2 는 3개 함수, P2b 는 2개 함수의 정의 해시를 확인해 예상과 다르면 덮어쓰지 않고 중단. 운영자 전용 플래그 트리거는 `nicepay_is_client_request()` 로 클라이언트 요청을 판정(JWT sub 없는 authenticated/anon 도 거부).
- 증거 `docs/qa/nicepay-p2-review-fix-20261030/`, 문서 `NICEPAY_SQL_FINAL_REVIEW.md`·`NICEPAY_SQL_RUNBOOK_20261028.md` 갱신.
## 2026-10-30 — NICEPAY 전용 권한 보호를 INSERT 까지 확장 + 최종 검토 문서 증거 교체 (로컬 검증만, 운영 미적용)
- `accounts.nicepay_review_access` 보호 트리거를 `BEFORE INSERT OR UPDATE` 로 확장: 가입(INSERT)·upsert·삭제 후 재생성 시점에 true 지정을 거부(서버·SQL Editor·플랫폼 관리자는 통과). 실제 인증·REST 26/26, 수정 전 15/25(결함 재현).
- 범위 밖 선행 취약점 발견: 기존 권한 컬럼(`is_platform_admin`·`pg_checkout_override`·`merged_into`)도 가입 시점에 지정 가능(로컬 재현, 운영 동일 구성 읽기 전용 확인). 별도 초안 `fix_accounts_insert_privileged_columns_20261030.sql`(미실행).
- `NICEPAY_SQL_FINAL_REVIEW.md` 의 미치환 자리표시자를 실제 검증 결과·영구 증거 파일(`docs/qa/nicepay-sql-final-review-20261030/`)로 교체, SQL 원문·해시 갱신.
## 2026-10-29 — NICEPAY 운영 반영 전 최종 Preflight(운영은 SELECT 만, SQL 미실행)
- 운영 읽기 전용 결과: P0 함수 정의 해시 3/3 일치, P0b 7/7 true → P2 적용 BLOCKED 아님. 상세 `docs/payments/NICEPAY_PREFLIGHT_20261029.md`.
- 검증 SQL 정정(로컬): 컬럼 1→2, 트리거 오탐(운영의 기존 `nicepay_review_actions_append_only`)·정확한 이름 12개, 함수 7·RPC 3·PUBLIC 실행 불가 확인으로 확장. 롤백 시나리오 시험도 같은 이름 기준으로 수정(11/11).
## 2026-10-29 — NICEPAY 심사 전용 권한 분리(B안)·v3 결제창 준비·종료 절차(로컬 격리 검증만, 운영 미적용)
- `accounts.nicepay_review_access`(신규, 운영자 전용)로 NICEPAY 심사관을 분리 — 기존 `pg_checkout_override`(토스)는 무변경. 센터 분리·NICEPAY 결제 게이트·결제수단 노출이 전용 권한만 본다. 토스 심사 계정이 실제 센터에서 NICEPAY 주문을 만들 수 있던 구멍(운영 적용 게이트 함수)을 막는 패치 SQL 추가.
- 탐색은 심사 센터만(앱), 관리 화면은 기존 매니저 권한 유지. v3(MID) 결제창 모듈 `lib/payments/nicepayV3Window.ts`(goPay, 승인 분리, 키 비노출). 심사 종료 SQL. 운영 이력 대조 결과·SQL 순서: `docs/payments/NICEPAY_B_PLAN_20261029.md`, `NICEPAY_SQL_RUNBOOK_20261028.md`.
## 2026-10-28 — NICEPAY 심사 환경 운영 반영 전 점검: 센터 불일치 우회 수정·롤백 안전장치·검증 스크립트 보호(로컬 격리 검증만, 운영 미적용)
- **결함 수정**: 상품 id 와 센터 id 를 어긋나게 넣은 직접 REST 주문/장바구니/구매신청이 분리 규칙을 우회하던 문제 — 트리거가 행의 center_id 뿐 아니라 상품·수업·수강권의 실제 센터를 모두 검사, UPDATE 경로도 검사. 기존 예약이 걸린 수업은 심사관도 읽을 수 있게(사후 처리 보존).
- **롤백**: 공개 가능한 심사 센터가 있으면 중단, 기간 RPC 는 이전 존재 여부에 따라 삭제/복원. preflight SQL 추가.
- **검증 스크립트**: 모두 네트워크 요청 전에 일회용 로컬 스택인지 검사(잘못된 환경 요청 0건 회귀 시험). 상세: `docs/payments/NICEPAY_PREPRODUCTION_REVIEW_20261028.md`, `NICEPAY_SQL_RUNBOOK_20261028.md`.
## 2026-10-28 — NICEPAY 심사 전용 센터 분리(SQL 초안 + 검증 스크립트, 로컬 격리 DB 검증만·운영 미적용)
- 심사 센터(`centers.is_nicepay_review`)는 심사관(`accounts.pg_checkout_override`)에게만, 심사관에게는 심사 센터만 보이도록 서버에서 분리(restrictive RLS·목록 RPC·구매/예약/수강권 INSERT 트리거). 앱 코드 변경 없음, 기존 데이터 행 변경 없음. 상세·SQL 순서·결과: `docs/payments/NICEPAY_REVIEW_CENTER_20261028.md`.
## 2026-10-27 — NICEPAY 카드사 심사 홈페이지 보완(코드·문서·SQL 초안, 미배포·SQL 미실행)
- 홈·공개 상품 푸터에 `BUSINESS_INFO.address`(사업장 소재지) 추가 — 자택 주소이므로 공개 배포는 사용자 승인 후.
- 상품 상세·구매 시트·결제 화면에 사전예약기간/서비스 제공기간 표시(`lib/servicePeriod.ts`, 서버 규칙과 PGlite 대조). 만료 정보가 없으면 날짜를 만들지 않음. 공개 목록 상품별 날짜는 신규 RPC SQL 실행 후 표시.
- 결제 비활성 정책·결제/예약 검증·DB 스키마 변경 없음. 법적 문구는 제안서만(`docs/payments/`).
## 2026-10-27 — #240 live CI 를 일회용 Supabase 스택으로 격리(PR #244, 원격 CI 통과·원격 취소 검증 완료)
- **변경**: live E2E 4구간·Integration·ACL 반복 job 이 공유 DEV·GitHub Secrets 대신 각자 러너 안의 일회용 로컬 Supabase 스택(`isolated-supabase/`, Auth·PostgREST·Storage·Realtime·Edge Functions)만 쓴다. workflow 의 `secrets.` 참조 0개, 가드가 OK(kind=ephemeral-local-stack)가 아니면 테스트가 시작되지 않고 job 이 실패한다(공유 DEV 대체 경로 없음). E2E 구간은 needs 체인·전역 큐 없이 병렬.
- **baseline**: 공유 DEV `public` 스키마-only 덤프(데이터 0) + Storage 정책 + 기본 권한 초기화 migration + 저장소 SQL 에서 생성한 카탈로그 시드. 공유 DEV 와 구조·권한 대조 차이 0(함수 171·릴레이션 94·정책 200·컬럼 850·트리거 36·Storage). 공유 DEV/운영 데이터 복사 없음.
- **테스트 코드**: 공유 DEV 의 누적 상태가 가려 주던 전제를 명시적으로 만들었다 — E2E `getOrCreateOwnedTestCenter` 래퍼가 user-a/b 센터 회원 등록·`center_settings` 기본 행, `new-class-creation.spec` 가 pass 수강권을 직접 생성. 가드에 kind=`ephemeral-local-stack`(로컬 데모 키만 허용, 호스팅 키 거부)을 추가. `isolated-env-gate`(#243)와 `live-env-preflight` 삭제.
- **검증**: 로컬(격리 스택에서 workflow 명령 그대로 E2E 1~4·Integration) + 원격 CI(run 40482669365 통과, 공유 DEV CI 와 통과·skip 수 동일) + 원격 취소 시나리오(run 40489588546, cancelled 로 별도 기록; 정리 단계 실행·스택 종료 로그 확인). 수치는 `docs/CI_ISOLATION_240.md` §8. 호스팅 Supabase 프로젝트가 아니라 CLI 로컬 스택이라는 한계는 같은 문서 §4.

## 2026-10-26 — Q01: E2E 수업 정리를 "소유 증명" 기반으로(테스트 코드만, 앱·SQL 변경 없음)
- **문제**: `deleteExistingClassesByTitle` 이 "같은 센터+같은 제목"이면 누구 것이든 수업과 예약을 지웠고(소유 확인·오류 확인 없음), 생성 헬퍼 3종과 2개 스펙이 호출했다. 제목·센터·시간대는 소유 증거가 아니다.
- **수정**: `tests/e2e/fixtures/ownedClassCleanup.ts` — 실행별 manifest(`playwright/.auth/owned-classes-<RUN_ID>.jsonl`)는 삭제 *후보 목록*일 뿐이고, 삭제 직전에 생성 기록(runId·센터·제목·DB `created_at`)을 실제 행과 대조하며, 예약(테스트 계정 프로필·수업 생성 이후)과 `admin_action_logs` 참조(FK NO ACTION, 감사 기록)를 조회해 증명될 때만 지운다. 조회 실패·소유 불명·다른 프로필/다른 실행 예약·감사 로그 참조는 삭제하지 않고 blocked/failed 로 원장에 남긴다. cleanup 은 throw 하지 않아 원래 테스트 실패를 가리지 않고, 전역 teardown(`ownedClassTeardown.ts`)이 미해결 blocked/failed 를 실행 실패로 만든다.
- **생성**: 같은 센터·제목에 증명 안 된 기존 행이 있으면 지우지 않고 BLOCKED. 생성 직후 manifest 등록, 등록 실패 시 방금 만든 행만 조건부로 되돌리고 그것도 실패하면 orphan id 를 에러에 싣는다. 헬퍼가 `title`(실제 저장 제목)을 반환하고 `scopedTitle`/`E2E_RUN_SCOPED_TITLES=1` 이면 제목에 실행 식별자가 붙는다. 이번에는 `attendance`·`class-allowed-products` 의 raw insert 2곳만 실행별 제목으로 전환(나머지 스펙 단계적 전환은 TODO).
- **수동 정리**: `node scripts/e2e/cleanupOwnedClasses.ts <manifest> [--execute]` — 기본 dry-run, 대상은 환경변수로 명시, 증명 안 되면 삭제 안 함.
- **통합 테스트 헬퍼**: `tests/integration/setup.ts` 의 `cleanupTestClassAdmin` 이 오류를 확인한다(예약 삭제 실패 시 수업 유지, 실패는 console.error + false 반환 — afterEach 의 후속 정리를 막지 않으려 throw 하지 않음).
- **검증**: 격리 PostgreSQL+PostgREST 에서 `tests/rls-real/ownedClassCleanup.rls.test.ts` 23건(소유권·다른 센터/실행 보존·다른 프로필 예약·감사 로그·조회/삭제 실패 주입·멱등 재시도·병렬 6실행·등록 실패·수동 정리 계획). 가드 제거(변이) 시 3건이 실제로 실패함을 확인. 운영·공유 DEV 에서 삭제 시험 없음.
## 2026-10-26 — Q02: 시각 스윕 오류 집계 정정(테스트 코드·문서만, 앱 변경 없음)
- **정정**: 2026-10-25 보고의 "격리 스윕 콘솔 error 0" 은 raw 0 이 아니라 **필터된 값**이었다(`ENV_NOISE` 가 `Failed to load resource` 전체·경로에 `/rest/v1/`·`/rpc/` 가 든 모든 것·모든 WebSocket 메시지를 제외). 당시 raw 로그는 보관하지 않아 그때의 raw 값은 **알 수 없다**(추정하지 않음). 운영 브라우저 확인(`check.mjs`)의 콘솔 error 0 은 필터 없는 raw 콘솔 error 수였으나 HTTP 오류·requestfailed 는 별도로 세지 않았다.
- **현재 측정(2026-10-26, 같은 코드, 격리 DB, 데스크톱 Chromium, 테마당)**: 회원 스윕 raw 50(console 35·requestfailed 15) = 전부 알려진 격리환경(Realtime WebSocket 404 ×35, 화면 전환 중 HEAD 취소 ×15), 예상 밖 0. 관리자 스윕 raw 475(console 180·http 70·requestfailed 225) = 전부 알려진 격리환경(격리 DB 에 없는 테이블·컬럼·RPC 의 400/404 ×70(+콘솔 쌍 ×70), WebSocket ×110, 화면 전환 HEAD 취소 ×225), 예상 밖 0.
- **변경**: `tests/rls-real/errorCollector.ts` — console error·pageerror·HTTP ≥400(PostgREST 오류 코드 포함)·requestfailed 를 가리지 않고 raw 로 기록(JWT·Bearer·이메일·토큰/필터 쿼리 마스킹)하고 `knownEnvErrors.ts` 의 규칙(종류·상태·PostgREST 코드·경로·원인을 모두 고정)에 맞는 것만 "알려진 격리환경"으로 따로 센다. 나머지는 예상 밖으로 실패. 일반 문자열/RPC 라는 이유만으로는 무시하지 않으며, 대상이 바뀌면(상태·코드·경로) 자동으로 예상 밖이 된다.
- **정상 vs 오류 화면 분리**: 정상 시나리오는 고정 600ms 대신 로딩 표시가 사라지고 네트워크가 잠잠해질 때까지 기다리며(끝나지 않으면 실패), 오류 문구("불러오지 못했")가 보이면 실패한다. 단 격리 DB 한계로 오류 화면이 나오는 관리자 6개 경로(`/manager`, announcements, rooms, inquiries, subscription, settlement)는 **레이아웃만 검증되고 정상 데이터 흐름은 미검증**으로 보고에 따로 표시한다. 의도한 오류 화면(공개 상품 RPC 500 주입, 2테마×4폭)은 주입한 오류와 그 결과 앱 로그만 허용하고 다른 오류가 하나라도 더 나면 실패한다.
- **검증**: 단위 6건(`tests/unit/visualSweepErrors.test.ts`) + 브라우저 3건(`errorCollector.ui.spec.ts`: API 500·403·스크립트/이미지 로드 실패·pageerror 가 규칙 없이 전부 잡힘, 비슷한 경로/상태는 통과 못 함, 끝나지 않는 로딩·오류 문구 검출, 정상 빈 상태 통과) + 스윕 8건 통과(데스크톱·모바일 Chromium 프로젝트 각각).
## 2026-10-26 — #240 CI 격리 이전 준비(전환 미완료·BLOCKED, 앱·SQL 변경 없음)
- 현황 조사(`docs/CI_ISOLATION_240.md`): PR push 는 같은 저장소 head 에서 공유 DEV(`mwhabit-ci-dev`)에 service role 로 쓰는 live job 5개를 실제로 시작한다. Supabase 프로젝트는 Production 과 공유 DEV 둘뿐(브랜치 없음), `ISOLATED_*` 시크릿 없음 → **격리 환경이 없어 전환 불가**.
- 추가: `scripts/ci/isolatedTargetGuard.mjs`(Production·공유 DEV 는 격리로 선언 불가, URL/ref/키 불일치·누락은 쓰기 전에 차단, 로컬 대체는 PARTIAL) + 단위·실제 CLI 종료 코드 회귀(입력된 위험·오류를 누락 검사보다 먼저 평가: 위험하면 FAILED, 비어 있거나 안전한 일부만 있으면 BLOCKED, 엄격한 HTTPS 기본 주소만 허용), CI 게이트 job `isolated-env-gate`(GitHub checkout/setup 은 실행하지만 Supabase API·DB 호출 없음; 설정 없으면 BLOCKED 표시 후 통과 표시 — 전환 완료 아님; FAILED 는 항상 실패 — 공유 DEV 비밀 미사용, contract test 로 고정). 기존 live 검증은 끄지 않음.
- 로컬 PostgreSQL+PostgREST 는 Auth/Storage/Realtime/Edge Functions 가 없어 live E2E/Integration 을 대체하지 못한다(부분 대체로만 보고).

## 2026-10-25 — 브라우저 QA 워커 문서 현행화(문서만)
- `docs/BROWSER_QA_WORKER.md`: PR #222 의 설계 문서가 "구현 없음"을 전제하던 것을 로컬 `agent/qa_agent`·`notify/qa_monitor.py` 실제 코드·56개 단위 테스트(2026-10-25 실행, 56 passed)·설정 상태(enabled=false, publish_enabled=false)로 현행화하고 #221 완료 조건 대조표를 추가. 설치·실행·ntfy 수신은 검증하지 않았고 #221 은 완료가 아님.

## 2026-10-25 — 관리자 센터 페이지네이션 회귀·테스트 통합(#228/#229/#232 유효분), 앱 변경은 잔상 수정만
- **앱**: `/admin/centers` 검색·탭 전환·검색어 지우기 동안 이전 결과의 카드(승인/반려 버튼 포함)가 남지 않게 비우고 로딩을 보인다(응답 역전은 기존 requestId 가드). 카드에 `data-center-id`. SQL·RPC·플래그 기본값(OFF) 불변.
- **테스트**: jsdom 단위 2건(검색/탭 역전·잔상), mock UI `adminCenters.spec.ts`, 순수 검증 규칙 `adminPaginationVerify`(30/31 경계·중복·누락·커서 연속성), **격리 PostgreSQL+PostgREST+실제 JWT 브라우저 검증**(`tests/rls-real/adminPagination.ui.spec.ts`: 플래그 ON/OFF 각각 승인대기 31·승인됨 30·반려됨 61, 동률 created_at, 검색, 응답 지연 조작(mock), 접근 거부) + RPC 권한·입력 경계 `adminCenterPage.rls.test.ts`.
- **수동 DEV 러너**(`npm run test:e2e:admin-pagination`): 기존 플랫폼 관리자·기존 데이터만 읽는 모드(RUN_ADMIN_PAGINATION=1). 데이터 생성/권한 승격 없음, 전제 부족은 BLOCKED.
- **권한 변경 테스트 분리**: 공유 계정의 `is_platform_admin` 임시 승격·전역 기본 요금제 변경(`subscription-plan-limits` 등)은 일반 CI 에서 제외/SKIP, 수동 스위트 `npm run test:integration:privileged`(ACK+읽기 전용 사전검사)로만. 커버리지 공백은 문서화.
- **채택하지 않음**: #229/#232 의 `false &&` 로 live job 7개 전체 차단과 `isolatedTestDbGuard`/`installWriteGate`(격리 DB 선언 없으면 모든 destructive E2E 거부) — 격리 Supabase 프로젝트 없이 적용하면 일반 CI 의 live 검증이 전부 꺼져 "초록"이 통합 검증을 뜻하지 않게 된다. 근거·현황: `docs/qa/ci-dev-write-audit.md` §7.

## 2026-10-25 — 시각 QA V01–V07 수정(웹 CSS/React만, SQL 없음)
- **V01** 라이트 마이 수강권 카드의 프로필 배지: 중립 카드 위에서 흰 글자+반투명 흰 배경이라 안 보이던 것을 `--surface-strong`/`--ink`/`--line` 짝으로(마이 카드 범위만).
- **V02** 다크 구매 내역 선택 필터: `.filter-chip.on` 이 `--action-bg` 위에 `--bg`(어두운 색)를 써 대비 2.99:1 → 새 토큰 `--on-action`(#FFF, 5.94:1). 같은 짝을 쓰던 10개 규칙(booked-tag·skill-chip·perm-tab·profile-tag.sm 등)도 같은 토큰으로 정리.
- **V03** 라이트 관리자 매출 요약 라벨: 흰색 `!important` 고정을 `--ink-soft` 로(`/manager/sales`, `/manager/class-revenue`). 매출 계산 불변.
- **V04** 모바일 정산계좌 gutter: 768px 미만에서 패널 padding 0 이던 것을 페이지 gutter 로(데스크톱 패널 유지).
- **V05** 일정 복사 시트: 본문만 스크롤하고 취소/복사하기는 항상 보이는 footer(목록 독립 스크롤 제거). 복사 로직 불변.
- **V06** `/manager/subscription` 제목 "플랫폼 구독"(다른 누락 경로 없음 확인).
- **V07** 데스크톱 홈 종목 8+1 고립: 본문 폭을 실측해 줄 수는 유지하고 줄마다 고르게(9개→5+4, `lib/categoryGrid`). 모바일 8개/전체 종목 정책 불변.
- **신규 발견**: 오류 배너 `.auth-msg`(width:100% + 인라인 좌우 margin)가 모바일에서 20px 가로 넘침 → `width:auto; align-self:stretch`. (격리 DB 에 없는 테이블 오류 상태에서 `/manager/announcements` 로 확인)
- 검증: `tests/rls-real/visualQa.ui.spec.ts`(계산된 대비·위치·스크롤 구조), `visualSweep.ui.spec.ts`(30개 경로×2테마×5폭 가로 넘침·콘솔 오류, 767→768 전환). 전/후 스크린샷 `docs/qa/visual-qa-20261025/`.

## 2026-10-22~23 — 생애주기 감사 수정(F01–F20 + 신규 발견, 로컬 브랜치 `fix/lifecycle-audit-fixes-20261022`, push·배포 없음)
- **운영 적용 완료(Codex, migration `lifecycle_audit_base_f01_f06_f12_f13_f16_20261023`)**: `add_my_member_coupons_rpc_20261022.sql`, `fix_center_limit_settings_normalize_20261022.sql`, `fix_write_review_unified_ledger_20261022.sql`, `fix_period_revenue_remainder_20261022.sql`. 앱 코드는 아직 미배포(쿠폰/후기 수정은 RPC 존재를 전제하므로 앱 배포는 SQL 적용 후라 순서 문제 없음).
- **신규 후속 SQL(전부 미적용, 롤백·verify 동봉, 상세 `docs/LIFECYCLE_AUDIT_SQL_HANDOFF_20261023.md`)**: 후기 직접 쓰기 권한 하드닝(reply 위조 차단, 이전 제안 대체), F18 미수금 초과 회수 차단, F19 휴면 복구 회차 소비+원자 RPC, F21 대기 승격의 기간 무제한 수강권 누락, F06·F12 한도 동시성 advisory lock, 자동 폐강 회원 알림 중복 제거.
- **앱 변경**: 무제한/만료/소진 표시 통일(`lib/membershipStatus`), 대기 신청 전용 문구·차감 시점, 서버와 같은 설정값으로 거절되는 경우(대기 불가·프라이빗 마감·당일 예약 OFF) 카드 안내, 일정 복사 첫 진입 조회, 0원 지급 결제방법 정규화, 휴무 폐강 문구, 미래 수업 출석 확인, 운영 설정 읽기 전용 화면(F20), 휴면 상태 변경은 새 RPC 우선(없으면 폴백), 미수금 회수 화면 보조 검사, 정기권 매출 라벨을 서버 필드 의미에 맞게 정정.
- **로그아웃 확인창**: 원인은 확인창이 아니라 `:focus-within`이 링크 클릭 뒤에도 사이드바를 펼쳐 로그아웃 행을 덮던 것 → `:has(:focus-visible)`.
- **정정**: 이전 기록의 "대기 OFF 컬럼 없음"(`waitlist_weekly_limit` 있음), "정기권(구매일 전액 모드)" 표기(서버 `periodPassRevenue`는 usage_split 분배분도 담음), "공개 QA 노출 확정"(익명 조회 0행)을 바로잡았다.
- **검증 환경**: 격리 DB 구성에 주문 라이프사이클·알림·매출·직접결제 마이그레이션을 추가하고 `npm run test:rls-real:fresh`로 신선한 DB에서 실행(파일 간 상태 격리). 격리 브라우저 스펙(`playwright.rlsui.config.ts`, 실제 JWT)을 추가. 상세·한계: `docs/LIFECYCLE_AUDIT_FIX_CHECKLIST_20261022.md`.

## 2026-10-19 — UX/UI 감사 후속(UX-01~16, 웹 코드만, SQL 없음)
- **탐색 상태(UX-01·05)**: 검색 결과의 수업 링크가 예약 화면이 아니라 공개 수업 상세(`/center/[id]/class/[id]`)로 간다. 검색 복원에 '내 주변'·위치·더보기 개수를 추가하고, 목록 복원 허용 시간을 3초→10초로 늘렸다(느린 기기에서 조용히 복원이 사라지던 문제).
- **공개 수업 상세·예약 진입(UX-02·03·04)**: 상세는 로그인·수강권과 무관하게 열람(취소 조건 행 추가). CTA는 상태별로 갈린다 — 비로그인 '로그인하고 예약'(로그인 후 같은 수업으로 복귀), 수강권 없음/조건 불일치/만료·소진은 이유별 안내 + '사용 가능한 수강권 보기'(지정 수강권 수업이면 해당 상품만 먼저), 유효 수강권은 프로필별 판정(`usable_memberships_for_classes`)과 예약 단계 연결. `/reservation?openClassId=`가 수강권 없는 센터의 수업이면 빈 달력 대신 수업 상세로 보내고, 접근 불가 수업은 명시적으로 안내.
- **예약 화면 센터 맥락(UX-15)**: 원인은 예약 달력이 '활성 수강권 센터의 이번 달 수업'만 불러오는 설계라 수업이 아직 없는 센터는 목록에 없어 이름 없는 '센터'와 빈 달력만 보였던 것. URL의 센터를 읽기 전용으로 따로 조회해 이름·보유 수강권(프로필·잔여·기간)을 보이고, 빈 상태를 휴무/이용 불가/등록 수업 없음/필터/그날 없음으로 구분. 센터 목록을 넓히거나 접근 정책을 바꾸지 않았다.
- **관리자 회원(UX-14)**: 앱 연결은 저장 플래그(`center_members.app_linked`)만 보면 다른 경로로 등록된 회원이 '미연결'로 잘못 표시됐다. 프로필의 계정 연결(`profiles.account_id`)을 기준으로 판정하고 전화번호 없음과 분리. 이름·전화로 계정을 자동 연결하지 않는다.
- **접힌 메뉴(UX-10)**: 접힌 레일의 링크 텍스트가 `visibility:hidden`이라 이름 없는 링크가 되던 문제 — 회원/센터 관리자/플랫폼 레일 링크에 `aria-label`.
- **결제 문구(UX-11)**: 센터 직접결제는 주문만 접수하므로 버튼 '주문 접수하기', 금액 '센터에서 결제할 금액'. 온라인 결제는 '결제하기' 그대로. 서버 동작은 변경 없음.
- **상품 카드(UX-12)**: 좁은 화면에서 상품명은 자연 줄바꿈, 금액+'원'은 한 덩어리.
- **무료 지급(UX-16)**: 결제 기록(`payments.sale_type='service'`)으로 판정해 '무료 지급' 표시, 금전 환불 버튼 숨김. 구매 내역이 주문을 못 찾은 건을 '무료'로 표시하던 오류도 수정. 환불 버튼이 라이트 모드에서 거의 보이지 않던 색 문제 수정.
- **검색(UX-07·08)**: 센터 카드에 평점·후기 수·지역(없으면 '아직 후기 없음'/'위치 미등록'). 결과 없음을 검색어/오늘 필터/주변 필터로 구분해 해제 버튼 제공.
- **검색 입력(하이드레이션 전 입력)**: 자바스크립트가 늦게 로드되는 기기에서 먼저 친 검색어가 React 상태에 반영되지 않아 입력만 남고 검색이 시작되지 않던 문제(간헐적인 WebKit 테스트 실패의 실제 원인) — 마운트 시 입력창 값을 상태로 가져온다. 재현 테스트(스크립트 로드 지연)가 수정 전에는 실패한다.
- **격리 RLS 검증 인프라**: `tests/rls-real/run.sh up && npm run test:rls-real` — 저장소 SQL(schema + 마이그레이션)로 로컬 PostgreSQL 16 + PostgREST를 만들고 일반 회원/관리자 JWT로 `usable_memberships_for_classes`·`payments`·공개 상세 비노출·무료 지급→예약→1회 차감→취소→복구(동시 중복 클릭 포함)를 검증한다. 운영/공유 DEV 접속 없음.
- **프로필 공유 정책 검증**: 서버 정책은 계정 단위 공유(fix_usable_memberships_shared.sql, 옛 `bound_profile_id`는 목록·예약 모두 무시)이며 화면 판정과 일치한다. 타 계정 프로필/수강권 사용은 서버가 거부하고 횟수를 차감하지 않는다(`tests/rls-real`).
- **관리자 회원 화면(UX-14) 브라우저 검증**: `playwright.rlsui.config.ts` + `tests/rls-real/manager-members.ui.spec.ts` — 격리 PostgREST의 실제 데이터(번호 없는 연결 회원·가족 프로필·번호 있는 회원)와, 응답 조작(mock)으로 만든 '계정 없는 회원' 상태를 구분해 목록·상세 문구 일치를 확인.
- **실제 DEV E2E가 잡은 것**: 직접결제 E2E의 옛 문구 단언(`결제 없이 주문만 접수돼요`)을 UX-11 문구로 갱신, 다른 달 딥링크 오판 회귀 수정.
- 테스트: 단위(`auditUxLogic`, `memberAppLinked(.fetch)`), Playwright mock(`audit.spec.ts`) 등. 서버 쪽 환불 허용(0원 수강권 자가 환불)은 이번 범위에서 바꾸지 않았다(TODO 참고).

## 2026-10-18 (2) — 독립 리뷰 후속 보완
- 수업 상세: 지정(selected) 수업의 허용 수강권 목록을 읽을 수 없으면(비로그인 RLS가 행을 숨김, 조회 실패, 빈 결과) "모든 수강권 가능"으로 표시하지 않는다 — 비로그인은 "이용 가능한 수강권은 로그인 후 확인해 주세요.", 실패/확인 불가는 각각 구분 안내. "모든 수강권 가능"은 all 모드일 때만. 강사 RPC(anon 실행 불가)는 오류를 "강사 없음"으로 단정하지 않고 로그인 안내. 예약 인원 집계 실패 시 잔여 자리는 말하지 않는다.
- 후기 집계: 1,000행 페이지 조회에 `order=id` 고유 정렬 추가(페이지 간 중복·누락 방지).
- 다크 모드 주 CTA에 기존 토큰(--accent) 경계선 추가(채움 대비 2.99:1 → 경계 포함 3:1 이상).
- QA: 격리 PostgREST 스키마를 운영 권한 모델(auth.uid()·class_allowed_products RLS, class_trainer_names anon 실행 불가)로 재현, 센터 상세 공개 RPC 보강(이전 스크린샷의 "센터를 찾을 수 없어요"는 QA 스키마에 센터 상세가 쓰는 공개 RPC가 없어서 — 제품 코드 문제 아님), 프로덕션 빌드로 스크린샷 재촬영, 촬영 전 센터명·공유·구매·예약 단언.

## 2026-10-18 — UX 요구사항 대조 보완
- 새로고침 뒤 뒤로가기가 홈으로 튀던 결함 수정: `lib/appHistory.ts`가 같은 탭(sessionStorage)에 직전 앱 내 화면을 기록(같은 경로 재로드만 인정, 다른 경로 직접 진입은 새로 시작).
- 종목 목록 "검색 조건" 버튼 복원(검색 화면 이동 없이 필터·정렬 시트를 연다), 시트 확인 버튼을 "적용"으로, 적용된 조건 수 표시.
- 수강권 미보유 팝업 문구/버튼을 요청 문구로 정렬("이 센터의 수강권을 먼저 구매해주세요." / 닫기). 홈 브랜드명은 제목 태그가 아닌 일반 요소(페이지 h1 중복 방지).
- 긴 주소/보조 정보 줄바꿈·넘침 방지, 넓은 화면에서 보조 정보가 줄바꿈되지 않도록 고정.
- 검증 추가: 격리 실데이터(Docker PostgreSQL + PostgREST) 브라우저 테스트 `tests/ui-real/`(후기 2,500건 집계·거리·수업 상세 임베드/RPC), 반응형 폭 5종·위치 실패 유형·내비 블러/키보드/z-index·뒤로가기 경로별 mock 테스트.

## 2026-10-17 — Discovery UX polish (종목별 센터 필터·정렬, 수업 상세, 하단 내비, 뒤로가기)
- 종목별 센터 목록: 검색어·거리(1/3/5/10/20km)·정렬(추천/거리/평점/이름) 단일 상태 모델(`lib/centerDiscovery.ts`, URL 쿼리 q/r/s), 필터·정렬 시트(`CenterFilterSheet`), 위치 거부 시 안내/재시도/위치 없이 보기, 평점·거리·지역은 실제 데이터만(이름 오른쪽, 모바일은 아래 줄). 평점은 `center_reviews` 클라이언트 집계(DB 변경 없음).
- 센터 상세: 하단 CTA 위계(수강권 없으면 구매가 Primary, 있으면 예약이 Primary), 공유 버튼 gutter, 뒤로가기는 BackButton(앱 내 이력 추적 `lib/appHistory.ts`) — 종목 목록으로 복귀하며 필터·스크롤 복원(`lib/listScroll.ts`), 검색 결과도 복원.
- 수업 탭 → 수업 상세 라우트(`/center/[id]/class/[classId]`) → 예약하기/수강권 구매하기(기존 URL 계약 유지).
- 수강권 없는 회원의 예약하기: 중앙 Dialog(`ConfirmDialog` icon prop 추가). 서버 검증 변경 없음.
- 하단 내비: 선택 탭 네이비 pill + 아래→위 점진 블러 레이어, 홈 헤더 문구 "모하빗", 검색 화면 상단 여백.
- 테스트: `tests/unit/centerDiscovery.test.ts`, 목(mock) 네트워크 Playwright(`playwright.mock.config.ts`, `tests/ui-mock/*`).

## 2026-10-18 — E2E 3/4 TEST4 정리 로직 안정화(테스트 전용)
- **원인**: `new-class-creation.spec.ts`의 `cleanupBuyProductMemberships`가 (테스트 회원, 고정 이름 상품)의 수강권을 payments → memberships 순으로만 지웠다. 그 수강권을 쓴 예약이 남아 있으면 `reservations_membership_id_fkey` 위반으로 `beforeAll`(브라우저 실행 전)에서 실패했고, 고정 이름 상품이라 과거 실행 잔여물이 계속 걸렸다. 프로필·상품이 같다는 이유만으로 "내 것"이라 보고 지우는 것도 문제였다.
- **수정**: 실행마다 이름에 실행 ID(RUN_SHORT)가 든 새 상품을 만들어 과거 잔여물과 겹치지 않게 하고(시작 시 아무 것도 삭제하지 않음), 종료 시 소유를 증명한 경우에만(상품 이름·수강권 프로필/생성 시각·예약은 이 실행의 수업·결제 프로필/시각·그 밖의 참조 0건) reservations → payments → memberships → product 순으로 삭제한다. 하나라도 증명하지 못하면 아무 것도 지우지 않고 실패로 알린다. 새 모듈 `tests/e2e/fixtures/runOwnedProductCleanup.ts`, 단위·격리 PostgreSQL(PGlite, 실제 FK) 테스트 추가. 앱 코드·SQL·RLS 변경 없음.
## 2026-10-17 (7) — NICEPAY 승인 선점(claim) DB 게이트 (검토용 SQL, 미실행)
- `add_nicepay_provider_support`의 `nicepay_claim_order`가 DB 게이트(off/reviewer/public)를 검사(신규 승인 선점만). 진행 중 거래의 확정·취소 기록·release·검토·환불은 off 뒤에도 가능. 운영에 적용된 게이트와 호환.
- 신규 `fix_nicepay_claim_gate_20261017.sql`(+rollback/verify): 지원 SQL이 이미 적용된 DB용 제자리 패치(미적용이면 무동작, 멱등). preflight에 `claim_gate_patch_ok_or_absent`.
- 앱 `nicepayGate`가 같은 DB 모드를 선검사(RPC 오류/알 수 없는 값=거부).
- 테스트: PGlite 84(CG1~CG4), 실제 PostgreSQL 28(R20: 모드 전이·토글 경합·off 후 마무리·동시 선점), 단위(nicepay.gate.runtime).

## 2026-10-17 (6) — NICEPAY 주문 생성 DB 게이트 (검토용 SQL, 미실행)
- 신규 `add_nicepay_checkout_gate_20261017.sql`(+rollback/verify): 클라이언트의 provider='nicepay' 주문 생성을 DB 모드(off/reviewer/public)로 제어. 직접 INSERT·create_order_secure(RPC 포인트 처리 포함) 모두 fail-closed, 기본 off. 변경은 감사 기록.
- `add_nicepay_provider_support`·`fix_create_order_secure_allow_nicepay`는 게이트 선행 확인, preflight에 info 컬럼.
- 테스트: PGlite 80개(GT1~GT6), 실제 PostgreSQL 27개(R18·R19). 설계: `docs/payments/NICEPAY_DB_SAFETY_DESIGN_20261016.md` §15.

## 2026-10-17 (5) — NICEPAY REST: 승인 결과 불명 시 망취소 전 상태 조회 (독립 검증에서 발견)
- `restLifecycle.ts`: 승인 요청의 결과를 모를 때(타임아웃/5xx/해석 불가) 곧바로 망취소하던 것을, 먼저 거래 조회(서명·tid·orderId 검증)로 판단하도록 변경 — paid+금액 일치: 취소 없이 구매 확정 이어가기, ready/failed/expired: 망취소 없이 복귀, cancelled: 복귀, 그 외/조회 불가: 망취소. 망취소 응답은 서명 규격이 없어 그 응답만 믿지 않고 재조회로 paid가 아님을 확인한 경우에만 release(아니면 운영자 확인).
- 테스트: `nicepay.rest.flow.test.ts` 시나리오 갱신/추가(조회 우선, 조회 실패 시 망취소, 망취소 후 재조회 불신 → review).

## 2026-10-17 (4) — NICEPAY 계약 전 구현 Batch (비활성, SQL 미실행)
- 공식 규격 분석(`docs/payments/NICEPAY_SPEC_ANALYSIS_20261017.md`): REST(v1)·v3(MID) 두 계열 구분 — 키 유형 확정 전이라 `config.ts`의 `NICEPAY_API_FAMILY`로 분기, 추측한 파라미터를 운영용으로 확정하지 않음.
- 서버: `lib/payments/server/nicepay/{config,rest,restLifecycle,refund,recovery,flow,runtime}.ts` + 라우트 `app/api/payments/nicepay/{prepare,return,status,abandon,webhook}` + 결과 화면 `app/checkout/nicepay/result` + 클라이언트 Provider(`NicepayPaymentProvider`, `nicepayClientApi`). 활성 조건 4중 잠금(코드 상수·서버 플래그·계열·키) — 하나라도 아니면 모든 경로 503/501 fail-closed.
- 환불: NICEPAY는 서버가 PG 취소를 서명 검증된 응답/조회로 확인·기록한 뒤에만 내부 환불(`handleRefund` → `nicepayRefund` 주입, 없으면 501). 결과 불명은 임의 확정 없이 환불 표시 유지.
- 도메인 분리: `lib/payments/domains.ts`(회원 수강권 ↔ 센터 구독료 주문번호 교차 차단), 구독 설계 문서 `NICEPAY_SUBSCRIPTION_DOMAIN_20261017.md`.
- SQL(검토용, 미실행): `fix_orders_insert_role_guard_20261017.sql`(+rollback/verify) — orders INSERT 서버 전용 필드 보정이 anon/authenticated 롤에도 적용. preflight에 `orders_insert_guard_patch_ok` 추가.
- 테스트: vitest NICEPAY 신규 62건(REST 흐름·장애 복구·환불·설정 게이트·도메인), 실제 PostgreSQL 16 ↔ TS 라이프사이클 9건, PGlite SQL 74건, 실제 PG SQL 25건(권한 diff R16, 롤/RLS R17 포함).

## 2026-10-17 (3) — 환불 금액 정합성 + orders_guard_pg_state anon 우회 경계 (검토용 SQL, 미실행)
- 신규 `fix_refund_amount_integrity_20261017.sql`(+rollback/verify): 환불 금액·복원 주문을 최근 행이 아닌 PG 원거래 행 기준으로(원거래 2개 이상/이미 환불 행이면 거부, 컨텍스트는 unknown_pg). 직접결제·Mock·정상 Toss 흐름 불변. 운영 현재 정의 제자리 패치(선행: 출처 가드, 서버 경로 패치).
- `add_nicepay_provider_support_20261016.sql` [4]: `orders_guard_pg_state`가 auth.uid() NULL 이어도 anon/authenticated 롤은 서버로 보지 않음. preflight에 `refund_amount_patch_ok` 추가.
- 테스트: PGlite 70개(Y1~Y7), 실제 PostgreSQL 16 23개(R13~R15: 동시성·실제 롤/RLS). 설계: `docs/payments/NICEPAY_DB_SAFETY_DESIGN_20261016.md` §14.

## 2026-10-17 (2) — 서버 환불 경로 fail-closed 보완 + pg_refund_context 출처 판별 (검토용 SQL, 미실행)
- 신규 `fix_refund_server_path_fail_closed_20261017.sql`(+rollback/verify): 출처 불명확 PG 결제는 서버 경로(p_allow_pg=true)도 환불 진행 표시 필요, `pg_refund_context`는 PG 원거래 행 기준·`unknown_pg` 반환. 운영 현재 정의 제자리 패치(선행: 출처 가드).
- `add_nicepay_provider_support_20261016.sql` [6-4] v2: NICEPAY 취소 확인 가드가 최근 결제 행/order_id에 의존하지 않음(모든 매출 행 검사), v1→v2 업그레이드.
- 테스트: PGlite 63개(Z1~Z5), 실제 PostgreSQL 16 20개(R11·R12·G7 추가). 설계: `docs/payments/NICEPAY_DB_SAFETY_DESIGN_20261016.md` §13.

## 2026-10-17 — 결제 기록 정합성 QA: order_id 없는 PG 결제의 일반 환불 우회 차단 + 실제 PostgreSQL 2세션 검증 (검토용 SQL, 미실행)
- 신규 `fix_refund_pg_origin_guard_20261017.sql`(+rollback/verify, 읽기 전용 `diagnose_pg_payment_linkage_20261017.sql`): 운영 현재 환불 함수를 제자리 패치(통째 덮어쓰기 금지), PG 판별 허용 목록 + 출처 불명확(연결 없는 PG 결제) 수강권 일반 환불 차단. 자동 연결·백필·데이터 변경 없음. `fix_refund_block_all_pg_providers_20261016.sql` 세트는 폐기.
- 테스트: PGlite 57개(운영 형태 Toss 3건 재현·우회 재현→차단·데이터 불변), 실제 PostgreSQL 16 2세션 17개(`tests/sql/real-pg/nicepay-real-pg.mjs`, 격리 Docker). 공용 월드 `tests/sql/helpers/nicepayWorld.mjs`.
- 설계·운영자 절차: `docs/payments/NICEPAY_DB_SAFETY_DESIGN_20261016.md` §12.

## 2026-10-16 (8) — NICEPAY SQL 동시성 보완: `nicepay_release_order` 주문 행 잠금 선행 (검토용 SQL, 미실행)
- 승인 기록 조회가 주문 행 잠금보다 먼저여서, 조회 직후 커밋된 승인 기록을 놓치고 서버 검증 승인이 있는 선점을 취소 확인 없이 풀 수 있던 경합을 수정: 주문 행 `FOR UPDATE` 선행 → 잠금 후 provider/상태/claim/거래번호/검토 대기 재검증 → 같은 트랜잭션에서 승인·취소 기록 재확인 → 갱신.
- 잠금 순서 불변식 테스트(X1: 승인·취소 기록을 읽는 6개 함수), release 재검증·승인 직후 거부(X2), 반대 방향(X3). verify에 잠금 순서 검사 추가. 2세션 수동 검증 절차: `docs/payments/NICEPAY_DB_SAFETY_DESIGN_20261016.md` §11.

## 2026-10-16 (7) — Batch 3 최종 SQL 안전 검증: 서버 검증 승인 기록 게이트 · 2인 승인 · PG 취소 확인 연동 (검토용 SQL, 미실행)
- 증빙 문자열만으로 수강권 발급/내부 환불/재결제 유도가 가능하던 경로를 차단: `nicepay_pg_approvals`(서버 검증 승인 기록, 추가 전용)가 없으면 확정·수동 확정 불가, `nicepay_pg_cancels`는 승인 기록의 TID에 대해서만(+ 2인 승인 또는 응답 요약값), 수동 해소·수동 확정은 처리자≠승인자.
- `nicepay_release_order`는 승인 기록이 있던 선점이면 취소 확인 기록 뒤에만 복귀. 앱 lifecycle: 승인 검증 후 `recordVerifiedApproval` → 확정, 망취소 성공 시 `recordPgCancel` → release.
- PGlite 49개(기존 Toss 완료 주문 3건 보호, 정순서 적용·역순 롤백 원문 복원, 순서 뒤바뀜 감지, 정적 권한 검토). 설계: `docs/payments/NICEPAY_DB_SAFETY_DESIGN_20261016.md` §10.

## 2026-10-16 (6) — Batch 3 운영 호환성 보완 #2: CRLF/주석없는 운영 정의 대응 · create_order_secure · NICEPAY 환불은 PG 취소 확인 후 (검토용 SQL, 미실행)
- `add_nicepay_provider_support_20261016.sql`: 제자리 패치 위치를 줄바꿈·주석 무관 정규식 + "정확히 1곳" 검증으로 교체(fulfill_order는 cancelled 차단 코드 기준), 환불 core 패치 추가(NICEPAY는 `nicepay_pg_cancels` 기록 전 내부 환불 불가), `nicepay_record_pg_cancel`, 롤백은 원문 그대로 복원.
- 신규 SQL(미실행): `fix_create_order_secure_allow_nicepay_20261016.sql`(+rollback), 읽기 전용 `preflight_nicepay_patch_targets_20261016.sql`.
- PGlite 44개(CRLF/LF × 주석 유무, create_order_secure 가정 형태 3종, 구조 불일치 중단, 롤백 정확 복원). 설계: `docs/payments/NICEPAY_DB_SAFETY_DESIGN_20261016.md` §9.

## 2026-10-16 (5) — Batch 3 보완: 상태 전이 트리거 확장 · payments.payment_provider 기록 · 감사 기록 (검토용 SQL, 미실행)
- `add_nicepay_provider_support_20261016.sql` 보완: `orders_guard_status_transition()` 확장(기존 4전이 유지, approving·NICEPAY paid/done은 서버 표시 필요), 발급 helper·정산 요약·`fulfill_order` 제자리 패치(위치 불일치 시 전체 중단), 추가 전용 감사 테이블 `nicepay_review_actions`, 수동 해소는 증거·처리자 필수, 검토 대기 주문 수동 확정 전용 함수. rollback/verify 동기화.
- PGlite 테스트를 실제 트리거·실제 helper 기반으로 재작성(20개). 코드: `releaseOrder`에 근거 인자 추가. 설계: `docs/payments/NICEPAY_DB_SAFETY_DESIGN_20261016.md` §8.

## 2026-10-16 (4) — Batch 3: 결제 DB 안전성 보강 초안 (검토용 SQL, 미실행)
- 신규 SQL(미적용): `fix_refund_block_all_pg_providers_20261016.sql`(일반 환불 PG 차단을 허용 목록으로 — NICEPAY 환불 우회 차단), `add_nicepay_provider_support_20261016.sql`(provider CHECK에 nicepay, status `approving`, 서버 전용 pg_* 컬럼·보호 트리거, claim/release/review/confirm RPC). 각 rollback/verify 포함.
- 코드: 환불 라우트가 외부 취소 미구현 PG(nicepay 등) 금액>0을 501로 fail-closed, NICEPAY lifecycle에 claim id fencing, `nicepayDbDeps` 어댑터(미연결).
- 테스트: PGlite 10개(`tests/sql/nicepay-provider-support.test.mjs`), 단위 3개 추가. 설계: `docs/payments/NICEPAY_DB_SAFETY_DESIGN_20261016.md`.

## 2026-10-16 (3) — Batch 2: Mock 결제 운영 차단 + NICEPAY 서버 모듈 재검증 + 공개 테스트 상품 분석 (SQL 없음)
- Factory: 운영 빌드에서는 `NEXT_PUBLIC_ALLOW_MOCK_PAYMENT=true`를 따로 켜지 않으면 빈 값/알 수 없는 값/mock이 모두 `disabled`(Mock 불가). nicepay는 어떤 환경에서도 mock으로 폴백하지 않음. 개발/테스트의 기존 mock 기본값은 유지. ⚠ 배포 영향: Vercel Preview/Production에서 mock이 필요하면 `NEXT_PUBLIC_ALLOW_MOCK_PAYMENT=true`가 필요(환경변수는 이번에 변경하지 않음). 직접결제는 영향 없음.
- NICEPAY lifecycle: PG 게이트(`gateAllows`) 확인 추가, 결과 불명·망취소 실패 시 `markReview`로 운영자 확인 대기 표시. 테스트 43개. 검증 매트릭스·복구 절차: `docs/payments/NICEPAY_SERVER_MODULE_VERIFICATION.md`.
- 공개 상품 분석·비공개 전환안·이용기간 SQL 설계안: `docs/payments/PUBLIC_PRODUCTS_REVIEW_20261016.md`.

## 2026-10-16 (2) — PG를 NICEPAY로 확정: 신규 결제에서 Toss/PortOne 제외 + 레거시 격리 (SQL 없음, 실제 PG 비활성)
- `PaymentProviderFactory`: `mock｜nicepay｜disabled`. 환경변수 toss/portone → `DisabledPaymentProvider`(전 호출 거부), nicepay → 비활성 Provider + 코드 잠금 `NICEPAY_CHECKOUT_ACTIVATED=false`. checkout은 주문 생성 전에 PG 진입 불가 시 중단(직접결제 fallback 유지).
- 삭제: `TossPaymentProvider`/`PortOnePaymentProvider`와 테스트, 미사용 클라이언트 래퍼. 과거 Toss 거래 조회·취소·환불 서버 경로(`app/api/payments/*`, `lib/payments/server/*`)와 빌링·지급대행 코드는 보존(정적 테스트로 고정).
- `server/nicepay/billing.ts`: 비활성 정기결제 규칙/타입(카드정보 필드 없음). 법적 문구·분류·전환 계획: `docs/payments/PG_MIGRATION_TOSS_TO_NICEPAY.md`.

## 2026-10-16 — NICEPAY 카드사 심사 준비 Batch 1 (비결제 UI + 오프라인 서버 모듈, SQL 없음)
- 심사 체크리스트·단건/정기결제 설계·기술지원 질문 정리: `docs/payments/NICEPAY_REVIEW_PREPARATION.md`.
- `/products` 상단에 구매 전 안내(이용기간 확인 위치·결제수단·환불·취소 정책/사업자 정보 링크) 추가. 사업장 주소·PG사명 미표기.
- `lib/payments/server/nicepay/*`(서명·허용 URL·로그 redact·승인/망취소/취소·라이프사이클·웹훅 분류)와 `NicepayPaymentProvider`(비활성) 추가. 어떤 라우트·팩토리에도 연결하지 않음, 키 로딩/카드정보 수집 없음. 오프라인 테스트 포함.

## 2026-10-11 — 진도 기록 팝업 날짜 캘린더 잘림 수정 (웹 코드만, SQL 없음)
- 원인: `DatePicker`의 팝오버가 `.app-date-picker` 안에서 `position:absolute`로 그려져 `.sheet`(`overflow-y:auto`, 진도 기록은 `.prog-add-sheet`)의 클리핑 영역에 갇혔다. 하네스 실측: 수정 전 날짜 31개 중 모바일 10개 / 태블릿·데스크톱 28개가 클릭 불가.
- 수정(`app/components/DatePicker.tsx`, `lib/popoverPosition.ts`, `app/globals.css`): 팝오버를 `createPortal`로 렌더링(시트 안이면 같은 `SheetOverlay`의 자식, 아니면 body)하고 트리거 기준 `fixed` 좌표를 순수 함수 `computePopoverPosition`으로 계산(아래 → 위 → 뷰포트 안으로 밀기, 뷰포트보다 크면 내부 스크롤). 캘린더 크기(310×308)·디자인·시트 크기는 그대로. 부모 `overflow`는 건드리지 않았고 z-index도 기존 값 유지.
- 같은 오버레이의 자식이라 `SheetOverlay`의 포커스 트랩·React 이벤트 전파(`.sheet`의 stopPropagation)가 유지된다. 바깥 클릭 판정은 트리거와 팝오버 둘 다 안쪽으로 본다. `manager-classes-v2` 시트 전용 스타일은 `[data-sheet-overlay] > .app-date-popover` 선택자로 포털 이후에도 적용(326px/패딩 16px 등 실측 동일).
- 동작 변경: ESC는 캘린더가 열려 있으면 캘린더만 닫고(capture), 시트는 닫지 않는다. 열릴 때 선택일(없으면 오늘)로 포커스 이동, 스크롤/리사이즈 때 위치 재계산.
- 같은 컴포넌트를 쓰는 9곳(수업·휴무일·매출·정산·구매 등)이 함께 적용된다. `MonthPicker`는 이번 범위에서 제외(후속).
- 테스트 `tests/unit/popoverPosition.test.ts`(위치 계산 6건 + 구조 계약 6건) 추가.
- (재수정, 같은 PR) 사용자 Preview에서 하단 잘림이 보고되어 구조를 더 단단히 했다: 팝오버를 **항상 `document.body`로 포털**(`.sheet-overlay`의 `overflow:hidden` 등 어떤 조상도 관여 불가), 위치는 **레이아웃 뷰포트**(`documentElement.clientWidth`/`innerHeight`) 기준으로만 계산(`visualViewport`로 높이를 줄이던 경로 제거 → 일반 화면에서 내부 스크롤 경로 없음), `SheetOverlay` 포커스 트랩은 `data-overlay-portal` 팝오버를 예외 처리하고 팝오버 안에서 Tab 순환. `manager-classes-v2` 시트 스타일은 `.in-classes-sheet` 변형 클래스로 유지. 실제 `/manager/progress/record` 페이지(Supabase 모킹)로 Chromium·WebKit·기기 프로필 96개 시나리오 + 스크린샷 픽셀 검증(날짜 31개 숫자가 실제로 그려짐) 통과. 단, 수정 전(PR #187 초판) 코드는 로컬/배포 Preview 모두에서 재현되지 않아 사용자 화면의 정확한 원인은 미확정.

## 2026-10-11 — 코드베이스 정비: 미사용 CSS/export 제거 (동작·API·DB·UI 변경 없음, SQL 없음)
- `app/globals.css`·`app/workspace.css`에서 필수 클래스가 코드 어디에도 참조되지 않는 규칙 146개 삭제(postcss 파싱으로 선택자 전체가 죽은 클래스를 요구할 때만; 동적 접두사 클래스·리치텍스트 `style-*`는 제외). CSS 265,637 → 252,909 B(gzip 44,672 → 42,183 B). 단위 2223/2223, 빌드 통과.
- 참조 0건 export 6개 삭제: `downloadIcs`, `fetchPointBalances`, `isCategory`, `categoryPath`, `PG_PAY_METHOD_IDS`, `ConfirmRealPaymentResult`.
- 보존(조사 결과 MEDIUM 이상): SQL 466개, 번호형 docs, manifest/아이콘, `lib/cancelDeadline.ts`, `tests/sql`, edge function 전부.
- (후속 검증) 삭제한 CSS 규칙 140개(고유)를 변경 전후 파싱으로 재추출해 전부 재검증: 각 규칙에 코드·SQL·네이티브·테스트 어디에도 참조되지 않는 필수 클래스가 있고 동적 조합 증거 없음. main 대비 비로그인 화면 16경로 × 모바일/태블릿/데스크톱 × 라이트/다크 = 96장 픽셀 동일. 인증이 필요한 화면은 CI E2E에 의존(로컬 미확인).
- `docs/ISSUE_TRIAGE_20261011.md`(열린 Issue 10건 분류), `docs/REMOTE_BRANCH_CLEANUP_PLAN_20261011.md`(원격 브랜치 정리 계획, 삭제 안 함) 추가.

## 2026-10-10 — /reservation 색인 방지 누락 보완 (PR #183 후속, 웹 코드만, SQL 없음)
- `lib/siteMeta.ts`의 비공개 경로 목록에 `/reservation`을 추가(기존엔 `/my-reservations`만 있었음) → `X-Robots-Tag: noindex, nofollow` 헤더와 robots.txt disallow 적용.
- `app/robots.ts`: 순수 접두사 대신 세그먼트 단위 규칙(`/경로$`, `/경로/`, `/경로?`)으로 변경 — `/reservation-guide` 같은 무관한 경로가 접두사 매칭으로 막히지 않게 함. 기존 비공개 경로는 같은 방식으로 계속 차단.
- 테스트 `tests/unit/startupsCompanyVerification.test.ts`에 robots 매칭(허용/차단 경로 목록)과 헤더 규칙 케이스 추가.

## 2026-10-10 — Claude Startups 기업 검증 개선: 공개 문의 이메일 통일, /about, 검색 접근성 (웹 코드만, SQL 없음)
- 공개 고객 문의 이메일을 `contact@mwhabit.com`으로 통일(`lib/businessInfo.ts` `BUSINESS_INFO.email` 단일 출처, `/account-deletion`도 이 값 사용). 신청·관리용 계정은 앱 코드에 없다. 법적 사업자 정보(상호·대표자·등록번호·주소·통신판매업 신고번호·고객센터)는 변경 없음.
- `/about`(신규, 서버 렌더링·비로그인): 서비스 소개(실제 제공 기능만), 운영 주체(등록 상호 모하빗 / 서비스 브랜드 MWHABIT), 영문 소개, 확인된 App Store 링크(Apple 공개 조회로 확인한 등록 URL), Organization JSON-LD(확인된 사실만). 사업자 상세는 `/legal/business`로만 연결.
- `/legal/business`: 상호 옆에 "서비스 브랜드: MWHABIT" 표기(별도 법인명/등록 상호를 만들지 않음).
- 검색 접근성: `app/robots.ts`, `app/sitemap.ts`(공개 정적 페이지 8개만), `metadataBase`·title 템플릿·OG·페이지별 canonical, 법적 고지·계정삭제 페이지별 title/description. 로그인·개인·관리자·결제·API 경로는 robots disallow + `X-Robots-Tag: noindex`(next.config.ts) — robots.txt만으로는 색인 차단이 보장되지 않아 헤더를 함께 사용.
- 테스트 `tests/unit/startupsCompanyVerification.test.ts`(14개). 이 변경이 Claude Startups 승인이나 검색 색인을 보장하지 않는다.

## 2026-10-10 — PR #173(centers 민감 컬럼)·#174(Android 1.0.1 설정) 병합 / 성능 Sprint 문서
- main 순서: Sprint 완료 `aa1a605` → #173 `02425ff` → #174 `9592b50`. Android는 versionCode 6 / versionName 1.0.1 설정만 반영(Google Play에 이미 제출된 AAB와 일치, 새 AAB 제출 없음).

## 2026-10-10 — 성능 최적화 Sprint (Batch A~F를 PR #176~#181로 병합, Sprint 완료 시점 main aa1a605; 추적표 docs/PERF_SPRINT_20261010.md)
- 회원: 센터 상세 직렬 7→2단, 홈 중복 조회 제거, 예약/마이페이지 병렬화, 5분 이상 복귀 시 선택 재조회. 관리자: 수업 중복 로드·월 이동 재조회 제거와 stale 응답 가드, 회원 목록 1,000행 상한 누락 수정(전량 페이지네이션), 규칙 N+1·가격표 행 memo·포인트 이력 지연 로드. 공통: 계정 조회 in-flight 공유, 알림 구독 공유, 스플래시 8초 폴백. SQL 없음. 최신 main 검증: unit 2,197 / integration 346 / E2E 1~4 통과. 실제 속도(ms) 개선은 미측정(요청 수·직렬 단계는 코드 구조 기준).

## 2026-10-09 — centers 민감 컬럼(business_number/business_license_url/reject_reason) 익명·일반 조회 차단 (PR #173 `02425ff` 병합; SQL 1·SQL 2 모두 Production 적용·검증 완료 — 2026-10-10 사용자 확인)
- 원인: anon/authenticated가 centers 전체 SELECT 권한을 갖고 있어 RLS(행 단위)를 통과하는 공개 센터의 사업자번호/등록증 경로가 조회됐다.
- `lib/admin.ts` `fetchCenters`: centers 직접 select 대신 플랫폼 관리자 전용 RPC `admin_list_centers(p_status)`로 전환(반환 구조 `PendingCenter` 동일).
- 새 migration(SQL 1/2 분리, 각각 rollback/verify 포함, Production 적용 완료 — 사용자 실행·확인): `add_admin_list_centers_rpc_20261009.sql`(SECURITY DEFINER, `is_platform_admin()` 서버 검증, EXECUTE는 authenticated만) → (앱 배포 후) `fix_centers_sensitive_column_privileges_20261009.sql`(테이블 SELECT 회수 + 민감 3개를 뺀 컬럼 단위 grant). 적용 순서: SQL 1 → 앱 배포 → SQL 2.
- 테스트: `tests/sql/centers-sensitive-column-privileges.test.mjs`(PGlite 18개), `tests/unit/admin.fetchCenters.rpc.test.ts`, `tests/unit/centersSensitiveColumns.staticCheck.test.ts`.
- 앞으로 centers에 컬럼을 추가할 때는 공개해도 되는 컬럼에 한해 `grant select (새컬럼) on public.centers to anon, authenticated;`를 같은 migration에 포함해야 클라이언트가 읽을 수 있다(SQL 2 적용 후).

## 2026-10-09 — send-web-push: FCM INVALID_ARGUMENT로 네이티브 토큰을 삭제하지 않음 (Edge Function 코드만, 미배포)
- `_shared/pushOutcome.ts`: `INVALID_ARGUMENT`는 토큰 오류뿐 아니라 payload/요청 형식 오류에도 나오므로 stale(토큰 행 삭제)에서 제외하고 `permanent`(행 유지, 재시도 없음)로 분류. stale은 `UNREGISTERED`/`NOT_FOUND`만. 정상 토큰을 추측으로 지우지 않기 위함. 테스트 `tests/unit/pushOutcome.test.ts` 보강. Production 배포는 별도(미실행).

## 2026-10-08 — 출시 전 통합 branch (integration/pre-android-release-20261008, 코드/문서만)
- CI/dev bootstrap(#170 포함)·DB/API 보안·운영 안정성·R8·SystemBars 1차·소규모 안전 branch를 한 branch로 통합. 중복(center guard standalone, #170)은 병합하지 않음. Production 적용 상태/미적용 SQL 분류는 `docs/RELEASE_INTEGRATION_20261008.md`.

## 2026-10-08 — 출시 후 운영 안정성: 오류 기록 기반 / FCM 완료 의미 / 알림톡 선점·재시도 (코드 + 새 migration 파일, 미적용)
- 클라이언트 오류: `lib/errorReporting.ts`(구조화 레코드, 이메일/전화/JWT/토큰/query 제거, reporter 등록으로 향후 Sentry 연결, DSN 없이 동작) + `app/error.tsx`가 기록, `app/global-error.tsx` 추가.
- `send-web-push`: 알림별 판정(`_shared/pushOutcome.ts`) — 전달됨/영구 실패/대상 없음만 `pushed_at` 기록, 일시 실패·FCM 설정 누락·토큰 발급 실패는 비워 재시도(생성 후 30분, 이후 포기). 설정 누락은 응답 500 + 구조화 로그. FCM/OAuth/웹푸시 호출 타임아웃(10초), FCM 네트워크 예외가 배치를 죽이지 않음.
- `send-alimtalk` 큐 디스패치: 발송 전 원자적 선점(`messages.claimed_at`, 10분 임대), 수신자별 `notification_logs.message_id` + (message, profile) `sent` 유일 인덱스로 중복 방지·재개, Aligo 프록시 타임아웃과 `retryable` 구분(재시도 가능 실패는 선점만 풀어 다음 분에 남은 수신자만 재시도, 30분 창).
- 새 migration(문제별 1개, **미적용**): `fix_alimtalk_dispatch_claim_20261008.sql`(+rollback/verify). ⚠ 같은 파일이 `service_role`의 `messages` SELECT/UPDATE(status, sent_at, claimed_at) 권한도 추가한다 — Production `service_role`에는 `messages` DELETE 권한만 있어(`fix_service_role_grants_full_audit.sql`) 큐 디스패치가 지금도 막혀 있을 가능성이 있다(런타임 확인 필요: verify SQL 3번).

## 2026-10-06 — 광고성 알림톡 팬아웃에서 탈퇴 계정 제외 (SQL 파일/테스트만, Production 적용 여부는 별도 확인)
- `fix_marketing_consent_fanout.sql`의 `evaluate_notification_rules()` 광고성 두 분기(`expired_rebuy`, `birthday`)에 `a.deactivated_at is null` 추가 — 탈퇴 전 `marketing_consent`가 true였던 계정이 광고성 자동 발송 대상에 남던 문제. 필수 운영 알림(`count_low`, `membership_expiring`, `pause_ending`)은 변경 없음.
- 오래된 PR #164(160+ commit 뒤처짐)를 최신 main 위에서 최소 범위로 재구현. 정적 테스트 `privacyReleaseBlockers.staticCheck.test.ts` 강화.
- ⚠ 이 SQL 파일 전체를 Production에 재실행하기 전에 라이브 `evaluate_notification_rules` 정의를 read-only로 확인할 것(docs/TODO.md의 해당 P2 항목: 함수 정의 lineage 드리프트 위험).

## 2026-10-05 — 모바일 safe-area 공통 레이아웃 정리 (Web CSS/React만, SQL/native/Edge Function 변경 없음)
- 원인: 헤더가 없는 전체 화면 상태(비로그인 "로그인이 필요해요" `EmptyState`, 마이 비로그인 안내 카드, 첫 자식 로딩 스켈레톤)가 `env(safe-area-inset-top)`을 전혀 반영하지 않았다 — `.app-empty-state`는 `min-height:240px` + 상단 padding 32px(아이콘이 y≈32px에서 시작), 마이는 `margin-top:60px` 인라인 고정값. safe-area가 59~62px인 Dynamic Island iPhone에서 아이콘/카드가 상태바 영역에 겹쳐 잘리거나(16), 안 잘려도 상단에 몰려 보였다(17 Pro Max).
- 공통 토큰 `--page-top-gap`(16px, 디자인 최소 여백)·`--page-state-top`(= safe-top + gap + clamp(24px, 6dvh, 56px))을 추가하고, `.app-shell`의 첫 자식 `EmptyState/ErrorState/Loading/.page-state-top`만 이 시작점을 쓰게 했다(헤더 뒤 상태 화면은 그대로 — safe-area 이중 적용 없음). 기기별 숫자/미디어쿼리/UA 분기 없음, 큰 화면에서도 정중앙으로 내려가지 않음.
- 마이 비로그인: 인라인 `marginTop:60` → `page-state-top` 클래스. `.system-state-v2`(error/not-found)는 상단/하단 safe-area padding 추가. `.app-shell` 하단 여백 104px 고정 → `max(104px, nav clearance + 16px)`(제스처 바 등 큰 bottom inset에서 마지막 콘텐츠가 nav에 가리던 것 방지, 일반 기기는 기존과 동일).
- 테스트: `tests/unit/mobileSafeAreaLayout.test.ts` — 실제 CSS/컴포넌트를 headless Chromium에서 10개 대표 viewport × 5개 inset 조합(env() 치환으로 시뮬레이션)으로 검증(수정 전 CSS는 실패 확인).
- 보완(같은 날): page-state 시작점 규칙을 최상위 사용자 화면에만 적용(`.manager-v3-content`/`.admin-v3-content` 안의 `.app-shell`은 바깥 chrome이 이미 safe-area를 처리하므로 제외 — 중첩 shell에서 safe-area + 디자인 여백이 이중 적용되던 것 수정). 실제 manager/admin 중첩 DOM 테스트 추가.

## 2026-10-04 — post-release 보안/DB 후속 (Production 적용/검증 완료)
- **스태프 검색 개인정보 축소 + rate limit**: `search_staff_candidates(center, phone)` RPC(센터별 `facility.staff.create`, 정확한 전체 휴대폰만, 병합/비활성 제외, 최소 반환) + accounts "계정 조회" RLS에서 전역 owner/staff.create 절 제거 + 전체 번호 exact-search 시도 rate limit(계정·센터 10분 30회, 계정 24시간 200회, advisory lock, generic 오류, 전용 시도 테이블 `staff_candidate_search_attempts`에는 번호/검색어 미저장). client `searchAccounts(centerId, phone)`가 RPC 호출. `fix_staff_account_search_privacy_20261004.sql`(+rollback/verify).
- **회원 검색 번호 열거 rate limit**: `search_member_candidates`의 전체 번호 exact-search 시도 자체를 서버에서 제한(외부 매칭 여부와 무관, 같은 한도). 이름/부분 검색은 제한 없음. `fix_member_candidate_search_rate_limit_20261004.sql`(+rollback/verify).
- **reservations 남은 권한**: authenticated DELETE, anon SELECT 회수(`fix_reservations_remaining_privileges_20261004.sql`, +rollback/verify). 통합 테스트 fixture 정리는 service_role로 전환.
- **KST 날짜**: 저장소 lineage 전수 조사 결과 수강권 판정 함수는 이미 KST — 추가 migration 없음. 라이브 확인용 읽기 전용 `verify_reservation_membership_kst_dates_20261004.sql` + 감사 테스트 추가.
- **알림톡 템플릿 중복**: 기존 `fix_alimtalk_template_code_unique.sql`(전역 partial unique)을 재발견 — rollback과 verify(`verify_alimtalk_template_uniqueness_20261004.sql`) 추가, 23505를 친절한 메시지로 처리. 새 인덱스는 만들지 않음. Production 적용/검증 완료.
- **QA 센터 비가시화**: `add_internal_qa_center_flag.sql`은 변경 없이 독립 verify + PGlite 테스트 추가. 후속 `fix_internal_qa_center_public_relations_20261004.sql`(+rollback/verify): rooms/center_reviews/reviews(센터 대상)/center_contacts/center_holidays/center_member_fields/center_settings/progress_categories/community_posts/class_trainers/class_allowed_products/membership_schedule_rules의 true·로그인 사용자 공개 SELECT 정책이 내부 QA 센터 행을 노출하던 것을 SECURITY DEFINER helper로 차단(비내부 센터/센터 연결 없는 행은 기존 동작). 적용 순서: flag migration → 이 후속.
- docs/TODO.md 정정: `fix_reservations_privileges_minimize_20261003`, `fix_grant_schedule_and_kst_dates_20261003`은 Production 적용 완료(사용자 확인) — 실행 목록에서 제거, F6 완료 처리.

## 2026-10-04 — 관리자 +회원 검색 클라이언트 안정화 (Web only, SQL/native 변경 없음)
- 서버 `search_member_candidates`가 Production에서 정상 결과를 돌려주는 것을 직접 확인(이번 변경은 클라이언트만). +회원 시트를 `MemberAddSheet`로 분리: 최신 요청만 반영(sequence), 같은 검색의 in-flight 중복(Enter 연타) 차단, 검색 시작 시 센터/검색어 snapshot, 센터 전환 시 이전 센터 결과/응답 폐기, 오류를 시트 안에 표시(이전 결과 제거), 0건/오류/검색 전 메시지 구분.
- 이미 등록된 회원은 "이미 이 센터에 등록된 회원이에요"로 이름·번호와 함께 명확히 표시, 대상 센터 이름을 시트에 표시, 검색 시작 시 입력칸 blur(모바일 키보드가 결과를 가리지 않게), 하단 safe-area 확보.

## 2026-10-04 — PG/주문/환불 날짜 KST 정합성 (Production 적용 완료, verify APPLIED)
- `fix_pg_order_refund_kst_dates_20261004.sql`: `_issue_membership_and_record_payment`, `fulfill_order`(시작일 `current_date` → KST 오늘, days형 만료 `(now()+N days)::date` → `((now()+N days) at time zone 'Asia/Seoul')::date`), `_refund_membership_core`(환불 후 활성 수강권 판정 `expires_at >= current_date` → KST 오늘)만 변경. Production 라이브 정의 기준, 시그니처/SECURITY DEFINER/search_path/EXECUTE 권한 보존, 결제·환불·포인트·쿠폰·자동예약 로직 불변. rollback/verify(읽기 전용) 동봉. 2026-10-04 Production 적용 완료, `verify_pg_order_refund_kst_dates_20261004.sql` 결과 `verdict = APPLIED`(모든 `*_ok` true, `info_remaining_current_date_functions = evaluate_notification_rules`).


## 2026-10-03 — UI polish: 수강권 설정 필터 배경 / 토스트 geometry / 예약조건 펼침 (UI만, 기능·DB 변경 없음)
- 수강권 설정 검색/그룹 필터 뒤 큰 사각 배경 제거: 화면 전용 class `membership-rules-filter`로 `.catalog-filter` 배경만 transparent(공용 컴포넌트·구매 sheet·다른 화면 불변).
- 일시적 action toast(`.toast`/`.error-toast`/`.status-toast`) geometry 통일: min-height 44px, padding 10px 16px, radius 14px, flex 중앙 정렬(error/status는 텍스트+닫기 버튼 수직 중심), line-height 1.35, max-width 100vw-32px. 후반 slab-guard 블록을 같은 값으로 정리(상한은 유지). 위치(safe-top / manager·admin bottom 112px)와 실시간 알림 카드·네이티브 푸시 배너는 변경 없음.
- 예약조건 펼침: `.pass-rules`의 큰 brand-soft 배경 제거 → 얇은 왼쪽 brand line + 개별 카드.

## 2026-10-03 — 소셜 로그인 이름 자동 복구/자동 입력 (Web + Edge Function, SQL/native 변경 없음)
- 기존 소셜 계정의 합성/미등록 이름을 다음 로그인에서 자동 복구: provider가 "이번 로그인에서" 준 이름(Google native fullName·Google 웹 metadata, Apple 최초 fullName, Naver providerName)이 있고 accounts/대표 프로필 이름이 둘 다 합성일 때만 `profiles` → `accounts` 순서로 저장. 정상 모하빗 이름은 절대 덮어쓰지 않으며(한쪽만 정상이면 그 저장값으로 다른 쪽을 맞춤, 서로 다른 정상 이름은 그대로 둠) provider 이름을 매 로그인마다 동기화하지 않는다.
- 카카오 nickname은 실명 보장이 없어 자동 저장하지 않고 이름 입력칸 prefill(suggestedName)만 — 신규 카카오 가입도 nickname을 이름으로 확정하지 않고 가입 마무리 gate에서 확인 후 저장.
- `lib/socialName.ts`: Apple 전용 stash를 일반화(provider/만료 포함, sessionStorage, 한 번만 consume, placeholder 거부, 실패 시 clear). Apple/Google native는 signInWithIdToken 전, Naver/Kakao callback은 verifyOtp 전에 저장(SIGNED_IN race 방어). `ensureAccountForCurrentUser`는 동시 호출을 한 번만 실행.
- Edge Function `naver-login`/`kakao-login`이 이번 로그인에서 조회한 이름을 `providerName`으로 반환(placeholder fallback이면 null). **배포 필요**: `naver-login`, `kakao-login` (배포 전에는 providerName이 없어 기존 동작).

## 2026-10-03 — post-release follow-ups (SQL 파일만 작성, Production 미실행)
- **Batch A 회원 추가 검색**: client의 profiles/accounts 직접 조회 제거 → 서버 RPC `search_member_candidates(center, keyword)`(센터별 customer.member.create 권한 확인). 이 센터 회원은 이름/번호 일부, 아직 센터에 없는 가입자는 "정확한 전체 휴대폰 번호"로만(이름 + 마스킹 번호). 전역 부분일치 RPC `search_accounts_for_member`는 authenticated 실행 권한 회수. `add_member_candidate_search_20261003.sql`(+rollback/verify). 배포 순서: SQL → 웹.
- **Batch B/C**: `manager_grant_product`가 상품 예약조건에 없는 bound 요일/시간을 거부(구매 checkout 트리거와 같은 의미의 helper), 지급/취소 대기승격/정원확대 승격/대여상품 사용기간의 날짜를 KST 기준으로(`fix_grant_schedule_and_kst_dates_20261003.sql`). 결제·환불·주문 발급 함수는 범위에서 제외.
- **Batch D**: reservations 권한 최소화 — authenticated INSERT, anon/authenticated REFERENCES·TRIGGER 회수(`fix_reservations_privileges_minimize_20261003.sql`). SELECT/DELETE(매니저 정리 정책)/member_memo UPDATE/service_role 유지.
- **보완(같은 날)**: ① `search_member_candidates`가 센터 회원의 전화 부분검색/전체 번호를 `customer.member.phone`(또는 platform admin) 권한자에게만 허용(기존 fetch_member_phones_safe 기준) — create 권한만으로 전화번호가 노출되던 우회 수정, 입력/저장 전화번호는 `kr_phone_digits`로 같은 규칙 정규화(+82/하이픈/공백). ② 대기자 승격(cancel_reservation/update_class_safe)이 예약과 같은 자격(active·횟수 NULL 허용·만료 NULL 허용·시작일·현재 수업의 `is_membership_eligible_for_class`)으로 재검증.
- **membership_consumed 일관성**: 대기→확정 승격(cancel_reservation/update_class_safe)이 차감은 하면서 consumed를 false로 두던 모순(휴무일 수강권 복구·휴무 알림이 이 컬럼으로 판정)을 같은 성공 경로에서 true로 수정(`fix_grant_schedule_and_kst_dates_20261003.sql`). reserve_class의 대기 insert가 컬럼 기본값(true)으로 저장되던 것을 false로 명시(`fix_waitlist_membership_consumed_20261003.sql`, 이미 적용된 integrity SQL은 수정하지 않음). 진단: `diagnose_membership_consumed_20261003.sql`(읽기 전용).
- **verify SQL formatting-safe(2026-10-03)**: Production 적용 후 verify가 함수 정의의 공백/줄바꿈/`public.` 접두사 차이로 false-negative를 내던 것을 수정 — `verify_waitlist_membership_consumed`, `verify_grant_schedule_and_kst_dates`, `verify_member_candidate_search`가 정의를 소문자·주석 제거·공백 제거·`public.` 제거로 정규화한 뒤 `position()`으로 의미 단위를 검사(권한/search_path는 pg_proc로 직접). migration 로직 변경 없음.
- **Universal Link**: 코드/설정 결함 없음(수정 없음) — 진단 절차는 `docs/UNIVERSAL_LINK_DIAGNOSIS_20261003.md`.

## 2026-10-03 — 코드 리뷰 보완 (Web + SQL 파일)
- 소셜 가입 gate: 전화번호는 있지만 이름이 합성/미등록인 기존 소셜 회원에게 "이름만" 받는 gate 추가(전화 인증 재요구 없음, 저장된 phone 불변). 대표 프로필 → accounts 순서로 저장하고 둘 다 성공해야 완료.
- 일괄 예약조건: 요일 고정 수강권이 요청 요일 전체를 받을 수 없으면 일부만 넣지 않고 DB write 전에 전체 차단(preflight). 이미 같은 조건이 있으면 정상(중복 생성 없음). 일괄 시트도 현재 센터 수업 목록을 새로 읽음(stale 방지).
- 진도 7단계 SQL: 센터별 `pg_advisory_xact_lock`으로 구조 변경 직렬화(순환 race 방지). 적용 전 점검용 읽기 전용 `verify_progress_category_tree_20261003.sql` 추가. Production 적용 완료.
- 센터 상세: 공유 버튼을 센터명과 같은 row 오른쪽으로 이동.

## 2026-10-03 — 회원 "수강권 · 상품 구매" sheet 정리 (Web)
- 검색/필터 뒤 네모 띠: `.catalog-filter`가 카드 토큰(`--card-bg`)을 쓰는데 sheet 바탕은 `--bg`라 다크에서 별도 패널처럼 보였음 → sheet 범위에서만 `--bg`로 통일(관리자 페이지 공용 스타일은 유지). 두 chip 행은 같은 높이(36px)/padding/gap/시작 x, 좁으면 wrap.
- 예약조건: 카드에 전부 펼치던 것을 기본 collapsed accordion(상품별 독립, aria-expanded/controls)으로 변경, 요약 1줄("예약조건 N개 · 월~일"). 월→일 정렬/요일 그룹/한 조건 한 row — `lib/ruleDisplay.ts`.

## 2026-10-03 — 출시 전 실기기 QA 후속 배치
- Google 로그인 crash(TestFlight 1.0.2(5), `GIDSignIn.m:739`): Info.plist `CFBundleURLTypes`에 Google reversed URL scheme 영구 반영 + `GoogleSignInPlugin.swift`가 scheme 누락 시 crash 대신 `missing_url_scheme`로 reject. (Native — 다음 빌드)
- 뒤로가기 white flash: html/body background transition(라이트→다크 페이드) 제거, 테마 스크립트를 `<head>`로 이동 + `colorScheme` 즉시 설정. (Web)
- 수강권 관리: 선택 모드에서 "예약조건 일괄 설정"(기존 조건 시트 재사용, 요일 고정 수강권/중복 조건 건너뜀, 일부 실패 보고). (Web)
- 진도 분류: 최대 7단계 tree + 접기/펼치기, 정렬 CSS 통일, 기록 화면 재귀 선택/경로 표시. DB 방어 트리거는 `fix_progress_category_tree_20261003.sql`(Production 적용 완료, rollback 동봉). (Web + SQL)
- 회원 이름: 합성 handle은 "이름 미등록"으로 표시, 소셜 가입 마무리 모달에서 실명 입력 필수. (Web)
- 회원 목록: 수강권 이력이 없는 등록 회원도 목록에 표시(등록 직후 안 보이던 문제). (Web)

## 2026-10-03 — 예약 무결성 Release Blocker 수정(SQL)
- `fix_reservation_integrity_20261003.sql`(+rollback/verify): ① 서버 자격 판정의 수업명 비교를 LIKE → 정확 일치(UI와 동일, wildcard 악용 차단) ② 'selected' 수업의 예약조건 override 제거(수업 정책 AND 예약조건 AND bound) ③ 서버에서도 product_kind='pass' 강제(goods membership 예약/차감 차단, product_id 없는 legacy는 보존) ④ reservations 직접 UPDATE를 authenticated의 member_memo 컬럼으로만 제한(+anon 쓰기 권한 회수) ⑤ 회원 예약 자격 날짜를 KST 기준으로 통일 ⑥ is_membership_eligible_for_class PUBLIC/anon 실행 회수.
- 앱 코드 변경 없음(직접 UPDATE는 lib/mypage.ts의 member_memo 하나뿐임을 테스트로 고정). Production 적용 및 verify(APPLIED) 완료.

## 2026-10-02 — 관리자 알림: 회원 셀프 환불 완료(SQL 파일만 작성, 미실행)
- `fix_refund_manager_notification_20261002.sql`: memberships.status→refunded commit 시 센터 active 관리자별 `refund_completed` 1건(deferred constraint trigger + 마커 PK, 알림 실패는 환불을 막지 않음). OS 푸시 코드는 새로 만들지 않았다 — 기존 send-web-push가 kind 필터 없이 pushed_at IS NULL 행을 처리하므로 기존 push pipeline이 활성이면 refund_completed도 푸시 대상이다.
- `push_notification` 실행 권한을 public/anon/authenticated에서 회수(클라이언트 직접 호출처 없음, 호출 함수 9개는 모두 SECURITY DEFINER).
- build 정상화: 운영자 센터 검색 helper를 page.tsx에서 `lib/adminCenterSearch.ts`로 이동(동작 변경 없음).

## 2026-10-02 — iOS 체감 성능 배치(감사: docs/performance-audit-20261002.md)
- 내부 이동 184곳 `<a>` → `<Link prefetch={false}>`(전체 리로드 제거, 결제/로그인/OAuth/세션 리셋/onClick 이동은 유지), Toss SDK 전역 로드 제거(결제 화면 온디맨드), ManagerNav 권한 재조회 60초 TTL.
- 목록 썸네일 lazy/async, visualViewport(키보드) burst를 rAF로 합치기.
- 절제된 native polish: Haptics(예약 완료/취소/결제 완료만), Network 오프라인 배너, Share(센터 공유). 새 plugin은 Capacitor 8 공식(`@capacitor/haptics|network|share`) — 새 TestFlight 빌드 필요, 구버전 앱/웹은 fallback.

## 2026-10-02 — 카카오페이/토스페이 결제수단 사용자 UI 비노출(구현 보존, SQL/native 변경 없음)
- `lib/payMethods.ts`의 `HIDDEN_PAY_METHOD_IDS`로 checkout/cart 공통으로 kakao/toss를 숨긴다(센터 설정·stale 선택값과 무관). 다시 노출하려면 배열에서 id만 제거. Toss 연동/서버 lifecycle은 그대로.

## 2026-10-02 — iOS 결제 복귀 Universal Link(앱으로 복귀, Safari는 fallback 유지)
- Associated Domains(`applinks:mwhabit.com`) + AASA(`/.well-known/apple-app-site-association`, success/fail 두 경로만) + CapacitorBootstrap의 appUrlOpen/getLaunchUrl 처리(`lib/paymentUniversalLink.ts`, 허용 URL만 앱 WebView에서 열기). 결제 lifecycle/콜백 페이지 변경 없음. 새 TestFlight 빌드 필요.

## 2026-10-02 — success 콜백 일시 오류 bounded retry(코드만)
- 외부 Safari의 return/confirm 호출이 네트워크 오류(status 0)/5xx로 실패하면 최대 2회 재시도(총 3회). 400/401/403/409는 재시도 없음. 서버 core는 멱등이라 동일 요청 재전송이 안전.

## 2026-10-02 — iOS 외부 Safari 결제 복귀 세션 분리 수정(코드만, SQL/native 변경 없음)
- 토스 success/fail 콜백이 외부 Safari에서 열려 앱의 Supabase 세션이 없어 401이 나던 문제: 결제 시작 때 서버가 주문 전용 서명 복귀 토큰(short-lived, order-bound, 15분)을 발급(`/api/payments/return-token`, Bearer 필수)하고, 콜백은 `/api/payments/return/confirm|cancel`로 토큰 검증 후 기존 결제 core를 재사용한다. 로그인 토큰은 URL에 싣지 않는다.
- 앱 복귀(visibility/focus) 시 pending PG 주문 상태를 최대 5회 확인해 완료/취소 화면에 반영. 새 서버 환경변수 `PAYMENT_RETURN_TOKEN_SECRET`(값은 저장소에 없음) 필요.

## 2026-10-02 — PG 환불 provider 경계 명시(코드만, SQL 변경 없음)
- handleRefund: 외부 취소는 toss && 금액>0만. portone && 금액>0은 토스 API·환불 표시·DB 환불 없이 501 `portone_refund_unsupported`로 fail closed(PortOne 연동 미구현). portone 0원은 DB-only 환불, direct/manual/mock/null은 기존 동작.

## 2026-10-02 — 환불 완료 직후 예약 race 차단(SQL 파일 갱신만, 미실행)
- reservations 트리거가 같은 FOR UPDATE 조회에서 memberships.status와 pg_refund_started_at을 함께 읽는다. 환불 core가 `status='refunded'` + 표시 해제를 한 UPDATE로 처리하므로, 잠금을 기다리다 깨어난 예약도 active가 아닌 수강권(refunded/paused/expired 등)이면 "사용할 수 없는 수강권이에요"로 거부된다(direct/manual 환불 포함).

## 2026-10-02 — PG 결제 동시성 보완(SQL 파일 갱신만, 미실행 / Toss 실호출 없음)
- confirm: DB 주문이 cancelled인데 토스가 DONE으로 남은 경우(취소·승인 경합) — 토스 confirm을 다시 호출하지 않고 조회만 해서, 주문/금액이 정확히 일치할 때만 승인을 취소한다(불일치는 payment_mismatch, 조회 실패는 state_unknown). 취소된 주문을 dbConfirm으로 되살리지 않는다.
- reservations 트리거를 BEFORE INSERT OR UPDATE OF status, membership_id로 확장하고 수강권 행을 FOR UPDATE로 잠근 뒤 환불 표시를 확인(pg_refund_begin과 같은 잠금으로 직렬화). 대기→확정 승격/취소 복구/잠긴 수강권으로의 변경도 차단, cancelled로 가는 경로는 허용.
- 셀프 환불의 "미사용" 판정(_refund_block_reason)이 횟수 소비 + 현재 활성 예약(confirmed/waitlisted/attended/no_show)을 함께 본다(무제한권/대기 포함, 취소된 예약은 제외). direct/manual 환불에도 동일 적용.
- 동시성 Production QA 후보 `qa:production:pg-refund-lock`(실행 안 함).

## 2026-10-02 — PG 결제 라이프사이클 정합성 보완(SQL 파일 갱신만, 미실행 / Toss 실호출 없음)
- confirm: 토스가 ALREADY_PROCESSED/ALREADY_CANCELED를 돌려주면 토스 실제 상태를 조회해 DB를 수렴시킨다(DONE+주문/금액 일치 → DB 확정, CANCELED → 주문 cancelled + 포인트 복원, 그 외/조회 실패 → state_unknown + 로그, 임의 승인·취소 없음).
- 보상 취소 후 DB 주문 정리 실패는 최대 1회 재시도하고, 그래도 실패하면 `payment_compensated_db_cleanup_failed` + `PG_COMPENSATION_DB_CLEANUP_FAILED` 로그로 구분한다.
- 환불 TOCTOU 차단: memberships.pg_refund_started_at(서버 전용 표시) + pg_refund_begin/release. 표시 중에는 횟수 차감/새 예약을 DB 트리거가 거부하고, 환불 core는 24시간 조건만 건너뛰며 "이미 사용"은 항상 확인한다.

## 2026-10-02 — 실 PG 결제 서버 라이프사이클 보완(SQL 파일만 작성, 미실행 / Toss 실호출 없음)
- `/api/payments/cancel`: 인증 없이 service_role로 cancel_real_payment를 호출하던 문제 수정 — Bearer 로그인 검증(401), 본인 주문만(pg_order_context), pending 상태만, 발급된 주문 거부.
- `/api/payments/confirm`: 로그인/소유권/금액·상태 검증 후 토스 승인(금액은 DB 주문 값) → confirm_real_payment. 승인 성공 후 DB 확정이 실패하면 서버가 토스 보상 취소 1회(커밋 여부 재확인, 보상 실패 시 `[PG_COMPENSATION_FAILED]` 로그와 명확한 오류).
- 신규 `/api/payments/refund`: 브라우저의 refund_membership 직접 호출을 대체 — 실 PG 주문은 토스 취소 → DB 환불(쿠폰/포인트 복원), direct/manual/mock은 기존 DB 환불. 토스 취소 후 DB 실패는 재요청으로 이어서 마무리.
- `fix_pg_payment_lifecycle.sql`(+rollback): 환불 core/서버 전용 함수, 브라우저 refund_membership의 PG 주문 거부, cancel_real_payment/_issue_membership_and_record_payment search_path 고정,
  confirm_test_payment(Mock)를 내부 QA 센터로 제한(회원이 mock 주문으로 결제 없이 수강권을 받던 경로 차단), 회원 INSERT 주문의 verified/status 서버 고정.
## 2026-10-02 — 강사 setter 3종의 담당 강사 대상 서버 검증(SQL 파일 갱신만, 미실행)
- set_class_trainers_safe / _bulk_safe / _for_group_safe가 SECURITY DEFINER로 class_trainers RLS("그 수업 센터의 active manager_centers 스태프만")를 우회하던 문제 — p_account_ids를 센터의 active 스태프로 전부 검증(일반 회원/다른 센터/비활성/없는 id/null은 전체 거부, "이 센터의 활성 스태프만 담당 강사로 지정할 수 있어요")한 뒤, 중복 제거한 검증된 배열로만 INSERT. 검증은 DELETE/INSERT보다 먼저, 플랫폼 관리자도 동일.

## 2026-10-02 — 강사 bulk/group RPC 교차 센터 차단 + 요일 선택형 미설정 관리자 UX(SQL 파일 갱신만, 미실행)
- set_class_trainers_bulk_safe / set_class_trainers_for_group_safe: 첫 수업의 센터 권한만 확인한 뒤 배열 전체를 SECURITY DEFINER로 수정하던 문제 차단 — 모든 수업 존재 + 같은 센터(group은 같은 반복 그룹, null 불가)를 DELETE/INSERT보다 먼저 검증하고 검증된 id 집합으로만 수정.
- 요일 선택형 수강권에 요일 예약조건이 0개면 카드에 "회원이 구매할 수 없는 상태" 안내 + 예약조건 추가 버튼, 저장 직후 안내 토스트와 기존 예약조건 추가 시트를 바로 연다(요일/시간 데이터는 관리자가 직접 등록).

## 2026-10-02 — 관리자/수업/회원 예약 UX 보완(SQL 파일만 작성, 미실행)
- 상품 관리·수강권 관리: "선택" 모드로 여러 항목을 체크해 한 번에 삭제(전체 선택/해제, 확인 후 소프트 삭제 is_active=false, 같은 센터 한정 단일 UPDATE — 단건 삭제와 같은 pass.update RLS).
- 요일/시간 선택형 수강권: 구매 화면에서 후보 0개/조회 실패/공개 목록 모델이면 조용히 숨기지 않고 안내 + 구매 차단(direct/PG 분기 전), 관리자 카드에 "예약조건 필요" 표시, 서버(orders BEFORE INSERT)가 선택을 강제.
  Production 실제 원인: 요일 선택형으로 저장된 활성 수강권의 예약조건(요일)이 0개였다.
- 반복 수업 "모든 반복 수업에 적용": 사용자가 바꾼 예약 가능 수강권 설정도 그룹 전체에 같은 트랜잭션으로 적용(update_class_group_safe 확장), 바꾸지 않으면 기존 그룹 설정 보존.
- 회원 예약 카드: 센터 · 강사 · 룸을 한 줄 meta로 표시(룸 임베드 객체/배열 모두 처리, 빈 구분자 없음), 확인 시트 부제도 정리.
- 담당 강사: 선택한 순서를 class_trainers.sort_order로 저장/조회(class_trainer_names ORDER BY), 수정 화면에 "표시 순서 미리보기".
- SQL: `fix_manager_product_class_ux_20261002.sql` / `rollback_fix_manager_product_class_ux_20261002.sql`.

## 2026-10-02 — 주문 포인트 라이프사이클 보완(적용 전 보안/정합성 갭)
- point_transactions "매니저 포인트 등록" INSERT 정책을 order_id/reverses_id가 null인 수기 조정으로 축소(주문 연계 차감/복원 행 위조로 unique 구조를 선점하는 경로 차단, rollback은 적용 전 정책 복원).
- orders 상태 전이를 허용표로 명시(pending→paid|done|cancelled, paid→done|cancelled) — paid→pending 등 역전이 차단. confirm_real_payment에 search_path 고정. QA CASE 11/12 추가(실행 안 함).

## 2026-10-02 — 주문 포인트 생명주기: 취소/전체 환불 시 정확히 1회 복원(SQL 파일만 작성, 미실행)
- 감사: 주문 취소(회원 UPDATE·관리자·cancel_real_payment)와 refund_membership 모두 차감된 포인트를 복원하지 않았고, use_points는 주문당 중복 차감이 가능했으며, fulfill_order/confirm_real_payment는 cancelled 주문을 재발급할 수 있었다. 토스 failUrl 페이지는 주문을 정리하지 않아 재시도 시 포인트가 이중 차감될 수 있었다.
- `fix_order_point_lifecycle.sql`(+rollback): point_transactions.reverses_id + unique 인덱스(복원 1회, 주문당 차감 1행), 내부 헬퍼 `_restore_order_points`, orders 상태 전이 가드/취소 시 복원 트리거, use_points 방어, refund_membership 포인트 복원, cancelled 재발급 차단.
- 클라이언트: `/checkout/fail`과 checkout 오류 경로가 방금 만든 내 pending 주문을 정리(`cancelMyPendingOrderQuietly`, 복원은 DB 트리거). `npm run qa:production:points` 준비(실행 안 함).

## 2026-10-02 — 관리자 수강권 만료일 연장(SQL 파일만 작성, 미실행)
- 새 권한 `customer.member.pass_expiry.update`(수강권 만료일 연장, 부모 `pass_detail`): 기존 역할/개인 권한에 자동 부여하지 않아 SQL 적용 직후엔 오너만 가능, 이후 권한 카탈로그 UI로 위임.
- `manager_extend_membership_expiry` RPC(행 잠금, 수강권 행의 center로 서버 권한 검증, 연장만 허용, goods/무제한/환불·이관 제외, admin_action_logs 기록) + `memberships.expires_at` 직접 UPDATE 차단 트리거(pass_detail/issue_pass 우회 방지).
  휴면 복귀 기간 연장은 같은 가드를 통과하도록 `extend_passes_after_dormant` RPC로 이동(함수 없으면 기존 경로 폴백).
- 회원 상세 "보유 수강권"에 연장 버튼/시트(N일·날짜 지정, 미리보기, 사유, 확인). `add_membership_expiry_extension.sql` / `rollback_…` 작성, `npm run qa:production:membership-expiry` 준비(실행 안 함).

## 2026-10-02 — Production QA 시나리오: 센터 쿠폰 주문 → 서버 검증 → 발급 → 사용 처리 → 방어
- `npm run qa:production:coupon`(실행 전 별도 승인): 쿠폰 지급/주문(checkout과 같은 amount·discountAmount·memberCouponId) → 확정 전 쿠폰 available → 확정 후 수강권 1건·결제(할인 후 금액)·쿠폰 used+order_id,
  재사용/금액 변조/다른 상품 전용 쿠폰 거부 검증. 이번 runId 데이터만 정리(결제→수강권→주문→지급쿠폰→적용대상→쿠폰→상품).

## 2026-10-02 — Production QA 시나리오: 직접결제 주문 → 관리자 확정·발급
- `npm run qa:production:direct-payment`(실행 전 별도 승인): 회원 `createOrder`(direct) → pending 상태/미발급 확인 → QA 매니저 `updateOrderStatus('done')`(fulfill_order) → 수강권 1건·결제 1건·중복 확정 방지 검증. 쿠폰 없음, 이번 runId 데이터만 정리.

## 2026-10-02 — Production 격리 QA 기반(코드 + SQL 준비, 실행 안 함)
- `tests/qa/`: Production 전용 QA runner(안전장치 `QA_TARGET_PROJECT_REF`/`QA_PRODUCTION_ACK=1`, runId 기반 정리, 센터/회원 bootstrap을 시나리오와 분리),
  시나리오 `qa:production:goods`(예약 시 대여상품 4→3, 취소 시 3→4 복원)와 `qa:production:visibility`(QA 센터 숨김 검증). 기본 test/integration에서는 실행되지 않음.
- `add_internal_qa_center_flag.sql`(**production 미실행**): `centers.is_internal` + 정책/RPC로 QA 센터를 approved 상태로 두되 일반 사용자/anon에게 숨김.

## 2026-10-02 — Preview QA UI 보정(가격표 편집기·수강권 카드·그룹 필터)
- 가격표 편집기: "기준 1회 가격" 입력과 "가격 채우기" 버튼 높이(44px)·중앙선 정렬, "판매 최대 횟수" 문구를 `[N] 회  최대 100회`로 단순화(상한 로직 불변).
- `/manager/membership-rules` 수강권 카드: 정보(제목/badge/가격 요약)를 전체 폭으로, 판매정지·수정·복제·삭제는 정보 아래 별도 액션 행(한 줄, 좁은 화면 2×2)으로 분리해 이름·그룹명이 한 글자씩 세로로 깨지던 문제 수정.
- 관리자 화면의 그룹 필터 chip을 밑줄 탭 대신 pill로 통일(`.manager-v3-content`에만 적용, 회원 구매 sheet 등은 영향 없음). UI-only, SQL 없음.

## 2026-10-02 — 수업 등록: 한 날 여러 타임 + 관리자 캘린더 선택 날짜 외곽 네모 제거
- 새 수업 등록에서 "+ 시간 추가"로 같은 수업을 하루에 여러 타임 등록(단일 날짜 / 매주 반복 / 요일별로 다르게 — 요일마다 타임 개수 달라도 됨).
  기존 `create_recurring_classes_safe` 한 번(=한 트랜잭션)으로 날짜 × 타임 수만큼 생성, 한 등록 작업은 하나의 `recurring_group_id`. DB/SQL 변경 없음.
  수강권·강사는 생성된 모든 수업에 bulk 적용, 미리보기/토스트는 실제 개수. 같은 날 여러 타임 그룹에서 "시간도 함께 변경"은 편집한 타임 시리즈에만 적용(타임끼리 덮어쓰기 방지).
- 관리자 수업 캘린더: 선택 날짜의 외곽 직사각형(전역 `button:focus-visible` outline) 제거, 키보드 포커스는 날짜 원형 링으로 이동(접근성 유지).

## 2026-10-02 — 횟수 선택형 가격표 편집기 개선(최대 횟수 동적 행 + 레이아웃)
- 1~12회 고정 → "판매 최대 횟수" 입력(기본 12, 상한 100)에 맞춰 행 생성/확장/축소(`resizeTierDrafts`). 기존에 저장된 12회 초과 가격표도 편집 시 잘리지 않고,
  줄일 때 판매 중인 큰 회차 가격이 있으면 조용히 지우지 않고 경고(체크 해제/가격 삭제 후 축소).
- 가격 input이 남는 공간을 모두 차지하도록 행 비율 조정, "기본 가격 채우기" 버튼 축소(좁은 화면 세로 배치)로 가로 스크롤 제거. SQL/서버 변경 없음.

## 2026-10-01 — "모든 반복 수업에 적용" 실제 반영 보강
- 원인: `update_class_group_safe`가 title/정원/시간만 받아 소개·룸·마감·취소/상품 허용은 그룹에 반영되지 않았고, 정원은 편집 중인 수업 값이 그룹 전체에 강제됐으며,
  전체 적용 ON이면 편집 중인 수업 자신의 날짜/시간 변경까지 버려졌다("시간도 함께 변경" OFF 기본). → 사용자가 바꾼 공통 필드만(diff) 선택 키로 보내고 서버가 같은
  center + recurring_group_id 범위만 한 문장으로 갱신(`fix_recurring_class_description_and_group_update.sql` 보강, **production 미실행**). 수정 개수 불일치는 오류, 성공 시 "반복 수업 N개를 수정했어요".

## 2026-10-01 — 수강권/상품 "구매 횟수 선택 + 회차별 가격표" + 수강권·상품 검색/필터
- 신규 SQL `add_selectable_count_pricing.sql`(**production 미실행**): `products.purchase_count_selectable` + child 테이블 `product_count_prices`
  (unique(product_id,count), price>0, 가격표에 있는 회차만 구매 가능, 쓰기는 `set_product_count_prices()` RPC만). 선택형의 `products.price`는 최저가 호환 값.
  주문은 `orders.selected_count`/`product_amount_snapshot`(서버 트리거가 가격표에서 확정, 이후 가격표를 바꿔도 기존 주문 불변)로 snapshot,
  발급 횟수=selected_count. max_quantity("판매 가능 개수")와 무관. 기존 1~12회 상품은 자동 병합/삭제하지 않음(후보 SELECT만 SQL 주석).
- 관리자: `/manager/goods`·`/manager/membership-rules`에 "고정 / 구매자가 횟수 선택" + 회차별 가격 편집기(기본 가격 채우기), 회원 상세 지급도 가격표 사용.
- 회원: 선택형은 한 row("1~12회 선택 · 6,000원부터" → 횟수 선택 시 가격), 공개 `/products` 요약, 장바구니(상품+사이즈당 한 선택 row)·체크아웃·직접결제 연동.
- "N개 남음" badge → 보조 줄 "판매 가능 N개". 검색/필터(`lib/catalogFilter.ts`, `CatalogSearchFilter`): 회원 구매 sheet(전체/수강권/상품 + group_label 동적 chip + 검색, AND), 관리자 수강권 설정/상품 검색.

## 2026-10-01 — 관리자 회원 상세: 수강권 지급 / 상품 지급 분리 + 서버 원자 지급
- 회원 상세의 통합 "수강권/상품 지급" 버튼 → 보유 수강권/보유 상품 섹션별 "+ 수강권 지급" / "+ 상품 지급"(0개여도 섹션·버튼 유지).
  상품 시트는 goods만(활성이면 판매중지도 가능), 수강권 시트는 판매중 non-goods만. sizes가 있는 상품은 사이즈 필수(`memberships.selected_size`).
- 지급을 `manager_grant_product()` RPC(`add_manager_grant_product_rpc.sql`, **production 미실행**)로 통일 — 권한·같은 센터·사이즈·요일/시간·판매수량 검증 +
  memberships/payments 한 트랜잭션(예전엔 클라이언트 2단계 INSERT + 실패 시 수동 DELETE). goods 매출은 `revenue_category='etc'`, 0원은 `service`.
  RPC 미적용 환경에서는 기존 경로로 폴백. 직접배치(수업)와는 분리 유지.

## 2026-10-01 — main merge 전 마지막 안전 보강 2건
- **마지막 활성 owner UPDATE 강등 차단**: `fix_manager_centers_rls_recursion_final.sql`에 BEFORE UPDATE 트리거
  `manager_centers_protect_last_owner` 추가(센터별 advisory lock, 다른 활성 owner가 있으면 강등 허용).
- **자동결제 OFF 안전화**: `NEXT_PUBLIC_BILLING_ENABLED`가 "true"가 아니면 `/api/billing/charge-due`는 cron 인증 후
  `200 {ok:true, skipped:"billing_disabled"}`로 종료(Toss 시크릿/DB/청구 없음), `/api/billing/confirm`은 Toss 호출·시크릿
  확인 전에 403(운영자 지정 토스 심사 센터만 예외). `TOSS_BILLING_SECRET_KEY`는 자동결제가 실제로 켜질 때만 필요.

## 2026-10-01 — 실사용 QA 10건 + 예약 목록 룸 표시 + 공용 Bottom Sheet drag-dismiss

신규 SQL 4쌍(전부 **production 미실행**, 실행 순서는 최종 보고 참고): `fix_order_issuance_and_auto_booking.sql`,
`add_reservation_goods_usage.sql`, `fix_recurring_class_description_and_group_update.sql`,
`fix_manager_centers_rls_recursion_final.sql`(+ 각 `rollback_*`).
- **자동예약(QA 1/4B)**: 만료일·시작일을 KST 날짜로 비교(예전 UTC 날짜), 만료일 밖 수업은 횟수가 남아도 예약하지 않음.
  수동예약과 같은 `is_membership_eligible_for_class()` 사용(bound 요일·시간 반영) — 구매 시 요일 선택 상품은
  `auto_book_days`가 null이라 자동예약이 항상 `not_weekday_pass`로 끝나던 것이 승인 후 미예약의 원인.
  `unplaced_weekday_passes()`가 만료 여부/재시도 가능 여부/사유 코드를 반환, 만료된 수강권은 "다시 배치" 비활성.
- **주문 발급(QA 3/4B)**: 직접결제 `fulfill_order()`가 할인 후 금액을 상품 원가와 비교해 거절하던 문제 →
  PG 경로와 같은 `_order_expected_amount()`(상품가 − 서버 검증 센터쿠폰 − 원장 확인 포인트)로 통일. 직접결제도 센터
  쿠폰 사용 처리. 자동예약은 공통 헬퍼로 두 경로(직접/PG) 모두 실행하고 `exception when others then null` 삼킴 제거 —
  결과(`auto_book_requested/auto_booked_count/unplaced_count/auto_book_reason/auto_book_error`) 반환, 관리자 토스트에 표시.
  주문의 선택 사이즈를 `memberships.selected_size`로 복사.
- **쿠폰(QA 2)**: 하드코딩 WELCOME/FIGURE10 및 결제/장바구니 데모 쿠폰 UI 제거(DB 행 아님 — DB 삭제 SQL 없음).
  센터 쿠폰(coupons/member_coupons) 흐름 유지, 쿠폰이 없으면 영역 숨김.
- **PG 게이트**: `lib/payMethods.ts`로 checkout·cart 공통 — `NEXT_PUBLIC_PG_CHECKOUT_ENABLED`가 정확히 true가 아니면 direct만
  (센터 pay_methods와 무관, 기본 direct). `/api/payments/confirm`도 같은 조건으로 서버에서 차단(심사관 override 계정만 예외).
- **대여상품(QA 5/6)**: `reserve_with_goods()`로 수강권+상품 차감을 원자적으로 처리, `reservation_goods_usages`로 추적,
  취소/대기승격은 트리거로 정확히 1회 복원/차감. 관리자 예약자 목록에 "상품명 사이즈" 표시.
- **반복수업(QA 7/10)**: 반복 생성 payload에 `description` 누락(두 경로 + RPC INSERT) 수정. "모든 반복 수업에 적용"은
  공통 속성(수업명·소개·정원·강사)만 반영하고 날짜·시간은 유지, "시간도 함께 변경"은 별도 옵션(기본 OFF).
- **메모(QA 8)**: 수업 수정 하단 "메모" = `schedule_memos`(관리자 내부 메모) → 라벨 "관리자 메모" + 비공개 안내.
- **스태프 RLS(QA 9)**: 라이브에 남아 있던 `매니저센터 생성` 정책의 manager_centers raw self-subquery가 재귀 원인 →
  헬퍼 기반으로 교체, owner 역할 부여·오너 행 수정/삭제는 오너만, 마지막 오너 삭제 금지.
- **예약 화면(QA 4/5)**: 목록 카드에 룸 이름(`rooms(name)`는 이미 조회 중이었고 목록 render만 누락), 배지/버튼 겹침 정리,
  예약·취소 후 수강권/상품 잔여를 항상 재조회(stale "4회 남음" 해결).
- **공용 Bottom Sheet**: `lib/sheetDrag.ts` + `SheetOverlay` — handle에서 시작한 drag만 dismiss, slide-out 후 onClose 1회,
  reduced-motion/중복 pointer/nested/저장 중 차단 대응. 수업 수정 sheet의 로컬 drag 코드는 공용 구현으로 승격.

## 2026-10-01 — 토스페이먼츠 전자결제 심사 대응: 공개 상품 안내·사업자 표시·약관 정정

심사용 홈페이지 점검에서 확인된 4건. 결제/빌링 로직은 변경 없음.
- **상호 정정**: `BUSINESS_INFO.companyName` "손장욱"(대표자 이름) → "모하빗". 서비스명=모하빗,
  상호=모하빗, 대표자=손장욱으로 구분(사업자 정보 페이지는 같은 값을 그대로 사용).
- **홈 footer**: 상호·대표자·사업자등록번호·통신판매업 신고번호·고객센터를 직접 표시(주소·이메일은
  기존 정책대로 `/legal/business`에서만). 기존 법적 링크 유지 + "판매 상품" 링크 추가.
- **비로그인 상품 조회**: `fetch_purchasable_products()`는 anon revoke라 비로그인 시 센터 화면이
  통째로 "찾을 수 없어요"가 됐다. 기존 RPC/권한은 그대로 두고 공개 전용 `fetch_public_storefront_products()`
  (`add_public_storefront_products.sql`, **production 미실행**)를 추가 — 승인 센터·활성·판매중·
  전체공개(`visibility_type='all'`) 상품만, 최소 컬럼. 로그인 회원은 기존 RPC 그대로.
  구매(checkout)는 여전히 로그인 필요. `fetchCenterProducts`가 세션 유무로 경로를 나눈다.
- **공개 `/products`**: 로그인 없이 센터별 판매 상품(센터명/상품명/가격/횟수/설명) 목록, 센터 링크
  `/center/{id}?buy=1`. 상품 없는 센터는 렌더하지 않음.
- **약관/개인정보처리방침**: "우리동네 클래스" → "모하빗", "センター" → "센터", 사업 주체 표기를
  "모하빗(대표자 손장욱, 이하 회사)"로 정리(개인정보 보호책임자 성명은 유지).

## 2026-10-01 — `add_weekday_time_fixed_memberships.sql` 재작성(라이브 정의 기준)

처음 버전은 저장소의 옛 migration 파일을 기준으로 함수 5개를 다시 써서 라이브 DB와 어긋났다
(실행 시 `42P13` — `usable_memberships_for_classes`의 라이브 전용 `issued_at` 반환 컬럼 누락. 에러로
전체가 롤백돼 DB는 변경되지 않았음을 확인). 그대로 적용됐다면 `_issue_membership_and_record_payment`의
쿠폰 검증/사용 처리·구매 자격 재검증·`payments.order_id`, `usable_memberships*`의
`pass_selection_mode`/`starts_at` 조건이 옛 버전으로 되돌아갈 뻔했다. 지금은 라이브 DB에서
`pg_get_functiondef`로 읽은 실제 정의에 요일/시간 조건(INSERT 컬럼 포함)만 추가했고, 롤백 SQL도
"적용 전 라이브 정의"로 복원한다. 정적 테스트에 라이브 로직 보존 검사 추가.

## 2026-10-01 — 센터 구독 자동결제 Toss 시크릿 키 분리 (`TOSS_BILLING_SECRET_KEY`)

센터 플랫폼 구독(자동결제) route 두 개(`app/api/billing/confirm`, `app/api/billing/charge-due`)가
일반 회원 결제와 같은 `TOSS_SECRET_KEY`를 쓰던 것을 `TOSS_BILLING_SECRET_KEY`로 분리(토스
자동결제 계약 키가 별도). 회원 결제(`app/api/payments/*`)는 `TOSS_SECRET_KEY` 그대로, billing
business logic 변경 없음. 키가 없을 때 오류 메시지는 "결제 서버 설정이 없어요(TOSS_BILLING_SECRET_KEY)".
**배포 시 Vercel에 `TOSS_BILLING_SECRET_KEY`를 등록해야 한다**(미등록이면 billing route 500).

## 2026-10-01 — 플랫폼 구독 결제 QA 후속: 성공 안내 색상 + 구독 취소 UI 정리

실제 QA(월 100원, 카드 등록 → 첫 결제 성공 → active, 다음 결제일 2026-11-01)에서 확인된 UI
문제 2건. 결제/빌링 로직(billing key, /api/billing/confirm, next_billing_date, 카드 저장,
정기결제)은 건드리지 않음.
- **안내 메시지 종류 구분**: `billingNotice`가 성공/실패/진행중 모두 같은 빨간 `error-toast`를
  써서 "카드 등록과 첫 결제가 완료돼서 구독이 시작됐어요."가 오류처럼 보였다. `{ type:
  success|error|info, message }`로 바꾸고 success/info는 새 `.status-toast`(기존 `--success`/
  `--info` 토큰 재사용, `role="status"`, 성공엔 체크 아이콘), error는 기존 `error-toast`
  (`role="alert"`) 유지. 닫기 X는 모두 유지.
- **구독 취소 UI**: 왼쪽 아래에 단독으로 떠 있던 버튼을 다른 set-row와 같은 "구독 관리" 행
  (왼쪽 label+설명 / 오른쪽 버튼, 좁은 화면에선 줄바꿈)으로 정리. 버튼은 기존
  `quiet-action danger`(danger 글자+테두리, 44px) — solid 빨강 아님.
- **취소 확인 문구**: "구독을 취소할까요? / 이미 결제한 이용 기간까지는 계속 사용할 수 있어요 /
  다음 결제일부터 자동결제가 중단돼요". `appConfirm`은 message만 받고 버튼 라벨 커스텀을
  지원하지 않아 API 확장 없이 문구만 변경(확인 버튼은 "취소" 단어 때문에 자동 danger).
- 상태별(active/past_due/payment_failed/pending_billing_setup/canceled) 버튼·정책은 기존 그대로.

## 2026-10-01 — 구매 시 요일/시간 선택형 수강권 + 수강권 UX 개선/복제 (Batch C)

DB 스키마 변경 필요(SQL 준비만, production 미실행 — `add_weekday_time_fixed_memberships.sql`/
`rollback_add_weekday_time_fixed_memberships.sql`). 기존 기능 사전 조사 결과, 두 가지
비슷해 보이지만 다른 기존 기능을 확인하고 재사용했다:
- `products.auto_book_days`(요일반 자동예약)는 상품 전체에 동일 적용되는 "자동 예약" 기능 —
  이번 기능(구매자별 선택)과 무관, 건드리지 않음.
- `membership_schedule_rules`(예약조건)는 상품 단위 요일/시간 제한 — 이번 기능은 이 테이블을
  "구매 시 고를 수 있는 후보"로 그대로 재사용한다(새 스케줄 데이터 없음).

- **상품 설정**: `products.weekday_selectable`/`time_selectable` 토글 추가(`app/manager/
  membership-rules`). 선택 후보는 새로 입력받지 않고 기존 예약조건에서 계산(`lib/passes.ts`
  `computeSelectableSchedule`).
- **구매 화면**: `app/checkout`에 요일/시간 선택 UI 추가, 선택 전에는 결제를 막는다.
- **관리자 수동 발급**: `app/manager/members`의 직접 지급 흐름에도 동일 선택 요구.
- **저장**: 구매 시 고른 값을 `orders.selected_day_of_week`/`selected_start_time`에 먼저
  저장하고, `fulfill_order()`/`_issue_membership_and_record_payment()`가 새 `memberships.
  bound_day_of_week`/`bound_start_time`으로 그대로 복사한다. 수업이 삭제/변경돼도 이 값은
  자동으로 바뀌지 않는다(회원과의 계약 조건이라는 원칙, FK 없음).
- **예약 검증(서버, 우회 불가)**: `reserve_class()`/`reserve_with_membership()`이 공용으로
  쓰는 `is_membership_eligible_for_class()`(P1-9) 한 곳에 새 AND 조건을 추가해 두 예약 RPC
  모두에 자동 적용. 화면 표시용 `usable_memberships()`/`usable_memberships_for_classes()`도
  동일 조건을 받아 "화면엔 보이는데 예약은 거부"되는 혼란을 방지.
- **기존 호환**: 새 컬럼은 전부 기본값 false/null — 기존 상품/수강권은 100% 동일하게 동작.
  마이그레이션 미실행 환경에서도(42703) 상품/체크아웃/발급 화면이 깨지지 않게 방어 처리
  (`lib/passes.ts`/`lib/center.ts`/`lib/orders.ts`/`lib/sales.ts`).
- **수강권 복제**: 수강권 목록에 "복제" 추가 — id/생성일/판매량/원본 FK는 복사하지 않고
  나머지 editable 필드(이름/가격/횟수/만료 정책/공개범위/새 요일·시간 옵션)와 예약조건까지
  전부 새 독립 상품으로 복사한다. "저장"을 눌러야 실제 생성됨(복제 버튼만으로는 생성 안 함).
- **문구 개선**: "매달 자동" 만료 옵션의 "다음 달로 넘어가도 즉시 사용 허용" 토글을 "구매
  즉시 사용 허용"으로 줄이고, 토글 바로 아래 조건까지 포함한 1줄 설명을 추가(실제 동작은
  `rolling_month_allow_early_use` 그대로, 문구만 변경).
- **자동갱신(auto_renew) 조사**: `memberships.auto_renew` 컬럼이 저장만 되고 실제 처리
  로직이 없음을 확인(`docs/TODO.md` P1-WeekdayTime-1001 기록, 이번 배치 범위 밖).

## 2026-10-01 — 수업/수강권 sheet UX + 운영설정 기본값 표현 방식 (Batch B)

- **운영설정 기본값 표시(B-1~B-4)**: 수업 등록의 예약/취소 마감을 비워두면 운영설정
  기본값이 적용되는데, 실제 값이 뭔지 화면에서 알 수 없었다. 센터 설정을 불러와
  "운영설정 기본값: 수업 N일 전 HH:MM까지" 안내를 보여준다(운영설정 화면과 같은 표현
  그대로 — 수업 등록의 일/시간/분-전 형식으로 억지 환산하지 않아 날짜 계산 버그 위험을
  피함). 값을 직접 입력하면 override로 저장되고(기존 null=상속 로직 그대로, `lib/
  deadlineInput.ts` 회귀 없음), "운영설정 값으로 되돌리기"로 다시 상속 상태로 되돌릴 수
  있다. 전수 검색 결과 이 "빈 값=운영설정 상속" 패턴은 수업 등록 화면 한 곳뿐이었다.
- **Sheet 취소 버튼(B-6~B-8)**: 수업 등록 sheet가 "등록하기" 버튼 하나뿐이라 저장하지
  않고 나가는 명시적인 방법이 없었다 — 취소 버튼 추가. 전체 SheetOverlay 사용처(25개
  파일)를 감사해 같은 문제가 있던 `class-revenue`의 "회차별 금액 수정" sheet도 같이
  고쳤다. 수강권 추가 sheet는 기존 취소 버튼을 그대로 두고 비율만 조정.
- **3:7 버튼 비율(B-6/B-7)**: 위 두 sheet + 수강권 추가 sheet의 취소/저장 버튼을 정확히
  반반이 아니라 약 3:7로. 기존 `.add-profile-actions`(수십 개 화면 공용 계약)를 직접
  고치지 않고 `.sheet-actions-37` 추가 클래스로 분리해 다른 화면에 영향 없음.
- **Drag-to-dismiss(B-9~B-12)**: 수업 등록 sheet 상단에 drag handle을 추가해 아래로
  충분히(sheet 높이의 35% 이상) 끌면 취소와 완전히 같은 동작으로 닫힌다. velocity가
  아니라 거리만으로 판정(실수 방지 우선), handle 전용 영역에서만 반응해 폼 내부 스크롤과
  충돌 없음, 드래그 중엔 transition 없이 손가락을 그대로 따라가고 놓을 때만 스냅백/닫힘
  애니메이션, `prefers-reduced-motion` 대응. 새 애니메이션 라이브러리 도입 없음(순수 CSS
  transition + React state).

## 2026-10-01 — 알림톡 변수 처리 정상화 + 템플릿 관리 UX 재정리 (Batch A)

실제 승인된 Aligo 템플릿(UL_2071 등)은 `#{변수}` 문법을 쓰는데 앱 내부 표준은 `[[변수]]`라
치환이 전혀 안 되고 있던 문제를 고쳤다. `data`/스키마 변경 없음.

- **변수 정규화**: `fromAligoVariableSyntax()`(`#{v}`→`[[v]]`) 신설, 템플릿을 읽거나
  저장할 때(`fromTemplateRow`/`createAlimtalkTemplate`/`updateAlimtalkTemplate`) 항상
  정규화한다(normalize-on-read/write) — production 데이터 migration 없이 기존 `#{...}`
  저장 행도 안전하게 고쳐진다. `extractTemplateVariables`는 `[[...]]`/`#{...}` 둘 다
  방어적으로 인식.
- **자동/수동 변수 채움**: `resolveKnownAlimtalkVariables()`가 회원명·고객명(alias)/
  센터명/수강권명/수강권 잔여횟수·잔여일을 대상별로 자동 채움. 자동으로 알 수 없는
  변수(예: 수업명/예약일시)는 "알림톡 보내기" 화면이 입력창을 보여주고, 다 채우기 전엔
  발송을 막는다(`app/manager/alimtalk/send/page.tsx`).
- **미해결 변수 발송 차단**: 클라이언트(`lib/members.ts` sendAlimtalkToMembers)와 서버
  (`supabase/functions/_shared/aligo.ts` sendViaAligo) 양쪽에서 최종 발송 직전 `[[...]]`/
  `#{...}`가 남아있으면 실제 Aligo API를 호출하지 않는다. SMS 대체발송(fallbackMessage)도
  원문이 아니라 렌더링된 최종 문구를 쓰도록 수정. OTP 발송(`templateVariables: { code }`)
  흐름은 그대로.
- **템플릿 관리 UI**: 승인(APR) 템플릿은 "템플릿 상세"(읽기 전용) + "새 템플릿으로 복제"만
  제공(고정 문구를 수정해서 보내는 사고 방지). 심사 중(REQ)은 잠금. REG/REJ 편집 화면은
  [템플릿 내용]/[카카오 승인] 두 섹션으로 재구성, 알리고 코드/내부 상태를 직접 바꾸는
  input/select 제거(읽기 전용 표시로 대체). 편집 시트 안에 중복돼 있던 "알리고에서
  불러오기"는 메인 "알리고 템플릿 불러오기" 하나로 통합. 그 시트에 검색(이름/코드/내용)과
  내용 미리보기(펼치기/접기) 추가. 로컬 목록 카드도 기존 hist-item 계열 클래스 재사용
  범위 안에서 제목·상태·미리보기·코드 계층을 정리.
- 삭제는 항상 로컬(alimtalk_templates) 행만 지운다는 사실을 재확인(Aligo API 호출 없음) —
  승인 템플릿에 한해 문구를 "센터에서 제거"로 바꿔 오해를 줄임.

## 2026-10-01 — 센터 상세 화면 뒤로가기 버튼 ↔ 프로필 이미지 겹침 수정 (회원용)

iPhone 14 Pro 실기기 QA에서 발견. `.center-detail-head`(뒤로가기 헤더)가 absolute라
정상 흐름에서 높이를 차지하지 않는데, 사진이 없는 센터의 placeholder 배지(`.center-hero-badge`)
는 이를 고정값 `margin-top: 90px`로만 밀어내고 있었다 — 이 값이 헤더의 실제 렌더 높이
(safe-area-inset-top 포함)와 무관해, Dynamic Island 기기(iPhone 14 Pro, safe-area-inset-top
≈ 59px)에서 헤더 실제 높이(~101px)가 90px를 넘어서며 겹쳤다. 헤더의 실제 높이를
`--center-detail-head-h`(safe-area + 아이콘 + padding 계산) CSS 변수 하나로 정의하고,
배지의 margin-top을 `calc(var(--center-detail-head-h) + 16px)`로 바꿔 어떤 기기의
safe-area 값에서도 항상 헤더보다 아래에서 시작하게 했다(매직 넘버 하나로 통일). 뒤로가기
버튼 위치/사진(.center-hero-photo) 크기는 그대로(사진은 310px로 헤더보다 항상 커서 원래도
안 겹침 — 이미지 축소로 회피하지 않음).

## 2026-10-01 — 룸 관리 "지도에서 위치 지정"에 도로명 주소 검색 + 상세주소 추가

기존 MapPicker(Leaflet + Nominatim, API 키 불필요)는 검색 결과를 `limit=1`로 자동 선택해
사용자가 고를 수 없었고, 지도 클릭/검색 모두 좌표만 반영할 뿐 주소 텍스트는 전혀 채워주지
않았다. 새 지도 라이브러리나 새 API 키 없이 기존 인프라만 재사용해 확장:
- 장소명/도로명 주소 통합 검색이 결과 최대 5개를 목록으로 보여주고 고르게 함(`lib/geocoding.ts`
  신설, Nominatim search/reverse 래퍼).
- "정확한 도로명 주소로 찾기" — 기존 `lib/daumPostcode.ts`(회원가입 폼의 AddressField가 이미
  쓰던 다음 우편번호 서비스) 재사용. 한국 도로명주소 정확도가 Nominatim보다 높음(실측 확인,
  최종 보고서에 명시) — 선택한 주소를 Nominatim으로 한 번 더 지오코딩해 좌표를 붙인다.
- 지도 직접 클릭(기존 기능) 그대로 유지 + 역지오코딩으로 주소를 최선 노력으로 채움(실패해도
  좌표 저장은 막지 않음).
- 상세주소(건물명/층/호수 등)는 `rooms.detail_address` 새 컬럼(마이그레이션만 준비, production
  미실행 — `add_room_detail_address.sql`)에 도로명주소와 완전히 분리 저장 — 기존 `address`
  자유 텍스트와 concat하지 않음(기존 값이 도로명주소 형식이 아닐 수 있어 재분리가 불가능하기
  때문). 컬럼이 아직 없어도(마이그레이션 미실행) 룸 조회/저장이 깨지지 않게 방어 처리.

## 2026-10-01 — 예약 운영 설정 iOS 입력/확대/터치 불가 버그 수정

iPhone 14 Pro 실기기 QA(Vercel Preview)에서 보고된 `/manager/settings` 3건 긴급 버그픽스.
데이터 로직/스키마/저장 API는 전혀 건드리지 않음(UI 레이어 버그만).

- **viewport 자동 확대**: `.set-num`/`.set-time`(예약 운영 설정뿐 아니라 알림톡 자동발송
  규칙/수업매출/구독 플랜 화면도 공유하는 클래스) `font-size`가 13px로 iOS Safari/WKWebView의
  auto-zoom 임계값(16px) 미만이었다 — 16px로 올려 근본 원인을 제거(`app/globals.css`).
  `maximum-scale=1`/`user-scalable=no` 등 확대 차단 우회책은 쓰지 않음 — 핀치줌은 그대로 유지.
- **예약대기 자동 예약 시간 입력 불가**: `waitlistAutoHours`/`waitlistAutoMinutes`
  (+ 같은 원인의 `sameDayChangeHours`/`sameDayChangeMinutes`) input이 `disabled=true`로
  하드코딩돼 있었다. `fix_same_day_cancel_and_waitlist_auto_deadline.sql`에서 이미
  `cancel_reservation()`이 이 값들을 실제로 읽어 마감 계산에 쓰도록 고쳐졌는데("스케줄러
  없음" 전제가 틀렸었음을 그 마이그레이션 자체가 기록함), UI의 잠금만 되돌려지지 않았던
  회귀 — 입력을 다시 허용(`app/manager/settings/page.tsx`).
- **숫자 필드에 일반(한글) 키보드가 뜸**: `type="number"`만으로는 iOS WKWebView에서
  숫자 키패드가 확정적으로 뜨지 않아, `inputMode="numeric" pattern="[0-9]*"`를 추가.
- 전체 통제 감사 결과 `showAllClasses`(수강권으로 볼 수 없는 수업 표시) 토글의
  `disabled=true`는 별도의 유효한 사유(P1-9 자격 판정 로직 관련)로 이번 범위에서 제외.

## 2026-09-30 — 알림톡 템플릿 불러오기 UX, 발신 설정 문구 정정, 승인 대기 배너 문구 수정

QA 진행 중(`[QA] 모하빗 알림톡 테스트 센터`) 발견된 UX 문제 3건. 백엔드(send-alimtalk Edge
Function, Oracle 고정 IP 프록시, Aligo secret 구조)는 전혀 수정하지 않음 — 이미 존재하는
`fetchAligoRemoteTemplates`/`createAlimtalkTemplate` 등 helper를 재사용해 UX만 연결했다.

- **알리고 템플릿 불러오기**: 기존 "알리고에서 불러오기" 기능이 `editing !== "new"`(기존 템플릿
  편집 중) 조건 안에만 있어, 로컬 템플릿이 0개인 센터는 접근할 방법이 없었다(빈 상태 UI에
  버튼 자체가 없음). 메인 화면 헤더 + 빈 상태 양쪽에 독립된 "알리고 템플릿 불러오기"
  진입점을 추가(새 템플릿 생성 "+ 템플릿"과 구분). 목록은 이름/코드(보조 정보로만)/상태
  (APR→승인, REQ→심사 중, REG→등록, REJ→반려)를 보여주고, "가져오기"를 누르면 `title←
  templtName, content←templtContent, aligo_template_code←templtCode, status←기존
  inspStatusToLocalStatus`로 매핑해 `createAlimtalkTemplate`(확장: 이제 aligo_template_code/
  status도 같이 받고 새 id를 반환)을 그대로 호출해 로컬 템플릿으로 등록한다. 같은 `aligo_
  template_code`가 이미 로컬에 있으면(DB에 실제 unique 제약은 없음을 확인, 새 제약/migration은
  추가하지 않음) 클라이언트에서 먼저 막고 "이미 등록된 템플릿이에요."로 안내. 회원가입 OTP
  전용 템플릿(`UL_8353`)은 두 불러오기 목록(새 진입점 + 기존 편집 시트 안 목록) 모두에서
  제외 — `send-phone-otp`/`ALIGO_OTP_TEMPLATE_CODE`/실제 OTP 발송 구조는 전혀 건드리지 않음.
- **발신 설정 문구**: "알리고 가입 → 사업자 인증 → 카카오 채널 개설 → 발신프로필 등록 →
  모하빗 운영자에게 연결 확인 요청" 1~5단계 안내를 제거 — 실제로는 센터마다 개별 Aligo
  연동을 하지 않는 플랫폼 공용 구조(센터 관리자 → MWHABIT → 공용 send-alimtalk → Oracle
  고정 IP 프록시 → 단일 Aligo 계정 → 모하빗 카카오 채널 → 회원)라 이 절차 자체가 없다.
  "모하빗 알림톡 발송 서비스"로 프레이밍하고 템플릿 등록 안내 + 실패 시 문자 대체 발송
  가능성만 전달. API key/sender key/Oracle 프록시 등 내부 인프라 정보는 원래도 없었고 이번에도
  추가하지 않음. `status` 액션 호출/연결 상태 판정 로직(`isAligoConfigured` 계열)은 그대로.
- **승인 대기 배너**: `PendingApprovalBanner`가 `<b>{센터명}</b>` 뒤에 "센터는"을 무조건
  붙여, 센터 이름 자체에 "센터"가 들어 있으면(`[QA] 모하빗 알림톡 테스트 센터`) "...센터
  센터는"으로 보였다. 이름 뒤에 명사를 더 붙이지 않고 조사 "는"만 바로 이어 붙이도록 수정
  (은/는을 정확히 가리는 별도 helper는 만들지 않음 — 요청 범위 밖).
- 사용자 오류 한글화: 템플릿 관리 화면의 모든 catch를 `lib/userError.ts`(`toUserMessage`)로
  감싸 raw Supabase/Postgres 오류가 노출되지 않게 함(기존 흐름 포함 전수 적용).

## 2026-09-29 — 출시 후 개선 Batch: 회원가입 UX/보안, 센터등록 safe-area, 오류 한글화, Toss 결제 재노출

정식 출시 후 첫 개선 배치. DB 스키마/RLS 변경 없음(이번 배치에서 추가한 SQL 2건은 준비만
하고 **아직 production에 실행하지 않음** — 아래 "필요 SQL" 참고, 사용자 승인 후 실행).

- **회원가입 약관 UI**: 체크박스(15px→20px)/글자(12.5px→14px) 확대 + 각 행 44px 이상 터치
  타겟 확보(새 강조색 없음, 기존 --accent/--ink 유지). 기존 3개 약관 아래 여백 + 구분선과
  함께 "전체 동의" 추가 — 별도 state 없이 3개 값의 파생값이라 개별/전체 토글이 항상
  자연스럽게 동기화된다. 필수 2개(이용약관/개인정보처리방침)만 가입 필수 유지, 마케팅
  수신은 그대로 선택.
- **이메일 회원가입 사전 중복 확인**: "다음" 클릭 시 휴대폰 OTP 발송 "전"에 서버(Edge
  Function `check-signup-email` + 신규 `email_signup_available()` RPC, service_role 전용)가
  먼저 확인한다. `auth.users.email`뿐 아니라 네이버 로그인의 실제 이메일(`raw_user_meta_data.
  naver_email`)까지 함께 봐서, 이미 네이버로 가입한 실제 이메일로 이메일 회원가입을 다시
  시도하는 경우도 차단한다(DEC-004 — 계정 자동 병합은 하지 않음, "중복 신규가입 방지"만).
  확인 자체가 실패하면 fail-open(다음 단계로 진행, 서버가 최종적으로 다시 막음). rate limit은
  IP 해시 기준 10분당 20회.
  **2026-09-30 보안 보완(코드 리뷰 반영)**: (1) `email_signup_available`/새 `consume_email_
  check_attempt` 둘 다 `set search_path = ''`로 강화(search_path hijacking 차단, 모든 테이블
  참조에 스키마 명시: `auth.users`/`public.email_check_attempts`). (2) rate limit을 Edge
  Function의 "조회 후 삽입" 2단계(동시 요청 race 있음)에서 `consume_email_check_attempt()`
  RPC 하나(`pg_advisory_xact_lock`으로 같은 IP 해시에 대한 동시 실행을 직렬화, 원자적으로
  확인+기록)로 이전 — Edge Function은 이제 `email_check_attempts`를 직접 만지지 않는다.
  (3) RPC 실패 시 원본 Postgres/Supabase 오류 메시지를 응답에 절대 싣지 않고(콘솔에만 기록),
  항상 안전한 한글 문구(500: "이메일 확인 중 문제가 발생했어요...", 429: "요청이 너무
  많아요...")만 반환. (4) 클라이언트 IP 판별을 `cf-connecting-ip` → `x-real-ip` →
  `x-forwarded-for`(첫 값) → `unknown` 순으로 조정. (5) `supabase/config.toml` 신설,
  `check-signup-email`에만 `verify_jwt = false`(로그인 전 공개 엔드포인트라 세션 JWT가 없을
  수 있음) — 다른 기존 Edge Function 설정은 건드리지 않음(그 함수들을 이 파일에 나열하지
  않음).
- **사용자 오류 한글화**: `lib/userError.ts`(`toUserMessage`) 신설 — 이 프로젝트의 서버 측
  `raise exception` 메시지가 전부(1,100개 이상 확인) 한글이라는 점에 착안해, "한글이 없으면
  raw 기술 오류로 간주해 안전한 기본 문구로 치환"하는 방식으로 판정한다. `accounts_phone_key`
  같은 raw DB 제약조건명이 그대로 노출되던 사례(회원가입 화면)를 포함해 인증/회원가입/
  센터등록/결제/예약 핵심 흐름에 적용. 개발 로그에는 원본 오류를 그대로 남긴다.
- **"내 센터 등록하기" safe-area**: 이 화면만 `.back-header` 없이 `.section-title`을 최상단
  요소로 바로 써서 상단이 상태바/Dynamic Island에 가려졌다. 공용 `.section-title` 규칙은
  그대로 두고(관리자/매니저 화면 회귀 방지), 이 화면 전용 클래스(`padding-top: max(20px,
  var(--safe-top))`)로만 고쳤다 — 하드코딩된 큰 padding 대신 실제 safe-area 토큰 사용.
- **Toss 결제 재노출**: 코드 변경 없음 — 이미 `NEXT_PUBLIC_PG_CHECKOUT_ENABLED` 환경변수
  하나로 켜고 끄는 구조였다(2026-09-04 출시 전략). Vercel 프로덕션에 그 값을 `true`로
  설정하면 코드 재배포 없이 바로 노출된다. 카드사(현대카드 등) 노출은 Toss 결제창이 직접
  제어하므로 앱에 카드사 선택 UI를 새로 만들지 않았고, 카드 결제 선택 시 자연스러운
  "일부 카드사는 준비 중일 수 있어요" 안내만 추가.
- **QA용 알림톡 테스트 센터**: `add_qa_center_alimtalk_test.sql` 준비(아직 미실행, 사용자
  승인 대기) — 새 컬럼 없이 기존 `centers.status='pending'`(회원 화면 비노출, 매니저 기능은
  정상)만 사용. `sonjw8030@gmail.com`을 오너로, 같은 계정의 대표 프로필을 테스트 회원으로
  연결. 결제/수강권/예약 데이터는 만들지 않는다.

## 2026-09-26 (2차) — 캘린더 다중 선택/일괄 추가 + 관리자 수업 캘린더 + 다른 앱 선택 개선 + 관리자 홈 상단 정리

실기기 QA 후속. DB/RLS/SQL 변경 없음. **native 변경 있음 → 앱 재빌드 필요**(Info.plist에 `NSCalendarsWriteOnlyAccessUsageDescription` 추가).

- **회원 상단 "내 캘린더에 추가"**: 이전엔 예정 예약 전체를 목록으로만 보여줘 선택할 수 없었다. 지금은 **현재 표시 중인 달**의 예정 예약(확정/대기)만 체크박스 목록(날짜·시간·수업·센터)으로 보여주고, 전체 선택/전체 해제/선택 개수/0개면 CTA 비활성. 월을 이동한 뒤 누르면 클릭 시점의 달로 다시 계산.
- **여러 일정 한 번에 기본 캘린더에 추가**: iOS는 사용자가 시트에서 CTA를 누른 뒤 OS 권한을 한 번 승인받아 batch 저장(iOS 17+ `requestWriteOnlyAccessToEvents` — 기존 캘린더를 읽지 않음, 15/16은 `requestAccess`), 결과는 성공/실패 개수 그대로 안내(전부 실패면 에러). Android는 시스템 일정 추가 인텐트가 한 번에 하나만 받아 여러 건은 `.ics`(여러 VEVENT)를 FileProvider로 ACTION_VIEW — 캘린더 권한/Manifest 변경 없음(기존 provider의 cache-path 사용).
- **다른 캘린더 앱 선택**: iOS는 Share Sheet 대신 `UIDocumentInteractionController` "Open In" 메뉴(이 `.ics`를 열 수 있다고 OS에 등록된 설치 앱만 표시, 없으면 Share Sheet로 자동 전환). 앱 이름/URL scheme은 추측하지 않는다 — 네이버 캘린더 등이 목록에 나오는지는 그 앱이 iOS에 `.ics` 처리기를 등록했는지에 달려 있다. Android는 `Intent.createChooser`.
- **관리자 수업 화면**: 달력 아래 `내 캘린더에 추가`(같은 시트/서비스). 현재 표시 월 + 현재 선택된 센터 범위의 수업(취소 제외)과 센터 휴무일을 함께 표시(유형 배지 수업/휴무일). 휴무일은 하루 종일 일정 — 연속된 날짜는 하나의 기간으로 합치고 DTEND는 exclusive.
- **공용 구조**: `lib/calendarEvents.ts`(이벤트 모델·매퍼·월 필터·선택·ICS), `lib/calendarAdd.ts`(플랫폼 분기·네이티브 브리지), `CalendarAddSheet`. 회원 ICS(`reservationsToIcs`)도 같은 직렬화기 사용.
- **관리자 홈 상단**: 센터 선택 칩(`background: var(--ink)`=다크에서 순백)과 회원 화면 전환 원형 버튼(ink 채움)을 중립 surface + 얇은 테두리로. 라이트도 검은 원/진한 색을 없앰. 기능/route 변경 없음.
- 테스트: 신규 3개 파일 + 기존 갱신 → 총 589개 통과. Android `compileDebugJavaWithJavac`, iOS `xcodebuild`(simulator) 성공.

## 2026-09-26 — 네이티브 "캘린더에 추가" + iOS 길게 누르기 텍스트 선택 방지 (`fix/native-calendar-and-longpress-ux-2026-09-26`)

iPhone 실기기 QA 2건. DB/RLS/SQL 변경 없음. **native 변경이 있어 앱 재빌드가 필요**(server.url 모드라 웹 변경만으로는 반영되지 않는 부분).

- **캘린더에 추가**: 기존엔 `.ics` 다운로드/공유만 해서 실제 캘린더에 들어가지 않았다. 앱(iOS/Android)에서는 선택 시트(`CalendarAddSheet`)를 띄운다 — `기본 캘린더에 추가`(iOS: EventKitUI `EKEventEditViewController`, Android: `CalendarContract ACTION_INSERT`; 둘 다 시스템 화면에서 사용자가 저장을 눌러 확정), `다른 캘린더 앱 선택`(iOS: 시스템 Share Sheet로 .ics, Android: `Intent.createChooser`). iOS는 설치된 캘린더 앱을 열거하는 공통 API가 없어 앱 목록은 OS에 맡긴다. 웹/플러그인이 없는 구버전 앱은 기존 `exportIcs`(Web Share → .ics 다운로드) 유지. 시간은 epoch ms로 넘겨 KST 9시간 밀림 없음, 종료 시각이 없으면 1시간, 같은 예약 중복 실행은 in-flight 잠금. 상단 `내 캘린더에 추가`는 기존 의도(예정 예약 전체)를 유지해 시트에서 일정별 [추가] + 전체 .ics 내보내기로 처리.
- **native**: iOS `CalendarEventPlugin`(기존 `WebViewThemePlugin.swift` 안에 포함 — 새 .swift 파일이면 보호 대상 `project.pbxproj`를 수정해야 해서), `SceneDelegate` 등록, `Info.plist`에 `NSCalendarsUsageDescription`(iOS 15/16 저장 권한용; iOS 17+는 권한 불필요). Android `CalendarEventPlugin.java` + `MainActivity` 등록(권한/Manifest 변경 없음).
- **길게 누르기**: 링크 미리보기는 이전 배치에서 해결됐지만 버튼/하단 nav를 오래 누르면 글자가 선택되고 selection handle이 끌렸다 → 탭하는 UI(a/button/role/nav/tab/chip/list-row)에만 `user-select: none` + `-webkit-touch-callout: none` + `touch-action: manipulation`, 입력창/textarea/contenteditable은 text 선택 명시 복원(앱 전체 none 아님). pressed 모션은 `:where()`(특이도 0) + `scale: .985`로 기존 스타일 보존. 앱에서만 `contextmenu`/`dragstart`를 탭 UI에 한해 막는 `InteractiveGuard`.
- 테스트: 신규 4개 파일 → 총 558개 통과.

## 2026-09-26 — 디자인 브랜치 UI QA polish

기존 6개 디자인 commit을 보존한 QA 브랜치에서 navy/neutral 테마, responsive controls/sheets, 회원·관리자 화면 간격과 접근성을 정리했다. Leaflet stacking context를 격리해 header 겹침을 수정하고, 알림함 분류·Apple mark·알림톡 수신자 검증·운영자 발신 안내를 개선했다. DB/native/auth/payment/reservation 서비스 변경은 없다.

검증 범위와 실기기 미검증 항목: [UI_QA_POLISH_20260926.md](./UI_QA_POLISH_20260926.md). 로컬 fixture browser 640 조합/104 interaction 및 전체 unit suite 결과를 별도로 기록한다.

## 2026-09-25 — iPhone 실기기 QA 12건 + 태블릿/중간 폭 rail 확장 개선 (`fix/mobile-real-device-qa-polish-2026-09-25`)

실기기(iPhone, 다크 모드 중심) 캡처 12장에서 발견된 UI/UX/기능 문제를 한 배치로 수정. DB/RLS/SQL 변경 없음, native 파일 변경 없음.

- **다크 모드 표면**: 센터 상세 탭(`.center-tabs` 라이트 하드코딩 배경 → `--bg` 토큰), 공용 뒤로가기 `button.side`(기본 버튼 면이 흰색으로 보임 → 배경/테두리 리셋), 검색 `검색` 버튼(`--ink` 채움 → 입력창과 같은 surface 계열), 스켈레톤 sweep 하이라이트(다크에서 번쩍임 → 은은하게).
- **로딩/스켈레톤**: `app/loading.tsx`가 중앙정렬 flex(`system-state-v2`)로 감싸 스켈레톤이 좁은 세로 띠로 깨지던 것을 전용 `.route-loading` 래퍼로 분리. `.loading-wrap`은 usable viewport(헤더/하단 네비/safe-area 제외) 높이를 채우고 넘치는 row는 잘라냄.
- **테마 설정**: 카드 배경/글자를 옵션의 실제 테마 색으로 칠하던 것을 중립 surface로 바꾸고, 테마 차이는 작은 스와치, 선택은 accent 테두리 + 라디오로 표시.
- **예약 캘린더 버튼(`/mypage/calendar`)**: `내 캘린더에 추가`/`캘린더에 추가`는 blob + `<a download>`가 iOS WKWebView에서 조용히 무시되던 게 원인 → `exportIcs()`(Web Share 파일 공유 → 일반 브라우저 다운로드 → 앱에서 불가하면 에러 표시). `저장`(메모)은 성공/실패 피드백이 없고 RLS 0행 갱신을 성공으로 오인할 수 있어 `.select("id")`로 검증 + "저장됨" 표시.
- **SwipeRow 재설계(회원/관리자 알림 공용)**: 좌→우 = 고정/고정 해제, 우→좌 = 삭제(한 쪽에 둘이 같이 나오지 않음). release는 항상 closed 또는 action 폭(±88px) 두 곳 중 하나로만 스냅(빈 공간 고정 방지). 가로 확정 후 1.0→1.4배 gain, 7px 미만 무시, 약 19px 의도 swipe로 열림, flick 인식. dragging(즉시 응답)/released(rAF 감속 이징) 분리, action 라벨은 진행도에 맞춰 reveal. 회원 알림에도 고정/해제 추가(기존 `notifications.pinned`·`setNotificationPinned` 재사용).
- **캘린더 선택 날짜**: 채움+사각 테두리 → 날짜 숫자를 감싼 얇은 accent 링(회원 예약/매니저 수업/마이페이지 캘린더 공통). 주말 색·수업 있는 날 점 유지.
- **iOS 길게 누르기**: `a[href]`/버튼/role 요소에 `-webkit-touch-callout: none`(user-select 미변경).
- **센터 선택 시트**: `.filter-chip` 알약 + 큰 닫기 블록 → 기존 `.sheet` + X 닫기 + 균일한 옵션 행 + 체크 표시(`CenterSelectSheet.tsx`).
- **태블릿/중간 폭(768–1359px) rail**: rail 위 어디서나 시작한 가로 swipe로 펼침/접힘(방향 잠금, 세로 스크롤과 분리), 로고 터치는 펼침, 메뉴 항목은 기존대로 즉시 라우팅, 경로 변경 시 compact 복귀, 회원용 `.member-desktop-nav`도 같은 공용 훅 적용, 라벨은 opacity + translateX로 폭 전개와 동기화.
- 테스트: 신규 5개 파일(swipeRow.gesture, centerSelectSheet.options, myCalendar.exportIcs, navRail.expandContract, realDeviceQa.styleContract) → 총 522개 통과.

## 2026-09-23 — 안정화 배치: Google 로그인 조사 + 태블릿/웹 UX 10건 + 홈 카테고리 grid

Play Store 내부 테스트(versionCode 2)에서 Google 로그인만 실패하는 문제와, Android
tablet landscape 기준 UX 문제 10건을 조사·수정했다. 이후 추가 요청으로 홈 "종목
둘러보기" 반응형 레이아웃과 Google 로그인 심화 추적(versionCode 4, 여전히 실패)도
같은 배치로 처리했다. 서로 성격이 다른 항목이 많아 **4개 이상의 별도 브랜치**로
나눠 커밋했다(하나의 거대한 PR로 묶지 않음).

- **Google 로그인 (`fix/google-login-android-release-investigation`, 코드 변경 없음)**:
  코드는 이미 올바른 아키텍처(`androidx.credentials` Credential Manager, WebView OAuth
  리다이렉트 사용 안 함). 근본 원인은 Play App Signing 인증서 SHA-1이 Google Cloud
  Console Android OAuth 클라이언트에 등록돼 있지 않았던 것(`android/app/
  google-services.json`의 `oauth_client` 배열이 최초 확인 시 0개였음, 이후 사용자가
  등록·재다운로드해 3개로 확인됨). 방어 처리(`app/login/page.tsx`)는 이미 실패 시
  토스트로 안내하고 `socialLoading`을 리셋하고 있어 추가 코드 변경 불필요.
  **심화 추적(2차)**: SHA-1 재등록 + Web Client ID 정정(Vercel env) + 새 AAB(versionCode
  4) 이후에도 여전히 실패 — 실제 배포된 프로덕션 번들을 직접 fetch해 확인한 결과 이
  앱은 `capacitor.config.ts`의 `server.url` 모드라 Android AAB 자체에는
  `NEXT_PUBLIC_GOOGLE_WEB_CLIENT_ID`가 전혀 포함되지 않고, WebView가 매번 로드하는
  `mwhabit.com`의 실시간 JS 번들에만 존재한다 — 즉 "새 AAB를 만들었다"는 이 값에
  영향이 없다. 라이브 fetch로 현재 배포본이 올바른 Web Client ID(544111273413-...)를
  이미 정확히 서빙 중임을 확인했고, 로컬 `google-services.json`(gitignore 대상,
  git 이력에 없음)도 Play-signing/업로드 키 SHA-1 둘 다 올바르게 등록돼 있음을
  확인했다. 코드/배포 양쪽 모두 현재 상태로는 결함을 찾지 못함 — 남은 원인은 Google
  쪽 전파 지연이거나 Console 쪽에서 이 리포로는 볼 수 없는 설정 문제일 가능성이 높음
  (최종 보고서에 재현 절차 제안 별도 기록).
- **알림 swipe UX (`fix/notification-swipe-ux`)**: 기존 `SwipeRow.tsx`(이미 snap-open/
  close 구현돼 있었음)를 Touch Events → Pointer Events로 교체(touch/pen/mouse 통일),
  velocity 기반 flick 추가, prefers-reduced-motion 대응. 회원 알림(`app/notifications/
  page.tsx`)에도 동일 컴포넌트로 삭제 swipe 적용(고정은 회원 화면에 없던 기능이라
  추가 안 함).
- **디자인 시스템 (`fix/design-system-checkbox-contrast-spacing`)**: 공용
  `input[type="checkbox"]` 스타일(appearance:none + 브랜드 토큰, light/dark 전체
  상태) 도입. 룸 관리 카드 제목 대비 문제 — 근본 원인은 `button`에 `color: inherit`이
  없어 배경 투명 버튼 안 텍스트가 플랫폼 기본색을 쓴 것(전역 수정, 같은 패턴의 다른
  화면도 함께 해결됨). 관리자 "플랫폼 구독" 화면 첫 카드가 헤더에 붙어 보이던 spacing
  문제 수정.
- **Navigation (`fix/manager-nav-flicker-expandable-drawer`)**: `ManagerNav`
  초기 로딩 깜빡임("4개→전체") — "회원" 탭만 캐싱하던 쿠키를 오너 여부+보유 권한 키
  전체로 일반화(`lib/roles.ts`). 768–1359px 터치 확장 rail(기존 hover 전용 CSS에
  edge-swipe/rail 클릭 경로 추가, `useExpandableNavRail.ts` 신규 훅). nav scroll
  position을 sessionStorage로 유지. 제스처/클릭 충돌 방지.
- **홈 "종목 둘러보기" (`fix/home-category-responsive-grid`)**: `slice(0,8)` +
  별도 두 번째 grid로 인한 빈 공간/테니스 단독 중앙 배치 문제 — 하나의 grid +
  `grid-auto-rows:0` 기반 2행 클램프로 교체, "전체 종목" 버튼은 실제 overflow가
  있을 때만 ResizeObserver로 표시.

검증: 각 브랜치에서 `npm run build`(Turbopack, 타입체크) + `npx vitest run tests/unit`
(468/468) 통과 확인. `npm run lint`는 기존에 설정 파일 부재로 실패하는 상태 그대로
(CLAUDE.md 6번 규칙, 새로 고치는 작업 범위 아님). SQL 변경 없음.


## 2026-09-20 — Privacy Release Blocker Batch #2: 탈퇴 잔존 개인속성 + 광고 알림 수신동의 미적용

PR #159가 개인정보처리방침 "문구"를 실제 수집 항목에 맞춘 데 이어, 2차 개인정보 실사에서
문구가 아니라 **실제 처리 동작**이 잘못된 릴리스 블로커 2건이 나와 수정했다.

- **(P1-1) 계정 탈퇴가 프로필 개인속성 3개를 남기고 있었다.**
  `supabase/functions/delete-account/index.ts`의 profiles 익명화가
  `name/nickname/phone/address/avatar_url/memo/birth_date/label`만 비우고
  **`gender`/`shoe_size`/`cloth_size`는 건드리지 않아** 탈퇴 후에도 성별·신발 사이즈·
  옷 사이즈가 그대로 남았다. 이 행은 `account_id`로 accounts와, `id`로 reservations/
  memberships/payments/progress_records와 계속 연결돼 있어 "익명 통계"가 아니라 식별
  가능한 실기록이었다. `schema.sql` + `add_profile_fields.sql` + `add_profile_extras.sql`로
  profiles 컬럼 전체를 다시 대조해, 구조 컬럼(`id`/`account_id`/`is_primary`/`created_at`/
  `deleted_at`)을 뺀 개인속성 컬럼은 이 3개가 전부임을 확인하고 전부 null로 비우도록 했다.
  같은 저장소의 프로필 단건 삭제(`lib/profiles.ts` `deleteProfile`)는 처음부터 이 3개까지
  비우고 있었으므로, 두 경로의 익명화 범위가 어긋나 있던 것이기도 하다. 보존 대상
  (reservations/memberships/payments 등 전자상거래법상 보관 의무)은 그대로 두고 프로필
  행 자체도 삭제하지 않는 기존 정책을 유지했다 — FK 무결성 회귀 테스트로 못박았다.
- **(P1-2) 광고성 알림 팬아웃이 `marketing_consent`를 전혀 보지 않았다.**
  `add_marketing_consent.sql`이 동의 값을 저장하게는 했지만 "그 값으로 발송 대상을 거르는"
  쪽이 어디에도 연결되지 않아, `create_marketing_message_safe()`가
  `select id from accounts where is_member = true` 전체(미동의자 + 이미 탈퇴·익명화된
  계정 포함 — 탈퇴는 행을 지우지 않고 `is_member`도 true로 남는다)에 광고 알림을 만들고
  있었다. 센터별 알림톡 자동 규칙 5종 중 광고성인 `birthday`(생일 혜택)·`expired_rebuy`
  (만료 후 재구매 유도)도 마찬가지였다. `fix_marketing_consent_fanout.sql`(신규)로 **대상
  선정 단계에만** 조건을 추가했다 — 전자는 `marketing_consent is true and deactivated_at
  is null`, 후자는 `join accounts a ... and a.marketing_consent is true`. `= true`가 아니라
  `is true`를 쓴 건 값이 없는 경우를 미동의로 취급하는 opt-in 원칙을 스키마와 무관하게
  보장하기 위해서다. 두 함수 모두 발송 시점에 accounts를 직접 조회하므로 동의 철회가
  이후 발송부터 즉시 반영된다.
- **필수 운영 알림은 의도적으로 건드리지 않았다** — `count_low`/`membership_expiring`/
  `pause_ending`(수강권 잔여·만료·정지 종료 안내)과 `create_announcement()`/
  `notify_upcoming_reservations()`/`notify_expiring_passes()`/예약·결제 트리거는 이 파일이
  재정의조차 하지 않는다. 동의 여부와 무관하게 전원에게 나가야 하는 계약 이행 고지다.
- **문구 정정**: `app/account-deletion/page.tsx` 3절의 "탈퇴 시 비워지는 항목" 열거에
  성별·신발 사이즈·의류 사이즈를 추가(이전 문구는 수정 전에도 이미 부정확했다).
  `app/admin/marketing/page.tsx`는 "전체 회원에게 발송"이라는 안내와 확인 문구를 "마케팅
  수신에 동의한 회원에게만"으로 바꿨다. 개인정보처리방침(`app/legal/privacy/page.tsx`)은
  이미 "마케팅(별도 동의 시에 한함)"·"지정된 항목을 비웁니다"로 적혀 있어 문구 변경 불필요 —
  오히려 이번 수정으로 그 문구가 비로소 사실이 됐다.
- **테스트**: `tests/unit/privacyReleaseBlockers.staticCheck.test.ts`(신규, 12개) —
  익명화 대상 컬럼/보존 테이블 미삭제/푸시 토큰 삭제 회귀, 광고성 2종만 동의 게이트를 갖고
  필수 3종엔 없다는 것, 알림톡 템플릿 코드 저장(5개 insert)을 되돌리지 않았다는 것을 파일
  텍스트로 고정한다. `tests/integration/account-deletion-anonymization.test.ts`에 세 번째
  케이스 추가(수강권/결제/예약 fixture를 만들고 탈퇴시켜, 개인속성은 전부 비워지고 보존
  기록은 남아 익명화된 프로필을 계속 참조하는지 확인). `tests/integration/marketing-consent.test.ts`에
  팬아웃 describe 추가(동의/미동의/미설정/탈퇴/철회 5케이스 + 미동의 계정도 센터 공지는
  그대로 받는 필수 알림 회귀). `npm test` 456/456 PASS(63파일), `npm run build` 성공,
  `deno check supabase/functions/delete-account/index.ts` 성공.
- **적용 필요(대표님)**: `fix_marketing_consent_fanout.sql`을 Supabase SQL Editor에서 실행 +
  `supabase functions deploy delete-account` 재배포. 둘 다 끝나야 통합테스트가 통과한다
  (docs/TODO.md P1-47). 추적 중 발견한 별개 문제는 P2-47로 기록.
## 2026-09-21 — Android 알림 풀컬러 앱 아이콘(large icon) 표시(P2-49)

기존엔 default_notification_icon meta-data가 없어 FCM이 앱 런처 아이콘을 그대로
상태바 아이콘으로 써서 Android가 알파만 추출해 흰 덩어리처럼 뭉개져 보였다. 큰
아이콘(large icon, 실제 컬러 아이콘 아바타)까지 넣으려면 Capacitor push 플러그인의
기본 FirebaseMessagingService로는 불가능해(notification 타입 payload는
background/terminated일 때 OS가 자동 표시해버려 앱 코드가 아예 안 불림) Android
전용으로 완전 data-only payload로 전환하고, `android/.../MwhabitMessagingService.java`
(Capacitor의 MessagingService를 상속)가 직접 large icon 포함 알림을 만들어
posting한다. `supabase/functions/send-web-push/index.ts`는 Android만 data-only로
바꿨고 iOS는 기존 notification payload 그대로 유지(회귀 없음). `lib/nativePush.ts`의
foreground 배너는 data/notification 두 payload 형태를 모두 읽도록 폴백 추가.
새 상태바 아이콘(`ic_stat_notify`)과 large icon(`ic_notification_large_icon`)은
새 이미지 디자인 없이 기존 miw 런처 에셋에서 파생. 실기기(SM-T975N) 검증:
foreground(배너만, 중복 없음)/background(heads-up)/kill 후 재개(정상 전달)/
force-stop(Android 정책상 보류, 회귀 아님)/탭 이동 확인. 알려진 제약: 작은 아이콘
원형 배지 색은 Samsung One UI가 자체 팔레트로 재색칠(OS 레벨, 앱 코드로 통제 불가
— Notification.color가 정확히 설정돼 있음을 dumpsys로 확인함). 큰 아이콘은 브랜드
네이비와 정확히 일치. 브랜치: `feature/android-notification-large-icon`(PR 생성
전, PR #160과 별개).

## 2026-09-21 — Android FCM foreground/heads-up presentation + 태블릿 상단 ActionBar/스플래시(P1-48)

SM-T975N 실기기 QA에서 이어서 발견된 4건을 같은 PR(#160)에서 수정했다.
(1) `pushNotificationReceived` 리스너가 없어 앱이 foreground일 때 FCM 메시지가
와도 아무 것도 안 보이던 문제 — `lib/nativePush.ts`에
`registerNativePushForegroundHandler()` 추가, 바닐라 DOM 인앱 상단 배너로 표시
(`app/globals.css`의 `.push-foreground-banner`). (2) background heads-up이 안
뜨던 문제 — Firebase 자동 fallback 채널이 IMPORTANCE_DEFAULT였던 게 원인,
`MainActivity.java`에서 IMPORTANCE_HIGH 채널(`mwhabit_default`)을 새로 만들고
`AndroidManifest.xml`의 `default_notification_channel_id`로 지정. (3) 태블릿
실기기 상단에 네이티브 ActionBar가 WebView 위에 별도로 그려지던 문제 —
AppCompat 전용 속성만으론 안 먹혀 `android:` 프레임워크 네임스페이스 속성도
같이 추가해서 해결(`AppTheme`/`AppTheme.NoActionBarLaunch`). (4) 태블릿 스플래시
로고가 작아 보이던 문제 — 새 이미지 없이 `drawable-sw600dp{,-land}` 한정자로
기존 비트맵을 명시적 크기로 표시(폰 리소스 무변경). 포트레이트/랜드스케이프
실기기 스크린샷+uiautomator로 검증.

## 2026-09-20 — Android/iOS 네이티브 푸시 자동 등록 P1 버그 수정(P1-47)

Samsung SM-T975N(Android 13) 실기기에서 재현: 알림 권한은 granted인데
`PushNotifications.register()`가 한 번도 호출되지 않아 FCM 토큰이 발급·저장되지 않는
버그를 수정했다. `lib/nativePush.ts`의 `getNativePushStatus()`가 "OS 권한 granted"와
"이 기기가 실제로 FCM에 등록됨"을 같은 상태로 취급한 게 원인 — 이 기기(앱 설치본)에만
저장되는 localStorage 플래그(`native_push_device_registered`)로 실제 등록 완료 여부를
따로 추적하도록 바꿨다(같은 계정이 여러 기기를 쓸 수 있어 `native_push_tokens` 테이블을
account_id+platform으로 조회해 판정하는 방식은 의도적으로 배제). `disableNativePush()`가
이 플래그도 같이 지우도록 해 로그아웃/계정전환 후 재등록이 정상 진행되게 했고,
`autoRegisterNativePushOnLogin()`에 in-flight 잠금을 추가해 같은 세션의 중복 auth
이벤트로 `register()`가 중복 호출되지 않게 했다. iOS도 동일 로직을 공유해 같이 고쳐짐.
부수 발견: `android/.gitignore`의 `google-services.json` 제외 규칙이 주석 처리된 채
방치돼 있어(Android Studio 기본 템플릿 그대로) 실제로는 전혀 무시되지 않고 있었음 —
주석 해제. 회귀 테스트 `tests/unit/nativePush.deviceRegistration.test.ts`(12개 시나리오)
추가, 수정 전 코드로 먼저 실패 재현 확인 후 수정 적용.

## 2026-09-19 — 포인트 내역 300건 초과 시 최신 내역·잔액 누락 버그 수정(P2-46)

`lib/sales.ts`의 `fetchPoints()`가 `point_transactions`을 오래된 순 정렬 + `.limit(300)`으로만
가져와, 센터 누적 포인트 거래가 300건을 넘으면 최신 거래와 정확한 누적 잔액이 조회에서 통째로
빠지던 버그를 수정했다. `fetchClasses()` 등이 쓰는 `.range()` 페이지 단위 반복 조회로 교체해
전체 거래를 빠짐없이 가져오도록 했다. 7주 전 로컬에 미커밋 상태로 방치돼 있던 별도 문서화
실험(`docs/20_Execution_Plan.md` 등, `archive/local-wip-2026-07`로 백업 후 폐기)이 지적한 70개
이슈를 현재 코드와 하나하나 대조하는 과정에서 발견한, 그 문서에도 적혀있지 않던 별개의 실제
버그다. 신규 회귀 테스트 `points-history-pagination.test.ts` 추가(1,050건 삽입 — 옛 300건
한도와 새 페이지 경계 1,000건을 모두 넘겨 검증, 수정 전 코드로 먼저 실패 재현 후 수정 적용해
PASS 확인).

## 2026-09-19 — Web QA P2 Fix Batch: 매출 표시 불일치(P2-45) 수정

Chrome QA에서 확인된 `/manager/sales` "총 매출" vs "결제수단별" 합계 불일치를 수정했다.
근본 원인은 `registerPayment()`가 환불(`sale_type='refund'`)일 때 `total_amount`만
음수로 저장하고 `card_amount`/`cash_amount`/`transfer_amount`/`point_amount`는 계속
양수로 저장해온 것 — `summarize()`의 byMethod 합계가 환불을 반영하지 못했다. 이 4개
컬럼도 이제 `total_amount`와 같은 부호로 저장한다(기존 데이터는 `fix_payments_refund_method_amounts_sign.sql` 백필 필요). 추가로 `fetchPayments()`가
`manager_dashboard_summary()` RPC와 다르게 mock 결제를 제외하지 않고 날짜 하한도
KST 기준이 아니었던 것도 함께 맞춰, `/manager/sales`와 `/manager` 홈 대시보드의 같은
기간 매출 총액이 이제 일치한다(라이브로 7,480,000원 일치 확인). 회귀 테스트
`sales-refund-consistency.test.ts` 추가. 같은 QA에서 나온 P2-44(사이드바 문구 클리핑)는
재조사 결과 production 버그가 아님(Next.js dev 모드 전용 인디케이터와의 우연한 겹침)으로
확인돼 코드 변경 없음 — 대신 Playwright `responsive-breakpoints.spec.ts`로 767/768,
1279/1280, 1359/1360 breakpoint 경계와 사이드바 문구 비-클리핑을 자동 회귀 검증하게 했다.

## 2026-09-19 — 수강권/상품별 "쿠폰 적용 불가" 옵션

매니저가 수강권(`app/manager/membership-rules`)이나 상품(`app/manager/goods`)을 만들거나
수정할 때 "쿠폰 적용 가능" 토글을 끄면, 그 상품엔 어떤 쿠폰(쿠폰 쪽 `applies_to='all'`
이어도)도 적용할 수 없다 — 상품의 이 설정이 쿠폰 쪽 설정보다 항상 우선한다.
`add_product_coupon_eligibility.sql`: `products.coupon_eligible boolean default true`
추가(기존 상품 전부 그대로 쿠폰 적용 가능, 회귀 없음) + `_issue_membership_and_record_payment()`
결제 확정 시점에 재검증(클라이언트가 뭘 보내든 서버가 다시 막음). 체크아웃 화면은
`coupon_eligible=false` 상품이면 쿠폰 선택 UI 자체를 안 보여주고, 쿠폰 생성 화면의
"적용 대상 수강권" 고르기에서도 그런 상품은 목록에서 제외(선택했다가 결제 시점에
막히는 혼란 방지). QA: `membership-visibility-coupons.test.ts`에 [24-22] 추가(완전히
유효한 쿠폰이어도 상품 레벨에서 차단되는지 + 차단된 시도로 쿠폰이 소비되지 않는지),
19/19 PASS(기존 18개 회귀 없음).

## 2026-09-18 — MWHABIT Membership Visibility + Member Coupon Batch

수강권 공개범위(전체/특정등급/지정회원)와 회원 할인쿠폰(정액/정률) 기능을 추가했다. 두 기능
모두 "UI에서만 숨기는 방식 금지" 원칙에 따라 최종 구매 자격/할인금액을 항상 서버(RLS +
결제 확정 RPC)가 재검증하도록 설계했고, 18개 실제 QA 시나리오(회원 세션 기준, mock 결제 경유)로
검증했다. SQL은 이 세션에 Supabase 직접 실행 수단이 없어 작성만 하고 사용자가 Supabase SQL
Editor에서 직접 적용했다(CLAUDE.md 규칙 3/4) — 전문/적용 순서/확인 방법은 최종 보고서 참고.

- **DB(`add_membership_visibility_and_coupons.sql` + 보정 3건)**: `products.visibility_type`
  (all/grades/selected_members), `membership_product_grades`/`membership_product_members`
  매핑 테이블(둘 다 센터 격리 RLS), `member_can_purchase_product()`/
  `fetch_purchasable_products()` 자격 판정 RPC, `coupons`/`coupon_products`/`member_coupons`
  테이블(같은 쿠폰-회원 쌍은 동시에 active 1개만 허용하는 partial unique index 포함),
  `issue_coupon_to_members()`/`revoke_member_coupon()` RPC. `orders` INSERT RLS와
  `_issue_membership_and_record_payment()`/`refund_membership()`을 확장해 구매 자격 재검증 +
  실제 할인금액 서버 계산 + 결제 성공 시에만 쿠폰 소비(행 잠금으로 동시-사용 방지) +
  전체 환불 시 쿠폰 복원을 구현. 적용 후 실측으로 잡힌 버그 3건(누락된 GRANT, RLS 때문에
  일반 회원 세션에서 늘 false를 반환하던 `member_can_purchase_product()`의 SECURITY DEFINER
  누락, `update_class_safe()` 함수 오버로드 충돌)을 보정 SQL로 수정.
- **매니저 UI**: `app/manager/membership-rules/page.tsx`에 공개범위 설정(등급 다중선택,
  회원 검색+다중선택 — 기존 회원검색 구조 재사용) 추가, 목록에 `[VIP 외 1개 등급]` 같은 배지
  표시. 새 `app/manager/coupons/page.tsx`(쿠폰 생성/지급/회수/상세, `app/manager/goods/page.tsx`
  구조 재사용) 추가.
- **회원 UI**: `app/center/[id]` 구매 화면(`app/checkout/page.tsx`)이 이제 서버가 걸러준
  구매 가능 상품만 보여주고(`fetch_purchasable_products` RPC), 지금 쓸 수 있는 내 쿠폰이 있으면
  결제 화면에 선택 UI를 노출한다(기존 하드코딩 프로모코드 입력과는 별개 경로, 병행 유지).
  단, "직접결제"(센터 방문 결제, `fulfill_order()` 경유)는 쿠폰 검증/소비 로직이 없어 이번
  범위에서 제외했다 — 아래 TODO 참고. 새 `app/mypage/coupons/page.tsx`("내 쿠폰") 추가.

## 2026-09-18 — 릴리스 폴리시 배치 8차 + Business Logic Fix Batch 병합

두 병렬 세션(release-polish-batch 직접 작업과 격리 worktree `mobile-ux-nav-manager-operator-polish`)
을 병합했다. `lib/home.ts`의 위치 반경 필터는 두 세션이 각자 최소 구현을 갖고 있었는데,
Business Logic Fix Batch 쪽(`NEARBY_RADIUS_KM`, `isValidCoordinate` 기반 유효성 검사, 요청
원문 서울/강원/제주/부산 fixture로 9/9 PASS 검증됨)을 기준으로 통일하고, 폴리시 배치 쪽의
`haversineKm()` 순수 함수만 그 단위테스트(`tests/unit/home.nearbyRadius.test.ts`)와의 호환을
위해 유지했다(현재는 Fix Batch 로직이 이 함수를 호출하는 구조로 통합).

## 2026-09-18 — MWHABIT Business Logic Fix Batch: QA에서 발견된 실제 버그 3건 + 기능 갭 1건 수정

Automated Business Scenario E2E Phase 2~4가 발견한 버그/갭을 수정했다. SQL 2건은 이 세션에
Supabase 직접 실행 수단이 없어 작성만 하고 사용자가 Supabase SQL Editor에서 직접 적용해야
한다(CLAUDE.md 규칙 3/4) — 자세한 SQL 전문/적용 순서/확인 방법은 최종 보고서 참고.

- **당일예약 허용 버그(SQL 필요, `fix_same_day_booking_deadline.sql`)**: calc_deadline()이
  순수 날짜 산술이라 기본 설정(group_book_days_before=1)에서는 allow_same_day_booking=true
  여도 당일예약이 항상 마감 거부로 실패했다. 당일 수업 + booking_deadline_min 오버라이드
  없음 + 당일예약 허용 ON이면 마감을 수업 시작 시각으로 대체하도록 reserve_class()/
  reserve_with_membership() 둘 다 수정 — 당일예약 허용 OFF/수업 시작 이후 차단 등 기존
  제한은 그대로 유지. 기존 43개 파일의 같은-날 테스트는 전부 group_book_days_before=0을
  명시적으로 써서 이 버그를 우회해왔음을 확인(회귀 위험 낮음, 정적 분석으로 교차검증).
- **정원 축소 invariant(SQL 필요, `fix_class_capacity_invariants.sql`)**: update_class_safe()
  가 확정 인원과 무관하게 정원을 그대로 줄일 수 있어 "확정 인원 > 정원"인 silent
  over-capacity 상태가 가능했다. 확정 인원보다 작은 값으로의 축소를 명시적으로 거부하도록
  수정("현재 확정 예약 인원(N명)보다 적게 정원을 줄일 수 없습니다.") — 기존 예약은 자동
  취소하지 않음. classes 행을 for update로 잠가 동시 요청과의 race를 방지. 매니저 UI
  (app/manager/classes/page.tsx)에도 동일 조건의 클라이언트 사전 체크 추가(서버가 최종
  권한, UI는 더 친절한 안내용).
- **정원 확대 시 대기자 자동 승격(SQL 필요, 같은 파일)**: update_class_safe()에 정원 확대분
  만큼 대기 순번대로(수강권 유효성 확인, for update 잠금) 자동 승격하는 루프를 추가하고
  promoted_count를 반환하도록 수정. lib/classes.ts의 updateClass() 반환 타입을 갱신해
  관리자 UI가 승격 인원 토스트를 띄우도록 함(app/manager/classes/page.tsx).
- **위치 반경 필터(SQL 불필요, 순수 TS)**: 요청이 가정한 "반경 내 센터만 표시" 기능이 실제
  코드(lib/home.ts)에 없었다 — 좌표 기반 거리순 정렬만 있고 반경 컷오프가 아예 없었음.
  NEARBY_RADIUS_KM(20km, 단일 상수) 기반 반경 필터를 실제로 구현 — 반경 밖 센터/좌표 없는
  센터/잘못된 좌표(범위 밖 숫자) 모두 안전하게 제외, 위치 없으면 기존 fallback 유지.

기존 QA 시나리오(SCN-P1-24, SCN-P1-31/32, 위치 시나리오)를 "BUG reproduction"에서 "expected
behavior PASS" regression test로 전환했다 — expectation을 약화하지 않고 실제 수정된 동작을
그대로 검증하도록 다시 작성. 위치 시나리오는 SQL이 필요 없어 실제 라이브 DB에 대해 즉시
실행해 전부 PASS 확인(9/9). 당일예약/정원 시나리오는 SQL 미적용 상태에서 실행해 의도한 대로
전부 FAIL(레드)하는 것을 확인함 — SQL 적용 후 재실행하면 PASS로 전환되어야 한다.

## 2026-09-18 — Business Scenario E2E Phase 2~4: 동시성/경계값/알림/UI 스모크 실제 검증

Phase 1(대기 자동 승격) 이후 이어서 P1 동시성·경쟁, 날짜/시간 경계, 관리자↔회원 동시
상태, 알림 큐, iOS/Android 대표 UI 스모크까지 실제 라이브 dev DB + 실제 xcodebuild/
gradlew 빌드로 검증했다. 상세 시나리오별 결과는 `tests/integration/scenarios/registry.ts`
참고.

- **Phase 2(동시성)**: `concurrentClient.ts` 신설 — 기존 setup.ts 싱글턴은 세션 전환을
  의도적으로 직렬화해 "진짜 동시 요청"을 표현할 수 없어서, race를 일으키는 RPC 호출만
  독립 client 인스턴스로 Promise.all 실행. 더블클릭 중복예약 방지, 마지막 1자리 경쟁,
  이중취소, 대기승격 동시성(정확히 1명만 승격), 재시도 idempotency 5개 PASS. 과정에서
  "공유 테스트 센터에 누적된 leftover 수강권이 fixture 대신 선택돼 검증이 무의미해지는"
  테스트 설계 결함을 발견/수정(`fetchReservationMembershipId()` 추가 — 실제 사용된
  membership을 역추적해 델타로 검증).
- **Phase 3(경계값/관리자동시성/위치)**: 수강권 만료 경계, 예약마감 경계, 자정 경계,
  관리자 정원 축소/확대를 실제 배포된 RPC(git 시간순 최종본)로 검증. **BUG FOUND 3건**
  (프로덕션 미수정): (1) 기본 설정에서 당일예약이 마감 계산 때문에 항상 거부됨(같은날
  체크 분기에 도달하지도 못함), (2) 정원 축소 시 기존 확정자 자동 정리 없음, (3) 정원
  확대 시 대기자 자동 승격 없음(취소 이벤트에서만 승격). 위치 기반 시나리오는 요청이
  가정한 "반경 필터"가 실제 코드(`lib/home.ts`)에 없고 거리순 정렬만 있음을 확인 —
  실제 구현을 검증.
- **Phase 4(알림/UI 스모크)**: 예약 확정/대기/취소/승격 4개 알림 kind가 DB 트리거로
  정확히 큐잉됨을 확인(`push_notification()`은 순수 INSERT라 실제 발송 코드 없음 —
  "발송 금지" 원칙에 코드로 이미 부합). 홈 TTL 캐시(`app/page.tsx`)는 브라우저 모듈
  레벨 변수라 Node 기반 Shared 레이어에서 원천적으로 테스트 불가함을 확인, BLOCKED로
  정직하게 기록. iOS/Android 대표 예약화면 스모크 테스트를 기존 AppUITests/androidTest
  구조에 추가(`ReservationSmokeTests.{swift,java}`), 실제 `xcodebuild build-for-testing`
  (TEST BUILD SUCCEEDED)/`gradlew assembleDebugAndroidTest`(BUILD SUCCESSFUL)로 BUILD
  PASS 확인(RUNTIME PASS는 미수행 — 후속 과제).

## 2026-09-18 — Business Scenario E2E: 대기 자동 승격(SCN-P0-20~25) 실제 검증

직전 자동 QA Foundation 배치(`07532c1`) 구조를 그대로 재사용해(새 인프라 중복 생성
없음) `tests/integration/scenarios/`에 공용 레이어(types/reporter/invariants/
actors/registry)를 추가하고, 그 위에 그룹 수업 정원/대기 자동 승격 플로우(SCN-P0-20
~25)를 실제 라이브 dev Supabase에 대해 작성·실행해 PASS 확인(`test-results/
business-scenarios/*.json`). 앱/DB 로직은 전혀 건드리지 않음 — 기존 RPC
(`reserve_class`/`cancel_reservation`)를 있는 그대로 호출해서 검증만 함.

- **안전성 감사 먼저(요청 Section 0)**: 별도 QA/staging Supabase 없음(`.env.local`/
  `.env.test.local`이 같은 프로젝트) 확인. 다만 기존 `tests/integration/`(43개 파일)이
  이미 같은 공유 dev DB에 전용 테스트 계정/`"통합테스트센터-%"` 패턴 + 자가치유
  정리로 안전하게 쓰기 작업을 해온 확립된 관례가 있어, 그 위에 얇게 얹는 방식으로
  진행(새 Supabase 프로젝트/SQL/RLS 변경 없음).
- **실측으로 발견한 버그성 사실 2건(추측 아님, 프로덕션 코드 수정 안 함, "BUG FOUND"로만
  보고)**: (1) 루트의 `reservation_functions.sql`이 더 이상 실제 배포본과 다름 —
  진짜 `reserve_class()`는 여러 `add_*/fix_*.sql`이 계속 `create or replace`해왔고,
  `center_settings.waitlist_weekly_limit`이 0(schema 기본값)이면 대기예약 자체를
  거부한다. 게다가 `tests/integration/setup.ts`의 `resetStaleTestCenterSettings()`가
  매 테스트 파일 시작마다 이 값을 0으로 되돌리므로, 대기예약을 검증하려는 테스트는
  매번 명시적으로 켜야 한다(새 SQL 아님 — 기존 fixture admin 클라이언트로 기존
  컬럼값만 설정). (2) `memberships` INSERT는 매니저의 `customer.member.issue_pass`
  권한이 있어야 통과한다(`fix_membership_rls.sql`) — 일반 회원 세션으로는 최초 발급이
  실패한다. 기존 `createTestMembership()`을 회원 세션 직후 호출하는 듯 보이는 기존
  테스트 파일들은 해당 (profile,center) 조합이 이전 실행에 이미 있어 admin(update)
  분기를 타서 우연히 통과해온 것으로 보임 — 새 파일은 이 우연에 기대지 않음.
- **3번째/4번째 예약 주체(memberC/D) 설계**: 새 계정/Secret을 만들지 않고, 기존
  `TEST_USER_A/B` 계정 안에 앱이 실제로 지원하는 "가족/추가 프로필" 기능
  (`lib/profiles.ts`)으로 서브 프로필을 만들어 충당 — capacity/waitlist는 profile_id
  단위로 동작해 검증 목적에 완전히 부합.
- **invariant 설계 보정**: `cancel_reservation()` 실제 본문 확인 결과, 대기 승격 시
  나머지 대기자의 `waitlist_order` 값은 재정렬되지 않음(승격자만 null) — "waitlist
  순번 재정렬"을 문자 그대로 구현하면 실제 코드와 안 맞는 거짓 실패가 나서, "중복
  없음 + ORDER BY로 다음 대상 정확히 복원 가능"만 검증하도록 조정.
- **npm 스크립트 추가**: `qa:business:p0`/`qa:business:p0p1`/`qa:business:all`
  (`vitest -t` 필터로 우선순위별 실행).
- **남은 범위**: P1 동시성/경쟁, 날짜 경계, 관리자↔회원 동시 상태, P2 UI/권한/결제/
  알림/캐시(특히 7차 배치 홈 TTL 캐시) 대부분 미착수 — `tests/integration/
  scenarios/registry.ts`에 시나리오별 상태(`implemented`/`covered-by-existing`/
  `not-automated`/`blocked`)를 정직하게 기록, `docs/TODO.md` P1-46 참고.

## 2026-09-18 — 릴리스 폴리시 배치 8차: Root Navigation 정책, 관리자 알림 전체삭제/swipe/pin,
회원 검색·필터 UX, 테마 미리보기, 태블릿 스플래시 로고 왜곡, 운영자 종목/센터 검색

격리 worktree(`mobile-ux-nav-manager-operator-polish` 브랜치, release-polish-batch 기준)에서
진행 — 같은 시각 다른 세션이 예약 당일예약/정원 invariant/위치 반경 SQL을 별도로 다룸(병합 시
조정 필요, 아래 lib/home.ts 항목 참고).

- **Root Navigation 정책**: `lib/navState.ts`에 `isRootNavPath`/`rootNavState` 추가. 회원
  5탭(홈/예약/내예약/알림/마이), 관리자 4탭(수업/회원/알림/더보기), 운영자 1탭(운영 홈)에서
  iOS edge-swipe(신규 `ios/App/App/NavigationPolicyPlugin.swift`로
  `allowsBackForwardNavigationGestures` 화면별 토글)와 Android 하드웨어/제스처 back
  (`CapacitorBootstrap.tsx`의 기존 backButton 리스너 확장)이 이전 화면(로그인/이전 모드)으로
  못 가게 막음. 로그인 성공 후 홈 이동(로그인/카카오·네이버 콜백/계정 병합, 총 6곳)을
  `location.href`(push) → `location.replace()`로 변경. 마이페이지 "운영자 설정" 등 root로
  가는 나머지 링크들도 `replaceTabNavigation`으로 통일. `NavigationPolicyPlugin.swift`가
  Xcode 프로젝트 타겟에 등록 안 돼 있어 실제 `xcodebuild build-for-testing`이 실패하던 것도
  같이 발견해 고침(project.pbxproj 4곳 등록).
- **관리자 알림**: 전체 삭제(ConfirmDialog 재사용, 더블탭 방지) + swipe-to-reveal 고정/삭제
  액션(신규 범용 `app/components/SwipeRow.tsx`, transform 기반이라 리스트 rerender 없음).
  고정 상태는 `add_notification_pin.sql`(`notifications.pinned` 컬럼, 기존 RLS 재사용)로
  서버 영구 저장 — React state/localStorage만으로 저장하지 않음. "더보기" 버튼을
  `justify-content:center` 기반으로 다시 짜 폭과 무관하게 중앙 정렬.
- **관리자 회원**: "등급 전체"/"상태 전체"를 고정하고 실제 칩만 horizontal scroll되게 구조
  분리. 검색 성능 — keystroke마다 전체 화면 로딩으로 바뀌던 것 제거(최초 진입만 풀스크린,
  이후는 이전 결과 유지 + "검색 중…" 표시), 등급/상태/검색필드 변경은 즉시 반영, keyword
  타이핑만 180ms 디바운스(기존 전부 300ms), stale response 가드 추가.
- **테마 설정 미리보기**: "기본(라이트)"/"다크 모드" 카드가 `var(--bg)`(=현재 적용된 테마)를
  그대로 써서 시스템이 다크면 라이트 옵션도 어둡게 보이던 버그 수정 — 각 옵션을 그 옵션이
  뜻하는 결과 테마의 고정 색으로 직접 그림. "시스템 설정 따르기"만 `matchMedia`로 실제 OS
  상태를 실시간 반영.
- **태블릿 스플래시 로고 왜곡(Android)**: Android 12 미만 기기의 레거시 스플래시가 320x480
  고정 비율 비트맵을 `windowBackground`로 직접 참조해 태블릿(다른 종횡비)에서 로고가
  늘어나 보이던 게 원인 — 새 `drawable/splash_background.xml`(layer-list, gravity=center)로
  감싸 해결(기존 이미지 asset 재사용, 신규 없음). iOS는 LaunchScreen이 Auto Layout
  기반(`scaleAspectFit`)이라 애초에 이 문제가 없음을 확인.
- **운영자 종목 관리**: 이모지 제거, 홈 화면과 같은 아이콘 소스(`app/components/categoryIcons.tsx`
  로 단일화, 이미지 로드 실패 시 UiIcon 자동 대체) 재사용. "추가" 버튼-입력 수직 중앙 정렬.
- **운영자 센터 승인 관리**: 검색창 추가(센터명/대표자/주소/전화/사업자번호, 대소문자 무시,
  전화번호 "-" 유무 무관, client-side filtering이라 server round-trip 없음). 검색/상태 필터
  독립 유지, empty state를 "필터에 없음"과 "검색 결과 없음"으로 구분.
- **홈 상단 spacing**: `.home-heading-row`에 `margin-top:10px` 추가(safe-area 패딩과 중복
  없음, 이후 요소 간격 불변).
- **공용 로딩 스켈레톤**: 고정 250px라 화면 상단에만 몰리던 것을 `min(72dvh,640px)` +
  list-row 모양 스켈레톤 반복으로 완화(화면별 맞춤 스켈레톤은 범위 밖, TODO 참고).
- **위치 기반 반경 필터**: 이 worktree엔 미구현 상태였어서(병렬 세션이 다룰 가능성) 최소
  구현(`lib/home.ts`의 `NEARBY_RADIUS_KM`/`haversineKm`)과 단위 테스트만 추가 — 병렬 세션의
  구현과 병합 시 조정 필요.
- iOS `xcodebuild build-for-testing`(`generic/platform=iOS Simulator`) TEST BUILD
  SUCCEEDED, Android `./gradlew compileDebugAndroidTestSources assembleDebugAndroidTest`
  BUILD SUCCESSFUL 둘 다 실제 검증(GoogleService-Info.plist/App.entitlements 임시
  플레이스홀더 생성 후 검증 직후 즉시 삭제, 커밋 안 됨) — 과정에서 XML 주석 "--" 오류
  (`colors.xml`)도 같이 발견해 수정.

## 2026-09-18 — 자동 QA 인프라 구축: iOS XCUITest + Android Espresso 기반 마련

앱 기능은 전혀 안 건드리고, 핵심 사용자 플로우(탭 전환, 회원/관리자 모드, 검색,
safe-area 구조)를 자동으로 검증할 수 있는 UI 테스트 뼈대를 처음으로 추가.

- **기술적 전제**: 이 앱은 Capacitor `server.url` 모드라 화면 전부가 WKWebView/Android
  WebView 콘텐츠고, 별도 네이티브 UI가 없음 — 두 플랫폼의 UI 테스트 프레임워크가
  WebView 안을 보는 방식이 근본적으로 달라서(iOS XCUITest는 label/value/placeholder
  텍스트로만 조회 가능, `accessibilityIdentifier` 사용 불가 — Apple 공식 문서로 확인;
  Android Espresso-Web은 실제 DOM CSS 셀렉터/`id`로 직접 조회 가능) 두 플랫폼의
  구현 전략이 다름. iOS는 이 앱이 한국어 단일 언어(다국어 로드맵 없음 확인)라 기존
  한국어 텍스트를 그대로 안정적인 조회 키로 재사용 — 기존 엘리먼트의 `aria-label`을
  덮어써 실제 스크린리더 사용자의 접근성 경험을 망가뜨리는 방식은 쓰지 않음(요청의
  "실제 UI/UX 변경 금지" 원칙). Android는 Espresso-Web이 기존 CSS 클래스로 바로 조회
  가능해 웹 앱 코드를 한 줄도 안 건드림.
- **iOS**: `ios/App/App.xcodeproj/project.pbxproj`에 신규 `AppUITests` XCUITest 타겟을
  객체 그래프 수준에서 직접 추가(PBXNativeTarget/PBXTargetDependency/
  PBXContainerItemProxy/XCConfigurationList 등, Batch 6의 SPM 패키지 추가와 동일한
  방식). 이 프로젝트에 커밋된 공유 scheme이 한 번도 없었어서 `App.xcscheme`도 새로
  작성. 테스트 파일 6개(`ios/App/AppUITests/`) — 앱 실행/홈 표시, 하단 탭 전환,
  회원↔관리자 모드, 검색, safe-area(헤더 frame이 상태바 영역을 침범하지 않는지 —
  `XCUIElementTypeQueryProvider.statusBars` 공식 API로 frame 비교), background/
  foreground. iOS Debug/Release 앱 빌드 + AppUITests Debug/Release build-for-testing
  전부 성공. 실제 시뮬레이터 1회 실행 시도 — 이 샌드박스의 가짜(placeholder)
  GoogleService-Info.plist 때문에 Firebase가 API 키 검증에 실패해 앱이 크래시함을
  확인(`FIRInstallations validateAPIKey`, crash log로 원인 확정) — 테스트/앱 코드
  버그가 아니라 가짜 Firebase 설정의 당연한 결과, 실제 키가 있는 환경에서는 재현
  안 돼야 정상.
- **Android**: 남아있던 Capacitor 템플릿 기본 테스트 2개(`com.getcapacitor.myapp`
  패키지, 실제 앱 패키지 `com.mwhabit.app`와 안 맞아 돌았으면 실패했을 죽은 코드) 삭제.
  `espresso-web`/`uiautomator`/`androidx.test:rules` 추가(전부 `dl.google.com` 최신
  stable 확인, 추측 안 함). `android/app/src/androidTest/java/com/mwhabit/app/`에
  테스트 파일 6개 — iOS와 동일한 플로우 커버, 추가로 하드웨어 back이 탭 전환의
  replace 정책(6/7차 배치)을 어기지 않는지 회귀 테스트 포함. `assembleDebugAndroidTest`
  로 실제 instrumentation APK까지 패키징 성공 — 그 과정에서 처음으로 실제 발견된 버그:
  `com.google.android.libraries.identity.googleid`(6차 배치, Google 네이티브 로그인용)
  가 전이 의존성으로 끌어오는 구식 `kotlin-stdlib-jdk7/8`가 여러 서브모듈에서 각각
  resolve되며 "Duplicate class" 빌드 실패를 일으키고 있었음(`./gradlew :app:dependencies`
  로 직접 추적 확인) — `android/build.gradle`의 `allprojects` 블록에 전역 exclude
  추가로 수정(이미 `kotlin-stdlib` 본체에 합쳐진 빈 아티팩트 제외라 동작 영향 없음).
- **테스트 계정 정책**: 외부 OAuth(Google/Apple/Kakao/Naver)는 전혀 자동화하지
  않음 — 버튼 존재/탭 가능 여부만 확인. 로그인이 필요한 테스트는 기존 Playwright
  E2E 스위트(`tests/e2e/`)와 완전히 같은 이름의 테스트 계정 env var
  (`TEST_USER_A_EMAIL` 등, 새로 안 만듦)를 재사용 — iOS는 `xcodebuild`의
  `TEST_RUNNER_` 접두사 공식 메커니즘, Android는 `testInstrumentationRunnerArguments`
  (Gradle이 호스트 env를 읽어 계측 인자로 전달)로 각각 주입. 계정 정보가 없으면
  실패가 아니라 건너뜀(graceful skip).
- **문서/CI**: `docs/AUTOMATED_QA.md`(신규) — 로컬 실행법(iOS/Android), Firebase Test
  Lab 제출 명령(`gcloud firebase test android/ios run`), 실패 산출물 위치, 자주 나는
  오류 해결법. `.github/workflows/mobile-ui-qa.yml`(신규) — `workflow_dispatch`
  전용(기존 `test.yml`/배포 게이트에 전혀 영향 없음), Secrets 없으면 두 job 모두
  경고만 남기고 조용히 건너뜀. iOS CI job은 `App.entitlements`/
  `GoogleService-Info.plist`가 저장소에 없어 아직 실제로는 실패함 — Secrets 기반 복원
  스텝 추가가 후속 작업으로 필요함을 명시적으로 남김(얼버무리지 않음).
- **SQL 변경**: 없음. DB/RLS/결제/예약 백엔드 로직: 전혀 안 건드림.
- **검증**: `npm run build`/`npx tsc --noEmit`(신규 오류 0) 클린, `npx vitest run
  tests/unit` 57파일/403개 전부 통과(변경 없음 — 웹 앱 코드를 안 건드렸으므로 당연함).
  iOS: App Debug/Release 빌드 + AppUITests build-for-testing Debug/Release 전부
  성공. Android: `assembleDebug`/`assembleRelease`/`assembleDebugAndroidTest`
  전부 성공, 세 APK(app-debug/app-release-unsigned/app-debug-androidTest) 전부 생성
  확인 — Firebase Test Lab 제출 준비 완료.

변경 파일: `ios/App/App.xcodeproj/project.pbxproj`,
`ios/App/App.xcodeproj/xcshareddata/xcschemes/App.xcscheme`(신규),
`ios/App/AppUITests/*.swift`(신규 6개), `android/build.gradle`,
`android/app/build.gradle`, `android/variables.gradle`,
`android/app/src/androidTest/java/com/mwhabit/app/*.java`(신규 6개),
`android/app/src/androidTest/java/com/getcapacitor/myapp/ExampleInstrumentedTest.java`
(삭제), `android/app/src/test/java/com/getcapacitor/myapp/ExampleUnitTest.java`(삭제),
`docs/AUTOMATED_QA.md`(신규), `.github/workflows/mobile-ui-qa.yml`(신규).

## 2026-09-17 — 릴리스 폴리시 배치 7차: safe-area 전수 재감사 + 상태바 아이콘 색 + 체감 성능

실기기 재신고: 6차 배치에서 `.header`/`.back-header` 공용 계약을 고쳤는데도 홈/예약
화면이 스크롤 없이 첫 페인트부터 여전히 상태바와 겹침. "패딩을 더 넣는" 대신 전수
감사로 진짜 원인을 찾았다.

- **근본 원인(패턴)**: 6차 배치는 `.header`/`.back-header` 두 selector만 고쳤는데,
  이 앱에는 그 공용 계약과 무관한 전용 헤더 selector가 더 있었다 — 그리고 그중 하나
  (`.member-home .header`)는 `.header`보다 specificity가 높아 6차의 수정 자체를
  무효화하고 있었다. 전수 감사로 5곳에서 동일 패턴을 발견·수정:
  1. `.member-home .header`(홈) — `.header` 기본 규칙보다 specificity가 높은 override가
     safe-area 없이 `padding: 22px ...`로 통째로 덮어씀.
  2. `.resv-page-head`(예약) — `.header`/`.back-header`와 전혀 다른 전용 selector라
     애초에 6차 감사 대상 밖, safe-area 자체가 한 번도 없었음.
  3. `.mgr-mode-bar`(관리자 홈 + 플랫폼 어드민 3화면) + `.manager-home-v2` override —
     역시 전용 selector, safe-area 없었음.
  4. `.toast`/`.error-toast`/`.noti-toaster`(회원 화면 기본 토스트/실시간 알림 팝업) —
     `top: 18px`/`12px` 고정값, manager/admin 변형만 이미 safe-area가 있었음.
  전부 sticky + `max(Npx, var(--safe-top))` 패턴으로 통일.
- **상태바 아이콘 색 동기화(신규)**: 이 앱은 시스템 다크/라이트와 별개로 앱 안에서
  테마를 직접 고를 수 있는데, 상태바 아이콘 색을 한 번도 명시적으로 설정한 적이 없어
  기기 시스템 설정만 따라갔다 — 시스템은 라이트인데 앱은 차콜(다크)이면 어두운 배경에
  어두운 아이콘이 남을 수 있었다. 이미 설치된 공식 `@capacitor/status-bar`의
  `StatusBar.setStyle()`을 테마 전환 시점(콜드 스타트 인라인 스크립트 + 런타임 전환
  둘 다)에 호출하도록 추가 — iOS/Android 둘 다 새 네이티브 코드 없이 해결.
- **Android 네이티브 점검**: `MainActivity.java`(EdgeToEdge.enable() + 콘텐츠 뷰에
  직접 시스템 바 padding, CSS env(safe-area-inset-*)에 기대지 않는 기존 구조)를
  코드로 재확인 — 구조적으로 안전하다고 판단해 이번 배치에서 네이티브 파일은
  건드리지 않음(상태바 아이콘 색만 JS 쪽에서 추가).
- **체감 성능**: 홈 화면이 다른 탭에 갔다가 재진입할 때마다(Next.js App Router는
  페이지 컴포넌트를 탭 전환마다 새로 마운트함) 센터/클래스/배너/카테고리 목록이 매번
  비었다가 다시 채워지고, GPS 위치를 매번 새로 기다리느라(최대 4초) fetch 시작
  자체가 늦어지던 문제 — 모듈 레벨 캐시(TTL 30초, 데이터 정확성은 항상 새로 fetch해서
  유지) + 마지막 위치 캐시로 재진입 시 즉시 이전 결과를 먼저 보여주고 백그라운드로
  갱신하도록 수정. 토글 스위치 애니메이션도 `left`(레이아웃 트리거) 대신
  `transform`(컴포지터 전용)으로 교체.
- **검증**: `npm run build`/`npx tsc --noEmit` 클린, `npx cap sync ios`/`android`,
  iOS 시뮬레이터 Debug + 제네릭 Release, Android assembleDebug + assembleRelease 전부
  성공. 신규 유닛테스트 15개(safe-area 감사 12개 + 상태바 스타일 동기화 6개 + 홈
  재진입 캐시 6개 — 일부 겹침) 포함 전체 403개 통과.

변경 파일: `app/globals.css`, `app/layout.tsx`, `app/page.tsx`,
`app/settings/theme/page.tsx`, `lib/nativeTheme.ts`,
`tests/unit/safeArea.headerOverrideAudit.test.ts`(신규),
`tests/unit/nativeTheme.statusBarStyleSync.test.ts`(신규),
`tests/unit/homePage.reentryCache.test.ts`(신규).

## 2026-09-16 — Google Play 출시 준비: 공개 계정 삭제 안내 페이지(`/account-deletion`) 추가

Google Play Console "데이터 보안 > 계정 삭제 URL"에 제출할 외부 웹페이지가 필요해 신설.
로그인 없이 접근 가능(다른 `/legal/*` 페이지와 동일하게 인증 체크 없음). 내용은 실제
탈퇴 구현(`app/mypage/info/page.tsx`의 "내 정보 관리 → 계정 탈퇴", `lib/accountDeletion.ts`,
`supabase/functions/delete-account/index.ts`)을 코드로 확인해 사실에 맞게 작성 — 계정
탈퇴 시 개인정보(이름/전화번호/주소/프로필/아바타/푸시 토큰)는 삭제·익명화되고
`auth.users`도 실제 삭제(재가입 허용)되며, 예약/구매/결제 기록은 법적 보존 목적으로
개인정보와 분리되어 남는다는 점을 그대로 반영. 앱에 로그인할 수 없는 사용자를 위한
이메일(`contact@mwhabit.com`) 삭제 요청 절차와 `/legal/privacy` 링크도 포함. 기존
계정 삭제 API/DB/RLS/Edge Function은 수정하지 않음(안내 페이지만 신규 추가).

변경 파일: `app/account-deletion/page.tsx`(신규).

## 2026-09-15 — 릴리스 폴리시 배치 6차: 검색 화면 back/search 버튼 UI 정리

실기기 QA(item 12) — 뒤로가기 버튼은 이미 44×44 터치 타겟 + 광학 중앙정렬이 되어
있었지만(회귀 확인용 테스트만 추가), 검색 CTA(`.search-go`)가 입력창(`.search-input`,
50px)보다 6px 낮아(44px) 나란히 보면 높이가 어긋나 보였고, disabled 상태 스타일이
아예 없었다.

- `.discovery-page-v2 .search-go`의 `height`를 입력창과 동일한 50px로 통일(44px 터치
  타겟 요구사항은 그대로 만족).
- `:disabled` 상태 스타일 추가(`opacity:.5; cursor:default` — `.primary-btn:disabled`
  등 기존 관례 재사용).
- 검색 입력창은 이미 16px 폰트라 iOS 자동 확대 문제 없음(회귀 확인용 테스트 추가).
- **검증**: `npm run build` 클린, 신규 유닛테스트 5개 포함 전체 379개 통과.

변경 파일: `app/globals.css`, `tests/unit/searchPage.backSearchButtonUi.test.ts`(신규).

## 2026-09-15 — 릴리스 폴리시 배치 6차: 관리자 "더보기" 화면 하단 여백 과다(이중 스페이서) 수정

실기기 QA: 관리자 "더보기" 화면 마지막 메뉴와 하단 nav 사이 공백이 과하다는 신고.
`git blame`격으로 CSS를 훑어보니 "final"이라고 주석 붙인 `.manager-home-v2` 여백 수정
시도가 최소 4세대(92px/128px, 170px/110px, 28px, 104px!important) 쌓여 있었고, 그중
가장 나중 것(104px !important)만 실제로 이기는데도 JSX에는 그와 별개로 스크롤 영역
자체를 한 번 더 늘리는 스페이서 엘리먼트(`.manager-menu-end-spacer`, height:
clearance+132px)가 그대로 남아 여백이 이중으로 쌓이고 있었다.

- 스페이서 엘리먼트를 JSX(`app/manager/page.tsx`)와 CSS 양쪽에서 완전히 제거.
- 죽은(더 이상 적용되지 않는) 92px/128px, 170px/110px, 28px 버전 규칙을 정리하고
  실제로 적용되는 `calc(var(--floating-nav-clearance) + 104px) !important` 하나만
  남김 — `--floating-nav-clearance`가 이미 "nav 실제 높이 + safe-bottom"을 계산해두고
  있어(app/globals.css) 요청된 "nav 실제 높이+safe bottom+디자인 여유분" 계산 방식과
  일치.
- `background: var(--bg)` 등 여백과 무관한 선언은 살아있는 규칙에 그대로 보존.
- **검증**: `npm run build`/`npx tsc --noEmit` 클린, 신규 유닛테스트 4개(이중 스페이서
  재도입 방지) 포함 전체 374개 통과.

변경 파일: `app/manager/page.tsx`, `app/globals.css`,
`tests/unit/managerHome.bottomWhitespace.test.ts`(신규).

## 2026-09-15 — 릴리스 폴리시 배치 6차: 만료/소진 수강권 정렬·CTA 정책 + 백엔드 예약 강제 확인

마이페이지 수강권 목록에서 만료된 수강권이 활성 수강권보다 위에 뜨고, 만료돼도
"이 수강권으로 예약하기" CTA가 그대로 보이던 문제 — 새 DB 상태값 없이 기존
`memberships.status` enum(schema.sql: active/expired/paused/refunded/transferred)만
써서 해결.

- **정렬 정책**: `lib/mypage.ts`에 `classifyMembershipDisplay()`/
  `sortMembershipsForDisplay()` 순수 함수 추가 — 활성 → 시작 예정 → 정지중(사용 가능)
  → 만료/소진(항상 마지막) 순. 근본 원인은 `fetchMyPage()`의 DB 쿼리가
  `order("expires_at", ascending:true)`만 썼던 것(오래된 만료일이 정렬상 가장 앞으로
  옴) — 클라이언트에서 tier 재배치 후 반환.
- **CTA 정책**: `app/mypage/page.tsx` — 만료/소진 카드는 "이 수강권으로 예약하기"를
  절대 안 보여줌. 1순위 "다시 구매하기"(같은 상품이 아직 판매 중이면
  `/checkout?center=&product=`로 직행, 상품이 사라졌으면 센터 상세 구매 가능 목록으로
  폴백) → 2순위 "센터 문의하기"(상품은 없어졌지만 센터는 살아있으면 기존 `/inquiries`
  1:1 문의 화면 재사용, 새 시스템 없음) → 3순위 CTA 없음(센터/상품 둘 다 비활성).
  가용성 조회(`fetchRepurchaseAvailability()`, 신규)는 만료/소진된 pass만 골라 별도
  호출해 활성 수강권만 있는 대다수 사용자에게 불필요한 쿼리가 안 붙게 함. 만료 카드는
  전체 카드 클릭도 예약 화면으로 안 감(`<a>`→`<div>`), progress bar도 100%로 표시(횟수가
  남아 있어도 기간 만료면 "아직 쓸 수 있어 보이는" 착시 방지) — 과도한 회색 처리는
  하지 않음.
- **백엔드 예약 강제(item 9) 조사 결과**: `reserve_class`/`reserve_with_membership`
  (회원 셀프 예약이 실제로 쓰는 두 경로, `reservation_functions.sql`/
  `add_rolling_month_product_expiry.sql`의 최신 재정의 기준)는 서버에서
  `expires_at >= current_date`/`remaining_count > 0`/(reserve_with_membership는)
  `status = 'active'`를 전부 다시 검증한다 — **UI 가드가 아니라 실제 서버 강제이며,
  release blocker 아님**. 단, `manager_book_member`(관리자 수동 배정)는
  `expires_at`을 검사하지 않는데, 함수 자체 주석("수강권 지정 시 유효성만 확인 =
  보강 허용")상 매니저가 만료된 수강권으로도 보강 수업에 배정할 수 있게 하려는 의도로
  보인다 — 버그로 단정하지 않고 사용자 확인이 필요한 항목으로 최종 보고서에 별도
  기재(SQL 변경 없음, 이 배치에서 손대지 않음). `docs/DATABASE.md`가 이미 밝히듯
  실제 운영 DB에 어느 버전이 최종 적용됐는지는 이 저장소의 파일만으로 100% 확정할 수
  없어, 최종 보고서에 "실제 Supabase 콘솔에서 `pg_get_functiondef`로 한 번 더 확인
  권장" 안내를 포함함.
- **검증**: `npm run build`/`npx tsc --noEmit` 클린, 신규 유닛테스트 16개(정렬 10개 +
  CTA 6개) 포함 전체 370개 통과.

변경 파일: `lib/mypage.ts`, `app/mypage/page.tsx`,
`tests/unit/mypage.membershipDisplay.test.ts`(신규),
`tests/unit/mypage.expiredMembershipCta.test.ts`(신규).

## 2026-09-15 — 릴리스 폴리시 배치 6차: 탭/모드 전환 edge-swipe 뒤로가기 히스토리 정책

edge-swipe 뒤로가기가 "탭 전환"(바텀 nav, 회원↔관리자 모드)과 "상세 진입"(1:1 문의,
프로필 수정 등)을 구분하지 못하고 전부 되돌아가던 문제 — 탭 전환은 REPLACE(되돌아가면
안 됨), 상세 진입은 PUSH(되돌아가야 정상) 의미로 명확히 나눴다.

- **BottomNav(5탭)/ManagerNav(4탭)**: 이미 이전 배치(3차, 2026-09-14)에서 `<a href>`
  전체 페이지 로드 대신 Next.js `<Link>`(클라이언트 라우팅)로 바뀌어 있었다 — 여기에
  `replace` prop 한 줄씩만 추가(`router.replace()` → `history.replaceState`,
  WKWebView 뒤로가기 목록에 새 항목을 안 남김). 별도 커스텀 라우터/가드 레이어 없이
  Next.js 공식 기능만으로 해결.
- **탭-동등 단축 진입**(마이페이지의 "관리자 모드로 전환"/"예약 내역", 관리자 화면의
  "회원 모드로 전환", 플랫폼 어드민 3곳의 "회원 모드로" 복귀, 홈 화면의 "관리자 모드"
  버튼)은 전부 여전히 일반 `<a href>`(전체 페이지 로드)를 쓴다 — `lib/navState.ts`에
  작은 헬퍼 `replaceTabNavigation(e, href)`를 추가해(일반 좌클릭만 가로채
  `location.replace()`, Cmd/Ctrl/Shift/Alt/중클릭은 새 탭 열기 위해 그대로 기본 동작에
  맡김) 총 7개 지점에 `onClick`으로만 적용 — `href`는 그대로 둬서 접근성/폴백은
  기존과 동일.
- **상세 화면 링크는 전혀 건드리지 않음** — 나머지 대다수 링크(1:1 문의, 프로필 수정,
  구매내역, 관리자 목록→상세 등)는 일반 `<a>` 클릭의 기본 동작 자체가 이미 올바른
  "push"라 손댈 필요가 없었다.
- **딥링크로 탭에 바로 진입한 경우**: replace는 "현재 항목을 교체"하는 동작이라, 첫
  진입(교체할 이전 항목이 없음)이면 자기 자신을 교체할 뿐 새 항목이 생기지 않는다 —
  별도 분기 처리 없이 자연스럽게 안전.
- **검증**: `npm run build`/`npx tsc --noEmit` 클린, 신규 유닛테스트 9개(정책 회귀
  방지 — replace/push 판별 로직 + 7개 지점 소스 고정) 포함 전체 354개 통과.

변경 파일: `lib/navState.ts`, `app/components/BottomNav.tsx`,
`app/components/ManagerNav.tsx`, `app/mypage/page.tsx`, `app/manager/page.tsx`,
`app/page.tsx`, `app/admin/settlement/page.tsx`, `app/admin/subscriptions/page.tsx`,
`app/admin/centers/page.tsx`, `tests/unit/navState.replaceTabNavigation.test.ts`(신규).

## 2026-09-15 — 릴리스 폴리시 배치 6차: 상단 safe-area 겹침 구조적 재진단(3번째 재신고 대응)

홈 화면 상단 텍스트가 상태바와 겹친다는 신고가 CSS 패치를 세 번 거치고도 반복됐다 —
이번엔 "또 다른 selector 패치"가 아니라 근본 원인을 다시 진단했다.

- **근본 원인**: `@capacitor/status-bar`의 `overlaysWebView`는 `capacitor.config.ts`의
  선언적 config로 지정하면 브릿지 초기화 시점(첫 페인트 "전")에 네이티브가 직접
  적용한다(`StatusBarPlugin.swift`의 `override load()` 확인함 — `getConfig()`를 읽어
  `StatusBar(bridge:config:)`를 곧바로 생성). 그런데 `CapacitorBootstrap.tsx`가 이 값을
  또 JS로 `StatusBar.setOverlaysWebView({overlay:true})` 호출해 매 페이지 로드마다(이
  앱은 탭 전환마다 전체 페이지가 새로 로드됨) 이미 적용된 값을 다시 네이티브 브릿지로
  왕복시키고 있었다 — 이 왕복은 항상 첫 페인트 "이후"에 일어나므로, CSS의
  `env(safe-area-inset-top)` 값 자체는 이미 맞는데도 레이아웃이 다시 계산되는 짧은
  창이 매 화면 전환마다 생겨 반복 재현됐다. 이 JS 호출을 제거하고
  `capacitor.config.ts`에 `StatusBar: { overlaysWebView: true }`를 명시(Capacitor 기본값과
  동일하지만 의도를 코드로 고정) — Android는 이미 `MainActivity.java`의
  `EdgeToEdge.enable()`이 동일 역할을 네이티브로 담당 중이라 그대로 둠.
- **헤더 sticky 고정(iOS Settings 스타일)**: `.header`(홈 등 탭 루트)와 `.back-header`
  (이 앱에서 ~50개 화면이 재사용하는 유일한 공용 상세/뒤로가기 헤더)에
  `position: sticky; top: 0; background: var(--bg)`만 추가 — WKWebView 최상위 문서
  스크롤(이미 검증된 네이티브 러버밴드 메커니즘, 회귀 금지 항목)은 전혀 안 건드리고,
  iOS WebKit이 `position:sticky` 요소를 elastic overscroll 중에도 뷰포트 상단에 그대로
  고정해주는 표준 동작만 이용했다(이미 `.manager-chrome`이 같은 패턴을 쓰고 있어 이
  코드베이스에서 검증된 방식). `.back-header`가 공용 계약이라 이 한 줄만으로 재사용하는
  화면 전부에 일괄 적용됨 — "화면마다 ad-hoc 패치" 대신 요청된 공용 계약의 실제 구현.
  `.noti-head`/`.mypage-titlebar`/`.discovery-page-v2 .search-header`도 동일 적용.
- **1:1 문의 목록 화면 이중 safe-area 패딩 버그**: "새 문의" 버튼 위 공백이 과하다는
  신고 — `.inquiry-head`가 `.noti-head`(알림함 전용 단독 최상단 바)와 같은 규칙을
  공유해 이미 `.back-header`가 처리한 safe-area 위에 `min-height:96px`짜리 "또 다른
  최상단 바"를 이중으로 쌓고 있었다. `.inquiry-head`를 별도 규칙으로 분리 —
  safe-area/큰 min-height 제거(자기 자신은 단독 헤더가 아니라 `.back-header` 아래 붙는
  보조 서브헤더이므로 필요 없음).
- **검증**: `npm run build`/`npx tsc --noEmit` 클린, 신규 유닛테스트 5개(구조 회귀
  방지) 포함 전체 345개 통과. 디바이스 실측은 다음 QA 라운드에서 재확인 필요(이 환경엔
  iOS 실기기/시뮬레이터 화면 접근이 없음).

변경 파일: `app/components/CapacitorBootstrap.tsx`, `capacitor.config.ts`,
`app/globals.css`, `tests/unit/safeArea.stickyHeaderContract.test.ts`(신규).

## 2026-09-15 — 릴리스 폴리시 배치 6차: Google 네이티브 로그인(release blocker) + 소셜 버튼 영구 비활성화 방어

실기기 QA(Vercel Preview, PR #150 기준)에서 Google 로그인이 완전히 깨져 있었다 — 기존
`signInWithOAuth("google")`가 이 앱의 `server.url` 모드 WKWebView 안에서
accounts.google.com으로 직접 이동하는데, Google이 임베디드 WebView OAuth를
`disallowed_useragent` 정책으로 서버 단에서 차단한다. 그 결과 로그인이 앱 안에서
끝나지 않고, 실패 상태로 돌아오면 `socialLoading`이 리셋될 기회가 없어(에러가 우리
코드로 reject되지 않음) 구글/카카오/네이버/애플 버튼이 전부 영구 비활성화되는 사고로
이어졌다.

- **Google 네이티브 로그인 iOS**: `ios/App/App/GoogleSignInPlugin.swift`(로컬 커스텀
  플러그인, `GoogleSignIn-iOS 9.0.0+` SPM 패키지 직접 추가 — Firebase와 동일한
  `project.pbxproj` 직접 편집 방식) → `GIDSignIn.signIn(withPresenting:hint:
  additionalScopes:nonce:)` → `signInWithIdToken`. `SceneDelegate.swift`에 플러그인
  등록 + `GIDSignIn.sharedInstance.handle(context.url)` 콜백 처리 추가.
  `@capgo/capacitor-social-login`(Facebook SDK+Alamofire를 불필요하게 끌어옴,
  `Package.swift` 확인 후 기각)과 `@codetrix-studio/capacitor-google-auth`(2년+ 방치,
  기각) 둘 다 검토 후 기각 — Apple과 동일한 "로컬 커스텀 플러그인" 패턴 재사용.
- **Google 네이티브 로그인 Android**: `android/app/src/main/java/com/mwhabit/app/
  GoogleSignInPlugin.java` — `androidx.credentials`(Credential Manager, Google 공식
  최신 권장 API, 레거시 `play-services-auth` `GoogleSignInClient`는 deprecated) +
  `com.google.android.libraries.identity.googleid`(1.2.0). `MainActivity.java`에
  `registerPlugin()` 추가. `android/variables.gradle`/`android/app/build.gradle`에
  버전/의존성 추가.
- **공통**: `lib/googleAuth.ts` — Apple(`lib/appleAuth.ts`)과 동일한 raw/hashed nonce
  패턴, `isGoogleNativeSignInSupported()`는 iOS/Android 둘 다 true(Apple과 달리 Google
  네이티브 SDK는 두 플랫폼 다 있음). `app/login/page.tsx`의 google 분기는 네이티브
  플랫폼에서만 이 경로로 들어가고, 일반 웹은 기존 `signInWithOAuth` 그대로 유지.
- **소셜 버튼 영구 비활성화 방어(전체 provider)**: `app/login/page.tsx`에
  `pageshow`(bfcache 복원, `event.persisted`)/`visibilitychange`(탭 재활성화) 리스너를
  추가해 `socialLoading`이 이전 provider 값으로 굳어 있으면 항상 리셋 — 카카오/네이버는
  여전히 브라우저 리다이렉트 방식이라 구조적으로 같은 문제가 이론상 남아 있어 defensive
  cleanup으로 추가 방어.
- **검증**: iOS 시뮬레이터 Debug + 제네릭 Release `xcodebuild` 둘 다 `GoogleSignIn-iOS
  9.2.0` 패키지 해석 + Swift 컴파일 + 링크까지 통과(`App.entitlements`/
  `GoogleService-Info.plist`는 로컬 빌드 검증용 임시 파일만 만들었다가 직후 삭제, 커밋
  없음). Android `assembleDebug` 통과. `npm run build`/`npx tsc --noEmit`(google/login
  관련 파일 0 에러)/유닛테스트 340개 전부 통과(신규 12개 포함).
- **아직 필요한 것(코드 아님, 콘솔 설정)**: Supabase Google Provider에 Web+iOS Client
  ID 등록, Google Cloud Console에 iOS/Android OAuth Client ID(Android는 패키지명
  `com.mwhabit.app` + 실제 서명 키 SHA-1) 등록 — 최종 보고서에 정확한 메뉴 경로만 안내
  (시크릿 값은 로그/문서 어디에도 출력하지 않음).

변경 파일: `lib/googleAuth.ts`(신규), `app/login/page.tsx`, `ios/App/App/
GoogleSignInPlugin.swift`(신규), `ios/App/App/SceneDelegate.swift`,
`ios/App/App.xcodeproj/project.pbxproj`, `ios/App/App.xcodeproj/project.xcworkspace/
xcshareddata/swiftpm/Package.resolved`, `android/app/src/main/java/com/mwhabit/app/
GoogleSignInPlugin.java`(신규), `android/app/src/main/java/com/mwhabit/app/
MainActivity.java`, `android/variables.gradle`, `android/app/build.gradle`,
`tests/unit/googleAuth.isGoogleNativeSignInSupported.test.ts`(신규), `tests/unit/
googleAuth.noOAuthFallback.test.ts`(신규), `tests/unit/loginPage.socialLoadingReset.
test.ts`(신규).

## 2026-09-14 — 릴리스 폴리시 배치 5차: Android에서 Apple 로그인 버튼 숨김

Android 네이티브 앱과 일반 웹 브라우저에서 Apple 버튼이 눌러도 "iOS 앱에서만 지원돼요"
안내만 뜨는 죽은 CTA였던 것을 정리. `ASAuthorizationAppleIDProvider`가 iOS/macOS 전용
API라 구조적으로 다른 플랫폼엔 대응할 방법이 없고, 새 web OAuth 경로(Services ID/시크릿
필요)를 만드는 것도 요청 범위 밖이라 만들지 않음 — 대신 `lib/appleAuth.ts`의 기존
`isAppleNativeSignInSupported()`(iOS 네이티브 여부 판정)를 `app/login/page.tsx`에서
버튼 노출 여부에도 재사용. 로그인/회원가입 두 모드가 같은 `.social-list` 블록 하나를
공유하므로 한 곳만 고치면 양쪽에 다 적용됨. Google/Kakao/Naver 버튼과 Apple 네이티브
로그인 코드 자체(플러그인, nonce 처리, signInWithIdToken 등)는 전혀 건드리지 않음 —
`.social-list`가 이미 `justify-content:center`라 버튼이 3개든 4개든 자동으로 가운데
정렬되므로 별도 레이아웃 CSS 변경도 불필요.

SSR 하이드레이션 불일치를 피하려고 `Capacitor.isNativePlatform()` 판정은 `useState(false)`
+ 마운트 후 `useEffect`로 갱신(서버는 항상 "web"으로 안전하게 평가되는 기존 Capacitor
동작 방식과 일치, `app/globals.css`의 다른 네이티브 전용 분기들과 동일 패턴).

**검증**: `npm run build`/`npx tsc --noEmit`(신규 에러 0) 통과. 단위테스트 328개 통과
(신규 7개 — iOS/Android/웹 플랫폼별 노출 판정, 소스 구조 기준 Apple 버튼 조건부 렌더링 +
Google/Kakao/Naver 무조건 렌더링 + Apple 네이티브 로그인 코드 존재 확인). iOS
`xcodebuild`(시뮬레이터+제네릭 Release) 통과 — Apple 버튼 정상 노출 확인(코드 경로 기준).
Android `assembleDebug` 통과.

변경 파일: `app/login/page.tsx`, `docs/CHANGELOG.md`,
`tests/unit/appleAuth.isAppleNativeSignInSupported.test.ts`(신규),
`tests/unit/loginPage.appleButtonVisibility.test.ts`(신규). 새 SQL 없음.

## 2026-09-14 — 릴리스 폴리시 배치 4차: 소셜 가입 온보딩, iOS input 자동확대, Android 전면 점검

**Apple 신규 가입 "프로필이 없어요" 버그 수정(레이스 컨디션 + 자가 치유)**: 실기기(Vercel
Preview로 이 PR의 실제 web+native 코드를 함께 테스트)에서 재현됨. 원인 둘: (1)
`signInWithAppleNative()` 성공 직후 `window.location.href="/"`로 즉시 페이지 이동을
시작하는데, `SessionWatcher`의 `onAuthStateChange`가 따로 비동기로 실행하는
`ensureAccountForCurrentUser()`(accounts+profiles 두 번의 INSERT)가 끝나기 전에 현재
탭의 JS 컨텍스트가 파괴될 수 있었다(구글/카카오/네이버는 브라우저 자체가 리다이렉트로
나갔다 돌아와서 이 레이스가 없음, 애플 네이티브만의 문제) — `app/login/page.tsx`가 이동
전에 그 함수를 직접 한 번 더 await하도록 수정. (2) `ensureAccountForCurrentUser()`가
profiles INSERT 실패를 아예 확인하지 않았고, 계정이 이미 있으면 프로필을 다시 만들 기회
자체가 없었다(existingId 분기가 항상 조기 반환) — `ensureProfileRow()`를 추가해 매 로그인/
앱 재실행마다 프로필 존재를 확인하고 없으면 그 자리에서 복구하는 자가 치유 구조로 변경.

**소셜 가입 약관 동의 누락 수정**: 로그인 화면의 약관 체크박스가 "signup 모드"에서만
보였는데, 기본값인 "login 모드"로 들어온 진짜 신규 사용자는 그 체크박스를 본 적도 없이
소셜 버튼만으로 계정이 만들어지고 있었다(법적 동의 누락). provider 인증 전 사전 체크는
제거하고, 대신 `SessionWatcher`의 소셜 가입 완료 모달(기존 휴대폰 번호 입력 모달)에
로그인 화면과 동일한 약관 UI를 추가 — 신규 가입인 경우에만, 인증 이후 이 모달에서 필수
약관 동의를 받는다. "가입 취소"(로그아웃 후 로그인 화면 복귀) 탈출구도 추가.

**iOS 포커스 자동 확대(input zoom) 제거**: `.input-field`(로그인/회원가입/휴대폰/주소/
관리자 회원검색 등 앱 전역에서 가장 널리 쓰이는 입력 클래스)를 비롯해 `.search-input`,
관리자 date/select 등 여러 입력 요소의 font-size가 16px 미만이었다 — iOS Safari/WKWebView는
포커스되는 입력의 computed font-size가 16px 미만이면 자동으로 화면을 확대한다. 전부
16px로 올림(user-scalable=no 등 줌 자체를 막는 방식은 접근성 훼손이라 사용 안 함).

**Android 전면 점검(공식 문서 기준, 코드/빌드로 검증)**:
- targetSdkVersion=36(Android 16) 확인 결과 edge-to-edge가 강제 적용되고 옵트아웃
  (`windowOptOutEdgeToEdgeEnforcement`)도 이 타깃 SDK에서는 더 이상 동작하지 않음(Android
  공식 문서 확인) — `MainActivity.java`에 `EdgeToEdge.enable()` + 시스템 바/키보드 인셋을
  콘텐츠 루트에 padding으로 직접 적용하는 공식 권장 패턴을 추가(상태바/카메라 컷아웃/제스처
  내비게이션 바와의 겹침 방지). `AndroidManifest.xml`에 `windowSoftInputMode="adjustResize"` 추가.
- Android 하드웨어/제스처 back 버튼이 루트 화면(히스토리 없음)에서 아무 반응이 없던 것을
  확인 — Capacitor `App` 플러그인의 공식 `backButton` 리스너 패턴을 추가해 히스토리가 없을
  때 `App.exitApp()`로 종료(iOS에서는 공식적으로 no-op이라 안전).
- Predictive back(targetSdk 36 기본 활성)은 Capacitor의 `@capacitor/app`가 이미
  `androidx.activity.OnBackPressedDispatcher`(최신 공식 API)를 쓰고 있어 별도 대응 불필요
  (코드 확인함).
- 네이티브 overscroll(Android 기본 stretch/glow 효과)과 CSS 쪽(`overflow`/
  `overscroll-behavior`) 모두 기존에 이를 막는 설정이 없음을 확인 — 코드 변경 없음, 플랫폼
  기본 동작 그대로 유지.
- iOS 전용 네이티브 변경(Apple 플러그인, WKWebView bounce/edge-swipe, 다크모드 오버스크롤
  브리지)은 전부 `ios/App/App/*.swift`에만 있어 Android 빌드에 영향 없음 확인(빌드로 검증).

**검증**: `npm run build`/`npx tsc --noEmit`(신규 에러 0) 통과. 단위테스트 321개 통과.
iOS `xcodebuild`(시뮬레이터+제네릭 Release) 통과. Android `assembleDebug` 통과(신규
`EdgeToEdge`/`WindowInsetsCompat`/`OnBackPressedCallback` 관련 코드 전부 정상 컴파일 확인).
Android는 emulator/실기기 자체 접근이 이 환경에 없어 실기기 QA는 별도 체크리스트로 위임.

변경 파일: `lib/authAccount.ts`, `app/login/page.tsx`, `app/components/SessionWatcher.tsx`,
`app/components/CapacitorBootstrap.tsx`, `app/globals.css`,
`tests/integration/auth-account-bootstrap.test.ts`,
`android/app/src/main/java/com/mwhabit/app/MainActivity.java`,
`android/app/src/main/AndroidManifest.xml`. 새 SQL 마이그레이션 없음(기존 구조 재사용 —
새 동의 기록 컬럼을 추가하지 않음, 이 앱 전체에 이미 DB 레벨 약관 동의 기록이 없어 기존
관례를 그대로 따름).

## 2026-09-14 — 릴리스 폴리시 배치 3차: 실기기 QA 회귀 대응(safe-area/overscroll/Apple/edge-swipe)

PR #150을 실기기에 설치해 QA한 결과 여러 release blocker가 보고됨. 코드 재검증 결과 상당수
(회원/관리자 nav flash, "로그인 안 된 화면" 노출, Apple OAuth JSON 에러, 화면 전환 flash)는
**이 PR의 웹/JS 변경이 실제로는 실기기에 반영되지 않았을 가능성이 매우 높다** — 이 앱은
`server.url` 모드로 WKWebView가 로컬 번들이 아니라 `https://mwhabit.com`(프로덕션, main
브랜치만 반영됨)을 네트워크로 직접 불러온다. `capacitor.config.ts`의 이 URL은 그대로이고
별도 프리뷰 배포 연결 증거도 없어서, 네이티브(Swift) 변경은 실기기 빌드에 반영되지만 이
PR의 `app/`·`lib/` 변경은 main에 머지·배포되기 전까지는 실기기에서 전혀 실행되지 않는다.
특히 Apple 로그인 에러("Unsupported provider: missing OAuth secret")는 Supabase의 OAuth
authorize 엔드포인트가 직접 반환하는 응답인데, 현재 코드는 `provider==="apple"`을 그 호출
이전에 분기해 절대 도달할 수 없음을 재확인함(`tests/unit/appleAuth.noOAuthFallback.test.ts`로
회귀 고정) — 실기기가 구버전 프로덕션 코드를 로드했다는 강한 증거. 이 사실과 무관하게 아래
항목들은 코드 자체에서 실제 결함을 찾아 수정함.

**상단 safe-area — 전면 감사 후 공용 토큰화**: `.back-header`(내 예약/장바구니/구매내역/
프로필/문의/카테고리/설정 등 다수 화면이 공유하는 상단 바)가 `safe-area-inset-top`을 아예
반영하지 않고 있었고, `.noti-head`/`.inquiry-head`, `.discovery-page-v2 .search-header`,
그리고 `.member-my-reservations .back-header`/`.manager-classes-v2>.back-header`(전체
padding을 재정의하며 safe-area를 빠뜨림) 등 개별 override도 마찬가지였다 — `.header`(홈)만
이미 반영돼 있었음. `:root`에 `--safe-top`/`--safe-bottom` 공용 토큰을 추가하고 위 selector
전부와 기존에 흩어져 있던 raw `env(safe-area-inset-top)` 사용처를 이 토큰으로 통일.

**iOS 네이티브 오버스크롤 강제 활성화**: `webView.scrollView.bounces`/`alwaysBounceVertical`을
`SceneDelegate.swift`에서 명시적으로 켬 — 기본값은 콘텐츠가 뷰포트보다 짧은 화면(로그인,
빈 알림함 등)에서는 rubber-band가 아예 발생하지 않는다.

**iOS 엣지 스와이프 뒤로가기 활성화**: `webView.allowsBackForwardNavigationGestures = true` —
기본 false라 전혀 동작하지 않고 있었음. 브라우저 세션 히스토리(Next.js router의 pushState
포함) 기준으로 동작해 이전 배치의 `<Link>` 전환과도 자연스럽게 맞물림.

**Apple 로그인 방어 강화 + 진단 로그**: 네이티브 플러그인을 못 찾는 경우(`registerPlugin`의
"not implemented" 예외) `signInWithOAuth`로 폴백하지 않고 "Apple 로그인을 초기화할 수
없어요" 안내로 끝나도록 명시적으로 분기(`isPluginUnavailableError`). 각 단계에
`console.log`를 남겨 실기기에서 실제 실행 경로를 Xcode 콘솔로 추적 가능하게 함. apple 분기가
공용 `signInWithOAuth` 호출에 절대 도달하지 않음을 소스 구조 기준으로 테스트 고정.

**Apple 버튼 시각 보정**: Apple 마크가 카카오(30px) 대비 눈에 띄게 작아(27px) 버튼 행에서
시각적 무게가 어긋나 보이던 것을 동일 비율로 30px로 통일(마크 형태·비율·색상은 변형 없음).

**검증**: `npm run build`/`npx tsc --noEmit`(신규 에러 0) 통과. 단위테스트 321개 통과(신규
4개). iOS `xcodebuild`(시뮬레이터+제네릭 Release) 통과, Android `assembleDebug` 통과.

변경 파일: `app/globals.css`, `app/login/page.tsx`, `lib/appleAuth.ts`,
`ios/App/App/SceneDelegate.swift`, `tests/unit/appleAuth.noOAuthFallback.test.ts`(신규).
새 SQL 없음.

## 2026-09-14 — 릴리스 폴리시 배치 2차: Apple 네이티브 로그인/다크 오버스크롤/탭 클라이언트 전환

**Apple 로그인 아키텍처를 웹 OAuth에서 네이티브로 전환**: 실제 콘솔 설정(Supabase Apple
Provider: Client IDs = 앱 Bundle ID, Secret Key 비어 있음)을 재확인한 결과 웹 OAuth가
아니라 네이티브 플로우 설정과 일치 — 기존 `signInWithOAuth({provider:"apple"})`로는 토큰
교환이 실패했을 것. `ASAuthorizationAppleIDProvider`(신규 로컬 커스텀 Capacitor 플러그인
`ios/App/App/AppleSignInPlugin.swift`, `FcmTokenPlugin.swift`와 동일 패턴 — 신규 npm
의존성 없음) → `supabase.auth.signInWithIdToken()`(`lib/appleAuth.ts`)로 교체. Services
ID와 6개월마다 필요했던 OAuth 시크릿 재발급이 아예 필요 없어짐. nonce는 JS가 원본을 만들고
SHA-256 해시만 Apple에 보내는 공식 요구사항을 따름(`sha256Hex`, NIST 테스트 벡터로 단위
테스트). 애플이 최초 인증에서만 주는 이름은 세션스토리지 스태시로 타이밍 레이스 없이 처리
(`stashAppleFullName`/`consumeAppleFullName`, 기존 마케팅 동의 스태시와 동일 패턴).

**iOS 오버스크롤 다크모드 대응**: 지난 배치에서 라이트 테마 기준으로만 고쳤던 WKWebView
배경색을 다크(차콜) 테마까지 커버 — `ios/App/App/SceneDelegate.swift`가 기동 시 iOS
시스템 라이트/다크 설정을 자동으로 따라가는 `UIColor(dynamicProvider:)`를 baseline으로
깔고, 신규 로컬 플러그인(`WebViewThemePlugin.swift`)을 통해 앱이 명시적으로 고른 테마
(시스템 설정과 다를 수 있음)까지 JS가 알려준다(`app/layout.tsx` 인라인 스크립트 = 콜드
스타트, `app/settings/theme/page.tsx`의 `applyTheme()` = 런타임 전환).

**하단 탭 네비게이션을 client-side routing으로 전환**: 코드 조사 결과 이 앱에 client-side
라우팅이 전혀 없다는 이전 결론은 이 nav 한정으로는 낡은 전제였음이 드러남 —
`app/reservation/page.tsx`, `app/components/BackButton.tsx` 등에서는 이미 Next.js
`router.push()`/`router.back()`으로 클라이언트 전환이 문제 없이 쓰이고 있었다(실사용
검증됨). 회원 5탭(`BottomNav.tsx`)과 관리자 4탭(`ManagerNav.tsx`)만 `<a href>`에서
`<Link>`로 전환 — 둘 다 각자의 공용 레이아웃(`app/layout.tsx`/`app/manager/layout.tsx`)
아래에 있어 레이아웃은 유지한 채 탭 콘텐츠만 바뀌는 게 안전함을 확인. 이 전환으로
CapacitorBootstrap/SessionWatcher/테마 스크립트가 탭마다 다시 실행되던 낭비가 없어짐.
관리자 "회원" 탭 권한 재확인은 `[pathname]` 의존성으로 유지(마운트 유지해도 재확인
빈도는 기존과 동일 — 실제 접근 통제는 RLS가 최종 담당하므로 보안 경계 변화 없음).
이 nav 밖의 다른 화면 내부 링크는 이번 범위 밖(`docs/TODO.md` P3-12, 전면 전환은 별도 배치).

**내 예약 정책 보완**: 미래 시간이지만 이미 취소된 예약이 "예정된 예약"에도 "지난 예약"에도
안 뜨고 "전체"에만 보이던 것을 사용자 피드백으로 수정 — 취소 상태는 시각과 무관하게 항상
"지난 예약"으로 분류(`classifyReservationDisplay`).

**홈 화면 순차 fetch 병렬화**: `fetchMyUpcomingClasses()`가 다른 4개 fetch(Promise.all)가
끝난 뒤에야 시작돼 불필요하게 순차적이었던 것을 동시 시작으로 수정.

**검증**: `npm run build`/`npx tsc --noEmit`(신규 에러 0건) 통과. 단위테스트 317개 통과
(신규 28개 — Apple SHA-256 해시 테스트 벡터, 미래 취소 건 분류 등). iOS
`xcodebuild`(시뮬레이터 + 제네릭 Release, 신규 Swift 플러그인 2개 포함) 통과 — 신규
파일을 `project.pbxproj`에 직접 등록(PBXBuildFile/PBXFileReference/그룹/Sources 빌드
페이즈 4곳), `GoogleService-Info.plist`는 로컬 빌드 검증용 임시 파일만 만들었다가 직후
삭제(커밋 없음). Android `./gradlew assembleDebug` 통과(iOS 전용 변경이라 영향 없음
확인). 통합테스트는 `TEST_USER_*` 자격증명이 이 환경에 없어 미실행 — 사용자 환경에서
실행 필요.

변경 파일: `lib/appleAuth.ts`(신규), `ios/App/App/AppleSignInPlugin.swift`(신규),
`ios/App/App/WebViewThemePlugin.swift`(신규), `lib/nativeTheme.ts`(신규),
`ios/App/App/SceneDelegate.swift`, `ios/App/App.xcodeproj/project.pbxproj`,
`app/login/page.tsx`, `lib/authAccount.ts`, `app/layout.tsx`,
`app/settings/theme/page.tsx`, `capacitor.config.ts`, `app/components/BottomNav.tsx`,
`app/components/ManagerNav.tsx`, `app/my-reservations/page.tsx`, `app/page.tsx`,
`AUTH_SETUP.md`, `docs/TODO.md`. 새 SQL 마이그레이션 없음.

## 2026-09-14 — 릴리스 폴리시 배치 Workstream A: 오버스크롤/내 예약 정책/네비 깜빡임

**iOS 오버스크롤 네이비 띠**: `capacitor.config.ts`의 WKWebView `backgroundColor`가 실제
페이지 배경(`--bg`, 라이트/버건디 `#FBFBFA`)이 아니라 스플래시 색(`#0A2545` 네이비)으로
잘못 맞춰져 있던 것이 원인 — 당시 주석이 "앱 배경이 네이비"라고 잘못 적어놓은 전제였다.
라이트/버건디 테마 기준으로 실제 배경과 일치시킴(차콜/다크 테마는 여전히 약간 어긋남 —
네이티브 코드 없이는 완전히 못 고침, 알려진 한계로 기록). 같은 레이어가 탭 전환 중
페인트 전 잠깐 드러나는 것이라 일반 화면 전환 flash도 함께 줄어듦.

**내 예약("예정된 예약"/"지난 예약"/"전체") 정책 전면 개정**: 기존엔 `status`만 보고
필터링해 지난 수업인데도 상태가 아직 안 바뀌면(출석 처리 전 등) 계속 "예약 확정"/취소
버튼이 보이던 버그. `HistoryItem`에 `startAt`(원본 timestamptz ISO) 필드를 추가하고
(`when`은 KST 표시용 포맷 문자열이라 비교 부적합), 시작 시각 기준(`startAt<=now`)으로
과거/미래를 판정하도록 재작성 — 지난 예약은 상태 무관 무조건 이동, 최종 상태(출석/노쇼/
취소) 없으면 새 상태를 만들지 않고 배지 없이 표시. 정렬(예정 오름차순/지난 내림차순)도
이 기준으로 재작성.

**하단 네비 "3탭→5탭"/관리자 네비 "3탭→4탭" 깜빡임**: 이 앱은 클라이언트 라우팅이 없어
탭 전환마다 전체 페이지가 서버에서 다시 렌더링되는데, 기존 캐시가 localStorage 기반이라
서버가 못 읽어 서버 렌더링(최초 페인트)은 항상 "판정 전" 상태로 시작한 뒤 클라이언트
하이드레이션 후에야 보정돼 깜빡였다("layout에 한 번만 마운트"라는 기존 주석은 이
아키텍처에서 성립하지 않음 — 탭 전환이 곧 문서 재로드라 어차피 매번 다시 마운트됨).
캐시를 쿠키로 옮기고 `app/layout.tsx`/`app/manager/layout.tsx`(서버 컴포넌트)가
`next/headers`의 `cookies()`로 읽어 최초 렌더링 값으로 내려주도록 변경 — 서버 렌더링
시점부터 이미 맞는 탭 구성으로 그려진다.

**검증**: `npm run build`/`npx tsc --noEmit`(신규 에러 0건, 기존 baseline과 동일) 통과.
단위테스트 311개 통과(신규 23개 포함 — `classifyReservationDisplay` 경계값 9개,
`isSocialProvider` 6개, 쿠키 파서 8개). iOS `xcodebuild`(시뮬레이터 + 제네릭 Release)
통과 — `GoogleService-Info.plist`는 로컬 빌드 검증용 임시 파일만 만들었다가 검증 직후
즉시 삭제(커밋 없음). Android `./gradlew assembleDebug` 통과(플레이스홀더 불필요).

변경 파일: `capacitor.config.ts`, `lib/mypage.ts`, `app/my-reservations/page.tsx`,
`lib/navState.ts`, `lib/roles.ts`, `app/layout.tsx`, `app/manager/layout.tsx`,
`app/components/BottomNav.tsx`, `app/components/GlobalBottomNav.tsx`,
`app/components/ManagerNav.tsx`, `lib/authAccount.ts`(`isSocialProvider` export),
`AUTH_SETUP.md`, `docs/TODO.md`(P2-1). 새 SQL 마이그레이션 없음.

## 2026-09-14 — iOS 실기기 릴리즈 블로커 3건 최신 main에 재반영 (PR #144 rebase)

PR #144(`fix/ios-release-blockers-splash-oauth-safearea`, 2026-09-13 작성)가 그 사이
main에 22개 커밋(토스 빌링/다크모드 select/상품 안내 등)이 쌓이는 동안 미병합 상태로
남아있었음. 오래된 브랜치를 그대로 merge하는 대신, 최신 `origin/main` 기준 새 브랜치를
만들어 3개 커밋만 순서대로 cherry-pick — 실제로 겹치는 파일이 `app/globals.css` 하나뿐임을
먼저 diff로 확인했고, 그 한 파일도 서로 다른 라인(`.header` vs `.settings-wrap` select)이라
자동 병합됨(수동 충돌 해결 불필요).

- **iOS cold start splash 다크모드 검정 자산 수정**: `Splash.imageset`의 다크 모드 변형
  PNG 3개(1x/2x/3x)가 불투명 근흑색이었던 것을 정상 navy로 교체.
- **Google 최초 로그인 후 무한 로딩 수정**: `app/page.tsx`의 OAuth 콜백 처리를
  `supabase.auth.getUser()`(매번 네트워크 왕복)에서 `getSession()`(로컬 세션 즉시 반환)으로
  교체. `SessionWatcher`의 `ensureAccountForCurrentUser()` 호출에 `.catch()` 로깅 추가.
- **iOS safe-area/상태바 겹침 수정**: `.header`에 `env(safe-area-inset-top)` 반영,
  `capacitor.config.ts`의 `ios.contentInset`을 `"automatic"`에서 Capacitor 공식 기본값
  `"never"`로 되돌림(CSS 수동 inset과의 이중 처리 제거).

세 커밋 모두 실기기 재현 기반 root-cause 진단이 이미 끝난 상태라 코드 내용은 원본 그대로
가져왔고(핫픽스 아님, 원인 분석은 각 커밋 메시지 참고), 이번 배치는 "최신 main 기준으로
충돌 없이 재적용됨"을 검증하는 것이 전부. billing/API/SQL/Android 파일은 전혀 안 건드림
(diff로 확인). `npm run build`/`npx tsc --noEmit`(신규 에러 0건, 기존 baseline 27줄과
동일)/유닛테스트 288개/Android `assembleDebug`/iOS 시뮬레이터+제네릭 Release
`xcodebuild` 전부 통과. `App.entitlements`/`GoogleService-Info.plist`는 로컬 빌드
검증용 임시 파일만 만들었다가 검증 직후 즉시 삭제(커밋 없음, `git status`로 확인).

변경 파일: `app/components/SessionWatcher.tsx`, `app/globals.css`, `app/page.tsx`,
`capacitor.config.ts`, `ios/App/App/Assets.xcassets/Splash.imageset/*-dark.png`(3개).

## 2026-09-14 — `/manager/subscription` 상품 안내 보완 (토스 카드사 심사 — 상품 요건)

토스 카드사 심사 가이드가 요구하는 "실제 판매 상품 1개 이상 + 가격 일치 + 상품 이미지 또는
충분히 자세한 설명"을 현재 39,000원 구독 상품 화면에서 명확히 충족하도록 "상품 안내" 박스
내용만 보완. 결제 로직/API/SQL 변경 없음, 텍스트/마크업만 수정.

- **상품명 옆에 "센터 운영자용 · 플랫폼 구독" 배지 추가** — 일반 회원이 센터에서 사는
  수강권·상품 결제와 완전히 다른 축(센터 운영자가 플랫폼에 내는 B2B 월 구독료)임을 심사관이
  한눈에 구분할 수 있게 함. 기존 `.primary-badge`가 쓰는 `--accent`/`--accent-soft` 토큰
  재사용(새 색상 없음, 다크/라이트 둘 다 대응됨).
- **줄글(prose) → 항목별 리스트로 재구성**: 가격/결제 방식/제공 기능/자동 갱신/해지 5개
  항목을 각각 굵은 라벨로 분리해 "한눈에" 확인 가능하게 함(내용 자체는 기존과 동일 —
  새 정보 추가가 아니라 가독성 재구성).
- **이미지 사용 안 함(의도적 결정)**: 이 저장소에 목적에 맞는 "상품 사진" 에셋이 없고
  (`app/icon.png`는 범용 앱 아이콘이라 상품 이미지로 갖다 쓰면 오히려 부자연스러움), 이미
  가격/주기/기능/해지방법을 전부 명시한 텍스트 설명이 있어 토스 가이드의 "이미지 또는
  충분히 자세한 설명" 중 후자로 충족 — 새 이미지 생성/대규모 디자인 변경을 피하기 위한
  의도적 선택.
- **"가격 미정"/"준비 중" 문구 확인**: 코드에 조건부로 남아있지만(0원 플랜이거나
  `billingEnabled`가 꺼졌을 때만 표시), 심사용 센터(39,000원 플랜 + billing_review_
  override=true)에서는 두 조건 다 해당 안 돼 실제 화면에 노출되지 않음을 확인 — 별도
  수정 불필요.

`npm run build`/유닛테스트 288개 통과. 실제 DOM 구조(`.manager-v3-content` 포함)로 정적
하네스를 만들어 라이트/다크 둘 다 스크린샷으로 가독성 확인(배지·리스트 전부 두 테마에서
또렷하게 보임). 카드 등록 버튼/상태/사업자정보/환불정책 등 이 박스 아래 섹션은 전혀
건드리지 않음. 변경 파일: `app/manager/subscription/page.tsx`.

## 2026-09-14 — `/manager/subscription` 다크 모드 select 대비 — 진짜 원인(specificity 동점) 수정

직전 배치(`.settings-wrap select.input-field` 추가)를 실제 production에 배포했는데도
다크 모드에서 여전히 흰 배경으로 보인다는 재신고를 받고, 사용자가 실제 production
DevTools로 winning computed style을 직접 확인해 진짜 원인을 특정함: `.manager-v3-content
select.input-field { background-color: var(--text-inverse) }`(항상 흰색 고정 토큰)가
`.settings-wrap select.input-field { background-color: var(--card-bg) }`를 이기고 있었음.

- **놓쳤던 것**: `/manager/subscription/page.tsx`만 읽고 그 상위 `app/manager/layout.tsx`를
  확인하지 않아서, 실제 DOM이 `<main className="manager-v3-content">`로 페이지 전체를
  감싸고 있다는 걸 몰랐다. 그래서 직전 배치의 검증(정적 HTML 하네스로 getComputedStyle
  확인)도 이 조상 클래스를 빼먹은 채 만들어져 "정상"으로 잘못 판정됐었음 — CSS 파일에
  들어갔는지, 심지어 격리된 하네스에서 통과하는지도 실제 DOM 구조가 다르면 검증이 아니다.
- **진짜 원인**: `.manager-v3-content select.input-field`와 `.settings-wrap select.input-field`
  둘 다 2클래스+1태그로 specificity가 정확히 동점(0-2-1) — 동점이면 파일에서 나중에 나오는
  규칙이 이기는데, `.manager-v3-content` 쪽이 더 뒤에 있어서 그쪽이 이겼다. 라이트 모드는
  `--text-inverse`가 우연히 흰색이라 증상이 안 보였고 다크 모드에서만 깨졌던 이유.
- **수정**: 조상 클래스를 하나 더 명시한 `.manager-v3-content .settings-wrap
  select.input-field`(3클래스+1태그, specificity 0-3-1)로 소스 순서와 무관하게 확실히
  이기도록 함. `!important` 없이 기존 디자인 토큰(`--card-bg`/`--ink`/`--line`)만 재사용.
- **검증**: 실제 DOM과 동일한 조상 구조(`.manager-v3-content > ... > .settings-wrap >
  select.input-field`)로 정적 하네스를 다시 만들어 `getComputedStyle()`로 재확인 —
  라이트 `rgb(255,255,255)`/`rgb(23,23,25)`, 다크 `rgb(32,33,39)`/`rgb(245,245,247)`
  둘 다 의도한 토큰값과 정확히 일치.
- **영향 범위**: `.manager-v3-content select.input-field`를 쓰는 다른 화면(다른 select들)은
  이 새 규칙이 `.settings-wrap`도 함께 요구해 전혀 매칭되지 않음 — 이 페이지의 select
  하나에만 영향.

`npm run build`/유닛테스트 288개 통과(회귀 없음). 변경 파일: `app/globals.css`.

## 2026-09-14 — `/manager/subscription` 다크 모드 select 대비 문제 수정

토스 빌링 심사 화면(`/manager/subscription`)의 "플랜 변경" select가 production 다크
모드에서 배경이 밝은 네이티브 색으로 남고 글자만 `--ink`(거의 흰색)로 바뀌어 "플랜
선택..." 문구가 안 보인다는 실측 신고 반영.

- **원인**: `.input-field`(select에도 그대로 쓰이는 공용 입력 클래스)가 `appearance: none`을
  안 줘서, 닫힌 select 박스의 배경을 브라우저가 여전히 네이티브 위젯으로 그린다. 이 앱의
  다크 모드는 `data-theme="charcoal"` JS 토글(시스템 설정을 따라가되 수동 전환도 가능)이라
  브라우저의 네이티브 위젯 배경(대체로 고정 밝은색)과 어긋나면서 "밝은 배경 + 거의 흰
  글자"가 됐다.
- **수정**: `app/globals.css`에 `.settings-wrap select.input-field` 규칙 추가 —
  `appearance:none` + `.manager-v3-content select.input-field`가 이미 쓰던 커스텀 화살표
  패턴을 재사용하되, 그 규칙의 `background-color: var(--text-inverse)`(테마 무관 항상 흰색)는
  다크 모드에서 같은 문제를 재현할 수 있어 가져오지 않고 이미 다크 대응이 된
  `var(--card-bg)`로 바꿔 씀. 열린 option 목록 팝업(대부분 브라우저가 네이티브로 그려
  커스텀 background/color가 잘 안 먹음)은 `color-scheme`을 테마에 맞춰 명시해 올바른
  명/암 팔레트를 쓰게 함. `.settings-wrap`을 쓰는 화면은 `/manager/subscription`뿐이라
  (`grep` 확인) 다른 페이지 영향 없음.
- **부수 수정**: 같은 화면의 "카드 등록" ghost-btn이 `disabled` 상태여도 시각적으로
  활성 버튼과 구분이 안 되던 것 — `.settings-wrap .ghost-btn:disabled { opacity: .5; }`
  추가(다른 버튼 클래스들과 동일한 기존 관례 재사용, 이 화면으로만 스코프).
- **검증**: `.tsx` 없이 실제 `globals.css`를 그대로 로드하는 정적 HTML로 라이트/다크 두
  테마를 나란히 렌더링해 스크린샷으로 확인 — select/상태 배지/버튼/사업자정보 전부
  두 테마 다 판독 가능. (네이티브 select의 열린 옵션 팝업 자체는 OS 레이어라 스크린샷
  도구로 픽셀 확인은 못 함 — `color-scheme`으로 올바른 팔레트를 쓰게 하는 것이 표준적
  대응.)

조사 중 발견했지만 이번 배치 범위(사용자가 이 화면만 지정) 밖이라 손대지 않은 것:
`.manager-v3-content select.input-field`도 동일한 `var(--text-inverse)` 배경 패턴을 써서
다른 매니저/운영자 화면들에서 같은 다크 모드 문제가 재현될 가능성, `.ghost-btn`(사이트
전체 100곳 이상)에 disabled 스타일이 전무한 문제 — 둘 다 `docs/TODO.md` P2-36에 기록.

`npm run build`/유닛테스트 288개 통과(회귀 없음). 네이티브 파일(ios/android) 변경 없음.
변경 파일: `app/globals.css`.

## 2026-09-14 — 센터 정기결제 실패(연체) 정책 확정 반영: 최대 7회/7일 재시도 후 자동중지

사용자가 확정한 연체 정책(실패 시 past_due, 하루 1회 재시도, 최대 7회, 소진 시 자동중지 —
카드 재등록 전까지 재개 불가, 재시도 불가능한 카드 오류는 즉시 중지)을 기존 정기 청구
구조(`app/api/billing/charge-due/route.ts`, PR #145)에 반영.

- **`add_center_subscription_billing_retry_policy.sql`(신규)**: `center_subscriptions.
  retry_count`(연속 실패 횟수) 컬럼 추가 + `status` CHECK 제약에 `payment_failed`(신규
  terminal 상태) 추가. 새 RLS/트리거 없음 — 이 테이블은 이미 일반 사용자에게 쓰기 정책이
  전혀 없어(service_role 전용) 기존 보호가 그대로 적용됨.
- **`app/api/billing/charge-due/route.ts`**: 실패할 때마다 `retry_count`를 늘리고
  `retry_count >= 7`이면 `payment_failed`로 전환(자동 재시도 대상 쿼리 `status in
  ('active','past_due')`에서 자연히 제외됨). 성공하면 `retry_count`를 0으로 리셋.
  docs.tosspayments.com 공식 오류코드 문서를 직접 조회해 확인한 "카드 자체 문제라
  재시도해도 성공할 수 없는" 오류 코드(`INVALID_CARD_EXPIRATION` 등 6종)는 재시도
  횟수를 채우지 않고 즉시 `payment_failed`로 전환 — **이 목록에 없는(확인 안 된) 코드는
  절대 추측 분류하지 않고 전부 기본 7회 재시도 정책으로 처리**(안전한 쪽으로만 치우치는
  설계).
- **`app/api/billing/confirm/route.ts`**: `payment_failed` 상태도 카드 재등록(claim)
  대상에 포함하도록 확장 — 오너가 새 카드를 등록하면 이 라우트가 그대로 재활성화까지
  처리하고 `retry_count`를 0으로 리셋한다. `billing_key` 등 기존 카드 정보는 어떤 경로로도
  자동 삭제하지 않음(감사 보존, 사용자 명시 요구사항).
- **`lib/centerSubscription.ts`**: `SubscriptionStatus`에 `payment_failed` 추가,
  `retryCount` 필드 추가, `STATUS_LABEL` 갱신.
- **UI(`app/manager/subscription/page.tsx`, `app/admin/subscriptions/page.tsx`)**:
  `past_due`("결제 실패, 자동 재시도 중 + 새 카드로 다시 등록" 버튼)와 `payment_failed`
  ("정기결제가 중지되었습니다. 결제수단을 다시 등록해주세요." + 카드 등록 버튼) 각각에
  맞는 안내 추가. 전체 기능 접근은 기존처럼 막지 않음(사용자 결정 — 지금도 status로
  기능을 게이트하는 구조가 없음).
- **테스트**: `tests/unit/billing.chargeDue.test.ts`(16개), `tests/unit/billing.confirm.
  test.ts`(5개) 신규 — 실제 Supabase/토스 없이 createClient()와 토스 fetch를 전부
  스텁해 검증(성공/1회 실패/재시도 성공/6·7회째 실패/재시도 불가 오류 즉시중지/미확인
  오류코드는 기본정책/canceled·pending_billing_setup·payment_failed 제외/리스 경합/
  billing_key 없음 방어/payment_failed 재등록/409 케이스들). 실제 카드 결제는 어떤
  테스트에서도 실행되지 않음.

의도적으로 넣지 않은 것: `payment_failed`에서 운영자가 강제로 재개하는 관리자 RPC(정책상
"오너의 새 카드 등록"이 유일한 재개 경로), 정교한 dunning(이메일/알림톡 안내 등) — 이번
배치 범위 밖.

`npm run build`/`npx tsc --noEmit` 통과, 유닛테스트 288개 전부 통과(신규 21개 포함).
`tests/integration/subscription-plan-limits.test.ts`(기존 스키마 영향 없음 재확인,
15/15). 변경 파일: `add_center_subscription_billing_retry_policy.sql`,
`app/api/billing/charge-due/route.ts`, `app/api/billing/confirm/route.ts`,
`lib/centerSubscription.ts`, `app/manager/subscription/page.tsx`,
`app/admin/subscriptions/page.tsx`, `vitest.config.ts`(테스트 전용 더미 env 3개 추가),
`tests/unit/billing.chargeDue.test.ts`(신규), `tests/unit/billing.confirm.test.ts`(신규).

## 2026-09-14 — 토스페이먼츠 빌링 카드사 심사 준비 완료 (`toss-billing-review` 브랜치)

2026-09-11 배치(카드 등록/최초 결제 서버 처리) 이후 남아있던 카드사 심사 준비 갭을
마저 채움. `origin/main`(그 사이 병합된 29개 커밋, iOS release-blocker 브랜치와는
파일 겹침 없음)을 이 브랜치에 먼저 병합한 뒤 진행.

- **`app/api/billing/charge-due/route.ts`(신규)** + **`add_center_subscription_
  recurring_billing.sql`(신규)**: 2회차 이후 매월 자동 청구. pg_cron이 하루 1회(사용자
  지시 — "cron 주기는 과도하게 짧게 만들지 말 것") `x-cron-secret` 헤더로 인증된 이
  라우트를 직접 호출(기존 autocancel/alimtalk 스케줄러와 달리 Edge Function을 거치지
  않음 — TOSS_SECRET_KEY를 Vercel에만 두기 위한 의도적 설계 차이, 파일 상단 주석 참고).
  `status in ('active','past_due')`이고 `next_billing_date`가 지난 구독만 대상, 가격은
  매번 `subscription_plans`에서 새로 조회(캐시 안 함). 실패하면 `past_due`로 표시하고
  다음 날 같은 회차로 재시도(성공할 때까지) — 몇 번 실패하면 강제 해지할지 같은 정교한
  연체 정책은 사업 결정 사항이라 이번 배치에 넣지 않음(docs/TODO.md에 기록).
- **중복 청구 방지 보강**: `center_subscriptions.billing_locked_until`(리스 마커) +
  `center_subscription_charges.order_id`(토스 orderId 기록) 컬럼 추가. 최초 결제
  라우트(`app/api/billing/confirm/route.ts`)도 기존엔 단순 SELECT 후 조건부 UPDATE라
  거의 동시에 두 번 호출되면(네트워크 재시도 등) 이론상 이중 청구 가능성이 있었음 —
  같은 리스 패턴으로 원자적 선점(claim)하도록 보강. 정기 청구는 추가로 회차별
  결정적 orderId(`sub-recur-{centerId}-{next_billing_date}`)를 써서 DB 리스가 실패해도
  토스 쪽 orderId 유일성이 이중 방어가 되도록 함.
- **`fix_center_platform_subscription_review_price.sql` 보강**: 39,000원 반영 UPDATE는
  그대로 두고, production에 남아있던 테스트성 junk 플랜("ㄹ", 222,222원, `is_default`
  아님이라 신규 센터엔 영향 없었지만 `is_active=true`라 매니저 "플랜 변경" 드롭다운에
  노출되고 있었음)을 함께 비활성화(`is_active=false`, 삭제 아님)하도록 확장. 아직
  미실행 — 가격은 사업 결정 사항이라 사용자 승인 후 직접 실행 필요(변경 없음).
- **디자인 시스템 회귀 수정**: main 병합으로 새로 들어온 `designSystem.contract.test.ts`의
  "inline style에 hardcoded hex 금지" 검사가 `app/manager/subscription/page.tsx`(이
  브랜치가 2026-09-11에 추가한 상품 안내/사업자정보 블록)에서 실패 — `var(--card-bg,
  #f7f7f9)`처럼 존재하지도 않는 토큰 이름에 hex fallback을 붙여 쓰고 있었음. 실제
  존재하는 토큰(`--card-bg`, `--text-dim`, `--line`)으로 교체해 fallback 없이도 항상
  정상 해석되도록 수정.
- **`lib/centerSubscription.ts` 문서 주석 정리**: 이 브랜치 자체가 이미 구현해둔
  `confirmCenterBilling()`/자동 청구를 여전히 "범위 밖"이라고 설명하던 stale 주석을
  실제 상태에 맞게 갱신.
- **`app/legal/business/page.tsx` 모순 문구 제거**: `mailOrderRegNo`가 2026-09-11에
  이미 실제 확정 신고번호로 바뀌었는데도, 그 값을 표로 보여주는 바로 위에 "통신판매업
  신고번호는 신고 절차 진행 중입니다"라는 이전 placeholder 시절 안내문이 그대로 남아있어
  화면이 자기모순적이었음(토스 심사관이 이 페이지를 보면 혼란스러울 수 있는 부분) — 제거.

의도적으로 이번 배치에 넣지 않은 것: 연체(past_due) 재시도 횟수 제한/자동 해지 정책,
past_due 상태에서 오너가 카드를 재등록/재시도하는 UI, 실제 `NEXT_PUBLIC_BILLING_ENABLED`/
`NEXT_PUBLIC_TOSS_BILLING_CLIENT_KEY`/`BILLING_CRON_SECRET` production 환경변수 설정
(Vercel/Supabase secrets — 이 세션이 값을 알 수도, 대신 설정할 수도 없음), price SQL
실행, main 병합/배포, 실제 화면 캡처.

`npm run build`/유닛테스트 267개 통과(디자인 시스템 회귀 수정 포함). 통합테스트는
`docs/AI_PLAYBOOK.md`/`CLAUDE.md` 규칙에 따라 별도로 실행·기록(결과는 이 배치 보고서 참고).
변경 파일: `app/api/billing/charge-due/route.ts`, `app/api/billing/confirm/route.ts`,
`add_center_subscription_recurring_billing.sql`, `fix_center_platform_subscription_review_
price.sql`, `app/manager/subscription/page.tsx`, `lib/centerSubscription.ts`.

## 2026-09-13 — 수업 "예약 취소 불가" 설정 + 수강권 판매 수량 제한 추가

사용자 요청(특강처럼 예약 취소를 막고 싶은 수업, 정원만큼만 팔고 싶은 수강권)에 따라
두 기능을 추가.

1) `classes.allow_cancel`(기본 true, `add_class_cancel_lock.sql`) — false로 설정하면
   회원이 그 수업 예약을 스스로 취소할 수 없다. `cancel_reservation()`(회원 셀프취소
   RPC)에만 체크를 추가했고, 매니저의 관리자 취소/노쇼 처리(`admin_cancel_reservation`,
   `manager_set_attendance`)는 건드리지 않았다 — 회원이 취소 못 하게 하는 것이지 센터가
   관리 못 하게 하는 게 아니기 때문. 예약 직후 10분 유예(오조작 방지 안전장치,
   `v_grace_deadline`)는 취소불가 수업에도 그대로 유지되고, 유예시간이 지난 뒤에만
   완전히 차단된다. `create_class_safe`/`update_class_safe`에 `p_allow_cancel`
   파라미터 추가(기본 true, 기존 호출부 영향 없음). 매니저 수업 등록/수정 화면에 토글
   추가, 회원 예약 확인 모달에 "해당 수업은 예약 취소가 불가능한 수업입니다.
   예약하시겠습니까?" 경고 표시. 취소 버튼 자체는 기존 취소마감(`cancel_deadline_min`)
   케이스와 동일하게 항상 노출하고 서버 응답 메시지를 그대로 보여준다(유예기간 안에는
   여전히 취소 가능해야 하므로 버튼을 미리 숨기지 않음). 반복수업 일괄 생성
   (`create_recurring_classes_safe`)에는 아직 이 파라미터가 없어 개별 인스턴스를
   수정 화면에서 따로 켜야 한다([TODO](./TODO.md)에 기록).

2) `products.max_quantity`(nullable, `add_product_sale_limit.sql`) — 설정하면 그
   개수만큼 발급(환불 제외 `memberships` 행 수 기준)된 뒤 자동으로 추가 판매를 막는다.
   `registerPayment`/`grantProductToMember`(직접 insert)와 `fulfill_order()`(회원 주문
   처리) 등 수강권 발급 경로가 여러 곳이라, 각 경로마다 체크를 넣는 대신 `memberships`
   INSERT/UPDATE 트리거(`trg_enforce_product_sale_limit`) 하나로 통일해 어느 경로로
   발급·재지정하든 동일하게 강제되게 했다(기존 membership의 product_id를 매진 상품으로
   재지정하거나 환불건을 다시 active로 되돌리는 우회도 함께 차단) — `products` 행을
   FOR UPDATE로 잠가 동시 구매 경쟁 상태도 방지. `product_sale_counts` 뷰로 판매
   개수를 노출해 매니저 화면엔 "판매 N/M개", 회원 화면엔 "N개 남음"/"매진"을 표시하고
   매진 시 담기·구매 버튼을 숨긴다. 다만 현재 주문 흐름은 결제 즉시가 아니라 매니저
   승인(`fulfill_order`) 시점에 실제 발급되므로, 여러 명이 동시에 "구매"를 눌러 대기
   중인 주문이 정원을 넘는 경우는 승인 시점에야 막힌다(주문 단계에서 자리를 미리
   잡아두는 기능은 이번 범위 밖).

Chrome 자동 QA로 정상 시나리오·디자인 일관성·그레이스 기간 경계값을 실제 계정으로
검증 완료(신규 UI 요소는 기존 switch/set-row/pass-group-tag 컴포넌트 재사용이라
디자인 이질감 없음). review_reports/center_reviews 등 기존 스키마·RLS는 전혀
건드리지 않음. `npm run build`, `npx tsc --noEmit` 통과(기존 베이스라인 27개 오류만
남고 신규 오류 없음).

변경 파일: `add_class_cancel_lock.sql`(신규), `add_product_sale_limit.sql`(신규),
`lib/reservations.ts`, `lib/classes.ts`, `lib/passes.ts`, `lib/center.ts`,
`app/reservation/page.tsx`, `app/manager/classes/page.tsx`,
`app/manager/membership-rules/page.tsx`, `app/center/[id]/page.tsx`.

## 2026-09-13 — classes RLS 권한 우회 차단 + service_role GRANT 전체 감사

"수업 예약 취소 불가 + 수강권 판매 수량 제한" 기능(별도 PR #142)을 Chrome 자동 QA로
검증하는 과정에서 그 기능과 무관한(더 오래된) 보안 취약점 2건을 실제 공격으로 발견해
수정.

1) **classes RLS 권한 우회** — `classes`의 INSERT/UPDATE/DELETE RLS가
   `my_managed_center_ids()`(그 센터 소속인지)만 확인하고, 앱이 실제로 쓰는
   `create_class_safe`/`update_class_safe`/`delete_class_safe` RPC가 확인하는
   `schedule.own/other.{group|private}.{create|update|delete|past_*}` 세분권한은
   전혀 확인하지 않았다 — schedule 권한이 전혀 없는 스태프가 RPC를 거치지 않고
   테이블에 직접 REST 요청을 보내면 정원·담당강사·취소마감 등 아무 컬럼이나 바꿀 수
   있었다(실제 재현 확인). `products`/`rooms`에 이미 적용된 것과 동일한 패턴
   (`fix_permission_products_rooms_rls.sql`)으로 `can_write_class()` 헬퍼를 만들어
   RLS에 `has_permission()` 확인을 추가(`fix_classes_rls_permission_bypass.sql`,
   신규). `classes`에 쓰기 작업을 하는 다른 내부 함수 8개를 전수 확인해 전부
   `SECURITY DEFINER` + 테이블 소유자(`postgres`) 실행이라 이 RLS 변경의 영향을
   받지 않음을 확인 — 정상 앱 동작은 그대로, 우회 경로만 차단됨. own/other·
   담당강사 미배정 케이스까지 실제 계정으로 재현 검증 완료.

2) **부수 발견 — service_role GRANT 전체 감사** — 1번을 검증하다가 `role_permissions`/
   `class_trainers` 테이블에 `service_role` GRANT가 아예 없어 검증 스크립트가
   "permission denied"로 막힌 것을 발견. 이 저장소에서 반복돼온 "새 테이블 생성 시
   service_role GRANT 빠뜨림" 패턴이 이번까지 6차례째라, `public` 스키마 전체를
   감사해서 한 번에 정리(`fix_service_role_grants_full_audit.sql`, 신규) — 테이블
   47개는 GRANT가 전혀 없었고 4개는 일부만, 뷰 3개도 SELECT가 없었다. service_role은
   `rolbypassrls=true`라 RLS 우회는 이미 가능했으므로 이번 GRANT는 새 접근범위를 여는
   게 아니라 막혀있던 배관 문제만 없앰(anon/authenticated 권한·RLS 정책 미변경).

두 파일 모두 적용 후 실제 공격 시나리오 재현 스크립트로 재검증 완료(차단돼야 할 것은
차단, 정상 경로는 그대로 동작).

변경 파일: `fix_classes_rls_permission_bypass.sql`(신규), `fix_service_role_grants_full_audit.sql`(신규).

## 2026-09-11 — review-reports.test.ts insert().select() 버그 수정

`tests/integration/review-reports.test.ts`가 일반 사용자 client로 `review_reports`에
`.insert(...).select("id")`를 체이닝해 5개 케이스가 42501로 잘못 실패하던 버그 수정.
`review_reports`는 설계상(add_review_reports.sql) 일반 사용자에게 SELECT 정책이 없음
— PostgREST의 insert+return=representation은 SELECT 가시성을 요구하므로, 정상적인
본인 신고 생성조차 RLS 위반으로 실패했었음(실제로는 신고 생성 자체는 정상 동작).

수정은 테스트 파일에만 적용: 일반 사용자 client는 순수 `.insert()`만 수행하고 성공
여부는 `error`로만 판단하도록 변경(프로덕션 `lib/reviews.ts`의 `reportReview()`와
동일한 패턴). "A가 본인 명의로 정상 신고를 생성할 수 있다" 케이스는 insert 성공 확인
후 생성된 행의 id를 admin(service_role) client로 후속 조회해 `reportIdByA`를 채움.

`review_reports`/`center_reviews` 스키마·RLS 변경 없음, 프로덕션 코드 변경 없음, 다른
테스트 파일 변경 없음. 재실행 결과 9/9 PASS.

변경 파일: `tests/integration/review-reports.test.ts`.

## 2026-09-11 — center_reviews 테이블 service_role GRANT 누락 수정 (review_reports 검증 중 발견)

Release Blocker Cleanup Batch A(후기 신고)의 통합 테스트(`tests/integration/review-
reports.test.ts`)가 fixture 준비 단계에서 service_role(admin) 클라이언트로
`center_reviews`에 테스트용 후기를 넣으려다 `permission denied for table
center_reviews`로 실패해 발견 — `anon`/`authenticated`/`postgres`에는 GRANT가 있는데
`service_role`에는 전혀 없었음. 이 저장소에서 이미 여러 차례(notifications,
account_auth_identities 등) 반복된 "새 테이블 service_role GRANT 추가 누락" 패턴과
동일.

`fix_service_role_missing_grants_center_reviews.sql`(신규, 미실행) — `grant select,
insert, update, delete on center_reviews to service_role;` 한 줄. 기존 RLS 정책
6개(본인 작성/수정/삭제, 공개 조회, 매니저 삭제/답변)나 anon/authenticated 권한은
전혀 안 건드림 — service_role은 `rolbypassrls=true`(직접 확인)라 RLS와 무관하게
항상 우회하고, GRANT는 "테이블 접근 가능 여부"만 결정하는 별개 레이어라 이 컬럼
하나만 추가되는 것. 현재 이 테이블을 쓰는 Edge Function/cron은 없어 운영 영향
없음(방어적 선제 수정).

review_reports 자체의 RLS/정책(같은 배치에서 추가된 SQL)은 전혀 건드리지 않음 —
이번 수정은 오직 center_reviews의 GRANT 한 줄뿐.

## 2026-09-11 — Release Blocker Cleanup BATCH B: Android release signing 구조 준비

Release Audit에서 발견된 P0 — `android/app/build.gradle`의 `buildTypes.release`에
`signingConfig` 참조가 전혀 없어 `./gradlew bundleRelease`로 서명된 AAB를 만들 방법이
없었음(실측 확인 — 서명 정보 없이도 bundleRelease 자체는 성공하지만 산출물 AAB의
META-INF에 서명 파일이 전혀 없어 Play Console 업로드용으로는 무효).

`signingConfigs.release`를 추가하되 `MWHABIT_KEYSTORE_FILE`/`MWHABIT_KEYSTORE_PASSWORD`/
`MWHABIT_KEY_ALIAS`/`MWHABIT_KEY_PASSWORD`(환경변수 또는 `~/.gradle/gradle.properties`
중 어느 쪽에 있어도 인식됨)가 설정된 경우에만 `release` buildType에 실제로 연결되게
조건부 구성 — 값이 없으면 지금까지와 동일하게(서명 없이) 빌드되고, `assembleDebug`는
이 변경과 완전히 무관해 항상 그대로 동작함(실측 확인). 업로드 키 파일 경로/비밀번호는
코드에 하드코딩하지 않음 — 기존 사용자가 Android Studio GUI로 만든
`mwhabit-upload-key.jks`(repo 밖에 위치 확인됨, 내용 미열람)를 그대로 재사용하는
구조로 설계.

`android/.gitignore`의 `*.jks`/`*.keystore` 제외 규칙이 주석 처리돼 있던 것도 복구
(주석 해제) — 이미 추적 중인 keystore 파일은 없음을 확인함.

SQL/RLS 변경 없음(BATCH A 범위 밖). 결제/iOS 설정 미변경.

변경 파일: `android/app/build.gradle`, `android/.gitignore`.

## 2026-09-11 — 센터 후기 신고(UGC Moderation) 추가 — Release Blocker Cleanup Batch A

Apple App Store Review Guideline 1.2(UGC)가 요구하는 콘텐츠 신고 메커니즘 부재를
해소. 기존에는 `center_reviews`(센터 후기)에 매니저/운영자 삭제·답변(add_review_
reply.sql)만 있었고, 회원이 부적절한 후기를 신고할 방법이 없었음.

- **신고 UI**: `app/center/[id]/page.tsx` 후기 목록에서 본인 후기가 아닌 항목에만
  눈에 띄지 않는 "신고" 버튼 노출(본인 후기는 기존 수정/삭제 버튼 유지). 클릭 시
  사유(부적절한 내용/욕설·비방/광고·스팸/허위·오해유발/개인정보노출/기타) + 선택적
  상세 사유를 받는 시트. 로그인 안 된 상태로 시도하면 자연스러운 에러 메시지로
  안내(새 로그인 상태 추적 코드를 이 화면에 추가하지 않음 — 기존 구조 최소 변경).
- **DB**: `review_reports` 테이블 신규(`add_review_reports.sql`, 미실행) —
  `unique(review_id, reporter_account_id)`로 동일 사용자 반복 신고를 DB 레벨에서
  차단. RLS: 본인 명의로만 INSERT 가능(다른 사용자 명의 신고 불가), 일반 사용자
  SELECT/UPDATE 정책은 아예 없어 "다른 신고 조회 불가"/"임의 status 변경 불가"를
  policy 부재로 보장, 운영자(`is_platform_admin()`)만 SELECT/UPDATE — 기존
  `add_platform_admin.sql`/`add_account_linking.sql`의 판정 방식 재사용, service_role
  우회 없음. 이 저장소에서 6차례 넘게 반복된 "새 테이블 service_role GRANT 누락"을
  선제 방어(같은 파일에 포함).
- **운영자 화면**: `app/admin/reviews`(신규) — 상태별(대기/확인완료/기각) 신고 목록,
  후기 원문·작성자·신고자·사유 표시, "기각"/"확인 완료"/"후기 삭제"(기존
  `deleteReviewAsManager()` 재사용, 새 삭제 경로 안 만듦) 액션. `/admin` 허브에
  메뉴 추가.
- **사용자 차단 기능 검토**: 이 서비스는 SNS/팔로우/DM 구조가 아니라 후기 중심
  UGC라, 신고+운영자 검토+삭제 조합으로 첫 출시 요건은 충분하다고 판단(정책 판단
  — 별도 대규모 차단 시스템은 이번 배치에 만들지 않음).
- 신규 통합 테스트: `tests/integration/review-reports.test.ts`(9개 케이스 — 비로그인
  신고 차단, 타인 명의 신고 차단, 정상 신고, 중복 신고 차단, 존재하지 않는 후기
  신고 차단, 일반 사용자 조회 차단, 운영자 조회/상태변경). 마이그레이션 미적용
  상태라 이번 실행에서는 관련 6개 케이스가 예상대로 실패(테이블 없음), 기존 로직에
  의존하지 않는 3개(fixture 준비, 비로그인 차단, 타인 명의 차단)만 통과 — 배포 후
  재실행 필요.
- 기존 후기 작성/별점/사진/수정삭제/센터평균/목록 쿼리(`lib/reviews.ts`)는 변경
  없음 — 회귀 없음.

변경 파일: `add_review_reports.sql`(신규, 미실행), `lib/reviews.ts`,
`app/center/[id]/page.tsx`, `app/admin/reviews/page.tsx`(신규), `app/admin/page.tsx`,
`app/components/AdminChrome.tsx`, `app/globals.css`,
`tests/integration/review-reports.test.ts`(신규).

## 2026-09-11 — iOS Info.plist Privacy Usage Description 키 오류 수정

`release-test` 워크트리에서 Xcode Info 탭으로 카메라/사진/위치 권한 설명을 추가하는
과정에서, 카메라와 위치 두 항목이 실제 raw plist 키(`NSCameraUsageDescription`,
`NSLocationWhenInUseUsageDescription`)가 아니라 Xcode UI에 표시되는 사람이 읽는
이름이 문자 그대로(`Privacy - Camera Usage Description-`, `Privacy - Location When
In Use Usage Description-` — 끝에 하이픈까지 포함) 저장되는 문제가 있었다. 이 상태로는
iOS가 이 값을 카메라/위치 권한 설명으로 인식하지 못해, 실제 권한 요청 시 설명 없이
크래시하거나 심사에서 거절될 수 있었다(사진 보관함 항목은 올바르게 `NSPhotoLibraryUsageDescription`으로
저장돼 있어 문제 없었음).

두 키만 올바른 이름으로 정정(설명 문구 자체는 이미 맞게 입력돼 있어 그대로 유지).
같은 워크트리의 `project.pbxproj` 변경은 실제 capability 추가 없이 Xcode가 기존
항목들을 알파벳순으로 재정렬한 것뿐(순수 cosmetic, 기능 변화 0)이라 반영하지 않음.

`plutil -lint`로 plist 유효성 확인, `xcodebuild -sdk iphonesimulator` BUILD SUCCEEDED
재확인.

변경 파일: `ios/App/App/Info.plist`.

## 2026-09-11 — iOS Release Readiness: 수출 규정 신고 자동화

App Store 제출 시 반복되는 "Export Compliance"(암호화 사용 여부) 질문을 자동으로
답하기 위해 `ios/App/App/Info.plist`에 `ITSAppUsesNonExemptEncryption`이 없던 것을
확인 — dependency 감사 결과 이 앱은 표준 HTTPS/TLS(Supabase REST/Realtime, Toss/
Kakao/Naver OAuth 전부 HTTPS)와 Firebase(FirebaseCore/FirebaseMessaging, 표준
암호화로 취급됨) 외에 커스텀/비표준 암호화 라이브러리를 전혀 쓰지 않음을
`package.json`과 `App.xcodeproj`의 SPM 의존성(firebase-ios-sdk만 있음) 기준으로
확인함 — `ITSAppUsesNonExemptEncryption: false` 한 줄만 최소 추가(기존 3개 커밋이
건드리지 않았던 파일, 이번에 처음 최소 변경). 다른 세션이 이 파일을 병행 관리 중이라
이 항목 하나만 정확히 추가하고 다른 줄은 전혀 건드리지 않음(diff 2줄).

발견했지만 이번엔 안 건드린 것(다른 세션의 uncommitted 작업과 겹칠 수 있어 보고만):
`NSCameraUsageDescription`/`NSPhotoLibraryUsageDescription`/
`NSLocationWhenInUseUsageDescription`/`UIBackgroundModes`(remote-notification)가
이 tracked Info.plist엔 없음(다른 세션이 로컬에서 이미 작업 중인 것으로 추정).

변경 파일: `ios/App/App/Info.plist`(2줄 추가).

## 2026-09-11 — iOS Real Device UX Polish Batch (overscroll 검정 레터박스 + tap-highlight)

실제 iPhone 구동에서 발견된 UX 문제 중 확실한 근거로 수정 가능한 항목만 반영(motion/
transition은 아래 별도 절 참고 — 이번엔 손대지 않음).

**overscroll 검정 레터박스 — 원인 2가지 모두 확정, 둘 다 수정**:
1. `app/layout.tsx`의 `viewport` export에 `viewportFit: "cover"`가 없었음 — 이게
   없으면 iOS WKWebView에서 CSS `env(safe-area-inset-*)`가 스펙상 전부 0으로 계산된다.
   `app/globals.css`의 `--floating-nav-clearance`가 이미
   `env(safe-area-inset-bottom)`에 기대고 있었는데 실제로는 항상 0을 받고 있었던 것
   — 하단 홈 인디케이터 영역을 제대로 못 피하던 원인 중 하나이기도 함.
2. `capacitor.config.ts`에 최상위 `backgroundColor`가 없었음 — 네이티브 WKWebView/
   UIScrollView 자체의 배경색(CSS가 못 건드리는 레이어)이 iOS 기본값으로 남아 있어
   위/아래로 당겨 튕기는 구간에 그 기본색이 드러났다. `html`/`body`의 CSS `background`
   (이미 `var(--bg)`로 올바르게 설정돼 있었음)는 문서 영역 안쪽만 그리므로 이 레이어엔
   영향이 없었다. 앱 배경/스플래시와 동일한 `#0A2545`로 지정.

**버튼 tap 하이라이트**: `-webkit-tap-highlight-color`가 전혀 설정돼 있지 않아 iOS
WKWebView에서 버튼/링크를 누를 때마다 기본 회색-파란 오버레이가 반짝였음(웹스럽게
느껴지는 요소) — `html, body`에 `transparent`로 추가. 실제 눌림 피드백은 각 컴포넌트의
기존 스타일이 계속 담당.

**motion/transition(페이지 전환·버튼 press feedback 등)은 이번에 코드를 바꾸지
않음** — 조사 결과 `app/layout.tsx` 주석에 이미 명시된 대로 이 앱은 `<Link>` 대신
일반 `<a href>`로 **전체 페이지를 다시 로드**하는 방식이라(server.url 모드, Next.js
클라이언트 라우팅 미사용), "페이지 전환 애니메이션"을 만들려면 네비게이션 아키텍처
자체를 바꿔야 한다 — 이번 배치의 "최소 수정" 범위를 크게 벗어나고 회귀 위험도 큼.
버튼/모달 등 기존 transition은 이미 대체로 transform/opacity 기반이고
`prefers-reduced-motion`도 이미 여러 곳에서 존중하고 있어(app/globals.css 확인),
근거 없이 추가로 손대지 않음. 별도 배치로 남김.

변경 파일: `app/layout.tsx`, `capacitor.config.ts`, `app/globals.css`.

**검증**: `npm run build` 성공, `npx tsc --noEmit` 통과, `xcodebuild -scheme App -sdk
iphonesimulator build` **BUILD SUCCEEDED**(이번 배치 3개 전부 포함해 통합 컴파일
확인 — GoogleService-Info.plist는 다른 worktree에서 로컬 검증용으로만 복사, 커밋
안 함). 실제 iPhone 최종 확인은 사용자가 직접 진행.

## 2026-09-11 — iOS Splash 감사

실기기(iPhone) 첫 실행 시 Splash가 이상하게 보였고 Xcode Assets에 `The image set
"Splash" has 3 unassigned children.` 경고 확인.

**원인 1(경고)**: `ios/App/App/Assets.xcassets/Splash.imageset/`에 `Contents.json`이
전혀 참조하지 않는 파일 3개(`splash-2732x2732.png`, `-1.png`, `-2.png`)가 남아있었음
— `@capacitor/assets generate` 같은 생성 도구의 중간 산출물로 추정, 실제 사용되는
`Default@1x/2x/3x~universal~anyany(-dark).png` 6개와 내용이 겹치는 잔여 파일. 삭제
후 `actool --notices --warnings`로 직접 재컴파일해 경고 사라짐 확인.

**원인 2(실제 시각적 문제로 더 유력)**: 이 앱은 `capacitor.config.ts`의 `server.url`
모드로 WebView가 로컬 번들이 아니라 실제 네트워크로 `mwhabit.com`을 불러온다.
`@capacitor/splash-screen`의 `launchAutoHide` 기본값(true)은 WebView 네비게이션이
시작되면 곧바로 네이티브 스플래시를 내리는데, 실제 페이지 로드(네트워크 왕복+CSS/
폰트/이미지)는 그보다 오래 걸릴 수 있어 스플래시가 내려간 자리에 아직 덜 그려진
페이지가 잠깐 보일 수 있었음(LaunchScreen.storyboard/실제 Splash 이미지 자체는
aspectFit·배경색 #0A2545 모두 이미 올바르게 설정돼 있었음 — 이미지 콘텐츠 문제
아님).

**수정**: `capacitor.config.ts`에 `plugins.SplashScreen.launchAutoHide: false` 추가,
`app/components/CapacitorBootstrap.tsx`가 `document.readyState === "complete"`가
아니면 `window` `load` 이벤트(모든 리소스 로드 완료)까지 기다렸다가 명시적으로
`SplashScreen.hide()`를 호출하도록 변경. 앱 아이콘은 건드리지 않음.

변경 파일: `capacitor.config.ts`, `app/components/CapacitorBootstrap.tsx`. 삭제한
이미지: `ios/App/App/Assets.xcassets/Splash.imageset/{splash-2732x2732,splash-2732x2732-1,splash-2732x2732-2}.png`.
최종 Splash.imageset: `Contents.json` + `Default@{1,2,3}x~universal~anyany.png` +
`Default@{1,2,3}x~universal~anyany-dark.png`(6개, 전부 2732×2732, unassigned 0개).

## 2026-09-11 — Native Push Permission & Registration Fix Batch

실기기(iPhone) 최초 실기기 테스트에서 iOS 설정 → 알림 목록에 앱 자체가 안 뜨고, Xcode
로그에 `PushNotifications addListener`만 보이고 `requestPermissions`/`register`/APNs/FCM
관련 로그가 전혀 없는 증상 발견. Android(Pixel 9 에뮬레이터, Android 16)도 동일 증상
(알림 권한 팝업 자체가 안 뜸).

**근본 원인**: `enableNativePush()`(`lib/nativePush.ts` — `PushNotifications.checkPermissions()`/
`requestPermissions()`/`register()`를 실제로 호출하는 유일한 함수)가 `app/settings/
notifications/page.tsx`의 토글 버튼을 눌러야만 호출되는 구조였다 — 앱 부팅 시
(`app/components/CapacitorBootstrap.tsx`)는 알림 탭 핸들러(`registerNativePushTapHandler`,
로그의 "addListener"가 바로 이것)만 등록하고 권한 요청 자체는 어디서도 자동으로 트리거하지
않았다. 즉 권한을 "거부"한 게 아니라 애초에 **물어본 적이 없는 상태**였다 — iOS/Android
둘 다 동일 원인(공유 JS 코드 경로, `POST_NOTIFICATIONS`는 이미 AndroidManifest.xml에
있었음을 확인 — 매니페스트 문제 아님). iOS AppDelegate의 Firebase 자동 swizzling
(`FirebaseMessaging Remote Notifications proxy enabled` 로그)과 기존 수동
`didRegisterForRemoteNotificationsWithDeviceToken` 구현은 서로 중복 실행되긴 하지만
충돌은 아님(둘 다 각자 올바르게 동작 — swizzling이 개발자 구현을 막지 않음) — 애초에
`PushNotifications.register()`가 한 번도 안 불려서 이 네이티브 코드 자체가 실행될
기회가 없었던 것이 실제 원인. 네이티브 코드는 건드리지 않음.

**수정**: `lib/nativePush.ts`에 `autoRegisterNativePushOnLogin()` 추가 — 계정이 확보되는
시점(로그인 완료/세션 복원)에만 시도하도록 `app/components/SessionWatcher.tsx`의
`SIGNED_IN`/`INITIAL_SESSION` 핸들러에 연결(`ensureAccountForCurrentUser()`가 유효한
계정을 반환했을 때만). 이미 구독 중이면 아무것도 안 함(불필요한 register() 반복/DB
upsert 반복 방지). 이미 거부(denied)된 상태여도 이 함수를 호출은 하되 내부적으로
`requestPermissions()` 자체를 다시 안 부르므로(기존 로직 그대로) OS가 팝업을 다시
띄우지 않음 — "거부 후 매 앱 시작마다 팝업 반복" 문제 없음. 네이티브 브릿지 예외가
나도 try/catch로 흡수해 로그인 흐름을 막지 않음.

**진단 로그 추가**(토큰 값 자체는 절대 출력 안 함): 권한 상태, 권한 요청 시점,
`register()` 호출 시점, registration 에러, 토큰 획득 여부, `native_push_tokens` upsert
성공/실패를 각각 `console.log`로 구분 가능하게 함.

변경 파일: `lib/nativePush.ts`, `app/components/SessionWatcher.tsx`. Android 기존 위치
권한 흐름은 손대지 않음.

## 2026-09-11 — Low-Egress Fix Batch: PostgREST Egress 감사 후속 조치

9/15까지 Supabase Free Plan Egress 절약 목표로, 앞서 진행한 PostgREST Egress Audit의
TOP10 중 기능을 바꾸지 않고 안전하게 줄일 수 있는 항목만 실제 반영. 결제/Auth/RLS/
Privacy/Toss 코드는 건드리지 않음, cron 주기/notifications 데이터는 실제 변경 없이
분석·제안만.

- **InquiryChat Realtime+REST 중복 제거**: `subscribeMessages()`가 인자 없는 콜백
  대신 실제 INSERT된 행(payload.new)을 넘기도록 변경 — 예전엔 새 메시지 1건마다
  `fetchMessages()`로 스레드 전체를 `limit` 없이 다시 조회했음(Realtime 이벤트 1건 =
  REST 요청 1건이 아니라 스레드 크기만큼의 요청). 이제 그 행 하나만 `mapInquiryMessageRow()`
  (신규, `lib/inquiries.ts`)로 변환해 화면 상태에 id 기준 중복 방지하며 append. 메시지
  전송 후의 `reload()`(자기 메시지의 realtime echo와 겹쳐 사실상 한 건에 REST 요청
  2번 나가던 것)와 삭제 후의 `reload()`도 각각 realtime append / 로컬 filter로 대체해
  제거. 초기 `fetchMessages()`에는 최근 300개 상한(`MESSAGE_HISTORY_LIMIT`) 추가 —
  그 이상 오래된 메시지 pagination은 `docs/TODO.md`(P3-11)로 분리.
- **`getOrCreateOwnedTestCenter()` 쿼리 통합**: `manager_centers`/`center_roles`/
  `centers` 3개 쿼리를 PostgREST embedded select 하나로 합침(FK 경로가 유일해 모호성
  없음) — 정렬/필터 로직은 완전히 동일하게 유지, 56개 호출부 전체에 그대로 적용되어
  스위트 전체 쿼리 수가 이 헬퍼 기준 1/3로 감소. `sweepStaleTestClasses()`의 stale
  classes 조회에 `.limit(1000)` 방어적 상한 추가(정상 동작 시 영향 없음, 대량 backlog
  상황에서만 한 번에 처리하는 양을 제한). 파일 간(vitest 기본 `isolate: true`) 캐싱은
  검토했으나 실효성이 없어(모듈이 파일마다 새로 로드됨) 적용하지 않음 — 검토 과정과
  근거는 세션 기록 참고.
- **CI push/pull_request 중복 실행 제거**: `.github/workflows/test.yml` — `push`(main,
  보통 방금 병합된 PR과 동일한 코드)에서는 라이브 Supabase를 쓰는 `e2e`/`integration`
  job을 건너뛰고 `unit`/`build`(typecheck)만 실행하도록 수정. `pull_request`/
  `workflow_dispatch`는 기존과 완전히 동일(전체 스위트, fork PR 제외 로직 포함)하게
  유지. `unit`/`build`가 "e2e/integration이 skipped여도(push라서) 계속 진행"하되
  "fork PR이라 skipped된 경우는 여전히 cascade skip"하도록 조건을 정밀하게 나눔(기존
  fork PR 동작 회귀 없음, 수동으로 케이스 추적 확인). 한 PR에 커밋 5번 push하는
  시나리오에서 전체 스위트 실행 횟수가 6회(PR 5회 + merge 시 push 1회)→5회로 감소 —
  merge 빈도가 늘수록 절감폭도 비례해서 커짐(매 merge마다 100% 중복이던 1회를 제거).
- **cron 3개(dispatch-web-push/autocancel/alimtalk) 주기 완화안**: 실제 변경은 하지
  않고 제안만 작성(`propose_cron_interval_reduction_draft_proposed.sql`로 작성했으나
  사용자 결정에 따라 **이번 merge에는 포함하지 않음** — cron 주기는 이번 배치 범위
  밖, 별도 승인 후 별도로 진행). `dispatch-autocancel`은 `center_settings.autocancel_minutes`가
  분 단위로 설정 가능해 지연에 가장 민감 — 1분 유지 권장. `dispatch-web-push`는 2분,
  `dispatch-alimtalk`(OTP는 별도 경로라 무관, 공지성 메시지만 다룸)는 5분으로 완화
  시 하루 4,320회→2,448회(43% 감소) 예상.
- **`notifications` 94,749행 원인 분석**(집계 쿼리만 사용, 대량 row fetch/삭제 없음):
  이름이 "통합테스트계정"인 계정으로 간 notification이 **92,873건(98.0%)** — 사실상
  전부 통합/E2E 테스트가 반복적으로 예약 생성/취소를 수행하며 쌓은 것으로 확인(추측
  아님, accounts.name 직접 join으로 검증). kind별로는 `new_reservation`/
  `reservation_confirmed`/`reservation_canceled` 세 종류가 81,213건(85.7%)으로
  이 가설과 일치. 최근 30일에 67,979건(71.7%)이 생성돼 가속 증가 중 — CI 실행
  빈도와 상관관계로 추정. 완전한 "중복 발송 버그"인지는 이번 집계만으론 단정 불가
  (같은 recipient+kind+link 조합이 많이 반복되지만 `link`가 라우트 단일값이라 서로
  다른 실제 예약 건인지 진짜 중복인지 이 레벨에서 구분 안 됨 — 필요하면 후속으로
  reservation 단위 상관 분석 필요). **삭제는 하지 않음**(지시대로).
- 신규 단위 테스트: `tests/unit/mapInquiryMessageRow.test.ts`(라이브 DB 불필요, 순수
  함수 검증). 최소 검증만 실행 — `npm run build`, 위 신규 unit 테스트, 그리고
  `getOrCreateOwnedTestCenter()`를 쓰는 가장 작은 통합 테스트 파일 1개만 실행해 refactor
  결과 확인(전체 integration/E2E suite는 실행하지 않음, 이미 통과했던 Security/Privacy/
  Toss 테스트도 재실행하지 않음).

변경 파일: `app/components/InquiryChat.tsx`, `lib/inquiries.ts`, `tests/integration/setup.ts`,
`.github/workflows/test.yml`, `docs/TODO.md`, `tests/unit/mapInquiryMessageRow.test.ts`(신규).
cron 완화 제안 SQL은 위 사유로 이번 merge에서 제외.

## 2026-09-11 — Security Hotfix (P0): accounts.is_platform_admin / merged_into 자가 수정으로 인한 권한 상승·계정 탈취 취약점

Privacy 배치 #1(add_marketing_consent.sql) SQL 안전성 감사 중 "본인 계정 수정" RLS
정책이 컬럼 제한 없이 accounts 행 전체를 UPDATE 허용한다는 걸 재확인하다가, 이번
Privacy 배치와 무관한 기존 P0급 취약점 2건을 발견해 별도 핫픽스로 처리.

**취약점 1 — is_platform_admin 자가 승격**: `add_platform_admin.sql`이 컬럼만 추가하고
`pg_checkout_override`(add_pg_checkout_reviewer_override.sql) 때와 달리 보호 트리거를
만든 적이 없었음 — 로그인한 사용자 누구나
`supabase.from("accounts").update({is_platform_admin:true})`를 직접 호출해 스스로
플랫폼 운영자(센터 승인/반려 등 `/admin/*` 전체 권한)가 될 수 있었음.

**취약점 2 — merged_into로 임의 계정 가로채기(더 심각)**: `my_account_id()`
(fix_my_account_id_merged_into_priority.sql)가 `coalesce(merged_into, id)`로 계정을
resolve하고 `is_platform_admin()`/`my_managed_center_ids()` 등 거의 모든 권한 판단이
그 함수를 경유함 — `merged_into`도 보호가 없어서 본인 계정의 이 값을 임의의 다른
account id로 바꾸면 그 이후 모든 요청이 그 타깃 계정으로 resolve됨(정상 흐름인
`link_accounts_by_code()`의 코드 기반 상호 동의 검증을 완전히 우회, 타깃이 매니저/
운영자면 그 권한을 그대로 탈취).

실제 통합 테스트(`tests/integration/accounts-privilege-escalation.test.ts`)로 두
취약점 모두 라이브 dev DB에서 재현 확인함(전용 임시 계정만 사용, 실제 사용자 데이터
훼손 없음).

**수정**(`fix_accounts_admin_and_merged_into_privilege_escalation.sql`, 신규, **미적용**):
- `is_platform_admin`: `pg_checkout_override`와 동일한 BEFORE UPDATE 트리거 패턴
  재사용(자가 변경 차단, `auth.uid() is null`(SQL Editor/service_role) 또는 이미
  `is_platform_admin()`인 행위자만 허용). `link_accounts_by_code()`의 "권한 플래그
  합집합(OR)" 갱신 로직도 수학적으로 이 조건을 항상 통과함을 검증(파일 내 주석 참고).
- `merged_into`: `auth.uid()`가 SECURITY DEFINER로도 안 바뀌는 세션 GUC라
  `is_platform_admin` 패턴을 그대로 못 씀 — 트랜잭션 로컬 플래그
  (`set_config('app.allow_merged_into_change','true',true)`)를 `link_accounts_by_code()`
  내부의 실제 UPDATE 직전에만 세워서 그 RPC를 통한 정상 연동만 통과시킴.
  `link_accounts_by_code()`는 라이브 DB의 실제 배포 버전(`pg_get_functiondef`로 직접
  확인 — `fix_link_accounts_by_code_native_push_tokens_optional.sql`까지 반영된 버전)에
  이 한 줄만 추가해 재정의함.

**부수 발견(이번 배치 범위 밖)**: `account_auth_identities` 테이블에 `service_role`
GRANT가 전혀 없음(이 저장소에서 6차례 이상 반복된 "새 테이블에 service_role GRANT
빠뜨림" 패턴과 동일 — `authenticated`/`postgres`만 있고 `service_role`은 SELECT조차
없음, `information_schema.role_table_grants`로 확인). 테스트 fixture 정리 중 우연히
발견 — SQL Editor(직접 postgres 연결)는 영향 없지만, service_role API 키를 쓰는 모든
코드(Edge Function 등)는 이 테이블에 접근 못 함. 이번 Security Hotfix와 무관한 별개
이슈라 여기서 고치지 않음, `docs/TODO.md`에 별도 기록.

SQL 실행 필요(YES) — 운영 DB에는 사용자 승인 후 적용 예정, 아직 미실행.

변경 파일: `fix_accounts_admin_and_merged_into_privilege_escalation.sql`(신규),
`tests/integration/accounts-privilege-escalation.test.ts`(신규).

## 2026-09-11 — Privacy 배치 #1/#2/#6/#7: 마케팅 동의 저장, Aligo 위탁 고지, avatar orphan 정리

이전 세션의 Privacy Emergency Fix(P0/P1)에서 별도 배치로 미룬 8개 항목 중 결정이 필요
없는 4개를 구현.

- **#1 마케팅 정보 수신 동의 실제 저장**: `app/login/page.tsx`의 `agreeMarketing`
  체크박스 값이 어디에도 저장되지 않던 문제 — `accounts.marketing_consent`/
  `marketing_consent_at`(값이 바뀔 때마다 갱신 — 동의/철회 둘 다 증빙 가능) 컬럼을
  추가(`add_marketing_consent.sql`, 미적용)하고, 이메일 가입(`handleSignup`)과 소셜
  가입(`ensureAccountForCurrentUser`, OAuth 리다이렉트 전 sessionStorage로 값을
  넘김 — `stashSignupMarketingConsent`/`stashPostLoginNext`와 동일 패턴) 양쪽에서
  실제로 저장하도록 수정. 기존 "본인 계정 수정" RLS 정책이 컬럼 제한 없이 이미
  본인만 UPDATE를 허용하므로 새 정책/트리거 불필요(add_pg_checkout_reviewer_override.sql
  때와 동일 분석). `내 정보 관리`(app/mypage/info) 화면에 철회 가능한 토글 추가
  (`lib/mypage.ts`의 `setMyMarketingConsent`).
- **#2 Aligo 위탁 고지 불일치 수정**: 개인정보처리방침이 "알림톡 발송 기능은 준비
  중"이라고 잘못 기재돼 있었는데, 실제로는 `send-phone-otp`/`send-alimtalk`
  Edge Function이 이미 Aligo로 OTP/알림톡을 실제 발송 중이었음(코드로 확인) —
  처리위탁 표에 알리고(Aligo) 행 추가, 잘못된 문구 제거. 같은 화면에서 생년월일이
  "필수 항목"으로 잘못 기재돼 있던 것도 실제 가입 폼(생년월일 미수집, 프로필 관리
  화면에서만 선택 입력)과 일치하도록 "선택 항목"으로 이동(#4 — 가입 폼에 새로
  추가하지 않음, 문구만 실제와 맞춤).
- **#6 avatar 재업로드 시 이전 파일 orphan 방치 수정**: `lib/profiles.ts`의
  `updateProfile()`이 DB의 이전 `avatar_url`을 update 전에 조회해두고, update가
  *성공한 뒤에만*(실패 안전) 새 값과 실제로 다를 때만 이전 Storage object를
  지우도록 수정 — `delete-account`의 `avatarObjectKey()`와 동일 로직으로 소유
  판별 안 되는 값(외부 URL 등)은 절대 건드리지 않음.
- **#7 가족 프로필 개별 삭제 시 avatar 미삭제 수정**: `deleteProfile()`이 soft-delete
  전에 `avatar_url`을 같이 조회해 soft-delete 성공 후 Storage object도 지우도록
  수정(#6과 같은 헬퍼 재사용).
- **avatars 버킷에 DELETE RLS 정책이 아예 없었음을 발견**: `add_profile_fields.sql`이
  버킷을 만들 때 INSERT/SELECT만 추가하고 DELETE는 빠뜨려서, 클라이언트(anon/
  authenticated)로는 avatar object를 지울 방법이 없었음 — `delete-account`가
  지금까지 지울 수 있었던 건 그 함수만 RLS를 우회하는 service_role을 쓰기 때문.
  `add_avatar_storage_delete_policy.sql`(신규, 미적용) — `owner = auth.uid()`로
  본인이 올린 object만 지울 수 있게 제한(읽기 전용 쿼리로 기존 avatar object 7개
  전부 owner가 이미 채워져 있음을 확인, 안전).
- 신규 테스트: `tests/integration/marketing-consent.test.ts`(동의/철회/타인 계정
  변경 불가), `tests/integration/avatar-storage-cleanup.test.ts`(최초 업로드/재업로드/
  무사진/외부 URL 보호/가족 프로필 삭제). 위 두 마이그레이션이 미적용 상태라 이
  실행에서는 관련 단언 3개가 예상대로 실패(컬럼 없음/Storage 삭제 RLS 막힘) —
  나머지(외부 URL 보호, 무사진 케이스 등 마이그레이션과 무관한 안전 로직)는 이미
  통과 확인됨. 배포 후 재실행 필요.
- **이번 배치에서 구현하지 않은 것**(사용자 결정): #3 보유기간 자동파기(법적 정책
  확정 필요), #5 chat_messages dead schema(DROP하지 않고 유지하기로 결정), #8
  center custom fields 민감정보 제한(관련 기능 자체가 아직 없어 지금은 미적용).
- 기존 Privacy Emergency Fix(native_push_tokens/push_subscriptions 삭제, avatar
  Storage 삭제, 탈퇴 계정 발송 차단)가 origin/main과 실제 배포된 Edge Function
  양쪽에 그대로 살아있음을 읽기 전용으로 재확인(`delete-account`/`send-web-push`
  둘 다 ACTIVE, native_push_tokens/push_subscriptions 테이블 존재 확인).

변경 파일: `app/legal/privacy/page.tsx`, `app/login/page.tsx`, `app/mypage/info/page.tsx`,
`lib/authAccount.ts`, `lib/mypage.ts`, `lib/profiles.ts`,
`add_marketing_consent.sql`(신규), `add_avatar_storage_delete_policy.sql`(신규),
`tests/integration/marketing-consent.test.ts`(신규),
`tests/integration/avatar-storage-cleanup.test.ts`(신규).

## 2026-09-11 — E2E CI 간헐 실패 수정: `getOrCreateOwnedTestCenter()` 비결정적 센터 선택

`tests/e2e/admin/new-class-creation.spec.ts` TEST6이 CI에서 간헐적으로 `.pass-pick-list`
타임아웃으로 실패하던 문제의 원인을 확정. `getOrCreateOwnedTestCenter()`가 매니저 소유의
"통합테스트센터-%" 후보가 여러 개(여러 PR이 동시에 같은 라이브 dev Supabase를 공유해서
생긴 픽스처 오염 — managerA 앞으로 5개 이상 확인됨) 있을 때 PostgREST가 반환하는 행 순서
그대로 `.find()`로 첫 번째를 골랐는데, 이 순서가 보장되지 않아 실행마다 다른 센터가 선택될
수 있었음(각 센터는 서로 다른 leftover 상태를 가질 수 있어 어떤 걸 고르느냐에 따라
결과가 달라짐).

`tests/integration/setup.ts`의 `getOrCreateOwnedTestCenter()`를 수정 — 후보 센터를
`created_at`(+동률 방지용 `id`) 오름차순으로 명시 정렬한 뒤 "가장 먼저 만들어진 것" 하나로
고정 선택하도록 변경(기존 sweep/reset 로직은 그대로 유지). 이 함수를 쓰는 통합/E2E 테스트
전부(10개 이상 파일)가 영향을 받으므로 별도 파일 수정 없이 스위트 전체에 적용됨.

`npx playwright test tests/e2e/admin/new-class-creation.spec.ts`로 실측 확인 — 수정 전/후
동일 조건에서 TEST6은 양쪽 다 통과(원래도 항상 재현되는 실패가 아니라 간헐적이었음이 재확인됨).
같은 실행에서 TEST4가 별개 사유로 실패했는데, 로컬 `.env.local`의
`NEXT_PUBLIC_PAYMENT_PROVIDER=toss`(다른 세션이 실제 토스 게이트웨이 테스트용으로 켜둔 것으로
추정) 때문에 0원 결제가 진짜 Toss SDK로 넘어가 거부된 것(`금액은 0보다 커야 합니다`,
`tests/e2e/checkout/real-toss-gateway-open.spec.ts`에 이미 문서화된 동일 현상)으로 확인 —
이번 수정과 무관하고 GitHub Actions는 이 환경변수를 설정하지 않아(기본값 mock) CI 신호와도
무관함. `.env.local`은 다른 세션이 쓰고 있을 수 있는 공유 상태라 건드리지 않음.

변경 파일: `tests/integration/setup.ts`.

## 2026-09-11 — 환불정책 6항(센터 구독료 해지·환불) 확정본 반영

사용자가 확정한 최종 문구로 `/legal/refund` "6. 센터 플랫폼 구독료(월 이용료) 해지·환불"
전체를 교체 — 결제 후 환불 기준을 "원칙적으로 환불 불가(초안)"에서 "미이용 시 결제일로부터
7일 이내 전액 환불, 이용 개시 후에는 잔여 기간 기준 산정"으로 구체화. "정식 약관 확정 전
초안" disclaimer(legal-note 박스)는 이제 확정된 정책이라 완전히 제거. 1~5항(일반 회원
수강권 결제 기준)은 변경 없음.

## 2026-09-11 — 토스 빌링 심사관 전용 센터 카드등록 노출 (전역 플래그 대신 센터별 override)

`NEXT_PUBLIC_BILLING_ENABLED`를 전역으로 켜면 심사관뿐 아니라 실제 운영 중인 모든 센터
오너에게도 "카드 등록" 버튼이 열려 진짜 청구가 발생할 위험이 있다는 지적에 따라, 전역
플래그를 켜지 않고 **심사용 센터 하나만** 예외적으로 노출하는 방식으로 변경. 이미 같은
문제(B2C 결제 심사, `PG_CHECKOUT_ENABLED`)를 풀어둔 `add_pg_checkout_reviewer_override.sql`
(계정 스코프)과 정확히 같은 패턴을 센터 스코프로 옮겨 적용:

- `add_center_subscription_billing_reviewer_override.sql`(신규, **미실행** — SQL Editor에서
  사용자 승인 후 적용 필요): `center_subscriptions.billing_review_override boolean` 컬럼 +
  자기수정 방지 BEFORE UPDATE 트리거(운영자 또는 service_role만 변경 가능).
  `accounts`가 아니라 `center_subscriptions`(센터 스코프)로 둔 이유: Billing 관련 화면·RPC가
  전부 centerId 기준이고, 계정 스코프였다면 심사용 계정이 우연히 다른 진짜 센터도 갖게 될
  경우 그쪽까지 함께 열리는 과잉 노출이 생기기 때문.
- `lib/centerSubscription.ts`: `fetchCenterBillingReviewOverride(centerId)` 신규(패턴은
  `lib/authAccount.ts`의 `fetchMyPgCheckoutOverride()`와 동일). `requestCenterBillingAuth()`가
  이제 `enabled` 파라미터를 받음(기본값 `BILLING_ENABLED`) — 호출부가 전역 플래그와 센터별
  override를 합친 값을 넘겨준다.
- `app/manager/subscription/page.tsx`: 로컬 `billingEnabled` state 추가(전역 플래그로
  초기화 후, 꺼져 있으면 이 센터의 override만 별도 조회해 병합) — 카드 등록/구독 취소
  버튼 노출과 `handleCardRegister`/`handleCancel`이 전부 이 값을 참조하도록 교체
  (`app/checkout/page.tsx`의 `pgCheckoutEnabled` state와 동일 패턴).

일반 센터 오너 노출에는 변화 없음(override 컬럼이 기본 false). SQL은 아직 미실행.

## 2026-09-11 — 통신판매업 신고번호 확정값 반영 (제2026-성남분당B-0866호)

`lib/businessInfo.ts`의 `mailOrderRegNo` placeholder("신고 진행 중")를 사용자가 확정해준
실제 신고번호로 교체. 이 필드를 단일 출처로 참조하는 `/legal/business`,
`/manager/subscription` 두 화면 모두 자동으로 반영됨(다른 필드는 변경 없음).

## 2026-09-11 — 토스 빌링 심사 pre-review 수정: 통신판매업 신고번호 단일 출처화 + VAT 문구 일관화

직전 커밋(토스 빌링 계약심사 준비 배치)에 대한 사용자 검토 후 제출 전 보완:

- `lib/businessInfo.ts`에 `mailOrderRegNo`(통신판매업 신고번호) 필드 추가 — 실제 신고번호를
  아직 몰라 값은 채우지 않고 기존 표시 문구("신고 진행 중")를 그대로 명시적 placeholder로
  옮겨둠. `app/legal/business/page.tsx`(기존 하드코딩), `app/manager/subscription/page.tsx`
  (신규) 두 화면이 이 한 필드만 참조하도록 정리 — 실제 번호가 나오면 여기 한 곳만 바꾸면
  됨. **토스 심사 제출 전 이 값을 실제 번호로 교체해야 하는 TODO** (docs/TODO.md 참고).
- `/manager/subscription`의 "플랜" 상태 행이 가격을 `(월 X원)`으로만 표시해 상단 상품
  안내 박스의 "(부가세 포함)" 문구와 어긋나 있던 것을 발견해 통일(`(월 X원, 부가세 포함)`).
- 홈 화면(`app/page.tsx`)에는 의도적으로 사업자정보를 추가하지 않음 — 2026-09-04에 이미
  "사업자 주소가 자택이라 홈 화면에 상시 노출하는 걸 원치 않음"이라는 명시적 결정이
  코드 주석에 남아있어(전자상거래법 준수는 `/legal/business` 링크로 충족), 이번 지시와
  충돌하는 부분이라 임의로 덮어쓰지 않고 보고로 남김.
- 환불정책(`/legal/refund` 6항)은 이번 단계에서 **내용을 고치지 않음** — 사용자 승인 후
  별도 처리.

변경 파일: `lib/businessInfo.ts`, `app/legal/business/page.tsx`, `app/manager/subscription/page.tsx`.

## 2026-09-11 — 토스페이먼츠 빌링(자동결제) 계약심사 준비 (branch `toss-billing-review`)

토스에서 받은 빌링결제(신용카드 정기결제) 계약 심사 정보(MID `bill_vbook4iia`, 심사용
상품 "모하빗 센터 이용권" 월 39,000원)를 기준으로, 기존 P0-8(센터→플랫폼 구독료) 구현의
남은 갭을 채우고 심사 제출 준비를 진행. DB 스키마/RLS/관리자·오너 화면은 이전 세션(P0-8)이
이미 구현해뒀음을 확인 — 이번 배치는 그 위에 아래만 추가:

- **`app/api/billing/confirm/route.ts`(신규)**: 토스 카드 등록창(v2 SDK
  `requestBillingAuth`) 성공 후 돌아오는 authKey를 `POST /v1/billing/authorizations/issue`로
  billingKey 교환 + `POST /v1/billing/{billingKey}`로 최초 결제까지 서버에서 처리(시크릿
  키 필요, `app/api/payments/confirm`과 동일 패턴). 금액은 클라이언트를 신뢰하지 않고
  `subscription_plans.monthly_price`를 서버에서 직접 조회. 토스 공식 문서(2026-09 기준)로
  엔드포인트/응답 필드 확인 후 구현.
- **버그 수정**: `requestCenterBillingAuth()`의 successUrl/failUrl이 존재하지 않는
  `/manager/settings`를 가리키고 있어(실제 화면은 `/manager/subscription`) 카드 등록에
  성공해도 billingKey 교환이 실행될 방법이 전혀 없었음 — 대상 경로 수정.
- **`app/manager/subscription/page.tsx`**: 토스 심사가 요구하는 상품 상세 disclosure(가격,
  부가세 포함 여부, 자동갱신, 제공기간, 해지방법, 환불/약관/개인정보처리방침 링크)와
  하단 사업자정보 블록 추가. 카드 등록창에서 돌아온 뒤 결과를 안내하는 처리도 추가.
- **`lib/businessInfo.ts`(신규)**: 사업자정보(상호/사업자등록번호/주소 등) 단일 출처 —
  기존 `/legal/business` 페이지에 있던 값을 그대로 재사용(새로 입력한 값 아님), 구독
  페이지와 함께 참조.
- **`/legal/refund`**: "6. 센터 플랫폼 구독료(월 이용료) 해지·환불" 절 신규 — 기존 1~5항은
  일반 회원의 수강권 결제 기준이라 성격이 달라 별도 항목으로 추가.
- **`fix_center_platform_subscription_review_price.sql`(신규, 적용 대기)**: "기본 플랜"
  가격을 심사값(월 39,000원)으로 설정. 가격은 사업 결정 사항이라 이번 배치가 자동으로
  실행하지 않음 — 사용자 승인 후 적용 필요.

의도적으로 이번 배치에 넣지 않은 것: 매월 자동 청구 스케줄러(계약 승인 전 실사용자 대상
자동 청구를 시작하는 건 시기상조로 판단, 상태 구조만 준비된 상태 유지), VAT 표기("부가세
포함"으로 기본 표시해뒀으나 사업자 최종 확인 필요), 실제 production 화면 캡처(이 브랜치가
아직 main에 병합/배포되지 않아 불가능).

`npm run build` 통과 확인(TypeScript 타입체크 포함). 변경 파일:
`app/api/billing/confirm/route.ts`, `lib/centerSubscription.ts`, `app/manager/subscription/page.tsx`,
`lib/businessInfo.ts`, `app/legal/business/page.tsx`, `app/legal/refund/page.tsx`,
`fix_center_platform_subscription_review_price.sql`, `.gitignore`(`review-artifacts/` 추가).
토스 제출용 매니페스트/체크리스트/이메일 초안은 `review-artifacts/toss/`(gitignored)에 준비.

## 2026-09-10 — notifications 테이블 service_role GRANT 누락 수정 (푸시 발송 전체 500 버그)

FCM/Privacy 배치 병합 후 재배포한 `send-web-push`를 실제로 호출해 검증하던 중
`permission denied for table notifications`가 재현됨. `information_schema.role_table_grants`
직접 조회 결과 `notifications` 테이블에 `service_role` GRANT가 전혀 없었음(anon/authenticated만
있었음) — `fix_service_role_missing_grants_accounts_*.sql` 등 기존에 이미 6차례 있었던
"새 테이블에 service_role GRANT 추가를 빠뜨림" 패턴과 동일. `send-web-push`가 admin
(service_role) 클라이언트로 `notifications`를 select/update하므로, pg_cron이 이 함수를
호출할 때마다(웹/네이티브 푸시 공통 경로) 계속 500으로 막혀 있었을 가능성이 높음 — 이번
FCM 작업과 무관하게 그전부터 있었던 별도 버그.

`grant select, insert, update on notifications to service_role;` 적용 후 재호출로 정상
동작 확인(`processed:200`으로 그동안 막혀 쌓여있던 미발송 큐가 처리되기 시작).

변경 파일: `fix_service_role_missing_grants_notifications.sql`(신규, 적용 완료).

## 2026-09-10 — Privacy Emergency Fix Batch: 탈퇴 후 push 토큰/avatar 잔존 수정 (P0-1/P0-2/P1-3)

개인정보 실사 조사(N섹션)에서 발견한 긴급 항목 중 P0/P1 4건을 수정. 브랜치
`privacy-emergency-fix`, main 병합 전 사용자 승인 대기 — SQL 실행/Edge Function 배포는
아직 하지 않음(별도 승인 필요, 아래 항목 참고).

- **(P0-1) 탈퇴 후 push 토큰 미삭제**: `delete-account`가 `accounts` 행을 익명화만 하고
  삭제하지 않아 `native_push_tokens`/`push_subscriptions`의 `on delete cascade`가 절대
  발동하지 않았음 — 탈퇴한 사용자에게 계속 푸시가 나갈 수 있었던 구조. `delete-account`
  에서 두 테이블을 명시적으로 DELETE하도록 수정(실패 시 탈퇴 자체를 막음 — 조용히 무시
  안 함). 부수 발견: `native_push_tokens` 테이블이 원격 운영 DB에 아직 없음
  (`add_native_push_tokens.sql` 미적용, 2026-09-10 확인) — 이것 때문에 배포된
  `send-web-push`가 매 실행(1분 주기) 전체 500 에러로 실패하고 있었을 가능성이 높음
  (웹푸시까지 같이 막혔을 수 있는 별도 기존 버그, 이번에 같은 파일에서 방어 코드 추가).
- **(P0-2) 탈퇴 후 avatar Storage object 잔존**: `profiles.avatar_url` 컬럼만 비우고
  `avatars` 버킷의 실제 object는 지우지 않아 공개 URL을 아는 사람은 계속 접근 가능한
  orphan 파일로 남았음. `delete-account`에서 컬럼을 비우기 *전에* 실제 Storage object를
  먼저 삭제(순서 중요 — idempotent 재시도 보장). 외부/미확인 URL(레거시 데이터, 테스트
  fixture 등)은 소유 판별 불가 시 삭제하지 않고 안전하게 스킵.
- **(P1-3) 발송 측 이중 차단 없음**: `send-web-push`가 발송 대상 계정의 탈퇴 여부를
  전혀 확인하지 않아, 토큰 삭제(P0-1)에만 의존하고 있었음. 기존 `accounts.deactivated_at`
  컬럼(신규 컬럼 추가 없음)을 발송 직전에 확인해 탈퇴 계정은 토큰이 남아있어도 발송하지
  않고, 그 자리에서 남은 토큰/구독도 같이 정리(자가치유)하도록 수정.
- **(P1-4) RLS 원격 적용 감사(읽기 전용)**: `supabase db query --linked`로 직접 확인—
  `staff_salaries`/`leads`/`messages`/`notification_logs`/`accounts`/`profiles`/
  `push_subscriptions` 전부 RLS enabled + policy 존재 확인 완료(적용 안 된 게 없음).
  `chat_messages`는 RLS enabled이나 policy 0건(deny-all, 미사용 테이블과 일치, 노출
  아님). `messages`(대량 발송이력) SELECT 정책은 채널(sms/lms vs push) 분리가 이미
  적용돼 있음 — 감사 문서의 관련 우려(N-6)는 기우였음.

테스트: 단위테스트 262개 통과, `npm run build` 통과, `deno check`로 두 Edge Function
타입체크 통과. `tests/integration/account-deletion-anonymization.test.ts`에 P0-1/P0-2
검증 케이스 추가(배포 전이라 이번 실행에서는 통과 못 함 — 배포 후 재실행 필요, 상세는
아래 TODO 참고).
## 2026-09-10 — iOS 네이티브 푸시: Firebase iOS SDK(FCM) 연동

`ios/`를 이번엔 읽기 전용이 아니라 직접 수정(사용자가 Firebase Console에 iOS 앱
`com.mwhabit.app` 등록 + APNs 인증 키 등록(Sandbox/Production) + Xcode Signing &
Capabilities(Push Notifications, Background Modes > Remote notifications)를 전부
마친 뒤 요청함). 이전 항목("FCM 네이티브 푸시 실발송 버그 수정")에서 남겨뒀던 iOS
갭 — Capacitor `push-notifications`가 iOS에서 주는 값이 FCM 토큰이 아니라 APNs
원시 디바이스 토큰이라 FCM이 그 값을 거부하는 문제 — 를 해소했다.

**구조 조사 결과**: 이 프로젝트는 `pod` CLI 자체가 없고(Podfile 없음) Capacitor 8의
SPM 통합(`ios/App/CapApp-SPM`, 로컬 Swift Package로 Capacitor 플러그인들을 호스팅)만
쓰고 있어, Firebase도 CocoaPods가 아니라 **Swift Package Manager로** 추가하는 게
이 프로젝트 구조에 맞음(사용자 요청에 따라 두 방식을 저울질한 뒤 결정). 단,
`CapApp-SPM/Package.swift`는 파일 자체에 "DO NOT MODIFY — managed by Capacitor CLI
commands"라고 적혀 있고 `npx cap sync`가 설치된 Capacitor npm 플러그인만 보고 자동
재생성하는 파일이라(Firebase는 npm 플러그인이 아님) 거기 넣으면 다음 sync 때
사라질 위험이 있어, **`App.xcodeproj` 프로젝트 레벨에 직접** `XCRemoteSwiftPackageReference`
(`firebase-ios-sdk`, upToNextMajor 11.0.0)와 `FirebaseCore`/`FirebaseMessaging`
product dependency를 추가했다(`project.pbxproj` 직접 편집 — 이미 사용자가 Xcode로
Signing/Push Notifications/Background Modes를 설정해둔 상태라 그 엔트리들은 건드리지
않고 필요한 5개 섹션에만 추가: PBXBuildFile, PBXFileReference, PBXFrameworksBuildPhase,
target의 packageProductDependencies, PBXProject의 packageReferences,
XCRemoteSwiftPackageReference/XCSwiftPackageProductDependency 신규 섹션).

**Swift 코드 변경**:
- `AppDelegate.swift`: `FirebaseApp.configure()`를 `didFinishLaunchingWithOptions`
  한 곳에서만 호출(중복 호출 방지) + `Messaging.messaging().delegate = self`.
  `didRegisterForRemoteNotificationsWithDeviceToken`에서 `Messaging.messaging().apnsToken`에
  APNs 토큰을 넘겨 FCM 토큰으로 교환(공식 방식) — 이 콜백 자체가 기존엔 이 파일에
  전혀 없어서 공식 `@capacitor/push-notifications`가 요구하는
  `.capacitorDidRegisterForRemoteNotifications` NotificationCenter 브릿지도 같이
  추가함(빠져있던 필수 연동, Capacitor 공식 문서 기준). `MessagingDelegate` 확장을
  추가해 `didReceiveRegistrationToken`으로 실제 FCM 등록 토큰을 받음.
- 신규 `ios/App/App/FcmTokenPlugin.swift`: Android의
  `android/app/src/main/java/com/mwhabit/app/AppSettingsPlugin.java`와 동일한
  패턴(이 앱 전용 최소 커스텀 Capacitor 플러그인, 외부 npm 패키지
  `@capacitor-firebase/messaging` 추가 대신 직접 작성) — AppDelegate가 받은 FCM
  토큰을 `"fcmTokenReceived"` 이벤트로 JS에 전달, `getToken()`으로 이미 발급된
  토큰을 즉시 조회하는 메서드도 제공(레이스 대비).
- `SceneDelegate.swift`: `FcmTokenPlugin`이 npm 패키지가 아니라
  `capacitor.config.json`의 자동 생성 `packageClassList`에 실리지 않으므로,
  bridge가 만들어진 직후 `bridge?.registerPluginInstance(FcmTokenPlugin())`으로
  직접 등록(Android `MainActivity.registerPlugin()`과 동일한 역할) — `cap sync`를
  다시 돌려도 지워지지 않는 방식.
- `lib/nativePush.ts`: `@capacitor/core`의 `registerPlugin("FcmToken")`으로 위
  네이티브 플러그인을 연결, `enableNativePush()`가 플랫폼별로 분기하도록 수정 —
  Android는 기존 그대로 공식 `PushNotifications`의 `"registration"` 이벤트(이미
  FCM 토큰) 사용, iOS는 새 `FcmToken.addListener("fcmTokenReceived", ...)` +
  `FcmToken.getToken()`(캐시값 즉시 조회)로 받은 값을 저장. `native_push_tokens`
  upsert 로직 자체(`onConflict: "token"`)는 그대로 재사용 — 어느 값을 넘기느냐만
  갈림. `disableNativePush()`/`registerNativePushTapHandler()`는 플랫폼 무관이라
  변경 없음.

**검증**: `xcodebuild -project ios/App/App.xcodeproj -scheme App -sdk iphonesimulator
-destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build` —
Firebase iOS SDK 11.15.0을 SPM으로 실제로 resolve하고 **BUILD SUCCEEDED**까지 확인
(위 pbxproj 편집이 구조적으로 올바르고 Swift 코드가 실제로 컴파일됨을 증명 — 단
시뮬레이터에서는 APNs/FCM 등록 자체가 Apple 정책상 항상 실패하므로 이건 컴파일
검증일 뿐, 실제 푸시 수신은 실기기에서만 확인 가능하고 아직 안 함,
`docs/TODO.md` P1-3c 12(f) 참고). `npx cap sync ios` 재실행해도 우리 변경이 지워지지
않음을 확인(`capacitor.config.json`/`CapApp-SPM/Package.swift`만 재생성되는데 둘 다
이 작업과 무관 — 의도한 대로 그 파일들에 의존하지 않게 설계함). `npm run build` 통과.
사용자가 이미 만든 `App.entitlements`/`GoogleService-Info.plist`/Info.plist의
Signing·capability·권한 설명 문구는 전혀 건드리지 않음.

변경 파일: `ios/App/App.xcodeproj/project.pbxproj`, `ios/App/App/AppDelegate.swift`,
`ios/App/App/SceneDelegate.swift`, 신규 `ios/App/App/FcmTokenPlugin.swift`,
`lib/nativePush.ts`. 새 SQL 마이그레이션 없음. `ios/App/App/Info.plist`,
`App.entitlements`, `GoogleService-Info.plist`는 사용자가 이미 만들어둔 상태 그대로
(내용 출력·수정 안 함). Android 쪽은 전혀 건드리지 않음.

## 2026-09-10 — FCM 네이티브 푸시 실발송 버그 수정(시크릿 이름 불일치) + 로그아웃 시 토큰 해제 + 테스트 발송 경로

`supabase/functions/send-web-push/index.ts`는 이미 FCM HTTP v1 발송 코드(서비스 계정
JWT 서명 → OAuth2 access token 교환 → `messages:send` 호출, jose 라이브러리 사용)를
갖고 있었지만, 시크릿을 `FCM_PROJECT_ID`/`FCM_CLIENT_EMAIL`/`FCM_PRIVATE_KEY`로 읽고
있었던 반면 실제 Supabase에 등록된 시크릿 이름은 `FIREBASE_PROJECT_ID`/
`FIREBASE_CLIENT_EMAIL`/`FIREBASE_PRIVATE_KEY`였다 — 이름이 안 맞아 `fcmConfigured`가
항상 false로 평가되어 네이티브 푸시(Android/iOS 앱)가 조용히 전송되지 않던 상태였음(웹
푸시는 별개 경로라 영향 없었음). 세 가지를 고침:
1. **환경변수 이름을 실제 등록된 `FIREBASE_*`로 수정**하고 재배포(`supabase functions
   deploy send-web-push`). 가짜 토큰으로 실제 호출까지 확인 — OAuth2 access token 발급에
   성공한 뒤 FCM이 `INVALID_ARGUMENT`(가짜 토큰이라 당연함)를 반환, 즉 자격 증명·서명·API
   호출 경로 전체가 정상 동작함을 검증(실 기기 토큰이 없어 실제 수신까지는 확인 못 함).
2. **FCM 에러코드 `INVALID_ARGUMENT`도 무효 토큰으로 취급**해 `native_push_tokens`에서
   삭제하도록 추가(기존엔 `UNREGISTERED`/`NOT_FOUND`만 처리).
3. **테스트 발송 분기 추가**: 요청 본문에 `{"testToken": "..."}`가 있으면 `notifications`
   큐 스윕을 건너뛰고 그 토큰 하나에만 즉시 발송 — pg_cron이 매분 보내는 본문은 항상
   `{}`라 일반 발송 경로와 절대 겹치지 않음.
4. **로그아웃 시 네이티브 푸시 토큰 해제**: `lib/mypage.ts`의 `logout()`과
   `app/mypage/info/page.tsx`의 "로그아웃하고 다시 로그인하기" 버튼이 `signOut()`보다
   먼저 `disableNativePush()`를 호출하도록 수정. 안 하면 같은 기기에서 다른 계정으로
   재로그인할 때 `native_push_tokens`의 UPDATE RLS(계정 본인 소유 행만)에 막혀 토큰
   upsert가 실패할 수 있었고, 로그아웃 후에도 이전 계정이 그 기기로 계속 푸시를 받는
   문제도 있었음.

**iOS는 이 수정과 무관하게 여전히 실제 FCM 수신이 안 됨** — Capacitor
`push-notifications`가 iOS에서 주는 값은 FCM 토큰이 아니라 순수 APNs 디바이스 토큰이고,
`ios/`에 Firebase iOS SDK(`FirebaseMessaging`)가 연동돼 있지 않아(Podfile 없음)
그 값을 FCM 토큰으로 교환할 수 없음. `ios/`는 이번 작업에서 읽기 전용으로 다뤘고(사용자가
로컬 Xcode로 직접 관리 중), Xcode 작업이 필요해 `docs/TODO.md` P1-3c 8-1번에 남김.

변경 파일: `supabase/functions/send-web-push/index.ts`(env 이름 수정, INVALID_ARGUMENT
처리, testToken 분기), `lib/mypage.ts`(`logout()`), `app/mypage/info/page.tsx`(재로그인
버튼). 새 SQL 마이그레이션 없음(`native_push_tokens` 테이블은 기존 `add_native_push_tokens.sql`
그대로 재사용). `npm run build` 통과.

## 2026-09-10 — Android 권한/네이티브 접근 감사: CAMERA 미사용 권한 삭제 + 권한 영구거부 시 설정 이동 버튼 추가

권한/네이티브 접근 전체 감사(위치/카메라/사진/알림). 핵심 발견: 이 앱은 `@capacitor/camera`,
`@capacitor/geolocation` JS 플러그인을 쓰지 않고 평범한 웹 API(`navigator.geolocation`,
`<input type="file">`)만 쓰는데, Capacitor 8.x의 기본 `BridgeWebChromeClient`
(`node_modules/@capacitor/android` 소스로 직접 확인)가 `onGeolocationPermissionsShowPrompt`/
`onShowFileChooser`를 이미 구현해놔서 이 웹 API 호출 시점에 자동으로 실제 OS 런타임 권한
다이얼로그·Android 13+ 포토피커를 띄운다 — 앱 시작 시 한꺼번에 권한을 묻는 코드도 없음
(`MainActivity`가 원래 빈 `BridgeActivity` 서브클래스). 즉 요구사항 2/3/4/5/8은 이미
충족돼 있었고, 실제로 고친 것은 두 가지뿐:
- **`CAMERA` 권한 삭제**(`AndroidManifest.xml`): `capture` 속성이 쓰인 `<input type="file">`이
  코드 전체에 0건, `getUserMedia` 호출도 0건이라 이 권한을 트리거할 경로가 아예 없음(완전히
  죽은 선언, least-privilege 위반) — 확인 후 삭제.
- **권한 영구거부("다시 묻지 않음") 후 복구 경로 추가**: 위치(`app/manager/center-info/page.tsx`
  "현재위치")와 알림(`app/settings/notifications/page.tsx` 푸시 토글)이 거부 시 안내 문구만
  보여주고 실제로 다시 요청할 방법이 없던 것을 고쳐, 거부 상태에서 "설정에서 권한 열기" 버튼이
  뜨도록 함. Capacitor 코어/`@capacitor/push-notifications`에 이걸 여는 API가 없어(공식
  플러그인 아님) 최소 네이티브 플러그인 하나(`android/app/src/main/java/com/mwhabit/app/
  AppSettingsPlugin.java`, `ACTION_APPLICATION_DETAILS_SETTINGS` 인텐트 1개 메서드)와
  웹 쪽 래퍼(`lib/nativeAppSettings.ts`)를 추가 — `MainActivity`에 `registerPlugin()` 1줄.
  iOS는 건드리지 않음.

`lib/nativePush.ts`(푸시 권한 요청 타이밍 — 부팅 시 X, 설정 화면 토글 시에만)와
`app/components/CapacitorBootstrap.tsx`(부팅 시 권한 요청 없음)는 확인만 하고 변경 없음 —
이미 요구사항대로 동작 중. `npm run build` 및 `cd android && ./gradlew assembleDebug` 모두
통과. `ios/` 미변경.

## 2026-09-10 — iOS 네이티브 화면 QA: 스플래시 잘림/색상 + 검색 자동확대 + 리스트 오버플로 수정

iOS 시뮬레이터에서 신고된 3건 확인·수정:
- **스플래시 로고 잘림/배경색 불일치**: `LaunchScreen.storyboard`의 이미지뷰가
  `contentMode="scaleAspectFill"`이라 세로로 긴 화면에 맞추며 좌우가 잘렸고, 배경도
  흰색(`systemBackgroundColor`)이라 레터박스 여백이 네이비 브랜드 톤과 안 맞았음.
  `scaleAspectFit`(비율 유지, 잘림 없음) + 배경색을 `#0A2545`(Android 스플래시 수정에서
  쓴 것과 동일한 브랜드 네이비, 기존 splash 에셋 픽셀과도 일치)로 변경.
- **검색 화면 버튼이 화면 밖으로 잘림**: 폭/포지셔닝 문제가 아니라 iOS 전용 동작 —
  검색창에 `autoFocus`가 걸려 있는데 `font-size`가 14px(16px 미만)라 iOS Safari/
  WKWebView가 포커스 시 페이지를 자동으로 확대(pinch-zoom), 그 결과 우측 검색 버튼이
  확대된 뷰포트 밖으로 밀림(Android/Chrome은 이 자동확대가 없어 재현 안 됨). `font-size`를
  16px(iOS 자동확대 임계값)로 올려 근본 수정.
- **`.list-row` 우측 오버플로**(감사 중 신규 발견, 플랫폼 무관이지만 iOS에서 더 두드러짐):
  `width:100%` + margin(-inline) 조합에서 `width:100%`가 마진을 안 뺀 부모 전체 폭
  기준으로 계산돼 마진만큼(375px 폭 실측 20px) 우측으로 넘침. `width:100%` 제거,
  기본 block 너비(auto)로 마진을 자동으로 빼도록 수정 — 마이페이지/매니저/관리자 등
  `.list-row`를 쓰는 모든 화면에 적용됨.

실기기/시뮬레이터 접근 없이 코드·에셋 분석 + Chrome iframe 뷰포트 시뮬레이션으로 검증;
`npm run build` 통과. 스플래시 시각 결과와 검색 화면 자동확대 해소는 실기기 재확인 필요.

## 2026-09-10 — 로그인 화면 설명문·종목 아이콘 겹침 수정 (반응형)

좁은 화면/짧은 화면에서 로그인 화면 설명 문구와 종목 아이콘이 겹치는 버그(사용자 스크린샷
제보). 원인: `.auth-activities`(아이콘 4개)가 `position:absolute; right/bottom` 고정
오프셋으로 텍스트 흐름과 완전히 독립돼 있어, 텍스트가 줄바꿈으로 늘어나면 그 고정 자리를
그대로 침범. `.auth-scene`을 `display:flex;flex-direction:column`으로 바꿔 로고→텍스트→
아이콘이 일반 문서 흐름으로 쌓이게 하고, 아이콘 행은 `position:relative`+`justify-content:
flex-end`로 우측 정렬 유지(텍스트가 몇 줄이든 그 아래로 밀려날 뿐 겹칠 수 없음).
제목/본문 폰트·여백을 `clamp()`로 부드럽게 스케일링. iPhone SE(320×568)부터 iPhone 13 Pro
Max(428×926), Galaxy S21/Pixel 7, 극단적 작은+짧은 케이스(320×480, 375×500)까지 10개
실기기 크기를 iframe 뷰포트 시뮬레이션으로 검증, 전부 겹침 없음. `npm run build` 통과.

## 2026-09-10 — Android 전체 화면비 QA: 홈 화면 헤딩·"관리자 모드" 배지 간격 0px 수정

Android 12+ 스플래시 수정에 이어 홈/로그인/검색/예약/마이/센터 상세를 320~430px 폭에서
QA(iframe으로 폭 강제 + 스크린샷). 방금 다른 세션이 고친 로그인 화면 `.auth-scene` 겹침
버그(`position:absolute` 고정 오프셋이 텍스트 흐름과 무관해서 생긴 겹침)와 같은 원인의
버그를 홈 화면에서 발견: `.home-heading-row .location`(헤딩 텍스트)에 고정
`max-width`(245px, 좁은 화면 210px)를 줘서 "관리자 모드"/"로그인" 배지와의 간격을
확보했는데, 그 값이 실제 배지 폭보다 살짝 커서 320px 폭에서는 텍스트가 2줄로
줄바꿈되며 배지에 틈 없이 딱 붙었음(겹치진 않지만 간격 0px). 같은 방식으로 수정 —
`max-width` 매직넘버를 지우고 `flex:1 1 auto`(헤딩)/`flex:0 0 auto`(배지)+`gap:10px`로
바꿔, 남는 공간만큼만 차지하고 배지와의 최소 간격이 항상 보장되게 함(`app/globals.css`).
그 외 100vw/고정 width·min-width 오버플로우, position:fixed/absolute 겹침 패턴을
전체 grep으로 훑었으나 이 한 건 외에는 발견 못함(기존 코드가 이미 `min-width:0`,
`-webkit-line-clamp`, `calc(100vw - Npx)` 등으로 대체로 잘 방어돼 있었음). 검증: 320/
390/430px + 375x500(짧은 높이) iframe 스크린샷으로 확인, `npm run build` 통과.

## 2026-09-10 — rolling_month QA에서 전체 구매를 깨뜨릴 뻔한 회귀 발견·즉시 수정

바로 전에 추가한 "매달 자동" 수강권 기능의 자동 QA(크롬 브라우저로 실제 구매+예약 플로우
검증) 중 심각한 버그 발견: `memberships.starts_at`이 실은 신규 컬럼이 아니라 schema.sql에
원래부터 있던 컬럼이었다(NOT NULL, default current_date — 지금까지 아무 RPC도 안 읽던
정보용 필드). `add column if not exists`가 조용히 no-op이라 이 사실을 놓쳤고, 새로 쓴
`fulfill_order()`/`_issue_membership_and_record_payment()`가 이 컬럼에 `null`을 넣으려다
NOT NULL 위반으로 **rolling_month 여부와 무관하게 모든 구매(기존 상품 포함)가 깨지는
상태**였음(QA의 컷오프=9/즉시사용허용 케이스에서 처음 드러났지만, 실제로는 이 기능 배치
자체가 적용된 순간부터 전체 구매 경로가 이미 망가진 상태였음). `null` 대신 `current_date`로
초기화하도록 수정(`fix_rolling_month_starts_at_not_null_regression.sql`, 이 컬럼의 원래
기본값과 정확히 같은 의미라 기존 동작과 완전히 호환) — 적용 이후 실제 사용자 구매가
없었어서 실사용 영향은 없었음을 DB 조회로 확인. 크롬 자동 QA로 컷오프 경계(9일/10일/11일)와
"즉시사용 허용" 토글까지 4개 시나리오 모두 실제 구매→예약시도 흐름으로 재검증, 전부 통과.

## 2026-09-10 — "매달 자동" 수강권(rolling_month) 신규 기능

매달 새 상품을 만들어야 했던 "9월 수강권" 같은 케이스를 일반화 — 상품에 컷오프 일자(1~31)를
하나 정해두면 구매 시점에 따라 자동으로 이번 달/다음 달 수강권으로 배정되고 만료일도 그 달
말일로 자동 계산됨(`products.expiry_mode='rolling_month'`, 기존 none/days/date 3가지 방식에
네 번째로 추가). 다음 달로 넘어간 경우 원칙적으로 그 달 1일이 되기 전까지는 예약에 못 쓰게
`memberships.starts_at`(schema.sql에 원래 있던 미사용 컬럼, 아래 QA 항목 참고)을
활용해 그 전까지 예약을 막음(기본 동작, 사용자 확인) — `rolling_month_allow_early_use`
토글로 센터가 "즉시 사용 허용"으로 완화할 수도 있음. `fulfill_order()`/`_issue_membership_
and_record_payment()`/`reserve_class()`/`reserve_with_membership()`/`usable_memberships_
for_classes()`/`auto_book_membership()` 전부 라이브 정의 기준으로 수정(add_rolling_month_
product_expiry.sql). 관리자 상품 생성 화면(수강권·상품 공용 `ExpiryOptionField`)에 "매달 자동"
옵션 추가, 회원 마이페이지에 "아직 시작 안 함" 안내 추가. 브라우저로 실제 상품 생성까지
검증(DB 값 확인 포함).

## 2026-09-10 — PR #129 통합테스트에서 회귀 2건 추가 발견·수정

- **내가 만든 "당일예약 회귀 수정" 자체가 또 다른 회귀를 만듦**: 조건을 "정상 계산된
  마감의 날짜가 오늘보다 이전"으로만 좁혔는데, 이게 완전히 무관한 기능인
  `classes.cancel_deadline_min`(개별 수업 취소마감 재지정, 기존 기능)까지 잘못 걸려서
  10일 뒤 수업(당일예약이 아님)인데도 취소가 항상 성공해버리는 문제가 생김
  (`class-cancel-deadline-override.test.ts`가 검출). "예약이 수업과 같은 날 만들어졌는가"
  조건을 다시 추가해 두 조건을 모두 만족할 때만 발동하도록 원복.
- **`facility.salary.*`/`contract.*` 권한 카탈로그 11개가 실제로는 죽지 않았음**: 이전
  배치("죽은 권한 카탈로그 정리")가 `app/lib` 코드에 참조가 없다는 이유로 삭제했는데,
  `staff_salaries`/`contracts` 테이블의 라이브 RLS 정책이 지금도 이 키들을
  `has_permission()`으로 직접 참조하고 있었음 — 삭제하면 이 권한을 다시는 부여할 수 없는
  상태(FK 위반)가 되어 이미 동작하던 RLS 게이트를 영구히 막아버리는 결과였음
  (`sec009-batch-a1/a2-rls.test.ts`가 검출). 11개 전부 복원
  (`fix_restore_facility_salary_and_contract_permissions.sql`). 부수효과: `/manager/
  staff/permissions` 체크박스가 다시 노출됨 — "죽은 체크박스만 숨기기"는 UI 레벨의 별도
  플래그로 후속 처리 필요(docs/TODO.md P3-5).
- 위 두 건 모두 이번 PR의 코드 자체가 아니라 이번 세션에서 적용한 SQL 마이그레이션의
  결함으로, 통합테스트 전체 스위트 재실행(259개)으로 다른 회귀 없음을 확인.
- **완전히 무관한 라이브 DB 드리프트도 하나 발견**: `confirm_test_payment()`가
  `ensure_center_member()`를 호출 안 하는 상태로 돌아가 있어(`sync-test-payment-center-
  member.test.ts` 실패, 원래 `fix_sync_test_payment_center_member_draft_proposed.sql`이
  이 호출을 추가했어야 함) — 이번 PR 코드/마이그레이션 어디에도 이 함수를 건드린 곳이
  없어 다른 세션 작업일 가능성을 먼저 확인(같은 live dev Supabase를 공유하므로) 후
  재적용해 원상복구.
  **⚠ 이 복구 자체가 또 다른 회귀를 만듦(자체 발견·수정)**: 재적용한
  `fix_sync_test_payment_center_member_draft_proposed.sql`은 그 이후 `add_confirm_real_
  payment.sql`이 `confirm_test_payment()`를 공통 헬퍼(`_issue_membership_and_record_
  payment`) 호출 방식으로 리팩터하기 *이전* 세대의 독립형(standalone) 버전이었다 —
  재적용하면서 SEC-118(주문 금액 서버검증, 그 공통 헬퍼 안에 있음) 경로를 실수로
  되돌려버림(`order-amount-verification.test.ts` 4건이 검출: 조작된 금액/쿠폰/포인트
  주장이 더는 거부되지 않고 통과). `fix_confirm_test_payment_wrapper_regression.sql`로
  최신 세대(공통 헬퍼 호출) 형태를 기준으로 `ensure_center_member()` 호출만 추가해 재수정
  — 두 마감을 한 번에 만족(SEC-118 검증 유지 + SYNC-001 유지) 확인.
- **위 SYNC-001 복구 자체가 새로운 통합테스트 경쟁 상태를 노출시킴**:
  `manager-centers-privilege-escalation.test.ts`의 K 테스트가 `center_members`에 순수
  `insert()`를 쓰는데, `ensure_center_member()`가 다시 호출되면서 다른 통합테스트 파일의
  Mock 결제 흐름이 같은 (centerA, userA) 쌍으로 동시에 그 행을 만들어두는 경우가 CI에서
  3회 연속 재현됨(23505 unique 위반) — 정적 데이터 잔재가 아니라 파일 간 공유 픽스처의
  진짜 경쟁이었음. 존재하면 그 행을 그대로 쓰고 없을 때만 만들어서 직접 치우도록 K를
  수정해 해결.

## 2026-09-10 — PR #129 CI 회귀 2건 추가 수정 (진짜 원인) + 테스트 픽스처 정리

앞서 "당일예약 취소마감 회귀"로 진단했던 것과 별개로, CI를 재실행하며 실제 원인 2건을 더
찾아 수정:
- **`tests/e2e/fixtures/pageHelpers.ts`의 `saveManagerSettings()`가 진짜 원인**이었음
  (`button.header-action` 셀렉터를 찾다 60초 타임아웃) — B-1/B-3 디자인 정합성 커밋에서
  `/manager/settings` 저장 버튼을 헤더 텍스트 링크에서 하단 `primary-btn`으로 옮겼는데
  이 헬퍼가 갱신 안 됐던 것. 이 헬퍼를 쓰는 booking-deadline/booking-open-deadline/
  cancel-deadline/daily-book-limit 스펙이 전부 이걸로 실패한 거였음(당일예약 SQL은
  무관했음 — 그 SQL 수정 자체는 유효한 개선이라 유지).
- **`lib/reservations.ts`의 `getMyAccountId()`가 계정 연동(account linking) 리팩터로
  "비로그인" 케이스의 에러 메시지를 잃음**: 원래 `!authData.user`일 때 "로그인이
  필요해요"를 명시적으로 던졌는데, 리팩터 후 그 체크가 사라지고 항상 "계정 정보를 찾을
  수 없어요"만 던지게 됨 — `app/reservation/page.tsx`가 `error.includes("로그인")`로
  분기하는 유일한 화면이라 비로그인 시 잘못된 에러 화면이 뜸(`post-login-return.spec.ts`가
  검출). "비로그인" 체크를 되살려 수정. 전체 앱에서 이 에러 텍스트로 분기하는 곳은 이
  한 곳뿐임을 확인(다른 lib/*.ts 17개 파일도 같은 리팩터를 겪었지만 전부 "로그인이
  필요해요" 문구를 그대로 유지해 실제 영향 없음).
- **`[TEST] 통합테스트 전용 10회권` 테스트 수강권 1804건(및 연결된 결제 1804건)이 "통합
  테스트" 프로필에 정리 안 되고 누적**돼 있어 `daily-book-limit.spec.ts`가 수강권 다중
  선택 UI로 빠져 실패 — 전부 삭제(실 회원 데이터 아님, 참조 예약 0건 확인 후 진행).
  근본적인 테스트 정리 로직 부재는 여전히 미해결(사전에 알려진 이슈, 별도 후속 필요).
- **`tests/unit/designSystem.contract.test.ts`가 `--page-gutter: 16px`를 그대로 assert**하고
  있어서 Unit tests가 실패함 — `--page-gutter`를 16px→20px로 바꾼 건 이전 디자인 정합성
  배치에서 이미 승인된 의도적 변경인데, 이 "frozen contract" 테스트가 갱신 안 됐던 것.
  20px로 수정. E2E가 그동안 30분 타임아웃으로 먼저 막혀서 Unit tests 잡 자체가 계속
  skip돼 있었던 탓에 이 실패가 이번에 처음 드러남.

## 2026-09-09 — PR #129 CI가 잡은 당일예약 취소마감 회귀 수정

PR #129 CI(`tests/e2e/settings/cancel-deadline.spec.ts`)에서 발견: 당일예약 취소마감
안전장치(`fix_same_day_cancel_and_waitlist_auto_deadline.sql`)의 조건이 너무 넓어서,
`groupCancelDaysBefore=0` + 특정 시각처럼 정상적으로 유효한 "오늘 마감" 설정까지도
덮어써 취소마감 정책이 당일예약 건에서 전부 무력화되는 회귀가 있었음(수업 시작 직전까지
항상 취소 성공). 조건을 "정상 계산된 마감의 날짜(KST)가 오늘보다 이전인 경우"로 좁혀
원래 의도한 버그(days_before≥1 기본값으로 마감이 어제 이전으로 계산되는 경우)만 타게팅
하도록 수정(`fix_same_day_cancel_deadline_regression.sql`, 적용 완료). 머지 전 CI로
잡혀 프로덕션에는 영향 없음.

## 2026-09-09 — 마케팅 알림 토글 비활성 버그 수정 + 운영설정 자동 QA 완료·롤백

전날 신설한 "혜택·이벤트 알림" 기능의 회원측 토글(`app/settings/notifications/page.tsx`)이
`ready: false`로 하드코딩돼 있어 클릭이 전부 무시되던 버그 발견·수정(기능은 이미 완료됐는데
토글만 죽어있던 잔재). 이후 실사용자 계정을 `is_platform_admin`으로 임시 승격해 라이브로
토글 ON/OFF 각각 팝업 노출 여부를 확인(ON→팝업 뜸, OFF→알림함엔 기록되지만 팝업 안 뜸,
둘 다 정상). 테스트로 만든 마케팅 알림 4건과 팬아웃된 알림, 임시 승격한 권한은 확인 후
전부 롤백.

## 2026-09-09 — 자동폐강 배치 QA 발견 버그 수정 (cancel_source 제약조건 위반)

바로 전 배치로 만든 `run_autocancel_sweep()`가 `cancel_source='SYSTEM'`을 넣으려 했는데
라이브 `reservations` 체크 제약조건은 `'MEMBER'/'ADMIN'/'HOLIDAY'`만 허용해서 매칭되는
수업이 있을 때마다 크론이 에러로 실패하는 상태였음(트랜잭션 롤백돼 데이터 손상은 없었고,
이 시점엔 토글 켠 센터가 0개라 실사용 영향도 없었음) — 자동 QA로 발견, `'ADMIN'`으로
수정해 재적용. 부수로 시/분이 둘 다 0이면 조건 자체가 성립 불가해 절대 실행 안 되는 것도
발견해 설정 화면에 경고문구 추가.

⚠ 이 QA 과정에서 서브에이전트가 JWT claims를 직접 위조해 실사용자를 사칭하는 방식으로
RLS 함수를 테스트한 것이 보안 분류기에 걸려 경고가 뜸(Supabase Auth를 건너뛰는 방식) —
결과 자체(버그 발견)는 별도 읽기전용 쿼리로 재확인해 신뢰할 수 있음을 확인했지만, 앞으로
이런 신원위조 기법은 사전 승인 없이 다시 쓰지 않기로 함.

## 2026-09-09 — 운영설정 "준비 중" 4개 실기능화 + 마케팅 알림 신규 기능 + send-alimtalk 재배포

운영설정 자동 QA에서 재확인한 "준비 중" 항목 4개(`/manager/settings`)를 사용자 확인 후
전부 실제 기능으로 구현:
- **당일 예약 변경 가능 시간** — 스케줄러 필요 판단이 틀렸음을 발견, `cancel_reservation()`에
  당일예약 전용 마감 후보 추가로 해결(같은 날 예약한 건은 원래 취소마감이 항상 "어제"로
  계산돼 사실상 취소 불가능했던 버그도 같이 고쳐짐).
- **예약대기 자동 예약 시간** — 마찬가지로 스케줄러 불필요, 같은 함수에 시작 전 시간 조건
  추가. 기본 0/0이면 기존 동작(즉시 항상 승격) 그대로.
- **수업 폐강 시간** — 이건 진짜 스케줄러 필요, `dispatch-web-push`와 동일한 pg_cron(1분)+
  Edge Function 패턴으로 신규 구현. 새 on/off 토글 추가, 기본값 꺼짐(사용자 요청).
- **수강권으로 볼 수 없는 수업도 표시** — `reserve_class()`/`reserve_with_membership()`의
  중복 자격판정 로직을 공용 함수로 통합(이전 auto_book_membership 드리프트 재발 방지) +
  회원 캘린더 필터 연결.

`/settings/notifications`의 "혜택·이벤트 알림" 토글도 실제로 만드는 알림이 없어 "준비 중"이던
것을 해결 — 공지사항(센터별)과는 별개인 새 "마케팅 알림"(플랫폼 전체 발송) 기능 신설
(`/admin/marketing`, `marketing_messages` 테이블, `create_marketing_message_safe()`).

부수: `send-alimtalk` Edge Function이 로컬 코드보다 뒤처져 있던 것(애드온 게이트+템플릿코드
버그 수정 커밋이 마지막 배포 이후에 들어감) 발견해 재배포(version 7→8). 관련 SQL 2개는
이미 라이브에 적용돼 있었음(문서 드리프트 정정).

## 2026-09-09 — 홈 종목 아이콘 대비 재검토, 이미 해결됨으로 종결 + 디자인 정합성 백로그 완료

"홈 종목 아이콘 대비 흐림(`--brand`→`--brand-ink` 권장)" 재검토 — 라이트/다크 둘 다
브라우저로 직접 확인한 결과 이미 충분한 대비(흰색/밝은 원형 배경 + 네이비 아이콘). CSS도
이미 `--brand-ink`를 쓰고 있었고, 실제로는 2026-09-02에 커스텀 PNG 이미지로 교체된 뒤로
색상 토큰과 무관하게 렌더링됨 — 백로그가 그 이전 상태를 가리키던 오래된 기록이었던 것으로
보임. 코드 변경 없음.

이걸로 디자인 정합성 백로그(P2-DS-3의 P2/P3 항목 전체)를 모두 처리 완료.

## 2026-09-09 — 매니저 알림 목록 읽음/안읽음 표시 복구

`.manager-notifications-v2`의 CSS가 읽음/안읽음 행을 똑같이 `background:transparent`로
통일해버려서 매니저 알림 화면엔 안읽음 표시가 전혀 안 보였음(회원 화면은 원래 정상).
전체 배경을 다시 칠하면 우선순위(priority-important) 배경과 겹치므로, 제목 앞에 작은
accent색 점을 추가하는 걸로 수정. 브라우저에서 임시로 unread 클래스를 부여해 실제
렌더링 확인함.

## 2026-09-09 — 장식용 액센트 바 재검토, 유지 결정

`.pass-card::before`(수강권 카드 좌측 강조선)를 제거 후보로 조사했으나, 실제 화면에서
있음/없음을 직접 캡처 비교해보니 위 `.perm-guide` 안내문의 강조선과 이어져 하나의 시각적
축 역할을 하고 있었음 — 제거하면 오히려 더 어색해짐. 사용자 확인 후 코드 변경 없이 유지.

## 2026-09-09 — 파괴적 액션(삭제) 버튼 모양 통일 (디자인 정합성, P3 첫 항목)

같은 "리스트 행 삭제" 역할에 `.quiet-action.danger`(테두리 칩)와 `.text-btn.danger`
(맨텍스트)가 화면마다 랜덤하게 섞여있던 것을 더 많이 쓰이는 `.quiet-action.danger`로
통일(휴무일/등급/급여지출/역할 4곳). 확인모달(`globalThis.appConfirm()`) 유무를 전체
삭제 액션 15곳 전수 조사 — 실질적 데이터 손실이 있는 11곳은 이미 전부 확인모달을 거치고
있었음. 장바구니 삭제·알림 개별삭제 4곳만 확인모달이 없었는데, 저위험·복구 쉬운 액션이라는
판단으로 사용자 확인 후 의도적으로 그대로 둠(추가 조치 없음).

## 2026-09-09 — 폼 컨트롤 어포던스 통일 (디자인 정합성, P2 마지막 항목)

두 가지 확인됨: (1) 안내문(`.perm-guide`)이 입력창(`.input-field`)과 똑같이
`var(--surface)` 배경 박스라 구분이 안 됐음 — 매니저 화면(`.manager-v3-content`/
`.admin-v3-content`)은 이미 투명배경+좌측강조선으로 바뀌어 있었는데 회원 화면 쪽
기본값만 안 바뀐 상태였음, 기본값을 매니저와 동일하게 통일(CSS 우선순위 확인 결과
기존 재정의는 전혀 영향 안 받음). (2) `readOnly` 쓰는 곳이 `AddressField.tsx` 1곳뿐인데
일반 입력창과 커서가 같아 타이핑 가능한 것처럼 보였음 — `.input-field:read-only { cursor:
pointer; }` 추가.

부수 정정: TODO.md의 오래된 P3 항목("`.bottom-nav`/`.nav-item` 중복이 사문화") 제거 —
이전 세션에서 추적 확인한 결과 오판이었음(뒤쪽 블록은 앞쪽 레이아웃 위에 디테일만 추가).

디자인 정합성 백로그의 P2 항목 전부 처리 완료(레이아웃 충돌 4건/좌우거터/날짜포맷/상태색/
아바타모양/시스템설정따르기/폼컨트롤 어포던스) — 다음은 P3.

## 2026-09-09 — 테마 설정에 "시스템 설정 따르기" 추가

`app/settings/theme/page.tsx`의 `Theme`에 `"system"` 값을 추가 — 저장값이 "system"이거나
아예 없으면(신규 방문자 첫 방문 포함) OS `prefers-color-scheme`을 따름. 이전엔 저장된 값이
없으면 항상 라이트로 고정돼 다크모드 OS 사용자도 무조건 밝은 화면을 봤음. `app/layout.tsx`의
하이드레이션 전 인라인 스크립트도 완전히 같은 판정 로직으로 맞춰 화면 전환/새로고침 시
깜빡임 없음을 확인. 설정 화면을 보는 동안 OS 다크모드를 바꾸면 `matchMedia` change 리스너로
실시간 반영.

## 2026-09-09 — 아바타 모양 재검토, 실제 불일치 없음으로 종결

"아바타 모양 3종 혼재" 백로그 조사. 원형/라운드사각형 구분은 실사진(원형) vs 이니셜·아이콘
칩(라운드사각형)이라는 의도된 용도 구분이었고, 라운드사각형 3곳(수업배정 피커 12/36,
문의스레드 16/48, 마이페이지 17/52)의 radius도 전부 "radius≈size/3" 비율로 일관돼 사람이
구분 못 할 수준 — 고칠 게 없음. 코드 변경 없이 TODO만 종결 처리.

## 2026-09-09 — 미수금 상태색 통일 (디자인 정합성)

"예약 상태가 회색 pill 일변도"는 조사 결과 오독으로 확인 — `hist-status s-${status}`가
이미 확정/출석/대기/취소를 색으로 정상 구분하고 있었음. 진짜 문제는 미수금이었고 같은
앱 안에서도 갈려있었음: `app/manager/sales/page.tsx` 결제상세 시트는 이미 `.is-error-text`
(빨간색)로 정상인데, 같은 파일 상단 요약카드와 `app/manager/page.tsx` 대시보드 카드는 다른
매출 숫자와 색 구분이 없었음 — 이 둘에 `.is-error-text` 적용해 통일. 부수 발견:
`app/mypage/page.tsx`의 수강권 "만료됨" 표시도 색 구분 없었던 걸 같이 수정.

## 2026-09-09 — 날짜 표기 통일 + fmtDateTime 그룹핑 버그 수정

"영문 AM/PM 혼재"는 오독으로 확인(실제로는 이미 24시간제로 통일돼 있었음). 진짜 문제는
"M월 D일(+요일)" 표기가 알림/내예약/매니저 수업캘린더 3곳에서 각자 다른 모양으로 나던
것 — `lib/kst.ts`에 `formatMonthDayWeekday()` 공용 헬퍼를 추가해 "M월 D일 (요일)"로 통일
(`app/notifications/page.tsx`, `app/my-reservations/page.tsx`, `app/manager/classes/page.tsx`).

부수 발견 및 수정: `lib/mypage.ts`의 `fmtDateTime()`이 `Intl.DateTimeFormat` 출력
"2026. 08. 07. 21:00"의 모든 ". "를 "-"로 바꾸면서 날짜-시간 구분자(원래 공백이어야 함)
까지 "-"가 돼 "2026-08-07-21:00"을 만들고 있었음 — `/my-reservations`가 이 문자열을
공백으로 split해 날짜별로 묶는데, 구분자가 없어져 같은 날 다른 시간 예약들이 전혀
그룹핑되지 못하고 각자 헤더가 되던 실제 기능 버그였음(표기 문제를 넘어선 로직 버그).
정규식을 날짜 3부분만 "-"로 잇고 마지막 구분자는 공백으로 남기도록 수정.

## 2026-09-09 — 좌우 거터 토큰 통일 (디자인 정합성)

`--page-gutter`(16px)가 실제로는 소수 사용(38곳)이고 하드코딩 `20px`가 다수(56곳)였음을
확인 — 토큰을 20px로 바꾸고 페이지급 헤더/리스트 33곳의 하드코딩을 토큰으로 교체(카드/행
내부 패딩은 페이지 거터가 아니라 안 건드림). 백로그에 적혀있던 "34px"는 오독으로 확인(top-
padding 값이었고 좌우값은 이미 정상이었음). 결과적으로 대부분 화면은 그대로 20px 유지,
기존 16px였던 화면만 4px 넓어짐.

## 2026-09-09 — 레이아웃 충돌 4건 조사 완료, 재현 안 됨

디자인 정합성 백로그의 "레이아웃 충돌 4건"(캘린더-플로팅버튼 겹침, 종목칩 잘림, 로그인
아이콘-문구 겹침, 프로필 카드 정렬 불일치)을 코드 정적분석 + 로그인 건은 브라우저 실측까지
거쳐 조사했으나 4건 모두 현재 코드에서 재현되지 않음. 로그인 화면은 정적분석 예측(여유
10px)보다 실제 렌더링(480px 고정 컬럼 기준 43px 여유)이 더 안전한 것으로 확인. 원 QA
감사의 스크린샷이 보존돼 있지 않아 정확한 대조는 불가 — 이미 해결됐거나 순간적 상태였을
가능성. `docs/TODO.md`에서 종결 처리, 재발 시 재오픈. 같은 항목에서 문서 드리프트도 함께
정정: "테마 견본색 불일치"는 이미 별도 배치로 해결돼 있었는데 이 항목엔 미반영 상태였음.

## 2026-09-09 — P2-31 죽은 권한 카탈로그 전수 정리 (A~F 카테고리 전체 완료)

`docs/TODO.md` P2-31에서 발견한 죽은/미완성 권한 키를 카테고리별로 사용자와 하나씩
방향을 정해 전부 처리. SQL 15개 신규 작성, 전부 라이브 DB에 적용·확인 완료.

- **일정(schedule) 세분권한 완성**: 예약변경/취소 8개 + 과거수업 20개 키를
  `manager_set_attendance`/`create_class_safe`/`update_class_safe`/`delete_class_safe` 등에
  `class_trainers` 기반 own/other × group/private 판정으로 연결. 성립 불가능한
  `schedule.other.{group,private}.create` 2개는 카탈로그에서 삭제. `create_recurring_classes_safe`에
  `p_is_copy` 플래그를 추가해 "일정 복사"만 `schedule.copy`로 별도 게이팅.
- **수강권/상품**: `pass.product.view/manage`(중복키) 삭제. `pass.autobook`은 새 wrapper RPC
  `retry_auto_book_membership_safe()`로 연결(수동 재시도 버튼만, 주문확정 시 자동배치 경로는
  안 건드림). `pass.sale_toggle`은 기존에 있던 `products.is_on_sale` 컬럼을 실제로 켜고 끄는
  기능(`toggle_product_sale_safe()`)을 신규로 만들어 연결.
- **고객/회원**: `customer.progress.view/manage`·`customer.detail`(중복키) 삭제.
  `customer.member.pass_detail`을 `membership_transfers`/`memberships`/`payments`에 widening
  방식으로 연결(기존 접근 유지). `customer.member.export`는 버튼 노출만 게이팅.
  `customer.member.phone`은 새 RPC `fetch_member_phones_safe()`로 서버측에서 실제 마스킹
  (`accounts.phone`/`profiles.phone` 둘 다). `customer.memo.*`(회원 메모)는 신규 다중작성자
  테이블 `member_memos`로 완성 — 회원 본인은 절대 조회 불가하도록 SELECT를 매니저 전용으로 좁힘.
- **게시판**: 문의 게시판 댓글 삭제 기능이 아예 없던 걸 새로 만듦(`delete_inquiry_message_safe()`,
  `board.inquiry.comment`=본인 댓글, `board.inquiry.comment_other`=다른 스태프 댓글, 회원 메시지는
  삭제 대상 제외).
- **보류 결정 + 카탈로그 숨김**: `contract.*`(전자계약서, 6개 키) / `facility.salary.*`(스태프
  급여, 5개 키) 모두 기능이 0% 구현 상태라 카탈로그에서만 숨김(draft RLS는 보존, 로드맵 포함
  여부는 P3-5로 별도 결정 사안).
- **메뉴 전용 키(8~12개)는 결정 불필요로 결론**: 조사 결과 P1-5/P1-5b가 이미 "조회는 메뉴게이트만,
  위험 액션만 세밀 RLS"로 의도적으로 설계했음을 코드 주석에서 확인(`fix_permission_reviews_
  announcements_rls.sql`) — 현행 유지.
- **진행 중 발견해 즉시 수정한 버그 2건**: (1) `schedule_memos`/`member_memos`의 "다른 작성자
  메모 수정·삭제" 조건이 `has_permission()`(위임 가능)을 써서, 오너가 이 키를 일반 스태프에게
  실수로 부여하면 그 스태프도 남의 메모를 지울 수 있었음 — `_is_owner_of_center()`로 교체해
  오너 전용으로 고정. (2) `fetch_member_phones_safe()`가 대상 프로필의 센터 소속 검증이 빠져,
  특정 센터에서 정당하게 전화번호 열람 권한을 가진 스태프가 profile_id만 바꿔 넘기면 전혀
  무관한 다른 센터 회원의 전화번호까지 조회할 수 있었음 — `center_members` 소속 검증 추가로 수정.
- **미해결로 남긴 것**: 매니저가 특정 회원의 "포인트"를 보는 화면/RPC 자체가 코드에 없음
  (`customer.member.pass_detail` 라벨이 가리키는 기능 중 유일하게 미구현 — 신규 기능 필요,
  이번 배치에는 포함 안 함).
- Postgres 오버로드 함정 발견: `create_recurring_classes_safe`에 새 파라미터(`p_is_copy`)를
  추가하며 `create or replace`를 썼는데, 시그니처가 달라 옛 2-파라미터 버전이 삭제되지 않고
  남아있었음(Postgres는 시그니처가 다르면 replace가 아니라 overload 추가) — `drop function`으로
  옛 버전 제거해 "함수가 모호하다" 에러 위험을 없앰.
- 상세 내용은 [TODO.md P2-31](./TODO.md) 참고.

## 2026-09-09 — facility.room.manage 권한 RLS 연결 SQL 적용 완료

`fix_facility_room_manage_permission_wiring.sql`을 사용자가 라이브 DB에 적용, `pg_policies`
대조로 "룸 매니저 삭제/생성/수정" 3개 정책이 `facility.room`/`facility.room.manage`/
`is_platform_admin()` OR 조건으로 정상 재생성됐음을 확인. 자세한 내용은 [TODO.md P2-31](./TODO.md) 참고.

## 2026-09-09 — 저장 버튼 위계 수정 (디자인 정합성 B-3)

`.header-action`(작은 텍스트 링크, 원래 용도는 시트/모달 열기)로 실제 폼 저장 액션을 구현한
화면 2곳(`/manager/center-info`, `/manager/settings`)을 찾아 폼 하단 전체 너비 `.primary-btn`으로
교체. 전체 13개 `.header-action` 사용처를 조사해 이 2곳만 진짜 버그였고 나머지 11곳은 정상
(시트 열기용)임을 확인 후 범위를 좁혀서 수정.

## 2026-09-09 — 탭·필터 색 토큰 통일 + 죽은 CSS 정리 (디자인 정합성 B-2)

전체 탭/필터 컴포넌트를 조사한 결과 형태(밑줄/풀채움/테두리/세그먼트) 다양성은 용도별로
정상이었고, 실제 색 불일치는 `/reservation`의 "잔여석만" 필터(`.availability-filter`)만
`--brand`를 쓰고 나머지 전부 `--accent`를 쓰던 것 하나뿐이었다 — `--accent`로 통일(리브랜딩
이후 두 토큰 값이 거의 같아 화면상 차이는 없었지만, 토큰 자체는 통일해둠). 코드 어디서도
안 쓰이는 죽은 CSS 2개(`.tabs`/`.tab`, `.mem-tabs`/`.mem-tab`)도 함께 제거.

## 2026-09-09 — 헤더 스타일 통일 (디자인 정합성 B-1)

`/cart`·`/checkout`·`/purchases`가 뒤로가기 버튼이 있는 서브 화면인데도 대형 좌측 타이틀(28px)을
쓰고 있어서, "뒤로가기 없는 최상위 탭 화면만 대형, 나머지는 소형"이라는 이 앱의 암묵적 규칙을
어기고 있었다. `.commerce-page`/`.purchase-page-v2`의 대형 타이틀 CSS 오버라이드를 제거해 기본
헤더로 통일(`/my-reservations`·매니저 "수업"은 진짜 최상위 화면이라 대형 유지, 그대로 둠).

## 2026-09-09 — 계정 연동 반응형 흐름 추가 + 내 정보 관리 UI 통일

- **반응형 즉시 병합**: 구글/애플처럼 실제 이메일을 쓰는 provider로 신규 가입할 때, 그
  이메일로 이미 계정이 있으면 로그아웃/코드 왕복 없이 그 자리에서 비밀번호 확인만으로
  바로 합쳐준다(`find_mergeable_account_by_my_email()` RPC + `SessionWatcher` 모달).
  내부적으로는 격리된 Supabase 클라이언트로 기존 계정 비밀번호를 검증한 뒤 기존
  코드교환 RPC 2개를 자동으로 순서대로 호출 — 새 병합 로직 추가 없음. 카카오/네이버는
  합성 이메일이라 항상 매치 없음(DEC-004). **미확인**: 이 프로젝트는 `auth.users.email`이
  unique라(admin API로 확인) 구글/애플이 실제로 이 상황에서 자동 연결해버릴 수도 있어
  실제 트리거 빈도는 실기기 테스트 필요(TODO P2-0 참고).
- `app/mypage/info/page.tsx`의 "다른 계정과 연결" 섹션이 운영자 화면용 `.admin-card`/
  `.admin-row` 스타일을 써서 이 페이지의 다른 섹션(비밀번호 변경/탈퇴)과 안 어울리던 것을
  전체폭 버튼 패턴으로 통일(사용자 피드백).

## 2026-09-09 — `--accent` 라이트/다크 이원화 문제 재확인(문서 정정, 코드 변경 없음)

`docs/TODO.md` P2-DS-3에 "라이트=검정/다크=코랄로 두 액센트가 공존"이라고 미착수로 남아있던
항목을 재검토. HSL로 계산해보니 현재 값(라이트 `#0A2446`/다크 `#3E7BC4`)은 색조(hue)가
212~214°로 완전히 같은 네이비 계열이라, 8/23 작성 이후 진행된 9/8 네이비 리브랜딩 배치에서
이미 실질적으로 해결돼 있었다. 문서만 정정.

## 2026-09-09 — 이메일 ↔ 소셜 계정 명시적 연동(Account Linking)

`docs/TODO.md` P2-0(2026-09-01 착수 결정 후 방치됐다가 문서 감사로 재발견) 구현. 이메일로
가입한 뒤 나중에 카카오/구글 등으로 로그인해서 계정이 따로 생긴 경우, 로그인 상태에서
"내 정보 관리 → 다른 계정과 연결"로 일회성 코드를 발급하고(A, 남을 계정), 다른 계정(B)으로
로그인해 그 코드를 입력하면 B의 데이터가 A로 재배정되고 이후 B로 로그인해도 A로 동작한다.

- `add_account_linking.sql`(신규, 적용 대기): `account_auth_identities`/`account_link_requests`
  테이블, `accounts.merged_into` 컬럼, `my_account_id()`/`is_platform_admin()`/
  `_is_owner_of_center()` 재정의, `accounts` RLS 3개 정책 수정, `create_account_link_code()`/
  `link_accounts_by_code()` RPC.
- `lib/authAccount.ts`에 `getMyAccountId()` 공유 헬퍼 추가, `lib/*.ts` 17개 파일 + Edge
  Function 2개에 중복돼 있던 `.eq("auth_id", ...)` 인라인 조회를 이 헬퍼 호출로 통일(계정
  연동 없이도 코드 중복 제거 효과).
- `lib/roles.ts`의 `searchAccounts()`에 `merged_into is null` 필터 추가(병합된 계정이 스태프
  초대 대상으로 다시 노출되는 것 방지).
- `app/mypage/info/page.tsx`에 "다른 계정과 연결" 섹션 추가.
- `npm run build`/`npm run test`(262개) 통과. 테스트 4개 파일의 mock을 `getMyAccountId()`가
  이제 `my_account_id()` RPC를 호출하는 구조에 맞게 갱신.
- **실제 브라우저 왕복 테스트로 버그 2건 발견·수정**(이메일 테스트 계정 2개로 실제 병합 왕복):
  1. `fix_link_accounts_by_code_native_push_tokens_optional.sql` — `native_push_tokens` 테이블이
     아직 라이브에 없어서(Firebase 설정 전, TODO P1-3c) RPC가 실패하던 문제. `to_regclass()`로
     존재 확인 후 있을 때만 실행하도록 수정.
  2. `fix_my_account_id_merged_into_priority.sql` — 병합된(B) 계정으로 재로그인하면
     `my_account_id()`가 B 자신의 (이제는 비어있는) accountId를 계속 반환해 "프로필이
     없어요" 오류가 나던 심각한 버그. B의 accounts 행을 auth_id로 직접 찾은 뒤 `merged_into`가
     있으면 그 대상으로 넘겨주도록 수정. 수정 후 B(이메일)로 재로그인 → A(손장욱)의 이름/
     수강권/관리자 모드까지 정확히 뜨는 것을 실제로 확인, 테스트 계정 삭제 완료.

## 2026-09-09 — 전체 기능 상호작용 QA + 발견된 버그 수정

앱 전체(매니저/운영자/회원 화면 70여개)를 크롬으로 직접 클릭해가며 상호작용 QA 진행.

- **`/purchases`(구매 내역) 프라이버시 버그 수정**: `fetchMyPurchases()`(`lib/orders.ts`)가
  `memberships`/`orders` 조회에 `profile_id` 필터 없이 RLS에만 의존해서, 매니저 겸 회원인
  계정으로 접속하면 다른 회원의 수강권이 "내 구매내역"에 섞여 보이고 금액은 항상 "무료"로
  잘못 표시됐다(매니저용 RLS가 이 조회에도 걸려서). 명시적 `profile_id in (내 프로필들)` 필터
  추가로 수정, 실제 화면에서 재확인함.
- **스태프 권한 카탈로그 상당수가 RLS에 연결 안 된 문제 발견**: `facility.room.manage`(룸
  추가·수정·삭제) 권한을 실제로 켜봤더니 `rooms` RLS는 전혀 다른 키(`facility.room`)만 확인해서
  아무 효과가 없었음. `fix_facility_room_manage_permission_wiring.sql`로 이 건은 수정(적용
  대기). 전수 대조 결과 이 외에도 73개 권한 키가 RLS·RPC·앱 코드 어디에도 안 쓰이는 걸
  발견 — 자세한 내용과 완료 조건은 [TODO.md P2-31](./TODO.md) 참고.
- 그 외 매니저/운영자/회원 화면 전체 정상 동작 확인, 운영설정(`center_settings`) 34개 컬럼
  라이브 대조 결과 새로 발견된 죽은 토글 없음.
- **`/settings/theme` 견본색 수정**: "기본(라이트)" 스와치가 리브랜딩 이전 버건디(`#8B2F52`)로
  하드코딩돼 있어 실제 라이트 테마 색(`#0A2446`)과 다르게 보이던 것 수정.
- **문서 드리프트 2건 정정**: `REQUIREMENTS.md`의 "수업별 담당 강사 배정"이 실제로는 이미
  완전히 구현돼 있는데(`class_trainers`, `set_class_trainers_safe` 등) "확인 필요"로 잘못
  남아있던 것 정정. `TODO.md` P3-6의 `messages`/`notification_logs`가 이후 알림톡 cron
  배치에서 실제로 쓰이게 됐는데 문서가 "코드 참조 0건"으로 안 갱신된 것 정정.

## 2026-09-08 — 회원에게 수강권/상품 임의 지급(서비스 증정) 기능 추가

기존 "직접결제"와 별개로, 매니저가 회원에게 수강권/상품을 무상 또는 임의 가격으로
지급할 수 있는 기능을 추가함(사용자 요청 — "회원에게 서비스를 주는 상황"). 회원 상세
시트에 "수강권/상품 지급" 버튼 → 상품 선택(가격 자동입력) + 가격/결제방법 수동 조정 +
관리자 메모. 가격 0원이면 결제방법이 "서비스(무상 지급)"로 고정되고, 0원이 아니면
카드/현금/계좌이체 중 선택해 일반 결제처럼 매출에 반영됨.

- `lib/sales.ts`: `grantProductToMember()` 추가 — 상품의 실제 `product_kind`/횟수/만료
  설정을 그대로 읽어 `memberships` 발급 후 `payments`에 `sale_type='new'`(유상) 또는
  `'service'`(무상)로 기록. 결제 insert가 실패하면 방금 만든 membership을 롤백(고아
  membership 방지 — QA 중 실제로 재현된 버그를 고쳄).
- `add_payments_service_sale_type.sql`: `payments_sale_type_check`에 `'service'` 값 추가.
- 매출 화면(`/manager/sales`)의 "매출구분별" 집계에서 "서비스(무상 지급)"는 항상 0원이라
  금액 표시가 무의미해서 건수("N건")로 표시하도록 변경(`RevenueSummary.bySaleTypeCount`
  추가, 사용자 피드백).
- QA로 유상/무상 두 경로 모두 종단 검증: 지급된 수강권이 매출 집계·결제수단별/구분별
  분류·수업 예약(관리자 직접배치)·예약 취소 시 횟수 복구까지 기존 구매 수강권과 완전히
  동일하게 동작함을 실제 DB 조회 + 브라우저 조작으로 확인.

## 2026-09-08 — 앱 대표색을 새 앱 아이콘 네이비로 통일

새 앱 아이콘(`app/icon.png`, 남색 배경 + 흰색 mw 워드마크)을 적용한 뒤에도(`1d7c167`)
앱 전역 강조색(`--accent`)은 예전 값 그대로였다(라이트 `#202124` 거의 검정, 다크
`#FF7A5C` 코랄) — 사장님이 "대표색을 바꿨는데 여러 곳에 안 반영됐다"고 지적. 확인해보니
실제로는 아이콘 색 자체를 앱 CSS 변수에 반영하는 작업이 아직 없었던 것(아이콘 교체
커밋은 아이콘 파일만 바꿨을 뿐 `--accent`는 안 건드림).

`app/icon.png`에서 배경색을 직접 추출(#0A2446, 짙은 네이비) → 아티팩트로 실제 버튼/탭/
뱃지에 입힌 미리보기를 만들어 라이트·다크 모드 후보 색을 비교 후 확정(사용자 승인):
- 라이트: `--accent` `#202124` → `#0A2446`, `--accent-soft` `#EEEEEC` → `#E7ECF3`
- 다크: `--accent` `#FF7A5C` → `#3E7BC4`(네이비를 그대로 쓰면 어두운 배경과 대비가 거의
  없어서 밝힌 톤 사용), `--accent-soft` `#3A2420` → `#1C2E42`

`--accent`가 이미 앱 전역(버튼/뱃지/선택 표시 등 128곳)에서 변수로 참조되고 있어 값만
바꿔서 대부분 자동 반영됨(하드코딩된 곳 없음 확인). 크롬으로 라이트/다크 양쪽 모두
실제 화면(하단 네비 활성 탭, 테마 선택 라디오)에서 새 색 적용 확인. `npm run build` 통과.

## 2026-09-08 — 알림톡 승인 신청 자동화 + 공통/센터전용 템플릿 구분 + 회원 선택 UX 개선

한 배치에 세 가지를 같이 진행함(사용자 요청).

**1) 카카오 승인 신청 자동화** — 지금까지는 문구를 여기서 쓰고 알리고 콘솔에 따로 들어가
복사해서 신청해야 했다. 알리고 공식 문서(raw HTML로 직접 확인, `template/add`·
`template/request` 엔드포인트)를 대조해 `/manager/alimtalk/templates` 편집창에
**"카카오 승인 신청하기"** 버튼 하나로 (1) 알리고에 템플릿 생성 + (2) 카카오 심사 제출까지
한 번에 처리하도록 만듦. `[[변수]]` → 알리고 표기 `#{변수}` 자동 변환(`toAligoVariableSyntax`).

**2) 여러 센터가 같은 알리고 계정을 쓸 때의 안전장치** — "센터 A 템플릿을 센터 B가 실수로
쓸 수 있는지" 질문에서 시작. `fix_alimtalk_template_code_unique.sql`로 `aligo_template_code`
중복 등록을 DB 유니크 인덱스로 원천 차단. 알리고 쪽 템플릿 이름에도 서버가 자동으로
`[센터명]` 접두사를 붙여 목록에서 구분되게 함.

**3) "공통"(플랫폼 전체) vs "센터 전용" 템플릿 구분** — 사장님이 알리고에 미리 등록해둔
템플릿은 모든 센터가 같이 쓰고, 각 센터가 템플릿 관리에서 개별 등록한 건 그 센터만
쓰게 해달라는 요청. `add_alimtalk_template_common.sql`로 `alimtalk_templates.center_id`를
nullable로 바꾸고(null = 공통), RLS를 조회(공통 포함 전체 열람)/쓰기(자기 센터만, 공통은
운영자만)로 분리. 화면에 "공통" 배지 + 운영자 전용 "모든 센터 공통으로 등록" 체크박스 추가,
비운영자가 공통 템플릿을 열면 읽기 전용으로 잠김.

**4) 매니저 즉시발송(`/manager/alimtalk/send`) UX 개선** — 체크박스 하나만 눌러도 그 회원
한 명한테만 바로 발송 시트가 열려서 여러 명 선택이 안 됐던 문제(체크 → 시트가 목록을
덮어서 다음 체크박스를 못 눌렀던 것) 발견·수정 — 선택과 발송창 열기를 분리해서, 원하는
회원을 전부 체크한 뒤 우측 상단에 나타나는 "알림톡 보내기 (N)" 버튼을 눌러야 시트가 열림.
등급/상태(이용중/만료/휴면) 필터 추가. 검색에 콤마로 여러 명 동시 검색 지원(예:
"회원1,회원2", 콤마 앞뒤 공백 허용) — `lib/members.ts`의 `fetchMembers()` 키워드 매칭을
OR 방식 다중 매칭으로 변경(`/manager/members`도 같이 혜택).

- `npm run build` 통과, 크롬으로 실제 클릭까지 확인(승인 신청 버튼 → 알리고 미연동 에러
  정상 노출, 공통 체크박스 → SQL 미적용 상태에서 예상된 not-null 에러 확인).
- **적용 필요**: `fix_alimtalk_template_code_unique.sql`, `add_alimtalk_template_common.sql`
  Supabase SQL Editor 실행 + `send-alimtalk` Edge Function 재배포(신규 액션 2개 추가).

## 2026-09-08 — 알리고에서 템플릿 목록 자동 조회 + 발송 API 필드명 실제 문서 대조 완료

`/manager/alimtalk/templates`에서 템플릿을 승인받은 뒤 코드/상태를 알리고 콘솔에서 보고
수동으로 옮겨 적어야 했던 걸(사용자 질문으로 발견), 알리고의 템플릿 리스트 조회 API
(`POST kakaoapi.aligo.in/akv10/template/list`)를 그대로 호출해 화면에서 골라 채우도록
자동화함. 필드명(`apikey`/`userid`/`senderkey`, 응답의 `templtCode`/`templtName`/
`templtContent`/`inspStatus`)은 알리고 공식 문서(smartsms.aligo.in/alimapi.html)와 실제
구현체(github.com/esinx/aligo-kakao-api)를 웹에서 대조해 확인함 — 계정이 없어 대조를
미뤄뒀던 기존 TODO(P1-3)도 이 과정에서 같이 해소됨: `sendViaAligo()`의 `failover`/
`fsubject_1`/`fmessage_1` 등 발송 파라미터가 공식 문서와 일치함을 확인(코드 변경 없음).

- **`supabase/functions/_shared/aligo.ts`**: `fetchAligoTemplateList()` 추가.
- **`supabase/functions/send-alimtalk`**: 신규 `action:"list_templates"` 경로 추가(호출자가
  해당 센터의 활성 매니저인지 확인). **재배포 필요.**
- **`lib/alimtalk.ts`**: `fetchAligoRemoteTemplates()` + `inspStatusToLocalStatus()`(REG/REQ/
  APR/REJ → draft/pending/approved/rejected) 추가.
- **`app/manager/alimtalk/templates/page.tsx`**: 편집 시트에 "알리고에서 불러오기" 버튼 →
  알리고 계정에 등록된 템플릿 목록(이름·상태·코드)을 드롭다운으로 보여주고 고르면 코드/상태
  자동 입력. 플랫폼 단일 알리고 계정이라 전 센터 템플릿이 한 목록에 섞여 나올 수 있어
  이름으로 구분해서 골라야 함(알리고 API 자체에 center 구분이 없음, 문서에 근거 있음).
- `npm run build` 통과.

## 2026-09-08 — 알림톡 애드온 + 추가요금 구조, 자동 발송 규칙도 항상 SMS로만 나가던 버그 수정

사장님 결정: 카카오 알림톡/SMS는 신청하고 추가요금을 내는 센터만 쓸 수 있게 한다(기본은
앱내 알림함+웹 푸시, 알림톡은 센터별 유료 애드온). 지금까지는 플랫폼 단일 알리고 계정을
전 센터가 신청 여부와 무관하게 공용으로 쓸 수 있어서, 안 신청한 센터가 써도 알리고 비용만
플랫폼에 쌓이는 구조였다.

- **`add_center_alimtalk_addon_billing.sql`(신규)** — `center_subscriptions`에
  `alimtalk_addon`(bool)/`alimtalk_addon_price`(원) 추가 + `admin_set_center_alimtalk_addon()`
  RPC. 토스 자동결제가 아직 심사 전이라(기존 구독료도 동일) 실제 매월 청구는 안 되고,
  지금은 운영자가 센터와 협의 후 이 화면에서 수동으로 켜주는 구조 — 센터 오너가 스스로
  즉시 켤 수 있게 하면 결제 확인 없이 알리고 비용이 바로 발생해서 셀프서비스는 주지 않음.
- **실제 게이팅은 `supabase/functions/send-alimtalk`** — 매니저 즉시발송(경로1)과 자동
  규칙 큐 디스패치(경로2) 둘 다, 발송 전에 해당 센터의 `alimtalk_addon`을 확인해서 꺼져
  있으면 거부(SMS 대체발송도 같이 막음 — 둘 다 같은 알리고 계정으로 나가 플랫폼에 비용이
  발생하기 때문). **이 파일은 `supabase functions deploy send-alimtalk`로 재배포 필요.**
- **관리자 화면(`/admin/subscriptions`)**: 센터별로 "알림톡 애드온 켜기"(월 요금 입력)/
  "끄기" 버튼 추가. **매니저 화면(`/manager/subscription`)**: 오너에게 신청 상태를 읽기
  전용으로 표시(신청은 운영자에게 문의 안내). 매니저 알림톡 화면(`/manager/alimtalk/send`,
  회원탭)에도 애드온 꺼진 센터는 발송 UI 대신 안내 문구가 뜨도록 미리 체크 추가.
- **버그 발견 + 수정**: 애드온 구조를 설계하다가, 자동 발송 규칙 5종(잔여횟수부족/
  만료임박/재구매유도/정지종료/생일)도 승인된 템플릿을 골라도 항상 SMS로만 나가고 있던
  걸 발견함 — `evaluate_notification_rules()`가 템플릿 "내용"만 읽어 `messages.content`에
  넣고 템플릿의 알리고 코드는 어디에도 저장하지 않아서, `dispatch-alimtalk` cron이
  `sendViaAligo()`를 templateCode 없이 불렀던 것(즉시발송에서 고친 것과 같은 종류의 버그,
  더 먼저 있었던 쪽). `fix_notification_rule_alimtalk_template_code.sql`(신규)로
  `messages.aligo_template_code` 컬럼 추가 + 함수가 그 값을 같이 저장하도록 수정,
  `send-alimtalk`도 그 컬럼을 읽어 `sendViaAligo()`에 넘기도록 수정.
- `npm run build` 통과. **적용 필요(대표님)**: 두 SQL 파일을 Supabase SQL Editor에서
  실행 + `send-alimtalk` Edge Function 재배포 + 알리고 시크릿 등록(`ALIGO_USER_ID`,
  `ALIGO_API_KEY`는 발급받음 — `ALIGO_SENDER_KEY`/`ALIGO_SENDER_PHONE`은 카카오 채널을
  알리고에 연동해야 발급됨) + 원하는 센터에 애드온 켜주기.

## 2026-09-08 — 알림톡 "즉시 발송"이 승인된 템플릿을 골라도 항상 SMS로만 나가던 문제 수정

`app/manager/alimtalk/send`(회원 선택 후 즉시 발송)에서 승인된 템플릿을 드롭다운으로
골라도 문구만 미리 채워질 뿐, 실제 발송 시 `templateCode`가 서버로 전달되지 않아 항상
SMS 대체발송으로만 나가고 있었다(진짜 카카오 알림톡이 아님) — `lib/messaging/types.ts`의
`SendMessageInput.templateCode`는 이미 있었지만 `sendAlimtalkToMembers()`가 이 값을
받지도 넘기지도 않던 게 원인. `sendAlimtalkToMembers()`에 `templateCode?` 파라미터를
추가하고, 발송 화면에서 "선택한 템플릿 + 문구를 고치지 않았을 때"만 그 템플릿의
`aligoTemplateCode`를 실어 보내도록 수정. 템플릿 선택 후 문구를 고치면(더 이상 승인된
문구와 다르므로) 자동으로 선택이 풀려 SMS로만 나가게 안전장치를 뒀고, 화면에 지금
발송이 알림톡으로 나가는지 SMS로 나가는지 안내 문구를 추가함.
회원탭(`app/manager/members`)의 즉시 발송은 애초에 템플릿 선택 UI가 없어(자유 문장
전용) 첫 수정 대상이 아니었음 — 그대로 SMS로만 나가는 게 의도된 동작.

후속(같은 날): 알림톡과 SMS는 건당 요금이 다른데, 문구를 고쳐서 선택이 자동으로 풀리거나
애초에 템플릿이 없어 SMS로 나갈 때 매니저가 눈치 못 채고 다수에게 보낼 수 있었다 — 두
발송 화면(`app/manager/alimtalk/send`, `app/manager/members`) 모두 실제 발송 직전에
"카카오 알림톡이 아니라 SMS로 나가요, 번호 있는 N명에게 SMS 요금이 발생해요"로
`globalThis.appConfirm()`(기존 삭제/취소 확인과 같은 패턴)을 띄우고 취소하면 발송하지
않도록 수정. `npm run build` 통과.

## 2026-09-06 — 수업/스케줄·매출/정산 심화 감사 후속 수정 (3건)

2차 UX 감사에서 "얕게만 훑었다"고 남겨둔 두 영역(수업/스케줄의 반복·복사·룸/강사 배정,
매출/정산의 분할결제·미수금)을 다시 깊게 파서 발견한 것 중 실제로 고칠 만한 3건을 수정.
룸/강사 겹침 처리 방식과 미수금 연결 방식은 실제 업무 방식에 따라 갈릴 수 있는 설계
결정이라 사용자에게 먼저 확인받았다(막기 vs 경고만 → 경고만 선택, 미수금은 원래 결제에
직접 수정 vs 새 결제로 연결 → 새 결제 연결 선택).

- **미수금(외상) 회수 연결** (가장 중요) — 결제 등록 시 미수금을 기록하는 기능은 있었지만
  나중에 실제로 받았을 때 어느 미수금을 갚는 건지 연결할 방법이 없어, "이번 달 미수금
  합계"가 회수 여부와 무관하게 계속 부풀려져 있었다. `add_payments_unpaid_link.sql`의
  `collect_unpaid_payment()` RPC로 새 결제(구분: 미수금 결제)를 만들면서 원래 결제와
  연결하고, 원래 결제의 미수금을 회수한 만큼 원자적으로 차감. 결제 상세 시트에 "미수금
  받기" 버튼 추가(`app/manager/sales/page.tsx`). 실제 5,000원 결제·미수금 3,000원 중
  2,000원 회수까지 브라우저로 확인 완료(원래 행 미수금 3,000→1,000원으로 정확히 감소).
- **룸/강사 시간 겹침 경고** — `create_class_safe`/`create_recurring_classes_safe`/
  `set_class_trainers_safe` 등 서버 어디에도 룸·강사 시간 겹침 검증이 없었다. 일부러 겹치게
  운영하는 센터도 있어 막지는 않고, `lib/classes.ts`의 신규 `checkScheduleConflicts()`로
  수업 생성/수정 폼에서 룸·시간·담당 강사가 바뀔 때마다 실시간으로 겹침을 계산해 경고
  배너만 띄운다(저장은 그대로 진행). 실제로 같은 룸·같은 강사로 겹치는 수업을 만들어
  경고 노출 + 저장 정상 진행까지 확인.
- **스케줄 복사 시 수강권 제한·담당 강사 복사 실패가 조용히 묻힘** — `insertCopiedClasses()`
  (lib/classes.ts)가 복사본에 원본의 수강권 제한·담당 강사를 다시 걸어주는 과정에서 실패해도
  `catch`로 조용히 넘어갔다. 실패 건수를 세어(`CopyResult.failedCount`) 복사 완료 토스트에
  같이 안내하도록 수정(기존 "자동 예약조건 등록 실패 개수 안내"와 같은 패턴).

`npm run build`/`npm run test`(262건) 통과.

## 2026-09-06 — 전체 사용 시나리오 2차 UX 감사 후속 수정 (6건)

수강권 외 나머지 상황(회원: 예약/취소, 문의; 매니저: 센터개설, 수업생성, 알림톡)까지 넓혀서
감사한 뒤 발견된 것 중 실제 코드/동작 문제로 확인된 항목만 수정했다. "카운트 불일치"로
의심됐던 알림톡 발송 대상 인원수는 재현 결과 스크롤 안 한 화면만 보고 오판한 것으로 확인돼
수정하지 않았고, 휴대폰 인증 모달을 닫을 수 없게 막은 건 어뷰징 방지 의도 설계로 확인돼
사용자 확인 후 그대로 유지했다.

- **센터 승인 대기 상태 미고지** — `centers.status`가 pending/rejected여도 매니저는 소속만
  active면 수업·수강권·스태프를 다 세팅할 수 있는데 그 사실을 알려주는 곳이 전혀 없었다.
  `lib/manager.ts`의 `ManagedCenter`에 `approvalStatus` 필드 추가, 신규
  `app/components/PendingApprovalBanner.tsx`를 `app/manager/layout.tsx`에 꽂아 모든
  `/manager/*` 화면에 배너로 노출.
- **수업 시간 "정각(0분)" 입력 시 검증 오류 버그** — `AmPmTimeInput`이 빈 문자열일 때 화면엔
  "오전 12시 00분"을 보여주면서도 실제 `form.start`는 계속 빈 문자열로 남아 있어(드롭다운을
  하나도 안 건드리면) "모두 입력해주세요"에 걸렸다. `app/manager/classes/page.tsx`의 `EMPTY`
  상태를 처음부터 유효한 시각("10:00"/"11:00")으로 채워 화면 표시값과 실제 저장값의
  불일치 자체를 없앰(수업 시간 기본값 개선과 동일한 수정으로 해결).
- **마감 후 취소 시 수강권 차감 여부 미고지** — 센터 설정(`deduct_on_late_cancel`)이 켜져
  있으면 마감 후 취소도 막지 않고 환급 없이 처리하는데, `cancel_reservation()` RPC가 이
  사실을 반환값에 안 담아 회원 화면은 항상 "예약이 취소됐어요"로만 안내했다.
  `fix_cancel_reservation_deduct_notice.sql`로 반환 json에 `deducted` 필드만 추가(로직
  변경 없음), `lib/reservations.ts`/`app/reservation/page.tsx`/`app/my-reservations/page.tsx`가
  이 값에 따라 "취소됐지만 마감 이후라 수강권 1회가 차감됐어요"로 분기.
- **매니저 문의함 에러 삼킴** — `lib/inquiries.ts`의 `fetchCenterThreads()`가 에러를 빈
  배열로 삼켜 진짜 오류와 "문의 없음"을 구분 못 했다. 에러를 던지도록 바꾸고
  `app/manager/inquiries/page.tsx`에 에러 배너 추가(이전엔 try/catch 자체가 없어 실패 시
  로딩 스피너가 영원히 안 사라지는 문제도 같이 있었음).
- **알림톡 템플릿-발송 연결 안 됨** — 템플릿 관리 화면에서 만든 템플릿을 실제 발송
  화면(`/manager/alimtalk/send`)에서 불러올 방법이 없어 매번 처음부터 다시 타이핑해야
  했다. 발송 시트에 "템플릿 불러오기" 드롭다운 추가(`lib/alimtalk.ts`의 기존
  `fetchAlimtalkTemplates()` 재사용).

`npm run build`/`npm run test`(262건) 통과. 승인 대기 배너·수업 시간 기본값·알림톡 템플릿
불러오기는 실제 브라우저로 확인 완료. 마감 후 취소 차감 안내는 `fix_cancel_reservation_deduct_notice.sql`
적용 완료(로직 변경 없이 반환값만 추가라 실제 지각취소 재현 없이도 안전).

## 2026-09-06 — 스튜디오 오너/회원 UX 감사 후속 수정 (10건)

수강권 대분류 기능(바로 아래 항목)을 만든 김에, "처음 앱을 쓰는 스튜디오 오너가 수강권을
만들 때"와 "처음 앱을 쓰는 회원이 수강권을 살 때" 두 관점에서 실제로 화면을 조작해보며
찾은 아쉬운 점을 같은 배치에서 바로 고쳤다.

**매니저(오너) 쪽**(`app/manager/membership-rules/page.tsx`):
- 가격/총횟수를 안 채워도 그냥 0원/0회로 생성되던 문제 → 필수 검증 추가.
- 수강권에 "설명" 입력란이 아예 없어 고객 화면의 ⓘ 툴팁이 죽은 기능이었음 → 설명 입력란 추가.
- 수강권 생성만 되고 수정이 안 돼 오타 하나 고치려 해도 삭제 후 재생성해야 했음 → "수정"
  버튼 + 수정 시트 추가(`updateProduct()` 재사용, [TODO P2-0a](./TODO.md) 완료 처리).
- 그룹명이 자유 텍스트라 오탈자로 그룹이 쪼개질 위험 → 기존 그룹명 자동완성(datalist) 추가.
- 생성 시트 안의 "요일반 수강권"(기존 수업에서만 고름)과 생성 후 "예약조건 추가"(자유
  입력)가 서로 다른 기능인데 설명이 없어 헷갈렸음 → 안내 문구 추가.
- 센터를 여러 개 운영할 때 지금 어느 센터를 보고 있는지 헷갈리기 쉬웠음 → "지금 보는 센터"
  라벨 추가.

**회원 쪽**(`app/center/[id]/page.tsx`, `app/checkout/page.tsx`, `app/cart/page.tsx`,
`lib/orders.ts`):
- "담기"/"구매" 버튼 차이가 설명 안 되고 장바구니에 몇 개 담겼는지 확인할 방법이 없었음 →
  안내 문구 + 장바구니 개수 뱃지 추가(`lib/cart.ts`의 기존 미사용 `cartCount()` 활용).
- **가족(다중 프로필) 계정이 구매해도 어느 프로필 앞으로 구매하는지 고를 방법이 없어 무조건
  대표 프로필로 자동 배정되던 문제** → `createOrder()`에 `profileId` 옵션 추가(생략 시 기존
  동작 그대로 하위 호환), 결제 화면·장바구니 화면에 프로필이 2개 이상일 때만 보이는 선택
  UI 추가.
- 결제 화면에 환불정책/이용약관 링크가 전혀 없었음 → 결제 버튼 아래 링크 추가.
- 그룹으로 묶인 수강권이라도 정확히 무슨 요일·시간에 쓸 수 있는지 목록에서 안 보였음 →
  `fetchRulesForProducts()`(기존 N+1 방지 배치 조회 함수)로 예약조건을 미리 불러와 카드에
  요약 표시(비로그인은 RLS로 조용히 생략).
- 수강권이 많아지면 뭘 골라야 할지 판단하기 어려웠음 → 그룹 안에서 가격 오름차순 정렬.

`npm run build`/`npm run test`(262건) 통과. 브라우저로 회원 쪽 전부(장바구니 뱃지, 프로필
선택·전환, 환불 링크, 가격 정렬) 실제 확인. 매니저 쪽은 테스트 계정의 `pass.create` 권한이
감사 도중 사라져(코드와 무관한 계정 상태 변화) 생성 UI 직접 재현은 못 했고 타입체크·코드
리뷰로만 검증함 — 다음에 매니저 권한 있는 계정으로 열어보면 한 번 더 확인 필요.

## 2026-09-06 — 수강권 대분류 표시(group_label)

센터에 수강권 종류가 많아지면 회원이 고르기 어렵다는 피드백(지윤이누나 — "요일고정 수강권 /
스케줄링 가능 수강권"처럼 큰 분류로 묶어서 보여달라는 요청)에 대응. 조사 결과 회차(4/8/12회)
는 이미 상품별로 만들 수 있고 요일·시간 조건도 `membership_schedule_rules`(예약조건)로
이미 표현 가능해, 실제로 빠진 건 "묶어서 보여주는 표시용 라벨" 하나뿐이었다.

`products.group_label`(nullable text, `add_product_group_label.sql`) 추가 — 새 테이블/
관계 없이 센터가 자유 텍스트로 입력(고정 2종으로 강제하지 않음, 사용자 확인 후 결정).
매니저 수강권 생성 시트에 "그룹명(선택)" 입력 필드 추가, 생성된 카드에는 그룹명을 작은
태그로 표시. 고객용 상품선택(결제 모달, `app/center/[id]/page.tsx`)에서는 그룹 없는
상품을 헤더 없이 먼저 보여주고, 그룹 있는 상품만 그룹명 헤더로 묶어서 표시(수강권 섹션에만
적용, 상품(goods) 섹션은 그대로 평면 유지 — 이번 요청 범위 밖).

기존 상품 이름/가격은 매니저 UI에 애초에 "수정" 기능이 없어(생성/삭제만 있음) group_label도
생성 시에만 입력 가능 — 기존 수강권에 그룹을 나중에 붙이려면 당장은 SQL `update` 외에
방법이 없다(`docs/TODO.md`에 기록). `npm run build`/`npm run test`(262건) 통과, 실제
브라우저로 매니저 목록 태그 표시 + 고객 구매 모달 그룹 헤더 혼합 표시(그룹 있음/없음 섞인
경우) 확인 완료.

## 2026-09-06 — 토스페이먼츠 카드사 심사관 전용 계정 PG 결제 노출

토스 PG 계약 심사 안내 메일(계약과정 FAQ) 확인 결과, 카드사 심사(계약 심사 이후 별도
10~14 영업일) 기간 내내 실제 결제창이 동작해야 하고, 방법은 "비회원도 결제창까지 접근
가능" 또는 "심사관 전용 테스트 계정 전달" 둘 중 하나 — 후자를 택했다. 신규
`accounts.pg_checkout_override` 컬럼(`add_pg_checkout_reviewer_override.sql`) — 지정된
계정만 전역 `PG_CHECKOUT_ENABLED` 게이트와 무관하게 온라인 결제(카드/카카오페이/토스페이/
계좌이체)를 볼 수 있음. `accounts` 테이블의 "본인 계정 수정" RLS 정책이 컬럼 단위 제한이
없어(auth_id만 확인) 이 값을 그냥 추가하면 누구나 셀프로 켤 수 있는 구멍이 됐을 것 —
휴대폰 인증 배치의 트리거 패턴을 재사용해 운영자(`is_platform_admin()`)만 바꿀 수 있게
막음(`auth.uid() is null`인 SQL Editor 직접 실행은 항상 허용).

`app/checkout/page.tsx`가 전역 플래그가 꺼져 있을 때만 로그인한 계정의 override 값을
추가로 확인(`lib/authAccount.ts`의 신규 `fetchMyPgCheckoutOverride()`)해 `pgCheckoutEnabled`
상태로 통합 — 일반 고객 노출(전역 플래그)은 전혀 안 바뀌고, 지정된 심사관 계정만 예외적으로
전체 결제수단을 봄. `npm run build` 통과.

## 2026-09-05 — 회원가입 휴대폰 인증(OTP) — SQL/배포/시크릿 적용 + 실브라우저 왕복 확인 완료

바로 아래 항목(코드 완료 시점 기록)에 이어, 대표님이 SQL 2개 적용 + Edge Function 2개
배포 + 시크릿 등록까지 마친 뒤 실제로 curl과 브라우저로 전 구간을 확인했다.

**적용 중 실제로 발견해 고친 버그 2건(코드 리뷰만으로는 못 잡았던 것들)**:
1. **`gen_salt`/`crypt` 함수를 못 찾는 에러** — 이 Supabase 프로젝트는 `pgcrypto`가
   `public`이 아니라 `extensions` 스키마에 설치돼 있는데, `create_phone_verification()`/
   `verify_phone_otp()`를 `set search_path = public`로만 고정해뒀던 게 원인. curl로
   `send-phone-otp`를 직접 호출해보다 발견(`function gen_salt(unknown) does not exist`).
   `fix_phone_verification_pgcrypto_search_path.sql`로 `search_path`에 `extensions`만
   추가해 수정(로직 변경 없음).
2. **회원가입 화면에서 휴대폰 번호 입력칸이 안 보이던 문제** — `.ghost-btn`(카카오/네이버
   로그인 버튼 등에 두루 쓰는 공용 클래스)가 `width: 100%`라, `<input style={{flex:1}}>`와
   같은 flex row에 나란히 두면 버튼의 `width:100%`가 flex-basis로 해석돼 입력칸이 밀려나
   폭이 18px로 찌그러짐(`app/checkout/page.tsx`의 기존 쿠폰 입력 UI가 이미 같은 문제를
   `style={{flex:"0 0 80px"}}`로 우회하고 있던 걸 뒤늦게 발견) — "인증번호 받기"/"인증하기"
   버튼에 `flex:"0 0 auto", width:"auto"`를 추가해 수정. 인증번호 미입력 시 에러 메시지가
   버튼에 바짝 붙던 간격 문제도 같이 정리(`marginTop:8`).

**실제 왕복 확인**: curl로 발송(테스트 우회 접두사) → 검증(`verify_phone_otp` RPC, 틀린
코드/맞는 코드 둘 다) → 재전송 쿨다운(429 응답) 전부 확인. 브라우저로 실제 회원가입 폼을
끝까지 채워 제출 → "회원가입이 완료되었습니다" 성공까지 확인(= 오늘 고친
`_is_phone_recently_verified()` RLS 헬퍼가 실제 운영 환경에서 정상 동작함을 최종 검증).

## 2026-09-05 — 회원가입 휴대폰 인증(OTP) — 코드 완료, SQL/시크릿 적용 대기

다른 사람 전화번호로도 그대로 가입되던 문제를 막기 위해, 카카오 알림톡(승인 전엔
`sendViaAligo()`가 자동으로 SMS 대체발송)으로 인증번호를 보내 본인 소유만 확인하는
절차를 추가(실명 확인 아님, 설계는 어제 docs/TODO.md P1-2c에 미리 기록해둠).

신규 `phone_verifications` 테이블(`add_phone_verification.sql`) — RLS에 anon/
authenticated 정책을 하나도 안 둬서 REST로 직접 조회 불가, `create_phone_verification()`
(service_role 전용, Edge Function이 발송 직전 코드 해시 기록)과 `verify_phone_otp()`
(anon 허용 — 이 프로젝트 최초의 anon 대상 grant, 로그인 전에 호출해야 해서 auth.uid()에
기댈 수 없음) 두 함수로만 접근. 시도 5회, 만료 5분으로 제한.

실제 강제는 `fix_accounts_require_phone_verification.sql` — `accounts` INSERT 정책(
"본인 계정 생성")에 "전화번호가 15분 내 인증됐거나 애초에 null"이라는 조건 추가(소셜
로그인의 phone=null 최초 부트스트랩은 그대로 통과). **구현 중 발견한 버그**: RLS 정책의
`with check` 안에서 다른 테이블을 직접 서브쿼리하면 그 서브쿼리가 정책 소유자가 아니라
"호출자 권한"으로 실행돼, `phone_verifications`에 authenticated용 정책이 없는 이 설계에서는
검증에 항상 실패해 가입이 전부 막히는 상태였음 — 기존 `my_account_id()`와 같은 패턴으로
`_is_phone_recently_verified()` security definer 헬퍼를 추가해 정책은 그 함수만 호출하도록
수정. 휴대폰번호 변경(UPDATE)은 RLS로는 "OLD 값"을 볼 수 없어 정책이 아니라 트리거로
처리(번호가 실제로 바뀔 때만 검사, 주소만 바꾸는 등 다른 UPDATE는 영향 없음). 두 SQL
모두 기존 정책을 "넓히는" 게 아니라 "좁히는" 방향이라, 이 프로젝트가 과거 겪은 RLS
회귀(잘못 넓혀 접근 범위가 늘어난 사고)와는 반대 방향.

신규 Edge Function `send-phone-otp`(로그인 전 호출이라 send-alimtalk의 매니저 권한
체크와 다른 모델 — 속도 제한 자체가 보안 경계: 재전송 60초 쿨다운, 시간당 5회 상한).
`sendViaAligo()`를 `supabase/functions/_shared/aligo.ts`로 뽑아 send-alimtalk와 공유.
CI/QA용 우회(`PHONE_OTP_TEST_BYPASS_PREFIX` 시크릿 — 이 접두사로 시작하는 번호만 실제
발송 없이 코드를 응답에 실어줌, 전역 플래그가 아니라 접두사 한정이라 운영/개발이 같은
Supabase 프로젝트를 쓰는 이 환경에서도 안전) — `tests/e2e/production-readiness/
member-full-lifecycle.spec.ts`가 이 우회로 실제 회원가입 UI를 그대로 통과하도록 갱신.

`app/login/page.tsx`(이메일 가입), `app/components/SessionWatcher.tsx`(소셜 가입 후
전화번호 입력 모달) 양쪽에 인증번호 받기/확인 UI + 재전송 쿨다운 추가, 신규
`lib/phoneVerification.ts`(`sendPhoneOtp`/`verifyPhoneOtp`). `npm run build`/
`npm run test`(262개) 통과.

**대표님이 해야 하는 것(코드로 대체 불가)**: SQL 2개(`add_phone_verification.sql` →
`fix_accounts_require_phone_verification.sql` 순서로) SQL Editor 적용, `supabase
functions deploy send-alimtalk`(공용 모듈 반영)/`send-phone-otp`(신규) 배포,
`supabase secrets set PHONE_OTP_TEST_BYPASS_PREFIX=0100000`로 CI 우회 활성화(운영에는
영향 없음, 이 접두사로 시작하는 실제 번호는 없다고 가정). 카카오 "인증번호 안내" 템플릿
승인 전까지는 SMS로 나가고, 승인되면 `ALIGO_OTP_TEMPLATE_CODE` 시크릿만 추가하면 코드
변경 없이 알림톡으로 전환됨.

## 2026-09-05 — 마이페이지 "내 정보 관리" 신설, "계정 설정" 흡수·제거

`/settings/account`("계정 설정")를 없애고 `/mypage/info`("내 정보 관리")로 통합. 기존
비밀번호 변경·회원 탈퇴 로직은 그대로 이식(변경 없음), 그 위에 회원정보 조회 섹션(이름/
이메일/휴대폰번호, 읽기 전용)을 신설(`lib/mypage.ts`의 새 `fetchMyAccountInfo()` — 기존
`getMyContext()`는 manager_centers/profiles까지 같이 조회해 무거워 이 화면 전용으로 가벼운
조회 함수를 새로 뽑음). `app/mypage/page.tsx`의 "설정" 섹션에서 "계정 설정" 메뉴 제거, "내
정보" 섹션에 "내 정보 관리" 메뉴 추가. `/settings/account`를 참조하던 테스트 3개
(`tests/unit/designSystem.contract.test.ts`, `tests/e2e/auth/account-settings.spec.ts`,
`tests/e2e/production-readiness/member-full-lifecycle.spec.ts`)도 새 경로로 갱신. 이름/
휴대폰번호 수정 기능은 이번 범위에 없음(휴대폰번호 변경은 별도 진행 중인 휴대폰 인증
기능과 엮이는 게 자연스러워 그쪽 작업으로 미룸, docs/TODO.md 참고).

**같은 날 후속 수정 2건**: (1) 회원정보 조회 섹션을 `<br>` 구분 텍스트 대신 앱 전역에서
이미 쓰는 `.admin-card`/`.admin-row` 라벨-값 카드 패턴으로 교체, 나머지 섹션 제목도
`.menu-section-label`로 통일해 화면 전체 톤을 맞춤(사용자 피드백). (2) 네이버/카카오
로그인 사용자는 이메일 자리에 `*.socialauth.invalid` 합성 식별자가 그대로 노출되던 것을
수정 — Auth 이메일/로그인 구조(DEC-004, 합성 이메일 자체)는 전혀 안 건드리고, 이 화면이
"보여주는 값"만 `user_metadata.naver_email`(카카오는 `kakao_email`이 있는 경우에 한해)로
바꿔치기하도록 `displayEmail()` 헬퍼 추가. 실제 이메일이 없으면(현재 카카오는 이메일
scope 자체를 안 받아와 항상 없음) 합성 이메일 대신 "-"로 표시.

## 2026-09-04 — 서비스명 "우리동네 클래스" → "모하빗" 전면 교체

앱 이름을 "모하빗"으로 확정(대표님 결정) — Capacitor 앱 이름(`capacitor.config.ts`,
iOS `Info.plist`의 `CFBundleDisplayName`, Android `strings.xml`의 `app_name`),
브라우저 탭 타이틀(`app/layout.tsx` metadata — 그동안 Next.js 기본값 "Create Next App"
그대로 방치돼 있던 것도 이 김에 정정), 로그인 화면 로고 텍스트, 마이페이지 캘린더(.ics)
내보내기 PRODID, 법적 페이지(`/legal/privacy`, `/legal/business`, `/legal/refund`)의
"서비스명"을 전부 교체. **단, `/legal/business`의 "상호"(사업자등록증상 등록명)는 그대로
"손장욱" 유지** — 상호 변경을 "모하빗"으로 신청했으나 2026-09-04 기준 세무서 처리 아직
진행 중이라, 실제 사업자등록증에 반영 확인되기 전까지는 법적 정확성을 위해 안 바꿈(완료
확인되면 그때 이 필드만 마저 교체).

## 2026-09-04 — Capacitor 커스텀 도메인 반영 + 앱 아이콘

커스텀 도메인 `https://mwhabit.com` 연결 완료로 `capacitor.config.ts`의 `server.url`을
임시 Vercel 도메인에서 교체(실제 배포 응답 확인함). 대표님이 ChatGPT로 만든 앱 아이콘
(`assets/icon.png`, 1024x1024, 알파채널 없음)을 `npx @capacitor/assets generate`로
iOS/Android 전체 사이즈 생성(별도 커밋, PR #116) — 이 항목은 도메인 교체만 별도 기록.

## 2026-09-04 — 홈 화면 비회원 UX 정리 + 로그인 필요 화면 디자인 통일

홈 화면 하단에 상시 노출되던 사업자정보 텍스트 블록(주소·전화번호 포함)을 링크 4개만
남기고 제거 — 대표님 자택 주소가 그대로 공개돼 있던 부분을 없앰(상세 정보는
`/legal/business`에서 계속 확인 가능, 비회원도 접근 가능해 법적 표시 의무는 유지).
비로그인 상태에서는 "곧 시작하는 클래스"/"내 수강권으로 예약 가능" 섹션을 숨김(종목
둘러보기·센터 정보·내 주변 센터 검색은 비회원도 그대로 이용 가능, 예약 관련 개인화
목록만 가입 유도). `/reservation`의 "로그인이 필요해요" 화면이 전용 CSS 없이 방치돼
있던 것을 발견 — 앱 전역에서 쓰는 공용 `EmptyState`/`ErrorState` 컴포넌트(`/checkout`
등에서 이미 쓰는 것과 동일)로 교체해 디자인 일관성 확보.

이 저장소는 2026-07-26 `Initial commit`에 그 이전까지 개발된 기능이 통째로 들어왔습니다
(초기 개발은 zip 파일 전달 방식으로 진행됨 — `SETUP_INSTRUCTIONS.md` 참고).
따라서 **초기 스냅샷 이전의 기능별 이력은 Git 커밋만으로 알 수 없으며**, 이후 변경은 실제 commit과 아래 재구성 기록을 함께 확인해야 합니다.

아래는 두 가지 근거를 함께 사용해 재구성한 변경 이력입니다.
1. **Git 커밋 로그** (2026-07-26 이후, 실제 날짜 있음)
2. **SQL 마이그레이션 파일 + `TEST_CHECKLIST*.md` 문서**에 남아 있는 롤아웃 순서 (날짜 없음, 상대적 순서만 확인 가능)

## 2026-09-04 — Capacitor로 iOS/Android 네이티브 앱 래핑 1단계(엔지니어링 기반 완료)

로드맵 9단계(App Store/Google Play 출시) 착수. 앱 전체가 서버 렌더링/API 라우트를 쓰는
동적 구조라 정적 export가 불가능해, 실제 배포된 프로덕션 사이트(`https://booking-app-nu-lemon.vercel.app`,
임시값 — 커스텀 도메인 확정되면 `capacitor.config.ts` 한 줄만 교체)를 그대로 WebView에
띄우는 `server.url` 모드로 Capacitor를 붙임. 번들 ID `com.mwhabit.app` 확정(스토어 최초
제출 전까지는 자유롭게 변경 가능).

기존 웹푸시(VAPID, `add_web_push.sql`)는 iOS 네이티브 WebView(WKWebView)에서 아예 동작
안 해 `native_push_tokens` 테이블(`add_native_push_tokens.sql`, `push_subscriptions`와
동일한 RLS 패턴)을 신설하고, `supabase/functions/send-web-push`를 확장해 같은
`notifications.pushed_at` 큐를 웹푸시와 FCM(iOS/Android 통합) 양쪽으로 함께 발송하도록
함(새 Edge Function을 안 만들고 기존 파이프라인 재사용 — 알림톡/SMS용 별도 파이프라인
`notification_rules`는 성격이 달라(센터별 과금 트리거) 이쪽을 확장하지 않기로 함). 신규
`lib/nativePush.ts`(`lib/webPush.ts`의 네이티브 버전)와 `app/components/CapacitorBootstrap.tsx`
(상태바/스플래시 초기화 + 푸시 탭 딥링크, 웹 배포에서는 완전 no-op) 추가,
`app/settings/notifications/page.tsx`가 `Capacitor.isNativePlatform()`으로 웹/네이티브
푸시를 자동 분기.

Kakao/Naver(커스텀 Edge Function)와 Google/Apple(Supabase `signInWithOAuth`) 소셜
로그인이 전부 풀페이지 리다이렉트 방식이라, Capacitor의 `server.allowNavigation`에 해당
외부 도메인과 Supabase 프로젝트 도메인(`bxntqggkfwnhcczsbqtj.supabase.co`)을 전부
allowlist로 추가(코드 변경 없이 설정만).

`npx cap add ios`/`npx cap add android`/`npx cap sync` 전부 Xcode.app·Android Studio
설치 없이 CLI만으로 성공(로컬엔 Xcode Command Line Tools만 있고 전체 Xcode.app·Android
SDK는 없음, 확인됨) — 실제 빌드/서명/시뮬레이터·실기기 테스트는 대표님이 두 도구를
설치해 직접 진행해야 함. `npm run build`/`npm run test`(262개) 전부 통과 확인.

## 2026-09-04 — `/legal/refund` AI 법률 검토 후 문구 정정 (계산 로직은 미변경)

24시간 자체 환불 기준을 "법정 기준을 대체하는 것"처럼 읽히던 문구를 "법정 기준에 더해
추가로 제공하는 혜택"으로 명확히 정정. 체육시설업 등록 센터는 공정거래위원회 소비자분쟁
해결기준이 우선 적용될 수 있다는 안내 추가. 계좌이체 환불을 "승인취소"로 잘못 표현한
부분도 "재입금"으로 정정. 정확한 산정 퍼센트는 법무사 확인 전까지 하드코딩하지 않음 —
`docs/TODO.md`에 확인 필요 사항 기록.

## 2026-09-04 — `/legal/business` 고객센터 이메일 반영

`이메일: 준비 중`을 대표님 실제 이메일(`sonjw222@naver.com`, 개인 이메일)로 교체. 법적으로
사업자 전용 도메인 이메일이어야 한다는 요건은 없어 문제없음 — 추후 여유 생기면 전용
이메일로 교체 권장(스팸 유입/CS 위임 편의).

## 2026-09-04 — 수동 정산 도구(센터 정산계좌 + 운영자 CSV 내보내기) + 결제 기능 출시 전 게이트

Toss 지급대행(Payouts) 문의 결과 월 고정 30만원+VAT(1,000건 초과 시 건당 100원)로 확인되어,
계약 전까지 은행 대량이체 기능으로 대체할 수동 정산 도구를 구축. `center_settlement_accounts`
테이블 신규(센터별 정산계좌, 오너 본인+운영자만 RLS로 조회 가능 — `centers`가 승인된 센터를
비로그인 상태에서도 공개 조회하도록 RLS가 걸려 있어 계좌 정보를 거기 두지 않고 분리),
`/manager/settlement`에 계좌 입력/수정 섹션 추가(오너 자가 등록), `/admin/settlement` 신규
(운영자 전용, 기간별 센터별 실결제 합계 집계 후 계좌 미등록 센터 경고 + CSV 내보내기).
집계는 `admin_center_settlement_summary`(security definer) RPC로 처리 — `payments` 테이블의
원본 SELECT 권한은 그대로 두고(운영자도 직접 조회 불가한 기존 RLS를 넓히지 않음) 집계 결과만
반환. 최초 버전은 아직 쓰이지 않는 `settlement_status` 컬럼으로 필터링해 항상 빈 결과만
나오는 버그가 있었고, 이미 채워지고 있는 `payment_provider` 컬럼(toss/portone만 정산 대상,
mock/수기는 제외) 기준으로 수정(`fix_admin_settlement_summary_use_payment_provider.sql`).
날짜 범위 기본값이 `toISOString()`의 UTC 변환 때문에 KST 자정 부근에 하루 밀리던 버그도
로컬 날짜 포맷 함수로 수정.

동시에, Toss 실운영 심사 기간(통상 2~3주 이상) 동안 결제 기능 없이 먼저 출시할 수 있도록
`PG_CHECKOUT_ENABLED` 플래그 추가(`NEXT_PUBLIC_PG_CHECKOUT_ENABLED`, 기본 꺼짐). 꺼진 상태에서는
체크아웃 화면에 직접결제(센터 현장 결제)만 노출되고 자동 선택되며, 온라인 결제 준비 중 안내
배너가 표시됨. 심사 통과 후 이 환경변수만 켜면 카드/카카오페이/토스페이/계좌이체가 다시
열리고 코드 변경은 필요 없음(`NEXT_PUBLIC_BILLING_ENABLED`/`NEXT_PUBLIC_PAYOUTS_ENABLED`와
동일한 패턴).

## 2026-09-02 — 종목 아이콘을 사용자 제공 일러스트로 전면 교체

기존 UiIcon 단색 라인 아이콘 대신, 사용자가 준 그리드 이미지에서 8개 종목 아이콘을
자동으로 크롭(원형 배경 포함, 라벨 텍스트는 제거)하고 테니스 아이콘 1개를 추가로
잘라 `public/icons/categories/*.png`(9개)로 저장. 홈 화면 "종목 둘러보기" 그리드(기본
8개 + "전체 종목" 펼침의 테니스)와 로그인 화면 히어로의 미니 아이콘 4개(필라테스/
피겨/수영/골프)를 이 이미지로 교체. 아직 이미지가 없는 새 카테고리는 기존 UiIcon
폴백으로 자동 전환(`app/page.tsx`의 `CATEGORY_IMAGES` 매핑에 없으면 `cat.icon`으로
폴백). "곧 시작하는 클래스" 목록의 사진 없는 썸네일(`home-class-photo`, 브랜드
그라데이션 배경)은 디자인 맥락이 달라 기존 단색 아이콘 그대로 유지.

## 2026-09-02 — 센터 정산계좌(Toss 지급대행) 1단계: DB/화면만 (Toss 계약 확정 전)

Toss 지급대행 계약 문의 답변을 기다리는 동안, 계약과 무관하게 미리 할 수 있는 부분만
진행(`add_center_platform_subscription.sql`의 "계약 심사 대기 중엔 DB/RLS/화면만 완성해
플래그로 잠근다" 패턴 재사용). `center_payout_accounts`(센터별 정산계좌 상태, 계좌
전체번호는 저장 안 함) 테이블 신규, `payments.settlement_status` 컬럼 추가(전부
`not_applicable`로 백필, 실제 전이 로직은 계약 확정 후 별도 구현 — 결제 확정 함수는
전혀 안 건드림), 신규 센터 생성 시 기본 행 트리거(`security definer`로 처음부터 작성,
`center_subscriptions` 트리거가 이걸 빠뜨렸다가 나중에 고친 전례 재사용). 매니저 화면
`/manager/settlement`(오너 전용, "계좌 등록" 버튼은 `NEXT_PUBLIC_PAYOUTS_ENABLED` 꺼진
동안 비활성화) + 관리 홈 메뉴 추가.

작업 중 결제수단 구조를 코드로 다시 확인해 정정: 신용카드·카카오페이·토스페이·**계좌이체**
4개 전부 Toss 결제창을 거쳐 플랫폼 가맹점으로 수납되고(`app/checkout/page.tsx`의
`TOSS_SUPPORTED_METHODS`), **직접결제(센터 현장 결제) 1개만** 회사를 거치지 않는다 —
계좌이체를 직접결제와 같은 그룹으로 잘못 적어뒀던 `/legal/terms`, `/legal/refund` 문구를
바로잡음. `/manager/settlement` 진입 시 `ManagerChrome`의 전역 타이틀이 "관리자"로 뜨던
버그(신규 라우트를 `TITLES` 맵에 안 넣어서 생김, 다른 신규 라우트에서도 반복된 패턴)도
같이 수정.

## 2026-09-02 — 홈 화면 "전체 종목" 클릭 시 검색창 대신 나머지 종목 인라인 펼치기

기본 8개 밖에 있는 종목(예: 테니스)을 보려면 "전체 종목"을 눌러 `/search`로 이동해야
했는데, 사용자 요청으로 같은 화면에서 나머지 종목만 그 자리에 펼쳐 보여주도록 변경
(`app/page.tsx`, `showAllCategories` 토글 상태 추가, 나머지가 없으면 버튼 자체를 숨김).

## 2026-09-02 — 법적/사업자 페이지 신설 + 회원가입 필수 동의 추가 (Toss 실운영 신청 준비)

사업자등록 완료 + Toss Payments 실운영 신청 진행에 맞춰, 서비스에 전혀 없던 이용약관/
개인정보처리방침/사업자정보/환불·취소 정책을 실제 접근 가능한 페이지로 신설했다
(`/legal`, `/legal/terms`, `/legal/privacy`, `/legal/business`, `/legal/refund`).
전자상거래법상 사업자정보는 로그인 없이도 상시 노출돼야 해서 홈 화면(`app/page.tsx`)
하단에 푸터로도 추가했다. 마이페이지 "설정"에 "약관 및 정책" 진입 메뉴 추가.

작업 중 회원가입 화면(`app/login/page.tsx`)에 이용약관/개인정보처리방침 동의 절차가
이메일 가입·소셜 가입 어느 경로에도 전혀 없었다는 걸 발견해서(개인정보보호법상 필수
동의 절차 누락) 같이 추가했다 — 필수 동의 2개(이용약관/개인정보처리방침) + 선택 동의
1개(마케팅 수신), `submit()`/`handleSocial()` 양쪽에서 미동의 시 제출 차단.

내용상 결정 사항(사용자 확인, 2026-09-02):
- 회원 결제(카드/카카오페이/토스페이)는 각 센터가 아니라 플랫폼(대표 손장욱 개인사업자)
  명의 Toss 가맹점으로 직접 수납되고, 센터에는 별도 정산하는 구조를 그대로 유지하기로
  결정(센터별 개별 PG 계약은 온보딩 부담이 커서 배제) — 이 사실에 맞춰 통신판매중개자
  겸 결제대행자 지위로 문구를 작성했다. 정산 자동화(Toss 지급대행/Payouts)는 별도
  프로젝트로 설계만 먼저 진행(아래 TODO 참고), 그 전까지는 기존처럼 수기 정산 유지.
- 통신판매업 신고는 아직 안 되어 있어(사용자 확인) 사업자정보 페이지에 "신고 진행 중"으로
  표기 — 신고 완료 전에는 실제 유상 거래를 시작하면 안 된다는 점을 사용자에게 별도 고지함.
- 환불정책의 24시간 자체 기준이 법정 청약철회 기간(7일)보다 짧을 수 있다는 리스크를
  페이지 내 안내 문구로 명시(법무 검토 전까지 잠정).

## 2026-09-02 — manager_set_attendance() 예약취소 시 대기자 자동승격 누락 수정

무제한 횟수/기간 옵션 도입 후 대기예약 승격을 실측 검증하던 중 발견: 회원이
`/my-reservations`에서 직접 취소하면 `cancel_reservation()`이 불려 대기자가 정상
승격되지만(무제한 수강권 대기자 포함), **매니저가 대시보드 로스터(`/manager/classes`)에서
"예약취소" 버튼을 누르면 `manager_set_attendance()`가 불리는데 이 함수엔 취소된 예약의
수강권 횟수 복구만 있고 같은 수업의 대기자를 승격시키는 로직이 아예 없었다** — 실측으로
확인(확정자를 매니저가 취소해도 대기자가 "대기1"로 그대로 남고 새로고침해도 동일).
바로 위 2026-09-02 감사 항목에서 `manager_set_attendance()`를 "수강권 자체가 아니라
상품/출결 로직이라 무관"으로 판단했는데, 그건 remaining_count null-safety만 봤을 때
얘기고 **대기자 승격 로직 자체가 없다는 건 놓쳤다** — 이 정정 포함.

무제한 수강권에 국한된 문제가 아니라 매니저가 취소 버튼을 누르는 모든 경우에 해당하는
기존 결함(`fix_permission_manager_set_attendance.sql`, 2026-08-21부터 존재 — 이번
기간권/무제한권 배치와 무관한 별도 버그, QA 중 우연히 발견). `fix_manager_cancel_waitlist_promotion.sql`
(신규)로 `cancel_reservation()`과 동일한 승격 루프를 추가, 나머지 로직(권한 체크·상태
전환 제약·횟수 복구)은 그대로 둠. 매니저 대시보드에서 확정자 취소 → 무제한 수강권
대기자 즉시 확정 승격을 실측으로 재확인.

## 2026-09-02 — RLS 회귀 수정: messages/notification_logs 채널별 권한 분리 무력화 버그

`add_alimtalk_integration.sql`(2026-09-01)이 `messages`/`notification_logs`에 "센터 매니저면
전체 허용" 정책을 추가로 얹었는데, 이 두 테이블은 이미 2026-08-02/08-18에 채널별·권한별로
세분화된 RLS 정책이 적용돼 있었다(`message.sms.view`/`message.push.view` 권한 보유 여부로
채널마다 갈라서 봄). 새 정책이 그 위에 OR로 얹혀서 **권한 없는 스태프도 다른 채널의 발송
이력을 볼 수 있게 되는 보안 회귀**가 생겼다 — PR #113 CI의
`tests/integration/sec009-batch-a1-rls.test.ts`/`sec009-batch-a2-rls.test.ts`가 이걸 잡아냄
(2026-09-02). 애초에 이 두 테이블에 대한 실제 쓰기는 `evaluate_notification_rules()`
(security definer)와 `send-alimtalk` Edge Function(service_role)만 하므로 RLS를 우회해서,
이 정책 자체가 알림톡 기능에 필요하지도 않았다 — 원본 마이그레이션 파일에서 해당 정책
정의를 제거하고, 라이브 DB에는 별도 DROP POLICY로 되돌림.

## 2026-09-02 — 무제한 횟수/기간 옵션 도입에 따른 예약 핵심 로직 감사 + 버그 수정

전체 코드베이스에서 "무제한 횟수"(remaining_count null)/"기간 무제한"(expires_at null)과
충돌하는 곳을 감사했다(사용자 요청). 재정의 이력이 많은 핵심 함수(`reserve_class` 17번,
`reserve_with_membership` 3번, `cancel_reservation` 2번)는 실제 운영 DB에서
`pg_get_functiondef()`로 현재 정의를 확인한 뒤 그 위에만 고쳤다.

**발견한 버그(심각도 순)**:
1. **`reserve_class()`/`reserve_with_membership()`가 `m.remaining_count > 0`을 null 가드 없이
   써서, "무제한 횟수" 옵션 상품은 수강권 선택 화면엔 "사용 가능"으로 뜨지만 실제 예약
   시도는 거부됨** — 이번에 추가한 무제한 횟수 기능이 핵심 예약 흐름에서 아예 동작 안
   하던 셈. `add_reserve_functions_unlimited_pass_fix.sql`(신규)로 두 함수 + `cancel_reservation()`
   (대기자 재승격 시 같은 문제)까지 세 곳 다 null-safe하게 수정.
2. **수업매출 캘린더 매출 0원 버그**: `class_revenue_daily_summary()`/`class_revenue_for_date()`가
   "정기권 매출"을 `pass_type='period'`로만 판별하는데 새 방식 무제한 수강권은 `pass_type`을
   계속 `'count'`로 저장해서(하위호환 설계) 횟수제 버킷으로 잘못 분류되고 `total_count`가
   NULL이라 나누기 결과가 NULL → 매출 0원 집계. `add_class_revenue_unlimited_pass_fix.sql`
   (신규)로 `unlimited_pass=true`도 정기권 버킷으로 잡히게 수정.
3. **휴면(dormant) 복귀 시 만료일 연장 로직**이 `pass_type==='period'` 조건이라 새 방식
   수강권은 절대 연장 안 되던 버그(`lib/members.ts`) — `expires_at` 존재 여부로 조건 변경.

**문제 없음으로 확인(감사만, 수정 없음)**: `auto_book_membership()`(이미 null-safe),
`reserve_class_with_goods()`/`manager_set_attendance()`(수강권 자체가 아니라 상품/출결
로직이라 무관), `refundEligibility()`(expires_at 자체를 안 씀).

## 2026-09-01 — 상품(수강권/상품) 횟수·기간 옵션 확장 + 기존 발급 로직 버그 수정

**버그 수정**: `fulfill_order()`/`_issue_membership_and_record_payment()`(결제 완료 시 수강권을
실제로 발급하는 두 함수)가 전부 `pass_type: 'count'`, `expires_at: 60일 후`를 하드코딩하고
있어서 `products`의 실제 설정을 전혀 반영하지 않고 있었다(예: 상품을 기간권으로 만들어도
발급되는 수강권은 무조건 60일짜리 횟수권이었음). 이번에 두 함수를 실제 상품 설정을 읽도록
고쳤다 — 조사 시점에 `pg_get_functiondef()`로 운영 DB의 현재 정의를 직접 확인해 기존 권한
검증(SEC-116)·금액 검증(SEC-118)·자동예약 호출 로직은 그대로 보존했다.

**횟수+기간 동시 적용**: pass_type(count/period) 양자택일 대신 "횟수 무제한 여부
(`unlimited_pass`)" + "기간(`expiry_mode`: none/days/date)" 두 축의 조합으로 바꿨다(사용자
결정) — 예: 무제한+기간 설정=기간권 효과, 5회권+기간 설정=5회 다 안 써도 기간 지나면 자동
만료. 기간을 "특정 날짜"로 걸면 구매 시점과 무관하게 그 상품을 산 회원 전원이 같은 날짜에
만료(시즌권 효과). 기간 옵션을 꺼두면(기본값) 이제 **무제한**(기존 60일 하드코딩 대체) —
`memberships.expires_at`을 nullable로 바꿔 NULL=무제한을 표현. `add_product_expiry_options.sql`
(신규)에 스키마 변경 + 두 발급 함수 + `usable_memberships_for_classes()`(null-safe 가드 추가)
전부 포함. `notify_expiring_passes()`는 이미 `expires_at is not null`을 전제로 하고 있어 수정
불필요.

**UI**: 신규 공용 `app/components/ExpiryOptionField.tsx`(기간 옵션 토글 + N일/특정 날짜 선택,
기존 공용 `DatePicker` 재사용)를 `app/manager/membership-rules`(수강권 상품, 무제한 횟수
체크박스도 신규 추가)·`app/manager/goods`(상품, 기존 무제한 토글은 유지) 양쪽에 추가.

**표시 쪽 null 처리**: `expiresAt`을 보여주는 화면 전부(`app/mypage`, `app/manager/members`,
`app/manager/classes`, `app/manager/page.tsx`, `app/reservation`) "무제한" 라벨 또는 null-safe
정렬로 수정.

## 2026-09-01 — 자동 발송 규칙 트리거당 다중 생성 지원 + 목록 디자인 개선

**버그 수정**: product_id 필터를 추가했는데 `unique(center_id, trigger_type)` 제약이 그대로
남아있어서 트리거 타입 하나에 상품별로 여러 규칙을 못 만들었다(예: "10회권 잔여 2회 이하"를
만들면 "20회권 잔여 3회 이하"를 절대 추가할 수 없었음 — "새로 만들기" 드롭다운에서 이미 만든
트리거 타입이 통째로 빠지는 것으로 나타남). `add_notification_rule_multi_per_type.sql`(신규)로
`unique(center_id, trigger_type, product_id)` + "전체 수강권" 대상은 부분 유니크 인덱스로 하나만
허용하도록 변경. `lib/alimtalk.ts`의 저장 로직도 단일 upsert에서 존재 여부 확인 후 insert/update로
교체(부분 유니크 인덱스는 supabase-js의 onConflict 컬럼 목록만으로 못 맞춤).

**목록 디자인 개선**: 자동 발송 규칙·템플릿 관리 목록이 글자만 나열되던 것을, 이 앱 다른
화면(예약 이력, 상담고객 관리)에서 이미 쓰는 `.hist-item`(제목+부제+상태 배지) 패턴으로 통일.
템플릿은 승인 상태별 색상 배지(초안/대기/승인/반려) 추가.

## 2026-09-01 — 자동 발송 규칙에 특정 수강권(상품) 지정 기능 추가

한 센터가 "10회권"/"20회권"/"무제한 정기권"처럼 여러 상품을 팔면 "잔여 2회 이하" 같은 조건이
상품마다 의미가 다르다(무제한권엔 잔여횟수 개념 자체가 없음) — `add_notification_rule_product_filter.sql`
(신규)로 `notification_rules.product_id`를 추가해 규칙마다 특정 수강권 하나로 좁힐 수 있게 함
(NULL이면 기존처럼 전체 수강권 대상, 하위호환). `lib/passes.ts`의 기존 `fetchProducts()` 재사용,
birthday 트리거는 상품과 무관해 대상에서 제외.

## 2026-09-01 — 자동 발송 규칙 UX 재설계 + 횟수/기간 조합 조건 + 관리자모드 전환 버튼

**자동 발송 규칙 화면 재설계**: 5종을 항상 나열하던 방식이 "뭐가 실제로 켜져 있는지 한눈에
안 보인다"는 피드백을 받아 "만든 규칙만 목록에 표시 + 상단 '+ 새로 만들기'" 방식으로 변경.

**횟수/기간 조합 조건(절충안)**: 완전 자유 조건 빌더는 별도 큰 작업이라 보류하고, 기존
`threshold_count`/`days_before` 두 컬럼(신규 컬럼 아님)을 트리거 타입 상관없이 "필수+선택"
조합으로 같이 쓰게 함 — `add_notification_rule_count_filter.sql`(신규). count_low는 잔여횟수가
필수·기간이 선택, 나머지 기간형 3종은 기간이 필수·잔여횟수가 선택. 겸사겸사 count_low를
"정확히 N회"(=)에서 "N회 이하"(<=)로 바꾸고, 멱등 체크를 "오늘 하루"에서 "이 수강권 건당
한 번"(`messages.rule_membership_id` 신규 컬럼)으로 바꿔 매일 재평가해도 안전하게 함.

**UI 버그 수정**: `/manager/alimtalk/*` 신규 화면들이 "관리자"로만 뜨던 상단 타이틀 —
`ManagerChrome.tsx`의 경로별 제목표에 항목이 없어서 기본값으로 떨어진 것, 5개 경로 추가.
템플릿 관리·자동 발송 규칙 화면에 뒤로가기 버튼이 두 개(ManagerChrome 공통 버튼 + 페이지 자체
버튼) 보이던 것 — 페이지 자체 버튼 제거. 더보기 메뉴에서 "상담고객 관리"와 "알림톡" 아이콘이
겹쳐 보이던 것 — 알림톡 아이콘을 `bell`로 교체.

**관리자모드 전환 버튼**: 회원모드 홈 화면 오른쪽 위에 관리자모드로 바로 전환하는 버튼 추가
(`app/page.tsx`) — 관리자모드의 기존 "회원 화면으로" 버튼과 대칭. `manager_centers` 소속
여부(ACL-005 기준)로만 노출.

## 2026-09-01 — 소셜 가입 전화번호 버그 수정 + 알림톡 실연동·자동 발송·사진 첨부

**버그 수정**: `lib/authAccount.ts`의 `isSocialProvider()`가 `app_metadata.provider`만 봤는데,
카카오/네이버 로그인(`supabase/functions/kakao-login`·`naver-login`)은 실제 OAuth 후 Supabase
매직링크(이메일 OTP)로 세션을 만들어서 `app_metadata.provider`가 항상 `"email"`로 기록된다 —
그 결과 카카오/네이버 가입자 전원이 `isSocial=false`로 판정되어 휴대폰 번호 입력 모달
(`SessionWatcher.tsx`)이 한 번도 안 뜨는 버그가 있었다(실사용자 계정에서 확인). 두 로그인
함수가 계정 생성 시점에 세팅해두는 `user_metadata.provider`("kakao"/"naver")도 함께 보도록
수정. 기존 가입 계정은 그대로 두기로 함(사용자 결정) — 다음 로그인부터 자동으로 모달이 뜬다.

**알림톡(카카오 알림톡) 실연동 + 관리자 메뉴**: 플랫폼(sonjw) 단일 알리고 계정으로 전 센터를
대행 발송하는 구조로 진행(사용자 결정 — 센터별 수수료 정산 목적).
- `add_alimtalk_integration.sql`(신규) — schema.sql 13-8절에 정의만 되고 방치돼 있던
  `notification_rules`/`messages`/`notification_logs`를 살려서 RLS 추가, `messages.channel`에
  `'alimtalk'` 추가, `alimtalk_templates`(승인 템플릿) 테이블 신설, `message.alimtalk.view`
  권한 키 추가.
- `add_notification_rule_evaluators.sql`(신규) — `notify_expiring_passes()` 패턴을 확장한
  `evaluate_notification_rules()`로 잔여횟수 임박(count_low)/만료 임박/만료 후 재등록
  유도/정지 종료/생일 5가지 자동 발송을 매일 평가해 `messages`에 큐잉, `dispatch-alimtalk`
  pg_cron(1분마다, `add_web_push.sql`의 `dispatch-web-push`와 동일 패턴)이 Edge Function을
  호출해 실제 발송.
- `supabase/functions/send-alimtalk`(신규) — 알리고 API 실호출(코드는 완성, 실제 계정·템플릿
  승인은 아직 — `NEXT_PUBLIC_MESSAGE_PROVIDER=alimtalk`로 전환하기 전까지는 기존처럼 Mock).
  `lib/messaging/AlimtalkSmsProvider.ts` 스텁을 걷어내고 이 함수를 호출하도록 교체.
- 더보기 → 알림톡 메뉴(`app/manager/alimtalk/*`): 알림톡 보내기 / 자동 발송 규칙 / 템플릿
  관리 / 발신 설정 4개 화면 신규.
- 사진 첨부(UI/데이터 구조만, 사용자 결정 — 실제 이미지형 템플릿 심사는 다음 단계):
  `app/components/AlimtalkComposer.tsx` 신규 — 텍스트/사진 블록을 순서대로 쌓아 "텍스트→사진
  →텍스트" 구성 지원. 회원탭 발송 시트도 이 컴포넌트로 교체(로직 재사용). `alimtalk-images`
  Storage 버킷(`add_alimtalk_storage.sql`) 신규.

## 2026-09-01 — 회원탭 알림톡 발송 UI (필터/다중 선택 + 개별 발송)

카카오 알림톡/SMS 벤더 확정 전이라도 미리 UI를 준비해두기로 함(사용자 결정) — `/manager/members`
화면에 발송 UI를 추가했다. 실제 발송은 아직 안 됨(`lib/messaging/AlimtalkSmsProvider`가
벤더 미확정 스텁이라 호출 시 에러) — 지금은 `NEXT_PUBLIC_MESSAGE_PROVIDER`가 기본값
`mock`이라 `MockMessageProvider`가 콘솔 로그 + 가짜 성공 응답으로 화면 동작을 시뮬레이션한다.
벤더 확정 후 `AlimtalkSmsProvider`의 실제 API 호출 코드만 채우면 이 UI와 `lib/members.ts`의
`sendAlimtalkToMembers()`는 그대로 실제 발송에 쓸 수 있다.

- **개별 발송**: 회원 상세 시트 제목 줄에 "알림톡 보내기" 버튼 추가.
- **다중 선택 발송**: 툴바에 "알림톡 발송" 토글 → 목록에 체크박스가 나타나고(기존 등급/상태
  필터·검색과 함께 사용 가능), 하단에 고정 액션바("N명 선택됨" + 발송 버튼)가 뜬다. 전화번호가
  없는 회원은 발송 시 자동으로 건너뛰고 결과 토스트에 건수로 알려준다("N명 발송 · N명 번호
  없음 · N명 실패"). "전체 선택"/"전체 해제" 버튼도 별도로 추가 — 목록이 이미 등급/상태/검색
  필터가 적용된 결과라 "전체 선택"이 곧 "지금 필터링된 회원 전체 선택"이라, 필터로 좁혀둔
  대상에게 바로 일괄 발송할 수 있다(사용자 요청, 2026-09-01).
- 신규 `lib/members.ts`의 `sendAlimtalkToMembers()` — `lib/messaging`의 기존 Adapter
  Pattern(`getMessageService()`)을 그대로 재사용, 벤더/발송 로직과 무관하게 UI는 이미 완성.
- 실브라우저로 개별/다중 선택 발송 흐름 전부 육안 확인(선택 모드 하단 고정 바가 앱 하단
  네비게이션과 겹치던 것, 발송 시트가 그 바에 가려지던 것 등 두 가지 레이아웃 버그를
  확인 과정에서 바로 잡음). 사용자가 실제 화면 스크린샷으로 지적해 하나 더 발견: 하단
  고정 바의 "알림톡 발송" 버튼이 가로로 과하게 길었다 — `.primary-btn` 기본 스타일의
  `width:100%`를 `flex:none`만으로는 못 지워서(flex-basis가 width값을 그대로 가져감)
  버튼이 계속 늘어나 있었다, `width:auto` 명시로 수정.
- `npm run build`/유닛테스트 262개 통과.

**PR #112 CI에서 발견해 함께 고침**: 어제 배치의 `tests/e2e/checkout/real-toss-gateway-open.spec.ts`가
CI에서 실패했다 — `.github/workflows/*.yml`은 `NEXT_PUBLIC_TOSS_CLIENT_KEY`/
`NEXT_PUBLIC_PAYMENT_PROVIDER`를 secrets로 안 주기 때문에(의도적 — CI가 실제 결제
게이트웨이에 반복 접속하는 건 바람직하지 않음) CI 빌드는 항상 mock provider로 동작해
토스 iframe이 절대 안 뜬다. 처음엔 `process.env.NEXT_PUBLIC_PAYMENT_PROVIDER`를 미리 읽어
건너뛰려 했는데, 이 값은 Playwright가 띄우는 Next.js dev 서버(별도 프로세스, `.env.local`을
직접 읽음) 안에서만 유효하고 테스트 러너 자신의 프로세스에는 없어(로컬에서도 `undefined`
확인) 그 방식은 항상 건너뛰어버렸다 — 환경변수를 미리 판단하지 않고, 결제 버튼을 실제로
눌러본 뒤 "실제 게이트웨이 iframe"과 "mock 완료 화면" 중 무엇이 뜨는지로 사후 판단해서
mock이면 조용히 skip하도록 재작성.

## 2026-09-01 — 프로덕션 최종 QA(신규 계정 전체 생애주기) 중 발견: 가족 프로필 삭제가 예약 이력이 있으면 항상 실패 + 진도기록 화면 드롭다운 화살표 중복

"새 계정으로 처음부터 끝까지" Playwright 자동 QA(`tests/e2e/production-readiness/
member-full-lifecycle.spec.ts`, 회원가입→로그인→다중 프로필→구매→예약(계정 내 프로필
공유 수강권 확인)→취소→대기승격→환불→프로필 삭제→계정 탈퇴)를 새로 작성해 돌리다가
실제 버그 2건을 발견해 함께 고쳤다.

- **가족(비대표) 프로필 삭제 버그(P0급 UX)**: `lib/profiles.ts`의 `deleteProfile()`이
  `delete from profiles`를 그대로 날렸는데, `reservations.profile_id`가 cascade 없는
  일반 FK라서 그 프로필로 예약한 이력이 하나라도 있으면(취소된 것 포함) 무조건
  FK violation으로 실패했다 — 화면에는 "삭제에 실패했어요: update or delete on table
  \"profiles\" violates foreign key constraint ..." 원본 Postgres 에러가 그대로 노출됐다.
  즉 수업을 한 번이라도 예약해본 가족 프로필은 사실상 영구히 삭제할 수 없었다.
  사용자 결정(2026-09-01): 계정 탈퇴(`supabase/functions/delete-account`)와 동일한
  패턴으로 재설계 — 실제 행은 지우지 않고 개인정보만 익명화("삭제된 프로필") +
  `deleted_at` 기록. `reservations`/`memberships`/`orders` 등 이력은 그대로 남아
  매니저 쪽 매출·출석 통계, 전자상거래법상 보관 의무를 계속 만족한다. 신규
  `fix_profile_delete_soft_delete.sql`(`profiles.deleted_at` 컬럼 추가). 파급 범위:
  "내 프로필 중 어떤 걸로 행동할지" 조회하는 10개 지점(`lib/profiles.ts`/`center.ts`/
  `cart.ts`/`home.ts`/`inquiries.ts`/`navState.ts`/`mypage.ts`/`orders.ts`/`reviews.ts`/
  `reservations.ts`)에 `deleted_at is null` 필터 추가 — 반대로 "내 포인트 내역"/"내 예약
  캘린더"처럼 **과거 이력을 보여주는** 조회(`mypage.ts`의 `fetchMyPointHistory`/
  `fetchMyReservationsForCalendar`)와 매니저의 회원 조회(`lib/members.ts`)는 의도적으로
  그대로 둠(삭제된 프로필도 "삭제된 프로필"이라는 이름으로 과거 기록에는 계속 보여야
  하므로 — 계정 탈퇴 배치가 세운 것과 같은 원칙).
- **회원 진도기록(`/manager/progress/record`) "기록할 회원" 드롭다운 화살표 2개 표시**:
  `.progress-member-select`가 수동으로 `<span className="select-chevron">⌄</span>`을
  추가로 그렸는데, 이 select가 이미 `.input-field` 클래스로 배경이미지 화살표를 자체
  내장하고 있어("A single select language across manager forms" 공용 스타일) 화살표가
  겹쳐 보였다. 중복 span과 완전히 죽어있던(카스케이드에서 항상 밀리는) CSS 규칙 2벌
  제거.
- 신규 회귀: `tests/e2e/production-readiness/member-full-lifecycle.spec.ts`(신규 계정
  전체 생애주기, 프로필 공유 수강권 포함), `tests/e2e/checkout/real-toss-gateway-open.spec.ts`
  (카드 결제 시 실제 토스 결제 게이트웨이가 열리는지 — 이 dev 환경은 `NEXT_PUBLIC_
  PAYMENT_PROVIDER=toss`가 실제로 켜져 있어 Mock이 아님을 확인, 카드입력 자동화는
  범위 밖으로 명시).
- 이 과정에서 재확인한 기존 설계: `fix_usable_memberships_shared.sql`(라이브 확정)에
  따라 수강권은 "산 프로필 전용"이 아니라 계정 내 모든 프로필이 공유하고, 실제 사용
  시점에만 그 프로필로 묶인다 — 처음엔 "가족 프로필은 수강권이 없어 예약이 막힐 것"으로
  잘못 가정했다가 QA 실행 중 실제 동작(공유돼서 예약 성공)을 보고 테스트를 바로잡음.
- `npm run build`/유닛테스트 262개, e2e 회귀(auth/reservation/checkout 24개) 통과.

## 2026-08-31 — SEC-118: 주문 금액 서버 검증 + 환불/양도 수강권 유령 잔여횟수 방지

브랜치 정리 작업 중 `security/p0-batch-consolidation`(이전 세션이 남긴 미병합 브랜치)을
조사하다가, 아직 패치되지 않은 채 라이브에 남아 있던 두 가지 진짜 보안/정합성 버그를 발견해
새로 설계·구현했다(그 브랜치를 그대로 재적용하지 않고, 이번에 실제로 활성화된 포인트 결제
기능까지 반영해 처음부터 다시 설계함).

- **SEC-118(P0) — 주문 금액 위변조**: `lib/orders.ts`의 `createOrder()`가 클라이언트가
  계산한 `amount`를 그대로 저장하고, `confirm_test_payment`/`confirm_real_payment`가
  공유하는 `_issue_membership_and_record_payment()`는 그 금액을 검증 없이 그대로 믿고
  즉시 수강권을 발급했다(사람 검토 단계 없음) — 로그인한 회원이 임의 금액으로 주문을 만들고
  자기 주문에 `confirm_test_payment`를 호출하면 그 금액 그대로 수강권이 나갔다.
  `fulfill_order()`(매니저 수동 승인 경로)는 TODO.md P1-5 조사에서 이미 라이브에 자체
  가격 검증이 들어가 있는 게 확인됐지만(이 취약점 계열에 "SEC-118"이라는 이름이 처음
  쓰인 곳), 사람 검토 없이 자동 승인되는 이 경로는 그 조치 대상이 아니었고 실측 확인해도
  여전히 뚫려 있었다. 신규
  `fix_orders_amount_server_verification.sql`: `_issue_membership_and_record_payment()`가
  `주문금액 = 상품가 - 검증된 쿠폰할인 - 사용포인트`를 확인하도록 수정. 쿠폰은
  `app/checkout/page.tsx`의 하드코딩된 데모 쿠폰(WELCOME=5000/FIGURE10=10000)만 서버가
  신뢰. **설계 중 직접 발견한 2차 구멍**: 처음에는 `orders.points_used`를 클라이언트 주장
  그대로 믿으려 했는데, 그러면 `use_points()`를 한 번도 호출하지 않고 `points_used`만
  큰 값으로 주장해 금액을 임의로 낮출 수 있었다 — `point_transactions`에 `order_id`
  연결 고리를 추가하고 `use_points()`가 그 주문번호로 실제 차감 행을 남기도록 바꿔서,
  "이 주문번호로 실제 차감됐는지"를 직접 확인하는 방식으로 다시 설계했다(`lib/reviews.ts`
  `usePoints()`에 `orderId` 인자 추가, `app/checkout/page.tsx`는 주문을 먼저 만들고 그
  id로 포인트를 쓰도록 순서 변경). `fulfill_order()`(매니저 수동 승인 경로)는 사람 검토가
  이미 있어 이번 배치 범위 밖. 회귀/신규 테스트: `tests/integration/order-amount-verification.test.ts`.
- **환불/양도 수강권 유령 잔여횟수**: `cancel_reservation()`이 확정 예약을 취소할 때
  그 수강권의 `remaining_count`를 상태 확인 없이 무조건 +1 했다 — 그 사이 수강권이
  환불(`refunded`, 돈 이미 정산됨)되거나 양도(`transferred`, 소유권 이전됨)됐어도 그대로
  복구돼 프로덕션에서 실제로 "유령 잔여횟수"가 발생한 사례가 있었다. 신규
  `fix_cancel_reservation_refunded_membership_ghost_count.sql`: 환급 UPDATE에
  `status not in ('refunded', 'transferred')` 조건 추가(`active`/`paused`/`expired`는
  기존과 동일하게 그대로 환급 — 정당한 케이스라 범위에서 제외). 회귀/신규 테스트:
  `tests/integration/cancel-reservation-refunded-membership.test.ts`.
- 두 SQL 모두 CLAUDE.md 규칙대로 기존 파일을 고치지 않고 새 `fix_*.sql`(+ 짝
  `rollback_*.sql`)로 작성. 적용은 사용자가 Supabase SQL Editor에서 직접 실행.

## 2026-08-31 — 로그인 복귀 기능 QA 강화 + 버튼 디자인 통일 + 장바구니 담기 화면 누락 수정

바로 앞 배치("로그인 후 하던 작업 이어가기")에 대한 사용자 요청으로 시나리오별 Playwright
자동 QA를 철저히 돌리고, 버튼 디자인도 앱 전체 스타일에 맞췄다.

- **버그 발견**: 장바구니 시나리오를 자동 QA로 실제로 돌려보니(가정이 아니라) `/cart`를
  그냥 열람하는 것만으로는 "로그인이 필요해요"가 뜨지 않았다 — `fetchCart()`는 인증 확인
  없이 바로 `cart_items`를 조회하고, RLS가 비로그인 요청에 조용히 빈 배열만 돌려줘 그냥
  "장바구니가 비어 있어요"로만 보였다. 실제로 이 에러가 나는 지점은 **센터 상세 화면에서
  "담기" 버튼을 눌렀을 때**(`handleAddCart` → `addToCart` → `myProfileId()`)였다 —
  `app/center/[id]/page.tsx`에는 애초에 "로그인 하러 가기" 버튼 자체가 빠져 있었음(신규
  발견, 추가함).
- **디자인**: `.error-toast-action`을 반투명 칩에서 `.primary-btn`과 같은 시각 언어(14px
  라운드, 800 굵기)로 다시 그렸다 — 흰 배경 + danger색 글자로 토스트의 붉은 배경 위에서도
  자연스럽게 어울리도록.
- **신규 E2E** `tests/e2e/auth/post-login-return.spec.ts`(4개 시나리오, 전부 실제 이메일
  로그인 왕복): 결제 화면, 센터 상세 "담기"(장바구니), 예약 화면, 그리고 `next` 없이
  일반적으로 로그인했을 때 여전히 홈으로 가는지(회귀 확인). 소셜 로그인(구글/카카오/
  네이버/애플)은 외부 provider라 자동화 범위 밖 — 다섯 갈래가 전부 같은 홈 착지점에
  모이므로 이메일 경로가 그 착지점 로직을 대표해서 검증한다.
- `npm run build`/유닛테스트 262개 통과.

## 2026-08-31 — 로그인 후 하던 작업 이어가기(결제/장바구니/예약 공통)

바로 앞 배치에서 추가한 "로그인 하러 가기" 버튼을 누르면 로그인 후 항상 홈으로만 돌아가
원래 하던 작업(결제/장바구니 담기/예약)을 처음부터 다시 해야 했던 문제 — `lib/postLoginReturn.ts`
신규로 일반화했다. `/login?next=<원래 경로+쿼리>`로 들어오면 그 값을 세션스토리지에 담아두고,
이메일/구글/애플/카카오/네이버 다섯 로그인 경로가 전부(형태는 제각각이어도) 결국 홈에
도착하도록 이미 통일돼 있는 점을 이용해 `app/page.tsx`의 로그인 확인 시점 한 곳에서만
실제 이동을 처리한다(다섯 갈래 각각을 손댈 필요 없음). 오픈 리다이렉트 방지를 위해
"/"로 시작하는 내부 상대경로만 허용.

적용한 곳: `app/checkout/page.tsx`(결제), `app/cart/page.tsx`(장바구니, 새로 버튼 추가),
`app/reservation/page.tsx`(예약 — 원래 있었지만 아무 데도 안 쓰이던 죽은
`/login?next=/reservation` 링크를 실제로 동작하게 고침). 신규 유닛테스트
`tests/unit/postLoginReturn.test.ts`(오픈 리다이렉트 방지 포함 4개), 실브라우저로 전체
왕복(비로그인 → 결제 시도 → 로그인 → 원래 결제 화면 복귀) 확인. `npm run build`/유닛테스트
258개 통과.

## 2026-08-31 — 결제 화면 "로그인이 필요해요" 에러에 로그인 이동 버튼 추가

사용자 스크린샷 피드백: 비로그인 상태로 결제를 시도하면 "로그인이 필요해요" 에러 토스트만
뜨고 로그인 화면으로 갈 방법이 없었음(직접 로그인 메뉴를 찾아가야 함). `app/checkout/page.tsx`
의 에러 토스트가 이 에러일 때만 아래에 "로그인 하러 가기" 버튼을 추가로 보여주도록 수정
(`/login`으로 이동). 다른 화면들이 공유하는 `.error-toast` 기본 레이아웃은 그대로 두고,
새 조합 클래스(`.error-toast-with-action`)에서만 줄바꿈을 허용해 다른 곳에 영향 없음.
실브라우저로 확인(에러 표시 → 버튼 클릭 → `/login` 이동). `npm run build`/유닛테스트 254개 통과.

## 2026-08-31 — 모바일 화면 겹침 버그 2건 수정

사용자 스크린샷 피드백:

1. `/my-reservations`(내 예약)에서 "예약 확정" 배지와 "취소" 버튼 텍스트가 살짝 겹쳐 보임.
   원인: `.hist-cancel-btn`이 탭 영역을 넓히려고 `margin-top: -10px`를 쓰는데, 부모
   `.hist-right`가 `gap: 6px`인 flex column이라 실제 간격이 `6px - 10px = -4px`(겹침)가
   됐다. `margin-top`만 `0`으로 되돌려 수정(좌/하단 음수 마진은 유지 — 탭 영역 확장 의도는
   그대로 살림).
2. `/reservation`(예약, 수업 선택 화면) 상단의 "전체 센터" 텍스트와 그 옆 드롭다운 화살표가
   겹쳐 보임. 원인: 예전에 `<select>` 기반이었던 센터 선택 UI의 CSS(`.cal-center-pick b {
   position:absolute; right:12px; }`)가 지금의 `button > span + b` flex 구조로 리팩터된
   뒤에도 같은 셀렉터라 그대로 적용되고 있었음(실제로 `<select>`를 쓰는 곳은 이제 이 파일
   어디에도 없음, 죽은 스타일). 새 flex 규칙에 `position: static`을 추가해 화살표가 다시
   flex 흐름을 따르도록 수정.

두 건 다 실브라우저(모바일 뷰포트)로 스크린샷 재확인. `npm run build`/유닛테스트 254개 통과.

## 2026-08-31 — P0-1 마무리: 계좌이체 + 직접결제(센터에서 결제) 추가

토스 결제수단에 마지막 두 개(계좌이체/직접결제)를 추가해 checkout의 5개 결제수단이 전부
동작한다.

- **계좌이체**: `TossPaymentProvider`가 `method:"TRANSFER"`로 요청하도록 확장. 실브라우저
  검증 중 버그 2건 발견·수정: (1) `main` 병합 과정에서 `window.TossPayments` 전역 타입이
  이 기능과 센터 플랫폼 구독 빌링(P0-8) 양쪽에서 독립 선언돼 충돌하던 것을 `lib/tossSdk.ts`
  공용 선언으로 해결, (2) 토스 v2 SDK가 `card: undefined`처럼 값만 비운 키도 거부한다는 걸
  실측 확인(`"card는 정의되지 않은 파라미터입니다"`) — 키 자체를 조건부 스프레드로 넣도록
  수정. 이후 실제 게이트웨이의 "퀵계좌이체"(휴대폰번호 입력) 화면까지 정상 진입 확인.
  회귀 방지용 `tests/unit/TossPaymentProvider.test.ts` 신규(4개).
- **직접결제(센터에서 결제)**: PG를 거치지 않는 별도 흐름 — 주문만 pending으로 접수하고
  매니저가 기존 "미발급 주문" 화면에서 결제 확인 후 수동 발급(`fulfill_order` 무변경).
  완료 화면 문구도 "결제 완료"와 구분해 "주문이 접수됐어요"로 표시. 신규 E2E
  `tests/e2e/checkout/direct-payment.spec.ts`로 주문 상태/무provider/미발급을 확인.
- `npm run build`/유닛테스트 258개 통과. 자세한 내용은 `docs/TODO.md` P0-1 참고.

## 2026-08-26 — P0-1 후속: 토스 결제수단에 카카오페이/토스페이 추가

`CreatePaymentInput.easyPay`(`"KAKAOPAY"|"TOSSPAY"`) 추가, `TossPaymentProvider`가
`requestPayment()`에 `card:{flowMode:"DIRECT", easyPay}`를 넘겨 그 간편결제 창으로 바로
이동시키도록 구현. `app/checkout/page.tsx`의 결제수단 차단 가드를 카드 전용에서
카드/카카오페이/토스페이 3종 허용으로 확장(계좌이체/직접결제는 아직 미지원, 계속 차단).
Playwright로 3종 전부 실제 결제사 게이트웨이 진입까지 자동 재현해 검증(카카오페이→
online-payment.kakaopay.com, 토스페이→pay.toss.im, 카드→토스 카드 선택 화면). `npm run
build` + 유닛테스트 246개 재확인 통과.

## 2026-08-25 — P0-1 후속: 실 QA 중 발견한 토스 결제 실패 원인 2건 수정 (SDK v1→v2, 키 종류 착오)

SQL 적용 후 사용자가 실제 결제 버튼을 눌러보니 매번 `COMMON_ERROR`(처리 중 오류가
발생했습니다)로 실패. Playwright로 로그인→체크아웃→결제 클릭을 직접 재현하고 네트워크
요청을 캡처해 근본 원인 규명: (1) `js.tosspayments.com/v1` SDK가 내부 "v1-adapter" 호환
레이어에서 `customerKey`를 모든 요청에 고정 리터럴로 보내던 결함 — v2 SDK
(`js.tosspayments.com/v2/standard`)로 전환, `TossPaymentProvider`를 v2 API
(`payment({customerKey}).requestPayment(...)`, `amount:{value,currency}`)로 재작성하고
로그인 사용자의 auth uid를 `customerKey`로 전달. (2) 이어서 뜬
`NotSupportedWidgetKeyError` — 처음 쓴 키(`test_gck_docs_...`, "주문서형·결제창형 연동
키")가 "결제위젯"(인라인 UI) 전용이었고, 이 프로젝트가 쓰는 `requestPayment()` 팝업 방식엔
"API 개별 연동 키"(`test_ck_.../test_sk_...`, 마찬가지로 사업자 심사 불필요)가 필요했음 —
사용자가 올바른 키로 교체 후 Playwright 재현에서 실제 결제 게이트웨이 카드 선택 화면까지
정상 진입 확인(에러 없음). 부수적으로 `.env.local`의 개행 누락으로 손상돼 있던
`NEXT_PUBLIC_VAPID_PUBLIC_KEY` 값도 함께 정리. `npm run build` + 유닛테스트 246개 재확인
통과. 자세한 내용은 `docs/TODO.md` P0-1 참고.

## 2026-08-25 — P0-1 토스페이먼츠 결제창(카드) 연동 — 이 프로젝트 최초의 app/api 서버 라우트 추가

사업자 등록 완료로 재개. 토스 개발자센터 공용 테스트 키(사업자 심사 불필요)로
`TossPaymentProvider`를 실제 구현: `window.TossPayments().requestPayment("카드", ...)`로
결제창을 열고, `app/checkout/success`/`fail`이 리다이렉트를 받아 기존 `/checkout` 화면으로
되돌려보내는 방식(화면 중복 없이 재사용). 결제 승인은 시크릿 키가 필요해 신규
`app/api/payments/confirm`·`/cancel` 서버 라우트에서만 수행. SQL은
`add_payment_test_provider.sql`이 미리 계획해둔 대로 `confirm_test_payment`의 순수 로직을
`_issue_membership_and_record_payment` 헬퍼로 분리하고, 신규 `confirm_real_payment`/
`cancel_real_payment`(둘 다 `service_role` 전용 EXECUTE 권한)가 이를 재사용 —
`fulfill_order`는 이번에도 건드리지 않음. 신규 통합테스트(`confirm-real-payment.test.ts`)로
service_role만 성공/일반 세션 거부/금액검증/idempotency/취소를 자동 검증(SQL 적용 후 실행
예정). `npm run build` + 유닛테스트 246개 + 기존 결제 통합테스트 8개 전부 통과 재확인.
**SQL 미적용 — 사용자가 `add_confirm_real_payment.sql` 적용 필요.** 자세한 내용은
`docs/TODO.md` P0-1 참고.

## 2026-08-27 — 죽은 Tailwind 의존성 제거(P2-8)

`app/globals.css`에 `@import "tailwindcss"` 지시문이 없어 `@tailwindcss/postcss` 플러그인이
실제로는 아무 CSS도 생성하지 않고 있었음을 확인(전수 확인 — 진짜 Tailwind 유틸리티 클래스
사용은 `app/layout.tsx`의 5개뿐, 나머지는 전부 `.cal-grid` 같은 커스텀 클래스명 우연 일치).
그 5개도 이미 죽은 채였음(효과 없음). 사용자 확인 후 제거: `package.json`에서
`tailwindcss`/`@tailwindcss/postcss` 제거, `postcss.config.mjs` 삭제, `layout.tsx`의 죽은
유틸리티 클래스 5개 제거. `npm run build`/유닛테스트 254개 통과, dev 서버로 렌더 확인.

## 2026-08-27 — 개별 수업 취소마감(cancel_deadline_min) 실질 무효 버그 수정 (SQL 미적용)

`booking_deadline_min`과 같은 계열의 버그: 매니저가 "예약취소 가능 시간"에 저장한 개별 수업
값이 `cancel_reservation()`에서 전혀 반영되지 않고 항상 운영설정만 쓰이고 있었음. 곧바로
고치지 않고 먼저 라이브 DB에서 실사용 여부를 확인 — `classes` 1535행 중 3행만 0이 아니었고
(실제 센터 "어텐션 피겨팀"의 진짜 수업 3개), 나머지 1532행은 전부 미지정으로 확정돼
`booking_deadline_min`과 동일한 방식으로 안전하게 고칠 수 있음을 확인함.
`fix_class_cancel_deadline_override.sql` 작성 — 컬럼 nullable화 + 0값 NULL 백필(0이 아닌
3행은 보존), `cancel_reservation()`이 개별 지정을 운영설정보다 우선하도록 변경,
`create_class_safe`/`create_recurring_classes_safe`/`update_class_safe`의
`coalesce(cancel_deadline_min, 0)` 제거로 재발 방지. `lib/classes.ts`의 관련 타입·호출부
전부 `?? 0` → `?? null`로 함께 수정. 신규 통합테스트 2건(운영설정보다 개별 지정이 더
엄격/더 관대한 양방향) 추가 — SQL 미적용 상태에서 의도대로 둘 다 FAIL 확인, 버그가 실제
존재함을 재확인함. `npm run build`/유닛테스트 254개 통과.
**SQL 미적용 — 사용자가 Supabase SQL Editor에서 직접 적용 필요.**

## 2026-08-27 — 대기 인원수 표시 회귀 테스트 추가(P2-17, 코드는 이미 구현돼 있었음)

TODO.md P2-17에 "`show_group_waitlist_count` 설정을 연결할 UI 자체가 없어 미구현"이라고
적혀 있었으나, 실제 코드(`app/reservation/page.tsx`의 `.class-count` "대기 {N}",
`lib/reservations.ts`의 `showWaitlistCount`/`waitlisted` 배선)를 확인한 결과 이미 완전히
구현·연결돼 있었음(문서 갱신 누락, 언제 구현됐는지는 이번 조사로 불명). 실제 코드 변경은
없고, 회귀를 막을 자동 검증이 그동안 없었던 것만 실제 공백이라
`tests/e2e/reservation/group-waitlist-count-display.spec.ts` 신규 추가 — 정원 1명짜리
수업을 만들어 대기자 1명을 등록한 뒤, 운영설정 "회원에게 대기 인원 표시"를 켰을 때 목록에
"대기 1"이 보이고 껐을 때 사라지는지(내 예약 상태 배지 "대기중"은 별개로 계속 보임) 실제
dev Supabase·실브라우저로 확인, 통과.

## 2026-08-27 — 테스트 인프라 기술부채 점검(P2-9/P2-10/P2-17)

세 항목 재점검:
1. **P2-9(통합테스트가 `lib/orders.ts`/`lib/payments`를 직접 import)**: 재확인 결과 여전히
   `lib/orders.ts` 리팩터링 시점까지 의도적으로 보류하는 게 맞음 — 코드 변경 없음.
2. **P2-10(`tests/unit`이 mock 없이 import하면 `lib/supabaseClient.ts` 초기화까지 실행됨)**:
   근본 원인 수정. `lib/payments/mockPaymentApi.ts`가 `../supabaseClient`를 정적 import하고
   있어 `MockPaymentProvider`/`PaymentProviderFactory`를 import하는 순간 `createClient()`가
   즉시 실행되던 게 원인 — 함수 호출 시점에만 필요하므로 지연 `import()`로 교체(`getSupabase()`
   헬퍼). `PaymentProviderFactory.test.ts`가 이제 모듈 로드만으로는 Supabase 클라이언트를
   전혀 안 건드림(Node 22 우회에 더 이상 안 기댐). `MockPaymentProvider.test.ts`는 `mockPaymentApi`
   전체를 `vi.mock`하므로 영향 없음.
3. **P2-17의 `staff_salaries` 유니크 제약 충돌 항목**: 재확인 결과 이미 해결돼 있었음(문서
   갱신 누락) — `sec009-batch-a1-rls.test.ts`에 get-or-create + beforeAll/afterAll 무조건
   정리 패턴이 이미 적용돼 있어, 라이브 dev Supabase 재실행으로 11/11 통과·duplicate key
   에러 없음 확인. (같은 P2-17에 함께 묶여 있던 TEST-002/#24 계열의 다른 간헐적 실패
   — `class-allowed-products.spec.ts`, `acl-003-permission-read.test.ts` 등 — 는 이번
   범위에서 다루지 않음: 근본 원인 자체는 바로 전날 P0-7 재조사로 이미 별도 깊게 다뤄졌고
   구조적으로 전파는 차단된 상태로 확인돼 P2로 하향된 사안이라 중복 조사하지 않음.)

`npm run build`/유닛테스트 254개 통과.

## 2026-08-26 — 요일별 개별 지정(perDayMode) 반복수업 생성 원자성 확보

Track B 감사(P2-14)에서 발견된 항목: 매니저가 반복수업을 "요일별 개별 지정" 모드로 등록할 때
`app/manager/classes/page.tsx`가 선택한 요일마다 `createRecurringClasses`(→
`create_recurring_classes_safe` RPC)를 따로따로 호출했다 — RPC 자체는 한 번의 insert로
원자적이지만, 요일 수만큼 별도 RPC 호출(=별도 트랜잭션)이 생겨 중간 요일에서 실패하면
이전 요일들만 반영된 채 남는 문제가 있었다. `create_recurring_classes_safe(p_rows jsonb)`가
애초에 행마다 다른 title/시간/정원/룸/취소마감을 받을 수 있게 설계돼 있어(jsonb 배열) 새
SQL 없이 클라이언트만 고치면 됐다 — `lib/classes.ts`에 `createRecurringClassesPerDay()` 신규
추가(요일별 오버라이드를 전부 모아 행 배열을 만든 뒤 RPC를 단 한 번만 호출), 기존 페이지의
요일별 for-loop를 이 함수 호출 한 번으로 교체. 유효성 검사(요일별 시간 누락 등)는 여전히
RPC 호출 전에 전부 끝나므로 동작은 그대로이고, 실패 시 원자성만 개선됨. `npm run build`/
유닛테스트 254개 통과. 회귀 검증용 신규 E2E `tests/e2e/admin/recurring-class-per-day-atomicity.spec.ts`
추가(요일별로 다른 시간/정원을 UI 등록 한 번으로 넣고, 두 요일 전부가 정확한 값·같은
recurring_group_id로 저장됐는지 실브라우저로 확인) — 실제 dev Supabase 대상 통과 확인.

## 2026-08-26 — create_default_center_subscription() 트리거 security definer 누락 수정 (SQL 적용 완료)

`add_center_platform_subscription.sql`(2026-08-26, 라이브 적용 완료)의 신규 트리거가 CI를
계속 깨뜨리고 있음을 발견 — 완전히 무관한 PR 5개(#99, #102, #103, #104, main push 검증)
전부에서 `tests/integration/manager-centers-privilege-escalation.test.ts`의 같은 3개
케이스가 42501(permission denied)로 실패. 원인: 그 테스트는 `register_center_for_
account_safe()` RPC를 거치지 않고 일반 클라이언트로 `centers`에 직접 insert하는 시나리오도
검증하는데, `create_default_center_subscription()` 트리거가 `center_subscriptions`에
insert를 시도하며 그 테이블엔 INSERT policy가 전혀 없어(의도적 설계) 막히고, 트리거 예외가
원본 `centers` insert 전체를 롤백시킴 — "정상적인 최초 오너 bootstrap" 시나리오까지 연쇄로
실패. 실제 앱 흐름(`lib/centers.ts`)은 항상 그 RPC만 써서 영향 없음을 확인.
`fix_center_subscription_trigger_security_definer.sql` 작성 — 함수에 `security definer
set search_path = public` 추가, 로직은 무변경. 원본 `add_center_platform_subscription.sql`은
CLAUDE.md 규칙(적용된 SQL 직접 수정 금지)에 따라 원문 보존하고 정정 주석만 추가.
사용자가 Supabase SQL Editor에서 적용 완료(`pg_get_functiondef`로 확인), 이후 PR #105
재실행에서 Integration 테스트가 처음으로 정상 통과해 원인 확정.

## 2026-08-26 — 메시지 발송(SMS/알림톡) Adapter Pattern 구조 준비, 벤더 미정

카카오 알림톡/SMS 발송(`P1-3`)에 필요한 `notification_rules`/`messages`/`notification_logs`
테이블은 이미 있지만 코드 어디서도 참조되지 않는 완전 미사용 상태였음(grep 확인). 벤더가
아직 정해지지 않아(발신프로필 등록 + 카카오 템플릿 사전심사 필요) 실제 연동 대신, 결제
(P0-1)의 Payment Adapter Pattern과 동일한 구조를 `lib/messaging/`에 새로 준비함:
`types.ts`(`MessageProvider` 인터페이스), `MockMessageProvider.ts`(콘솔 로그 + 가짜 성공
응답만 반환, DB에는 안 씀 — RLS/권한 설계 미완료라 범위 밖), `AlimtalkSmsProvider.ts`(벤더
미확정 스텁, 전 메서드가 Error를 던짐), `MessageProviderFactory.ts`(`NEXT_PUBLIC_MESSAGE_
PROVIDER` env로 선택), `MessageService.ts`, `index.ts`. `types.ts`의 `MessageChannel`을
schema.sql 실측 확인 결과에 맞춰 정정 — `messages.channel` CHECK 제약은 실제로
`sms`/`lms`/`push` 3개뿐이고 `alimtalk`은 없음(push는 이미 `lib/webPush.ts`가 완전히
별개로 처리 중이라 이 어댑터에서 제외). `alimtalk`을 실제 저장할 때 `messages.channel`에
어떤 값으로 매핑할지(새 CHECK 값 추가 vs `sms`로 대체발송 매핑)는 벤더 확정 후 결정할
사안으로 주석에 남김. `tests/unit/MessageProviderFactory.test.ts`,
`tests/unit/MockMessageProvider.test.ts` 신규 8개 테스트 추가, `npm run build` +
`npm run test`(254개) 전부 통과 확인. 새 SQL/UI 화면은 이번 범위 밖 — 벤더 확정 후 별도
작업.

## 2026-08-26 — P0-7 재조사: 오염 전파 경로 실측 차단 확인 + 우선순위 P2로 하향

공유 dev Supabase fixture 오염 문제(원인 미확정 상태로 P0에 남아있던 항목)를 다시 조사.
`center_settings`를 변경하는 통합테스트 파일 10개 전부가 `getOrCreateOwnedTestCenter()`
(2026-08-22 추가된 백스톱 포함)를 거친다는 걸 grep으로 실측 확인 — 우회 경로 없음.
실제 코드(재구현 아님)를 임시 통합테스트로 호출해 라이브 Supabase에서 오염 상태를 인위로
만든 뒤 백스톱이 실제로 되돌리는지도 검증 완료. 근본 원인(누가 왜 오염시키는지)은 여전히
미확정이지만 "오염이 다음 실행까지 전파된다"는 핵심 증상 자체는 구조적으로 막혀 있음이
확인돼 P0 → P2로 하향. 자세한 내용은 `docs/TODO.md` P0-7 참고.

## 2026-08-26 — P0-8 후속: 운영자용 "구독 재개" 추가 + 실제 센터 데이터 복구

QA 도중 운영자가 실제 센터("어텐션 피겨팀")에 구독 취소를 실제로 눌러봤다가 되돌릴
방법이 없어 계속 취소 상태로 남아있던 것을 발견. `admin_reactivate_center_subscription`
RPC 신규 — 카드 등록 여부에 따라 `active`/`pending_billing_setup`으로 복귀,
`/admin/subscriptions`에서 취소된 센터는 "구독 취소" 대신 "구독 재개" 버튼으로 전환.
새 RPC로 어텐션 피겨팀의 구독을 실제로 복구 완료. `npm run build`/유닛테스트 246개
재확인 통과. 자세한 내용은 `docs/TODO.md` P0-8 참고.

## 2026-08-26 — P0-8 후속: 오너 셀프서비스(플랜 변경/구독 취소) + 구독 취소 임시 비활성화

`/manager/subscription`에 오너 본인이 직접 쓸 수 있는 플랜 변경 드롭다운 + 구독 취소
버튼 추가(`center_change_own_subscription_plan`/`center_cancel_own_subscription` RPC
신규, `_is_owner_of_center()` 내부 게이트). 새 플랜의 제한을 현재 사용량이 이미
초과하면 변경 자체를 막음. Playwright 14개 시나리오로 실브라우저 검증(13/14 통과 —
나머지 1개는 공유 fixture 계정이 다른 센터를 이미 소유해서 생긴 테스트 스크립트 오탐,
앱 버그 아님). 검증 직후 사용자가 실제로 취소를 눌러보다 "취소해도 플랜 제한이 그대로라
아무것도 안 멈추는 상태 전환이라 이상하다"는 걸 직접 발견 — 실제 결제 연동 전까지는
구독 취소 버튼을 카드 등록 버튼과 동일한 패턴(`BILLING_ENABLED` 게이트, 회색 처리 +
안내 문구)으로 비활성화. 플랜 변경은 계속 활성 상태(제한 강제는 실제 결제와 무관하게
이미 의미 있음). `npm run build`/유닛테스트 246개 재확인 통과. 자세한 내용은
`docs/TODO.md` P0-8 참고.

## 2026-08-26 — P0-8 후속: 운영자 플랜변경/구독취소 + 오너 전용 게이트 + Playwright 21개 시나리오 검증

`/admin/subscriptions`(조회 전용이었음)에 플랜 변경 드롭다운 + 구독 취소 버튼 추가
(`admin_set_center_subscription_plan`/`admin_cancel_center_subscription` RPC 신규).
"플랫폼 구독" 메뉴를 위임 가능한 권한 키가 아니라 스튜디오 오너로 하드코딩 —
`/manager/subscription` 페이지 자체도 오너 아닌 센터는 제외해 직접 URL 접근도 차단.
Playwright로 메뉴 노출/차단, 폼 입력(무제한 체크박스), 기본 플랜 원자성, 커스텀
확인창, 실제 화면에서 제한 에러 노출, 삭제 보호/해제까지 21개 시나리오 전부 실제
브라우저로 재검증(21/21 통과) — 검증 중 발견한 건 전부 테스트 스크립트 자체 버그였고
실제 앱 버그는 없었음. `npm run build`/유닛테스트 246개 재확인 통과. 자세한 내용은
`docs/TODO.md` P0-8 참고.

## 2026-08-26 — P0-8 후속: 플랜 실제 제한 강제 + 운영자용 "구독 플랜 관리" 화면

룸/스태프/회원 수/판매 상품 종류 제한이 있는 플랜을 만들면 실제로 그 센터에 DB 레벨에서
강제되도록 구현. `subscription_plans`에 `max_rooms`/`max_staff`(오너 제외)/`max_members`/
`max_products`(판매중인 것만) + `is_default`(정확히 하나만, 부분 유니크 인덱스) 추가,
`rooms`/`manager_centers`/`center_members`/`products` 4개 테이블에 `BEFORE INSERT`
트리거로 실제 강제(화면 검증 아님 — API 직접 호출도 우회 불가). 운영자 전용
`/admin/subscription-plans`(관리홈 메뉴 추가) 신규 — 플랜 CRUD + 각 제한을 숫자/"무제한"
체크박스로 편집, `set_default_subscription_plan()` RPC로 기본 플랜 원자적 전환. 새 삭제
확인창은 브라우저 기본 `confirm()` 대신 기존 앱의 커스텀 `appConfirm()`으로 통일.

신규 통합테스트(`subscription-plan-limits.test.ts`, 15개 시나리오)로 4개 제한 차원 전부
경계 검증 — 공유 fixture 센터 대신 파일 전용 격리 센터 사용. 테스트 작성 중 `rooms`
테이블에 `service_role` GRANT가 아예 없던 실제 버그 발견·수정
(`fix_service_role_missing_grants_rooms.sql`) — 이 저장소에서 반복돼온 유형의 이슈.
`npm run build`/유닛테스트 246개/신규 통합테스트 15개 전부 통과. 자세한 내용은
`docs/TODO.md` P0-8 참고.

## 2026-08-26 — P0-8 후속: "플랫폼 구독"을 운영 설정 안 섹션에서 별도 메뉴로 분리

사용자 QA 피드백 — 회원/예약 운영 설정과 성격이 다른 축(우리 쪽 매출·계약)이라 운영
설정 화면에 묻혀 있으면 안 됨. `app/manager/settings/page.tsx`에서 구독 섹션을 완전히
제거하고, 신규 `app/manager/subscription/page.tsx`로 분리. 관리홈(`app/manager/page.tsx`)
"OO 관리" 메뉴 목록 맨 아래에 "플랫폼 구독" 항목 추가(운영 설정과 동일한
`facility.operation` 권한 키로 노출 — 원래 그 페이지의 일부였으므로 접근 범위 유지).
`docs/ROUTES.md`도 라우트 분리에 맞춰 갱신. Playwright로 (1) 관리홈에 새 메뉴 항목 노출
(2) 운영 설정 화면에서 구독 섹션 완전히 사라짐 (3) 새 페이지가 실 데이터로 정상
렌더링되는 것까지 확인. `npm run build`/유닛테스트 246개 재확인 통과.

## 2026-08-26 — P0-8 SQL 적용 + 실 화면 QA 완료

`add_center_platform_subscription.sql`을 SQL Editor에서 적용, 라이브 재조회로 3개 테이블
생성/센터 454개 전부 1:1 backfill/기본 플랜 seed/트리거 정상 확인. Playwright로 매니저
설정 화면의 "플랫폼 구독" 섹션과 운영자 전용 `/admin/subscriptions`(전체 454개 센터 현황)
둘 다 에러 없이 실 데이터로 정상 렌더링되는 것까지 확인. `npm run build`/유닛테스트 246개
재확인 통과. 자세한 내용은 `docs/TODO.md` P0-8 참고.

## 2026-08-25 — 센터 → 플랫폼 구독료(자동결제/빌링) DB 구조 + 조회 화면(P0-8, SQL 미적용)

센터가 플랫폼에 내는 월 구독료 기능의 뼈대를 추가. 토스페이먼츠 자동결제는 계약 심사가
끝나야 카드 등록(빌링키 발급)이 가능해(심사 전 테스트 키로 시도하면 에러 발생, 토스 공식
문서로 확인됨) 아직 실제 결제를 테스트할 수 없는 상태 — 그래서 이번 배치는 지금 할 수 있는
것(DB 구조·RLS·조회 화면)까지만 다루고, 실제 카드 등록 버튼은 `NEXT_PUBLIC_BILLING_ENABLED`
플래그로 꺼둔 채 코드만 준비했다.

- `add_center_platform_subscription.sql`(신규, **SQL 미적용 — 사용자 승인 후 적용 필요**) +
  `rollback_add_center_platform_subscription.sql`: `subscription_plans`(구독 플랜 카탈로그,
  공개 조회 + 운영자만 관리), `center_subscriptions`(센터당 1행, status로 생애주기 관리,
  일반 사용자 INSERT/UPDATE 정책 없음 — service_role 전용), `center_subscription_charges`(청구
  이력, append 전용) 3개 테이블 + RLS. 센터 생성 시 기본 플랜으로 `pending_billing_setup` 행을
  자동 생성하는 트리거(`create_default_center_roles`와 동일 패턴) + 기존 센터 backfill.
- `lib/centerSubscription.ts`(신규): 구독 조회 함수 + 토스 자동결제 SDK 연동 함수(스크립트
  동적 로드 + `requestBillingAuth` 호출) — `NEXT_PUBLIC_BILLING_ENABLED`가 정확히 `"true"`가
  아니면 항상 예외를 던져 실행 경로를 이중으로 차단.
- `app/manager/settings/page.tsx`: "플랫폼 구독" 섹션 추가(플랜/상태/다음 결제일/등록 카드
  표시, 카드 등록 버튼은 플래그 꺼짐 시 비활성 + 안내 문구).
- `app/admin/subscriptions/page.tsx`(신규) + `app/admin/page.tsx`: 운영자용 전체 센터 구독
  현황 조회 화면(조회 전용, 상태 변경 액션 없음), 운영자 허브 메뉴에 "구독 현황" 추가.
- `.env.local.example`: `NEXT_PUBLIC_BILLING_ENABLED`, `NEXT_PUBLIC_TOSS_BILLING_CLIENT_KEY`
  추가.
- 의도적으로 이번 배치에 없는 것: 가입/센터 등록 시점에 결제를 강제하는 흐름(매니저가 설정
  화면에 스스로 들어가야 보이는 방식으로만 구현), 실제 authKey→billing_key 저장 처리(서버
  필요), 매월 자동 청구 실행(pg_cron/외부 스케줄러 필요), 구독 해지 화면. 근거와 완료 조건은
  `docs/TODO.md` P0-8 참고.

## 2026-08-26 — REQUIREMENTS.md 갱신(2026-07-28 이후 완료된 기능 반영)

최종 검증일이 2026-07-28로 오래 방치돼 있어, 그 사이 실제로 완료된 기능이 여전히 "미완성"으로
잘못 기재돼 있었다(코드로 재확인 후 수정): 네이버 소셜 로그인(커스텀 Edge Function 흐름으로
구현 완료), 구글 로그인(누락돼 있었음, 추가), 담당회원·상담고객(leads) 화면(완성된 CRUD),
미발급 주문 셀프 취소, 국경일 표시(정적 테이블로 매년 수기 갱신 체계 확정), 계정 탈퇴, 마이페이지
포인트 내역 화면, 포인트 원장 통합(point_transactions), 세부 권한 버튼 단위 UI 게이팅(9개 화면).
"실제 PG 결제"는 별도 미병합 브랜치에서 진행 중이라 이 문서(origin/main 기준)에서는 의도적으로
계속 미완성으로 유지. 카카오 알림톡/SMS는 벤더 미정 — 결제와 동일한 Adapter Pattern 구조만
`lib/messaging/`에 준비된 상태(2026-08-26, 별도 진행)로 반영. 코드 변경 없음, 문서만 갱신.

## 2026-08-25 — 매니저 저장 화면 뒤로가기 버튼 복구 + 장바구니 헤더 간격 수정

사용자 스크린샷 피드백 두 건:

1. `/manager/settings`(운영 설정) 등 헤더에 "저장/저장됨" 같은 페이지 고유 액션 버튼이
   있는 매니저 화면(`.back-header:has(.header-action)` 패턴 — settings, sales,
   membership-rules, goods, rooms, center-info, progress/record 총 7곳)에서 뒤로가기
   버튼이 아예 안 보였음. 원인: ManagerChrome 공통 헤더 도입 시 "제목만 숨기고 액션은
   유지한다"는 주석과 달리 실제 CSS가 `.side`(뒤로가기)까지 같이 숨기고 있었다. `.title`만
   숨기도록 고치고, 정렬도 오른쪽 끝 몰기(`flex-end`)에서 양끝 배치(`space-between`)로
   바꿔 뒤로가기는 왼쪽·액션 버튼은 오른쪽에 오게 함.
2. `/cart` 헤더의 뒤로가기 버튼과 "장바구니" 제목 글자가 간격 없이 붙어 있던 것 —
   `.commerce-page .back-header`(구매내역 화면과 공유)에 `gap: 10px` 추가.

## 2026-08-25 — 네이티브 confirm()/alert() 전면 마이그레이션 + 토스트 높이 버그 수정

사용자 스크린샷 피드백: `/manager/leads`(상담고객 등록)에서 알림창이 브라우저 기본 스타일로
검게 떠서 이질적으로 보임. 두 가지 서로 다른 원인을 찾아 각각 수정:

1. **네이티브 `confirm()`/`alert()` 잔존 21곳**: 앱 전체를 이미 커스텀 `appConfirm()`/
   `ConfirmDialog`로 마이그레이션했다고 생각했지만(PR #86), 실제로는 15개 파일(21개 호출)이
   여전히 브라우저 기본 `confirm()`/`alert()`를 쓰고 있었다(전면 grep으로 확인). 전부
   `await globalThis.appConfirm(...)`로 교체(모든 호출부가 이미 `async` 함수라 단순 치환).
   `app/mypage/page.tsx`의 유일한 `alert()`는 이 화면의 `error` 상태가 전체 화면을 에러
   뷰로 바꾸는 용도라 그대로 못 쓰고, 별도 `toast` 상태를 새로 추가해 대체. `handleAttendance`
   (`app/manager/classes/page.tsx`)와 휴무일 삭제(`app/manager/holidays/page.tsx`)의 네이티브
   `confirm()`에 의존하던 E2E 테스트 2개(`attendance.spec.ts`, `holiday-restores-classes.spec.ts`
   — PR #86 때 의도적으로 안 건드렸던 것들)도 `.confirm-sheet` 클릭 방식으로 함께 갱신.
2. **`.toast` 높이 버그(진짜 원인)**: `.manager-v3-content .toast, .admin-v3-content .toast`가
   `bottom:112px`만 설정하고 `top`은 그대로 둬서, `position:fixed` 요소가 `top:18px`와
   `bottom:112px`를 동시에 가져 자동으로 그 사이 전체(뷰포트 기준 최대 714px)로 늘어나려다
   `max-height:160px !important` 세이프가드에 걸려 "텍스트는 위에, 그 아래로 큰 빈 검은
   사각형"으로 보이던 버그. `top:auto` 추가로 수정 — 이제 42px 높이의 원래 의도된 작은
   알약 모양으로 하단 네비 위에 뜬다.

## 2026-08-25 — 매니저 수업 화면 "일정 복사" 버튼 가로 여백 확대

사용자 스크린샷 피드백: `/manager/classes` 헤더의 "일정 복사" 버튼이 "휴무일" 버튼과 같은
padding(양쪽 8px)을 쓰다 보니 글자 수가 더 많아 텍스트가 꽉 차 보였음. 이 버튼에만 별도
클래스(`.cal-copy-btn`)를 붙여 padding을 14px로 늘림(휴무일 버튼은 그대로 유지).

## 2026-08-25 — 동명 수강권 구분 표시 준비(A-8, SQL 적용 완료)

이름·만료일이 완전히 같은 수강권이 여러 개면 예약 확인 화면에서 구분할 방법이 없던 문제
(실제 재현 확인). `add_usable_memberships_issued_at_draft_proposed.sql` 작성 —
`usable_memberships_for_classes()` RPC의 RETURNS TABLE에 `issued_at`(기존 컬럼, 신규 아님)을
추가, WHERE절(예약 자격 판정)은 무변경. 코드(`lib/reservations.ts`, `app/reservation/page.tsx`)는
SQL 미적용 상태에서도 안전하게 동작하도록 옵셔널 처리해 먼저 커밋 — 이름+만료일이 겹치는
항목에만 구매일을 보여줌. **2026-08-25 사용자가 Supabase SQL Editor에서 직접 적용 완료**
(`CREATE OR REPLACE`가 반환 타입 변경을 거부해 `DROP FUNCTION` 후 재생성 + 권한 재부여로
수정 적용, `pg_get_functiondef`로 최종 확인함).

## 2026-08-24 — 죽은 `/mypage/history` 라우트 정리(A-13)

UX 감사가 예약 이력이 `/my-reservations`·`/mypage/history`·`/mypage/calendar` 3곳에 분산돼
있다고 지적했으나, 조사 결과 `/my-reservations`(목록)와 `/mypage/calendar`(달력)는 이미
정상적으로 짝을 이루는 같은 기능의 두 뷰였고, `/mypage/history`만 마이그레이션 후 정리되지
않은 죽은 화면이었다(`/mypage`의 "예약 내역" 링크만 옛 경로를 계속 가리키고 있었음). 링크를
`/my-reservations`로 수정하고 `/mypage/history` 라우트 + 전용 함수(`fetchFullHistory`)를 삭제.

## 2026-08-24 — 장바구니 수량조절/쿠폰 상태/결제수단 안내 개선(A-18)

`/cart` 3가지 수정: (1) `cart_items`에 quantity 컬럼이 없어 스키마 변경 없이 같은 상품을
여러 행으로 담아 "행 개수 = 수량"으로 표현하고 +/− 스테퍼 추가(사이즈 있는 상품은 조합이
섞일 수 있어 제외), (2) 쿠폰 적용 상태를 `appliedCoupon` 객체로 명시화하고 체크 아이콘 +
"취소" 버튼 추가, 할인 행에 적용된 쿠폰 코드 표시, (3) "결제 연동 전" 안내를 결제수단 선택
섹션 위로 옮겨 선택 전에 먼저 보이게 함.

## 2026-08-24 — 스태프 권한 화면 명확화 + 수업 등록 폼 수강권 목록 접기(B-4, B-6)

`/manager/staff` 역할별 권한 탭: 편집 중인 역할 이름을 툴바에 표시(항상 "역할을 선택하세요"로
고정돼 있던 버그), 권한 체크박스 17px→22px, 편집 없을 때 "저장됨"을 클릭 가능해 보이는
disabled 버튼 대신 배지로 표시.

`/manager/classes` 수업 등록 폼: "예약 가능 수강권"이 검색 기능은 이미 있었지만(2026-08-06)
신규 등록 시 항상 "전체 선택" 기본값이라 검색 안 하면 97개 칩이 그대로 인라인 노출됐다.
전체 선택 + 미검색 상태면 칩 대신 "전체 N개 목록 보기" 버튼으로 접고, 부분 선택 상태에서는
선택된 항목은 항상 보여주되 미선택 나머지만 20개 초과 시 접는다.

이 접기 때문에 `tests/e2e/admin/class-allowed-products.spec.ts`가 CI에서 3건 실패 —
공유 테스트 센터에 그동안 여러 E2E 파일이 쌓아온 pass 상품이 이미 20개를 훌쩍 넘어 있어
검색 없이 chip을 바로 클릭/카운트하던 기존 테스트가 접힌 목록을 못 찾았다. 검색으로 좁혀서
클릭하도록, "전체 선택" 확인은 접힌 상태에서도 항상 보이는 안내 문구로 바꿔 수정.

## 2026-08-24 — 회원 알림함 날짜 그룹핑 + 페이징(A-17)

`/notifications`(회원)에서 알림이 쌓이면(실측 9,600px+) 구분 없이 쭉 나열되던 것을 "오늘"/
"N월 N일 (요일)" 날짜 헤딩으로 그룹핑하고, 20개씩 "더보기" 페이징을 추가. 카드 탭 시
딥링크 이동과 읽음/안읽음 구분(진입 즉시 자동 읽음 처리)은 리포트가 놓쳤을 뿐 이미
구현돼 있었음 — 확인 후 그대로 둠.

## 2026-08-24 — 예약/취소 후 전체 화면 로딩 깜빡임 제거(A-9)

`/reservation`에서 예약·취소 직후 화면 전체(달력 포함)가 `<Loading/>` 스피너로 통째로
바뀌었다가 다시 그려지던 것을 수정. 원인은 성공 후 호출하는 `load()`가 매번
`setLoading(true)`로 시작해 렌더가 스피너 하나로 완전히 대체되는 구조였던 것 — 데이터
쿼리 로직은 그대로 두고 `load({ silent: true })` 모드를 추가해 이 경로에서는 기존 화면을
유지한 채 데이터만 새로고침하도록 함(진짜 낙관적 갱신은 RPC 반환값을 라이브로 확인해야 해
더 보수적으로 접근). Playwright + MutationObserver로 취소→재예약 왕복 동안 전체 페이지
스피너가 한 번도 안 뜨는 것 확인.

## 2026-08-23 — 매니저 대량 목록 3개 화면 페이징 추가(B-8)

`/manager/membership-rules`(수강권 상품 97개, 이름 검색 입력 신규 추가)·
`/manager/admin-assignments`(기존 필터는 이미 충실했음, 페이징만 추가)·
`/manager/notifications` 3개 화면이 결과를 전부 한 번에 렌더해 스크롤이 10,000px 넘게
늘어지던 것을, `/search`에서 먼저 적용한 것과 동일한 "20개씩 더보기" 패턴으로 완화. 데이터
조회 자체(예: membership-rules가 상품마다 스케줄 규칙을 병렬 조회하는 부분)는 그대로 —
렌더/스크롤 부담만 우선 해결.

## 2026-08-23 — 검색 결과 페이징 추가, 구매내역 0원 상품 표시 수정

검색 결과(실측 131건)가 필터·페이징 없이 전부 렌더되던 것을 20개씩 "더보기"로 점진 노출하도록
수정(A-6). 종목·소개 표시 자체는 이미 구현돼 있었음을 재확인(QA 데이터에 값이 비어있었을
뿐). 구매내역에서 0원 상품이 금액이 아예 안 보이던 것을 "무료"로 명시(A-20). 환불안내
문구·"잔여>총" 표시는 각각 재확인 후 보류(전자는 실제 반복 문구 없음, 후자는 실데이터
확인 필요). A-2(홈 종목 빈 결과)는 정확한 판단에 새 집계 쿼리가 필요해 범위 밖으로 남김.

## 2026-08-23 — 뒤로가기 히스토리 기반으로 전환(C-4), 예약 캘린더 점 표시를 센터 기준으로 변경

`/search`·`/cart`·`/center/[id]`의 뒤로가기(‹)가 무조건 고정 경로("/")로 가던 것을, 앱 안에서
이동해온 경우엔 `router.back()`으로 실제 이전 화면으로 돌아가도록 수정(새 탭/딥링크 진입 시엔
기존처럼 고정 폴백 유지 — `document.referrer` + `history.length`로 판별). 공용
`app/components/BackButton.tsx` 신규.

`/mypage/calendar`(A-14)는 실제로는 이미 점 표시·날짜별 목록·메모·ICS 내보내기가 전부 정상
작동해 감사 리포트가 오래된 상태를 봤던 것으로 결론. 다만 사용자 요청으로 점 색상 기준을
프로필→센터로 변경 — 같은 날 같은 센터 예약이 여러 건이면 점 1개만, 다른 센터면 센터별로
다른 색 점을 표시.

## 2026-08-23 — UI/UX 감사 6차 배치: 운영설정 "준비 중" 토글 실제 버그 발견, 수업매출 소액 표기

운영설정의 "준비 중" 항목 4개 중 3개(시간 입력)는 이미 disabled였는데, 하나("수강권으로
볼 수 없는 수업도 표시" 토글)만 `toggle()` 헬퍼에 disabled 파라미터 자체가 없어서 계속
켜고 끌 수 있고 값도 실제로 저장되고 있었다 — `numInput`과 동일한 패턴으로 통일해 수정.
수업매출 캘린더에서 500원 미만 금액이 "0.0만"으로 반올림돼 0원인지 소액인지 구분 안 되던
것도 그 구간만 정확한 원 단위로 표시하도록 수정.

C-5(저장됨 버튼 상태/액션 혼동)는 코드 확인 결과 로직 자체는 정확해 보류. A-8(동명 수강권
구분)은 실제 재현 확인(이름·만료일이 완전히 같은 수강권 4개)했지만 근본 해결에
`usable_memberships_for_classes()` RPC 수정(새 SQL)이 필요해 이번 배치 범위 밖으로 남김.

## 2026-08-23 — UI/UX 감사 5차 배치: 예약카드 센터명 중복(진짜 원인 발견), 수강권칩 축소, 정원표기 통일, 매출 상품명

예약 화면 수업 카드에서 센터명이 두 번 출력되던 버그의 진짜 원인을 찾았다 — `lib/reservations.ts`의
`place` 필드가 룸 이름이 아니라 센터명을 다시 넣고 있었다(스키마의 `classes.room_id`는
있었지만 안 쓰이고 있었음). 실제 룸 이름을 쓰도록 수정, 룸 미지정 수업은 그 줄이 안 보임.
같은 카드의 수강권 칩이 최대 11개까지 나열되던 것도 "내 수강권으로 예약 가능 · N개" 한 줄
요약으로 축소(수강권 선택은 예약 확인 시트에서 별도로 하므로 기능 손실 없음).

홈 화면의 정원 표기("정원 8명 중 6명 남음")를 센터상세/예약 화면이 이미 쓰던 "예약 N/M"
형식으로 통일. 매출 결제내역 목록에 상품명 추가(CSV 내보내기·상세 모달에만 쓰이던 기존
데이터를 목록에도 노출, 새 조회 없음).

## 2026-08-23 — UI/UX 감사 4차 배치: 로그아웃 확인, 포인트 잔액 표시, 결제완료 링크, 홈 퀵액션

로그아웃에 인앱 확인 모달 추가(A-19, 바로 위 "내 센터 등록하기"와 같은 행 스타일이라 오탭
위험). 포인트 내역 화면 상단에 센터별 합계 "보유 포인트" 카드 상시 표시(A-12, 기존
`fetchAllMyPoints()`/`my_point_balances` RPC 재사용, 새 SQL 불필요). 결제완료 화면의 1순위
버튼을 "마이페이지로"에서 "구매 내역 보기"(`/purchases`)로(A-16). 홈 상단 "내 주변 수업
찾기·한 번에 예약·수강권 관리"가 버튼처럼 보이지만 실제로는 반응 없는 장식 `<span>`이던
것을 각각 `/search`·`/reservation`·`/mypage` 링크로 연결(A-11).

구매내역 "잔여>총" 표시(A-20)는 관리자가 수동으로 수강권 횟수를 추가 지급했을 가능성과
실제 버그를 구분하려면 라이브 데이터 확인이 먼저 필요해 이번엔 보류.

## 2026-08-23 — UI/UX 감사 3차 배치: 매니저 IA 정리(화면 제목 오표기, 네비 중복, 라벨)

`ManagerChrome.tsx`의 `TITLES` 맵에 `/manager/class-revenue`·`/manager/leads`가 없어 기본값
"관리자"로 표시되던 버그 수정. `class-revenue`가 레이아웃이 이미 제공하는 `<ManagerNav/>`를
자체적으로 한 번 더 렌더링해 하단 네비가 2개 겹쳐 보이던 것도 확인·수정(레거시 마이그레이션
잔여물). 매니저 대시보드 "센터 관리" 메뉴에 없던 "회원 관리" 항목 추가, "수강권 관리"→
"수강권·예약조건 설정"으로 라벨 명확화("상품 관리"와 헷갈리던 문제), "복사"→"일정 복사",
"예약자 동기화"에 설명 툴팁 추가.

## 2026-08-23 — UI/UX 감사 2차 배치: 다크모드 시맨틱 토큰/accent 대비, 공용 ErrorState 도입

다크모드 시맨틱 컬러 토큰(brand/success/warning/danger/info/star/private) 재정의 추가,
`background:var(--accent)`+`color:var(--text-inverse)` 28곳 대비 미달을 `--ink` 때와 동일한
패턴으로 수정(`--accent` 자체 색상 통일은 별도 디자인 결정이라 보류).

`app/components/ErrorState.tsx` 신규 — 복구 수단 없는 회색 텍스트 한 줄이던 에러 화면
(`/checkout` 파라미터 없이 진입, `/manager/staff/permissions` 권한 거부)을 아이콘+설명+
액션 버튼으로 교체, `/checkout`의 뒤로가기 링크가 센터 ID 없을 때 `/center/`(빈 ID) 404로
가던 것도 함께 수정. `/search`·`/mypage/points`의 빈 상태도 공용 EmptyState로 통일.

## 2026-08-23 — UI/UX 감사 1차 배치(흐름차단 6건 + 센터 상세) + E2E 관련 후속 수정

Opus 5의 UI 디자인 평가 + 일반회원·관리자 입장 UX 평가 리포트 기반 1차 수정.

**흐름차단 6건**: 수강권 구매 시트에 항상 보이는 닫기(X) 버튼 추가(상품 100개+로 맨 아래 닫기
버튼까지 스크롤해야 갇히던 문제, UX A-3), 매니저 계정의 "관리자 모드로 전환" 진입점을 마이페이지
최하단에서 프로필 바로 아래로 이동 + 강조(UX B-1), "내 예약" 카드에 취소 버튼 추가(UX A-4) 겸
예약 취소 확인을 브라우저 기본 confirm()에서 인앱 모달로 통일(UX A-10), 매니저 출석 체크 버튼
5개 26px→44px + 파괴적 동작 시각 구분(UX B-3), 수업 행의 "예약 N/M" 21px 텍스트 링크를 44px
독립 버튼으로 분리(UX B-2), 주문취소 확인창 버튼 라벨이 둘 다 "취소"였던 것을 "닫기"/"주문
취소"로 구분(UX A-5).

**센터 상세 페이지(P0-2/A-1)**: CSS margin collapse로 뒤로가기 버튼과 센터 로고가 겹치던 버그
수정, 센터명 가운데정렬+글자단위 줄바꿈을 좌측정렬+어절단위로 수정, 주소·소개가 없으면
700px+ 완전 백지였던 "센터 정보" 탭에 빈 상태 안내 + 대체 동선 추가.

**E2E 후속 수정 2건**: (1) 예약 취소 confirm() → 인앱 모달 전환으로 네이티브 `dialog` 이벤트를
기다리던 E2E 테스트 5개가 깨져 있던 것을 인앱 모달 버튼 클릭으로 수정(관리자 쪽 별도
confirm()들은 안 건드림). (2) E2E job이 정상 실행인데도 `timeout-minutes: 20`에 걸려 두 번
연속 cancelled됨을 확인 — Integration job이 같은 이유로 20→35로 상향됐던 전례(P2-27)와
동일하게 E2E도 20→30으로 상향.

## 2026-08-23 — 다크모드 흰-바탕-흰-글씨 버그 전면 수정 + 라이트모드 --text-dim 대비 미달 수정 (Opus 5 UI 감사 P0)

별도 세션(Opus 5)의 UI 디자인 감사에서 다크모드 핵심 화면(`/manager/sales`의 매출/순이익/미수금
숫자 등)이 대비 1.09:1로 사실상 안 보인다는 P0 발견 사항을 반영. 원인은 `background:var(--ink)`
(다크모드에서 거의 흰색으로 뒤집힘)와 고정 흰색인 `color:var(--text-inverse)`를 짝지은 규칙이
`app/globals.css`에 16곳 남아있던 것 — 이미 올바른 패턴(`color:var(--bg)`, `--bg`는 `--ink`의
반대 극단이라 테마와 무관하게 항상 대비 유지)이 `.fab-btn` 1곳에만 적용돼 있었는데 나머지
15곳(App 버튼, 필터칩, 매니저 크롬 링크, 센터 칩, 상품/진도 마크, 문의 버튼, 마이페이지
아바타·멤버십 CTA, 관리자 primary 버튼, 매출 요약 카드 등)에 동일하게 확장 적용했다.
로그인 히어로(`.auth-scene`/`.auth-page-v2`)는 성격이 달라(하드코딩 `rgba(255,255,255,..)`
장식이 많은, 원래부터 테마 무관 고정 다크 배너) `--ink` 대신 `.admin-chrome`과 동일한 이유로
이미 검증된 `--grad1`(라이트/다크 모두 거의 검정 고정)로 교체.

같은 감사에서 라이트모드 `--text-dim: #747479`가 `--bg` 위에서 4.49:1로 AA(4.5:1) 기준을
0.01 차이로 미달한다는 것도 확인돼 `#6B6B70`으로 조정(감사 보고서 추정 앱 전체 569건 영향).

회귀 방지용 규칙 2개를 `tests/unit/designSystem.contract.test.ts`에 추가 — (1)
`background:var(--ink)` + `color:var(--text-inverse)` 조합이 다시 생기지 않는지, (2)
`--text-dim`이 옛 값으로 되돌아가지 않는지. Playwright로 `/manager/sales`(다크)와 로그인
화면(라이트/다크)을 재검증, 회귀 없음 확인. `npm run build` + 단위테스트(246개) 통과.

## 2026-08-23 — P2-2/3/4/5/6 운영 확인 배치, P2-5에서 확정 보안 취약점 발견(P0로 격상)

출시 관점 잔여 작업 정리 중 P2-2(realtime)/P2-3(storage)/P2-4(trigger)/P2-5(revenue_summary
사용 여부)/P2-6(purchase_requests 역할) 5개 "확인 필요" 항목을 read-only SQL로 라이브 조사.
P2-2/3/4는 이상 없음 확인, P2-6은 5건 전부 2026-07-22 이전 테스트 데이터 이후 신규 없음으로
죽은 경로 확정.

**P2-5 조사 중 확정 보안 취약점 발견**: `revenue_summary` view에 `anon`(비로그인) SELECT
권한이 있고 `security_invoker`가 꺼져있어(Postgres 기본 동작), 하위 `payments` 테이블의
센터 스코프 RLS를 건너뛰고 있었다 — anon key만으로 로그인 없이 전체 센터의 일자별
매출/결제수단별 금액/미수금을 볼 수 있는 상태. `fix_revenue_summary_public_access_leak_draft_proposed.sql`
작성(anon/authenticated GRANT 회수, view는 유지 — 롤백 포함). **미적용, 사용자가 SQL
Editor에서 긴급 실행 필요.**

## 2026-08-22 — P0-7 완료 조건 (a): 공유 통합테스트센터 center_settings 자동 리셋 스윕 추가

공유 통합/E2E fixture 센터의 `center_settings`(`daily_book_limit_enabled` 등)가 반복적으로
오염되는 문제(P0-7)에 대응해, `tests/integration/setup.ts`의 `getOrCreateOwnedTestCenter()`에
`resetStaleTestCenterSettings()`를 추가했다 — 기존 `sweepStaleTestClasses()`(오래된
class/reservation 정리) 바로 옆에서, 공유 테스트센터를 재사용할 때마다 `center_settings`를
무조건 `schema.sql` 기본값으로 되돌린다. classes와 달리 단일 row인 `center_settings`는
"언제 오염됐는지" 타임스탬프로 구분할 수 없어 무조건 리셋 방식을 택했다(안전 근거는 기존
스윕과 동일 — 이름 패턴 방어 확인 + 통합테스트 순차 실행 보장). P0-7의 근본 원인(구체적으로
어떤 테스트가 죽어서 남기는지)은 서비스 롤 키로 직접 조사해야 확정되지만, 관측된 증상(오염이
다음 실행까지 이어짐) 자체는 이걸로 구조적으로 차단된다.

## 2026-08-22 — P2-14 잔여 항목: 수강권 관리 메뉴 게이트 누락 수정 + progress_records UPDATE RLS 추가

`app/manager/page.tsx`의 "수강권 관리" 메뉴 링크가 `pass.create` 권한만 확인해서, "예약조건"
편집 권한(`pass.update`, `membership_schedule_rules` RLS가 실제로 요구하는 키)만 있고
`pass.create`는 없는 스태프는 메뉴 자체가 안 보여 그 화면에 진입할 방법이 없었다 — 조건을
`pass.create || pass.update`로 확장(`app/manager/membership-rules/page.tsx`는 이미 두 키를
따로 체크하고 있어 화면 내부 로직은 수정 불필요, 진입 메뉴만 문제였음).

`progress_records`에 UPDATE RLS 정책이 없던 것(SELECT/INSERT/DELETE만 존재)도 확인 —
`lib/progress.ts`의 `updateProgressNote()`가 이미 `.update()`를 호출하도록 작성돼 있지만
현재 어느 화면에서도 호출하지 않는 죽은 함수라 지금까지는 무해했다. `progress_categories`의
기존 UPDATE 정책과 동일한 패턴(`customer.progress` 권한)으로
`fix_progress_records_missing_update_rls_draft_proposed.sql` 작성(롤백 포함, 미적용 — 사용자
실행 필요).

`rooms` SELECT가 `using (true)`로 전체 공개인 것은 `fix_permission_products_rooms_rls.sql`
주석("별도 permissive select 정책이라 for all에서 select만 걷어내도 조회는 그대로 열려
있다")으로 의도된 설계임을 재확인 — PII 없는 테이블(이름/수용인원만)이라 수정 없이 종결.

## 2026-08-22 — 로그인 화면 소셜 로그인 버튼을 원형 아이콘으로 재설계

전체 너비 텍스트 버튼(세로 나열)에서 구글/카카오/네이버/애플 원형 아이콘 버튼(가로 나열)으로
교체. 카카오는 실제 말풍선 로고, 애플은 실제 사과 로고 SVG로 새로 그렸다(기존엔 애플 아이콘이
아예 비어 있었음) — 애플 로고는 `getBBox()`로 측정한 path 실제 bbox에 맞춰 viewBox를 다시 잘라
원 중앙에 오도록 보정. 버튼 라벨 텍스트는 화면에는 안 보이고 `.sr-only`로 스크린리더용으로만
남겨 접근성을 유지했다.

## 2026-08-22 — 결제수단·길찾기 이모지를 아이콘/벤더 색점으로 재설계

`cart/page.tsx`/`checkout/page.tsx`의 결제수단(💳🟡🔵🏦🤝)과 `center/[id]/page.tsx`의
길찾기 앱 목록(🟡🟢🔵🗺️)이 이모지였던 걸 교체. 카카오페이/토스페이, 카카오맵/네이버지도/티맵처럼
로고 없이 색으로만 구분해야 하는 경우 `--vendor-*` 색 점(`.vendor-dot`)으로, 나머지는 새
outline 아이콘(`card`/`bank`/`handshake`)으로 바꿨다. `--vendor-toss`/`--vendor-tmap` 토큰
신설. 구글 지도는 로고가 다색이라 일반 지도핀 아이콘으로.

## 2026-08-22 — P2-11 후속: 사업자등록번호 표기 정규화 중복 방지

`centers.business_number` unique 인덱스가 원문 그대로에 걸려 있어 "123-45-67890"과
"1234567890"처럼 표기만 다르고 숫자는 같은 번호는 중복 등록을 막지 못했다. 정규화(숫자만
비교) 기준 기존 중복 없음을 읽기 전용 진단 쿼리로 먼저 확인한 뒤,
`regexp_replace(business_number, '\D', '', 'g')` 기준 unique 인덱스로 교체(라이브 적용
확인됨). `register_center_for_account_safe()`의 예외 처리가 범용이라 RPC/클라이언트 코드는
변경하지 않았다.

## 2026-08-22 — 캘린더 4벌 선택 상태 통일 + 매니저 "수업" 헤더 버튼 사라짐 버그 수정

Playwright로 캘린더 4곳(예약/`mypage/calendar`/매니저 수업 "복사" 시트/`class-revenue` 날짜
선택기)에서 실제로 날짜를 선택해보고 스크린샷으로 비교 — 선택 표시가 4가지로 제각각이었다.
예약·매니저 수업 캘린더가 이미 쓰던 brand-soft 원형(연한 하늘색 배경 + 진한 하늘색 글자)을
기준으로 `.mypage-cal-cell.sel`/`.copy-cal-cell.on`/`.app-date-grid button.on`을 맞췄다. 이
토큰은 다크 모드에서도 값이 고정이라 이전 `var(--ink)` 기반 조합의 다크 모드 대비 문제도
함께 없어졌다.

작업 중 매니저 "수업" 화면의 "복사"/"휴무일" 헤더 버튼이 ManagerChrome 공용 헤더 마이그레이션
이후 완전히 안 보이고 클릭도 안 되던 걸 발견해 별도로 수정(`docs/TODO.md` P2-DS-1 참고).

## 2026-08-22 — 다크 모드 실사용 검증(Playwright) + 근본 버그 2건 수정 + 테마 설정 메뉴 복원

Playwright로 실제 브라우저를 띄워 회원·매니저·운영자 화면 전 구간에서 다크 모드를 검증(콘솔
에러 0건까지 확인). 진짜 버그 2건 발견·수정:
- `app/settings/theme/page.tsx`에서만 테마를 적용하고 다른 화면엔 재적용 로직이 없어 페이지
  이동(이 앱은 `<Link>` 대신 `<a href>`라 풀 페이지 이동) 즉시 라이트로 되돌아가던 근본 버그 —
  `app/layout.tsx`에 하이드레이션 전 동기 실행 인라인 스크립트로 고침(`suppressHydrationWarning`
  로 의도된 서버/클라이언트 불일치 경고도 함께 억제).
- `background: var(--ink)` + 고정 `color: var(--text-inverse)` 조합이 다크 모드에서 `--ink`가
  거의 흰색으로 뒤집히며 흰 바탕에 흰 글자가 되던 버그 2곳 수정: 운영자 화면 헤더(`.admin-chrome`,
  배경을 항상-어두운 `--grad1`로), 매니저 수업 화면 "+ 수업 등록" 버튼(글자색을 테마에 따라
  자동 반전되는 `--bg`로). 같은 조합이 앱 전역 20곳 이상 더 있어 후속 과제로 `docs/TODO.md`에
  기록.
- 위 수정 확인 후 `app/mypage/page.tsx`의 "테마 설정" 메뉴 진입 링크를 다시 노출.

## 2026-08-22 — P2-DS-1 후속: 디자인 토큰 회귀 방지 테스트 추가 + 실제 회귀 1건 발견·수정

`tests/unit/designSystem.contract.test.ts`에 인라인 하드코딩 색상/토큰 회귀를 잡는 테스트 5개
추가. 추가 과정에서 `app/mypage/points/page.tsx`의 여러 줄짜리 `style={{...}}`(단일 줄 grep이
못 잡는 형태)에 남아있던 하드코딩 hex 4개(`#e7f5ec` `#fdecec` `#1f8a4c` `#c0392b`, 포인트 증감
배지 색)를 발견해 `--success-soft`/`--success`/`--danger-soft`/`--danger` 토큰으로 교체.

## 2026-08-22 — P2-14 소규모 항목 3건 정리 + P2-16 고아 라우트 진입 링크 추가

- `lib/classes.ts`의 미사용 `previewCopySchedule`/`copySchedule`(구버전 nth-weekday 복사 로직)와
  전용 헬퍼 `nthWeekdayOfMonth`/타입 `CopyPreviewItem` 제거(실제 사용 중인 `copyByWeekday`/
  `copyByDate`는 유지).
- `app/manager/staff/permissions/page.tsx`의 클라이언트 접근 가드를 서버 쓰기 정책
  (`add_personal_permissions.sql`: 오너 또는 `facility.role_permission` 보유자)과 일치시킴 —
  오너가 이 권한을 다른 매니저에게 부여해도 정작 그 매니저는 화면에 못 들어가던 불일치를 해소.
  `app/manager/staff/page.tsx`의 진입 링크도 같은 기준(`canManageRolePermissions`)으로 가드.
- `app/mypage/page.tsx`에 고아 라우트였던 `/mypage/history`(전체 예약 내역) 진입 링크 추가.

## 2026-08-21 — P2-22 leftover 정리 헬퍼 공통화 (`clearProfileReservationsOnKstDates`)

`auto-book-membership-security.test.ts`(AUTO-SEC-I)와 `daily-book-limit-wiring.test.ts`가
각자 만든 거의 동일한 "profile+KST 날짜 기준 leftover 예약 정리" 코드를
`tests/integration/setup.ts`의 공용 헬퍼 `clearProfileReservationsOnKstDates()`(+
`kstDateStr()`)로 합쳤다. 완료 조건 (a)(자동 sweep)는 여전히 미해결이지만, 재발 시 새 파일에
한 줄만 추가하면 되도록 관례를 굳혔다(`tests/README.md`, `docs/TODO.md` P2-22 참고).

## 2026-08-22 — UI 버그 4건: floating nav 여백 미정의, 센터상세 fixed 버튼, 프로필 아바타 색상, 문의 뒤로가기

- `--floating-nav-clearance` 토큰이 앱 전체 15곳 이상에서 참조되는데 어디에도 정의돼 있지 않아
  이를 쓰는 `padding-bottom`/`bottom` 계산이 전부 무효화되던 문제 수정 — 관리자 "더보기" 화면
  하단 메뉴가 floating nav에 가려 잘리던 근본 원인.
- `.app-shell { min-height: 100vh }` → `100dvh` — 콘텐츠가 짧은 탭(센터 상세 정보/수업 탭)에서
  모바일 브라우저 주소창 때문에 `position:fixed` 하단 버튼(예약하기/수강권구매)이 화면 밖으로
  밀려나던 문제.
- 프로필 관리 화면의 기본 아바타를 마이페이지 아바타와 동일하게 흰 배경+검정 글씨로 통일.
- 1:1 문의 목록 화면에 뒤로가기 버튼 추가(다른 마이페이지 하위 화면과 동일한 패턴으로 누락돼 있었음).
- 다크 모드가 아직 완전히 정리되지 않아 "테마 설정" 진입 링크를 임시로 숨김(라우트는 유지).

## 2026-08-22 — P2-11 센터 등록 원자화 + 사업자등록번호 중복 방지

`centers.business_number`에 부분 unique 인덱스를 추가하고, `centers`→`manager_centers`→오너
역할 연결 4단계 클라이언트 호출을 `register_center_for_account_safe()` 단일 트랜잭션 RPC로
묶었다(`add_register_center_for_account_safe_rpc.sql`, 라이브 적용). `lib/centers.ts`의
`registerCenterForAccount()`가 `accountId` 인자 없이 RPC 하나만 호출하도록 축소됐고, 회원가입/
"내 센터 등록하기" 두 호출부와 단위 테스트를 함께 갱신했다.

## 2026-08-22 — 디자인 시스템 정합성 점검: 색상 토큰화 / 아이콘 통일 / 캘린더 규칙 통일 / 운영자 화면 디자인 레이어

`docs/13_Design_System.md` 기준으로 회원·관리자·운영자 화면 전체를 점검하고 불일치를 수정 (UI 전용, DB/로직 변경 없음).

- **색상**: `globals.css`에 danger 계열이 5종(`#c0392b` `#C0392B` `#D9534F` `#b3261e` `#FF3B30`),
  success 3종, warning 4종으로 흩어져 있어 화면마다 같은 의미의 색이 달랐다. 약 190개 리터럴을
  의미 토큰(`--danger` `--success` `--warning` `--info` 등)으로 통일. `tsx` 인라인 하드코딩 색상은 0개가 됨.
- **없는 토큰 참조 버그**: `var(--surface-2, #eee)` / `var(--border, #eee)`는 정의되지 않은 토큰이라
  항상 fallback으로 떨어지고 있었다(다크 모드에서도 밝은 회색). 실제 토큰으로 교체.
- **Card 토큰 신설**: 디자인 문서에 있는 Background>Card 토큰이 없어서 카드/입력/시트 표면이 `#fff`로
  34곳 하드코딩돼 있었고, 그 탓에 다크 모드에서 흰 카드 위에 흰 글자가 찍혔다(`.mypage-shell .avatar` 등).
  `--card-bg` 추가 + 다크 모드 재정의로 해결.
- **아이콘**: 같은 `list-row` 컴포넌트인데 매니저 허브는 `UiIcon`(outline SVG), 운영자 허브는 이모지를
  쓰고 있었다. 이모지 아이콘을 `UiIcon`으로 교체(`phone` `cart` `paperclip` `close` 4종 추가).
  아이콘 슬롯 CSS(`.list-row .icon svg`)를 `.manager-home-v2` 스코프에서 전역으로 승격.
- **캘린더**: 앱에 캘린더가 4벌(`.cal-*` / `.mypage-cal-*` / `.copy-cal-*` / `.app-date-*`) 있는데
  주말(일=빨강, 토=파랑) 구분이 `.cal-*`에만 있었다. 네 캘린더 모두 그리드가 일요일에서 시작하므로
  마크업 변경 없이 `nth-child`로 같은 규칙 적용. 월 이동 버튼 모양과 `aria-label`도 통일.
- **운영자 화면**: `.manager-v3-content` 규칙은 139개인데 `.admin-v3-content`는 3개뿐이라 운영자 화면만
  마이그레이션 이전 디자인으로 남아 있었다. 운영자 화면이 실제로 쓰는 공용 컴포넌트 31개 셀렉터에
  `.admin-v3-content`를 함께 적용.
- **안내문 상태 변형 신설**: `.perm-guide.is-error/.is-success/.is-warning/.is-info` + `.is-*-text` 유틸리티.
  화면마다 `style={{color:"#c0392b"}}`로 직접 칠하던 에러 문구를 이 modifier로 통일.

검증: 유닛 테스트 242개 전부 통과(`designSystem.contract.test.ts` 24개 포함), `app`/`lib` 타입체크 통과,
`npm run build`(프로덕션 빌드) 통과(작업 agent가 처음 보고한 `@playwright/test` 미설치 빌드 실패는
그 agent의 worktree에 `npm install`이 안 돼 있던 환경 문제였음 — 재확인 결과 통과, P2-DS-2 참고).
**브라우저 시각 검증은 하지 않음**(해당 세션에 브라우저 도구 없음) — 실제 화면 확인 필요.

## 2026-08-21 — P2-22 세 번째 재발: `daily-book-limit-wiring.test.ts`도 shared fixture 충돌로 방어 코드 추가

PR #72 CI에서 `daily-book-limit-wiring.test.ts`가 `USER_A`의 `centerAId`(P2-22가 이미
leftover 누적 이력을 지목한 공유 fixture 센터) 오늘자 leftover 확정 예약 때문에 실패 —
AUTO-SEC-I(P2-28)와 완전히 같은 메커니즘의 세 번째 재발. `clearUserATodayReservations()`
방어 헬퍼 추가로 이 파일은 안정화했지만, sweep 자체의 근본 수정(P2-22 완료 조건 (a))은
여전히 미해결 — 상세는 `docs/TODO.md` P2-22 참고.

## 2026-08-21 — P2-28 근본 수정: stale-cleanup 두더지잡기 종결 + H/I 새 이슈 발견·방어

PR #72(P1-5) Integration CI가 `auto-book-membership-security.test.ts`의 AUTO-SEC-F에서
계속 실패해(`center_members_center_id_fkey`), `createIsolatedOwnedCenter()`의 하드코딩
테이블 나열 정리 로직을 `information_schema` 전수 조사 기반 `delete_test_center_cascade()`
SQL 함수로 교체(Live 적용). F는 통과했지만 파일이 처음으로 끝까지 실행되면서 그동안 F의
크래시에 가려 안 보이던 별개 문제 2건(AUTO-SEC-H/I)이 드러났다 — 둘 다 `auto_book_membership()`
자체가 아니라 테스트 fixture의 암묵적 전제 문제로 확인(H: 자정 근처 실행 시 dow-매칭 헬퍼가
"2시간 뒤"를 며칠 뒤로 잘못 찾는 버그, I: `auto_book_membership()`의 "하루 1건" 체크가
`profile_id`만 기준이라 공유 `USER_B` 계정의 무관한 leftover 예약과 날짜가 겹쳐 차단 —
P2-22가 이미 문서화한 것과 같은 재발 패턴). 둘 다 테스트 레벨에서 방어 코드 추가로 해결,
로컬 연속 2회 안정 통과 확인. 상세는 `docs/TODO.md` P2-28/P2-22 참고.

## 2026-08-21 — P1-5b Bucket 2 서버측 권한(RLS/RPC) 연결, Live 적용 완료

카탈로그 키만 있고 실제 DB 정책은 열려있던 9개 화면(goods/rooms/reviews/announcements/
inquiries/orders/members 부가기능/대시보드 출석/classes CRUD)에 `has_permission()` 체크를
실제로 연결하는 SQL migration 6개(products·rooms / reviews·announcements / inquiries·orders /
center_members / manager_set_attendance / classes own-other) + 대응 UI 게이팅을 사용자가
SQL Editor에서 순서대로 실행, 확인 쿼리로 라이브 반영까지 검증 완료.
`fulfill_order()`는 조사와 달리 이미 `pass.payment.create`로 막혀 있었고(SEC-116/118 포함,
라이브 정의 확인으로 발견) 정적 파일 추측 대신 실제 정의를 가져와 확인 후 그대로 두고 그
키에 맞춰 UI만 게이팅. `class_trainers`(담당 강사 배정)도 own/other 판정 기준 자체가
무방비였던 걸 발견해 `createClass`/`updateClass`/`createRecurringClasses`/`updateClassGroup`/
`setClassTrainers*` 전부를 새 RPC로 옮기고(시그니처는 유지, 호출부 무변경)
own(담당 강사 본인)/other × group/private 실제 판정을 서버에 구현. `npm run build` 통과.
기존 스태프가 이 권한들을 아직 역할에 못 받았으면 갑자기 기능을 못 쓰게 되는 동작 변경이
있으니 필요한 스태프에게 미리 권한을 부여해둘 것 — 상세는 `docs/TODO.md` P1-5b 참고.

## 2026-08-21 — P1-5 버튼 단위 권한 게이팅 (Bucket 1, 9개 화면)

서버(RLS/RPC)에 실제 `has_permission()` 체크가 있는 9개 매니저 화면
(staff/members/sales/class-revenue/settings/membership-rules/classes/holidays/progress)의
14~16개 버튼에 `fetchMyEffectivePermissionKeys()` + `canSeeManagerMenu()` 게이팅을 적용
— 권한 없는 스태프에게 버튼이 안 보이거나 비활성화됨(서버 거부는 그대로 최종 방어선).
카탈로그에 키만 있고 실제 RLS는 열려있는 나머지 9개 화면(goods/rooms/reviews/announcements/
inquiries/orders 등)은 건드리지 않음 — 실제로 없는 서버 제약을 있는 것처럼 보여줄 위험이
있어 SQL로 실제 권한을 먼저 연결해야 함(P1-5b로 별도 진행). `npm run build` 통과. 상세는
`docs/TODO.md` P1-5 참고.

## 2026-08-21 — P0-5 최종 확인: 알림 스케줄러 10일 연속 정상 작동 라이브 확인

`cron.job`/`cron.job_run_details`/`notifications`를 SQL Editor로 직접 조회해 `daily-notifications`
job이 `active=true`로 매일 `succeeded` 실행 중(2026-08-12~08-21, 10일 연속)이고, 4종 알림 중
`reservation_today`/`reservation_3days`/`pass_used_up`은 오늘까지 계속 생성되고 있으며
`pass_expired`는 대상이 없어 08-16 이후 생성이 없을 뿐(정상)임을 확인. P0로 남겨둘 이유가
없어 완료로 종결. 상세는 `docs/TODO.md` P0-5 참고.

## 2026-08-21 — P2-28 2차 수정: N/O, RLS 고치니 센터 승인 상태 문제가 또 드러남

1차 수정(RLS → `createAutoBookMembership()`으로 교체) 후 재실행하니 RLS 에러는 사라졌지만
`"아직 승인되지 않은 센터예요"`로 여전히 실패 — `createIsolatedOwnedCenter()`가 센터를
`status: "pending"`으로 만드는데, `reserve_class()`는 `centers.status = 'approved'`를
요구한다(`auto_book_membership()`엔 이 체크가 없어 다른 테스트들은 문제없었음). N/O만
고치는 대신 `createIsolatedOwnedCenter()` 자체를 `status: "approved"`로 변경 — 이 헬퍼를
쓰는 모든 테스트, 앞으로 추가될 테스트에도 일관되게 적용됨. 격리 센터가 실제 운영 센터의
암묵적 전제(회원 소속, 승인 상태)를 둘 다 만족해야 한다는 게 이번에 드러난 교훈. 상세는
`docs/TODO.md` P2-28 참고.

## 2026-08-21 — P2-28 후속: AUTO-SEC-N/O 진짜 원인은 RLS(RPC 스캔 문제 아니었음)

P0-7("공유 dev Supabase fixture 오염") 조사 중 조사 에이전트가 옛 버전 코드를 참조해 잘못된
결론(H/M/N/O가 아직 공유 센터를 쓴다)을 내놓아, 실제 CI 로그를 직접 재확인했다. N/O의 진짜
실패 원인은 `booked` 값 불일치가 아니라 `createTestMembership()`(RLS 걸린 일반 클라이언트)이
막 만든 격리 센터에 소속되지 않은 userB의 `memberships` INSERT를 RLS로 거부하는 것이었다 —
애초에 이 파일의 다른 테스트들처럼 admin 클라이언트 헬퍼(`createAutoBookMembership()`)를
썼어야 했다. 두 테스트의 "기존 예약" 준비 단계를 교체, 이제 `createTestMembership` import
자체가 불필요해져 제거. H(양쪽 케이스)/L/M은 최근 재실행들에서 F의 stale-cleanup 크래시에
휘말리지만 않으면 이미 안정적으로 통과하고 있었음도 함께 확인 — 별도 조치 불필요.

F만 여전히 잔존(`createIsolatedOwnedCenter()`의 stale-cleanup이 참조 테이블을 하나씩
나열하는 방식이라 근본 해결은 아님, P2-28 참고). P0-7 자체(공유 `TEST_CENTER_ID`의
`daily_book_limit_enabled`가 재발하는 문제)는 라이브 DB 접근 없이는 확정 못 해 미확인으로
남김 — 상세는 `docs/TODO.md` P0-7/P2-28 참고.

## 2026-08-20 — P2-29: PR #46에서 `admin_action_logs` GRANT SQL만 분리해 반영

PR #46(2026-08-12, 108 커밋 뒤처짐)을 정리하려다, 그 PR이 P1-12를 "완료"로 정정하는
내용을 포함하고 있는데 P1-12는 실제로 미완료(PR #62가 지금 재감사 중)임을 발견 — 전체
merge는 보류하고, PR #62와 무관한 `admin_action_logs` service_role GRANT draft SQL(+
rollback)만 분리해 새 브랜치로 가져왔다. 같은 PR이 제안했던 `class_allowed_products` GRANT는
main에 이미 다른 방식(UPDATE 권한 추가)으로 완전히 해결돼 있어 가져오지 않음(더 이상 유효한
제안이 아님). 상세는 `docs/TODO.md` P2-29 참고. PR #46 자체는 P1-12 부분과 함께 close.

## 2026-08-20 — P2-28 재검증: `payments` 고쳤더니 `center_members`에서 또 크래시(두더지잡기), ATT-SEC만 확정 해결

`payments` FK 수정 후 재실행 결과 11→4건 실패로 줄었지만, AUTO-SEC-F가 이번엔
`center_members_center_id_fkey`로 또 크래시했다 — 다른 이전 실행이 남긴 leftover 격리
센터가 이번엔 `payments`가 아닌 다른 테이블에 걸린 것. `createIsolatedOwnedCenter()`의
stale-cleanup을 테이블별로 하나씩 대응하는 지금 방식으로는 근본 해결이 안 된다는 뜻 —
"이 센터/멤버십을 참조하는 모든 테이블"을 일반화해서 도는 방식으로 다시 짜야 하는데, 이건
이번 배치 범위를 넘어서 P2-28에 남겨두고 중단. 확정적으로 해결됐다고 볼 수 있는 건
ATT-SEC-B/C/D/E(waitlist 설정) 4건뿐이며, AUTO-SEC F/H/L/M/N/O 6건은 간헐적이거나
원인 미상으로 남아있다. PR #68은 문서 전용 변경이라 이 잔여 실패와 무관하다고 보고 merge
진행(사용자 승인, 반복 시행착오로 공유 CI/Supabase 자원을 더 쓰지 않기로 결정).

## 2026-08-20 — P2-28 후속: payments FK 버그 수정, H/M/N/O는 원인 미상으로 재분류

P2-28 수정을 재실행해보니 11건 실패가 5건으로 줄었지만(F/L/ATT-SEC 4건 해결), 격리 센터
전환 자체가 새 버그를 만든 걸 발견 — `createIsolatedOwnedCenter()`의 leftover 정리가
`payments` FK를 몰라서 AUTO-SEC-L이 실제 payments 행을 만들자 정리가 깨지고 그 예외가
F를 함께 무너뜨렸다. stale-cleanup에 payments 삭제 단계 추가 + L 자신도 만든
membership/payment를 자체 정리하도록 수정.

더 중요한 발견: H(예약마감 케이스)/M/N/O는 완전히 새로운 격리 센터로 옮겼는데도 여전히
실패한다 — `auto_book_membership()` SQL을 직접 읽어보니 이미 `center_id`로 스코프돼 있어
"공유 센터 오염"이라는 원래 진단이 이 4건에는 맞지 않았다는 뜻. 라이브 DB 조사 없이는 더
못 파므로 P2-28에 원인 미상으로 기록만 남기고, PR #68은 문서 전용 변경이라 이 잔여 실패와
무관하다고 보고 merge 진행(사용자 승인).

## 2026-08-20 — P2-26 재발 정리: `leads.test.ts` leftover 스태프 2차 발생

PR #68 검증 재실행 중 P2-26과 동일한 E2E 실패(class-trainer-display.spec.ts strict mode
violation)가 다시 발생 — 오늘 반복된 Integration job 타임아웃/취소로 `leads.test.ts`의
`afterAll`이 또 못 돌아 leftover 스태프가 재생성됐다. `cleanup_leftover_leads_test_staff_role_2.sql`
적용(사용자 실행 완료). 이번엔 하드코딩 UUID 대신 `center_id`+역할명으로 대상을 특정해
앞으로 같은 패턴이 재발해도 재사용 가능하게 작성. 근본 재발 방지책(테스트 계정 이름 고유화
등)은 P2-26에 남겨둔 대로 이번 배치 범위 밖.

## 2026-08-20 — P2-28: PR #68 Integration 실패 11건 근본 원인 수정(공유 센터 스캔 오염 + waitlist 설정 누락)

문서 전용 PR #68의 Integration이 11건 실패해 조사 — PR diff와 무관함을 확인 후 두 가지
근본 원인을 찾아 수정했다.

`auto-book-membership-security.test.ts`의 AUTO-SEC-F/H×2/L/M/N/O(7건)는 P2-25가 K/M에서
이미 짚은 것과 같은 메커니즘: 공유 테스트센터에서 `booked=0`(또는 정확한 소수)을 기대하는데
`auto_book_membership()`이 다른 파일/세션이 그 센터에 동시에 남긴 클래스까지 스캔한다.
AUTO-SEC-G가 이미 같은 이유로 격리 센터를 쓰고 있어 그 패턴을 F/H/L/M/N/O에도 적용 —
N/O가 쓰던 `center_settings` 원복 `finally` 블록도 격리 센터는 통째로 삭제되므로 함께 제거.

`manager-set-attendance-membership-integrity.test.ts`의 ATT-SEC-B/C/D/E(4건)는 다른
원인: `waitlisted` 예약을 만드는 `makeWaitlistedReservation()`이 "이 센터는 대기예약을
사용하지 않아요"로 거부됐다 — `reserve_class()`는 `waitlist_weekly_limit`이 0이면 이
에러를 던지는데, 이 파일은 그 값을 한 번도 명시적으로 설정한 적이 없어 공유 센터의 값이
우연히 0이 아닌 동안만 통과해온 것이었다. `beforeAll`/`afterAll`에 명시적 설정/원복 추가.

상세는 `docs/TODO.md` P2-28 참고.

## 2026-08-20 — P2-27: CI Integration job timeout 20분 → 35분 상향

PR #66/#67의 Integration job이 둘 다 19분대에 `cancelled`로 끝나는 걸 발견 — 실패가 아니라
`timeout-minutes: 20`에 걸린 것. 통합 테스트 스위트가 계속 자라 정상 실행도 20분에
빠듯해졌다(과거 timeout 없던 시절 기록은 30~34분). timeout 자체는 2026-08-14/15 사고
(멈춘 job이 전역 CI 큐를 몇 시간씩 막음) 재발을 막는 안전장치라 없애지 않고, 정상 실행
시간에 맞춰 35분으로 상향. P2-26에서 이 20분 컷오프가 `afterAll` 정리 실패로 이어져 실제
leftover 버그를 만든 사례가 이미 있어 근거로 삼음.

## 2026-08-20 — P1-18 계정 탈퇴 정책 Live 적용 확인 + 자동 통합테스트 추가

사용자가 `fix_account_deletion_real_anonymization.sql`을 SQL Editor에서 실행(소급 대상 1건
익명화 + `auth.users` 삭제)하고 `supabase functions deploy delete-account`로 재배포(버전
8→9). 라이브 재조회(`accounts`/`profiles`/`auth.users` 3개 테이블 직접 확인)로 반영 확인.
이어서 `tests/integration/account-deletion-anonymization.test.ts` 신규 작성 — service_role로
전용 임시 계정(본인+자녀 프로필)을 만들어 배포된 `delete-account`를 실제로 호출하고,
accounts/profiles 8개 필드 익명화 + `auth.users` 실제 삭제(밴 아님) + 같은 이메일 즉시
재가입까지 왕복 자동 검증. 1/1 통과, 테스트 데이터는 `afterAll`에서 정리하고 라이브
재조회로 leftover 0건 확인. `npm run build`/`tsc --noEmit` 통과.

## 2026-08-19 — P1-18 계정 탈퇴 정책 변경: 소프트 비활성화 → 실제 개인정보 익명화+삭제 (P0 재분류, SQL/배포 사용자 적용 대기)

기존 탈퇴(`add_account_deactivation.sql`)는 `accounts.deactivated_at`을 채우고
`auth.users`를 100년 밴하는 방식이라 로그인만 막힐 뿐 이름/전화번호/이메일 등 개인정보는
DB에 그대로 남아있었음 — Apple/Google 계정 삭제 가이드라인 위반 소지로 P0 재분류.
`supabase/functions/delete-account/index.ts` 재작성: 호출자 본인의 `accounts`/`profiles`
(가족 프로필 포함) 개인정보를 익명값으로 덮어쓰고, `auth.users` 행을 밴이 아니라 실제
삭제(`admin.auth.admin.deleteUser`)해 사용자 결정(재가입 허용)에 맞게 이메일/전화번호/
소셜 계정을 즉시 풀어줌. `reservations`/`orders`/`payments`/`memberships`는 전자상거래법
보관 의무 및 CLAUDE.md 규칙 3에 따라 그대로 유지(익명화된 accounts/profiles를 통해서만
"탈퇴한 회원"으로 노출). 이미 탈퇴한 기존 1건에 새 정책을 소급 적용하는
`fix_account_deletion_real_anonymization.sql`(+ rollback, 비가역 명시) 신규 작성 — FK
안전성 사전 확인(`accounts.auth_id` FK 없음, `auth` 스키마 내부 테이블은 전부
`ON DELETE CASCADE`). `app/settings/account/page.tsx` 탈퇴 안내 문구를 새 정책에 맞춰
수정. `npm run build` 통과 확인. **아직 SQL 미적용·Edge Function 미배포** — 사용자가
SQL Editor 실행 + `supabase functions deploy delete-account` 실행해야 반영됨.

## 2026-08-20 — P2-25: AUTO-SEC-L/O 테스트 코드 버그 수정, K/M/N 원인 규명(앱 로직 정상)

PR #53 CI 재트리거 중 `auto-book-membership-security.test.ts`의 AUTO-SEC-K/L/M/N/O 5개가
반복 실패해 원인을 추적했다. `origin/main` 단독 실행에서도 동일 재현돼 PR #53의 회귀가
아님을 먼저 확인한 뒤, 각각 다른 원인이었음을 규명:

- `AUTO-SEC-L`: `createAutoBookProduct()`가 `products.price`를 설정 안 해 기본값 0으로
  생성되고, 테스트가 하드코딩한 주문금액(10000)과 `fulfill_order()`의 가격 검증이 항상
  불일치했다. `price: 10000` 추가로 수정.
- `AUTO-SEC-O`: 회원 세션(`asUserB()`) 상태에서 `classes` INSERT(매니저 RLS 필요)를
  시도해 항상 RLS 위반이었다. 수업 생성을 매니저 세션 상태로 옮겨서 수정.
- `AUTO-SEC-K`/`AUTO-SEC-M`: 실제로는 앱 RPC 로직 문제가 아니라, 공유 통합테스트센터의
  `center_holidays`에 다른 통합테스트 파일(들)이 실시간으로 만들어내는 휴무일과
  `createClassOnDow()`가 매번 수렴하는 날짜가 겹치며 생기는 공유 fixture 동시성 문제였다
  (삭제해도 몇 분 내 다른 세션에 의해 재생성되는 것을 직접 확인). 코드 수정 대상 아님.
- `AUTO-SEC-N`: `center_settings.same_day_change_*`가 `reserve_class`/`calc_deadline`에
  실제로 연결돼 있지 않아 당일 예약 setup 자체가 구조적으로 실패한다 — P1-12(설정 미적용
  감사)와 동일 범위라 그 작업에 맡기고 이번 배치에선 손대지 않음.

상세 근거는 `docs/TODO.md` P2-25 참고.

추가로 PR #66/`main` 양쪽에서 E2E `class-trainer-display.spec.ts` 3건이 "통합테스트계정"
이름이 2개 매칭돼 strict mode violation으로 실패하는 것을 발견 — 원인은 `leads.test.ts`
(P1-8)의 중단된 실행이 남긴 leftover 스태프 등록(`cleanup_leftover_leads_test_staff_role.sql`
로 정리). 상세는 `docs/TODO.md` P2-26 참고.

## 2026-08-19 — P2-7 완료: `.env.local.example` 신규 작성

`process.env.NEXT_PUBLIC_*` 전수 grep으로 실제 사용 중인 키를 확인해(필수 2개 + 선택 5개)
`.env.local.example`을 새로 작성했다. 작성 중 `.gitignore`의 `.env*` 규칙이 기존
`.env.test.local.example`만 예외 처리해뒀고 새로 만든 `.env.local.example`도 그대로
무시하고 있는 걸 발견 — `!.env.local.example` 예외를 추가하지 않았으면 이 파일 자체가
커밋에서 조용히 빠질 뻔했다. 예제 값 그대로 `.env.local`을 만들어 `npm run dev`로
`/login` 200 응답까지 실행 확인 후 삭제. `docs/DEVELOPMENT_RULES.md` 11절이 "현재
`.env.local.example`은 없다"고 적어둔 부분과 클라이언트 키를 2개로만 적어둔 부분(실제로는
7개)도 함께 최신화했다.

## 2026-08-19 — P2-23에 CI 멈춤 사례 1건 추가 기록(PR #63 merge 직후 main push run)

PR #63 merge로 트리거된 main push CI(run `32267575685`)에서 `npx playwright install
--with-deps chromium` 단계가 20분 넘게 멈췄다. 같은 날 다른 두 run에서는 이 단계가
22초~1분37초에 끝났고 워크플로 파일 자체도 최근 변경이 없어, 그 순간의 GitHub 러너/네트워크
일시 문제로 판단 — 2026-08-14/15 사고 대응으로 이미 넣어둔 `timeout-minutes: 20`(PR #59)이
설계대로 작동해 자동 cancel되며 전역 CI 큐가 풀렸다. E2E 게이팅 때문에 이번에도
Unit/Integration/Build가 스킵된 채 끝나 PR #56과 같은 패턴이라, `docs/TODO.md` P2-23(최근
merge PR들 CI 완전 그린 재검증 필요) 목록에 함께 기록만 하고 별도 조치는 하지 않음.

## 2026-08-19 — P2-13 PR #63 CI 결과 확인: 신규 RLS 테스트 통과, 무관한 실패 17건은 공유 테스트센터 경합

PR #63(review/todo-scan4) CI 실행(run 32225473488)에서 `Integration tests` 잡이 실패로
끝났지만, 신규로 추가한 `tests/integration/sec009-batch-a2-rls.test.ts`는 12/12 전부
통과했다. 실패한 17건은 전부 `schedule-rule-override`/`reservation-cancel-grace-period`/
`manager-set-attendance-membership-integrity`/`notification-center-isolation`/
`class-deadline-override-and-private` 등 `contracts`/`notification_logs`와 무관한
테스트 파일에서 "아직 예약이 열리지 않았어요" 류 에러로 발생 — 같은 시간대(06:55~07:08)에
겹쳐 실행된 `chore/p1-12-settings-wiring-audit` PR CI가 공유 테스트센터의
`center_settings`(예약 오픈 시각)를 건드려 생긴 경합으로 판단, main으로 merge 진행.

## 2026-08-18 — P2-13 완료: contracts/notification_logs RLS SELECT 정책 적용 + 통합 테스트 (review/todo-scan4)

`contracts`/`notification_logs`는 RLS가 켜져 있지만 정책이 0건이라 오너 포함 아무도 조회할 수
없는 상태였다(앱에서 실사용 0건이라 지금까지 문제 없었음). `docs/22_RLS_Gap_A2_Investigation.md`가
이미 설계해둔 SELECT 전용 정책(INSERT/UPDATE/DELETE는 의도적으로 유지 — 계약 발급은 향후
RPC로, 알림 로그는 서버 트리거 전용)을 `fix_rls_gap_batch_a2_contracts_notification_logs_
draft_proposed.sql`로 적용, `tests/integration/sec009-batch-a2-rls.test.ts`(신규)로 검증 —
로컬 Live Supabase 대상 12/12 통과.

service_role GRANT(이 두 테이블의 fixture 자동화를 막던 원래 블로커)는 read-only로 재확인한
결과 이미 Live에 적용돼 있었음 — 언제 적용됐는지는 불명이나 GRANT 자체는 더 이상 블로커가
아니었다. 테스트 작성 중 `notification_logs`는 `messages` 테이블과 달리 채널별로 권한이 안
나뉜다는 걸 실측으로 확인(`message.sms.view`/`message.push.view` 중 아무거나 있으면 그 센터
발송기록 전부 조회 가능 — 설계 문서 그대로, 처음엔 messages 패턴을 잘못 가정해 테스트 2건이
실패했다가 원인 파악 후 정정).

## 2026-08-15 — 소셜 휴대폰번호 모달 버그 수정: 이메일 계정까지 막던 문제(E2E 전체 붕괴 사고)

전날(2026-08-14) 추가한 "소셜 가입 직후 휴대폰번호 필수 모달"(`app/components/SessionWatcher.tsx`)이
`accounts.phone`이 비어있는 계정이면 provider와 무관하게 무조건 떴다 — 그 결과 이 기능이 생기기
전부터 있던 기존 이메일 테스트 계정(TEST_MANAGER_A/TEST_USER_A/TEST_USER_B 등, phone이 원래
비어있음)까지 로그인할 때마다 화면 전체를 덮는 모달에 막혀, PR #53의 E2E 스위트가 (auth.setup
3개만 통과하고) 나머지 전부 타임아웃/실패로 무너졌다(1시간 넘게 걸린 두 번의 CI 재실행에서
동일하게 재현 — 처음엔 다른 세션들과 겹친 CI 오염으로 오판했으나, PR #52/#54에는 이 코드가
없어서 그쪽은 안 겪었다는 점에서 이 PR 자체의 버그로 특정함).

`lib/authAccount.ts`의 `EnsuredAccount`에 `isSocial`(Supabase Auth의 `user.app_metadata.provider`가
`"email"`이 아닌지) 필드를 추가하고, `SessionWatcher.tsx`가 `isSocial && !phone`일 때만 모달을
띄우도록 좁혔다 — 원래 요구사항("이메일 가입은 이미 필수로 받으니 소셜만 문제")대로 정확히
좁힌 것. `npm run build` 통과, 재실행으로 E2E 정상 확인.

## 2026-08-15 — P0-7 신규 기록: 공유 dev Supabase fixture 데이터 반복 오염(원인 미확정)

2026-08-14~15에 걸쳐 PR #52/#53/#54 CI를 여러 차례 재실행하며 관찰: 공유 fixture 센터
(`TEST_CENTER_ID`, `3937eb89...`)의 `center_settings.daily_book_limit_enabled`가 반복적으로
`true`로 재발해, 이 설정과 무관한 다수 통합 테스트가 연쇄 실패했다. `manager_centers.role_id`/
`center_id` 불일치 트리거를 원인으로 의심해 다른 세션(PR #50)에 확인 요청했으나 두 시점 모두
정상 매칭으로 배제됨 — 근본 원인 미확정 상태로 `docs/TODO.md` P0-7에 기록. PR #53/#54는 이
문제와 무관함을 개별 확인(PR #53은 실제 코드 버그였던 별건을 수정 완료, PR #54는 문서 전용
변경이라 애초에 원인이 될 수 없음)하고 그대로 진행하기로 함.

## 2026-08-14 (같은 날 후속10) — P1-13 SQL Live 적용 확인, P2-17 calc_deadline 문서 정정

`docs/TODO.md`를 SQL 실행 대기 항목 기준으로 정리하던 중 사용자가 우선 처리를 요청한 항목 확인:

- **P1-13 (센터정보 수정 권한을 facility.info로 좁힘)**: `fix_centers_update_facility_info_permission.sql`을
  사용자가 SQL Editor에서 실행(성공) → `pg_policies` 재조회로 "매니저 센터 수정" 정책이
  `has_permission(id, 'facility.info') OR is_platform_admin()` 조건대로 반영되고 옛
  `my_managed_center_ids()` 조건이 안 남아있음을 확인.
- **P2-17 (`calc_deadline()`의 `'open'` kind 미처리, 문서만 정정)**: `fix_calc_deadline_open_kind_draft_proposed.sql`을
  실행하기 전 이 저장소에서 반복됐던 "저장소 파일과 라이브 함수 본문이 다른" 드리프트 문제를
  의식해, 실행 전 `pg_get_functiondef()`로 라이브 본문을 먼저 확인 — **이미 'open' 분기가
  정확히 그 draft와 동일하게 라이브에 적용돼 있음**을 확인(P2-21 항목의 테스트 통과 기반
  간접 확인과도 일치). "승인 대기"로 남아있던 건 실제 DB 상태와 무관한 문서 누락(P0-6과
  같은 종류)이었음. draft SQL은 실행 불필요.
- P1-2(미발급 주문 자가취소)는 다른 세션이 이미 실사용 계정으로 왕복 검증까지 완료해둔 상태를
  확인(이 배치에서 추가 조치 없음).

SQL/코드 변경 없음(이미 작성된 SQL을 사용자가 직접 실행/검증한 것 확인 + 문서 갱신).

## 2026-08-18 — P1-1 후속: 회원용 포인트 내역 화면 추가

`point_transactions` 통합 원장(직전 배치) 위에, 그동안 죽어있던 운영설정
`show_point_history`("회원앱 포인트 내역 조회")를 실제로 연결하는 회원용 화면을 새로 추가.
`app/mypage/points/page.tsx`(신규) + `lib/mypage.ts`의 `fetchMyPointHistory()`(신규) —
계정의 모든 프로필(가족 구성원) 포인트 적립/사용 내역을 날짜별로 보여주고, `profileName`
태그로 구분, `center_settings.show_point_history`가 꺼진 센터의 내역은 제외. `point_transactions`
SELECT는 이미 본인 행 RLS가 허용돼 있어(`add_sales.sql`) 새 RPC 없이 직접 조회. `app/mypage/page.tsx`
"내 정보" 섹션에 진입 메뉴("포인트 내역") 추가. `npm run build` 통과, 헤드리스 확인으로
`/mypage/points` 정상 렌더링 확인. SQL/스키마 변경 없음.

## 2026-08-18 — P1-9/P1-5/P1-1 SQL 라이브 적용 확인 + P1-10 테스트 fixture 보정

사용자가 3개 SQL(`add_admin_assignment_permission_gate.sql`, `add_manager_menu_permissions.sql`,
`add_point_ledger_unification.sql`)을 SQL Editor에서 적용. 라이브 함수 본문/permissions
테이블 재조회로 셋 다 정확히 반영됐음을 확인, `point_transactions`로 이관된 레거시 포인트
2건도 실측 확인. P1-9 적용으로 `admin-assignment-member-status-guard.test.ts`(P1-10 검증)의
무권한 스태프 fixture가 새로 생긴 `schedule.makeup` 게이트에 먼저 막혀 3/4 실패하는 걸
발견 — `beforeAll`에서 baseline으로 `schedule.makeup`을 부여해 P1-10만 격리 검증하도록
수정, 4/4 재통과. 관련 통합테스트 전체(26개) + unit(242개) + build 재확인.

## 2026-08-18 — P1-3 웹 푸시 배포 확인 + 무관 빌드 버그 수정 (review/p1-3-webpush-qa)

P1-3(외부 푸시·알림톡) 자동 QA 진행: `lib/webPush.ts`/`supabase/functions/send-web-push/
index.ts`/`public/sw.js` 코드 리뷰(410/404 만료 구독 정리, best-effort 재시도 없음 설계,
표준 서비스워커 패턴 — 명확한 버그 없음 확인). `select jobname, schedule, active from
cron.job where jobname = 'dispatch-web-push'`로 read-only 재확인해 이전 세션(사용자 본인)의
"배포 완료" 커밋 주장이 실제 Live 상태와 일치함을 확인 — cron job 활성, 1분마다 실행 중.
`docs/TODO.md` P1-3을 이 확인 결과에 맞게 정정(단계별 "아직 안 됨" 목록을 "배포 완료,
실기기 확인만 남음"으로). 카카오 알림톡/SMS/이메일은 P0-1(PG결제)과 같은 종류의 사업자
등록 블로커라 이번 범위에서 제외.

같은 QA 중 `tests/integration/auto-book-membership-security.test.ts`의 `afterAll`이 존재하지
않는 변수(`userA`)를 참조해 `npx tsc --noEmit`이 `feature/design-system-migration` 브랜치
전체에서 실패하고 있던 것을 발견 — 실제 로직(AUTO-SEC-K)은 이미 자체 try/finally로 올바르게
처리 중이라 순수 중복 코드였음, 삭제해 타입체크 통과 확인. 이 브랜치를 기반으로 다른 세션들도
작업 중이라(P1-1, P1-8) 사용자 확인 후 바로 `feature/design-system-migration`에 push함
(커밋 `cb472cb`).

## 2026-08-15 (같은 날 후속) — P1-8/P1-9/P1-5/P1-1 제품 결정 배치

사용자가 "만들지 말지" 결정 대기이던 5개 항목 중 4개를 진행하기로 결정(P1-12는 별도 후속):

- **P1-8(완료)**: 상담고객(leads) CRUD 화면 신규 구현(`app/manager/leads`, `lib/leads.ts`).
  테이블/RLS는 다른 세션이 이미 적용해뒀던 걸 발견해 SQL 없이 화면만 추가. "회원전환"은
  상태만 바꾸고 실제 등록은 기존 회원 화면에서 진행하도록 안내(leads는 앱 계정과 연결 안
  돼 있어 자동 연결 불가). `tests/integration/leads.test.ts` 4개로 CRUD+RLS 검증.
- **P1-9(완료, SQL 승인 대기)**: 관리자 직접배치를 아무 스태프나 쓸 수 있던 걸 권한으로
  제한. 새 키를 만들지 않고 카탈로그에 있던 죽은 키 `schedule.makeup`(설명이 정확히 이
  기능과 일치)을 재사용해 `can_manage_center_reservations()`에 연결
  (`add_admin_assignment_permission_gate.sql`).
- **P1-5 나머지(완료, SQL 승인 대기)**: 상품/후기/주문/관리자배치내역 4개 메뉴 권한 가림.
  2개는 카탈로그에 이미 있던 죽은 키(`facility.review.view`, `pass.order.view`) 재사용,
  2개(`pass.goods.view`, `schedule.admin_assignment_log.view`)만 신규 추가
  (`add_manager_menu_permissions.sql`).
- **P1-1(완료, SQL 승인 대기)**: 완전히 분리돼 있던 포인트 두 원장(매니저 수동 적립/차감용
  `point_transactions` vs 후기 보상 전용 `point_accounts`/`point_logs`, 회원 화면엔 둘 다
  안 보였음)을 `point_transactions` 하나로 통합. `write_review()`/`use_points()` 재정의,
  기존 `point_accounts` 잔액은 이관만 하고 테이블 자체는 DROP하지 않음(레거시로 보존).
  `use_points()`의 동시성 보호는 기존 "잔액 행 lock" 대신 `profiles` 행 lock으로 대체.
  잔액 조회용 `my_point_balance`/`my_point_balances` RPC 신규, `lib/reviews.ts` 연결
  (`add_point_ledger_unification.sql`).

## 2026-08-15 — P1-10 관리자 직접배치 회원 상태 게이트 + P1-11 정원초과 2단계 흐름 테스트 + UI 버그 3건

**P1-10**: 관리자 직접배치가 탈퇴(`accounts.deactivated_at`)/휴면(`center_members.status=
'dormant'`) 회원을 아무 제한 없이 배치할 수 있던 걸, 새 권한 `customer.member.assign_any_
status`로 게이트했다(`add_admin_assignment_member_status_guard.sql`). 오너는 `has_permission()`이
자동 통과시켜 그대로 가능, 일반 스태프는 이 권한을 받아야 가능 — 예를 들어 오너는 사정상
탈퇴/휴면 회원도 직접배치할 수 있고 강사는 활성 회원만 가능하게 스태프 권한 화면에서 나눌 수
있다. `tests/integration/admin-assignment-member-status-guard.test.ts` 4개 신규 테스트로 검증.

**P1-11**: 관리자 직접배치의 정원초과 2단계 확인 흐름(그룹 수업) 자체를 검증하는 테스트가
없었던 걸 `admin-assignment-security.test.ts`에 추가(1차 `needs_capacity_confirm` 저지 →
`p_force_capacity` 재호출로 실제 생성). 조사 중 프라이빗 수업 쪽 SQL(`fix_private_class_
capacity_and_concurrency_draft_proposed.sql`)이 문서엔 "미적용 대기"로 남아있었지만 실제로는
이미 라이브에 적용돼 있었음을 발견(문서만 정정).

**UI 버그 3건(수동 QA 중 발견)**:
1. `/mypage/calendar`의 "‹" 뒤로가기가 `/mypage`로 하드코딩돼 있어 `/my-reservations`에서
   들어가도 마이페이지로 돌아가던 문제 — `/my-reservations`로 수정.
2. 하단 네비게이션 "마이" 탭이 `/mypage`로 시작하는 모든 경로(캘린더 포함)를 활성으로
   잡아, 캘린더 화면에서 "내 예약" 대신 "마이"가 켜져 있던 문제 — 캘린더는 "내 예약" 탭이
   활성화되도록 분리.
3. 하단 네비게이션이 페이지마다 새로 마운트되는 구조라(공용 layout 아님) 수강권 보유
   회원은 화면을 옮길 때마다 "탭 3개 → 5개"로 깜빡이던 문제 — `BottomNav`/`ManagerNav`를
   각각 최상위 레이아웃(`app/layout.tsx`의 새 `GlobalBottomNav`, 기존 `app/manager/
   layout.tsx`)으로 옮겨 페이지 이동 중엔 재마운트되지 않게 하고, 최초 진입 시의 짧은
   로딩 구간도 직전 판정 결과를 `localStorage`에 캐싱해 초기값으로 써서 줄임.

그 외: 사용자가 실사용 중 "수강권을 사도 인식 못함" 버그를 신고 — 조사 결과 코드 버그가
아니라 "어텐션 피겨팀" 테스트 센터의 `membership_schedule_rules`에 2주간 테스트하며 쌓인
쓰레기 데이터 159건("ㄹ", "ㅇㅇㅇㅇㅇ" 같은 제목, 자동화 테스트 흔적)이 원인 — 사용자 승인
후 전부 삭제해 해결.

## 2026-08-14 (같은 날 후속10) — P1-3 웹 푸시 구현(카카오 알림톡·SMS는 여전히 범위 밖)

기존 `notifications` 테이블(예약 확정/취소, 대기 승격, 신규 구매 등)은 앱을 열고 있을 때만
실시간 팝업으로 보였고, 알림 설정 화면의 토글도 기기 `localStorage`에만 저장돼 실제 발송과
무관했다(P1-3). 앱을 닫아도(브라우저 백그라운드/미실행) 알림을 받을 수 있도록 Web Push를
붙였다 — 카카오 알림톡/SMS(`notification_rules`/`messages` 기반, 건당 수수료)는 사업자 등록이
필요해 이번 범위에서 제외.

구조: `push_subscriptions` 테이블(브라우저별 구독 저장) + `notifications.pushed_at` 컬럼(중복
발송 방지) + `pg_net` 확장으로 1분마다 `send-web-push` Edge Function을 호출하는 pg_cron 작업
(`add_web_push.sql` + rollback). Edge Function은 미발송 알림을 찾아 수신자의 구독마다 VAPID로
서명한 Web Push를 보내고(`npm:web-push`), 만료된 구독(404/410)은 지운다. 서비스 role 키는 파일에
넣지 않고 Supabase Vault(`vault.create_secret`)에서 런타임에 읽어오게 해 CLAUDE.md 규칙 5(비밀키
Git 금지)를 지켰다. 클라이언트: `public/sw.js`(서비스 워커) + `lib/webPush.ts`(권한 요청→구독→DB
저장) + `app/settings/notifications/page.tsx`에 "앱을 닫아도 알림 받기" 토글 추가.
Edge Function 배포·secrets 등록·마이그레이션 적용·실기기 수신 확인은 사용자 조치 필요(docs/TODO.md
P1-3 참고, 이번 세션에서는 자동 검증 불가).

## 2026-08-14 (같은 날 후속9) — P1-2 미발급 주문 자가 취소 구현

회원이 아직 매니저가 처리(발급)하지 않은 주문을 취소할 방법이 없어 "센터에 문의해주세요"
안내만 뜨던 문제 해결. 정책: 매니저 처리 전(pending/paid)은 시간 제한 없이 회원이 직접
취소 가능(P0-1 결제 연동 전이라 이 시점엔 실제로 캡처된 결제가 없음). `orders` UPDATE RLS에
"본인 소유 + 아직 미발급만" 정책 추가(`add_order_self_cancel.sql` + rollback) — 매니저 화면이
이미 쓰던 `lib/orders.ts`의 `updateOrderStatus()`를 회원 화면에서도 그대로 재사용해 두 화면이
같은 코드 경로를 타도록 함. 이 함수에 `.select()` 확인도 추가해, RLS가 조건 불일치로 조용히
0행 매칭할 때(매니저가 먼저 처리한 경합 상황) 거짓 성공 토스트 대신 정확한 에러가 뜨도록
방어. `app/purchases/page.tsx`에 "주문 취소하기" 버튼+확인 다이얼로그 추가. 발급 후 환불(24시간·
미사용) 기존 정책은 그대로 유지. `npm run build` 통과.

**후속 검증(같은 날)**: 사용자가 `add_order_self_cancel.sql` 적용 → 실제 임시 계정으로
검증 스크립트 실행하다 `orders` 테이블에 service_role GRANT가 전혀 없음을 직접 재현
발견(다른 세션이 앞서 같은 증상을 보고했지만 그땐 이 저장소에서 근거를 못 찾았던 문제) —
`fix_service_role_missing_grants_orders.sql` 작성 → 사용자 적용 → 이후 실제 취소 성공
케이스와 이미 발급된(done) 주문 취소 차단 케이스 둘 다 재확인, 테스트 데이터 정리 완료.
P1-2 완료.

## 2026-08-14 (같은 날 후속8) — P1-6 완료 재확인(문서 정정) + P1-5 ManagerNav "회원" 탭 게이팅

P1-6: 클라이언트 가드 5개 화면과 `account_center_permissions` SELECT RLS 수정이 이미 PR #19로
2026-08-02에 main에 병합돼 있었음을 재확인(`pg_policies` 직접 조회 + 코드 확인) — TODO 상태만
"미완성"으로 오래 남아있던 문서 누락, 코드/SQL 변경 없음.

P1-5: `ManagerNav`의 4개 고정 탭 중 미검토였던 부분 확인 — "수업"/"알림"은 본인 일정·본인
알림함이라 권한 카탈로그에 대응 키 자체가 없어(의도적 설계로 판단) 그대로 두고, "회원" 탭만
`customer.member.view` 권한으로 가리도록 `app/components/ManagerNav.tsx` 수정(RLS는 이미 이
권한으로 막고 있었는데 탭 UI만 항상 노출돼 있던 상태) — `app/manager/page.tsx`와 동일한
`fetchMyEffectivePermissionKeys`/`canSeeManagerMenu` 패턴 재사용. `npm run build` 통과.
상품/후기/주문/관리자배치내역 4개 메뉴(새 permission key 필요, 스키마 변경)와 화면별 버튼
단위 권한 표시는 범위가 커서 이번엔 다루지 않음(`docs/TODO.md` P1-5).

## 2026-08-14 (같은 날 후속6) — P1-7 국경일 정적 테이블로 2025~2027년 확장 완료

`app/reservation/page.tsx`에 `2026-07-17` 제헌절 한 건만 하드코딩돼 있던 `PUBLIC_HOLIDAYS`를
`lib/publicHolidays.ts`로 분리하고 2025~2027년 전체 공휴일+대체공휴일로 확장. 외부 공휴일
API 대신 정적 테이블로 관리하기로 사용자와 결정(사업자/API 키 불필요, 정부가 1~2년 전
미리 확정 발표하므로 연 1회 갱신으로 충분). 웹 검색으로 실제 정부 발표 자료를 대조해 3.1절/
광복절/개천절/한글날/설날·추석 연휴의 대체공휴일 규칙까지 반영, 2027년은 관보 고시 전
잠정치임을 명시. 날짜 키 조회 방식은 그대로라 연도가 바뀌어도 코드 변경 불필요. `npm run
build` 통과.

## 2026-08-14 (같은 날 후속5) — P1-13 센터정보 수정 RLS를 facility.info 권한으로 좁힘 (SQL 작성)

`/manager/center-info` 편집 권한이 코드 주석("facility.info 필요, 오너는 항상 가능")과
실제 RLS(그 센터 active 스태프면 누구나)가 다르던 문제를 사용자와 함께 결정 — 느슨한 실제
동작에 주석을 맞추는 대신 RLS를 주석 의도대로 좁히기로 함. 조사 중 `facility.info` 권한
키가 이미 `schema.sql`에 정의돼 있고 `app/manager/page.tsx`의 메뉴 노출도 이미 이 권한으로
가려져 있었음을 발견 — RLS 정책만 이 권한을 확인 안 해서 URL 직접 접근 시 뚫리는 상태였다.
`centers` UPDATE 정책을 `has_permission(id, 'facility.info')`로 좁히는 SQL 작성
(`fix_centers_update_facility_info_permission.sql` + rollback), 기존 스태프에게 자동 부여는
안 함(오너가 필요시 기존 권한 설정 화면에서 직접 부여). 적용은 사용자 승인 대기.

## 2026-08-14 (같은 날 후속4) — P0-2 migration ledger 전수 검증 + service_role GRANT 2건 수정 SQL

루트 SQL 108개(schema.sql/add_*/fix_*) 전체를 파싱해 선언하는 테이블/컬럼/함수/트리거가
라이브에 실제로 존재하는지 자동 대조 — 진짜 누락 0건(오탐 2건은 조사 후 해소: 정규식이
한글 주석을 잘못 매칭한 케이스 1건, `add_center_category.sql`이 `schema.sql`에 처음부터
있던 더 나은 설계(`centers.categories` 배열 컬럼)로 대체돼 폐기된 케이스 1건). GRANT는 이
방식으로 못 잡아서 `fix_service_role_missing_grants_*` 8개 계열을 `information_schema`로
직접 대조 — `class_allowed_products` UPDATE grant 누락, `center_holidays` GRANT 전체 0건
(다른 세션 SEC-114 배치의 "permission denied for table center_holidays" 실패 원인으로
확인, 공유함) 2건 발견. 수정 SQL 2개(+rollback) 작성
(`fix_service_role_missing_grants_class_allowed_products_update.sql`,
`fix_service_role_missing_grants_center_holidays.sql`) → **사용자가 SQL Editor에서 적용
완료, `information_schema.role_table_grants` 재조회로 4개 권한 전부 반영 확인**. P0-2 완료.

## 2026-08-14 — P0-6 문서 정정: 휴무일 수강권 미복구 버그는 이미 해결돼 있었음

출시 전 남은 작업(P0-1 결제 연동은 사업자 문제로 보류, 그 외 사업자 불필요한 항목부터 진행)
점검 중 P0-6(휴무일 강제 지정 시 취소된 예약의 수강권 횟수 미복구)을 고치려고 준비하다가,
라이브 DB의 `add_holiday_safe()` 함수 본문을 직접 확인(`pg_get_functiondef`)한 결과 **이미
수강권 복구 로직이 들어있음**을 발견. 2026-08-02 최초 발견 당시엔 Track B 규칙상 기록만
하고 미수정으로 남겼는데, 이후 알림/이력보존 리팩터링이 목적이었던 별개 배치(NOTIF-001,
커밋 `4679706`, `fix_holiday_history_and_notification_draft_proposed.sql`)가
`add_holiday_safe()`를 DELETE 기반에서 UPDATE(status='cancelled') 기반으로 재설계하면서
PR #32(closed·미merge)가 준비했던 수강권 복구 로직을 그대로 유지한 채 적용됨 — 커밋
메시지가 P0-6을 언급하지 않아 이 TODO 항목과 교차 연결이 안 됐던 것. 코드/SQL 변경 없이
`docs/TODO.md` P0-6 상태만 정정.

## 2026-08-14 (같은 날 후속) — P0-3 핵심 RPC 10개 라이브 본문 전수 검증 완료

`supabase db query --linked`(Supabase Management API 경유, DB 비밀번호 없이 CLI 로그인
토큰만으로 라이브에 read-only 쿼리 가능)로 `reserve_class`/`cancel_reservation`/
`fulfill_order`/`manager_set_attendance`/`usable_memberships`/`usable_memberships_for_classes`/
`reserve_with_membership`/`auto_book_membership`/`has_permission`/`is_platform_admin` 10개
전부의 라이브 `pg_get_functiondef()` 본문을 저장소 SQL과 정규화 대조. 결과: 전부 저장소의
"가장 최근 의도"와 논리적으로 일치하거나 그보다 앞서 있음(뒤처지거나 정체불명인 RPC 0개).
과정에서 다른 세션(PR #47/#50)이 이미 라이브에 적용한 보안 수정 2건(`manager_set_attendance`
대기예약 직접확정 차단, `auto_book_membership` IDOR)을 발견 — 그중 `auto_book_membership`은
그 세션의 draft SQL이 최신 `pass_selection_mode` 로직 이전 base로 작성된 것으로 보여, 그대로
재적용 시 회귀 위험이 있음을 해당 세션에 공유함(그쪽에서 확인 후 즉시 반영 완료). `docs/TODO.md` P0-3만 갱신, 코드/SQL 변경 없음.

## 2026-08-14 (같은 날 후속2) — P0-4 RLS 전수 스냅샷 (`docs/24_P0_4_RLS_Snapshot.md` 신규)

같은 방식(`supabase db query --linked`)으로 `public` 스키마 65개 테이블 전체의 RLS 활성화
여부 + 152개 정책의 USING/WITH CHECK 표현식을 조회. RLS 비활성화 테이블 0개, 정책 0개(완전
차단) 테이블 15개는 전부 app/lib 코드 참조 0건이라 실사용 영향 없음(`docs/21_RLS_Gap_Analysis.md`
SEC-009 결과와 일치), `USING(true)` 정책은 공개 마케팅 콘텐츠(후기/배너/룸/종목) SELECT
4건뿐이고 위험한 전면 쓰기 허용 정책은 0건.

## 2026-08-14 (같은 날 후속3) — P0-4 완료: 통합 테스트 스위트 전체 재실행으로 역할별 검증

사용자가 `TEST_CENTER_ID`를 승인 상태로 바꿔주면서, 이전엔 "아직 승인되지 않은 센터예요"
에러로 못 돌리던 예약/권한 경계 통합 테스트 전체(27개 파일, 161개 테스트)를 재실행 —
**140 통과 / 5 실패 / 16 스킵**. `acl-003-permission-read`/`admin-assignment-security` 등이
비로그인/회원/스태프/매니저/오너/플랫폼 운영자 경계를 이미 검증하고 있어 P0-4 완료 조건의
"역할별 read/write 테스트 자동화"를 새로 만들지 않고 충족. 남은 실패 5건 조사 결과: 1건은
테스트 파일 자체가 "SQL 미적용 전엔 의도적 FAIL"이라 명시한 알려진 상태(Mock 결제 전용,
실제 결제 경로는 이미 정상), 나머지 4건은 다른 세션이 진행 중인 별도 보안 배치 전용
테스트 파일(이 저장소에 없음)이라 그 세션에 상세 공유 완료 — 전부 P0-4 범위 밖으로 확인됨.
`docs/TODO.md` P0-4를 완료로 갱신. 코드 변경 없음.

## 2026-08-13 — 네이버 로그인 Edge Function 구현 + 회원가입/소셜 로그인 계정 부트스트랩 레이스 컨디션 수정

- **회원가입 레이스 컨디션 수정**: `app/login/page.tsx`의 `handleSignup()`이 `signUp()` 직후
  자기 손으로 `accounts`(전화번호/매니저 여부 포함) + `profiles`(+매니저면 `centers`)를
  만드는데, 앱 전체에 마운트된 `SessionWatcher`가 같은 `SIGNED_IN` 이벤트를 듣고
  `ensureAccountForCurrentUser()`를 동시에 호출해 `accounts.auth_id`(unique) 위반으로
  가입이 종종 "계정 생성 중 문제가 발생했어요"로 실패했다(실제로는 SessionWatcher가 먼저
  전화번호/매니저 정보 없는 반쪽짜리 계정을 만들어버린 것). `lib/authAccount.ts`에
  `setBootstrapSuppressed()`를 추가해 `handleSignup()`이 전체 흐름(계정+프로필+센터 생성 →
  로그아웃)을 끝낼 때까지 전역 부트스트랩을 끄도록 수정.
- **네이버 로그인 구현**: Supabase가 기본 지원하지 않는 provider라 커스텀 OAuth
  Authorization Code 흐름을 새로 구현. `supabase/functions/naver-login`(Edge Function —
  코드→access token 교환, 프로필 조회, `admin.generateLink`로 매직링크 `token_hash` 발급),
  `lib/naverAuth.ts`(authorize URL 리다이렉트 + state CSRF 토큰), `app/login/naver-callback`
  (콜백 화면, `verifyOtp`로 실제 세션 확립). 네이버의 실제 이메일이 아니라 네이버
  회원번호로 합성한 이메일을 계정 식별자로 써서 DEC-004(provider 간 이메일 자동 병합
  금지, `docs/08_Decision_Log.md`)와 일관되게 함. 설정 절차는 `AUTH_SETUP.md` 3-3절.
  운영에는 네이버 개발자센터 Client ID/Secret 발급, Edge Function 배포, secrets/환경변수
  등록이 필요함(외부 콘솔 작업, `docs/TODO.md` P2-1b).
- 회원가입 코드는 `npm run build` 통과 확인, 실제 네이버 계정 왕복 테스트는 위 외부 설정
  완료 후 수동 QA 필요.
- **계정 탈퇴(소프트 삭제) 신규 구현**: 로그아웃/비밀번호 변경만 있고 탈퇴 기능 자체가
  없던 걸 발견해(`docs/TODO.md` P1-18) 사용자와 방식(소프트 삭제 — 예약/주문/결제 이력은
  지우지 않음)을 확정하고 구현. `add_account_deactivation.sql`(`accounts.deactivated_at`
  컬럼 추가, 적용 대기 — 사용자 승인 필요), `supabase/functions/delete-account`(본인 확인
  후 `deactivated_at` 기록 + `auth.users` 밴으로 재로그인 차단), `app/settings/account`에
  탈퇴 UI(이메일 계정은 비밀번호 재인증, 소셜 계정은 확인 문구 입력) 추가. 성공 시
  `/login?withdrawn=1`로 안내. `npm run build` 통과 확인.
- **(같은 날 후속) 계정 탈퇴 운영 반영 완료**: 사용자가 `add_account_deactivation.sql`을 SQL
  Editor에서 적용(REST API로 `accounts.deactivated_at` 컬럼 생성 재검증함) + CLI
  로그인/링크 후 `supabase functions deploy delete-account` 배포 완료. `naver-login`과
  마찬가지로 `SUPABASE_URL`/`SUPABASE_ANON_KEY`/`SUPABASE_SERVICE_ROLE_KEY`는 프로젝트
  기본 제공 시크릿이라 추가 설정 없이 바로 동작함. 실제 화면에서 끝까지 눌러보는 수동
  QA만 남음.
- **(같은 날 후속) 네이버 로그인 운영 반영 + 실사용 버그 2건 수정**: 네이버 개발자센터
  앱 등록(Client ID/Secret) + `supabase functions deploy naver-login` + secrets 설정까지
  사용자와 함께 진행. 과정에서 실제 버그 2건 발견·수정 — (1) 터미널에서 Secret 값을
  따옴표 없이 넘겨 셸이 특수문자를 잘못 해석해 "wrong client id / client secret pair"
  발생(운영 실수, 작은따옴표로 재등록해 해결). (2)
  `app/login/naver-callback/page.tsx`가 `supabase.auth.verifyOtp()`에 `token_hash`와
  `email`을 동시에 넘겨 "Only the token_hash and type should be provided"로 거부됨(진짜
  코드 버그) — `email` 필드 제거로 수정, `npm run build` 통과 확인. 실제 네이버 계정으로
  로그인 → 콜백 → 세션 확립까지 실브라우저에서 최종 성공 확인(`docs/TODO.md` P2-1b).
- **(같은 날 후속) 카카오 로그인 — Supabase 기본 provider 포기, 네이버와 동일한 커스텀
  Edge Function으로 전환**: 원래 계획(Supabase 기본 제공 Kakao provider)대로 콘솔 설정을
  마쳤는데도 실제 로그인 시도에서 `"Invalid scope: account_email"`로 계속 실패 — 이
  프로젝트 카카오 앱이 이메일 항목 "권한없음"(비즈니스 앱 미전환) 상태인데 Supabase가
  서버 쪽에서 `account_email` 스코프를 무조건 같이 요청하기 때문임을 확인. 클라이언트
  `scopes` 옵션으로 우회를 먼저 시도했으나 서버 고정 스코프라 효과 없어, `naver-login`과
  동일한 패턴으로 `supabase/functions/kakao-login`(Authorization Code 흐름 직접 완결,
  `lib/kakaoAuth.ts`, `app/login/kakao-callback`)을 새로 구현해 완전히 우회함. 이 과정에서
  실사용 버그 2건 추가 발견·수정 — (1) 카카오 콘솔 Client Secret 값의 대문자 `I`를 소문자
  `l`로 잘못 옮겨적어 `invalid_client`(KOE010) 발생(콘솔 직접 복사로 해결, 운영 실수).
  (2) 카카오 콘솔 개편으로 Redirect URI 등록 위치가 "플랫폼 키 → REST API 키 수정" 화면으로
  이동돼 있어 처음엔 "로그아웃 리다이렉트 URI"에 잘못 등록할 뻔함(위치 찾아 수정). 실제
  카카오 계정으로 로그인 → 콜백 → 세션 확립까지 실브라우저에서 최종 성공 확인
  (`docs/TODO.md` P2-1c). `npm run build` 통과 확인.
- **(같은 날 후속) 구글 로그인 운영 반영 완료**: 구글은 이메일/프로필이 민감하지 않은 기본
  스코프라 카카오 같은 우회 없이 Supabase 기본 제공 Google provider 그대로 사용. Google
  Cloud Console에서 OAuth 동의 화면 + OAuth 클라이언트(웹 애플리케이션) 생성 후
  Client ID/Secret을 Supabase Google Provider에 등록, 실제 구글 계정으로 로그인 성공
  확인(`docs/TODO.md` P2-1d). 알려진 제약 하나 발견 — 로그인 동의 화면에 앱 이름 대신
  Supabase 프로젝트 도메인이 표시되는데, 소유하지 않은 도메인이라 구글 "승인된 도메인"에
  등록해 고칠 수 없음(Supabase 커스텀 도메인/완전 커스텀 OAuth 흐름 필요 — 기능에는 영향
  없어 실사용 서비스 오픈 시점으로 미룸, `AUTH_SETUP.md` 3-0절).
- **(같은 날) 애플 로그인 콘솔 설정은 의도적으로 보류**: $99/년 Apple Developer 가입비가
  Sign in with Apple 사용 조건과 동일한 멤버십이라, 서비스 출시가 가까워져 개발자 계정을
  만드는 시점에 함께 진행하기로 사용자와 결정. 앱 코드는 이미 완성돼 있어 계정만 생기면
  바로 이어서 설정 가능(`docs/TODO.md` P2-1, `AUTH_SETUP.md` 3-2절).
- **(같은 날) P0-5 정기 알림 스케줄러 SQL 작성**: 결제 연동(P0-1, 사업자 필요로 보류)을
  제외하고 사업자 등록 없이 진행 가능한 출시 전 작업부터 시작 — `notify_upcoming_reservations()`/
  `notify_expiring_passes()`가 함수만 있고 자동 실행되지 않던 것을, `pg_cron`(Supabase 전
  플랜 무료 지원)으로 매일 KST 오전 9시 자동 실행되게 `add_notification_scheduler.sql` 작성.
  `README.md` 5절도 "선택"에서 실제 자동화 안내로 갱신. 사용자가 SQL Editor에서 적용 완료
  (`cron.schedule()`이 job id `1` 반환 확인) — 익일 실제 발생 여부만 남음(`docs/TODO.md` P0-5).

## 2026-08-18 — P1-12 완료: 운영설정 미적용 필드 전수 재감사·정리 (chore/p1-12-settings-wiring-audit)

2026-08-02 감사에서 "죽어있다"고 기록됐던 `center_settings` 필드들을 코드로 다시 확인한
결과, 그 사이(SEC-114 정책회귀 배치 등) 대부분 이미 실제 RPC에 wiring돼 있었다
(`allow_same_day_booking`/`daily_book_limit(_enabled)`/`waitlist_weekly_limit`) —
문서만 갱신, 코드 변경 없음. `show_group_reserved_count`/`auto_unpaid_input`도 이미
정상 동작 확인.

진짜 죽어있던 필드는 2개: `show_group_waitlist_count`는 회원 화면에 대기 인원을 실제로
표시하도록 구현(`fix_class_reservation_counts_add_waitlisted.sql` — `class_reservation_counts`
뷰에 `waitlisted_count` 추가, `lib/reservations.ts`/`app/reservation/page.tsx`를
`show_group_reserved_count`와 동일 패턴으로 연결, 사용자 SQL 적용 대기). `show_all_classes`는
정확히 구현하려면 회원 화면이 `reserve_class()`의 수강권 자격 판정 로직 전체를 클라이언트에서
재현해야 해서(정책 드리프트 위험) 이번 배치에서는 "준비 중" 배지로 명확히 표시만 함.
`show_point_history`는 회원앱에 포인트 내역 화면 자체가 없어 P1-1(포인트 원장 이원화) 범위로
이관.

`npm run build` 통과 확인.

## 2026-08-16 — 수업매출 캘린더 신규 기능 (feature/class-revenue-calendar)

기존 "매출"(`app/manager/sales`)은 결제일 기준 집계만 제공했다. 이번에 "수업이 실제로
열린 날짜" 기준으로 그날 어떤 수업/상품이 얼마의 매출을 만들었는지 보는 새 화면
(`app/manager/class-revenue`)을 추가했다. `payments`에 `class_id`가 없어(결제↔수업은
`membership_id`를 매개로만 연결) 수업 단위 매출 귀속 로직이 아예 없었던 걸 새로 설계함.

- **횟수제 수강권**: 결제금액을 총횟수로 균등분배(나머지는 앞 회차부터 보정해 합계가
  정확히 일치)하고, 실제 사용된 예약(confirmed/attended/no_show, 폐강 수업 제외)의
  수업 날짜에 귀속. 매니저가 회차별(`membership_session_amounts`) 금액을 비대칭으로
  커스텀 가능 — 키는 특정 예약이 아니라 "N회차"라는 추상 슬롯(취소/재예약으로 순서가
  바뀌면 그 회차를 차지하는 실제 수업도 같이 바뀜, 의도된 설계).
- **정기권(기간제)**: `center_settings.unlimited_pass_revenue_mode`로 두 방식 지원 —
  `usage_split`(기본, 기간 중 실제 이용 횟수로 동적 배분) / `purchase_date_full`(구매일에
  전액). 운영 설정 화면(`app/manager/settings`)에 토글 추가.
- **상품(goods)**: 세션 개념 없이 구매일 그대로. **환불**: 원 세션으로 소급 배분하지
  않고 환불 결제 자체의 날짜에 별도 표시(v1 범위, 문서화된 단순화).
- 신규 SQL(사용자가 Supabase SQL Editor에서 순서대로 직접 실행, Live 적용·확인 완료):
  `add_class_revenue_schema.sql`(`membership_session_amounts` 테이블 + `center_settings`
  컬럼), `add_set_membership_session_amounts_rpc.sql`(회차별 금액 저장, 총액 일치 검증),
  `add_class_revenue_daily_summary_rpc.sql`(캘린더 그리드), `add_class_revenue_for_date_rpc.sql`
  (날짜별 breakdown). 전부 `add_manager_dashboard_summary_draft_proposed.sql` 패턴
  (`my_managed_center_ids()` 권한체크, `payment_provider is distinct from 'mock'` 제외,
  SECURITY DEFINER + `set search_path = public` 하드닝) 재사용. 롤백은
  `rollback_class_revenue_calendar.sql`.
- 프론트: `lib/classRevenue.ts`(신규), `app/manager/class-revenue/page.tsx`(신규, 기간선택
  + 월 캘린더 + breakdown + 회차별 금액 편집 모달), `lib/settings.ts`/`app/manager/settings/
  page.tsx` 수정, `app/manager/sales/page.tsx`에 진입 링크 추가.
- 이 기능 전용 통합테스트 `tests/integration/class-revenue.test.ts`(9개, 이 파일 전용
  격리 센터를 매번 새로 만들어 공유 fixture 오염과 무관하게 실행됨) 신규 작성, 전부 Green
  확인. 작성 과정에서 실제 버그 1건 발견·수정: `class_revenue_for_date`의 `count_sessions`
  CTE가 `row_number()`(회차 계산)를 계산하기 *전에* `p_date`로 먼저 필터링해, partition이
  항상 그 날짜의 예약 1건짜리로 좁혀져 `session_index`가 매번 1로만 계산되던 문제(균등분배
  합계가 부풀고, 회차별 커스텀 금액도 전부 1회차 값으로 잘못 표시됨) — 날짜 필터를
  `row_number()` 계산 이후(바깥 JOIN 조건)로 옮겨 수정, Live 재적용·재테스트로 확인.
  `class_revenue_daily_summary`는 애초에 날짜 필터를 별도 CTE(`count_amounts`)에서
  적용하고 있어 같은 버그 없음.
- `npm run build` 통과 확인. 새 테이블/RPC만 추가(기존 함수 변경 없음)라 기존 통합테스트
  스위트에는 영향 없음.

## 2026-08-13 — SEC-114/SEC-115 P0/P1 보안 수정 Live 적용(사용자 확인 완료)

- **SEC-114(P0) `auto_book_membership()`**: caller authorization 없이 SECURITY DEFINER +
  PUBLIC EXECUTE 상태였던 IDOR 취약점 수정. `v_mem.center_id in my_managed_center_ids()
  or is_platform_admin()` 검사 추가, `EXECUTE`를 `authenticated`로 최소화, `pass_selection_mode`/
  `membership_schedule_rules`/`booking·open deadline`/`center_holidays`/`daily_book_limit`/
  `private_max_concurrent` 등 최신 예약 정책 누락분을 `reserve_class`와 동일하게 보강.
  회귀 테스트 `tests/integration/auto-book-membership-security.test.ts`(AUTO-SEC-A~P, 16개).
- **SEC-115(P1) `manager_set_attendance()`**: waitlisted 예약 취소 시 차감된 적 없는 수강권을
  잘못 복구하던 문제, waitlisted→confirmed 직접 전환으로 무차감 확정하던 우회 경로 차단.
  회귀 테스트 `tests/integration/manager-set-attendance-membership-integrity.test.ts`
  (ATT-SEC-A~J, 10개).
- 둘 다 `set search_path = public` 추가. 사용자가 Supabase SQL Editor에서 순서대로 직접
  실행하고 EXECUTE 권한(`authenticated`+`postgres`만) 실측 확인 완료.

## 2026-08-15 — PR #50/#51 병합 시 SEC-114 설계 충돌 정리(사용자 확인)

PR #51(`security/sec114-117-final-crosscheck`)이 main에 먼저 병합되며 `auto_book_membership()`의
authorization을 `has_permission(center_id, 'schedule.own.group.booking')` 기반으로 다시 작성한
`fix_auto_book_membership_idor_draft_proposed.sql`을 들여왔다(다른 두 독립 세션이 교차검증해
합의한 설계, 정책회귀 수정은 SEC-114-B로 분리). 그런데 병합 시점에 라이브에서
`pg_get_functiondef('auto_book_membership')`로 직접 재확인한 결과, **실제로 라이브에 적용돼
있는 건 여전히 PR #50의 `my_managed_center_ids()` 기반 + 정책회귀(pass_selection_mode/
center_holidays/daily_book_limit/private_max_concurrent) 통합 버전**이었다 — PR #51의 파일은
merge만 됐을 뿐 실제로 Live에 실행된 적은 없는 상태였다. 사용자 확인 후 라이브와 일치하는
PR #50 버전을 최종으로 채택, PR #51의 해당 SQL 파일 내용은 이 병합에서 되돌렸다. has_permission()
기반 세분권한 설계는 향후 별도 배치(SEC-116, 기존 계획대로)에서 재검토 대상으로 남긴다.

## 2026-08-15 — P1-6 문서 오류 정정: account_center_permissions SELECT RLS는 이미 오래전에 적용 완료 (review/todo-scan2)

`docs/TODO.md`의 다른 P1 항목을 검토하던 중 P1-6이 `fix_account_center_permissions_select_
draft_proposed.sql`을 "아직 실행하지 않음"으로 계속 기록하고 있는 걸 발견 — 그런데 같은 SQL을
언급하는 P0-4 항목과 그 SQL이 검증 대상으로 삼는 `tests/integration/acl-003-permission-read.
test.ts` 파일 자기 자신의 주석은 둘 다 "2026-08-02에 이미 실행되고 PR #19로 main 병합 완료"라고
명확히 적혀 있었다. `pg_policies`로 라이브 상태를 직접 재조회해 실제로 그 draft SQL과 정확히
일치하는 정책이 이미 적용돼 있음을 확인 — P1-6이 P0-4 갱신 당시 함께 안 고쳐진 순수 문서
드리프트였음(코드/SQL 변경 없음, 문서만 정정). 이 저장소에서 반복돼온 "저장소 문서와 라이브
DB 상태가 어긋나는" 패턴(P2-17 calc_deadline과 동일 계열)의 또 다른 사례.

## 2026-08-15 — P1-13 센터정보 수정 권한 세분화, pay_methods/review_point 추가 보호 (review/todo-scan)

다른 세션(PR #54)이 같은 P1-13 티켓을 "매니저 센터 수정" RLS를 `has_permission(id,
'facility.info') OR is_platform_admin()`으로 좁히는 방식으로 이미 Live 적용한 것을 확인 —
그 위에 이 세션에서 결제수단(pay_methods)/후기 적립 포인트(review_point) 두 필드를 한 단계
더 좁히는 `guard_center_sensitive_fields_change` BEFORE UPDATE 트리거를 추가(오너 또는
`facility.paymethod` 권한 보유자만 결제수단 변경, 오너만 포인트 변경 —
`fix_center_info_sensitive_fields_permission_draft_proposed.sql`, 사용자 적용·`pg_trigger`
재조회로 확인). 두 레이어가 서로 겹치지 않고 보완함을 확인(facility.info는 전체 폼 접근
게이트, 이 트리거는 그 안에서 특히 민감한 두 필드만 더 좁힘). `app/manager/center-info/
page.tsx`도 `fetchMyEffectivePermissionKeys`로 권한을 미리 계산해 저장 버튼/개별 필드를
UI에서부터 비활성화하도록 갱신 — raw RLS 에러 대신 명확한 안내 문구 표시.

## 2026-08-14 — P2-22 공유 테스트센터 leftover class 정리 (chore/p2-22-shared-center-class-cleanup)

`getOrCreateOwnedTestCenter()`로 재사용되는 공유 테스트센터(managerA 소유,
3937eb89-3803-43e9-9a29-e893f779df1a)에 여러 테스트 파일/세션이 남긴 미래 시각 leftover
class 318개(딸린 reservations 237개)를 정리했다. 제목 리터럴을 나열하는 대신 구조적 기준
(이 센터 + status='open' + start_time > now() + created_at 1시간 이상 과거 — 지금 막 다른
세션이 만든 class는 안 건드리는 안전 마진)으로
`cleanup_p2_22_shared_center_class_fixtures_draft_proposed.sql` 작성. 사용자가 read-only
진단으로 규모(안전 상한 3000건의 10분의 1 수준) 확인 후 적용, 검증 쿼리로 정리 대상 0건·
정상 보존분 263건 확인 완료. `auto_book_membership()`이 leftover까지 같이 예약해버려
`AUTO-SEC-I` 같은 "정확히 N개 예약" assert가 간헐 실패하던 문제(docs/TODO.md P2-22)의
누적분을 해소 — sweep이 미래 시각까지 커버하도록 넓히는 근본 조치는 별도 후속 작업으로 남김.

## 2026-08-13 — SEC-101/112/113/114/115/116/117 통합 회귀 테스트 로컬 Green 확인 (security/sec114-117-final-crosscheck)

`manager_centers` self-join/self-promote(SEC-101/112), `auto_book_membership` IDOR(SEC-114),
`manager_set_attendance` membership 무결성(SEC-115), SECURITY DEFINER 함수 EXECUTE/search_path
경화(SEC-116/117) SQL 4종을 Live에 적용 완료 후, 실제 Supabase에 대해 통합테스트 3개 파일을
전부 로컬로 돌려 회귀를 확인했다(`.env.test.local` 사용, CI가 아닌 로컬 실행 — 동시에
`manager_centers`/`center_roles` RLS 무한 재귀를 고치던 다른 세션의 hotfix(PR #49, v1~v4)와
실시간으로 교차 확인하며 진행).

- `manager-centers-privilege-escalation.test.ts`: **19/19 Green**. 과정에서 발견/수정한 것:
  (1) 내가 추가한 "매니저센터 생성" 정책의 `centers.status='pending'` 체크가 caller 자신의
  RLS로 평가되는 raw subquery였는데, 막 생성한 pending 센터는 어떤 기존 centers 정책으로도
  caller에게 안 보여서 정상 부트스트랩까지 42501로 막고 있었다 —
  `fix_manager_centers_pending_check_helper_draft_proposed.sql`(`center_is_pending()`
  security definer 헬퍼)로 수정. (2) 테스트 자체의 결함 2건: 타 센터 role_id 주입 테스트가
  "RLS가 막은 UPDATE는 에러 없이 0건으로 조용히 끝날 수 있다"는 이 파일의 다른 테스트들과
  같은 패턴을 안 따라 assert가 잘못돼 있었음(수정). "여러 센터 다른 역할 유지" 테스트가
  `beforeAll` 시점에 캡처해둔 계정 id에 의존했는데, 공유 테스트 계정을 다른 프로세스가
  건드리며 세션이 실제로 userA로 되돌아가는 순간이 있어(supabase-js 세션 전환 auto-refresh
  race, 이 파일에 이미 문서화된 것과 같은 계열) 실패 — 단언 직전에 세션을 다시 확정하도록
  수정. (3) `service_role`이 `center_members`에 대한 기본 GRANT가 없어 K 테스트가 실패 —
  `fix_service_role_missing_grants_center_members_draft_proposed.sql` 적용(사용자 확인)으로 해결.
- `auto-book-membership-security.test.ts`: **15/17 Green** (2건은 SEC-114와 무관 — 하나는
  describe 제목 자체가 "이번 배치 범위 밖"으로 명시된 정책 회귀(SEC-114-B), 하나는 공유
  테스트센터에 쌓인 leftover open 수업 오염으로 인한 예약 개수 assert 실패 —
  `docs/TODO.md` P2-22 참고, 코드 수정 없이 이슈로만 기록).
- `manager-set-attendance-membership-integrity.test.ts`: **11/11 Green**. 이 파일은 이번
  세션에서 처음 로컬 실행됐고, SEC-115 로직과 무관한 순수 테스트 결함 3건을 발견/수정:
  (1) fixture 헬퍼가 수업 생성 전에 매니저 세션을 확정하지 않아 회원 세션으로 시도해
  RLS에 막힘, (2) 공유 `createTestMembership()`(setup.ts, 14개 파일 공용)의 재사용
  분기가 회원 자신의 세션으로 `remaining_count`를 직접 UPDATE하려다 RLS에 막힘 —
  admin(service_role)로 전환(다른 fixture 헬퍼들과 동일한 관례), (3) `reserve_class()`가
  membership을 자동 선택해서 fixture가 방금 만든 membership이 실제로 소진된다는 보장이
  없었고(공유 계정에 leftover membership이 더 있을 수 있음), 여러 헬퍼 호출이 전부 같은
  날짜에 예약을 시도해 실제 `daily_book_limit` 정책에 걸림 — 예약 레코드에서 실제
  membership_id를 다시 확인하도록, 호출마다 날짜를 분산하도록 수정.

`fix_manager_centers_privilege_escalation_draft_proposed.sql`/그 rollback 파일도 이 최종
merged 버전(SEC-101/SEC-112 v2 + 다른 세션의 RLS 재귀 hotfix v3 helper 채택)으로 갱신됨.

## 2026-08-13 — `manager_centers`/`center_roles`/`centers` RLS 무한 재귀 긴급 hotfix 4종(Live 적용·사용자 확인 완료) — 스태프 초대 기능 복구

**배경**: `manager_centers`(센터별 스태프/역할 배정 테이블)에 대한 별도 보안 배치(SEC-101/112/113
— 임의 센터 self-join 및 저권한 스태프 self-promote 차단, 아직 이 main 브랜치에는 별도로
merge되지 않은 보안 전용 브랜치에서 관리 중)가 운영 DB(Live)에 먼저 적용됐다. 그 배치가
`manager_centers`의 "오너 스태프 초대"/"오너 스태프 수정" 정책에 추가한 cross-center role_id
검증(`role_id in (select id from center_roles cr where cr.center_id = manager_centers.center_id)`)이
기존 `center_roles`/`manager_centers`의 다른 RLS 정책들과 얽히면서, 스태프 초대(`/manager/staff`)
시도 시 `infinite recursion detected in policy for relation "manager_centers"` 에러로 기능이
완전히 깨지는 문제가 실제로 발생함(사용자가 직접 재현 확인, 2026-08-13).

**원인**: raw(비-`security definer`) 서브쿼리로 서로를 되짚는 지점이 총 4곳 겹쳐 있었다. 하나씩
고칠 때마다 다음 겹이 드러나 순서대로 4번 재현·수정했다(이 중 4번째는 이번 대응 도중 별도
세션이 `manager_centers`의 "매니저센터 생성" INSERT 정책에 orphan/이미 approved된 센터
self-claim 잔여 경로를 막는 `centers` 참조를 추가로 얹으면서 처음 드러났다 — 여러 세션이
같은 운영 DB를 동시에 다루고 있었음을 서로 확인하고 조율함, 아래 4번 항목 참고).

1. `fix_center_roles_manager_centers_recursion_draft_proposed.sql` — `center_roles`의
   "내 센터 역할 조회" SELECT 정책이 `manager_centers`를 raw 서브쿼리로 되짚던 것을
   `my_managed_center_ids()`(이미 `reservation_functions.sql`에 있던 security definer 헬퍼,
   `manager_centers` SELECT 정책에서 검증된 패턴) 기반으로 교체.
2. `fix_has_permission_manager_centers_recursion_draft_proposed.sql` — `has_permission()`이
   security definer가 아니어서(`reservation_functions.sql` 원본 정의) `manager_centers`/
   `center_roles`를 caller 권한으로 raw JOIN하던 것을 security definer로 전환(시그니처·로직·
   반환값 전혀 불변).
3. `fix_manager_centers_self_reference_recursion_draft_proposed.sql` — `manager_centers`
   자신의 INSERT/DELETE 정책에 함수 없이 직접 박혀 있던 자기참조 서브쿼리, 그리고 INSERT/UPDATE
   정책의 `role_id`↔`center_roles` 교차참조를 신규 helper 함수(`manager_centers_has_any_row`/
   `role_id_belongs_to_center`/`role_id_is_owner_for_center`, 전부 security definer)로 치환.
   조건식(누가 되고 안 되고의 로직) 자체는 전혀 바꾸지 않았다 — 표현 방식만 RLS rewriter에게
   opaque한 함수 호출로 바꿔 순환 자체를 구조적으로 제거했다.
4. `fix_centers_manager_centers_recursion_draft_proposed.sql` — `centers`의 "승인된 센터
   조회" SELECT 정책(`reservation_functions.sql`/`add_platform_admin.sql`에 동일 재선언,
   이번 배치 이전부터 있던 기존 정책)이 "가입 직후 승인대기 상태인 내 센터도 보이게" 하려고
   `id in (select center_id from manager_centers where account_id = my_account_id())`를 raw
   서브쿼리로 쓰고 있었다. 1~3번 hotfix로는 이 지점을 건드리지 않았는데, 별도 세션이
   `manager_centers`의 "매니저센터 생성" INSERT 정책에 `centers`를 참조하는 조건(orphan/이미
   approved된 센터 self-claim 잔여 경로 차단)을 추가하면서 이 오래된 raw 서브쿼리가 처음으로
   순환 경로에 들어왔다. `my_managed_center_ids()`는 `status='active'`만 걸러 이 정책의 의도
   (pending 상태도 노출)와 안 맞아 그대로 쓸 수 없어서, 동일 패턴의 status 필터 없는 신규
   헬퍼 `my_center_ids_any_status()`를 추가해 그 절만 교체했다.

네 파일 모두 각자 독립적인 rollback 파일 포함, `BEGIN`/`COMMIT` 트랜잭션으로 감싸 부분 적용
상태가 남지 않도록 함. 사용자가 Supabase SQL Editor에서 순서대로(1→2→3→4) 직접 실행하고,
`/manager/staff`에서 스태프 초대가 정상 동작함을 실측 확인했다.

## 2026-08-11 — 담당 강사 복수 지정 + 수강권 허용 정책 변경 Batch 최종 완료: 전체 CI 2연속 Green (feature/social-auth-notifications-attendance-dashboard)

두 번째 SQL(`add_class_trainer_names_rpc_draft_proposed.sql`)까지 적용 완료되면서 이
Batch가 최종 완료됐다. 사용자 리뷰로 RPC 권한을 강화(public/anon EXECUTE 명시적 차단,
authenticated만 허용 + `auth.uid() is not null` 이중 방어)한 뒤 적용 — anon 호출이
401 `permission denied for function class_trainer_names`로 정상 차단됨을 read-only로
확인. `lib/reservations.ts`가 이 RPC(`class_trainer_names`)를 쓰도록 전환하는 코드도
함께 push.

전체 CI(E2E/Unit/Integration/Build) **2연속 Green**으로 최종 검증(run
`31487777454`/`31489758487`, 둘 다 first-attempt·재시도 없음 — E2E 45/45, Unit
213/213, Integration 133/133). `class-trainers-and-pass-selection-mode.test.ts`의
"담당 강사가 지정된 수업은 instructorNames에 이름이 채워진다" 케이스(1차 SQL만 적용된
상태에서 실패했던 바로 그 테스트)도 이제 통과. 기존 P0~P4/P1-15/P1-17 관련 테스트
전부 회귀 없이 통과 확인.

## 2026-08-11 — SQL 적용 완료 + 관리자 UI를 SQL 원래 설계대로 수정 (feature/social-auth-notifications-attendance-dashboard)

`add_class_trainers_pass_selection_mode_draft_proposed.sql`을 Supabase에 적용 완료(사용자
실행, 오류 없음). Read-only 확인: `classes.pass_selection_mode` 컬럼 존재,
`all`=389건/`selected`=85건/합계 474건으로 migration 헤더 주석이 예고한 수치와 정확히
일치. anon PATCH 시도는 RLS에 막혀 0행 no-op임을 별도 확인(쓰기 회귀 없음).

SQL 적용 검증 중 발견한 설계 불일치를 사용자 확인 후 수정: SQL 헤더 주석은 "수강권
0개 선택 시 저장 금지 + '전체 선택' 버튼으로 명시적 전체허용 표현"을 원래 설계로
명시했는데, 이전 세션에서 만든 `app/manager/classes/page.tsx`는 예전 방식("0개 선택 =
자동으로 전체허용")을 그대로 유지하고 있었다. 이번에 SQL 설계대로 수정:
- `resolvePassSelection()` 헬퍼 추가 — 선택 0개면 저장 자체를 막고(신규/반복/수정 모든
  경로), 선택 개수가 그 센터의 pass 전체 개수와 같으면 `mode='all'`(class_allowed_products는
  비워서 저장, 스냅샷 아님), 그 사이면 `mode='selected'`(정확히 선택된 목록만 저장).
- "전체 선택"/"전체 해제" 버튼 추가(기존 "선택 해제(모든 수강권 허용으로 전환)" 버튼
  대체). 신규 등록 폼은 기본값 'all'을 "모든 chip 체크"로 시각화하기 위해 열 때부터
  전체 체크 상태로 시작. 수정 폼은 `c.passSelectionMode`를 읽어 'all'이면 전체 체크,
  'selected'면 실제 저장된 목록으로 정확히 재구성.
- 이 변경으로 기존 E2E가 가정하던 "빈 선택=전체허용" 상호작용이 전부 깨져서(디폴트가
  이제 전체 체크라 특정 pass 1개를 고르려면 먼저 전체 해제부터 해야 함) 영향받는 3개
  스펙 파일(`class-allowed-products.spec.ts`, `new-class-creation.spec.ts`,
  `membership-schedule-rules.spec.ts`)의 관련 테스트를 새 상호작용 순서(전체 해제 →
  개별 선택)와 새 상태 표현("전체 체크 개수" 기준, 0개 기준 아님)에 맞춰 수정. 로직
  검증(RPC가 실제로 무엇을 허용/거부하는지)은 그대로 유지 — 이번 수정은 순수하게
  "UI가 그 상태에 도달하는 상호작용 순서"만 바꾼 것.
- `npm run build` 타입체크 + 단위테스트 213/213 통과 확인(로컬). Integration/E2E는
  로컬에 테스트 자격증명이 없어 브랜치 push 후 GitHub Actions CI로 검증(아래 별도 기록).

**CI 1차 실행에서 발견 + 수정(진짜 앱 버그, race condition)**: E2E 3건이 재진입 시
"1개만 선택됨"을 기대했는데 "14개(그 센터 pass 전체) 선택됨"으로 실패(run
`31484011506`). 원인: `save()`가 `setFormOpen(false)`(시트가 즉시 닫힘)를
`await loadClasses(...)`(목록 재조회) 완료 **전에** 실행해, 저장 직후 곧바로 같은
수업을 재클릭하면 `openEdit()`이 아직 갱신 전인 stale `ManagedClass.passSelectionMode`를
읽고 있었다(실제로는 방금 'selected'로 저장됐는데 목록엔 여전히 옛 'all'이 남아 있어
전체 체크로 잘못 표시). 수정: `lib/classes.ts`의 스케줄 복사 전용 내부 함수였던
`fetchClassPassMode()`를 `fetchClassPassSelectionMode()`로 공개(export)하고,
`openEdit()`이 목록 캐시 대신 이 함수로 그 class의 실제 현재 `pass_selection_mode`를
다시 조회해 하이드레이트하도록 변경 — 목록이 아직 안 갱신됐어도 항상 정확한 값을 보여줌.

## 2026-08-11 — 담당 강사 복수 지정 + 수강권 허용 정책 변경 Batch (feature/social-auth-notifications-attendance-dashboard)

P3-1(수업 구분과 복수 강사 배정) 중 "복수 강사 배정"을 로드맵에 포함하기로 결정하고
구현. SQL은 `add_class_trainers_pass_selection_mode_draft_proposed.sql`(+ rollback)에
작성만 해뒀고 **아직 Supabase에 실행하지 않음**(STOP 규칙 유지, 사용자 승인 후 별도 실행
필요).

- **강사 복수 지정**: 기존에 있었지만 앱 코드가 전혀 쓰지 않던 `class_trainers` 테이블을
  재사용. 강사 후보는 "스태프 & 권한"의 해당 센터 active 스태프 전체(역할 구분 없음).
  `lib/classes.ts`에 `fetchClassTrainers`/`setClassTrainers`/`setClassTrainersBulk` 추가.
  `app/manager/classes/page.tsx`(수업 등록/수정 시트)에 기존 "예약 가능 수강권" chip
  선택 UI와 동일한 패턴으로 담당 강사 다중 선택 UI 추가(단건 등록·반복 등록·수정 전부
  지원). 회원 예약 화면(`app/reservation/page.tsx`, `lib/reservations.ts`
  `fetchMonthData()`)에는 지정된 강사 이름을 "이름 외 N명" 형식으로 노출.
- **수강권 허용 정책 변경(0건=전체허용 → 명시적 선택제)**: `classes.pass_selection_mode`
  (`'all'|'selected'`) 컬럼 신규 추가. 관리자 UI에서 "예약 가능 수강권"을 하나도 선택하지
  않으면 `'all'`(기존 0건=전체허용과 100% 동일 동작), 하나 이상 선택하면 `'selected'`로
  저장 — `selectedProducts.length`로부터 파생시켜 UI에 별도 토글을 추가하지 않았다.
  `usable_memberships`/`usable_memberships_for_classes`/`reserve_class`/
  `reserve_with_membership` 4개 RPC의 cap 체크·P1-17 override 체크 기준을
  "class_allowed_products 행 존재 여부"에서 "pass_selection_mode 값"으로 변경(SQL,
  미실행). 기존 474개 class는 migration으로 100% 동일 동작 보존(0건=`'all'`, 1건
  이상=`'selected'`, class_allowed_products 자체는 한 행도 안 건드림).
- **반복 그룹 일괄적용 시 정책 불일치 방지**: `updateClassGroup()`은 title/start/end/
  capacity만 그룹 전체에 반영하고 개별 인스턴스의 다른 컬럼은 안 건드리는 기존 설계라,
  그 경로에서도 수정 중인 인스턴스의 `pass_selection_mode`만 selectedProducts와 어긋나지
  않도록 `lib/classes.ts`에 좁은 setter `updateClassPassSelectionMode()`를 추가해 별도로
  맞춰줌(다른 필드 전체를 재작성하는 `updateClass()` 대신).
- **스케줄 복사(`copySchedule`/`insertCopiedClasses`)**: 원본 수업의 `pass_selection_mode`
  와 담당 강사도 함께 복사하도록 확장. `copySchedule()` 자체는 어떤 UI에서도 호출되지
  않는 미사용 함수로 확인돼(grep) 갱신하지 않음(도달 불가능한 코드라 위험 없음) — 실제
  사용되는 `copyByWeekday`/`copyByDate`만 수정.
- **기존 회귀 테스트 2건, 새 RPC 기준에 맞춰 수정(중요)**: `pass_selection_mode` 도입으로
  RPC의 override/cap 판정 기준이 바뀌면서, `class_allowed_products`에 직접 행만 넣고
  `pass_selection_mode`는 신경 쓰지 않던 기존 통합 테스트들이 SQL 적용 후 조용히 의미를
  잃거나(예: F가 실제로는 아무것도 증명하지 못한 채 우연히 통과) 뒤집힐 수 있었음(예: E가
  기대하던 override 성공이 거부로 바뀜) — 실행 전에 코드 리뷰로 미리 발견해 수정:
  `tests/integration/setup.ts`의 `createFutureTestClass()`에 `passSelectionMode` 옵션
  추가(값을 명시적으로 안 넘기면 기존 동작과 완전히 동일, 기존 테스트 전부 무영향),
  `class-allowed-products-enforcement.test.ts`의 거부 케이스 1곳과
  `schedule-rule-override.test.ts`의 D~J 전부(7곳)에 `passSelectionMode: "selected"`를
  명시.
- **신규 통합 테스트**: `tests/integration/class-trainers-and-pass-selection-mode.test.ts`
  추가 — class_trainers CRUD/신규 RLS(비스태프 계정 거부)/`instructorNames` 노출/
  `pass_selection_mode` 저장·조회/`updateClassPassSelectionMode()` 단독 동작/
  `copyByDate()`의 정책·강사 복사까지 커버. SQL 미실행 상태에서는 `pass_selection_mode`
  관련 케이스와 복사 테스트, 신규 RLS 케이스가 실패하는 것이 정상(예상된 실패).
- `npm run build` 타입체크 통과 확인(SQL은 미실행이라 실제 통합 테스트 실행/CI 검증은
  SQL 적용 후 별도로 필요 — `docs/TODO.md` P3-1 참고).

## 2026-08-11 — PR #44 안정화 Batch(Phase 1~4) 최종 완료: 전체 CI 2연속 Green (feature/social-auth-notifications-attendance-dashboard)

P1-17(Phase 1, 신규 예약 override 정책)/RES-002(Phase 2)/TEST-004(Phase 3)/TEST-003
(Phase 4) 4개 Phase를 하나의 배치로 순서대로 진행 후, 전체 CI(E2E/Unit/Integration/Build)
2연속 Green으로 최종 검증(run `31459078105`/`31460392240`, 둘 다 first-attempt·재시도
없음 — E2E 45/45, Unit 213/213, Integration 123/123). 검증 과정에서 신규 통합 테스트
자체의 결함 2건을 실측으로 발견해 수정(둘 다 test bug, 앱/SQL 무관):
(1) `schedule-rule-override.test.ts`의 A/B/C가 `reserve_class`(자동 매칭)를 써서, 공유
테스트센터에 있던 다른 membership으로 우연히 통과/실패할 수 있던 문제 →
`reserve_with_membership`으로 membership_id를 직접 지정하도록 수정.
(2) `month-data-memberships-row-limit-regression.test.ts`가 `beforeAll` 마지막에 남은
managerB 세션인 채로 managerA 계정의 `fetchMonthData()`를 호출해 RLS에 막혀 전부 빈
배열이 돌아오던 문제(세션 전환 누락) + 실제로 만들지 않은 centerA class를 기대하던
잘못된 대조군 assert 제거. 각 Phase의 상세 내용은 아래 개별 항목 참고. PR #44는 여전히
MERGE BLOCKED(main merge는 별도 명시적 요청 전까지 하지 않음).

## 2026-08-11 — TEST-003(#43, Phase 4) 근본 원인 확정 + 수정: daily-book-limit.spec.ts CI noise (feature/social-auth-notifications-attendance-dashboard)

"그냥 flaky"로 단정하지 않고 실제 실패 로그(run `31393468107`)를 직접 조사 — 정확한 실패
지점을 특정함: `expect(locator).toBeVisible()` (`.class-row`의 "취소" 버튼), timeout
10000ms, 첫 시도 실패 → 재시도 즉시 통과. 코드 추적 결과 `app/reservation/page.tsx`의
`doReserve()`/`handleCancel()`은 RPC 성공 → `setConfirmClass(null)`(시트 닫힘, 이 체크는
바로 통과) → `await load()`(전체 재조회) 순서로 동작해, 시트가 닫히는 시점과
`.class-row` 버튼이 갱신되는 시점 사이에 실제 간격이 존재한다. 이 스펙은 예약/취소
왕복을 최대 9회 반복하는 유일한 파일이라(파일 자체 주석에 이미 문서화됨) CI 부하 시 그
간격이 Playwright 기본 expect timeout(10초)을 넘기는 사례가 실측됨 — 예약 자체는 이미
성공한 뒤였으므로 앱/RPC 버그도 아니고, assert 자체도 실제로 유효한 상태 전이를 기다리는
것이라 test-logic 결함도 아니다. 분류: CI 인프라/타이밍 이슈. 수정:
`tests/e2e/settings/daily-book-limit.spec.ts`에서 정확히 이 버튼 상태 assert 5곳만
timeout을 20초로 확장(무조건적인 전체 timeout 증가나 retry 추가가 아니라, 진단된 병목
지점에만 적용). CI 검증은 다음 단계에서 진행.

## 2026-08-11 — TEST-004(#45, Phase 3) 수정: 공유 테스트센터 classes 누적 self-healing sweep (feature/social-auth-notifications-attendance-dashboard)

Read-only 재진단(사용자가 Supabase SQL Editor에서 직접 조회) 결과 공유 테스트센터
(`통합테스트센터-da48c9`)에 classes가 1761건까지 누적돼 있음을 확인 — 이미 문서화된
"CI 취소 시 afterAll 미실행"(예: `admin-assignment-security.test.ts`의 "성공경로-*" 8종
~812건) 외에, `diagnose-settings-live-values.test.ts`가 **매 실행 결정적으로** leak하고
있던 별도 원인을 새로 발견: `cleanupTestClass()`(매니저 세션 RLS 기준)가 confirmed 상태
예약의 delete를 조용히 0건으로 실패시켜(private-class-capacity.test.ts에서 이미 확인된
것과 동일한 RLS 정책 원인) reservations/classes가 성공적인 실행에서도 항상 남았다(141건,
2026-08-03부터).

수정: `tests/integration/setup.ts`의 `getOrCreateOwnedTestCenter()`에 self-healing sweep
추가 — start_time이 1시간 이상 과거인 class를 이름이 "통합테스트센터-%"인 센터에서만
자동 정리(파일마다 정리 로직을 따로 만들 필요 없이, 거의 모든 통합 테스트 파일이 이
함수를 beforeAll에서 호출하므로 스위트 전체가 자동으로 self-healing됨).
`diagnose-settings-live-values.test.ts`는 `daily-book-limit-wiring.test.ts`로 정리 —
당일예약 describe는 `operational-settings-wiring.test.ts`와 완전 중복이라 제거, 일일한도
describe(저장소에서 유일한 daily_book_limit 통합 커버리지)는 유지하되 admin(service_role)
기반 `cleanupTestClassAdmin()`으로 교체해 leak을 근본적으로 막았다. 이미 쌓인 1761건은
별도 cleanup SQL 없이 다음 CI 실행에서 sweep이 자동으로 정리한다(전부 start_time이 이미
과거라 즉시 대상). CI 검증은 다음 단계에서 진행.

## 2026-08-11 — RES-002(#42, Phase 2) 수정: fetchMonthData()의 myMems 1000행 cap (feature/social-auth-notifications-attendance-dashboard)

`lib/reservations.ts`의 `fetchMonthData()`가 "내가 수강권을 보유한 센터 집합"을 구하는
`memberships` 쿼리(`myMems`)에 `.range()` 페이지네이션이 없어, 한 계정이 여러 프로필로
1000개 넘는 memberships를 가지면 1000번째 이후 행이 잘려 그 안에만 있던 센터가 통째로
회원 화면(달력)에서 안 보일 수 있었다 — 같은 함수의 `classRows`(이미 수정됨)와 동일한
PostgREST 기본 응답 행 수 제한 문제. `classRows`/`fetchUsableMembershipsByClass`와 동일한
`.range()` 반복 조회 패턴으로 수정(순수 코드 수정, SQL 변경 없음). 회귀 테스트
`tests/integration/month-data-memberships-row-limit-regression.test.ts` 신규 추가 — 1005개
필러 membership 뒤에 있는 target membership(자녀 프로필 소유)이 여전히 정확히 감지되는지,
가족 profile 간 membership 공유 구조가 페이지네이션 추가로 깨지지 않는지 함께 검증. CI
검증은 다음 단계에서 진행.

## 2026-08-11 — P1-17(Phase 1): 신규 정책 "관리자 직접 지정 수강권은 schedule_rules보다 우선" (feature/social-auth-notifications-attendance-dashboard)

PR #44 안정화 Batch의 Phase 1. `usable_memberships`/`usable_memberships_for_classes`/
`reserve_class`/`reserve_with_membership` 4개 함수에 "class_allowed_products에 이 product가
명시적으로 지정돼 있으면 membership_schedule_rules를 무시한다"는 override 조건을 추가
(`fix_membership_schedule_rule_override_draft_proposed.sql`, 사용자가 Supabase SQL Editor에서
적용 완료). git의 `reservation_functions.sql`이 PR #32 이후 라이브와 어긋나 있어(P2-16 기존
문서화) 사용자가 `pg_get_functiondef()`로 직접 추출한 라이브 본문을 기준으로 재작성. 그
과정에서 `reserve_with_membership`(실제 회원 예약 확정 RPC)이 지금까지 membership_schedule_
rules를 전혀 확인하지 않던 별도 갭도 함께 발견해 수정(목록 표시 정책과 실제 예약 정책이
이제 일치). `admin_assign_reservation`은 이미 두 제한을 전부 우회하도록 설계돼 있어 변경
없음. 관리자 UI(`app/manager/classes/page.tsx`)의 schedule-rule 경고를 "모든 수강권 허용"
(danger)과 "특정 수강권 지정"(override 안내, info) 모드로 분리. Regression: 신규
`tests/integration/schedule-rule-override.test.ts`(A~J), `membership-schedule-rules.spec.ts`
갱신(D+F+K/J). CI 검증은 다음 단계에서 진행.

## 2026-08-10 — P1-15 cleanup SQL 적용 + 사후 read-only 재검증 완료 (feature/social-auth-notifications-attendance-dashboard)

사용자가 `cleanup_p1_15_stale_schedule_rules_draft_proposed.sql`을 Supabase SQL Editor에서
A(preview)/B(BEGIN...COMMIT, guard 포함 delete)/C(post-verification) 순서로 직접 실행,
`remaining_target_rules=0` 확인 보고. 이후 임시 read-only 진단(`_diag_p1_15_postcleanup_verify.test.ts`,
workflow_dispatch 전용, 검증 완료 후 삭제)으로 실제 QA 계정/센터 데이터 기준 재확인:
"수강권" 상품(`f6010b96-...`)의 `membership_schedule_rules`가 독립 재조회에서도 0건,
실제 회원(memberB)의 "수강권" memberships 3건 전부가 "테스트" class에서 `usable예측=true`로
재계산됨(status/remaining/expires/classAllowed/scheduleRule 전 조건 true), `class_allowed_products`는
여전히 0건("모든 수강권 허용" 유지). "새로 구매한 수강권"과 "특정 수강권 지정" 케이스는 실제
QA 계정에 새 데이터를 쓰지 않고 격리된 E2E 회귀 테스트(`membership-schedule-rules.spec.ts`
test E/C+D+F)로 그 일반 메커니즘을 검증. 재검증 중 CI도 2연속 Green(run `31419033306`/
`31421494819`, 둘 다 first-attempt) 재확인, 이후 임시 진단 job/워크플로 입력/테스트 파일 전부 제거.
PR #44는 여전히 MERGE BLOCKED(main merge는 별도 명시적 요청 전까지 하지 않음).

## 2026-08-10 — P1-15/P1-16 최종 완료: 실제 QA 버그 root cause 확정·UX 수정, 무관한 GRANT 버그 발견·수정, 전체 CI 2연속 Green (feature/social-auth-notifications-attendance-dashboard)

- **P1-15**: PR #44 수동 QA로 100% 재현된 "모든 수강권 허용해도 사용 가능한 수강권 없음"
  버그의 root cause를 실제 계정 데이터로 확정. `membership_schedule_rules`(수강권 자체의
  요일/시간/수업명 조건)가 `class_allowed_products`("모든 수강권 허용")와 완전히 별개로
  계속 적용되는 게 원인 — RPC는 설계대로 정확히 동작해 로직은 바꾸지 않고, 수업 등록/수정
  화면에 이 상호작용을 미리 알려주는 경고(`.schedule-rule-warning`)를 추가했다
  (`app/manager/classes/page.tsx`, `lib/passes.ts`). unit 1개 + E2E 3개(B/C+D+F/E)
  regression test 작성.
- 실제 QA 계정의 schedule_rules 2건이 무엇 때문에 생겼는지도 read-only로 추적 — 그 규칙이
  가리키는 "수업" 제목의 class가 실제로 2건 존재했고, 각 규칙의 생성 시각이 대응 class의
  생성 시각과 초 단위로 거의 동시라 이미 고쳐진 옛 자동생성 부수효과 버그의 흔적으로
  판단됨. `cleanup_p1_15_stale_schedule_rules_draft_proposed.sql` 작성(미실행, 사용자 결정
  대기).
- **P1-16**(무관한 발견): 위 조사 중 `accounts` 테이블에 service_role GRANT가 없어(처음엔
  SELECT만 추가) `auth-account-bootstrap.test.ts`가 반복 실패하는 걸 발견. 최초 가설
  (`lib/authAccount.ts`의 profiles insert 에러 미확인)은 임시 진단 로그로 실측 검증한 결과
  틀렸음을 확인하고 즉시 원복 — 진짜 원인은 그 테스트의 `beforeAll`이 admin으로 낡은
  throwaway 계정을 정리하려다 GRANT 부족으로 "permission denied"가 나는 것이었다.
  INSERT/UPDATE/DELETE GRANT 추가 SQL 적용 후 해당 테스트 2회 연속 통과 확인.
- 전체 CI(E2E/Unit/Integration/Build) 2회 연속 Green — run `31411383724`(완전
  first-attempt, 재시도 없음), `31413532650`(무관한 기존 flaky 테스트 1건만 1회 재시도,
  P1-15/16 관련 테스트는 전부 first-attempt).
- 상세: `docs/TODO.md` P1-15, P1-16.

## 2026-08-10 — P1-14 최종 완료: cleanup SQL 적용, 사후 검증 중 발견한 self-healing 성능 버그 수정, 전체 CI 2연속 Green (feature/social-auth-notifications-attendance-dashboard)

- 사용자가 `cleanup_p1_14_waitlisted_test_pollution_draft_proposed.sql`을 Supabase SQL
  Editor에서 적용(C-1: memberB_centerA_waitlisted_remaining=0). read-only 진단으로
  독립적으로도 재확인.
- 적용 직후 재실행한 Integration이 다른 증상(`Hook timed out in 30000ms`)으로 계속
  실패 — read-only로 memberB waitlisted가 이미 0건임을 확인해 원래 버그의 재발이 아님을
  먼저 배제한 뒤 조사. 원인은 새로 추가한 `beforeAll` self-healing sweep이 class 하나당
  `cleanupTestClassAdmin()`을 순차 await로 호출했는데, cleanup SQL이 대상으로 삼지 않은
  다른 3개 title에 과거부터 쌓여있던 잔여 class 24건 때문에 순차 round-trip(최대 48회)이
  vitest hookTimeout(30초)을 초과한 것(test bug, 타임아웃 재발/앱 버그 아님). 타임아웃 값을
  올리는 우회 대신 class id를 모아 bulk delete 2회로 바꿔 round-trip 수 자체를 없앴다 —
  부수적으로 다른 4개 title의 역사적 잔여 class 24건도 함께 정리됨.
- 이 수정을 반영한 전체 CI(E2E→Unit→Integration→Build)를 2회 연속 실행 — 둘 다
  first-attempt Green(재시도 없음): run `31367089839`(pull_request), `31368870324`
  (workflow_dispatch), 둘 다 headSha `80889d7`. `attendance-policy.test.ts` 5/5 통과,
  두 run 모두 사후 read-only 진단으로 memberB waitlisted=0 재확인 — 두 번째 run은 이
  테스트가 그 사이 새 waitlisted 예약을 만들었다가 afterAll이 정상적으로 지운 뒤의 상태라
  cleanup 로직이 구조적으로 작동함을 실측으로 증명함(우연히 DB가 깨끗했던 게 아님).
- `new-class-creation.spec.ts`(TEST1/2/4/5/6)와 `class-allowed-products.spec.ts`(5개
  테스트) 전부 같은 CI run에서 회귀 없이 통과 확인 — 신규 테스트 추가 없이 기존 스펙 재사용.
- Vercel Preview도 같은 headSha 기준 배포 성공 확인. PR #44는 OPEN·MERGEABLE·충돌 없음
  (main에는 merge하지 않음).
- 상세: `docs/TODO.md` P1-14(해결 완료로 갱신).

## 2026-08-10 — P1-14: attendance-policy.test.ts 대기예약 누적 원인 확정 + 재발 방지 코드, cleanup SQL 작성(미실행) (feature/social-auth-notifications-attendance-dashboard)

- P2-21 작업 중 발견한 `attendance-policy.test.ts`의 3~4연속 Integration 실패("이번 주
  대기예약 가능 횟수 초과")를 read-only 진단(임시 CI 진단 파일, 실행 후 삭제)으로 실측
  조사. memberB의 waitlisted 예약이 centerA에 13건 누적돼 있었고, 전부 정확히 같은 class
  title("P3 출결-대기거부")·profile·center — 단발 사고가 아니라 이 테스트를 실행할 때마다
  거의 매번 1건씩 쌓인 패턴.
- 근본 원인을 코드로 확정: `reservations`의 RLS DELETE 정책이 `status in
  ('cancelled','no_show')`만 허용하는데, 이 테스트가 검증 목적상 waitlisted 상태로 남기는
  예약을 매니저 세션(RLS 적용) 기반 `cleanupTestClass()`로 지우려 해 매번 에러 없이 조용히
  0건 삭제로 끝났다. 완전히 동일한 원인이 `private-class-capacity.test.ts`에서 이미 한 번
  발견·우회된 적이 있었는데(그 파일 자체 주석) 그 교훈이 이 파일에는 전파되지 않았던 것.
- 재발 방지: `tests/integration/setup.ts`에 admin(service_role) 기반 `cleanupTestClassAdmin()`
  추가, `attendance-policy.test.ts`의 `afterAll`을 이걸로 전환하고 `beforeAll`에 이 파일
  전용 잔여물 self-healing 정리를 추가.
- 과거 누적분(13건) 정리는 `cleanup_p1_14_waitlisted_test_pollution_draft_proposed.sql` +
  롤백 안내 파일로 작성(A. read-only preview / B. 단일 트랜잭션 atomic cleanup / C.
  post-commit 검증 구조, admin_action_logs FK NOT EXISTS 가드 포함) — static audit까지만
  진행하고 Supabase에는 실행하지 않음(사용자가 SQL Editor에서 직접 실행 예정).
- 상세: `docs/TODO.md` P1-14.

## 2026-08-10 — P2-21: PR #44 수동 QA 버그 재현 조사(진행 중, 종결 아님), TEST4/TEST5(구매 직후 즉시 사용 가능/goods 배제) 추가, 무관한 Integration 블로커 발견 (feature/social-auth-notifications-attendance-dashboard)

- PR #44 수동 QA로 보고된 "신규 수업은 회원이 유효한 수강권을 보유해도 사용 가능한
  수강권이 없다고 뜬다"는 증상을 read-only 진단 → admin client 직접 insert 비교 →
  실제 Playwright 브라우저로 관리자 UI 등록 재현(모든 수강권 허용/특정 pass 1개 허용
  둘 다) → RPC 직접 호출 → 회원 실제 브라우저 재현까지 전부 실측했으나 재현 실패.
  TEST_MANAGER_A/TEST_USER_A/centerA 기존 fixture로는 앱 버그를 찾지 못함.
- 조사 중 발견한 것은 앱 버그가 아니라 테스트 자체의 결함 3건(전부 코드 변경 없이
  테스트만 수정): Node 쪽 인증 안 된 세션으로 `class_allowed_products`를 조회해 RLS에
  항상 막힌 것, 테스트가 고른 90/91일 뒤 날짜가 예약 오픈 기한(기본 60일)을 초과해
  `reserve_with_membership()`이 설계대로 정확히 거부한 것, 재진입 클릭 전에 달력 날짜
  칸을 안 눌러 `.class-row`가 안 보였던 것.
- `tests/e2e/admin/new-class-creation.spec.ts`(신규): 관리자 UI로 실제 수업을 등록하는
  경로를 exercise하는 최초의 자동 테스트(기존엔 전부 admin client 직접 insert로 setup) —
  TEST1/TEST2(모든 수강권 허용/특정 pass 1개 허용)/TEST6(기존 방식 대조군)에 이어,
  사용자 지시로 TEST4(구매 직후 즉시 사용 가능 — 실제 결제 흐름 전체: 구매 버튼 →
  센터 구매 시트 → checkout mock 결제 → 예약창 복귀 → 새로고침 없이도 즉시
  `.pass-pick-list`에 반영 → 실제 예약 성공)와 TEST5(goods는 적용 가능 수강권/구매
  가능 목록 어디에도 노출 안 됨)까지 추가. 전부 실제 브라우저 3회 연속 통과.
- 구매 직후 상태 갱신 경로는 client-side 캐시 갱신이 아니라 전체 페이지 재로드
  (`window.location.href`)로 구현돼 있어 구조적으로 stale-cache 여지가 없음을 실측 확인.
- **주의(이전 기록 정정)**: 이 항목을 처음 기록했을 때 "전체 CI 3연속 Green"이라고 썼으나
  부정확했음 — 실제로는 E2E/Unit만 Green이고 Integration은 3회 연속 실패 중(무관한
  `attendance-policy.test.ts` 주간 대기예약 한도 이슈, `docs/TODO.md` P1-14 참고). PR #44는
  아직 merge하지 않음.
- 상세: `docs/TODO.md` P2-21, P1-14.

## 2026-08-09 — P2-20 최종 완료: cleanup SQL 적용, RPC 페이지네이션 개선 실측, 진단 계측 전체 제거 (feature/social-auth-notifications-attendance-dashboard)

- **cleanup SQL 적용 완료**: `cleanup_p2_20_e2e_test_pass_duplicates_draft_proposed.sql`을
  사용자가 Supabase SQL Editor에서 직접 실행. 첫 시도는 BEGIN+DELETE와 COMMIT을 서로 다른
  두 번의 Run으로 나눠 실행해 커넥션 풀링으로 세션이 갈리는 바람에 실제로는 아무것도
  커밋되지 않은 것을 사용자가 재조회로 발견(891/1557 그대로) — SQL을 A(read-only
  preview)/B(BEGIN~COMMIT을 한 번의 Run으로, 내부 4중 검증 후 자동 커밋/롤백)/C(post-commit
  verification) 구조로 재작성 후 재실행해 성공. 결과: centerA `"E2E 테스트 수강권"`
  891→5건(살아있는 예약이 참조하는 것만 보존), TEST_USER_A 전체 memberships 1557→730건.
- **RPC 페이지네이션 개선 실측 확인**: `.pass-pick-list` 미표시를 일으켰던
  `fetchUsableMembershipsByClass()`의 `.range()` 순차 왕복이 cleanup 후 36개 class
  기준 27페이지/12.4~13.9초 → 2페이지/1.07초로 12배 이상 단축됨을 CI에서 실측.
- **임시 진단 계측 전체 제거**: `lib/_diag220.ts`,
  `tests/integration/_diag_memberships.test.ts` 삭제, 4개 파일의 `diagEvent`
  호출/import 제거(goal1 수정 자체인 `openTokenRef`/`userEditedRef`는 유지),
  `.github/workflows/test.yml`의 `diag` job/`diag_only` input 제거해 원래 구조로 복원.
- **최종 검증**: class-allowed-products.spec.ts 3연속 Green(goal1/goal2 포함),
  전체 CI(E2E/Unit/Integration/Build) 3연속 Green, Vercel Preview 배포 성공,
  P4 sales dashboard 회귀 없음(`dashboard-summary.test.ts` 7/7 등).
- 상세: `docs/TODO.md` P2-20(해결됨 처리).

## 2026-08-09 — P2-20: 관리자 class_allowed_products 선택 소실 수정 + `.pass-pick-list` 원인 규명(cleanup SQL 적용 대기) (feature/social-auth-notifications-attendance-dashboard)

- **goal1 수정 완료**: `app/manager/classes/page.tsx`의 `openEdit()` — 초기
  `fetchClassProducts()` hydrate 응답이 사용자의 chip 선택보다 늦게 도착하면 무조건
  `setSelectedProducts(ids)`가 실행돼 방금 한 선택을 덮어쓰는 race condition이었다.
  `openTokenRef`(요청 세대)+`userEditedRef`(dirty flag) 가드를 추가해, 더 최신 요청이거나
  사용자가 이미 편집했으면 초기 hydrate 결과를 적용하지 않도록 구조적으로 수정. `window.__p220`
  in-memory 이벤트 버퍼(`lib/_diag220.ts`, `console.log` 대신 — CDP 라운드트립이 원래 race
  타이밍 자체를 바꿔버리는 것을 실측으로 확인해 대체)로 재현/수정을 CI에서 실측 검증함.
- **goal2 원인 규명**: `.pass-pick-list`가 회원 예약화면에서 안 뜨는 원인은
  `lib/reservations.ts`의 `fetchUsableMembershipsByClass()`가 `usable_memberships_for_classes`
  RPC 응답을 `.range()`로 1000행씩 순차 페이지네이션하는 구조 때문 — TEST_USER_A의 테스트
  센터 소속 membership 891건(`createTestMembershipAdmin()`이 get-or-create로 고쳐지기 전
  누적된 `"E2E 테스트 수강권"` historical duplicate)이 class당 ~744행의 RPC 응답을 만들어,
  실패 재현 조건(수업 36개)에서 27번 순차 왕복(총 12.4~13.9초)이 발생함을 CI 실측으로
  확인(단일 RPC 호출 자체는 항상 0.3~0.9초로 빠름 — "membership이 많으면 서버가 느리다"가
  아니라 "응답이 커져서 클라이언트 왕복이 늘어난다"가 정확한 인과관계).
- `cleanup_p2_20_e2e_test_pass_duplicates_draft_proposed.sql`(신규, 적용 대기): 정확한
  product_name+center_id로 대상 식별, 참조하는 FK 6개 테이블(reservations 포함, 살아있는
  waitlisted 예약 3건 발견돼 그 membership은 NOT EXISTS로 보존) 전부 방어, LOCK TABLE +
  미리보기/실삭제 건수 일치 검증. Claude는 실행하지 않음 — 사용자가 Supabase SQL Editor에서
  직접 실행 후 재검증 예정.
- 상세: `docs/TODO.md` P2-20.

## 2026-08-08 — P4: 매출/통계 대시보드 (manager_dashboard_summary RPC, SQL 적용 대기) (feature/social-auth-notifications-attendance-dashboard)

- **감사 결과**: `lib/sales.ts`의 기존 `summarize()`는 이미 불러온 결제 행 배열을 클라이언트에서
  reduce하는 방식뿐이라(DB 집계 아님), 이 세션에서 이미 두 번 실제로 겪은 PostgREST 기본 1000행
  응답 제한(`fetchClasses`/`fetchUsableMembershipsByClass`)과 같은 종류의 위험이 있었다. 또한
  **Mock(테스트) 결제와 실제 매출을 구조적으로 구분할 방법이 `payments` 테이블에 없었다** —
  유일한 단서는 `pg_transaction_id`가 `"mock_"`로 시작한다는 미문서화 문자열 관례뿐.
- `fix_payments_payment_provider_draft_proposed.sql`(신규, 적용 대기): `payments.payment_provider`
  컬럼 추가(nullable, mock/toss/portone) + `confirm_test_payment()`(유일한 실제 mock 발급
  경로, 8곳 중 나머지 7곳은 매니저 신뢰 경로라 손대지 않음)가 자기 결제 행에 `'mock'`을
  명시적으로 채우도록 재정의 + 기존 mock 행 백필(WHERE로 좁힌 UPDATE).
- `add_manager_dashboard_summary_draft_proposed.sql`(신규, 적용 대기): `manager_dashboard_summary
  (p_center_id, p_from, p_to)` RPC 신규 — 오늘/이번달/기간 매출, 결제 건수, 결제수단별,
  수강권/상품 매출(`payments.membership_id → memberships.product_id → products.product_kind`
  조인으로 구분 — `revenue_category`는 `registerPayment()`가 항상 `'membership'`만 저장해
  신뢰 불가능함을 코드 감사로 확인), 미수금, 일별 매출 배열을 SQL 집계(SUM/COUNT)로 DB
  안에서 직접 계산 — `payment_provider='mock'` 행은 모든 집계에서 명시적으로 제외.
- `lib/sales.ts`: `fetchDashboardSummary()` 추가(위 RPC 호출), `DashboardSummary` 타입 추가.
- `app/manager/page.tsx`: 센터 선택 바로 아래에 기간 선택(오늘/7일/30일) + 요약 카드(오늘 매출/
  이번달 매출/기간 매출·건수/미수금/수강권 매출/상품 매출) + 일별 매출 막대그래프 추가,
  `pass.sales.view` 권한으로 게이트(기존 "매출 관리" 메뉴 링크와 동일 권한 재사용). 로딩/에러
  상태 명시적으로 처리.
- `tests/integration/dashboard-summary.test.ts`(신규): 권한 차단, 결제수단별 매출 합계, 환불
  차감, 미수금, KST 자정 경계(오늘 00:05 vs 어제 23:55), Mock 결제 완전 제외(실제로 저장은 되지만
  통계에서 빠짐을 직접 증명), 수강권/상품 매출 구분을 전부 삽입 전/후 델타 비교로 검증(공유
  테스트 센터가 이전 실행 데이터를 계속 갖고 있어도 몇 번을 반복 실행해도 항상 성립).
- 위 SQL 두 파일이 Supabase에 적용되기 전까지는 `dashboard-summary.test.ts`의 모든 테스트가
  실패한다(RPC 없음/컬럼 없음) — 예상된 실패, 적용 후 재실행 필요.

## 2026-08-08 — P4 후속: manager_dashboard_summary() daily 필드 컬럼 별칭 버그 수정 (SQL 적용 대기) (feature/social-auth-notifications-attendance-dashboard)

- **분류: SQL 버그**(앱 코드/테스트 코드/인프라 문제 아님) — CI의
  `dashboard-summary.test.ts`가 SQL 적용 직후 재실행에서 6건 전부
  `"column d.date does not exist"`로 실패해 발견.
- 원인: `daily` 필드를 만드는 서브쿼리에서 날짜 목록 별칭은 `days`(컬럼 `date`), 결제
  합계 별칭은 `d`(컬럼 `pdate`/`revenue`)로 분리해뒀는데, `json_build_object`와
  `order by`에서 실수로 `d.date`를 참조했다(`days.date`였어야 함) —
  `add_manager_dashboard_summary_draft_proposed.sql` 작성 시점의 복붙 실수.
- `fix_manager_dashboard_summary_daily_bug_draft_proposed.sql`(신규, 적용 대기)로
  `days.date`를 참조하도록 함수 재정의(다른 필드는 전혀 변경 없음).

## 2026-08-09 — 공유 테스트 센터 정리 SQL(v4) 적용 완료 및 검증 (feature/social-auth-notifications-attendance-dashboard)

- `cleanup_shared_test_center_pollution_draft_proposed.sql`을 사용자가 v1→v4까지 반복 끝에
  최종 적용 완료(에러 없음). v1/v2는 `admin_action_logs`(add_admin_assignment.sql) FK를
  놓쳐 실패(둘 다 완전 롤백 확인), v3는 `LOCK TABLE`로 FK race는 해결했지만 지나치게 좁은
  `profile_id in (userA, managerA)` 하한 guard가 실제 모집단(시점에 따라 다른 TEST_*
  계정으로 옮겨다님, 실측 확인)과 어긋나 안전하게 중단됨 — v4에서 그 profile_id 제한과
  하한 guard를 제거하고 "정확한 문자열 + 정확한 center_id"라는 구조적 근거만으로 재작성.
- 적용 후 읽기 전용 진단(diag_only CI 모드)으로 정리 대상 6개(admin_action_logs, orphan
  profiles, "통합테스트 수강권"/"통합테스트 수강권(P3)"/"P0-6 테스트 무제한권" memberships,
  "USABLE-PASS-KIND 테스트 대여품" products) 전부 0건 확인.
- 진단 과정에서 쓴 임시 스캐폴딩(`_diag_pollution.test.ts`, `test.yml`의 `diag`/`diag_only`)
  은 검증 완료 후 전부 제거 — `test.yml`이 조사 시작 이전과 완전히 동일함을 `git diff`로 확인.
- 부수 발견: `accounts` 테이블도 `payments`/`admin_action_logs` 등과 같은 계열로 service_role
  SQL GRANT가 없음(P2-13 계열, `docs/TODO.md`에 기록만 하고 이번 배치에서는 안 고침).

## 2026-08-09 — class-allowed-products.spec.ts 간헐 실패 근본 원인 규명 및 fixture self-healing (SQL 적용 대기) (feature/social-auth-notifications-attendance-dashboard)

- **분류: 테스트 인프라 문제**(class_allowed_products 기능 자체·P4와 무관) — 읽기 전용 진단
  (`tests/integration/_diag_pollution.test.ts`, CI run 31268325509)으로 원인을 직접 확인.
  거의 모든 integration/e2e 테스트가 재사용하는 단일 공유 테스트 센터의 `memberships`가
  PostgREST 1000행 캡에 걸릴 만큼 누적돼 있었고, class-allowed-products.spec.ts는 그 프로필의
  "사용 가능한 수강권" 전체를 나열하는 화면이라 목록이 비대해지며 타임아웃/개수 불일치로
  간헐 실패했다.
- 근본 원인: `createTestMembership()`(tests/integration/setup.ts),
  `createTestMembershipAdmin()`/`createTestGoodsMembershipAdmin()`(tests/e2e/fixtures/testData.ts),
  class-allowed-products-enforcement.test.ts의 로컬 `createMembershipForProduct()`,
  usable-memberships-pass-kind.test.ts의 인라인 생성 — 전부 get-or-create 없이 호출마다 새
  행을 만들었고, `afterAll` 정리가 있어도 CI가 도중 취소되면(GitHub Actions
  concurrency.cancel-in-progress, 또는 재트리거) 실행되지 않아 계속 쌓였다.
- 코드 수정: 위 다섯 곳 전부 `createTestMembershipForProduct()`가 이미 증명한 get-or-create +
  self-healing refresh 패턴으로 교체. `tests/e2e/admin/attendance.spec.ts`는 `beforeAll`에
  고아 프로필("P3 출결-대기용") 자체 정리 스윕을 추가.
- `cleanup_shared_test_center_pollution_draft_proposed.sql`(신규, 적용 대기): 지금까지 이미
  쌓인 데이터의 1회성 정리 — 미리보기 카운트 + 예상 범위 가드 + FK 안전 순서 포함, 실제
  사용자/센터 데이터와 섞이지 않도록 정확한 문자열/계정으로만 범위를 좁힘.
- 범위 밖(별도 기록): 같은 진단에서 `classes` 테이블도 유사하게 누적된 것을 발견
  (`admin-assignment-security.test.ts` 등 다수 파일) — 이번 배치와 직접 관련 없어 `docs/TODO.md`
  P2-19에 별도 기록만 하고 손대지 않음.

## 2026-08-08 — P4 후속: service_role의 payments 테이블 GRANT 누락 (SQL·DB 인프라 문제, 적용 대기) (feature/social-auth-notifications-attendance-dashboard)

- **분류: SQL·DB 문제(인프라 설정)** — 앱 코드·테스트 로직·RPC 함수 자체와는 무관. daily 필드
  버그를 고친 뒤 CI를 재실행하니 `dashboard-summary.test.ts`의 결제 fixture 생성 단계에서
  전부 `"permission denied for table payments"`로 실패.
- 원인: 이 저장소의 기존 결제 생성 경로(`confirm_test_payment` 등)는 전부 `security definer`
  RPC라 호출자의 GRANT와 무관하게 동작해왔다 — 그래서 `payments` 테이블 자체에 service_role
  GRANT가 없다는 사실이 지금까지 드러나지 않았다. 이번 통합테스트가 정확한 집계 검증을 위해
  admin(service_role) 클라이언트로 `payments`에 **직접** insert를 시도한 것이 처음이라 이
  gap이 새로 드러남 — `fix_service_role_missing_grants_for_e2e_admin_draft_proposed.sql`/
  `fix_service_role_missing_grants_products.sql`과 같은 부류(그때도 payments는 대상에
  포함되지 않았음).
- `fix_service_role_missing_grants_payments_draft_proposed.sql`(신규, 적용 대기):
  `grant select, insert, update, delete on payments to service_role;` + 롤백 파일.

## 2026-08-08 — E2E 스위트 전체의 KST 자정 경계 취약점 전수 조사 및 일괄 수정 (feature/social-auth-notifications-attendance-dashboard)

- 직전 커밋에서 `reservation-cancel-grace-period.test.ts` 하나만 고치고 끝내지 않고,
  같은 부류의 버그(고정 `hoursFromNow` + 날짜상대 마감설정, 또는 "지금±N분"으로 계산한
  시각 문자열)가 있는 파일을 저장소 전체(`tests/integration/**`, `tests/e2e/**`)에서
  전수 조사했다. 그 결과 실제로 취약했던 파일 3개를 추가로 확인·수정:
  - `tests/e2e/settings/booking-deadline.spec.ts`, `tests/e2e/settings/cancel-deadline.spec.ts`:
    `kstTimeHHmm(±N)`(E2E fixture판, 이제 삭제)로 계산한 마감 시각과
    `createFutureTestClassAdmin({hoursFromNow: 소수시간})`을 함께 쓰고 있어, KST
    22:00~23:59(자정을 넘겨 수업이 내일 날짜가 됨) 또는 00:00~00:29(상대 시각 계산이
    어제로 역행) 근처에 실행되면 "이미 지남"/"아직 안 지남" 전제가 뒤집혔다.
    `createKstSameDayFutureClassAdmin`(기존 헬퍼, 항상 오늘 안으로 안전하게 클램프)과
    새 고정 상수 `ALWAYS_PAST_TODAY_TIME`("00:01")/`ALWAYS_FUTURE_TODAY_TIME`("23:58")로
    교체 — 상대 계산 자체를 없애 두 방향의 자정 경계 문제를 구조적으로 제거.
  - `tests/e2e/admin/holiday-restores-classes.spec.ts`: "기존 수업"과 "신규 수업"을
    각각 독립적으로 `hoursFromNow`(120시간, 121시간)로 계산했는데, 그 사이 여러 UI
    라운드트립을 거치며 시간이 흘러 두 수업이 다른 KST 날짜에 생길 수 있었다("신규
    수업"의 예약 가능 여부를 검증하는 마지막 단계가 그 행을 못 찾아 타임아웃). 새 헬퍼
    `createClassOnKstDateAdmin(centerId, {kstDate, kstTime})`(신규, testData.ts)로
    "기존 수업"에서 파생한 날짜(`holidayDate`)에 명시적으로 맞춰 생성하도록 변경 —
    상대 계산에 의존하지 않아 시간이 얼마나 흐르든 항상 같은 날짜.
- 전수 조사로 안전함이 이미 확인된 파일들(같은 헬퍼를 이미 쓰고 있거나, 고정 상수만
  쓰거나, `hoursFromNow`가 24시간을 훨씬 넘어 경계와 무관한 경우 등)은 건드리지 않음 —
  자세한 파일별 판단 근거는 이 커밋의 코드 리뷰 기록 참고.

## 2026-08-07 — reservation-cancel-grace-period.test.ts의 KST 자정 경계 취약점 수정 (feature/social-auth-notifications-attendance-dashboard)

- **증상**: CI를 KST 밤 늦게(22시 이후) 돌리면 이 파일의 두 테스트("10분을 초과하고 일반
  취소마감도 지났으면 취소가 차단된다", "deduct_on_late_cancel 켜져 있으면 환급만 안 된다")가
  실패했다. 두 테스트 모두 다른 파일이나 코드 변경과 무관하게, 순전히 실행 시각에 따라
  결과가 갈리는 pre-existing 취약점이었다(이번 배치 이전부터 있던 문제, 우연히 이 배치의
  CI 반복 실행 중 시간대가 걸려서 처음 드러남).
- **근본 원인(두 방향의 자정 경계 문제)**:
  1. `createFutureTestClass(hoursFromNow: 2)`로 수업을 만들면, "지금+2시간"이 KST 자정을
     넘길 때(22:00~23:59 실행) 수업이 "오늘"이 아니라 "내일" 날짜가 된다.
  2. 취소 마감 시각을 `kstTimeHHmm(-30)`("지금-30분")으로 계산했는데, 자정 직후(00:00~00:29
     실행)에는 이 계산이 어제 시각으로 넘어간다 — `group_cancel_days_before=0`(수업과 같은
     날짜)과 결합하면 "수업 날짜(오늘) + 그 시각"이 오히려 아직 지나지 않은 미래가 된다.
  두 경우 다 "취소 마감이 이미 지났다"는 이 테스트들의 전제가 깨져 취소가 차단돼야 할 게
  성공해버렸다(관측된 정확한 증상과 일치).
- **수정**: 단순히 자정 이후 재실행해서 우연히 통과시키는 대신, 시간대와 무관하게 항상
  성립하도록 두 방향 모두 구조적으로 제거했다.
  1. 수업 생성을 `createFutureTestClass(hoursFromNow: 2)`에서 이미 이 저장소에 있던
     `createKstSameDayFutureClass`(같은 파일의 다른 당일예약 테스트들이 이미 쓰는 헬퍼,
     자정 근처면 자동으로 여유를 줄여 항상 "오늘 안"을 보장함)로 교체.
  2. `kstTimeHHmm(-30)`(상대 계산, 자정을 역방향으로 넘을 수 있음) 대신 `"00:01"`(자정 1분
     후, 하루 중 가장 이른 고정 시각)을 상수로 사용 — 테스트가 자정 첫 1분 안에 실행되는
     경우만 빼고 항상 "이미 지났다"가 보장된다. 상대 계산 자체를 없애 문제의 원인을 제거.
  이제 더 이상 쓰지 않는 `kstTimeHHmm()` 헬퍼는 삭제.

## 2026-08-07 — P3 출석/체크인 감사 및 manager_set_attendance() 통합 (feature/social-auth-notifications-attendance-dashboard)

- **감사 결과(기존 구조, 새로 만들지 않음)**: 출석 기능은 스키마(`reservations.status`에
  이미 `attended`/`no_show` 포함)·RPC(`manager_set_attendance`)·관리자 UI(예약자 명단, 두
  화면에 각각 구현돼 있음: `app/manager/classes/page.tsx`, `app/manager/page.tsx`)·회원
  화면 상태 표시(`app/my-reservations/page.tsx`)까지 전부 이미 구현돼 있었다.
- **실제로 고친 문제 1 — `manager_set_attendance()` 4중 정의 통합**: 이 함수가 서로 다른
  버전으로 4곳(`add_attendance.sql`, `reservation_functions.sql` 안에 2개,
  `add_admin_assignment.sql`)에 정의돼 있었고, 어느 버전이 실제 운영 DB에 살아있는지 git
  파일만으로는 알 수 없었다(`docs/TODO.md` P0-3에 이미 알려진 migration ledger 갭과 동일
  종류). `fix_attendance_consolidate_and_guard_draft_proposed.sql`로 가장 최근 버전(v4,
  cancelled_by/cancelled_at audit 컬럼 포함)을 유일한 정의로 통합 — **사용자가 운영 DB에
  적용 완료(2026-08-07)**.
- **실제로 고친 문제 2 — 대기(waitlisted) 예약도 출석 처리가 가능했던 버그**: 대기는 아직
  확정된 적이 없어(수강권도 차감 안 됨) "출석했다/안 했다"를 매길 대상이 아닌데, RPC도
  관리자 UI도 이를 막지 않았다. 같은 SQL 파일에서 서버 가드 추가, 두 관리자 UI 모두에서
  대기 상태일 때 출석/결석 버튼을 숨김.
- **실제로 고친 문제 3 — "결석" 버튼 라벨이 실제 동작과 반대였던 버그**: `status` 타입에는
  애초에 "결석"이라는 값이 없다(`attended`/`no_show`만 존재) — "결석" 버튼은 실제로는
  `manager_set_attendance(id, 'confirmed')`를 호출해 출결 표시를 취소(되돌리기)하는
  동작이었다. 진짜 결석(no-show) 처리 버튼은 "노쇼"라는 별도 이름으로 존재했다. 두 관리자
  UI 모두에서 라벨을 "되돌리기"/"결석(노쇼)"로 정정(로직 변경 없음, 표시만 정정).
- **정책 확정(코드로 확인)**: 취소(cancelled)는 최종 상태 — 다시 출석/결석/노쇼로 못 바꿈.
  대기는 출석 대상 아님(위 버그 수정으로 강제). 지각(late) 상태는 이 시스템에 없고 이번
  MVP에도 추가하지 않음(스키마 확장이 필요한 별도 제품 결정, docs/TODO.md 기록).
- **테스트**: `tests/integration/attendance-policy.test.ts`(신규) — 취소 최종상태 확인(어느
  버전이 라이브였는지 실제 동작으로 확인), 대기 출석거부(SQL 가드, 미적용 시 예상된 실패),
  타 센터 매니저 차단, 프라이빗 수업 동일동작. `tests/e2e/admin/attendance.spec.ts`(신규) —
  출석→결석(노쇼)→되돌리기→예약취소 전체 흐름, 대기 예약 버튼 숨김, 프라이빗 수업 검증
  (전부 실브라우저).
- **범위 밖**: 노쇼 자동 처리, 일괄 출석 처리(`docs/23_Admin_Feature_Audit.md`에 이미
  기록된 기존 갭) — 이번 배치 요청 범위(최소 상태 관리 MVP) 밖.

## 2026-08-07 — P2 알림 시스템 감사 및 완성도 보강 (feature/social-auth-notifications-attendance-dashboard)

- **감사 결과(기존 구조, 새로 만들지 않음)**: 예약 확정/취소/대기승격/노쇼/문의답변 알림은
  전부 서버 SQL 트리거(`add_notification_triggers.sql`, `add_inquiries.sql`)로 원인 트랜잭션과
  원자적으로 이미 생성되고 있었다. 휴무일 취소 알림도 이미 라이브 상태임을 확인
  (`fix_holiday_history_and_notification_draft_proposed.sql`이라는 파일명과 달리 실제로는
  이미 적용돼 있음 — 같은 동작을 전제하는 `fix_holiday_delete_restores_classes.sql`이 이미
  merge된 P0 통합테스트로 검증됨). 딥링크 권한 안전성(없는/권한 없는 대상이면 조용히
  fallback), 센터 간 알림 격리(트리거가 항상 해당 센터 매니저만 대상)도 이미 안전하게
  설계돼 있음을 코드 감사로 확인.
- **고친 것**: `admin_assigned`/`admin_cancelled` 알림 종류(관리자 직접배치/취소, P1 이전
  배치에서 트리거에는 이미 추가됐지만)가 `lib/notifications.ts`의 `NotiKind` 타입/이모지
  매핑에는 빠져 있던 것을 추가(기능은 이미 동작했지만 표시가 불완전했음).
- **죽은 설정 연결**: 알림 설정(`app/settings/notifications`)의 예약/대기/리마인더 토글이
  localStorage에만 저장되고 아무 데도 연결되지 않은 죽은 설정이었다(서버 트리거는 항상
  알림을 만듦). 실시간 팝업(`NotificationToaster`)이 이 값을 읽어 팝업 표시 여부를 실제로
  거르도록 연결(`notiPrefKeyForKind`) — 꺼도 알림함에는 그대로 기록되니 나중에 확인 가능,
  서버 발송 자체를 막는 건 예약 트리거 SQL을 건드려야 해서 이번 범위 밖. "혜택·이벤트"
  토글은 그 알림을 만드는 기능 자체가 없어 준비 중으로 명확히 표시(비활성화).
- **회귀 가드 추가**: `tests/integration/notification-center-isolation.test.ts`(신규) —
  centerA에서 발생한 `new_reservation` 알림을 centerB 매니저가 볼 수 없는지 실제 DB로 검증.
  `tests/unit/notiPrefKeyForKind.test.ts`(신규) — 알림 설정 kind→카테고리 매핑 고정.
- **범위 밖(명시적 제외)**: SMS/카카오톡 알림톡/푸시/이메일 발송 — 외부 서비스 계약 필요,
  이번 배치는 앱 내 알림 완성도만 다룸(사용자 지시).

## 2026-08-07 — P1 소셜 로그인(Google/Kakao/Naver/Apple) 배관 보강 (feature/social-auth-notifications-attendance-dashboard)

- **감사 결과**: 소셜 로그인 버튼(Google/Kakao/Naver/Apple)과 `signInWithOAuth()` 호출,
  계정/프로필 부트스트랩 함수(`ensureAccountForCurrentUser()`, `lib/authAccount.ts`)는 이미
  이전 P1 배치에서 구현돼 있었다 — 새로 만들지 않고 실제 신뢰성 gap만 감사로 찾아 보강했다.
- **고친 것**: `ensureAccountForCurrentUser()` 호출이 `app/page.tsx`(홈 화면) `useEffect`에만
  있어, 소셜 로그인의 `redirectTo`가 항상 `/`였기 때문에 지금까지는 우연히 항상 호출됐다 —
  하지만 이건 로그인 방식과 무관하게 보장돼야 하는 로직이라 앱 전체에 한 번만 마운트되는
  `SessionWatcher.tsx`로 옮겨 `SIGNED_IN`/`INITIAL_SESSION` 이벤트에서 호출하도록 변경(멱등이라
  중복 호출 안전).
- **추가한 것**: 소셜 버튼 클릭 시 로딩 상태(중복 클릭·중복 콜백 실행 방지, 로딩 중 다른
  버튼도 비활성화), OAuth 콜백 실패(provider 거부/사용자 취소 시 URL 해시의
  `#error=...&error_description=...`) 감지 후 `/login?oauth_error=...`로 안내 문구와 함께
  되돌리는 처리(`app/page.tsx`, `app/login/page.tsx`).
- **정책 명문화**: 계정 연동(같은 이메일, 다른 로그인 방식) — `docs/08_Decision_Log.md`
  DEC-004로 "자동 병합하지 않는다"를 공식 결정으로 기록(스키마에 `accounts.email`이 없어
  애초에 안전한 자동 매칭이 불가능함을 확인).
- **검토했지만 적용 안 한 것**: "OAuth 후 원래 페이지로 복귀" — 현재 앱에는 email 로그인을
  포함해 "보호된 페이지 → 강제로 /login으로 리다이렉트" 패턴 자체가 어디에도 없어(항상 사용자가
  직접 `/login`으로 이동), 복귀할 "원래 페이지" 개념이 없다는 것을 코드 감사로 확인. 로그인 후
  항상 홈(`/`)으로 이동하는 기존 동작(이메일 로그인과 동일)을 그대로 유지.
- **미해결(외부 설정 필요)**: Google/Kakao/Apple은 Supabase 대시보드에서 아직 provider가
  활성화돼 있지 않아(콘솔 설정은 Claude가 대신 할 수 없음) 실제 OAuth 왕복은 미검증 —
  `docs/TODO.md` P2-1 참고. 네이버는 Supabase 기본 미지원이라 별도 Edge Function이 필요(P2-1b).

## 2026-08-07 — "모든 수강권 허용"인데 보유 pass가 안 보이는 버그 근본 수정 (feature/auth-private-class-membership, PR #41 머지 전 수정)

- **증상(실제 재현)**: `class_allowed_products` 0건(=모든 pass 허용)인 수업에서, 회원이 보유한
  특정 pass 하나가 "사용할 수강권" 목록에서 통째로 빠지고, 심하면 "현재 사용할 수 있는
  수강권이 없어요"까지 뜸.
- **근본 원인**: `app/manager/classes/page.tsx`의 class_allowed_products 저장 로직이
  `autoAddRulesForClass`/`removeRulesForClass`(P3 배치에서 만든 코드)로 `membership_schedule_
  rules`에도 부수효과를 쓰고 있었다. 이 테이블은 사실 `/manager/membership-rules`
  (`lib/passes.ts`)에서 관리자가 **완전히 독립적으로** 관리하는 기존 기능이었는데, 두 기능을
  자동 연동한 게 설계 실수였다 — 저장 타이밍/재시도/CI 취소 등으로 규칙이 완전히 지워지지
  않으면, 그 pass는 해당 규칙이 가리키는 옛 수업 조건에만 영원히 매칭되는 상태로 굳어버려
  이후 어떤 수업에서도 안 보이게 됐다(`usable_memberships_for_classes`의 "규칙이 하나라도
  있으면 그 조건에만 매칭" 의미론과 충돌).
- **수정**: `app/manager/classes/page.tsx`에서 `autoAddRulesForClass`/`removeRulesForClass`
  호출을 완전히 제거 — class_allowed_products 저장은 이제 `class_allowed_products` 테이블만
  건드린다. `lib/classes.ts`의 `autoAddRulesForClass`/`removeRulesForClass`/
  `fetchAllPassProductIds`/`dowFromDate`는 호출자가 없어져 삭제. `lib/classes.ts`의
  `setClassProducts`도 더 이상 이전 선택값을 반환할 필요가 없어 원래 시그니처(`Promise<void>`)로
  되돌림.
- **정책 확정**: `class_allowed_products`와 `membership_schedule_rules`는 이제부터 완전히 독립된
  두 기능이다 — 전자는 "이 수업에 어떤 pass를 쓸 수 있는가"(수업 화면에서 관리), 후자는 "이
  pass는 어떤 요일/시간/수업명에서만 쓸 수 있는가"(membership-rules 화면에서 직접 관리). 어느
  쪽도 서로의 데이터를 자동으로 만들거나 지우지 않는다.
- **후속 발견 1 — `fetchUsableMembershipsByClass()`의 1000행 응답 제한 누락(실제 앱 버그)**: 위
  수정 후에도 CI에서 증상이 재현돼 추적한 결과, 근본 원인은 하나 더 있었다 — 이 함수는
  `usable_memberships_for_classes()` RPC를 "선택된 날짜의 모든 수업 id"를 한 번에 넘겨
  호출하는데, 회원이 보유한 pass가 많고(공유 테스트 계정은 200개 넘게 누적) 같은 날짜에
  수업이 여러 개 있으면 합쳐진 응답 행 수가 PostgREST 기본 제한(1000행)을 넘을 수 있다 —
  `fetchClasses()`에서 이미 한 번 확인·수정한 것과 같은 종류의 문제다. `lib/classes.ts`의
  `.range()` 페이지 단위 반복 조회 패턴을 `lib/reservations.ts`의
  `fetchUsableMembershipsByClass()`에도 동일하게 적용해 수정.
- **후속 발견 2 — E2E 테스트 fixture의 "get-or-create가 소진된 수강권을 그대로 재사용"
  버그(테스트 버그)**: `createTestMembershipForProduct()`가 기존 활성 행을 `status='active'`만
  보고 재사용하면서 `remaining_count`/`expires_at`을 갱신하지 않았다. 이 계정은 전체 E2E
  스위트가 공유해서, 다른 스펙의 무제한 수업 자동매칭 예약(`reserve_class`, 만료 임박순으로
  아무 활성 수강권이나 선택)이 반복 실행되며 잔여횟수를 조용히 0까지 깎을 수 있었다 — 재사용
  시마다 잔여횟수/만료일을 갱신하도록 self-healing 처리.

## 2026-08-06 — P3 수업별 사용 가능 수강권(class_allowed_products) 관리 UI 감사 및 보강 (feature/auth-private-class-membership)

- **기존 구조 감사 결과**: `docs/08_Decision_Log.md` DEC-003("관리 UI 부재")이 2026-08-03에
  작성됐지만, 그 이후 프라이빗 수업 관리자 UI를 추가하던 배치에서 이미 Alternative A(수업
  등록/수정 화면에 다중 선택 UI)가 구현돼 있었음을 확인 — 등록/수정/반복등록
  (`setClassProductsBulk`)/스케줄 복사(`insertCopiedClasses`) 전부 `lib/classes.ts`의
  `setClassProducts`로 정상 연결돼 있었고, 회원 화면(`usable_memberships_for_classes`)도
  이미 정확히 반영하고 있었다. DEC-003을 Resolved로 갱신.
- **이번에 새로 발견해 고친 것**:
  1. `reserve_with_membership()`(회원이 수강권을 직접 선택해 예약하는 경로)만
     `class_allowed_products`를 전혀 확인하지 않았다 — 화면 목록 자체는 걸러져 있어 정상
     사용에선 안 드러나지만 RPC를 직접 호출하면 허용 안 된 수강권으로도 예약이 성립했다.
     `fix_class_allowed_products_enforcement_draft_proposed.sql`(SQL 미적용, 승인 대기)로
     `reserve_class()`/`usable_memberships_for_classes()`와 동일한 조건 추가.
  2. `class_allowed_products` INSERT RLS가 class의 센터만 확인하고 연결하려는 product가
     같은 센터의 pass인지는 확인하지 않아, 이론상 타 센터 상품·goods를 직접 API로 연결할
     수 있었다 — 같은 SQL 파일에서 RLS도 강화.
  3. `lib/reservations.ts`의 `fetchPurchasableProductsByClass()`("구매 가능한 수강권" 추천)가
     class_allowed_products 미지정 수업에서 goods까지 추천 목록에 섞을 수 있었다 — pass만
     조회하도록 쿼리 수정(순수 코드, SQL 무관).
  4. 관리자 선택 화면에 검색 입력(`app/manager/classes/page.tsx`)과 "선택 해제(모든 수강권
     허용으로 전환)" 버튼을 추가.

### 후속 — CI Green 확인 과정에서 추가로 발견·수정한 버그 (같은 날, 이어서)
- **`autoAddRulesForClass` "모든 수강권 허용" 오염 버그(실제 앱 버그, 회귀 심각도 높음)**:
  `app/manager/classes/page.tsx`의 `save()`가 "모든 수강권 허용"(선택 안 함)으로 저장할 때도
  센터의 전체 pass 상품에 `autoAddRulesForClass`를 호출해, 그 순간부터 그 pass들이 "무제한"에서
  "이 수업 조건에만 매칭"으로 조용히 좁혀지던 버그. 두 호출부 모두 `selectedProducts.length > 0`일
  때만 호출하도록 수정.
- **"특정 허용→전체 허용" 전환 시 규칙이 안 지워지는 버그(위 버그의 후속, 실제 앱 버그)**:
  위 버그를 고친 뒤에도, 한번 "특정 허용"으로 저장했다가 다시 "전체 허용"으로 되돌리면 이전
  저장이 자동 생성한 `membership_schedule_rules`가 그대로 남아 그 수강권이 계속 이전 수업
  조건에만 매칭된 상태가 풀리지 않았다. `lib/classes.ts`의 `setClassProducts()`가 교체 전
  기존 product_id 목록을 반환하도록 바꾸고, `removeRulesForClass()`를 신규 추가해 저장 시
  빠진 수강권의 규칙을 함께 정리하도록 수정.
- **`fetchClasses()` 1000행 페이지네이션 누락(실제 앱 버그)**: 관리자 수업 캘린더 조회
  (`lib/classes.ts`)가 PostgREST 기본 1000행 캡에 걸려, 한 달에 수업이 1000개를 넘는 센터는
  뒤쪽 수업이 캘린더에서 통째로 안 보였다. `lib/reservations.ts`의 `fetchMonthData` 페이지네이션
  패턴을 그대로 이식(`.range()` 루프 + `class_reservation_counts` 청크 조회).
- **`service_role` GRANT 누락 3건(권한/인프라 문제, 기존에 이미 있던 동일 부류 문제의 재발견)**:
  `membership_schedule_rules`/`profiles` 테이블에 `service_role` GRANT가 없어 테스트
  fixture(admin/service-role 클라이언트)가 "permission denied"로 실패했다 — `products`/
  `classes`/`memberships`/`reservations`/`center_settings`에 이미 있었던 것과 동일한 패턴.
  `fix_service_role_missing_grants_membership_schedule_rules_draft_proposed.sql`/
  `fix_service_role_missing_grants_profiles_draft_proposed.sql`로 추가(사용자가 적용 완료).
- **통합테스트 fixture 버그(테스트 버그, 앱 버그 아님)**: `class-allowed-products-enforcement.test.ts`의
  `createMembershipForProduct`가 회원 세션(RLS 적용 대상)으로 `memberships`에 직접 insert를
  시도해 RLS 위반으로 실패 — admin(service-role) 클라이언트로 수정.
- 위 수정 후 `fix_class_allowed_products_enforcement_draft_proposed.sql` 적용까지 완료,
  Playwright/Unit/Integration/Build 전 구간 **2회 연속 Green** 확인(CI run 31095072280,
  31096363412). Vercel Preview 배포도 성공 확인.

## 2026-08-05 — P0 실제 버그 4건 수정 + P1 로그인/계정 기능 보강 (feature/auth-private-class-membership)

- **P0-1 (휴무일 삭제 후 폐강 상태가 안 풀림)**: `add_holiday_safe()`가 휴무일 등록 시
  그날 수업들을 `classes.status='cancelled'`로 바꾸는데, 삭제 경로는 이를 되돌리는 코드가
  전혀 없었다 — 그래서 휴무일을 지워도 수업이 계속 "폐강된 수업이에요"로 막혀 있었다.
  신규 RPC `remove_holiday_safe()`(`fix_holiday_delete_restores_classes.sql`)로 휴무일 삭제와
  해당 날짜 cancelled 수업의 open 복구를 한 트랜잭션으로 처리.
- **P0-2 (수업별 예약마감이 당일예약 설정보다 낮은 우선순위였음)**: `reserve_class`/
  `reserve_with_membership`의 "예약 마감시간" 검사는 `booking_deadline_min`(수업별 override)을
  이미 최우선으로 썼지만, 바로 다음의 "당일 예약 허용 여부" 검사는 이 override를 무시하고
  항상 센터 운영설정만 확인했다 — 그래서 수업에 명시적으로 예약마감을 지정해도 센터의
  당일예약 토글이 꺼져 있으면 여전히 막혔다. `booking_deadline_min`이 있으면 당일예약
  검사를 건너뛰도록 수정(`fix_class_deadline_overrides_same_day_toggle.sql`).
- **P0-3 (goods 상품이 "사용 가능 수강권" 목록에 노출)**: 코드 감사 결과 현재 코드는 이미
  이전 세션의 `fix_usable_memberships_product_kind.sql`로 고쳐진 상태 — RPC/관리자
  선택기/reserveWithMembership 경로 모두 `product_kind='pass'`만 정확히 필터링함을
  실브라우저 E2E로 재확인하고 회귀 방지 테스트만 추가.
- **P0-4 (일일 예약 횟수 제한 재검증)**: 취소 시 한도가 다시 채워지는지, 대기 등록도
  한도에 포함되는지, 회원 A/B의 한도가 서로 독립적인지 실브라우저로 새로 검증(기존
  스펙은 "OFF→성공, ON+제한→3회째 실패"만 다뤘음). 로직 자체는 이미 정확했다(회귀 없음).
- **P1 로그인/계정 기능**: 코드 감사 결과 소셜 로그인(카카오/네이버/애플)으로 처음
  로그인하면 `accounts`/`profiles` 행이 아무도 만들어지지 않아 거의 모든 화면이
  "계정 정보를 찾을 수 없어요"로 막히는 심각한 버그를 발견 — `lib/authAccount.ts`의
  `ensureAccountForCurrentUser()`로 홈 화면 첫 로드 시 부트스트랩하도록 수정. 그 외
  완전히 빠져 있던 기능 추가: Google 로그인 버튼, 비밀번호 재설정(`/reset-password`,
  `/reset-password/confirm`), 로그인 상태에서 비밀번호 변경(`/settings/account`),
  "로그인 상태 유지" 체크박스(해제 시 세션을 localStorage 대신 sessionStorage에 저장),
  세션 만료 시 자동으로 로그인 화면으로 안내(`app/components/SessionWatcher.tsx`).
- **P2 프라이빗(1:1) 수업**: 관리자 UI(그룹/프라이빗 토글, capacity=1 고정)와 DB
  CHECK 제약, `calc_deadline()`의 프라이빗 전용 예약/취소/오픈 기한 등은 이전 배치에서
  이미 구현돼 있었으나, 실제 예약 경로에 세 가지 실제 버그가 남아 있었다(코드 감사로
  확인, `docs/TODO.md` P1-11/P1-12와 교차 확인): (1) 프라이빗 수업이 차 있으면 대기예약
  경로로 빠져 1:1 수업에 대기 순번이 생길 수 있었음, (2) 관리자 직접배치의 "정원 초과
  강제 배치" 옵션이 프라이빗 수업에도 그대로 적용돼 두 번째 확정 예약을 만들 수 있었음,
  (3) 운영설정 화면의 "프라이빗 동시 수업 최대 개수"(`private_max_concurrent`)가
  스키마·설정화면에만 있고 실제로 예약을 막는 코드가 전혀 없어 완전히 죽은 설정이었음.
  `fix_private_class_capacity_and_concurrency_draft_proposed.sql`(SQL 미적용, 승인 대기)로
  세 가지 모두 수정하고 `tests/integration/private-class-capacity.test.ts`로 검증 추가.

## 2026-08-05 — Playwright 관리자 세션 session_not_found 근본 원인 수정 + 전체 파이프라인 2회 연속 Green (PR #39)

- **session_not_found 정확한 원인**: `tests/integration/setup.ts`의 `switchToTestUser()`가
  매번 `supabase.auth.signOut()`을 scope 없이(기본값 `'global'`) 호출했다
  (`node_modules/@supabase/auth-js`에서 직접 확인: `signOut(options = {scope:'global'})`).
  `tests/e2e/auth.setup.ts`가 매니저→회원 순서로 이 함수를 두 번 호출하는데, 회원 차례의
  `signOut()`이 실행되는 시점에 Node의 공유 supabase 클라이언트는 아직 매니저 세션
  상태였다 — global scope라 이 호출이 매니저 계정의 `auth.sessions`를 서버에서 전부
  지워버려, 방금 브라우저로 로그인해 storageState까지 저장해둔 매니저 세션까지 함께
  죽었다. `signOut({scope:'local'})`로 수정.
  - "여러 BrowserContext가 storageState를 나눠 쓰는 것"(리프레시 토큰 회전 충돌) 가설은
    실측(worker-scoped fixture로 context를 1개로 줄여도 동일하게 재현)으로 배제했다.
- **함께 발견된, 훨씬 근본적인 문제**: E2E 테스트 수강권(`createTestMembershipAdmin`)이
  `product_id`를 채우지 않아 `usable_memberships_for_classes()`(products를 INNER JOIN)가
  그 수강권을 결과에서 통째로 제외했다 — 회원 화면의 "사용할 수강권" 목록이 항상 비어
  `doReserve()`가 `reserveWithMembership()`이 아니라 `reserveClass()`로 계속 폴백했다.
  즉 이번 세션 상당 부분의 "실제 회원 화면 검증"이 실제로는 `reserveClass()`만 반복
  검증하고 있었다. `getOrCreateTestPassProduct()`로 실제 `product_kind='pass'` 상품을
  만들어 연결하도록 수정 — 이제 `reserveWithMembership()`이 실제로 실행되며, 기존에
  통과하던 테스트들도 이 변경 이후 전부 그대로 통과함을 확인(회귀 없음, 원래 수정이
  올바르다는 증거).
- **테스트 데이터 오염 2건 추가 발견/수정**: (1) 공유 테스트 센터에 여러 세션에 걸쳐
  누적된 leftover 확정 예약이 일일예약 횟수 제한 검증의 기준선을 오염시켜
  `cleanupTodaysReservationsForProfile()` 신규(검증 전 오늘자 예약 전부 정리). (2)
  `reservation-cancel-grace-period.test.ts`(integration)가 "당일 수업 취소마감은 항상
  어제"라는 가정으로 pre-existing 설정값에 암묵 의존하다, 그 값이 다른 테스트에 의해
  0으로 바뀐 채 남아 실패 — 취소마감을 명시적 과거 절대시각으로 저장하도록 수정.
- `products` 테이블 service_role GRANT 누락도 함께 발견/수정
  (`fix_service_role_missing_grants_products.sql`, 사용자 적용 완료).
- **결과**: E2E(13개 시나리오: 당일예약/일일한도/예약오픈/예약마감/취소기한/시작후차단),
  Unit, Integration, Build 전체 파이프라인이 2회 연속 완전 Green.

## 2026-08-04 — reserve_with_membership() 운영설정 가드 누락 수정 + 관리자 UX 정리 (PR #39)

- **핵심 버그(실제 브라우저 재현)**: "당일예약 OFF/예약 가능 기한 등을 저장해도 회원
  화면에서 계속 예약이 통과된다"는 수동 QA 보고가 있었고, RPC(`reserve_class`)를 직접
  호출하는 테스트는 전부 정상이라 처음엔 "테스트 환경 문제"로 오판했다. 실제 원인은
  회원 화면(`app/reservation/page.tsx` `doReserve()`)이 사용 가능한 수강권이 하나라도
  있으면(거의 모든 실사용 케이스) `reserve_class()`가 아니라 `reserve_with_membership()`을
  호출한다는 것이었고, 이 함수(`add_admin_assignment.sql`)에는 당일예약 허용/일일
  예약 횟수 제한/예약 오픈·마감/수업 시작 후 차단/휴무일 가드가 전혀 없었다 —
  `reserve_class()`에만 있던 가드가 `reserve_with_membership()`에는 이식된 적이 없었던
  것. `fix_reserve_with_membership_operational_settings.sql`로 6개 가드를 전부 이식(사용자
  적용 완료).
- **함께 적용**: `add_tennis_category.sql`(종목에 "테니스" 추가), 이미 저장소에 있었지만
  미적용 상태였던 `fix_usable_memberships_product_kind.sql`(수강권 선택 목록에 goods
  상품이 섞여 보이던 버그) — 둘 다 사용자 확인 후 적용 완료.
- **수업 등록 검증 추가**: 종료시간이 시작시간 이후가 아니면(예: 10:00→09:00) 거부,
  단 자정을 넘기는 경우(예: 23:00→01:00, 6시간 이내)는 허용(`lib/classes.ts`
  `isValidClassTimeRange`/`classEndDate`, 생성/수정/반복등록/복사 7개 경로 전부 적용).
- **관리자 회원탭 정리**: "담당회원"/"상담고객" 탭 제거(둘 다 "준비 중" 플레이스홀더였고
  실제 데이터/로직이 없었음) — `app/manager/members/page.tsx`.
- **E2E**: 운영설정 스펙을 실제 관리자 화면 조작(admin client로 값만 덮어쓰는 방식이
  아니라 진짜 토글/입력 클릭) 기준으로 재작성. 신규 `booking-open-deadline.spec.ts`
  추가(예약 오픈 시점 검증) — 코드 추적 결과 "N일 전부터 예약이 열린다"가 실제 동작이라,
  더 먼 미래 수업이 아직 닫혀있고 더 가까운 수업이 열려있는 것이 정상임을 확인.

## 2026-08-03 (추가 2) — 회원 예약 캘린더 월 후반부 수업 누락 버그 수정 (PR #39)

- **원인**: `fetchMonthData()`(`lib/reservations.ts`)의 원시 `classes` 쿼리가 `center_id`
  조건도 `.range()`/`.limit()`도 없이 "이 달의 모든 센터" 수업을 한 번에 조회한 뒤
  클라이언트에서 멤버십 보유 센터로 필터링했다. 전체 집계 행 수가 Supabase 프로젝트의
  PostgREST 기본 응답 행 수 제한(실측 1000행)을 넘으면 `start_time` 오름차순 정렬
  특성상 반환분이 그 지점에서 끊겨 월 후반부 수업이 통째로 누락됐다(진단 테스트로 실측:
  1200개 중 1000개만 반환, 마지막 반환 행이 월말이 아니라 25일). 관리자용
  `fetchClasses()`(`lib/classes.ts`)는 `center_id`로 이미 좁혀 조회해 이 문제에 걸리지
  않아 "관리자 화면엔 정상, 회원 화면만 일부 누락"으로 나타났다.
- **수정**: `classes` 쿼리를 `.in("center_id", 회원의 활성 수강권 보유 센터)`로 DB
  단에서 직접 좁히고 `.range()`로 페이지 단위 반복 조회하도록 변경. 그 결과 한 센터가
  한 달에 매우 많은 수업(1300개 테스트)을 가질 수 있게 되면서, 뒤이어 `class_reservation_counts`/
  `reservations` 조회의 `.in("class_id", classIds)`가 UUID를 너무 많이 나열해 "Bad
  Request"로 실패하는 2차 문제가 드러나 150개 단위 배치 조회로 함께 수정.
- **테스트**: `classes-row-limit-regression.test.ts` 신규(내 센터 1300개 수업이 페이지
  경계 999/1000/1001 포함 전부 반환되는지, 승인된 다른 센터 700개는 여전히 제외되는지
  검증) — 진단 전용이던 `diagnose-classes-row-limit.test.ts`를 정식 회귀 테스트로 전환.
  전체 integration 82/82, 2회 연속 실행 안정성 확인, 기존 month-boundary-kst 등 회귀 없음.

## 2026-08-03 (추가) — 6트랙 후속: open-kind 마무리/픽스처 격리/환경검증/설정2차/프라이빗2차/전화인증조사 (PR #39)

- **Track 1**: `calc_deadline()` open-kind 수정 SQL을 그룹/프라이빗/KST 자정 경계까지
  검증하도록 통합테스트 보강(`operational-settings-wiring.test.ts`). 회귀 위험 재확인(book/
  cancel 분기는 건드리지 않음).
- **Track 2**: `sec009-batch-a1-rls.test.ts`의 `staff_salaries` fixture를 get-or-create
  패턴으로 전환해 중복키로 인한 실패를 근본 해결(재실행해도 안전). `acl-003-permission-read.test.ts`는
  이미 자기 fixture를 추적·정리하도록 설계돼 있었음을 재확인 — 남은 것은 과거(그 수정 이전)
  잔여 데이터 1건뿐이며 `cleanup_acl003_test_fixture_proposed.sql`(기존 준비된 파일)로 정리
  가능, 실행은 승인 대기.
- **Track 3**: 환경 비교 결과를 `docs/ENV_PARITY_CHECK.md`로 정리 — Vercel 환경변수는 도구로
  직접 확인 불가해 사용자 확인 절차를 안내.
- **Track 4**: 운영설정 전수 동작표를 `docs/OPERATIONAL_SETTINGS_AUDIT.md`로 정리.
  `show_group_reserved_count`(회원 앱 예약인원 표시)와 `auto_unpaid_input`(매출 등록 미수금
  자동계산)을 실제로 구현. 스케줄러가 필요한 항목(당일예약변경/자동폐강/대기자동확정)은
  UI에 "준비 중" 배지 추가 + 입력 비활성화.
- **Track 5**: 프라이빗 수업 그룹/프라이빗 선택·정원1 고정·회원앱 배지는 이미 정상 연결돼
  있음을 재확인. 지정회원 전용 정책·슬롯 시스템·`class_allowed_products` 관리 UI 부재는
  `docs/08_Decision_Log.md`(DEC-001~003)로 분리, 이번엔 구현하지 않음.
- **Track 6**: 휴대폰 인증 조사 문서(`docs/PHONE_AUTH_RESEARCH.md`) 작성, AUTH-001(#40)은
  P3 Deferred 유지, 구현/계약 없음.

⚠️ 신규 SQL(`fix_calc_deadline_open_kind_draft_proposed.sql`)은 사용자 승인 전까지 미실행.

## 2026-08-03 — QA 통합 배치: Nav/관리자UI/예약제한·10분취소/개별마감·프라이빗/알림 (PR #39)

회원의 실제 브라우저 QA에서 발견한 5개 트랙(NAV-001, UI-004, RES-001, CLASS-001, NOTIF-001,
SYNC-001)을 하나의 배치/PR(#39)로 진행. 이슈 #33~#38로 추적.

- **NAV-001/SYNC-001**: 사용 가능한 수강권이 없는 신규 회원의 하단 Nav "예약"/"내 예약" 탭
  숨김(구매 시 즉시 5탭 복원), Mock 결제 확정 시 `ensure_center_member` 호출 누락 수정.
- **UI-004**: 휴무일 버튼 캡슐형 통일, 수업 시작/종료 시간 오전오후·시·분(기본 00분)
  선택형 교체, 관리자 직접배치 화면 중복 텍스트 정리.
- **RES-001**: 예약 후 10분 이내 무료 취소 예외(`cancel_reservation` 재작성,
  `reservations.cancel_source` 컬럼 신설).
- **CLASS-001**: 개별 수업 예약마감이 운영설정 기본값보다 우선하도록 배선, 프라이빗 수업
  (`class_format`) 정원 1명 서버(CHECK 제약) 강제.
- **NOTIF-001**: 알림 채널 현황 문구 명확화, 1:1 문의 알림 딥링크, 휴무일 강제취소가
  예약/수업 행을 삭제 대신 `cancelled` 상태로 보존(`add_holiday_safe` DELETE→UPDATE 전환)
  + 회원 알림 문구 보강, 미사용 확인된 운영설정 메뉴(라운지/락커/문의게시판) UI 제거.

### 실브라우저 QA 후속 수정 (같은 PR #39에 추가 커밋)

1차 배치 완료 후 실제 브라우저 QA에서 7건의 추가 문제가 발견되어 같은 브랜치에서 수정:
- 이메일 인증을 실제로 쓰지 않는데도 "확인 메일이 발송됐어요"라고 안내하던 거짓 문구 제거
  (`app/login/page.tsx`).
- BottomNav 로딩 중 탭이 잠깐 보였다가 사라지는 깜빡임 수정(초기 상태를 "있음"으로 가정하지
  않음), "내 예약"을 항상 노출하던 자체 판단을 사용자 요구에 맞게 철회(수강권 없으면 둘 다
  숨김).
- 관리자 직접배치 "종료" 버튼의 세로 줄바꿈 실제 원인(`.ghost-btn`의 `width:100%`가 flex
  컨테이너에서 flex-basis로 해석돼 발생) 확인 후 전용 클래스로 수정.
- **실시간 알림 토스트(`NotificationToaster.tsx`)에 문의 딥링크 분기가 통째로 빠져 있던 것을
  발견** — 회원/매니저 알림 "목록" 페이지는 이미 정상 동작했지만 토스트 팝업만 별도 구현이라
  누락돼 있었음. 세 곳이 `notificationHref()` 하나를 공유하도록 통합.
- 관리자 1:1 문의 목록이 "센터이름 회원"으로만 보이던 문제 — 회원 이름을 조회하지 않고
  있었음을 확인, "회원이름 - 센터이름" 형식으로 수정.
- **운영설정 재검증 중 `calc_deadline()`이 `'open'` kind(예약 오픈 시점)를 처리하지 않고
  있었음을 발견** — 이전 배치의 "P1-12에서 정상 배선됨" 결론이 틀렸던 것으로, 관리자가 저장한
  예약 오픈 설정이 조용히 무시되고 취소 마감 설정이 대신 쓰이고 있었음
  (`fix_calc_deadline_open_kind_draft_proposed.sql`).
- 당일 예약 허용 OFF는 UI가 실제로 저장하는 경로(`saveSettings`)를 쓰는 신규 통합테스트로
  재검증(이전에는 이 항목에 자동 테스트 자체가 없었음).

⚠️ 이 배치의 SQL 파일들은 사용자 승인 전까지 미실행 상태이며, 관련 통합테스트는 그동안
의도적으로 RED입니다.

## 2026-08-02 — Track B: 관리자(Admin) 기능 전수 감사 + 예외처리/사용성 버그 수정

17개 관리자 기능 영역(대시보드/회원/스태프/권한/예약/출석/클래스/일정/수강권/상품/결제/매출/
문의/공지/알림/센터관리/운영설정 등)을 실제 코드 기준으로 전수 조사했습니다. 상세 결과는
[23_Admin_Feature_Audit.md](./23_Admin_Feature_Audit.md) 참고. SQL/RLS 변경이 필요한 발견
사항(휴무일 강제취소 시 수강권 미복구 P0, 운영설정 다수 필드 미시행 P1, 센터정보 권한 불일치
P1 등)은 이번 배치 규칙(SQL 실행 금지·새 RLS 수정 금지)에 따라 코드를 고치지 않고
`docs/TODO.md`(P0-6, P1-12, P1-13, P2-14)에만 기록했습니다.

**애플리케이션 코드만으로 고칠 수 있는 P0/P1 버그**를 수정했습니다(전부 예외처리·사용성 개선,
새 RLS/ACL 없음):
- `app/manager/page.tsx`: 예약자 명단/회원 상세 조회 실패 시 시트가 안 닫혀 "예약자 없음"으로
  오인되거나 무한 로딩으로 보이던 문제 — 실패 시 시트를 닫고 상단 에러로만 알리도록 수정.
- `app/manager/membership-rules/page.tsx`: 상품 생성 후 요일·시간 예약조건 등록이 실패해도
  `catch {/* 무시 */}`로 조용히 넘어가던 문제 — 실패 건수를 안내하도록 수정.
- `app/components/InquiryChat.tsx`(문의 채팅): 메시지 조회/전송/사진 업로드 실패가 전부 무언
  처리되어 매니저가 답장이 실패한 걸 몰랐던 문제 — 화면에 에러 메시지를 표시하도록 수정.
- `app/manager/notifications/page.tsx`: 알림 클릭 시 `window.location.href`로 전체 페이지를
  새로고침하던 것을 Next.js 라우터(`router.push`)로 교체(SPA 상태 유지).
- `lib/orders.ts`/`app/manager/orders/page.tsx`: `fulfill_order()` RPC가 실제로는
  `{already_done, membership_id, amount}`만 반환하는데 존재하지 않는 `auto_booked`/`remaining`
  필드를 기대해 항상 무시되던 죽은 분기를 제거 — 반환값을 안다고 가정하지 않는 정확한 안내로
  정리(RPC 자체는 변경하지 않음).
- `app/manager/progress/record/page.tsx`: 어디서도 호출되지 않는 `updateProgressNote` 죽은
  import 제거.
- `docs/ROUTES.md`: `/admin/categories`·`/admin/banners`의 `checkPlatformAdmin()` 가드 상태와
  `/manager/inquiries`·`/manager/notifications`의 `fetchMyCenters()` 상태가 실제로는 이미
  적용됐는데 문서만 stale하게 "미완성"으로 남아있던 것을 정정.

Track B 진행 중 별도로 발견: `tests/integration/acl-003-permission-read.test.ts`와
`docs/TODO.md` P0-4가 `fix_account_center_permissions_select_draft_proposed.sql`을 여전히
"미실행"으로 기술하고 있었으나, 실제로는 이미 실행·검증·병합 완료된 상태였습니다(문서 갱신
누락) — 위 CHANGELOG 첫 항목에서 별도로 정정했습니다.

## 2026-08-02 (Track B 감사 중 발견) — 문서 정정: ACL-003 fix SQL 실행 완료 기록 누락

Track B(관리자 기능 Audit) 진행 중 `tests/integration/acl-003-permission-read.test.ts`와
`docs/TODO.md` P0-4가 여전히 "`fix_account_center_permissions_select_draft_proposed.sql`
미실행"으로 기술돼 있는 것을 발견했습니다. 실제로는 이 SQL이 사용자에 의해 Supabase SQL
Editor에서 이미 실행됐고(Success), 그 결과 ACL-003 통합 테스트 3/3 통과, 전체 통합
테스트·PR #19 CI green까지 확인한 뒤 `feature/access-control-guards`(PR #19, ACL-001~005
Batch)에 포함되어 main에 병합됐습니다 — 다만 그 실행 완료 사실 자체를 CHANGELOG에 별도
기록하지 않아 두 문서가 "미실행"으로 정체돼 있었습니다. 코드/테스트/실제 라이브 정책은
이미 올바른 상태였고(실제 보안 결함이 남아있던 것이 아님), 이번엔 그 사실을 반영하도록
`docs/TODO.md`와 테스트 파일 헤더 주석만 갱신했습니다.

## 2026-08-02 (추가 3) — SEC-009: Batch A1 적용 후 messages SELECT 결함 발견 및 수정 SQL 준비

`proposed_rls_gap_batch_a1.sql`을 사용자가 직접 Supabase SQL Editor에서 실행(Success). 검증
결과 `staff_salaries`/`leads`는 정상 동작(각각 5/5, 3/3 통과)했지만, `messages`의 SELECT
정책이 channel로 분리되지 않아 `message.sms.view`만 가진 스태프도 push 채널 메시지를 볼 수
있는 결함이 실제로 발견됨(37/38 통과, 1건 실패 — INSERT/UPDATE/DELETE는 원래부터 channel로
정확히 분리돼 있어 영향 없음). 전체 rollback 대신 `messages` SELECT 정책만 최소 범위로
수정하는 `fix_messages_select_channel_scope_draft_proposed.sql`(짝 파일
`rollback_fix_messages_select_channel_scope_draft_proposed.sql`)을 준비 — **아직 실행하지
않음, 승인 대기 중.** 회귀 테스트도 lms 채널 케이스와 push 전용 권한 케이스를 추가해 보강.
SEC-009는 계속 Review 유지, PR #20은 merge하지 않음.

## 2026-08-02 (추가 2) — SEC-009: Batch A를 A1/A2로 분리 (SQL 실행은 아직 안 함)

바로 아래 항목(Batch A 5개 테이블 통합 준비)에 대한 사용자 검토 결과, "검증 안 된 2개 테이블을
검증된 3개와 함께 적용하면 회귀 시 원인 분리가 어렵다"는 지적에 따라 분리했습니다.

- **A1**(`proposed_rls_gap_batch_a1.sql`/`rollback_rls_gap_batch_a1.sql`, 신규) — `staff_salaries`/
  `leads`/`messages`. 기존 5개 테이블 통합본에서 정책 내용 변경 없이 이 3개만 그대로 분리.
  `tests/integration/sec007-batch-a-rls.test.ts` → `sec009-batch-a1-rls.test.ts`로 이름 변경(A1
  전용임을 명확히 함).
- **A2**(SQL 미확정, 조사만) — `contracts`/`notification_logs`. `docs/22_RLS_Gap_A2_Investigation.md`
  신규 작성 — 요청받은 10개 질문(앱/RPC 실사용 여부, 정상 INSERT/DELETE 주체, GRANT 필요성과
  노출면, fixture 전략 등)에 전부 답함. 결론: 두 테이블 다 앱/트리거 참조 0건(미구현 기능),
  service_role GRANT를 추가하는 것을 권장(앱 보안과 무관 — service_role 키는 클라이언트에
  노출되지 않음)하되, `contracts`의 INSERT 정책은 실제 계약 발급이 RPC로 설계되기 전까지
  보류할 것을 제안(SELECT 정책만 초안 포함). **SQL 초안만 작성, 실행하지 않음.**
- 읽기 전용 진단(anon/authenticated/service_role로 SELECT 시도, mutation 없음)으로 A1 3개
  테이블의 실제 GRANT 상태를 추가 확인: **anon/authenticated 둘 다 GRANT 정상**(SELECT 시도 시
  에러 없이 0건 반환 — RLS가 막고 있을 뿐 GRANT 자체는 있음). 즉 `proposed_rls_gap_batch_a1.sql`
  만으로 충분하고 추가 GRANT는 필요 없음(service_role 부재는 테스트 도구 전용 문제, 이미
  알려진 대로 A2에서만 필요). 이 결과를 `docs/21_RLS_Gap_Analysis.md`에 역할별 기대 결과
  매트릭스(A1 3개 테이블 × 7개 역할 × 4개 연산)로 정리.
- Issue #28(SEC-009)에 이 분리 내용을 코멘트로 기록, Status는 계속 Review 유지(A1도 아직
  미승인·미실행).

## 2026-08-02 (추가) — SEC-009: RLS Gap Batch A 적용 준비 완료 (SQL 실행은 아직 안 함)

`docs/rls-gap-design` 브랜치(PR #20)에서 진행. SEC-007/008에서 초안까지만 작성했던
`proposed_rls_gap_batch_a.sql`(staff_salaries/contracts/leads/messages/notification_logs)을
실제 적용 가능한 상태로 완성했습니다.

- 재검증: 5개 테이블의 `schema.sql` 컬럼 정의, 초안이 참조하는 permission key 17개 전부가
  실제 카탈로그에 존재하는지, `has_permission()`/`my_account_id()`/`is_platform_admin()`
  헬퍼 시그니처를 전수 재확인 — SEC-007/008 작성 이후 drift 없음.
- **중요 정정**: SEC-007은 이 5개 테이블을 "RLS가 없거나 정책 0건"으로 분류했으나, 실제
  개발(dev) Supabase에서 오너 권한 insert를 시도해본 결과 **RLS는 이미 활성화돼 있고
  정책만 0건**이었다(`42501: new row violates row-level security policy` 확인 — 이 저장소
  SQL 이력에 이걸 켠 기록 없음, 대시보드에서 직접 조작된 것으로 추정). "정책 0건"과 "RLS
  비활성화"는 서로 다른 별개 상태 — 실제로는 오너를 포함해 아무도 접근 못 하는 완전 차단
  상태였다(당초 우려했던 "누구나 접근 가능"보다 안전한 상태). `rollback_rls_gap_batch_a.sql`이
  `disable row level security`로 되돌리게 되어 있었는데, 그러면 원래보다 더 위험한(전체
  공개) 상태가 되므로 정책 제거만 하도록 수정했다. 테스트 fixture 생성도 일반 client로는
  지금 당장 불가능해(0 정책 = 오너도 차단) `getOrCreateOwnedTestCenter`와 동일한
  admin(service-role) client 패턴으로 전환했다. **Batch B/C/D의 12개 테이블과 production
  Supabase의 실제 상태는 아직 확인하지 못함** — 각각 다음 배치 적용 전, 그리고 실행 승인
  전에 반드시 별도 확인 필요. 상세: `docs/21_RLS_Gap_Analysis.md` 상단 정정 섹션.
- **두 번째 정정**: 위 발견과 별개로, service_role 자체에도 5개 테이블 전부 SQL GRANT가
  없다는 것도 확인했다(RLS와 무관한 별개 문제, `account_center_permissions`에서 이미 겪은
  것과 같은 패턴). `staff_salaries`/`leads`/`messages`는 오너에게 INSERT+DELETE 정책이 모두
  있어 일반 client(오너)로 fixture 관리가 가능하지만, `contracts`(DELETE 정책이 의도적으로
  없음 — 서명 후 불변)와 `notification_logs`(INSERT 정책이 의도적으로 없음 — 서버 트리거
  전용)는 일반 client·admin client 어느 쪽으로도 지금은 fixture를 만들거나 지울 방법이 없어,
  이 두 테이블은 `docs/TODO.md` P2-13(service_role GRANT 승인·실행 후 진행)으로 미루고
  이번 테스트 파일에서는 의도적으로 제외했다.
- `tests/integration/sec009-batch-a1-rls.test.ts` 신규 작성 — `staff_salaries`/`leads`/
  `messages` 3개 테이블에 "무권한 SELECT 차단/권한 보유자 SELECT 허용/무권한 쓰기 차단"
  최소 3~4종(`staff_salaries`는 own/other 권한 완전 분리라 조합 추가, `messages`는 channel별
  분리라 sms/push 조합 추가). Fixture 계정은 TEST_MANAGER_A(centerA 오너)/TEST_MANAGER_B
  (centerA에 권한 0개 스태프로 초대)/TEST_USER_A(무관 일반 회원)만 재사용, 새 Secret 없음.
  **이 테스트는 SQL이 실제 적용되기 전에는 의도적으로 RED**입니다(정책 0건이라 fixture 준비
  단계에서부터 막힘 — `tests/integration/acl-003-permission-read.test.ts`가 SQL 적용 전
  red였던 것과 같은 취지지만, 그쪽은 일부 정책이 이미 있어 fixture 준비까지는 됐다는 차이가 있음).
- SQL은 이번에도 **전혀 실행하지 않았습니다.** 실행은 사용자 승인 후 별도 단계에서 진행.
- Issue: [SEC-009](https://github.com/sonjw222/booking-app/issues/28)(신규, SEC-007/008과
  Related). Batch B/C/D는 아직 손대지 않음(다음 배치에서 순서대로 진행).

## 2026-08-02 — ACL-005 관리자 진입 SSOT 수정 + UI-003 센터 등록 흐름 개선 (PR #19)

일반 회원을 스태프로 등록해도 마이페이지 "관리자 모드로 전환"이 안 뜨고 `/manager` 접속이
차단되는 문제(1차 조사·수정은 커밋되지 않은 채 보류돼 있었고, 그 상태로 실브라우저 재현이
보고돼 2차로 전수 조사·수정함).

- **원인**: `accounts.is_manager`(스태프 초대와 별개로 저장되는 플래그)를 관리자 진입 판정
  기준으로 쓰고 있었는데, `inviteStaff()`가 이 플래그를 갱신하려는 UPDATE가 `accounts` RLS
  정책("본인 계정 수정", `auth_id = auth.uid()`)에 막혀 항상 조용히 실패했음(반환 `error`
  미확인). 전수 조사 결과 `account_type`/`signup_type` 같은 별도의 영구 차단 필드는 존재하지
  않았고, ID 연결(`auth_id`→`accounts.id`→`manager_centers.account_id`)에도 혼동이 없었음 —
  원인은 이 플래그 하나였음.
- **수정**: `lib/manager.ts`(`getMyAccountId()`)와 `lib/mypage.ts`(`getMyContext()`)가 이제
  `accounts.is_manager`가 아니라 active `manager_centers` 소속 존재를 라이브 조회로 판단(SSOT
  통일). `lib/roles.ts`의 `inviteStaff()`에서 항상 실패하던 `is_manager` 갱신 코드 제거. RLS/SQL
  변경 없음 — 기존 "본인 매니저센터 조회" SELECT 정책만으로 충분.
- **UI-003**: 회원가입 유형 문구 "회원"→"일반", "매니저"→"센터 운영자"로 변경(보조 설명 추가,
  내부 상태값은 불변). 마이페이지 "센터 운영하기(매니저 등록)"→"내 센터 등록하기"로 변경하고
  `/login`으로 되돌아가던 동작을 제거, 로그인된 사용자가 바로 센터 등록 폼(`/mypage/register-center`,
  신규)으로 이동하도록 함. "관리자 모드로 전환"과 동시에 노출 가능(상호 배제 조건 제거).
- **공용화**: `lib/centers.ts`(신규) — 센터 등록 검증(`validateCenterRegistrationInput`)·저장
  (`registerCenterForAccount`) 로직, `app/components/CenterRegistrationForm.tsx`(신규) — 입력
  UI. 회원가입("센터 운영자") 흐름과 마이페이지 "내 센터 등록하기" 흐름이 이 두 모듈만 공유하고
  로직을 복제하지 않음. 기존에 각 supabase 호출의 반환 error를 확인하지 않던 지점(센터 오너
  역할 연결)도 이번에 함께 고쳐 실패가 조용히 무시되지 않도록 함.
- Issue: [ACL-005](https://github.com/sonjw222/booking-app/issues/26)(재사용, 제목/범위 확장),
  [UI-003](https://github.com/sonjw222/booking-app/issues/27)(신규). `feature/access-control-guards`
  (PR #19)에 포함 — main 미병합.

## 2026-08-01 (추가) — SEC-007/008 단계 적용 준비 (ACL-003 재검증 반영)

ACL-003 서버 측 재검증에서 "센터 소속 = 무권한이라도 전체 접근 가능"이 실제 보안 결함으로
확인된 뒤, `add_rls_gap_tables_draft_proposed.sql`의 17개 테이블 정책 중 `my_managed_center_ids()`만으로
**쓰기**를 허용하던 6곳(class_types/lockers/locker_assignments/popup_notices의 쓰기,
notification_logs/change_logs의 조회)을 더 구체적인 `has_permission()` 권한 키로 좁혔습니다.
단일 파일을 4개 독립 배치(`proposed_rls_gap_batch_a/b/c/d.sql` + 짝 `rollback_rls_gap_batch_*.sql`)로
나눠, 배치별로 독립 적용·검증·rollback할 수 있게 했습니다. `staff_schedules`/`schedule_memos`의
조회는 낮은 민감도의 캘린더 조율 정보라는 이유로 센터 전체 조회를 의도적으로 유지했고, 이를
"정당화된 예외"로 문서에 명시했습니다. 17개 테이블 재분류표와 역할×테이블 접근 매트릭스(7번째
열 "타 센터 owner/staff" 추가 — 전부 차단됨을 명시)를 `docs/21_RLS_Gap_Analysis.md`에 반영했습니다.
Fixture 계획도 갱신: TEST-002에서 검증된 "TEST_MANAGER_A/B 두 계정만으로 오너+무권한 스태프
페르소나 생성" 패턴을 재사용해, platform admin 테스트 계정 1개를 제외하면 **새 GitHub Secrets가
전혀 필요 없습니다.** 이번 배치도 실제 SQL은 실행하지 않았습니다.

## 2026-08-01 — RLS 조사 및 설계 Batch (DB-001, SEC-007·008)

`docs/rls-gap-design` 브랜치(PR B)에서 진행. 조사·설계만 진행했고 운영 DB에는 아무것도
실행하지 않았습니다. 이 이슈들은 PR이 머지돼도 자동으로 닫히지 않습니다(Relates to만 연결) —
실제 정책 적용과 QA가 끝나기 전에는 Done으로 바뀌지 않습니다.

**DB-001 — `chat_messages` 조사**: app/lib 전체·모든 SQL 함수/트리거/뷰에서 참조 0건, RLS는
활성화돼 있으나 정책 0건(현재 완전 차단 상태). 1:1 채팅은 `inquiry_threads`/`inquiry_messages` +
RPC로 완전히 대체되어 있음을 확인. **결론: 정책 추가가 아니라 삭제 후보** — 이번 배치는 DROP을
실행하지 않았고, 사용자 승인 후 별도 배치에서 처리하도록 `docs/TODO.md` P3-9에 기록.

**SEC-007/SEC-008 — RLS 갭 분석 및 정책 설계**: `schema.sql` + 저장소의 모든 `*.sql`을 전수 매칭해
RLS가 없거나 정책이 0건인 테이블 18개를 찾았고, `chat_messages`(DB-001에서 별도 처리)를 제외한
17개(`change_logs`, `class_types`, `community_comments`, `competitions`, `contract_templates`,
`contracts`, `leads`, `locker_assignments`, `lockers`, `membership_transfers`, `messages`,
`notification_logs`, `popup_notices`, `schedule_memos`, `staff_salaries`, `staff_schedules`, `terms`)에
대해 목적/개인정보/tenant scope/현재 사용여부/예상 접근 역할/SELECT·INSERT·UPDATE·DELETE 정책초안/
기존 데이터 영향/회귀 가능성/테스트 시나리오/우선순위를 정리한 `docs/21_RLS_Gap_Analysis.md`를
작성했습니다. 17개 전부 app/lib 코드 참조 0건(미구현 기능)이라 지금 당장의 활성 위험은 아니지만,
Supabase는 anon key만으로 PostgREST를 통해 이 테이블에 직접 접근 가능하므로 "미사용 = 안전"이 아닌
잠재 위험으로 분류했습니다. `staff_salaries`(급여)와 `contracts`(서명 계약서)는 Critical로 표시.
정책 초안은 `add_rls_gap_tables_draft_proposed.sql`에 작성했으며 **이번 배치에서는 실행하지
않았습니다** — 실행은 별도 승인 후 후속 배치에서 진행합니다. RLS 통합 테스트 계획(6개 역할 ×
17개 테이블 CRUD 매트릭스 + fixture 요구사항)도 같은 문서에 설계만 해뒀고 실제 DB 테스트는
실행하지 않았습니다.

## 2026-08-01 (추가) — ACL-001~004 서버 측 권한 재검증 + PR 2개 분리

이전 Access Control + RLS Design Batch(바로 아래 항목)는 클라이언트 가드만 다뤘습니다. 이번
추가 작업은 "화면 가드만으로는 충분하지 않다"는 지적에 따라 실제 RLS/RPC를 전수 재검증했습니다.

- **ACL-001 (관리자 화면 쓰기 차단)**: **PASS**. `service_categories`/`home_banners`는 SELECT는
  공개(`true`, 홈 화면 노출용)지만 INSERT/UPDATE/DELETE는 `is_platform_admin()`으로 이미 막혀
  있어, 일반 회원이 쓰기 쿼리를 직접 호출해도 서버가 차단함을 확인.
- **ACL-002 (센터 미소속 사용자의 직접 접근)**: **PASS**. `inquiry_threads`/`inquiry_messages`는
  회원 본인(`member_account_id`) 또는 소속 센터(`my_managed_center_ids()`)로, `notifications`는
  `recipient_account_id = my_account_id()`로 이미 스코프되어 있어, 화면 가드 없이 RPC/REST를
  직접 호출해도 타인의 데이터는 보이지 않음을 확인. 매니저 화면 가드는 보조 방어선, RLS가 최종
  방어선이라는 원칙이 실제로 지켜지고 있었음.
- **ACL-003 (개인 권한 데이터 직접 접근)**: **FAIL**. `account_center_permissions`의 기존
  "개인권한 조회" SELECT 정책이 `manager_center_id in (select id from manager_centers where
  center_id in (select my_managed_center_ids()))`만 확인해, `facility.role_permission` 권한이
  없는 일반 스태프도 "같은 센터 소속"이기만 하면 다른 스태프의 개인 권한 예외(allow/deny)를
  Supabase SDK로 직접 조회할 수 있는 구조였음(화면 가드 `isOwnerOfCenter()`를 완전히 우회 가능).
  테이블/정책 주석에는 "오너만 조회 가능"이라고 적혀 있었지만 실제 SELECT 정책 구현에 그 권한
  체크가 빠져 있었던 것으로 확인됨. INSERT/UPDATE/DELETE 정책은 원래부터
  `has_permission(center_id,'facility.role_permission')`을 정확히 요구하고 있어 **쓰기는
  안전**했음(READ만 FAIL). 수정 SQL 초안을 `fix_account_center_permissions_select_draft_proposed.sql`에
  작성(본인 것 + facility.role_permission 보유자만 허용 — ACL-004의 `fetchMyEffectivePermissionKeys()`가
  본인 데이터를 읽어야 하므로 "본인 것" 허용은 반드시 유지). **이번에도 이 SQL은 실행하지
  않았음** — 실행 전 `tests/integration/acl-003-permission-read.test.ts`(신규, 현재는 실패해야
  정상 — 수정 SQL 적용 후에만 통과)를 통과시켜야 함. 정적 검토 테스트
  `tests/unit/acl003SqlFix.staticCheck.test.ts`로 SQL 파일 내용 자체를 회귀 검증함(둘 다 통과).
- **ACL-004 (메뉴 숨김이 실제 권한 제어의 전부가 아님)**: 메뉴에 대응하는 각 화면의 실제
  쓰기는 여전히 서버 RLS/RPC가 강제하며, 클라이언트 메뉴 숨김은 UX 보조 수단일 뿐임을 재확인.
  `effectiveState()`가 `has_permission()` SQL과 동일한 우선순위(개인 deny > 개인 allow > 역할)를
  따름을 role×override 2×3 전체 조합으로 단위 테스트 보강(신규 3건). center 전환 시
  `app/manager/page.tsx`의 `useEffect`가 새 fetch 시작 전에 `setMyPerms(null)`을 동기적으로
  호출해 이전 센터의 권한 캐시가 새 센터에 노출되지 않음, 권한 로딩 중에는 `canSeeManagerMenu()`가
  `myPerms === null`을 false로 처리해 메뉴가 순간적으로 전부 노출되지 않음을 코드 검토로 확인
  (이 저장소에 `@testing-library/react`가 없어 React effect 순서 자체를 렌더 테스트로 검증할 수는
  없음 — 로직은 순수 함수로 분리해 단위 테스트했고, effect 배선 자체는 코드 리뷰로 확인).

**PR 분리**: 위 결과에 따라 앱 코드(ACL-001~004 + 이번 수정)와 RLS 조사/설계 문서(DB-001,
SEC-007/008)를 별도 브랜치·PR로 분리함 — `feature/access-control-guards`(PR A),
`docs/rls-gap-design`(PR B). 상세는 아래 두 PR의 실제 커밋/링크 참고.

## 2026-08-01 — Access Control 구현 Batch (ACL-001~004)

`feature/access-control-guards` 브랜치(PR A)에서 진행. `feature/access-control-rls-design`
worktree(`booking-app-access-control`)에서 원래 함께 조사했던 6개 이슈(ACL-001~004,
DB-001, SEC-007/008) 중 실제 코드 구현이 필요한 4건만 이 PR에 포함하고, DB 조사·RLS 설계
2건은 별도 PR B(`docs/rls-gap-design`)로 분리했습니다 — 상세 사유는 바로 위 "ACL-001~004
서버 측 권한 재검증 + PR 2개 분리" 항목 참고.

**ACL-001 — 관리자 화면 가드 누락**: `app/admin/categories/page.tsx`, `app/admin/banners/page.tsx`에
`/admin/centers`와 동일한 `checkPlatformAdmin()` 가드를 추가(`isAdmin` 3상태: null=확인중/false=차단/true=허용).

**ACL-002 — 매니저 화면 센터 미보유 가드 누락**: `app/manager/inquiries/page.tsx`,
`app/manager/notifications/page.tsx`에 `fetchMyCenters()` + "운영 중인 센터가 없어요" 가드를 추가
(기존 9개 화면과 동일한 패턴). 두 화면 모두 기존에는 `fetchMyCenters()`를 아예 호출하지 않았음.

**ACL-003 — 개인 권한 설정 화면 오너십 미검증**: `app/manager/staff/page.tsx`의 스태프 상세 링크에
`&center=${centerId}`를 추가하고, `app/manager/staff/permissions/page.tsx`가 그 값을 읽어
`fetchMyCenters()` 결과로 "요청자가 그 센터의 오너인지"를 확인(`lib/manager.ts`의 신규
`isOwnerOfCenter()`)한 뒤에만 실제 권한 데이터를 불러오도록 수정. 기존에는 `mc`/`role` 파라미터만
있으면(형식만 맞으면) 소속 센터·오너 여부와 무관하게 접근 가능했음.

**ACL-004 — 매니저 홈 메뉴 권한 미반영**: `lib/manager.ts`의 `ManagedCenter`에 `managerCenterId`/
`roleId`를 추가하고, `lib/roles.ts`에 서버 SQL 함수 `has_permission()`과 동일한 우선순위
(오너 전권 → 개인 deny → 개인 allow → 역할)로 "내 유효 권한 키 집합"을 계산하는
`fetchMyEffectivePermissionKeys()`와, 메뉴 한 항목의 노출 여부를 판정하는 순수 함수
`canSeeManagerMenu()`를 추가. `app/manager/page.tsx`의 13개 메뉴 중 권한 카탈로그(`permissions`
테이블)에 대응 키가 있는 9개(수강권관리→`pass.create`, 회원진도기록→`customer.progress`,
스태프&권한→`facility.staff.view`, 매출관리→`pass.sales.view`, 공지사항→`board.notice.view`,
1:1문의→`board.inquiry.view`, 센터정보→`facility.info`, 룸관리→`facility.room`,
운영설정→`facility.operation`)를 이 함수들로 노출 제어. 나머지 4개(상품관리/후기관리/주문관리/
관리자배치내역)는 카탈로그에 대응 permission key가 없어 1차 범위에서 제외(새 key 추가는 스키마
변경이라 별도 승인 필요 — `docs/TODO.md` P2-11 참고). `ManagerNav`의 고정 탭 4개는 이번 범위 밖.

**테스트**: 새 로직(`checkPlatformAdmin`/`isOwnerOfCenter`/`fetchMyCenters`/
`fetchMyEffectivePermissionKeys`/`canSeeManagerMenu`/`effectiveState` 우선순위 일관성)을 검증하는
단위 테스트 22건 + 서버 측 재검증에서 보강한 회귀 테스트 7건(role×override 2×3 전체 조합 3건,
ACL-003 SQL 수정 초안 정적 검토 4건) = 총 29건. React 컴포넌트 렌더링 테스트는 이 저장소에
`@testing-library/react`가 없어(기존 테스트 전부 로직 단위 테스트) 이번에도 페이지를 직접
렌더링하지 않고, 가드가 의존하는 로직을 lib 함수로 분리해 단위 테스트했습니다.

## 2026-07-30 (추가) — 관리자 직접배치 통합 테스트 성공 경로 보강

이전 커밋의 `admin-assignment-security.test.ts`는 매니저 fixture가 없어 권한 차단·입력 검증만
다뤘습니다. 이번 추가 작업으로 서비스 역할 키 없이 테스트가 스스로 매니저/센터 fixture를 만들도록
`tests/integration/setup.ts`에 `getOrCreateOwnedTestCenter()`/`createFutureTestClass()`/
`createTestMembership()`/`cleanupTestClass()`를 추가했습니다(앱의 실제 매니저 가입 RLS 정책만
사용 — `centers`/`manager_centers` insert가 로그인 사용자면 허용되는 기존 정책을 그대로 활용).

- 신규 환경변수 `TEST_MANAGER_A_EMAIL`/`PASSWORD`, `TEST_MANAGER_B_EMAIL`/`PASSWORD` 추가
  (get-or-create, `tests/README.md`·`.env.test.local.example`·`.github/workflows/test.yml`에 반영).
- ADMIN_ASSIGNMENT/ADMIN_FREE 정상 생성, 이용권 없음/만료 회원 성공, 취소 시 수강권 복구/미변화,
  `admin_action_logs`·회원 알림 생성, 동시 요청 단일 생성, 다른 센터 관리자 차단 — 10개 성공 경로
  테스트 추가.
- 테스트 작성 중 실제 버그 발견 및 수정: `add_admin_assignment.sql`의 알림 트리거가 회원 알림
  `data` metadata에 `reservation_type`(ADMIN_ASSIGNMENT/ADMIN_FREE)을 그대로 담고 있어, 회원이
  자신의 알림 원본 데이터를 조회하면 무료 추가 배치 여부를 알 수 있는 정보 노출이 있었음
  (§16 정책 위반). `reservation_id`/`class_id`/`action`만 남기도록 수정하고, 회귀 테스트로 고정.
- 정원 초과 확인(`needs_capacity_confirm` → `p_force_capacity`) 2단계 흐름 자체는 이번에도
  자동화하지 못함 — `docs/TODO.md` P1-11에 남은 범위로 재기록.

## 2026-07-30 — 예약 UX 개선 + 관리자 직접배치/무료 추가 배치 (`feature/p1-reservation-ux`)

### 왜 바꿨는가

관리자가 미배치 요일반 수강권을 "다시배치"(자동 재시도)만 할 수 있고, 날짜·수업을 직접 골라
회원을 배치하거나 수강권 없이 무료로 추가 예약을 넣어줄 방법이 없었습니다. 또한 예약 화면에
구매용 상품(goods)이 "사용 가능한 수강권" 목록에 잘못 섞여 보이는 버그, 구매 완료 문구의 어색한
표현, 예약 화면의 중복 계정 조회 등 성능 이슈가 있었습니다.

### 무엇을 바꿨는가

- **예약 타입/출처 구조화**: `reservations.reservation_type`(MEMBER/ADMIN_ASSIGNMENT/ADMIN_FREE),
  `reservation_source`(USER/ADMIN/SYSTEM), `admin_reason_code`/`admin_reason_detail`,
  `is_capacity_override`, `membership_consumed`, `cancelled_by`/`cancel_reason`/`cancelled_at`,
  `created_by_account_id`, `updated_at` 컬럼 추가 (`add_admin_assignment.sql`, text+CHECK 방식 —
  기존 `status`/`pass_type`/`product_kind` 등 다른 모든 상태 컬럼과 동일한 관례).
- **관리자 직접배치/무료 추가 배치 RPC 신설**: `admin_assign_reservation`(일반 직접배치는 수강권
  종류·예약 가능 시간 제한 무시하고 기존 수강권/미배치건 차감, 무료 추가배치는 차감 없음),
  `admin_cancel_reservation`(타입별 정확한 복구 + 중복 취소 방지). 권한 검사는 기존
  `manager_book_member`와 동일한 "센터 활성 매니저 OR 플랫폼 운영자" 정책을 `can_manage_center_reservations()`
  헬퍼로 분리해 재사용 — 향후 세부 permission key 확장 지점으로 남겨둠. 회원 자격 검사도
  `is_profile_assignable()`로 분리(현재는 기존 셀프예약과 동일하게 프로필 존재 여부만 확인).
- **관리자 예약 작업 로그**: `admin_action_logs` 테이블 신설(append-only, 일반 매니저 UI에서
  수정·삭제 불가 — update/delete RLS 정책을 아예 만들지 않음).
- **기존 함수 확장(회귀 없음)**: `reserve_class`/`reserve_with_membership`/`manager_book_member`/
  `cancel_reservation`/`manager_set_attendance`는 반환값과 기존 로직을 그대로 두고 새 컬럼만 채우도록
  `create or replace`. `manager_book_member`(기존 "보강예약")는 수강권+차감 여부에 따라
  ADMIN_ASSIGNMENT/ADMIN_FREE로 자동 태깅.
- **알림 트리거 확장**: `trg_notify_reservation_insert`/`_update`가 `reservation_type`에 따라
  분기 — 관리자 배치/취소는 회원에게 "관리자가 예약을 등록/취소했습니다"만 안내(무료 여부·사유·
  관리자명·정원초과 등 내부 정보 비공개), 다른 매니저에게는 알리지 않음(소음 방지).
- **버그 수정** (`fix_usable_memberships_product_kind.sql`): `usable_memberships()`/
  `usable_memberships_for_classes()`가 `products.product_kind`를 확인하지 않아 구매용 상품(goods)이
  "사용 가능한 수강권" 목록과 예약 확인 팝업에 섞여 보이던 문제 수정. `remaining_count` NULL(기간권)
  처리도 함께 바로잡음.
- **구매 완료 문구 수정**: 기본 "상품 구매가 완료되었습니다.", 실제 이용 가능한 수강권이 즉시
  발급된 경우에만 "상품 구매가 완료되었으며 이용 가능한 수강권이 등록되었습니다." (`app/checkout/page.tsx`,
  `app/reservation/page.tsx`).
- **예약 화면 성능 개선** (`app/reservation/page.tsx`, `lib/reservations.ts`): `fetchMonthData`/
  `fetchMyProfiles`가 각각 중복으로 `auth.getUser()`+`accounts` 조회를 하던 것을 `getMyAccountId()`
  한 번 조회 후 `Promise.all`로 병렬화. `dayClasses`/`categoryCenterIds`를 `useMemo`로 감싸 매
  렌더링마다 새 배열·Set을 만들지 않게 함(특히 `categoryCenterIds`는 `dayClasses`의 `useMemo` 의존성으로
  쓰이므로, 메모이제이션하지 않으면 dayClasses 메모도 매번 무효화되는 연쇄 문제가 있었음). 수강권 이름
  Set을 매 행마다 새로 만들던 `usableProductNames`를 `usablePassesByClass` 변경 시 한 번만 계산하는
  `Map`으로 변경. `doReserve`/`handleCancel`에 재진입 방지 가드 추가. 로딩 텍스트에 은은한 shimmer
  애니메이션 추가.
- **관리자 UI** (`app/manager/classes/page.tsx`): "미배치 수강권" 시트의 각 행에 "직접배치" 버튼 추가,
  신규 "회원 직접배치" 진입 버튼으로 회원 검색 후 기존 캘린더 위에서 날짜·수업을 고르는 방식 지원,
  배치 방식(일반 직접배치/무료 추가 배치) 확인 팝업 + 사유 선택 + 정원 초과 추가 확인, 예약자 명단에
  관리자 배치 배지와 "관리자 배치 취소" 액션 추가.
- **관리자 배치 내역 조회 화면 신설**: `app/manager/admin-assignments/page.tsx` (기간/회원·관리자·수업
  검색/타입/작업/사유/정원초과 필터 — 통계·엑셀 다운로드는 이번 범위 제외).
- **회원 화면**: `app/my-reservations/page.tsx`에 관리자 배치 예약 배지 표시(ADMIN_ASSIGNMENT/ADMIN_FREE
  구분 없이 "관리자 배치 예약"으로만 노출).

### 알려진 제한 (docs/TODO.md에 항목으로 기록)

- 세부 permission key(`schedule.admin_assign` 등)와 회원 상태(이용정지/탈퇴/휴면) 차단 정책은 이번
  범위에서 결정하지 않고 확장 지점만 마련함 (사용자 확인 결과).
- 통합 테스트는 매니저/오너 테스트 계정 fixture가 없어 권한 차단·입력 검증 경로만 검증했고, 실제
  배치 성공·정원초과·취소 복구 경로는 수동 테스트로 확인함.

## 2026-07-28 — 프로젝트 문서 리팩터링 (커밋 전)

### 변경 성격

이번 작업은 **기능 변경이 아닌 문서 전용 리팩터링**입니다.

- `app/`, `lib/`, 루트 SQL, package·환경·배포 설정을 수정하지 않았습니다.
- 앱 기능, 라우트, 테이블, RPC, RLS 또는 trigger를 새로 구현하지 않았습니다.
- SQL migration을 생성하거나 Supabase에 적용하지 않았습니다.
- Git commit·push와 Vercel 배포를 수행하지 않았습니다.
- 문서의 기능 상태는 현재 코드와 SQL을 직접 확인해 재분류했으며, 운영 환경에서 확인할 수 없는 내용은 `확인 필요` 또는 `운영 설정 필요`로 유지했습니다.

### 변경 문서

| 문서 | 구조 개선 내용 |
|---|---|
| `docs/REQUIREMENTS.md` | 문서 역할과 판정 기준, 프로젝트 목표, 개발 상태, 사용자별 기능, 비즈니스·UX 요구사항, 로드맵과 AI 갱신 규칙으로 재구성. `구현됨`·`미완성`·`확인 필요`·`운영 설정 필요` 상태를 분리 |
| `docs/DATABASE.md` | `app/`·`lib/`가 직접 참조하는 테이블 36개를 검증하고 연결 상태를 구분. 향후 기능 후보 23개와 용도·존속 여부 확인이 필요한 미사용 테이블 5개를 분리하고 보호 테이블, 핵심 RPC·RLS·trigger와 SQL 적용 상태를 정리 |
| `docs/ROUTES.md` | 실제 `app/**/page.tsx` 41개를 기준으로 사용자 유형, 기능, 데이터 의존성, 권한 처리와 미완성 상태를 라우트별로 정리 |
| `docs/AI_PLAYBOOK.md` | ChatGPT, Claude Code/Codex, NotebookLM, Graphify, GitHub, Vercel의 책임·금지 작업·필수 인계 정보를 명확히 하고 기능·버그·DB 작업 절차를 재구성 |
| `docs/WORKFLOW.md` | `NotebookLM → ChatGPT → Claude Code/Codex → 로컬 테스트 → GitHub → Vercel → Graphify·문서 갱신` 표준 흐름과 단계별 입력물·작업·결과물·검수 기준을 정의 |
| `docs/DEVELOPMENT_RULES.md` | 현재 Next.js·TypeScript·Supabase 구조에 맞춰 SQL migration, 환경변수, 권한, 데이터 무결성, UI 상태, 로컬 검증, Git과 문서 갱신 규칙을 구체화 |
| `docs/TODO.md` | REQUIREMENTS와 DATABASE 및 기존 문서의 미완성·확인 필요·운영 설정 필요 항목을 P0~P3의 30개 작업으로 통합하고 각 항목에 근거와 완료 조건을 추가 |
| `docs/CHANGELOG.md` | 이번 문서 리팩터링의 범위와 비기능 변경 사실을 기록 |

### 검증과 정정

- 실제 라우트 41개와 ROUTES의 41개 항목이 일치하는지 확인했습니다.
- `app/`·`lib/`의 직접 참조를 기준으로 현재 사용 테이블과 코드 미사용 테이블을 다시 분류했습니다.
- 기존 문서의 “코드 미사용 테이블 27개”를 실제 목록 수인 28개로 정정했습니다.
- 요일반 자동예약 재시도는 `app/manager/classes/page.tsx`에 “다시 배치” UI가 존재하므로 구현된 기능으로 정정했습니다.
- SQL 파일 67개와 앱이 호출하는 핵심 RPC를 대조했으며, 여러 migration에서 재정의되는 함수와 운영 DB 적용 상태는 완료로 단정하지 않았습니다.
- 문서 간 상세 중복을 줄이고 REQUIREMENTS, DATABASE, ROUTES, TODO, 절차 문서가 각자의 책임을 갖도록 상호 링크를 정리했습니다.

## Git 커밋 이력 (실제 날짜 확인됨)

| 날짜 | 커밋 | 내용 |
|---|---|---|
| 2026-07-30 | (커밋 전, `feature/p0-test-payment`) | **fix(ci): GitHub Actions Node.js 20 → 22** — `PaymentProviderFactory.test.ts`가 CI에서만 실패(로컬 Node 24는 통과). 원인: `@supabase/supabase-js`(realtime-js)가 클라이언트 생성 시 native `WebSocket` 전역을 요구하는데 Node 20엔 없음 — 이 테스트는 mock 없이 `lib/supabaseClient.ts`까지 실제로 import하는 체인이라 import 단계에서 바로 실패함. `.github/workflows/test.yml`의 `node-version`을 22로, `package.json`에 `engines.node: ">=22"`, `.nvmrc` 신규 추가. 근본 원인(단위 테스트가 Supabase 클라이언트 초기화에 우연히 의존하는 구조)은 아직 안 고침 — `docs/TODO.md` P2-9에 기록 |
| 2026-07-30 | `64d3d67` | **P0-1 결제 시스템 자동 테스트 환경 구축** — Vitest 신규 도입(`vitest`/`dotenv` devDependency 추가). `npm run test`(단위, Supabase 불필요, `tests/unit/`)와 `npm run test:integration`(실제 개발용 Supabase에 실제 RPC 호출, `tests/integration/`), `npm run test:all` 3개 스크립트 신설. 단위 테스트는 `mockPaymentApi`를 mock해 `MockPaymentProvider`의 success/failed/cancelled 분기와 `PaymentProviderFactory`의 provider 선택 로직만 검증(12개, 항상 통과 가능). 통합 테스트는 실제 계정 2개(A/B, get-or-create 방식 — 없으면 자동 가입 후 `accounts`/`profiles` 생성, 있으면 재사용)로 로그인해 성공/취소 결제, 순차·동시(`Promise.all`) idempotency, RLS(본인 소유·mock 전용 가드), 존재하지 않는 주문 등 실제 DB 상태까지 검증. `.env.test.local.example` 템플릿 신설(`.gitignore`에 `.env*` 예외 추가로 커밋 대상 포함). `.github/workflows/test.yml` 신설 — 매 push/PR에 단위 테스트, 같은 저장소 브랜치 간 PR·push·수동실행에 통합 테스트(fork PR은 Secrets 미주입으로 제외). UI/UX 테스트는 자동화 범위에서 제외(사용자가 직접 수행) |
| 2026-07-30 | `c3bb9f2` | **P0-1 테스트 결제 환경 구축** — Payment Adapter Pattern(`Checkout → PaymentService → PaymentProviderFactory → PaymentProvider interface → {Mock\|Toss\|PortOne}`) 신설. `lib/payments/`(신규 7개 파일): `types.ts`(인터페이스+DTO), `MockPaymentProvider.ts`(success/failed/cancelled 3개 시나리오 실동작, `NEXT_PUBLIC_PAYMENT_SCENARIO` 또는 checkout `?mockScenario=` 쿼리로 선택), `TossPaymentProvider.ts`/`PortOnePaymentProvider.ts`(구조만), `PaymentProviderFactory.ts`(`NEXT_PUBLIC_PAYMENT_PROVIDER`로 전환), `PaymentService.ts`, `index.ts`. `add_payment_test_provider.sql` 신규 — 회원 본인 전용 `confirm_test_payment`/`cancel_test_payment` RPC 2개(`orders.payment_provider` 컬럼 1개 추가, `schema.sql`은 무수정). **`fulfill_order`(add_order_fulfillment.sql)는 절대 수정하지 않고 로직 중복을 의도적으로 허용** — 매니저 전용 권한 모델과 회원 본인 확정 모델이 근본적으로 다르기 때문(사유·공통화 방안·향후 계획은 `docs/TODO.md` P0-1 참고). `app/checkout/page.tsx`의 `handlePay()`만 수정(라우트/기존 UI 요소 불변) — Mock 결제 성공 시 실제로 수강권이 즉시 발급되도록 연결. `app/reservation/page.tsx`는 무수정(기존 "즉시 가능/발급 대기" 토스트 분기 로직이 실제 DB 상태를 재조회해 판단하도록 이미 설계돼 있어, Mock 성공 시 자동으로 "바로 예약 가능" 문구가 나옴). `lib/orders.ts`는 `createOrder()`에 선택적 `provider` 필드 1개만 추가(하위 호환, `app/cart/page.tsx` 등 기존 호출부 영향 없음) |
| 2026-07-28 | `e412cd9` | `fix_usable_memberships_shared.sql` 추가: 수강권 조회·예약 RPC를 계정 공유 기준으로 통일하고 `usable_memberships_for_classes()` 배치 RPC 정의. 운영 Supabase 적용 여부는 저장소만으로 확인할 수 없음. 관련 프로젝트 개요 문서 보강 |
| 2026-07-28 | `40f22b6` | 예약 → 수강권 구매 → 주문 접수 → 예약 화면 복귀 UX 개선. 구매 가능한 상품 배치 조회, 수강권·굿즈 조회 경합 방지, 기본 수강권 선택, 센터·checkout 복귀 URL 유지, 주문 후 발급 상태 안내를 포함. 실제 PG와 즉시 수강권 발급을 추가한 변경은 아님 |
| 2026-07-28 | `345d5e0` | AI 작업 규칙과 도구 협업 문서 추가 (`CLAUDE.md`, `AI_PLAYBOOK.md`, `WORKFLOW.md`) |
| 2026-07-28 | `f6058e7` | REQUIREMENTS, DATABASE, ROUTES, TODO, DEVELOPMENT_RULES, CHANGELOG 초기 문서 추가 |
| 2026-07-27 | `155fda1` | Fix sales product type error — `app/manager/sales/page.tsx`의 state 타입에 `kind`/`unlimited` 필드 누락으로 인한 빌드 실패 수정, `my-reservations` 페이지의 존재하지 않는 status 비교 제거, `useSearchParams()` 5개 페이지에 `Suspense` 경계 추가(Next.js 16 프리렌더 요구사항) |
| 2026-07-27 | `d5493d3` | Add package lock file |
| 2026-07-26 | `abd3b96` | Initial commit — 아래 "커밋 이전 기능 롤아웃"에 정리된 기능이 모두 포함된 최초 스냅샷 |

## 커밋 이전 기능 롤아웃 (SQL/체크리스트 근거, 상대적 순서)

`TEST_CHECKLIST*.md`에 남은 세션별 안내와 `schema.sql`/`add_*.sql`/`fix_*.sql` 파일명을 근거로 재구성한
개발 진행 순서입니다(정확한 날짜는 알 수 없음, 오래된 것부터).

### 1단계 — 기반 스키마
- 3계층 계정 구조 설계: `accounts`(로그인) → `profiles`(회원 프로필) / `manager_centers`(운영 소속)
- 센터, 수업(`classes`), 수강권(`memberships`), 예약(`reservations`), 결제(`payments`) 등 핵심 테이블 (`schema.sql`)
- 예약 처리 함수 및 관련 RLS 96개 정책 (`reservation_functions.sql`)
- 회원가입 RLS 오픈 (`auth_policies.sql`)

### 2단계 — 운영 기능 확장
- 룸/수업구분/운영설정(17항목) 도입, 결제수단 지정, 당일예약 설정
- 상품 체계 개편(수강권/굿즈 분리), 수업별 예약가능 수강권 제한
- 스태프 & 권한 관리(역할, 권한 카탈로그, 개인별 권한 예외) 도입
- 회원관리(등급/상태/메모/주소), 진도표(1단계 기술목록 → 2단계 기록)
  - `lockers`/`locker_assignments`(락커)는 `schema.sql`의 최초 설계에 테이블만 포함되었고, 재검증 결과 실제 화면/코드는 없는 것으로 확인됐습니다([DATABASE 5절](./DATABASE.md#5-향후-기능-후보-테이블)) — "커밋 이전 롤아웃"이 아니라 "설계됐지만 만들어지지 않은 기능"입니다
- 반복수업 그룹, 스케줄 복사(요일 기준/날짜 기준, 달력 미리보기) — `TEST_CHECKLIST_4.md` "A. 스케줄 복사" 항목

### 3단계 — 커머스/커뮤니케이션 확장
- 매출 관리(분할결제, 지출, 매출구분), 포인트 적립/사용
- 주문(`orders`)/장바구니/구매내역/환불 플로우 (실제 PG 미연동 — 매니저 수기 확인)
- 요일반 수강권 자동예약(`add_auto_booking.sql`) 및 하루 1회 제한 보정(`fix_auto_book_oneperday.sql`)
- 프로필 간 수강권 공유(`add_shared_passes.sql`) — `TEST_CHECKLIST_4.md` "B. 프로필 간 수강권 공유 ★신규"
- 미배치 수강권 관리 + 주문 발급 자동화(`add_unplaced_passes.sql`, `add_order_fulfillment.sql`)
- 후기(별점/사진) + 후기 기반 포인트, 센터 답변 (`add_reviews_points.sql`, `add_review_reply.sql`)
- 후기 테이블 명칭 충돌 긴급 수정(`fix_center_reviews.sql`)
- 공지사항(서식+사진), 1:1 문의 채팅, 알림 시스템(실시간 팝업 + 알림함), 예약/취소 관련 알림 트리거
- 플랫폼 운영자(센터 승인) 기능 도입 (`add_platform_admin.sql`)

### 반복적으로 발생한 RLS 버그 수정 (운영 중 발견)
다음은 실제 사용 중 발견되어 별도 `fix_*.sql`로 패치된 회귀 버그들입니다. 향후 관련 테이블 작업 시 참고:
- 프로필 조회 불가("프로필을 찾을 수 없어요") — `fix_profile_rls_restore.sql`, `fix_missing_primary_profile.sql`
- RLS `with check` 누락으로 쓰기 정책이 의도대로 동작하지 않음 — `fix_rls_policies.sql`
- 수강권 발급/회원 추가 시 RLS 차단 — `fix_membership_rls.sql`
- 스태프 검색 시 `accounts` 조회 정책 무한 재귀 — `fix_staff_search.sql`
- 예약자 명단 미노출 — `add_roster_rls.sql`
- 대기자 자동 승격 오류(v2 패치) — `fix_waitlist.sql`
- 수업 삭제 시 취소 예약 처리/오너 권한 문제 — `fix_class_delete.sql`
- 회원 만료/휴면 처리 권한 — `fix_member_status.sql`

## 참고
- 위 "커밋 이전" 항목은 상대적 순서 추정치이며, 정확한 완료일이 필요하면 SQL을 실제로 Supabase에 적용한 시점을 팀 내에서 별도로 기록해야 합니다.
- 앞으로는 [DEVELOPMENT_RULES.md](./DEVELOPMENT_RULES.md)의 "기능별 작은 커밋" 규칙에 따라 Git 커밋 로그 자체가 신뢰할 수 있는 변경 이력이 되도록 합니다.


## Codex SQL 검토·운영 적용 (2026-10-23 후속)

- migration lifecycle_audit_followup_20261023: 후기 직접 쓰기 보호, 미수금 초과 회수, 휴면 회차 중복 처리 방지, 예약 한도 경쟁, 자동폐강 알림의 5개 패치를 운영에 적용했다. 앱 push/PR/merge/배포는 하지 않았다.
- 적용 전 원본 95건 재실행 통과. 오늘 운영 함수 정의를 설치한 별도 로컬 DB에서 미수/휴면/경쟁30건, 운영 답변 권한8건, 휴무 포함 알림9건 통과. 실제 적용 묶음 적용·재적용·롤백·재적용도 통과. 격리는 PostgreSQL16, 운영은17.6이며 운영 전체 스키마 복제는 아니다.
- 운영 reply_review는 facility.review.reply 권한을 검사하고 권한 키도 존재했다. 원안의 모든 활성 직원 허용 변경은 적용하지 않았다. 원래 본문을 보존하고 search_path/EXECUTE만 보완했다.
- 운영 알림 트리거에는 HOLIDAY 분기가 있어 원안 정규식이 일치하지 않았다. 취소 분기의 회원 알림 가드만 수정해 휴무 문구·직원 알림을 보존했다.
- F21은 운영에서 이미 NULL 만료·KST·시작일·수업 자격을 검사하고 있어 미적용. 원본 cancel_reservation 해시도 그대로다. 후속 SQL/verify는 qualified m.expires_at와 KST 가드를 인식하도록 보완했다.
- classes.booking_deadline_min 운영 메타데이터는 nullable/default NULL이다. NOT NULL default0이라는 가정에 대한 확인 필요 항목은 해소됐다.
- 적용 후 함수/권한/마커와 마이그레이션 기록 확인. RLS 정책은 바뀌지 않았다. 운영 sweep/cron/푸시/새 결제·예약 자료는 실행·생성하지 않았다.
- 상세 근거/백업/롤백: /Users/sonjw/Documents/Codex/2026-10-17/mwhabit-ux-ui-audit/outputs/sql-followup-20261023/

## 2026-12-22 (계좌이체 구현 — 운영 OFF)
- [feat] 계좌이체(무통장입금, bank_transfer) 구현: Checkout·장바구니·관리자 주문(입금 확인 후 수강권 발급)·입금계좌 화면·구매내역 안내. 화면 스위치 NEXT_PUBLIC_BANK_TRANSFER_ENABLED(기본 OFF) + DB 서버 스위치 bank_transfer_settings(SQL 2, 기본 OFF, REST 직접 INSERT 포함 차단). 운영 SQL·환경변수 미변경. docs/qa/bank-transfer-implementation-20261222
- 2026-12-22 운영 SQL 1·2·3 적용(Precheck→적용→Verify), 서버 스위치 OFF 유지. SQL 4·스위치 ON 미적용.
- 2026-12-22 계좌이체 법률·세무 1차 검토 + SQL 4 필요 여부 판단 문서 추가(LEGAL_TAX_REVIEW.md). SQL 4 는 스위치 ON 전 필요, 현재 미적용.
- 2026-12-22 병합되지 않은 로컬 브랜치의 Production 배포 기록(docs/qa/ux-production-20261110·20261112·20261116)과 회귀 QA 결함(#418) TODO 를 main 에 반영.
- 2026-12-22 docs/TODO.md 계좌이체 항목을 구현·SQL 적용 완료 상태로 갱신(스위치 OFF 유지).
- 2026-12-22 로컬 브랜치에만 있던 예약 규칙 QA 매트릭스(2026-10-03)를 main 에 반영 — PGlite 라이브 정의 테스트(통과 5·todo 4)·단위 테스트 11건. 격리 스택 시나리오(qa:production:reservation-rules)는 이번에 미실행.
- 2026-12-22 예약 규칙 QA 스냅샷을 운영 최신 정의로 갱신(live-eligibility-defs-20261222.sql), F1·F1b·F2·F3 todo 4건을 회귀 테스트로 전환(SQL 9/9 통과).
- 2026-12-22 서버 보안 감사(카드 구독·알림톡 서버 게이트·RLS): P0/P1 없음, P2 3건·P3 3건. 구독 RPC 게이트·매출 통계 RPC 격리 테스트 추가, 수정 SQL 초안(미적용).
- 2026-12-22 Issue #296 PR-3(카카오·네이버 OAuth state 저장 실패 시 fail-closed 중단·안내)·PR-2c(복귀 경로 이전 값 정리·30분 만료) 구현. PR-2b(저장소 어댑터) 미포함.
- 2026-12-22 F3: center_subscriptions 청구키 컬럼 접근 회수 SQL 초안(미적용)·격리 테스트 8건·브라우저 코드 청구키 참조 금지 소스 계약 테스트.
- 2026-12-22 F2: 알림톡 규칙·템플릿 쓰기 정책을 message.alimtalk.view 로 정렬하는 SQL 초안(미적용)·격리 테스트 9건. 키 분리(manage/send)는 제품 결정 대기.
- 2026-12-22 F1: 관리자 홈은 매출 권한 확인 후에만 manager_dashboard_summary 호출(결과 센터·기간 키 저장), 수정 SQL 에 NULL 거부·정의 변경 감지 안전장치 추가(미적용), md5 오기 교정.
## 2026-12-22
- [docs] 센터 오너 구독 RPC(center_change_own_subscription_plan/center_cancel_own_subscription) 1차 출시 서버 게이트 초안·롤백·검증·P6 Precheck, helper(_is_owner_of_center) search_path 고정 초안·설계 추가(운영 미적용, docs/qa/launch-server-hardening-20261222).
- 2026-12-22 운영 SQL↔Git 동기화: 구독 RPC 출시 게이트 SQL 을 main 에 기록(운영 적용 완료·동일성 확인), 계좌이체 SQL 1~4 적용 상태 문서 정정.

## 2026-12-23 (회원 탈퇴 후 로컬 세션 정리 안정화)
- 탈퇴 성공 후 signOut 실패를 탈퇴 실패로 오인해 재요청하던 결함 수정: 결과를 deleted/localCleared/failed/unknown 으로 구분, 정리만 재시도. 정책·Edge Function 불변. `docs/qa/withdraw-local-session-20261223/REPORT.md`.
## 2026-12-23 (회원가입 profiles 생성 실패 복구)
- 가입 중 profiles insert 결과를 확인하고(존재 확인 후 1회 재시도) 실패 시 완료로 표시하지 않음, accounts 실패 시 임시 세션 정리 + 이어서 완료 안내. SQL·정책 변경 없음. `docs/qa/signup-profile-recovery-20261223/REPORT.md`.
## 2026-12-23 (#292 예약·취소 RPC KST 경계 결정론적 테스트)
- `tests/sql/kst-rpc-boundaries.test.mjs`(17건) + 운영 함수 스냅샷 fixture. 운영 RPC 는 모든 경계에서 KST 기준 정상, #292 간헐 실패 원인은 미확정(OPEN 유지). `docs/qa/kst-rpc-boundaries-20261223/REPORT.md`.
## 2026-12-23 (운영 SQL 6건 적용 완료 기록 동기화)
- 사용자 승인 후 ChatGPT 가 F1→B1→F3→B2→B3→F2 를 운영에 실행(Precheck 40/40, Verify 41/41, migration 이력 생성). 이 PR 은 문서·SQL 헤더 주석만 변경 — `docs/qa/applied-sql-20261223/`(APPLIED.md·ISOLATED_ENV.md). 운영 읽기 전용 재검증 41/41. SQL 본문·테스트 fixture 불변, 재실행 금지.

## 2026-12-24 (탈퇴 계정 JWT 잔여 권한 조사)
- `docs/qa/withdrawn-account-jwt-20261224/`: 운영 읽기 전용 조사, my_account_id 차단 SQL 초안(미적용)·precheck/verify/rollback, PGlite 테스트 7건.
## 2026-12-24 (#317 3차 보완)
- 탈퇴: 서버 상태 불명 시 500/4xx/네트워크 모두 unknown(재요청 잠금), 요청 계정(uid) 동일성 확인·다른 계정 세션 미정리, 새로고침/다중 탭 표식, Integration 테스트 추가. `docs/qa/withdraw-local-session-20261223/REPORT.md`.
## 2026-12-24 (#318 2차 보완)
- 가입 accounts 실패 분기의 임시 세션 정리 결과 확인·구분 안내, 예외 경로 정리, 동시 복구 테스트. 운영 대표 프로필 유니크 인덱스 읽기 전용 확인. `docs/qa/signup-profile-recovery-20261223/REPORT.md`.
## 2026-12-23 (#274 Batch 1)
- manager/announcements·settlement 초기 조회를 effect 내부 async + 취소 플래그로 이동: set-state-in-effect 28→26(18→16개 파일). 이슈 OPEN 유지. `docs/qa/hooks-batch-20261223/REPORT.md`.

## 2026-12-24 (#320 보완)
- settlement·announcements 센터 전환 회귀 수정(조회 결과를 centerId 에 귀속, 조회 성공 전 저장 차단, 저장 요청 시작 센터 귀속, 공지 중복 조회 제거). 센터 전환 브라우저 QA 17건(수정 전 8건 FAIL). `docs/qa/hooks-batch-20261223/REPORT.md`.
