# G-2 이미지 전송량 개선 설계·후보 (2026-12-28)

> **이 문서는 설계 + 조사 + 미연결 후보 코드다. 이미지 전송량은 이번 PR 로 줄지 않는다(앱 동작 변경 없음).**
> 기준: `origin/main` `cdf2acbf`. 운영 Storage 변경·삭제 없음, 운영 SQL 은 SELECT 집계만 실행.

## 0. 전제 (오해 방지)

- 이전 측정의 "검색 화면 mock 원본 17.9 MB vs 경량 0.5 MB"(`perf/images-20261224` #331 의 `IMAGE_SURVEY.md`)는 **합성(mock) 픽스처**(4~5 MB 휴대폰급 JPEG 4장 vs 124 KB 800x600 JPEG)로 Playwright 에서 서빙해 잰 값이다. **실제 앱 파일 용량 실측이 아니며, 이미 구현한 최적화 성과도 아니다.** 해당 PR 의 코드는 이미지 전송량을 줄이지 않는다(실패 시 placeholder 만 추가).
- 이 문서의 절감 수치는 모두 "계산식 + 입력 가정"이고, 실제 사용자 사진 분포로 검증되지 않았다.

## 1. 운영 읽기 전용 메타데이터 조사

방법: 메인 체크아웃에서 Supabase CLI(`supabase db query --linked`, Management API 경유). `storage.objects`/`storage.buckets`/`centers`/`profiles` 에 대한 **SELECT 집계만** 실행(경로·파일명·소유자·URL·이메일 조회·기록 없음). `begin read only; ...; rollback;` 다중 문장은 API 가 마지막 문장 결과만 돌려줘(빈 결과) 각 조회를 **단일 SELECT 문**으로 실행했다(쓰기 문장 없음). 이 체크아웃은 `supabase/.temp/project-ref` 가 없어 `--linked` 만으로는 `LegacyProjectNotLinkedError` 가 났고, 링크 파일(`linked-project.json`)의 ref 를 `--project-ref` 로 넘겨 실행했다(링크 설정 변경 없음, ref 는 문서에 기록하지 않음).

| 조회 | 결과 |
|---|---|
| `storage.objects` 버킷별 | **`business-licenses` 1개(3.5 MB)만 존재. `avatars` 0개, `alimtalk-images` 0개** (조회 역할은 RLS 우회 권한이라 정책 때문에 가려진 것이 아님) |
| 버킷 설정 | 3개 버킷 모두 `file_size_limit = NULL`; `avatars`/`alimtalk-images` MIME `image/*`, `business-licenses` `image/*,application/pdf` |
| `centers` | 10행, `photo_url` 있는 센터 **0** (외부 URL 0) |
| `profiles` | 29행, `avatar_url` 값 있는 행 **1** (버킷 객체는 0개 → 레거시/외부 값이거나 객체가 없음) |

해석과 한계:
- **크기 분포(p50/p75/p95/max), MIME 분포, 업로드 연도 분포는 산출할 수 없었다 → NOT_MEASURED.** 조회한 DB 에 이미지 객체가 사실상 없다. 이 DB 가 실제 운영 데이터(센터 사진·아바타가 쌓인 상태)와 같은 프로젝트인지는 **확인되지 않았다(불확실)**. 운영에 사진이 이미 있다면 사용자가 지정한 운영 읽기 전용 접속으로 §6 의 SQL 을 다시 실행해야 한다.
- **발견(별도 확인 필요)**: 조회한 DB 의 버킷 `file_size_limit` 이 NULL 이다. 저장소의 `fix_storage_bucket_size_limits_20261008.sql`(avatars/alimtalk-images 10 MB, business-licenses 20 MB)은 **이 DB 에 적용되지 않은 상태**로 보인다. 적용 여부는 운영 변경이므로 이번에 하지 않았다(승인 필요 항목, TODO 후보).
- 따라서 §5 의 절감은 표(mock/합성 분포)와 공식 입력 가정 기반 계산식으로만 제시한다.

## 2. 앱의 이미지 표시 크기·로딩 현황 (코드 조사, main `cdf2acbf`)

`next/image` 사용 0곳. 모든 사진은 `<img>` + Supabase Storage public URL(원본, 변환 파라미터 없음).

| 화면 | 요소 | CSS 표시 크기 | 로딩 속성 |
|---|---|---|---|
| 검색 센터 카드 | `.search-center-photo` | 58x58 (cover) | `loading=lazy decoding=async` |
| 종목별 센터 카드 | `.cat-center-photo` | 카드 폭 x 고정 높이 | lazy + async |
| 센터 상세 히어로 | `ZoomableImage .center-hero-photo` | 100% x 310px | ZoomableImage 기본(아래) |
| 센터 상세 소개 이미지 | `.center-intro-img` | 폭 100%, 높이 auto | 〃 |
| 후기/공지/문의 썸네일 | `<img>`/`ZoomableImage` | 88 / 72 / 56px | lazy + async |
| 프로필 | `.profile-avatar-img` / `.avatar-edit-img` | 44 / 88px 원형 | lazy + async |
| 이미지 뷰어(확대) | `ImageViewer` | 전체 화면 | 썸네일과 **같은 URL**(별도 고화질 URL 없음) |

- 목록 이미지 lazy loading: **이미 적용됨**(위 `loading="lazy"` 다수). 추가 작업 불필요.
- 센터 상세 히어로는 LCP 후보이나 lazy. `fetchpriority=high` + eager 를 #331 작업에서 시도했고 3회 중앙값 LCP 변화가 ±36ms(노이즈 범위)라 **측정된 이득 없음**으로 채택하지 않았다. 재시도하려면 실제 센터 사진(원본 용량) 기준으로 다시 측정해야 한다 → 현재 NOT_MEASURED.
- 가장 큰 격차는 **표시 58px 에 원본 해상도(휴대폰 사진 4032x3024 급)를 받는 목록 썸네일**이다(mock 기준 검색 "요가": 4장 17,958 KB). 실제 사진이 이미 작다면 격차도 작다(§1: 운영 분포 NOT_MEASURED).
- 업로드 경로(7개 함수: 프로필/센터/후기/공지/문의/알림톡/사업자등록증)는 모두 `file` 원본을 그대로 업로드한다. 클라이언트 리사이즈·용량 검사·MIME/확장자 검증 없음(확장자는 파일명 문자열에서 추출). `cacheControl` 미지정(Supabase 기본 3600초).

## 3. 후보 비교

| # | 후보 | 효과 | 위험/비용 | 판단 |
|---|---|---|---|---|
| A | Supabase Storage Image Transformation(`?width=`/render 엔드포인트) | 표시 크기별 즉시 축소, 기존 원본 유지 | **요금제/기능 가용성 확인 필요**(조직 플랜에 따라 add-on/별도 과금 가능, 이번에 **확인·활성화·변경하지 않음** → NOT_VERIFIED). 변환 건수 과금 가능 | 보류. 가격·플랜 확인 후 결정 |
| B | **신규 업로드 클라이언트 리사이즈**(canvas, 긴 변 상한) | 저장량·egress·다운로드 모두 감소, 서버 변경 없음 | HEIC 디코드 가능 여부, EXIF 방향, 알파, 실기기 검증 필요 | **후보 코드 제공(§4)**, 플래그 OFF |
| C | 형식 WebP | 같은 화질에서 JPEG 대비 약 15~25% 추가 감소(합성 사진은 −21%/−32%, 실사진 비율 다를 수 있음) | iOS 14+/Android WebView 는 지원이나 앱 WebView 실기기 NOT_TESTED, Safari 인코딩(`toBlob('image/webp')`)은 미지원 | 1차 후보에서 제외, JPEG(호환 최고) 우선. 투명 PNG 만 PNG 유지 |
| D | 목록용 썸네일 별도 저장(컬럼+SQL, 업로드 시 2벌 생성) | 목록 58px 에 수 KB | **DB 스키마·마이그레이션 필요**(별도 승인), 기존 데이터 백필 필요 | 장기 후보. 이번엔 설계만 |
| E | LCP 이미지 우선 로딩(`fetchpriority`) | 히어로 LCP 이론상 개선 | #331 mock 측정 이득 없음 | 실제 사진으로 재측정 전엔 보류 |
| F | 목록 lazy loading | – | – | **이미 적용됨** |
| G | 업로드 `cacheControl` 장기화 | 재방문 egress/304 감소 | UUID 경로(`upsert:false`)에만 안전. `upsert:true` 경로는 덮어쓰기 때문에 부적합 | 후보(신규 업로드만) |
| H | 버킷 `file_size_limit` 적용(기존 SQL) | 비정상 대용량 업로드 차단 | **운영 SQL** → 별도 승인 | §1 발견 참고 |

## 4. 후보 코드 — 업로드 전 리사이즈 유틸 (기본 OFF, 미연결)

- 파일: `lib/imageResize.ts`, 테스트 `tests/unit/imageResize.test.ts`(13개). **어떤 업로드 함수/화면에도 연결하지 않았다** → 운영 동작 변경 0. 플래그 `NEXT_PUBLIC_IMAGE_UPLOAD_RESIZE=true`(기본 미설정)일 때만 동작하도록 설계. 환경변수는 변경하지 않았다.
- 정책(순수 함수 `planImageResize`로 테스트됨):
  - 용도별 긴 변 상한: 아바타 512 / 후기·공지·문의·알림톡 1280 / 센터 대표·소개 1600. 갤러리처럼 고화질이 필요한 화면은 **프리셋을 만들지 않음 = 원본 유지**.
  - 확대 금지, 이미 상한 이하이며 300 KB 이하면 재인코딩하지 않음(원본 유지).
  - 불투명 → JPEG q0.82(투명→흰 배경), **PNG 는 PNG 유지(알파 보존)**.
  - GIF(애니메이션)·SVG·비이미지 → 원본 유지. 디코드 실패(HEIC 미지원 브라우저 등)·인코드 실패·결과가 원본보다 큼 → **원본 유지**(실패해도 기존 업로드와 동일).
  - EXIF 방향: `createImageBitmap(file, { imageOrientation: "from-image" })` 로 방향을 반영한 크기로 계산하고 캔버스 출력에는 메타데이터(GPS 포함)가 남지 않음(개인정보 이득). Safari 구버전 옵션 차이는 **NOT_TESTED**.
  - 확장자: 결과 MIME 으로 결정(현재는 원본 파일명 확장자라 MIME 과 불일치 가능).
- 단위 테스트가 검증한 것: 크기 계산(가로/세로), 작은 사진 유지, 재압축 전용, PNG 유지, GIF/SVG/비이미지 유지, 플래그 OFF 시 원본 객체 그대로, 실패 시 원본 유지, 결과가 더 크면 원본 유지. **실제 canvas/브라우저/HEIC 동작은 테스트하지 않았다(NOT_TESTED)**.
- 활성화 전 필요 검증(미수행): iOS WKWebView/Android WebView 실기기에서 HEIC·EXIF 회전·대용량(10 MB 근처)·투명 PNG·메모리 한계(디코드 12MP 이상), 갤러리/뷰어 화질 요구 화면 확정, 업로드 실패 UX 문구, 서버 `file_size_limit` 적용.

### 연결 예시(적용하지 않음)
```ts
// lib/center.ts uploadCenterPhoto — 승인 후에만:
const { file: out } = await resizeImageForUpload(file, "centerPhoto", browserImageResizeDeps);
// 이후 out 을 upload(...) 에 사용, ext 는 out.type 으로 결정
```

## 5. 합성 사진 기준 절감 (MEASURED(합성), 실제 사진 분포 NOT_MEASURED)

#331 의 `upload-resize-candidates.tsv`(sharp, 합성 노이즈 사진이라 JPEG 압축비는 실사진과 다를 수 있음):

| 입력 | 원본 | 긴 변 1280 JPEG q80 | 1600 JPEG q80 | 비고 |
|---|---|---|---|---|
| 휴대폰 가로 4032x3024 | 4,944 KB | 88 KB | 171 KB | 결과 1600x1200 |
| 세로 3024x4032 | 4,504 KB | 86 KB | 169 KB | 〃 |
| 투명 PNG 1200² | 1,816 KB | – | – | PNG 유지(JPEG 시 알파 상실) |
| 작은 사진 800x600 | 124 KB | 122 KB | 122 KB | 재인코딩 금지(원본 유지) |

절감 계산식(실제 분포 확보 후 대입):
```
신규 업로드 1건당 저장 절감  = size_orig − size_resized
조회당 egress 절감(목록)       = Σ(화면당 이미지 수 × (size_orig − size_resized))
월 egress 절감 = Σ_이미지 (월 조회수 × (size_orig − size_resized)),  월 비용 절감 = 월 egress 절감(GB) × 단가
```
- 이미 올라간 기존 객체는 **재압축하지 않으므로 기존 사진의 egress 는 그대로**(B 는 신규 업로드에만 효과). 기존 사진까지 줄이려면 A(변환) 또는 D(썸네일 백필)가 필요하다.
- Supabase egress/Storage 단가: 최신 공식 가격을 이번에 확인하지 않았다 → **비용 변화 금액 NOT_MEASURED**. 변환 기능(A)은 사용 시 별도 비용 가능성이 있어 **사용하지 않았다**.

## 6. 운영 분포 재조사용 SQL (SELECT 집계만, 경로·소유자 미조회)

```sql
select bucket_id, count(*) n,
  percentile_disc(0.5)  within group (order by (metadata->>'size')::bigint) p50,
  percentile_disc(0.75) within group (order by (metadata->>'size')::bigint) p75,
  percentile_disc(0.95) within group (order by (metadata->>'size')::bigint) p95,
  max((metadata->>'size')::bigint) max_b,
  count(*) filter (where (metadata->>'size')::bigint > 1048576) gt_1mb
from storage.objects group by bucket_id;
-- MIME 분포: group by bucket_id, metadata->>'mimetype'
-- 연도 분포: group by bucket_id, extract(year from created_at)
```

## 7. 승인 필요 / 다음 단계

1. 운영 데이터가 있는 프로젝트에서 §6 읽기 전용 집계 재실행(사진 분포 확보) → §5 계산식에 대입.
2. `file_size_limit` 미적용 확인 후 `fix_storage_bucket_size_limits_20261008.sql` 적용 여부 결정(운영 SQL, 승인 필요).
3. Supabase 플랜/변환 기능·가격 확인(활성화 금지 상태 유지) → A vs B+D 결정.
4. B 활성화 전 실기기 QA(HEIC/EXIF/알파/대용량/메모리).
5. 센터 사진이 실제로 쌓인 뒤 히어로 `fetchpriority` 재측정.

## 8. NOT_MEASURED / NOT_TESTED / BLOCKED

- 운영 이미지 크기·MIME·연도 분포: NOT_MEASURED(조회 DB 에 객체 없음, 운영 동일성 불확실).
- Supabase 변환 기능 가용성/가격, egress 단가, 비용 변화 금액: NOT_MEASURED.
- 실기기(iOS/Android WebView) HEIC·EXIF·메모리, canvas 실제 인코딩: NOT_TESTED.
- WebP/AVIF 앱 WebView 호환, `fetchpriority` 실사진 LCP 효과: NOT_MEASURED.
