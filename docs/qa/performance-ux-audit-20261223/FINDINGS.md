# 발견 사항 및 우선순위 (Phase 1)

태그: **MEASURED**(이번 하네스 실측) / **CODE-INFERRED**(코드 근거, 실측 없음) / **HYPOTHESIS**(검증 필요). 측정 조건은 METHODOLOGY.md(목 백엔드, 고정 100 ms, 4× CPU, Fast-4G 유사). 모든 항목 **운영 SQL 필요: NO**(SQL 후보는 §SQL 후보에 별도 기록, 이번 단계에서 작성·실행하지 않음). 이번 Phase에 **P1(심각한 체감 저하·기능 장애)로 확정된 항목은 없다** — 측정된 어떤 화면도 사용 불가/고착을 보이지 않았다(단, 실기기·실DB는 미측정).

## 이미 완료된 최적화 (중복 개선 금지)
docs/PERF_SPRINT_20261010.md · PERF_BATCH_G_20261011.md · performance-audit-20261002.md 기준:
토스 SDK 온디맨드 로드, 내부 이동 `<Link prefetch={false}>` 전환(223곳)과 하단 탭 `<Link replace>`, 목록 이미지 `loading="lazy" decoding="async"`, ManagerNav 권한 60초 TTL, 키보드 감지 rAF 합치기, 홈 프로필 id 공유(PERF-001), 센터 상세 병렬화(003), 예약 waterfall(010), 마이페이지 병렬(012), 앱 복귀 재조회 5분 규칙(013), 캘린더 월 이동 요청 감소(021), 경합 가드(022), 회원 1,000행 페이지네이션(030~035), 규칙 N+1(040), 계정 id in-flight 공유+2초 TTL(050), 알림 구독 hub(051), 스플래시 8초 상한(058), 플랫폼 관리자 센터 목록 30개씩(Batch G). 이번 감사는 이것들을 **되돌리거나 재구현하지 않는다**.

## PERF — 성능

### PERF-001 · P2 · 비로그인 홈에서 `my_account_id` RPC 중복 호출 (MEASURED)
- 위치: `lib/authAccount.ts:111` `if (!uid) return fetchMyAccountIdOnce();` (세션 없음 경로는 in-flight 공유·캐시 모두 우회).
- 재현: 게스트 `/` 5회 모두 API 12건 중 `POST /rpc/my_account_id` 6회(중복 5). (BASELINE.csv "홈(비로그인)")
- 원인: 홈 마운트 시 여러 소비자(`useLaunchVisibility`/알림 hub/홈 로더 등)가 동시에 호출하고 세션이 없으면 매번 서버에 질의. "null/오류 캐시 금지" 정책(계정 생성 직후 재조회 보장)과 충돌하지 않게 **진행 중 요청만 공유**하면 된다.
- 제안: 세션 없음 경로에도 in-flight Promise 공유(완료 즉시 폐기, null 캐시 안 함).
- 효과: 비로그인 첫 방문 요청 6→1(−5건), 앱 첫 실행/공유 링크 유입 경로. 작업량 S. 회귀 위험 낮음(로그인 직후 재조회 보장 유지).
- 충돌: `lib/authAccount.ts`는 인증·보안 Sprint 작업 파일일 수 있음 → 착수 전 해당 Sprint와 파일 경계 확인 필수(Phase 2 선행 조건). SQL 없음.
- 검증: 단위 테스트(동시 N호출 → RPC 1회, 로그인 직후 재호출은 새 요청) + `pages.perf.ts` 재측정.

