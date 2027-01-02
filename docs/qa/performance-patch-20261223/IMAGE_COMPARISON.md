# 이미지 비교·후보 (승인 요청용 — **아이콘 파일은 교체하지 않았다**)

모든 수치는 합성/저장소 자산 기준. 실 사용자 사진은 사용하지 않음. 재현: `experiments/gen_image_fixtures.mjs`, `logs/icon-*.tsv`.

## 1. 종목 아이콘 PNG vs WebP vs 팔레트 PNG (160×160, 9개)

`logs/icon-fidelity.tsv`(sharp 로 인코딩, libwebp 계열). RMSE/maxRGB 는 알파가 있는 화소만 비교. 시각 비교: `image-compare/compare-sheet.jpg`(좌 원본 / 중 WebP q90 / 우 차이×10), `compare-yoga.png`, `compare-tennis.png`.

| 방식 | 9개 합계 | 절감 | RMSE(0~255) | 비고 |
|---|---|---|---|---|
| 현행 PNG | 232.8 KB | – | – | 파일당 24~28 KB |
| WebP lossless | 150.2 KB | **−35.5%** | 0.00(화소 동일) | 손실 없음, 가장 안전한 포맷 후보 |
| WebP lossy q90 | 43.8 KB | **−81.2%** | 3.6~4.0 (경계 화소 최대 ≈110) | 경계 안티앨리어싱 변동 — 앱은 SVG `feColorMatrix` 로 색→커버리지를 계산(`categoryIcons.tsx`)하므로 **육안 비교 + 실기기 확인 필요** |
| 팔레트 PNG(품질 90) | 52.9 KB | **−77.3%** | 1.2~1.6 (최대 ≤27, yoga 67) | **포맷 불변**(PNG), WebView 호환 이슈 없음 |

- 원본 PNG 에는 원 바깥에 알파가 아주 낮은 잡음 화소가 있다(원형 clip 으로 화면엔 안 보임).
- 홈은 8개를 즉시 받는다(203 KB, MEASURED). 위 대안 적용 시 홈 아이콘 전송: lossless WebP ≈ 131 KB(−72 KB), 팔레트 PNG ≈ 47 KB(−156 KB), q90 WebP ≈ 39 KB(−164 KB) — 계산값(합계 비율), 적용 후 재측정 필요.
- **권고(승인 대기)**: ① 위험 최소 = 팔레트 PNG 또는 lossless WebP(`<picture>` 불필요, 경로만 `.webp` 로 교체) ② lossy 는 육안·실기기 확인 후. 어느 쪽이든 `CATEGORY_OPTICS` 값(크기·위치)은 그대로. 교체는 디자인 자산 변경이라 이번 PR 에 **포함하지 않음**.
- 캐시: `/icons/*` 는 `public, max-age=0`(로컬 측정) → `next.config.ts headers()` 로 `max-age=86400, stale-while-revalidate` 후보(파일명이 고정이라 `immutable` 은 비권장). 재방문 304 8회 감소 기대(HTTP 캐시 효과는 이 환경에서 NOT_MEASURED).

## 2. 신규 업로드 자동 축소 — 설계·후보 (기본 비활성, 미구현)

`logs/upload-resize-candidates.tsv` (sharp 로 canvas 축소를 근사, **합성 노이즈 사진이라 JPEG 비율은 실제 사진과 다를 수 있음**):

| 픽스처 | 원본 | 긴 변 1280 JPEG q80 | 1600 JPEG q80 | 1600 WebP q80 | 결과 크기 |
|---|---|---|---|---|---|
| 휴대폰 가로 4032×3024 | 4,944 KB | 88 KB | 171 KB | 135 KB | 1600×1200 |
| 세로 3024×4032 | 4,504 KB | 86 KB | 169 KB | 115 KB | 1200×1600 |
| EXIF 회전(6) | 4,497 KB | 91 KB | 174 KB | 141 KB | **1200×1600**(회전 반영 필요) |
| 투명 PNG 1200² | 1,816 KB | 164 KB | 164 KB | 141 KB | JPEG 은 투명 → 배경색 합성 필요 |
| 작은 사진 800×600 | 124 KB | 122 KB | 122 KB | 131 KB | **확대·재압축 금지(원본 유지)** |
| WebP 2000×1500 | 945 KB | 154 KB | 288 KB | 305 KB | – |
| 애니메이션 GIF | 442 KB | (캔버스 변환 시 1프레임만 남음) | | | **원본 유지 필수** |

설계(승인 후 구현 제안):
1. 용도별 상한: 아바타 긴 변 512, 후기/공지/문의 1280, 센터 대표 1600, 센터 소개 1600, 알림톡 1280(수신 채널 상한 확인 필요). 파일 상한 10 MB(서버 설정과 동일)·클라이언트 사전 검사로 즉시 안내.
2. 원본 유지 조건: 이미 상한 이하(너비·용량 모두), GIF(애니메이션), 디코딩 실패, 변환 결과가 원본보다 큼.
3. EXIF: 캔버스 경유 시 브라우저가 방향 반영 후 메타데이터(GPS 포함) 제거 → 개인정보 측면 이득. `createImageBitmap(file, {imageOrientation:"from-image"})` 사용, iOS/Android WebView 실기기 검증 필요.
4. 포맷: 불투명 → JPEG q0.8(WebView 호환 최고), 투명 PNG → PNG 유지(또는 WebP). AVIF 제외.
5. MIME vs 확장자: 현재 확장자는 파일명에서 가져옴 → `file.type` 과 매직 바이트로 확장자를 결정하도록 변경(불일치 시 안내). HEIC 는 디코딩 불가 시 “지원하지 않는 형식 — JPEG/PNG 로 선택해 주세요” 사용자 메시지.
6. 업로드 `cacheControl`: UUID 경로라 `31536000` 가능(신규 업로드만, 기존 파일 불변).
7. 기존 Storage 파일 재압축·삭제는 **하지 않음**. 목록 썸네일은 별도(Supabase 변환 유료 / 썸네일 컬럼+SQL 필요) → 별도 승인.
8. 기능 플래그(기본 OFF) + 실기기(iOS WKWebView, Android WebView) QA 통과 후에만 켠다.

## 3. 이번 PR 에서 실제로 한 것(코드)과 하지 않은 것
- 한 것: 센터 사진 로드 실패 시 깨진 이미지 대신 기존 플레이스홀더로 대체(검색·종목 목록). 측정: 404 사진 → 깨진 `<img>` 1→0, 플레이스홀더 0→1 (`logs/images-fallback-{before,after}.json`).
- 시도 후 **되돌림**: 센터 상세 히어로/종목 첫 카드 `fetchpriority=high`+eager — 3회 중앙값 LCP 변화가 ±36ms 로 노이즈 범위라 “측정된 이득 없음”으로 판단해 제외(후보로만 남김).
- 하지 않은 것: 아이콘 교체, 신규 업로드 축소, `<img width/height>` 추가(CSS 가 이미 고정 크기라 CLS 이득 미측정), Storage/SQL/환경 변경.
