# G-1 카테고리 아이콘 PNG 최적화 후보 (2026-12-28)

> **상태: 후보만 제작. `public/icons/categories/*.png` 는 교체하지 않았다.** 화질 검증 결과를 보고 사용자가 승인하면 아래 "교체 절차"로 교체한다.
> 이번 PR 은 이미지 전송량 **개선 완료가 아니다**(후보 제작 + 측정). 적용 후 홈 전송량은 재측정 필요(NOT_MEASURED).

## 1. 대상과 실제 표시 크기

- 대상: `public/icons/categories/{ballet,boxing,golf,pilates,rhythm,skate,swim,tennis,yoga}.png` 9개, 모두 **160×160 RGBA**. 합계 **232,807 B(232.8 kB, 227.4 KiB)**. 홈은 이 중 tennis 를 제외한 8개(205,989 B)를 즉시 받는다.
- 표시: `categoryIcons.tsx` 가 `<svg viewBox=160><image href=png filter=ink>` 로 그린다(원형 clip r=72, `CATEGORY_OPTICS` 로 scale .96~1.16 / 이동 최대 10px). CSS 크기는 홈 52 / 58 / 68px(`.member-home .cat-icon`), 관리자·로그인 26~30px.

| 표시 CSS | DPR 1 | DPR 2 | DPR 3 | 원본 160px 대비 |
|---|---|---|---|---|
| 52px | 52 | 104 | 156 | 3x 에서 거의 1:1 |
| 58px | 58 | 116 | 174 | 3x 에서 약 1.09배 확대 |
| 68px(태블릿/데스크톱) | 68 | 136 | 204 | 3x 에서 약 1.28배 확대 |
| 26~30px(관리자/로그인) | 26~30 | 52~60 | 78~90 | 축소 |