### PERF-002 · P2 · 로그인 상태 거의 모든 화면에서 `my_account_id` 2회 (MEASURED, 원인 HYPOTHESIS)
- 재현: member/manager/admin 28개 라우트 중 게스트 홈을 제외한 전부에서 같은 RPC 2회(BASELINE `dup_api_requests`).
- 가설: `registerAccountIdInvalidation()`(`lib/authAccount.ts:90`)이 이벤트 종류를 거르지 않고 `onAuthStateChange`마다 캐시를 비우는데, supabase-js는 구독 직후 `INITIAL_SESSION`을 보내므로 첫 호출 완료 후 캐시가 폐기되어 두 번째 호출이 새 요청이 됨. `useLaunchVisibility.ts`는 이미 `INITIAL_SESSION`을 건너뛴다. **이 가설은 실측으로 확인하지 않았다**(Phase 2에서 이벤트 로깅으로 먼저 확인).
- 제안: 폐기 대상을 `SIGNED_IN/SIGNED_OUT/TOKEN_REFRESHED(계정 변경 시)/USER_UPDATED`로 한정하고 `INITIAL_SESSION`은 무시. 보안상 계정 전환 시 즉시 폐기 보장은 유지해야 함.
- 효과: 화면당 요청 −1(왕복 1회). 작업량 S, 회귀 위험 중간(캐시 무효화 규칙 변경 → 계정 전환·병합 테스트 필요). 충돌: PERF-001과 동일 파일.

### PERF-003 · P3 · 같은 질의의 동시 중복 (MEASURED)
- 회원 홈 `accounts?select=nicepay_review_access` 3회(`app/page.tsx:252`의 `fetchMyNicepayReviewAccess`, `lib/authAccount.ts:~335` — 완료 후 5분 캐시만 있고 in-flight 공유 없음).
- 센터 관리자 `/manager`, `/manager/members` `accounts?select=is_platform_admin` 2회(`lib/admin.ts:38` 계열 + `useLaunchVisibility` 체커).
- `/reservation` `GET /auth/v1/user` 2회(`lib/reservations.ts:88` `auth.getUser()`; 두 번째 호출자는 미확인).
- 제안: in-flight 공유 패턴 적용(이미 `fetchMyCenters`가 쓰는 방식). 효과 소(−1~2 요청), 작업량 S.

### PERF-004 · P2 · 화면 진입당 API 요청 수가 많은 화면 (MEASURED — 원인·직렬 깊이는 미분석)
- 홈(회원) 21, 수업 관리 19(목 데이터 기준), 예약 달력 18, 센터 상세 17, 수업 상세 14, 마이페이지 13, 관리자 홈 14, 회원 목록 14.
- 하한 요청(공통): `auth/v1/user`, `my_account_id`, 프로필/알림 구독 등 계정 공통 조회가 화면마다 반복.
- 제안: (1) 먼저 요청 waterfall(직렬 단계 수)을 화면별로 기록 — 요청 *수*보다 *직렬 깊이*가 체감에 영향. (2) 화면 공통 계정/프로필/권한 조회를 한 번에 가져오는 RPC 후보(SQL 필요 → 후보로만 기록). 이번 단계에서는 근거 부족으로 개선안 확정하지 않음.

### PERF-005 · P2 · 뒤로가기/탭 복귀 시 데이터 재조회 (MEASURED)
- 센터 상세 → 뒤로가기: 검색어·결과 상태는 유지되지만(MEASURED, 5/5 유지) **API 8건 재조회**. 탭 복귀: 홈 12건, 예약 13건, 마이 7건, 찾기 0건(`/search` 탭은 재조회 없음 — 이미 캐시/상태 유지가 동작하는 선례).
- 의미: 화면은 즉시 복원되나(14~30 ms) 백그라운드 재조회가 매번 발생 → 데이터 사용·서버 부하. 데이터 신선도 요구와의 균형 필요.
- 제안: 사용자·센터 단위 키의 짧은 TTL(예: 30~60초) 캐시 + 인증/센터 전환·변경 mutation 시 무효화. **권한 격리 필수**(계정/센터 키 분리, 로그아웃 시 전체 폐기). 효과: 탭 왕복 요청 대폭 감소. 작업량 M, 회귀 위험 중~상(stale 표시). 선행: 앱 복귀 5분 규칙(PERF-013)·홈 30초 공개 캐시와 중복 설계 금지.

