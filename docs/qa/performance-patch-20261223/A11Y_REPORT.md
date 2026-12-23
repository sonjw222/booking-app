# 접근성 및 UI 디테일 (Phase 2 F) — `a11y/main-landmark-20261224`

측정: 운영 빌드(mock Supabase URL) + Playwright 목 하네스(`experiments/support.ts`). 실기기·스크린리더(VoiceOver/TalkBack)는 **NOT_MEASURED**. 운영 접속 없음.

## 1. `<main>` landmark
- 스크립트: `experiments/landmarks.perf.ts` (80개 라우트 전수, 412px, 역할별 목 세션). CSV: `A11Y_LANDMARK_AUDIT_before.csv` / `_after.csv`.
- 변경 전: `main` 1개 = 44, 0개 = 36. 변경 후: 1개 = 70, 0개 = 10. **중복/중첩 main 0건**(role=main 0건).
- 방법: 각 페이지 루트 `<div className="app-shell ...">` → `<main className="app-shell ...">`(클래스 동일, 래퍼 추가 없음, 28개 page.tsx). 로딩/오류 상태 return 도 동일 루트라 항상 main 1개. `app/manager`·`app/admin` 은 layout 이 이미 `<main>`, category/class-detail 은 내부에 이미 main 이 있어 변경 안 함(중첩 방지).
- CSS 영향: globals.css/workspace.css 에 `div.app-shell`·태그 의존 선택자·`> div:first-child` 루트 패턴 없음(grep). `main` UA 스타일은 `display:block` 뿐이라 동일.
- 시각 회귀: 12개 화면 × (412x823 / 1280x800) × (라이트/다크) = 48쌍 before/after (`screenshots/a11y/`), 바이트 동일 44쌍. 차이 4쌍은 `/purchases` 의 목 데이터 타임스탬프(02:45 vs 02:40)뿐(육안 확인). 레이아웃 이동·safe area·스크롤 구조 변화 없음.
- 모달 포커스 복귀: `ConfirmDialog`·`SheetOverlay` 가 이미 트리거 포커스 복원·Tab 트랩·Esc 구현(코드 확인). main 변경과 무관해 수정 없음.
- **BLOCKED(다른 PR 소유, 미수정)** — 여전히 main 0개 10개 라우트: `/login`(#311), `/products`(#263), `/legal`, `/legal/{terms,privacy,business,refund}`(#254 범위 app/legal/**), `/legal/notices/nicepay-20261030`, `/login/{kakao,naver}-callback`(리다이렉트 전용, 본문 없음). 해당 PR 병합 후 같은 방식(div→main)으로 후속 처리 권장.

## 2. 수정한 결함 (시각 변화 없음, aria-label 추가만)
| 위치 | 내용 |
|---|---|
| app/reset-password/page.tsx | 이메일 입력 aria-label |
| app/reset-password/confirm/page.tsx | 새 비밀번호·확인 입력 aria-label |
| app/manager/holidays/page.tsx | 휴무 사유 입력 |
| app/admin/categories/page.tsx | 종목 이름 입력 |
| app/admin/centers/page.tsx | 센터 검색·반려 사유 입력 |
(placeholder 만 있던 입력. 접근 이름의 안정성 개선.)

## 3. 발견만 하고 수정하지 않은 목록 (우선순위순)
스캔: `experiments/a11yscan.perf.ts` (360px, 80 라우트).
1. **P2 터치 타겟 <44px** (시각 변경 필요 → 미수정): `.mypage-cal-cell`(캘린더 셀, 62건), `.manager-home-link`(31), 텍스트 링크 `a`(41, 주로 약관/푸터 링크), `.switch`(토글, 16), `.rte-btn`/`.rte-color`(편집기 툴바, 22), `.btn-link`, `.cal-nav-btn`. 디자인 승인 후 `min-height`/히트 영역 확장(::before) 권장.
2. **P3 라벨 없는 입력**: `/manager/settings` 의 `.set-num`(11)·`.set-time`(6)은 주변 텍스트만 있고 label 연결 없음(문장 중간 입력이라 문구 설계 필요), `/mypage/register-center` 4개, `/admin/settlement` 2개, `/manager/members` select 1, `/manager/progress` 대분류 입력 — 주변 라벨 구조 확인 후 처리. `.app-date-native-proxy` 9건은 aria-hidden 프록시(문제 아님).
3. **P3** `/manager/center-info` leaflet 마커 img 이름 없음(외부 라이브러리 생성).
4. 가로 넘침: 360px 에서 **0건**. 텍스트 잘림은 자동 측정 불가 → NOT_MEASURED.
5. 이름 없는 버튼/링크: leaflet 마커 1건 외 **0건**(아이콘 전용 버튼은 이미 aria-label 보유). 모달/바텀시트 닫기 버튼은 `aria-label="닫기"` 확인.
6. focus-visible: globals.css 에 50개 규칙 존재. 개별 컨트롤 누락 여부는 키보드 순회 수동 QA 필요 → NOT_MEASURED.
- axe-core: 의존성 아님, 미사용(package.json 무변경).

## 4. 게이트
tsc 0 error · lint 신규 0 error(기존 101 baseline) · vitest 311 files/3562 passed · `npm run build` 성공 · e2e(Docker/공유 DB 필요분) NOT RUN → CI 의존.
