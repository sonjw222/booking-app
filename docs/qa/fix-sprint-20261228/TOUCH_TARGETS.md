# G-4 터치 영역 44px 보강 (2026-12-28)

범위: 모바일 390x844(DPR 1), 목 Supabase 하네스(`docs/qa/performance-patch-20261223/experiments/support.ts` 재사용). 실제 서버·운영 DB 접속 없음.
측정 스크립트: `docs/qa/fix-sprint-20261228/experiments/touch.perf.ts` (읽기 전용).
실행: production 빌드(mock env) 후 `PERF_PORT=<port> TOUCH_OUT=<dir> TOUCH_SCHEME=light|dark npx playwright test -c docs/qa/fix-sprint-20261228/experiments/playwright.perf.config.ts touch`

## 방법
- **유효 hit area** = 요소 주변 ±30px 를 2px 격자로 `document.elementFromPoint` 샘플링해, 자신/자손이 히트되는 점들의 외접 박스. `::before/::after` 확장도 반영된다.
- **이웃 가로채기 검사(겹침)** = 요소 자신의 시각 박스 중 자신이 히트되는 비율(`cov`)을 전/후 비교. 한 요소의 확장이 이웃의 박스를 덮으면 이웃의 `cov` 가 떨어진다 → 전 화면·전 요소에서 `cov` 하락 0건.
- **레이아웃 불변** = 전/후 모든 측정 요소의 `x,y,w,h` 와 `documentElement.scrollHeight` 비교(이동 0, 문서 높이 변화 0), 전체 페이지 스크린샷 픽셀 diff(라이트/다크 19화면).
- 측정은 첫 화면(뷰포트 내)에 보이는 요소만 대상. 스크롤 아래·시트/모달 안 요소는 NOT_MEASURED.

## 구현
`app/globals.css` 의 "터치 영역 보강 (G-4)" 블록 하나(파일 끝 근처, `purchaseSheetRoleSplit` 계약 테스트가 파일 끝 블록을 가정하므로 그 앞에 배치). 대상 요소에 `position: relative` + 투명 `::after { position:absolute; inset:… }` 만 추가. 크기·색·간격·테두리·폰트 변경 없음. `inset` 은 padding box 기준이라 border 가 있는 요소는 border 폭만큼 더 확장.

| 클래스 | 화면 | 시각 크기(전) | hit(후) | 확장 |
|---|---|---|---|---|
| `.segmented-tabs button` | 예약(오전/오후/전체), 내 예약 탭, 매니저 설정 | 높이 40 | 44 | inset -2px 0 |
| `.center-tab` | 센터 상세(정보/수업/후기) | 높이 42 | 44 | -2px 0 |
| `.reservation-top-tabs a` | 예약, 내 예약 상단 링크 | 폭 40 | 48 | 0 -4px |
| `.mypage-cal-head button` | 마이 캘린더 월 이동 | 32x32 | 44x44 | -7px |
| `.cal-nav-btn` | 예약 달력 월 이동 | 40x44 | 46x44 | 0 -3px |
| `.switch` | 알림 설정, 체크아웃 자동예약, 관리자 설정 | 높이 26 | 44 | -9px 0 (관리자 30px 스위치는 -7px 0) |
| `.profile-edit` | 마이 "프로필 수정 ›" | 높이 16 | 44 | -16px -4px -12px |
| `.noti-head a` | 알림함 "설정" | 31x40 | 45x44 | -2px -7px |
| `.cal-export-btn:not(.side)` | 마이 캘린더 "내 캘린더에 추가" | 높이 28 | 44 | -9px 0 |

영향 화면(grep): 위 클래스 사용처 — `app/reservation`, `app/my-reservations`, `app/center/[id]`, `app/mypage`(+calendar), `app/profiles`(`.profile-edit`), `app/notifications`, `app/settings/notifications`, `app/checkout`, `app/manager/{classes,settings,class-revenue}`, `app/admin/{banners,subscription-plans}`, `components/ExpiryOptionField`. 관리자/매니저 화면은 일부(`/manager/classes`, `/manager/class-revenue`)만 후 측정했고 레이아웃 전/후 비교는 하지 않았다(전 데이터 없음, 후 측정에서 `.cal-nav-btn` 46x40 확인, 이웃 침범 없음).