### PERF-006 · P2 · 앱 내 센터 상세 진입이 직접 진입보다 느림 (MEASURED 관찰 / 원인 HYPOTHESIS)
- 검색 결과 → 센터 상세 클릭 후 제목 표시까지 **중앙값 1,400 ms**(범위 1,398–1,406, API 9건), 같은 화면 직접 진입 LCP 988 ms. 결과 클릭 시 라우트 JS(약 123 KB raw route-specific)+RSC를 클릭 시점에 받는 것이 원인일 수 있음(`prefetch={false}`, `bundle.csv`).
- prefetch 검토(요청 사항): 223곳 `prefetch={false}`는 2026-10-02 감사에서 "카드·사이드바 링크가 많아 자동 prefetch가 네트워크를 폭증"시키는 것을 막으려 의도적으로 설정됨(docs/performance-audit-20261002.md). Next 16 Link prefetch는 뷰포트 진입 시 동작 → 목록 카드(검색 결과·관리자 홈 30카드)에서는 폭증 위험이 실제로 있음. 따라서 **전역 활성화는 금지**. 후보는 *상위 이동 의도가 높은 소수 링크*(검색 결과 첫 N개, 센터 카드 hover/touchstart 시 `router.prefetch`)의 **선택적 prefetch**. 효과·데이터 비용은 **A/B 실측 필요**(이번에 제품 코드 변경 금지로 미수행).
- 작업량 S~M, 위험 중(데이터 사용 증가, 모바일 네트워크). 검증: Phase 2 브랜치에서 prefetch on/off 5회 비교.

### PERF-007 · P2 · 공통 JS 233 KB(gzip)/826 KB(raw)가 모든 라우트에 선로드 (MEASURED)
- 81개 라우트 공통 12개 chunk 합 826,236 B raw / 233,342 B gzip. 라우트 first-load 중앙값 862 KB raw / 245 KB gzip. 최대 `/manager/classes` 1,050 KB raw/297 KB gzip(고유 224 KB raw), `/manager/members` 1,013 KB, `/checkout` 983 KB, `/center/[id]` 949 KB (`bundle.csv`).
- 공통 chunk 구성(시그니처 분석): react-dom 233 KB raw, supabase-js(+GoTrue/Realtime/PostgREST) 233 KB raw, 기타 142 KB. Lighthouse(게스트 홈): supabase chunk 80%, react-dom chunk 36% 미사용(추정 절감 73 KiB).
- 제안: Realtime 클라이언트는 알림 구독이 필요한 시점에만 로드(구독 hub는 이미 단일 채널) 가능한지 검토; 대형 관리자 페이지(`manager/classes` 2,556줄 등)는 시트/모달 단위 `next/dynamic`. **빌드 분석(소스맵 기반 모듈 단위)으로 근거를 더 확보한 뒤 결정** — 이번에는 chunk 시그니처 수준까지만 확인. 작업량 M~L, 위험 중.

### PERF-008 · P3 · 렌더 차단 전역 CSS (MEASURED by Lighthouse 시뮬레이션)
- 전역 스타일 `app/globals.css` 6,724줄 + `workspace.css` → 렌더 차단 CSS 45.8 KB/5.4 KB, Lighthouse 추정 절감 600 ms(느린 시뮬레이션 기준, 로컬 서버). 미사용 CSS 규칙 경고. 안전한 삭제 근거는 부족(기존 PERF-056 NEEDS-MEASUREMENT 유지). 제안: 커버리지(Chrome CSS coverage)로 화면별 미사용률 측정 후 판단.

