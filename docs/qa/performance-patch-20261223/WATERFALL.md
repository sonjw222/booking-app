# 워터폴 (Batch 2A) — 최신 main 기준, mock Supabase(+100ms)·Fast-4G급·CPU 4×

측정: `experiments/waterfall.perf.ts`, 원본 `logs/raw/waterfall-*.json`(3회). "깊이"는 앞 요청 종료 후 40ms 이내 시작한 요청을 직렬로 본 값이다. mock 환경이라 절대 시간은 운영과 다르다(NOT MEASURED: 실DB 지연).

| 화면 | 직렬 깊이 | 요청 수 |
|---|---|---|
| 비로그인 홈 | 3 | 12 |
| 회원 홈 | 5 | 21 |
| 검색 | 5 | 6 |
| 센터 상세 | 4 | 17 |
| 예약(캘린더) | 5 | 18 |
| 마이페이지 | 5 | 13 |
| 관리자 홈 | 5 | 13 |
| 관리자 수업 관리 | 5 | 18 |
| 관리자 회원 목록 | 4 | 13 |

## 해석
- **로그인 화면의 깊이 대부분은 화면 데이터가 아니라 `SessionWatcher` 백그라운드 부트스트랩 체인**(`lib/authAccount.ts`): `auth.getUser` → `my_account_id` RPC(2번째) → `accounts` → `profiles(id,is_primary)` → `profiles(name,is_primary)`. 마지막 세 쿼리는 account id 만 있으면 되므로 서로 독립(병렬 가능)이다. 단 이 파일은 인증 Sprint 소유라 **수정하지 않았다(BLOCKED, 아래 PERF-001/002 참고)**.
- 홈: `class_reservation_counts` 는 `classes` 결과가 필요한 **정당한 데이터 의존**이다. 센터 상세는 centers/classes/products/reviews 가 L0 에서 병렬이고 계정별 조회가 뒤따른다(정당).
- 요청 수만으로 화면을 판단하지 않았다. 관리자 홈의 `manager_dashboard_summary` 는 0값 mock 이라 값 정확성은 검증 대상이 아니다.
- 한계: 관리자 홈/회원 상세/출석 경로의 현실적 fixture, 센터 상세→수강권 선택→장바구니 경로, HTTP 캐시 재방문은 **이번 실행에서 NOT MEASURED**.

## 추가(2026-12-24, Phase 2A 미완료 측정 C) — 요청 수·재조회·HTTP 캐시

상세는 [PROFILER_REPORT.md](PROFILER_REPORT.md), 번들은 [BUNDLE_ANALYSIS.md](BUNDLE_ANALYSIS.md). 모두 mock Supabase(+100ms)·CPU 4×·9Mbps/70ms 환경이다.

- 위 "NOT MEASURED" 중 **관리자 홈/수업/회원의 현실적 fixture**와 **센터 상세→수강권 시트→장바구니 경로**는 이제 측정했다(`support_profiler.ts` 의 `installScale`; manager_dashboard_summary 등을 채워 오류 화면이 아닌 정상 데이터로 렌더).
- 화면 진입 요청 수(일반 빌드, N=10): 홈 21 · 검색 6 · 센터 18 · 예약 19 · 장바구니 10 · 마이 13 · 관리자 홈 14 · 회원 16 · 수업 19.
- **뒤로가기는 데이터를 캐시하지 않는다**: 홈 12요청, 센터 상세 13요청을 다시 보낸다. 루트 탭 이동(`replaceTabNavigation`)은 전체 문서 로드다.
- 탭 복귀(숨김 ≥5분): 예약 15요청 · 마이 8 · 관리자 3 · **홈 0(갱신 안 함)**, 숨김 10초는 모두 0.
- **HTTP 캐시 재방문**(page.route 없이 로컬 HTTPS mock): JS 전량 캐시 서빙, FCP −108~120ms, load −330~440ms, settled 는 여전히 1.1~1.7초(데이터 요청 지배). 기존 pages.perf 의 "warm" 은 Playwright 가 route 사용 시 캐시를 끄므로 **캐시 재방문 값이 아니다**.
- 정정: 기존 mock(`tests/ui-mock/support/mockSupabase.ts`)의 `usable_memberships_for_classes` 는 `offset/limit` 을 무시해, 한 날 수업이 1000개이면 응답이 끝나지 않고 100회 반복되는 것처럼 보인다(앱 결함이 아니라 mock 아티팩트).
