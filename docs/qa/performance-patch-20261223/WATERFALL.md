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