## 결과 (뷰포트 내 요소, 미달 = hit 가로 또는 세로 < 44)
| 화면 | 미달 전 | 미달 후 | 비고 |
|---|---|---|---|
| `/` 홈 | 0 | 0 | PERF-010 에서 이미 44px 확보 |
| `/search` | 1 | 1 | sr-only 라벨(비대화형, 0x0) |
| `/reservation` | 7 | 0 | 오전/오후/전체/`내 예약` 링크/월 이동 |
| `/mypage` | 1 | 0 | 프로필 수정 |
| `/mypage/calendar` | 34 | 31 | 월 이동 2 + 내보내기 1 해결, 날짜 셀 31 잔존(아래) |
| `/center/c-near` | 3 | 0 | 탭 3 |
| `/category/요가` | 1 | 1 | sr-only 라벨 |
| `/my-reservations` | 4 | 0 | 탭 3 + 링크 |
| `/notifications` | 1 | 0 | 설정 링크 |
| `/cart`, `/checkout`, `/settings/theme`, `/legal` | 0 | 0 | |
| `/mypage/info` | 2 | 1 | 스위치 해결, `ghost-btn` 1은 측정 한계(하단 고정 내비가 박스 일부를 덮어 cov 0.28; 실제 높이 51px) |
| `/settings/notifications` | 5 | 0 | 스위치 5 |
| `/login` | 1 | 1 | 15px 체크박스(라벨로 감싸진 경우 라벨이 히트 대상 — 미확인, 후속) |
| `/purchases` | 2 | 2 | 0x0 네이티브 date proxy(비대화형) |
| `/manager` | 11 | 11 | 후순위(아래) |
| `/admin` | 1 | 1 | 후순위 |
| **합계(라이트)** | **74** | **49** | 다크 동일 74 → 49 |

해결 25건. 레이아웃: 이동 0건, 문서 높이 변화 0, 전/후 스크린샷 픽셀 diff 0 (`/purchases` 는 목 타임스탬프 텍스트 영역(172..264x266..280)만 달라짐 — 코드 변경과 무관, 실행마다 값이 변함). 이웃 침범(cov 하락) 0건. 라이트/다크 모두 동일 결과.