- 결론: 160px 원본은 홈 아이콘에서 DPR 3 기준 **이미 필요한 해상도 이하**다. **해상도를 줄이는 방식은 후보에서 제외**하고 색 수/압축만 최적화한다(이전 보고서의 "표시 86px" 표기는 SVG viewBox 단위였고, 실제 CSS 폭은 위 표다).
- 현재 렌더 방식(중요): 앱은 PNG 의 색을 쓰지 않고 `feColorMatrix`(`-.283 R -.954 G -.096 B + 1.2`) 로 **"밝기→커버리지"만 뽑아 테마 잉크색(라이트 #0A2545 / 다크 #B8D0E5)으로 칠한다.** 따라서 화질 비교는 원시 화소뿐 아니라 **이 필터를 재현한 실제 렌더 결과**(라이트/다크 배경, 160/174/116/58px)로 했다. 원본에는 원 바깥(클립으로 안 보임)에 알파 잡음 화소 2,376개/파일이 있다.

## 2. 후보 (모두 파일명·확장자·크기·RGBA 유지 → 코드 변경 없이 교체 가능)

도구: `sharp`(Next.js 가 이미 의존, libvips/libimagequant) — **새 npm 의존성 없음**, oxipng/pngquant/ImageMagick 은 설치돼 있지 않아 사용하지 않음. 재현: `node docs/qa/fix-sprint-20261228/category-icons/tools/build_and_compare.mjs` (저장소 루트, 결정적 출력).

| 후보 | 9개 합계 | 절감 | 원시 화소 | 알파 | 렌더 ΔE76 max (라이트/다크, 3x) | 렌더 SSIM min | ΔE>5 화소 수(최대/아이콘) | 성격 |
|---|---|---|---|---|---|---|---|---|
| `lossless` | 219,165 B | −5.9% | **100% 동일** | 동일 | 0 / 0 | 1.0000 | 0 | 무손실(압축 재시도만) |
| `lossless-trim-corners` | 210,992 B | −9.4% | 보이는 영역 동일 | 반경 90px 밖 2,376px 투명화(클립으로 안 보임) | 0 / 0 | 1.0000 | 0 | 무손실에 준함(숨은 영역만 변경) |
| `palette-q100` | 138,016 B | −40.7% | RGB 최대 오차 8 | 동일 | 2.6 / 2.0 | 0.9998 | 0 | 육안 동일 |
| **`palette-q95` (권장)** | **70,058 B** | **−69.9%** | RGB 최대 오차 36(경계) | **동일(최대 오차 0)** | 6.0 / 4.9 | 0.9991 | 2 (라이트 3x) | 육안 구분 어려움 |
| `palette-q95-trim` | 63,292 B | −72.8% | 〃 | 숨은 영역만 변경 | 6.0 / 4.9 | 0.9991 | 2 | q95 + 모서리 투명화 |
| `palette-q90` (공격적) | 51,113 B | −78.0% | RGB 최대 오차 67 | 동일 | 6.4 / 4.9 | 0.9978 | 11 | 이전 보고서(52.9 kB)와 동일 계열, 경계 화소 변동 가장 큼 |

- 위 절감 기준은 B(바이트). 이전 보고서의 "232.8KB → 52.9KB"는 같은 단위(kB=1000B)이며 q90 계열(51.1 kB)과 일치한다.
- ΔE76 은 렌더 결과(필터 적용 후, 표면색 위)에서 Lanczos 로 174px(=58px@3x)까지 축소한 뒤 화소별로 계산. 58px@1x 에서는 후보 전부 ΔE max ≤ 3.4. ΔE 약 2.3 이 "나란히 놓고 봐야 구분되는" 수준, 6 이하의 소수(≤11) 화소는 가는 경계 1px 이다.
- 알파: 모든 후보에서 알파 채널 보존(최대 오차 0). 팔레트 PNG 도 RGBA(tRNS) 유지. 투명 영역/원 바깥 잡음도 동일.
- 전체 수치: `metrics.tsv`(아이콘×후보×라이트/다크×160/174/116/58px), `summary.json`.

## 3. Before/After 비교 이미지 (`compare/`)

- `sheet-palette-q95.jpg` (권장), `sheet-palette-q90.jpg`(공격적), `sheet-palette-q100.jpg`: 9개 전체. 열 = 원본(체커보드) / 후보 / 원시 차이×8 / 라이트 렌더(3x) 원본·후보 / 다크 렌더 원본·후보 / 렌더 차이×16.
- `zoom-palette-q95-pilates.jpg`, `zoom-palette-q90-ballet.jpg`, `zoom-palette-q100-skate.jpg`: 가장 차이가 큰 아이콘의 최대 차이 영역 8배 확대(nearest).
- 육안 검토 결과(작성자): 경계선·작은 디테일(테니스 라켓 그물, 복싱 장갑 라인, 리듬 리본 그라데이션) 형태 유지, 다크 배경에서 후광/색 번짐 없음, 차이 히트맵은 내부 그라데이션의 1~2단계 밴딩과 경계 1px 수준. **디자이너/실기기 Retina 육안 확인은 NOT_TESTED**.

## 4. 한계 / NOT_TESTED

- 실제 브라우저(Chrome/Safari)·iOS/Android WebView 에서의 렌더 비교, 실기기 Retina 육안 확인: **NOT_TESTED**(SVG 필터 재현은 계산 시뮬레이션이며 브라우저의 색공간/보간과 1:1 동일하지 않을 수 있음).
- `palette-q90` 은 경계 화소 변동이 가장 커서 권장하지 않는다. 승인 전에는 `palette-q95` 이하로만 검토.
- 전송량 개선 효과(홈 8개 205,989 B → q95 62,656 B, −143 kB 계산값)는 **적용 후 재측정 필요**. HTTP 캐시·재방문 효과는 NOT_MEASURED.
- 파일명이 고정이라 교체 후 CDN/브라우저 캐시에 이전 파일이 남을 수 있다(`/icons/*` 는 `max-age=0`, 재검증 요청이므로 곧 갱신).
- WebP 변환은 경로 변경이 필요해 이번 후보에서 제외(이전 측정: lossless 150 kB / q90 43.8 kB, `perf/images-20261224` 의 `IMAGE_COMPARISON.md`).

## 5. 교체 절차 (승인 후, 코드 변경 없음)

```bash
# 저장소 루트. 후보 → 실제 경로 (권장 후보: palette-q95)
cp docs/qa/fix-sprint-20261228/category-icons/candidates/palette-q95/*.png public/icons/categories/
git diff --stat -- public/icons/categories      # 9개 변경 확인
npm run build                                    # 빌드 통과 확인
# 검증: 홈/관리자 종목관리/로그인 화면을 라이트·다크·Retina 에서 육안 확인 후 PR
```

## 6. 롤백

```bash
git checkout origin/main -- public/icons/categories      # 교체 PR 이 병합되기 전
git revert <교체 커밋 SHA>                               # 병합 후
```
원본은 git 이력(커밋 `cdf2acbf` 이전부터)에 그대로 있으며 이번 PR 은 원본을 건드리지 않는다.
