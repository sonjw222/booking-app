# 번들 분석 (Phase 2A 미완료 측정 C-1) — 측정/문서 전용, 앱 코드 변경 없음

- 기준 커밋: `origin/main` = `cdf2acbf`(PR #322 병합 직후). Next.js 16.2.10 / Turbopack production 빌드, 가짜 Supabase URL(`https://abcdefghij0123456789.supabase.co`)·`mock-anon-key` 로 빌드(기존 METHODOLOGY.md §재현과 동일).
- 크기 단위: **raw**=압축 전 바이트, **gzip**=`gzip -9` 로 직접 압축한 파일 크기(Vercel 은 보통 brotli 라 더 작다 — brotli 는 이번에 측정하지 않음 → NOT_MEASURED).
- **mock/로컬 측정이다. 번들 크기는 환경과 무관하게 결정적이지만, 실사용자 로드 시간·실기기 파싱 시간은 NOT_MEASURED.**

## 방법

1. 일반(non-profiling) `next build` 산출물의 `.next/diagnostics/route-bundle-stats.json`(라우트별 first-load 청크 목록) + 각 청크 파일을 직접 gzip → 라우트별 크기. (81개 라우트)
2. 모듈 단위 구성은 `next experimental-analyze -o`(Turbopack 분석 전용 빌드, 앱 빌드를 만들지 않음)의 `analyze.data`(모듈별 raw/compressed 크기)를 파싱. 분석 빌드는 청크 파일명이 일반 빌드와 달라 **청크 raw 크기가 ±3% 이내로 가장 가까운 것끼리 짝지어**(12/13개 매칭, 나머지 1개 1KB 미만은 미매칭) 모듈 구성을 귀속하고, 모듈별 gzip 은 분석 데이터의 `compressed_size` 비율로 실제 청크 gzip 에 비례 환산했다. 따라서 **패키지별 gzip 값은 ±수 KB 오차가 있는 근사치**이고, 합계(234.1KB)는 실제 합계(234.3KB)와 맞춘 값이다.
3. 스크립트: `experiments/bundle_analyze.py`, `experiments/lazy_candidates.py`. 원본 CSV: `bundle/*.csv`, 표준출력: `logs/raw/bundle_analyze.stdout.txt`.

## 1. 공통 청크(~233KB gzip)의 구성

모든 81개 라우트에 공통으로 실리는 청크 13개: raw **825.3KB / gzip 234.3KB** (가장 가벼운 라우트 `/about` 등의 first-load JS 가 곧 이 값이다).
nomodule polyfill(`0cz1d0mv5g_q7.js`, raw 110KB/gzip 38KB)은 `nomodule` 스크립트라 최신 브라우저는 받지 않으며 위 234KB 에 **포함되지 않는다**.

| 묶음 | gzip(KB, 환산) | raw(KB) | 비중 |
|---|---:|---:|---:|
| Next.js 클라이언트 런타임(app-router, RSC 클라이언트, shared/lib, `buffer` 폴리필 등) | 84.6 | 308.0 | 36% |
| **Supabase SDK**(auth-js 25.5 · realtime-js 11.5 + phoenix 7.9 · storage-js 5.8 · postgrest-js 5.0 · supabase-js 4.2 · iceberg-js 1.6 · functions-js 1.3) | 62.8 | 203.8 | 27% |
| React / ReactDOM / scheduler (`react-dom-client.production.js` 단독 47.3) | 51.4 | 210.0 | 22% |
| 앱 코드(`lib/*` 16.2 + `app/components/*` 10.5 + 전역 레이아웃이 끌어오는 것) | 27.6 | 81.4 | 12% |
| Turbopack 런타임 | 4.1 | 10.4 | 2% |
| Capacitor core | 2.5 | 8.0 | 1% |
| 기타(tslib, @swc/helpers, 미매칭) | 1.1 | 2.4 | <1% |

가장 큰 단일 모듈(환산 gzip): `react-dom-client.production.js` 47.3 · `@supabase/auth-js GoTrueClient.js` 13.5 · `phoenix.mjs`(Realtime) 7.9 · `next/compiled/buffer` 7.4 · `storage-js` 5.8 · `react-server-dom-turbopack-client` 5.2 · `postgrest-js` 5.0 · `supabase-js` 4.2 · `lib/mypage.ts` 3.5 · `SessionWatcher.tsx` 2.2 · `UiIcon.tsx` 2.2 (`bundle/common_attributed_by_module.csv`).

### 해석
- react-dom 과 Next 런타임(≈136KB, 58%)은 **프레임워크 고정 비용**이라 앱 코드로 줄일 수 없다.
- Supabase SDK 는 `createClient` 가 auth·realtime·storage·functions·postgrest 를 한 번에 생성하는 구조라 **SDK 분할/교체 없이는 쪼갤 수 없다**(이번 범위 밖). 참고: 홈에서 `subscribeNotifications`(Realtime)를 쓰므로 realtime 자체를 제거할 수도 없다.
- `next/compiled/buffer` 폴리필(raw 22KB/gzip 7.4KB)은 앱 코드가 아니라 **Supabase 하위 패키지(storage-js·functions-js·realtime-js·auth-js)가 `Buffer` 를 참조**해서 번들러가 넣는 것으로 보인다(`grep` 근거, 정확한 유발 모듈은 미확정 → 확정 NOT_MEASURED).
- **앱 코드 중 모든 화면에 실리는 것**: `lib/mypage.ts`(raw 12.5KB/gzip≈3.5KB)는 `SessionWatcher`(루트 레이아웃)가 `logout` 하나를 위해 import 한다. 같은 청크 묶음에 `UiIcon`(9.4KB raw), `SessionWatcher`, `ImageViewer` Provider, `ConfirmDialog`(AppConfirmProvider), `nativePush`, `tossPaymentApi`(raw 1.3KB) 등이 있다. 합산해 **모든 화면에서 빠질 수 있는 상한은 gzip 약 3.5KB(lib/mypage 중 logout 외 부분) + 약 1.5KB(nativePush 가 이미 동적 import 인데도 공통에 보이는 이유는 미확인)** 수준으로, 효과는 작다.

## 2. 라우트별 first-load JS (일반 빌드, 실제 gzip)

| 라우트 | first-load 청크 수 | first-load raw KB | first-load gzip KB | 라우트 전용 청크 수 | 전용 raw KB | 전용 gzip KB |
|---|---:|---:|---:|---:|---:|---:|
| `/` (홈) | 14 | 854.2 | 243.5 | 1 | 28.9 | 9.2 |
| `/search` | 15 | 903.6 | 259.6 | 2 | 78.4 | 25.3 |
| `/center/[id]` (센터 상세·수강권 시트 포함) | 16 | 942.4 | 272.6 | 3 | 117.1 | 38.3 |
| `/products` (수강권 구매 목록) | 16 | 891.6 | 257.4 | 3 | 66.4 | 23.1 |
| `/reservation` | 15 | 886.1 | 255.0 | 2 | 60.8 | 20.7 |
| `/cart` | 16 | 938.4 | 272.3 | 3 | 113.1 | 38.0 |
| `/mypage` | 14 | 837.3 | 237.7 | 1 | 12.0 | 3.4 |
| `/manager` (관리자 홈) | 16 | 942.3 | 268.8 | 3 | 117.0 | 34.5 |
| `/manager/members` | 17 | 1005.3 | 289.5 | 4 | 180.1 | 55.2 |
| `/manager/classes` | 17 | 1025.8 | 291.4 | 4 | 200.6 | 57.1 |

전체 81개 라우트의 first-load gzip: 최소 234.3 / 중앙값 244.3 / 최대 291.4KB(`/manager/classes`). 전체 표: `bundle/route_bundles.csv`.
global CSS 는 별도: `02mning0mbnut.css` raw 271.4KB / gzip 45.0KB(모든 화면), `421sswxdhttgl.css` raw 23.6KB / gzip 5.1KB. CSS 사용 비율은 [PROFILER_REPORT.md](PROFILER_REPORT.md) §CSS 참고.

> `/products` 의 "수강권 상세"는 별도 라우트가 아니라 `/center/[id]` 의 구매 시트다(상품 설명 시트 포함). 둘은 같은 번들이다.

## 3. 대형 관리자 화면의 고유 의존성

라우트 전용 청크 안의 **서드파티 패키지**는 거의 없다(81개 라우트 전수 확인, `bundle/route_only_packages.csv`):

| 패키지 | 실리는 라우트 | 크기(모듈 gzip 근사) |
|---|---|---:|
| `dompurify` | 13개(`/center/[id]`, `/cart`, `/checkout`, `/search`, `/products`, `/category/[label]`, `/manager/members`, `/manager/announcements`, `/admin/reviews` 등) | ≈10.0 (raw 27.3) |
| `@capacitor/haptics` | `/reservation`, `/my-reservations`, `/checkout` | ≈0.8 |
| `@capacitor/share` | `/center/[id]` | ≈0.4 |
| `@capacitor/status-bar` | `/settings/theme` | <0.5 |

즉 `/manager/classes`(전용 gzip 57KB)와 `/manager/members`(55KB)의 크기는 **서드파티가 아니라 앱 코드 자체**다. `/manager/classes` 전용 모듈(근사 gzip): `app/manager/classes/page.tsx` 17.8 · `lib/classes.ts` 6.5 · `lib/members.ts` 4.2 · `lib/passes.ts` 3.6 · `lib/alimtalk.ts` 2.5 · `ManagerNav.tsx` 2.5 · `sheetDrag.ts` 2.5 · `lib/roles.ts` 2.3 · `DatePicker.tsx` 1.8 · `calendarEvents.ts` 1.6 · `CalendarAddSheet.tsx` 1.4 …(`bundle/_modules_manager_classes.csv`). 이 페이지는 단일 파일 2,556줄이다.

**`dompurify` 가 비-리치텍스트 화면(검색·상품 목록·장바구니·회원 목록)에도 실리는 이유**: `lib/center.ts` 가 `lib/security.ts`(`extractPlainText`→DOMPurify)를 import 하고, 이 `lib/center.ts` 를 `centerPhotoUrl`·`fetchCenterDetail` 등으로 여러 화면이 가져오기 때문이다(`grep` 근거: `lib/center.ts`, `lib/announcements.ts`, `lib/reviews.ts`, `app/center/[id]/page.tsx`, `app/manager/reviews/page.tsx` 가 `lib/security` import).

## 4. 즉시(eager) import 되는 모달/시트/비핵심 기능과 지연 로딩 추정 (추정만, 변경 없음)

현재 코드에서 `next/dynamic`/`React.lazy` 는 **0건**이다. 동적 `import()` 는 Capacitor 플러그인(`@capacitor/network`, `splash-screen`, `app`, `haptics`, `share`, `status-bar`)과 `nativePush`, mock 결제 API 에만 있다. 시트/모달은 모두 페이지 청크에 정적으로 포함된다.

`lazy_candidates.py` 로 측정한 "사용자 상호작용 뒤에만 그려지는 모듈이 각 라우트 번들에서 차지하는 크기"(**지연 로딩해도 초기 로드에서 빠질 수 있는 상한**; 같은 모듈이 다른 곳에서 쓰이면 빠지지 않음):

| 라우트 | 후보 합계 raw KB | 후보 합계 gzip KB(근사) | 주 구성 |
|---|---:|---:|---|
| `/` | 4.5 | 2.0 | SheetOverlay/ConfirmDialog/ImageViewer(공통 청크와 중복 집계 가능) |
| `/search` | 33.6 | 13.1 | dompurify 10.0 + lib/security 1.1 |
| `/center/[id]` | 42.5 | 16.8 | dompurify 10.0 · SheetOverlay 1.4 · RichTextEditor 1.3 · ImageViewer 1.1 · ConfirmDialog 0.9 |
| `/products` | 33.6 | 13.1 | dompurify 10.0 |
| `/reservation` | 8.9 | 3.9 | SheetOverlay 1.3 · ImageViewer 1.1 · ConfirmDialog 0.9 · CenterSelectSheet 0.6 |
| `/cart` | 36.2 | 14.5 | dompurify 10.0 · BankTransferGuide |
| `/mypage` | 4.5 | 2.0 | — |
| `/manager` | 13.9 | 5.8 | — |
| `/manager/members` | 48.7 | 19.6 | dompurify 10.0 · lib/alimtalk 2.5 · MemberAddSheet 1.5 · AlimtalkComposer 1.2 |
| `/manager/classes` | 36.0 | 14.7 | lib/alimtalk 2.5 · DatePicker 1.8 · calendarEvents 1.6 · CalendarAddSheet 1.4 · MonthPicker 1.3 · calendarAdd 1.1 · adminAssignment 1.0 · CopyCalendar 0.7 |

**현실적인 절감 후보와 크기(모두 추정, 구현·측정은 하지 않음)**

| 후보 | 영향 라우트 | 예상 gzip 절감 | 비고 |
|---|---|---:|---|
| `dompurify` 를 `extractPlainText`/sanitize 가 실제로 필요한 시점(리치텍스트 렌더/저장)까지 지연 | 13개 라우트(검색·상품·장바구니·회원 목록 등 포함) | **≈10KB / 라우트** | 가장 큰 단일 후보. `lib/center.ts` 에서 `lib/security` 의존을 끊거나 동적 import 로 바꾸는 방식 — 센터 상세는 렌더 시점에 필요해 이득이 작을 수 있음 |
| `lib/mypage.ts` 의 `logout` 만 분리(레이아웃이 import) | 전체 81개 | ≈3KB | 공통 청크라 모든 화면이 이득이지만 절대량 작음 |
| 관리자 수업 화면: 일정 복사(`CopyCalendar`)·캘린더 추가(`CalendarAddSheet`/`calendarAdd`)·알림톡 작성(`lib/alimtalk`)·등록 폼 | `/manager/classes` | ≈5~8KB | 등록 시트는 2,556줄 페이지의 큰 부분이라 분리 시 효과가 더 클 수 있으나 정확한 JSX 분량은 모듈 단위로 측정되지 않음(page.tsx 17.8KB 가 한 덩어리) → NOT_MEASURED |
| 관리자 회원: `AlimtalkComposer`·`MemberAddSheet`·`lib/alimtalk` | `/manager/members` | ≈5KB | |
| 센터 상세: `RichTextEditor`(후기 작성)·`ImageViewer` | `/center/[id]` | ≈2~3KB | |

결론: **공통 청크 234KB 의 약 87%(React+Next+Supabase+Turbopack 런타임 202.9KB)는 React/Next/Supabase 고정 비용**이라 지연 로딩으로 줄일 수 있는 폭이 작고, 라우트별로는 `dompurify`(≈10KB) 가 가장 눈에 띄는 단일 후보다. 시트 단위 지연 로딩은 라우트당 합쳐도 대체로 5~15KB gzip 수준으로 추정되며, **실제 효과(파싱/실행 시간)는 아래 PROFILER_REPORT 의 mock 측정상 로드 시 long task 가 거의 없어(0~2개, 합계 블로킹 ≤ 23ms) 체감 이득이 작을 가능성이 높다**. 실기기 효과는 NOT_MEASURED.

## 5. 중복 모듈

한 라우트 안에서 같은 모듈이 둘 이상의 클라이언트 청크에 실리는 경우는 **2건뿐**이며 합계 gzip 1KB 미만이다(`bundle/duplicate_modules.csv`): `lib/errorReporting.ts`(81개 라우트에서 2회, 낭비 ≈0.7KB gzip) · `app/components/Loading.tsx`(61개 라우트, ≈0.3KB). 서드파티 중복은 없다.

## 한계 / NOT_MEASURED

- brotli 크기, CDN 전송 크기, 실기기 파싱·컴파일 시간(→ PROFILER_REPORT 의 mock 근사값만 있음).
- 패키지별 gzip 값은 분석 빌드 ↔ 일반 빌드 크기 짝짓기 + 비례 환산한 근사치.
- 지연 로딩 절감량은 상한 추정이며 실제 분리 후 측정하지 않았다(코드 변경 금지 범위).
