# 이미지 사용처 전수 조사 (PERF-009 후속, Phase 2-D)

- 기준: `origin/main` `cdf2acbf`, 브랜치 `perf/images-20261224`. 코드 정적 조사 + 목(mock) 측정. **운영 Storage/DB/환경 변수는 조회·변경하지 않았다.**
- 라벨: `MEASURED(mock)` = 합성(PII 없음) 픽스처를 Playwright 목 Storage 로 서빙하며 Fast4G/CPU 4x 로 측정. 실 사용자 사진 크기는 **NOT_MEASURED**.
- `next/image` 사용 0곳, 모든 이미지는 `<img>` + Supabase Storage public URL(변환 미사용 = 변환 비용 0, 대신 원본 전송).

## 1. 사용처 표

| # | 사용처 | 표시 컴포넌트/파일 | 표시 크기(CSS) | 소스 | 로딩 | 공간 예약(CLS) | 실패 시 |
|---|---|---|---|---|---|---|---|
| 1 | 홈 배너 | `app/page.tsx` | – | **이미지 없음**(제목/부제 텍스트 배너, `fetchBanners`) | – | – | – |
| 2 | 홈/종목 아이콘 | `categoryIcons.tsx` (`<svg><image href>` / `<img width height>`) | 약 86px(원형, SVG 필터로 잉크색 처리) | `public/icons/categories/*.png` 9개 160×160 | 홈 진입 시 8개 즉시(MEASURED 8요청 203 KB) | svg/img 에 width·height 지정 → 안전 | `onError` → UiIcon 대체(기존) |
| 3 | 검색 센터 카드 | `app/search/page.tsx` `.search-center-photo` | 58×58 (object-fit: cover) | avatars 버킷 **원본** | lazy+async | CSS 고정 크기 → 안전 | **본 PR: 첫 글자 배지로 대체**(이전: 깨진 이미지) |
| 4 | 종목별 센터 카드 | `app/category/[label]/page.tsx` `.cat-center-photo` | 카드 폭 × 고정 높이(.cat-center-media) | avatars **원본** | lazy+async | 컨테이너 고정 → 안전 | **본 PR: 기존 `cat-center-photo-empty` 대체** |
| 5 | 센터 상세 대표 사진 | `app/center/[id]/page.tsx` `ZoomableImage.center-hero-photo` | 100%×310px | avatars **원본** | lazy(상단 LCP 후보지만 lazy) | 높이 고정 → 안전 | 없음(깨진 이미지) |
| 6 | 센터 상세 소개 이미지 | `ZoomableImage.center-intro-img` | 폭 100%, 높이 auto | avatars 원본 | lazy | 비율 모름 → 로드 시 이동 가능(목 측정에선 CLS 0, 화면 밖) | 없음 |
| 7 | 후기 사진(상세/매니저) | `ZoomableImage.review-photo` | 88×88 | avatars/reviews/* 원본 | lazy | 고정 → 안전 | 없음 |
| 8 | 공지 사진 / 문의 첨부 | `announcements page`, `InquiryChat` | 72/56px 썸네일 | avatars/announcements/*, inquiries/* 원본 | lazy+async | 고정 → 안전 | 없음 |
| 9 | 프로필 아바타 | `app/profiles/page.tsx` `.profile-avatar-img` / `.avatar-edit-img` | 44 / 88px 원형 | avatars 원본(`lib/profiles.ts`) | lazy+async | 고정 → 안전 | 이니셜 대체는 URL 없을 때만 |
| 10 | 알림톡 컴포저 사진 | `AlimtalkComposer.tsx` | maxWidth 100% | `alimtalk-images` 버킷(공개) | lazy | 비율 모름 | 없음 |
| 11 | 이미지 뷰어 | `ImageViewer.tsx` | 전체 화면 | **같은 URL**(썸네일과 동일 원본) | 열 때 요청(브라우저 캐시 히트 기대) | – | 없음 |
| 12 | 로그인 Apple 버튼 | `app/login/page.tsx` `/brand/apple-signin.png` | 30px | 1.1 KB 정적 | 즉시 | width/height 지정 | – |
| 13 | 사업자등록증 | `CenterRegistrationForm`, `lib/storage.ts` | – | 비공개 `business-licenses`(서명 URL), image/* + PDF | – | – | – |
| – | 수업/상품 이미지 | **이미지 컬럼 없음**(수업·수강권·상품은 텍스트) | – | – | – | – | – |

## 2. 업로드 경로

| 용도 | 함수 | 버킷/경로 | 확장자 | 용량·MIME 검증 |
|---|---|---|---|---|
| 프로필 | `uploadAvatar` | avatars/`<uuid>.<ext>` | 파일명에서 그대로 | 클라이언트 **없음** |
| 센터 대표/소개 | `uploadCenterPhoto` | avatars/`center-<uuid>.<ext>` | 〃 | 〃 |
| 후기 | `uploadReviewPhoto` | avatars/`reviews/…` (upsert:true) | 〃 | 〃 |
| 공지 | `uploadAnnouncementPhoto` | avatars/`announcements/…` | 〃 | 〃 |
| 문의 | `uploadInquiryPhoto` | avatars/`inquiries/…` | 〃 | 〃 |
| 알림톡 | `uploadAlimtalkImage` | alimtalk-images/`<uuid>.<ext>` | 〃 | 〃 |
| 사업자등록증 | `uploadBusinessLicense` | business-licenses (`cacheControl:"3600"`) | 〃 | 〃 |

- 입력은 모두 `<input type=file accept="image/*">`. **클라이언트 리사이즈·압축·용량 상한·EXIF 제거 없음**, 확장자는 파일명 문자열(MIME 과 불일치 가능).
- 서버측 상한은 저장소 SQL(`fix_storage_bucket_size_limits_20261008.sql`, `fix_storage_bucket_mime_limits_20261008.sql`) 기준 avatars/alimtalk-images **10 MB, `image/*`**. **운영 반영 여부는 이번에 조회하지 않음 → NOT_MEASURED**(운영 적용 여부는 별도 읽기 전용 확인 필요).
- 업로드 시 `cacheControl` 미지정(avatars 계열) → Supabase 기본값(공개 객체 `max-age=3600`, 문서 기준 — 운영 응답 헤더는 **NOT_MEASURED**).

## 3. 측정 결과 (MEASURED, 목 Storage·합성 픽스처, 모바일 390×844 Fast4G/CPU4x, 3회 중앙값)

픽스처: `origin` = 4000×3000급 4~5 MB JPEG 4종(가로/세로/EXIF 회전 포함), `typical` = 800×600 124 KB JPEG. 4개 센터 사진 + 소개 이미지 2장.

| 화면 | 이미지 요청 | 전송(origin) | 전송(typical) | 표시 크기 vs 원본 |
|---|---|---|---|---|
| 홈 | 8 (아이콘) | 203 KB | 203 KB | 160px 원본을 약 86px 에 표시 |
| 검색(“요가”) | 4 | **17,958 KB** | 498 KB | 58×58 표시에 4032×3024 다운로드 |
| 종목(요가) | 4 | **17,958 KB** | 498 KB | 카드 폭 표시에 원본 |
| 센터 상세 | 3 | **13,900 KB** | 373 KB | 390×310 히어로 + 350 폭 소개 2장에 원본 |

- **전송량은 사진 크기에 정비례**: 목록 썸네일이 원본 해상도를 그대로 받는다(= PERF-009 확정, 단 실제 운영 사진 크기는 NOT_MEASURED). 이번 PR 의 코드 변경은 전송량을 줄이지 않는다(전·후 동일). 줄이려면 신규 업로드 축소/썸네일(별도 승인 필요, `IMAGE_COMPARISON.md` §2).
- LCP(목, 노이즈 ±30ms): 전·후 차이 없음. CLS: 전 화면 ≤ 0.001.
- 중복 다운로드: 같은 URL 요청은 화면당 1회(목록↔뷰어는 같은 URL이라 HTTP 캐시 의존). HTTP 캐시 재방문 효과는 Playwright `route` 가 캐시를 끄므로 **NOT_MEASURED**.
- 정적 아이콘 헤더(로컬 `next start`): `Cache-Control: public, max-age=0` → 재방문마다 조건부 요청(304) 8회. Vercel 운영 헤더 **NOT_MEASURED**(운영 접속 안 함).

## 4. 호환성·비용 메모
- WebP: iOS 14+/Android WebView(Chromium) 지원 → 자산 교체는 사실상 안전하나 **앱 WebView 실기기 확인은 NOT_MEASURED**. AVIF: iOS 16+/WebView 구버전 미지원 가능 → 후보에서 제외 권고.
- HEIC/HEIF: 이 환경에 HEIC 디코더 없음(sharp 는 AVIF만) → **NOT_MEASURED**. iOS 의 `accept=image/*` 는 보통 JPEG 로 변환해 전달하지만 보장 못 함 → 신규 업로드 축소 도입 시 실기기 검증 필수.
- 비용: Supabase 이미지 변환은 유료 add-on(미사용 유지). 전송량(egress)·Storage 용량은 원본 크기에 비례(현재 최대 10 MB/파일 상한, 운영 반영 NOT_MEASURED).
- 홈 배너/수업/상품은 이미지가 없어 대상 아님. 애니메이션 GIF/투명 PNG 는 현재 원본 그대로(변경 없음) 표시됨.

## 5. 충돌 확인(`gh pr diff --name-only`)
#311(auth/login/mypage/supabaseClient), #263(`app/products/page.tsx`), #254(legal·nicepay) 와 이번 변경 파일(`app/search/page.tsx`, `app/category/[label]/page.tsx`, `app/components/FallbackImg.tsx`, 테스트) **겹침 없음**. `app/profiles/page.tsx`·`lib/mypage.ts` 는 건드리지 않음. #322(홈 CLS)는 병합됨.