## 미해결 / 의도적 보류
1. **마이 캘린더 날짜 셀 31개 (44x42)**: 셀이 격자로 맞닿아 있어 확장하면 이웃 셀과 겹친다. 높이를 44로 키우면 행 6개 × 2px 의 레이아웃 변화가 생겨 "레이아웃 불변" 원칙에 어긋난다. 겹침 없이 확보할 수 없으므로 현 상태(44 폭 x 42 높이, 갭 없는 격자) 유지로 기록. 디자인 승인이 있으면 `.mypage-cal-cell{min-height:44px}` 로 해결 가능(+12px).
2. **매니저/관리자(후순위)**: `.period-chip`(32px), `.center-chip`(40px) 는 `overflow-x:auto` 컨테이너 안이라 `::after` 가 세로로 잘리거나 스크롤 영역을 늘린다 → 칩 자체 `min-height`/padding 변경(시각 변경)이 필요해 보류. `.manager-home-link`/`.manager-member-link`/`.mgr-mode-switch`(40x40, 98x40)는 `::after -3px` 를 시도했으나 측정상 hit 가 변하지 않아(원인 미확인, 다른 규칙이 덮는 것으로 추정) 변경에서 제외. `class-count.clickable`(26px), `.app-back-btn`(40x44) 등도 목록으로만 남긴다.
3. 로그인 체크박스 16px, `<select>` 18px 높이(매니저 수업 화면) — 후속.
4. 비교 불가: `/manager/classes`, `/manager/class-revenue` 는 "전" 측정이 없다(스크립트에 후에 추가).
5. 제외 파일: `lib/authAccount.ts`, 인증 PR(#311/#317/#318/#323)·NICEPAY(#254/#260/#263)의 변경 파일과 겹치지 않음을 `gh pr diff --name-only` 로 확인(`app/globals.css` 는 해당 PR 어디에도 없음). 변경 파일은 `app/globals.css`, 신규 테스트/문서/측정 스크립트뿐.

## 검증
- `tsc --noEmit` 통과, `npm run lint` 신규 오류 0(기존 101 baseline), 전체 vitest 3646 통과/10 skip, production build 성공.
- 신규 CSS 계약 테스트 `tests/unit/touchTargetContract.test.ts`(11건): 블록이 시각 속성(width/height/padding/margin/background/border)·`!important` 를 쓰지 않고, 각 요소의 (시각 크기 + inset) 이 44px 이상임을 정적으로 검증. 기존 테스트 변경 없음.
- 실기기 터치 정확도(엄지 오터치율, iOS/Android 실기기), 스크린리더·접근성 포커스 영역 겹침: **NOT_TESTED**. 가로 모드·태블릿·데스크톱 폭: NOT_MEASURED.
- 대표색·테마: CSS 에 색 선언이 없고 픽셀 diff 0 이므로 기존 색 유지(라이트/다크 스크린샷 비교 기준). 카드결제/계좌이체 숨김 상태: 코드 변경 없음.
- 공개 저장소 점검: 본 문서/스크립트에 개인정보·로컬 절대 경로 없음(경로는 저장소 상대).

## 2027-01-02 재검증 — 동일 조건 전/후 비교 (Controlled Production Integration Sprint E)
**정정**: 직전 기록("미달 61건, 기존과 동일")은 *후* 측정값만 기존 문서의 후 값(49+12)과 비교한 것이었고, 같은 조건의 *전* 측정이 없어 "개선이 없다"는 오해를 줄 수 있었다. 아래가 같은 하네스·경로·viewport·fixture·빌드 방식의 전/후 비교다.
- 방법: 같은 HEAD 에서 `app/globals.css` 만 `origin/main` 버전(전) ↔ PR 버전(후)으로 바꿔 production build(mock env) 후 `touch.perf.ts` 실행. 모바일 390x844 DPR1, 21개 화면, 라이트/다크.
- 결과(라이트=다크):
| 항목 | 전 | 후 |
|---|---|---|
| 측정 요소 | 393 | 393 |
| hit < 44 (측정 가능 요소) | **89** | **61** |
| 해결 | — | 28 (셀렉터별: 일반 button 9, 일반 a 3, switch 6, center-tab 3, cal-nav-btn 2, cal-export-btn 2, on 상태 button 2, profile-edit 1) |
| 신규 미달(회귀) | — | 0 |
| 이웃 침범(cov 하락 > 0.02) | — | 0 |
| 요소 위치/크기 이동 | — | 0 |
| 스크린샷 | — | 21장 중 20장 바이트 동일, `/purchases` 1장만 차이(목 타임스탬프 텍스트, 코드 무관 — 기존 문서와 동일) |
- 남은 61건: 마이 캘린더 날짜 셀 31, 매니저/관리자 후순위 29(매니저 11, 수업 6, 수업 매출 6, 관리자 1 외), sr-only 라벨·0x0 네이티브 date proxy 등 비대화형. 의도적 보류(시각 변경 필요).
- 결론: **실측 개선 있음(89→61, 28건 해결, 회귀 0)**. 병합 보류 사유(개선 없음)에는 해당하지 않는다.
- NOT_MEASURED: 모달·바텀시트 내부 요소(스크립트가 첫 화면만 측정), 태블릿·데스크톱 폭(하네스가 모바일 고정), 실기기 터치. 이 항목은 Preview/실기기 확인이 필요하며, CSS 변경이 `::after` 투명 확장뿐이고 `position: relative` 를 추가하는 것이라 모달 안에서 같은 클래스가 쓰일 때 스택/클리핑 영향은 코드 검토로만 확인(`overflow:hidden` 컨테이너 안에서는 확장이 잘려 효과만 줄어들 뿐 레이아웃에는 영향 없음).
- 앱 CSS PR 이므로 병합하면 운영 자동 배포가 일어난다 → 승인 전 Draft 유지.