### PERF-009 · P2 · 이미지 파이프라인(업로드 원본 그대로 저장·전송) (CODE-INFERRED — 실제 크기 NOT MEASURED)
- `lib/center.ts:153`(`uploadCenterPhoto`), `lib/profiles.ts:145`, `lib/reviews.ts:167`, `lib/announcements.ts:116`, `lib/inquiries.ts:240`: 클라이언트 리사이즈/압축·용량 상한·포맷 변환 없이 원본을 `avatars` 버킷에 업로드, `getPublicUrl`로 원본 그대로 표시. Storage 변환(render/image) 미사용. `next/image` 미사용(0곳).
- 목록 썸네일(검색/카테고리 센터 카드 `search-center-photo`, `cat-center-photo`)이 원본 해상도를 내려받을 수 있음 → 모바일 데이터·LCP 위험. 실제 운영 이미지 크기는 **운영 Storage를 조회하지 않아 미확인**.
- `<img>` 12곳 중 `categoryIcons.tsx`만 width/height 지정, 센터/프로필 사진은 CSS 크기에 의존(레이아웃 이동 가능성 — CSS 확인 필요).
- 종목 아이콘 9개 PNG 160×160, 24–28 KB(총 약 230 KB), 표시는 약 86 CSS px, 홈에서 8개 선로드(img 8건, MEASURED). 브랜드 자산이라 변경 금지 — WebP/크기 최적화만 후보(디자인 불변).
- 제안(Phase 2): 신규 업로드 시 클라이언트 리사이즈(긴 변 1280–1600, 품질 0.8) + 용량 상한, 목록은 Supabase 이미지 변환 URL 또는 썸네일 컬럼 후보(SQL/Storage 설정 필요 시 별도 후보). 기존 Storage 파일은 건드리지 않음.

### PERF-010 · P2 · CLS 목표 근접/초과 (MEASURED)
- Lighthouse(게스트 홈, 3/3): CLS **0.153**(목표 0.1 초과), 원인 요소 `div.cat-grid`(종목 그리드). Playwright 목에서는 0으로 재현되지 않음 → API 실패/지연 시 카테고리 목록 교체로 발생하는 조건부 이동 가능(HYPOTHESIS). `/products`, `/manager/goods`, `/manager/membership-rules`에서 CLS 0.10(경계). 제안: 해당 영역 min-height/스켈레톤 확보 — 디자인 변경 없이 공간 예약. 실데이터로 재현 후 확정.

### PERF-011 · P3 · 메모리·리스너 (MEASURED — 누수 미발견)
- 40회 반복(스로틀 없음): 홈↔검색 heap 3.61→5.60 MB, DOM 노드 417→417, 리스너 365→388; 검색↔센터 상세 3.27→5.64 MB, 노드 168→158, 리스너 332→351; 탭 4개 순환 3.61→5.87 MB, 노드 417→424, 리스너 365→394. 초기 10회 이후 증가 폭이 0.1~0.3 MB로 수렴(워밍업 상승 후 plateau), documents 2 유지 → **지속 누수 증거 없음**. 단 40회·단일 환경이라 장시간 사용 안정성 보증은 아님. 모달/바텀시트/이미지 뷰어/관리자 목록 반복은 **NOT MEASURED**.

### PERF-012 · P3 · 측정된 양호 항목 (변경 불필요)
- 하단 탭 전환은 전부 클라이언트 라우팅(측정한 모든 앱 내 이동에서 전체 리로드 0건, 문서 요청 0): 탭 클릭→URL 반영 중앙값 23–30 ms. 화면 흐림/흰 화면은 측정 하네스로는 판단 불가(스크린샷 비교 미수행).
- long task: 28개 경로 중 `/manager/members`에서만 19 ms(50 ms 초과분 합), 나머지 0–1 ms — 목 데이터가 작아 큰 목록 렌더 비용은 반영되지 않음(PERF 데이터량 확장 측정은 Phase 2).
- 콘솔: member 화면 오류 0건(realtime WebSocket 목 호스트 오류는 환경 아티팩트로 제외). `/checkout` 파라미터 없는 진입 1회/실행의 오류는 목 데이터 부재(센터 정보 단건 조회 0행) 때문.
- Lighthouse(게스트, API 없음): `/search` 성능 100, `/legal/terms` 100, `/` 94(CLS 때문). a11y 98, best-practices 96~100.

