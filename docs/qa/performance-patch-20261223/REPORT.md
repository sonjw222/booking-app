# 성능 패치 Phase 2 — 1차 작업 묶음 결과 (Draft)

기준: origin/main(작업 시작 `9753c6c9`, 종료 시 확인 `818455dd`), mock Supabase + production 빌드(Playwright Chromium 390×844, CPU 4×, 9Mbps/70ms). 실기기·실DB·INP 는 **NOT MEASURED**. 운영 SQL/데이터/Storage/env 변경 없음.

## Batch 상태
| Batch | 상태 | 요약 |
|---|---|---|
| Step 0 (#315 정리) | 완료 | main 병합(CHANGELOG 충돌 양쪽 유지), Vercel 타입 오류 수정. 이후 CI 재확인은 PR 에서 확인 필요 |
| 2A 워터폴 | 완료(일부) | `WATERFALL.md`. 프로파일러·번들 분석·추가 fixture·HTTP캐시 재방문은 **미수행(NOT MEASURED)** |
| 2B 중복 요청 | **BLOCKED** | `lib/authAccount.ts` 인증 Sprint 소유 — 소유 경계 확인 전 코드 미수정. 원인·프로토타입 패치·전후 수치만 제출 |
| 2C 이미지 | 미수행 | 이번 묶음 범위에서 시작하지 못함 |
| 2D 선택적 prefetch A/B | 완료(측정) | **채택 안 함**(아래) |
| 2E 재진입 정책 | 미수행(설계 전) | 민감 데이터 캐시 없음 |
| 2F JS/CSS | 미수행 | 2A 번들 분석 근거 없음 |
| 2G CLS | 부분 완료 | 홈 종목 헤더 CLS 수정 Draft PR. `<main>` 랜드마크·a11y 는 미수행 |

## 2B 증거 (코드 미적용)
- `logs/attribution-dev-before.json` vs `attribution-dev-prototype-after.json`: 비로그인 홈 `my_account_id` 6→1, 회원 홈·검색·예약·관리자 2→1. `nicepay_review_access`(3), `is_platform_admin`(2), `/reservation` `auth/v1/user`(2)는 프로토타입으로 안 줄어 별도 in-flight 공유 설계 필요.
- PERF-002 가설(INITIAL_SESSION 이 계정 id 캐시를 비워 in-flight 공유가 깨짐)은 **브라우저 타임라인에서만 재현**됐고 Node vitest 재현은 실패(1 RPC) — 그대로 기록한다.
- 프로토타입: `logs/perf001-002-prototype-NOT-APPLIED.patch` (적용하지 않음).

## 2D prefetch A/B (mock, 검색→센터 상세, 중앙값(범위))
`BEFORE_AFTER_prefetch.csv` 참고. 요약(빠른망 7회/느린망 5회):
- 기존(`prefetch=false`) 클릭→본문 906ms(902–922) / 느린망 994ms
- 상위1 auto prefetch 841ms / 854ms (**-7% / -14%**), 클릭 전 추가 요청 +2건, +1KB
- 상위3 auto 842ms / 865ms, 추가 +5건. 단 **상위3 중 4번째 결과를 클릭하면 이득 없음**(917ms≈기존)
- 상위1 `prefetch=true`(전체) 849ms, 클릭 전 +5건·+39KB, API 조기 호출
- 의도 기반(pointerdown 에서 prefetch) 오히려 **악화**(991ms / 1162ms)
- 판단: 이득이 작고(-65ms) 첫 결과를 누를 때만 발생, mock 이라 RSC 실제 크기·실서버 지연 반영 못 함. **코드 채택 보류**, 기존 223개 `prefetch={false}` 유지. 실험 코드는 `logs/perf006-variants-EXPERIMENT-NOT-APPLIED.patch` 로만 보관.
- 한계: 상호작용 가능 시점은 CTA 표시 시각의 근사치(실제 TTI/INP 아님).

## 2G CLS (mock, 412×823)
- 원인: 종목 데이터 도착 전 정적 8개엔 "전체 종목" 토글이 없다가 실데이터(9개+) 도착 시 44px 버튼이 생겨 헤더 58→76px, 아래 전부 밀림(+18px).
- 수정: 데이터 도착 전(모바일)에만 aria-hidden 자리 확보. member `cats10` **0.3092→0.0187**, guest `cats10` 0.0161→0 (`BEFORE_AFTER_cls.csv`, 5회).
- **한계**: Phase 1 Lighthouse 비로그인 홈 0.153 을 mock 에서 그대로 재현하진 못했다(guest 기본 0). 원인 요소(`div.cat-grid`)가 같은 경로라는 점만 일치. 남은 CLS: member 배너 0.166(수업 목록 성장·소량 이동), 푸터 0.0187 — 미수정.
- Draft PR: `perf/cls-home-category-head-20261224` (앱 변경: `app/page.tsx` 7줄, `app/globals.css` 1줄).

## 검증
tsc 통과, `npm run lint` 신규 오류 0(기존 103 baseline), vitest 3529 통과/10 skip, build 성공(CLS 브랜치). E2E/통합/SQL 회귀/GitHub CI·브라우저 QA 전체는 **미실행(NOT RUN)** — CI 결과는 PR 확인.

## 최종 보고 항목 요약
SQL 필요: NO. 운영 데이터 변경: 없음. 병합/배포: 없음. 타 Sprint 충돌: `lib/authAccount.ts`(2B 보류). 남은 FAIL/BLOCKED: 2B BLOCKED, 2C/2E/2F/2A 일부 미수행. 다음 권장: ①2B 소유 경계 확인 후 PERF-001/002 ②2A 프로파일러·번들 ③2C 이미지 ④`<main>` 랜드마크.