## UX — 사용성/UI 디테일 (스크린샷: screenshots/, 목 데이터, 라이트/다크 15쌍)

### UX-001 · P2 · 문서에 `<main>` 랜드마크 없음 (MEASURED, Lighthouse `landmark-one-main` 3/3 페이지)
- `app/layout.tsx`는 `body` 안에 바로 children. 화면 리더 사용자가 본문으로 건너뛰기 어렵다. 디자인 변경 없이 루트/페이지 래퍼에 `role="main"` 또는 `<main>` 추가(레이아웃 CSS 영향 검증 필요). 작업량 S, 위험 낮음(CSS가 `main`을 겨냥하는지 확인).

### UX-002 · P3 · 센터 상세 헤더 정렬/하단 CTA 간격 (스크린샷 관찰)
- `screenshots/center-dark.png`: 로고 타일은 왼쪽, 센터명은 가운데 정렬+공유 버튼 오른쪽, 주소는 왼쪽 — 정렬 기준이 섞여 보임. 하단 고정 CTA(수강권 구매/예약)와 플로팅 내비 사이 간격이 좁음(약 12 CSS px). 사진 없는 센터의 기본 타일 상태이므로 **사진이 있는 센터 화면으로 재확인 필요**.

### UX-003 · P3 · 플로팅 하단 내비가 스크롤 콘텐츠 위에 겹침 (스크린샷 관찰)
- `home-light.png`: 카드 하단이 내비 블러 뒤로 비침 — 의도된 디자인으로 보이나 가독성/대비는 다크 모드와 함께 대비 검사 필요(자동 대비 감사는 Lighthouse color-contrast 통과 1.0, 그러나 오버레이 영역은 정적 검사 한계).

### UX-004 · P3 · 빈 값 상태에서 오류 화면(관리자 홈, 목 한정)
- 빈 RPC 응답에서 `/manager`가 `TypeError: undefined.toLocaleString`으로 `app/error` 화면("화면을 불러오지 못했어요")이 표시됨(MEASURED, 목 응답 한정). 실제 RPC는 값을 반환하므로 운영 결함으로 단정하지 않음. 원인 위치는 미확인. 방어적 기본값(0) 처리 후보.

### UX-005 · NOT AUDITED(이번 단계 미수행)
- 글자 크기/굵기 토큰 일관성, 버튼 높이·터치 영역(44 px) 전수, 토스트/모달/바텀시트 일관성, 가격·날짜 표기 일관성, 스켈레톤 vs 전체 로딩 사용 현황, 용어 일관성은 **스크린샷 15쌍 육안 확인 수준**으로 끝났고 체계적 전수 조사는 Phase 3에서 수행. Lighthouse 접근성: color-contrast, target-size 통과(3 페이지 한정).

## NATIVE — 네이티브 사용감 (코드 읽기 전용, 실기기 **BLOCKED**)

### NATIVE-001 · P2 · server.url 모드의 콜드 스타트 의존성 (CODE-INFERRED, 실기기 BLOCKED)
- `capacitor.config.ts`: `server.url = https://mwhabit.com`(로컬 번들 없음). 앱 실행마다 네트워크로 문서·JS를 받아야 하며 스플래시는 `window load`(최대 8초)까지 유지(`CapacitorBootstrap.tsx`, PERF-058). 오프라인/저속 첫 실행 체감은 실기기 측정 필요. 변경은 네이티브 빌드/스토어 영향이 있어 별도 승인 사항.

### NATIVE-002 · P3 · App 리스너 등록에 해제/중복 방지 없음 (CODE-INFERRED)
- `CapacitorBootstrap.tsx`: `appUrlOpen`·`backButton`·push 핸들러를 `App.addListener`로 등록하고 `remove()` 없음. 루트 레이아웃이 문서당 1회 마운트되므로 현재는 중복 등록되지 않는다(전체 리로드 시 JS 컨텍스트가 새로 생김). 향후 레이아웃 재마운트/HMR 시 중복 위험 → 핸들 보관 + cleanup 또는 모듈 단위 1회 가드 후보. 작업량 S.

### NATIVE-003 · P3 · 햅틱 적용 지점이 3개 화면에 한정 (CODE-INFERRED)
- `lib/nativeHaptics.ts` 사용: `reservation`, `checkout`, `my-reservations`. 후보: 하단 탭 전환 선택, 예약/취소 확정, 시트 스냅. 새 애니메이션/디자인 변경 아님. 실기기 확인 필요.

### NATIVE-004 · 검증 항목(코드 검토, 변경 없음)
- `viewportFit: "cover"`+`env(safe-area-inset-*)`, `visualViewport` 기반 키보드 감지(BottomNav/ManagerNav/SheetOverlay/InquiryChat, 2026-10-02에 rAF 합치기 완료), Android 시스템 뒤로가기는 `window.__mwhabitBack` 정책이 오버레이 우선 닫기 → 상세 뒤로 → root 종료. 이 정책은 확정 내비게이션 정책이므로 유지. 앱 백그라운드 복귀 재조회 5분 규칙(`useResumeRefresh`). **이들의 실제 동작(Safe Area 잘림, 키보드, 스와이프 뒤로가기, 복귀)은 실기기 없이 PASS로 보고하지 않는다 → BLOCKED.**

## SQL 후보 (이번 단계 작성·실행 없음)
기존 후보 유지: 회원 서버 검색 RPC, 수업+상품 연결 트랜잭션 RPC(PERF-015), 인덱스 후보(classes(center_id,start_time), memberships(profile_id,status), reservations(profile_id), profiles(account_id), manager_centers(account_id)) — 운영 `pg_indexes` 확인 후 별도 migration. 신규 후보: 화면 공통 계정/프로필/권한 일괄 조회 RPC(PERF-004). 모두 **Phase 2에서 승인 후** 별도 `add_*.sql`로 설계.

## 우선순위 요약
| ID | 우선순위 | 종류 | 근거 | 작업량 | 회귀 위험 | SQL |
|---|---|---|---|---|---|---|
| PERF-001 | P2 | 중복 요청 | MEASURED | S | 낮음 | NO |
| PERF-002 | P2 | 중복 요청 | MEASURED / 원인 HYPOTHESIS | S | 중 | NO |
| PERF-003 | P3 | 중복 요청 | MEASURED | S | 낮음 | NO |
| PERF-004 | P2 | 요청 수/직렬 깊이 | MEASURED(수)/미분석(깊이) | M | 중 | 후보 |
| PERF-005 | P2 | 재조회 정책 | MEASURED | M | 중~상 | NO |
| PERF-006 | P2 | 이동 속도/prefetch | MEASURED 관찰 / HYPOTHESIS | S~M | 중 | NO |
| PERF-007 | P2 | JS 번들 | MEASURED | M~L | 중 | NO |
| PERF-008 | P3 | CSS | MEASURED(시뮬) | M | 중 | NO |
| PERF-009 | P2 | 이미지 | CODE-INFERRED | M | 중 | Storage 후보 |
| PERF-010 | P2 | CLS | MEASURED(Lighthouse) | S | 낮음 | NO |
| PERF-011 | P3 | 메모리 | MEASURED(누수 없음) | – | – | NO |
| UX-001 | P2 | 접근성 | MEASURED | S | 낮음 | NO |
| UX-002~004 | P3 | UI 디테일 | 스크린샷 관찰 | S | 낮음 | NO |
| NATIVE-001 | P2 | 콜드 스타트 | CODE-INFERRED/BLOCKED | L | 높음 | NO |
| NATIVE-002/003 | P3 | 리스너/햅틱 | CODE-INFERRED | S | 낮음 | NO |
