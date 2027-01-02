# 성능·UX 개선 로드맵 (2026-12-23 ~)

Phase 1 감사 결과: [docs/qa/performance-ux-audit-20261223/](qa/performance-ux-audit-20261223/REPORT.md). 앱은 정식 운영 중 — 신규 기능·전면 디자인 변경 없음. 각 Phase는 **결과 검토·사용자 승인 후** 착수한다.

| Phase | 상태 | 내용 |
|---|---|---|
| 1 Audit | **완료(Draft PR, 승인 대기)** | 측정 기준선·발견 사항·로드맵. 제품 코드/SQL 변경 없음 |
| 2 Performance Patch | 대기 | 아래 |
| 3 UI/UX Polish | 대기 | 아래 |
| 4 Native Polish | 대기(실기기 필요) | 아래 |
| 5 Regression QA & Release | 대기 | 아래 |

## 경계 규칙 (보안·인증 Sprint와 충돌 방지)
- `lib/authAccount.ts`, `lib/supabaseClient.ts`(인증 저장소 어댑터), `app/components/SessionWatcher.tsx`, 로그인/로그아웃 경로는 인증·보안 Sprint(#296, #311/#313 등) 소유 → 해당 PR 병합 후 착수하고, 병합 전에는 읽기만.
- 서버 보안 Sprint 변경 파일(`supabase/`, `add_*/fix_*` SQL, `lib/payments/server/**`)·NICEPAY Draft PR 파일 수정 금지.
- 각 Phase 브랜치는 최신 main 기반 독립 worktree, 관련 파일 단위의 작은 PR. 카드결제/계좌이체 OFF, 유료 알림톡 UI 숨김, 직접결제·기존 자동 알림 유지.

## Phase 2 — Performance Patch (우선순위 순)
0. 선행 측정: 화면별 요청 waterfall(직렬 깊이), React Profiler(큰 목록·`manager/classes`·`reservation`), 소스맵 번들 분석, 실데이터 규모 fixture(승인된 격리 DB).
1. 중복 요청: PERF-001(게스트 in-flight 공유)·PERF-003 → (인증 Sprint 병합 후) PERF-002 가설 확인 후 수정.
2. 이미지: PERF-009 신규 업로드 리사이즈·용량 상한, 목록 썸네일 정책(기존 Storage 파일 불변), 종목 아이콘 크기/포맷 검토(디자인 불변).
3. 재조회 정책: PERF-005 사용자·센터 키 TTL 캐시 + 무효화 규칙(권한 격리 설계 먼저).
4. 화면 전환: PERF-006 선택적 prefetch A/B(전역 활성화 금지).
5. 번들: PERF-007 Realtime 지연 로드·대형 관리자 페이지 시트 단위 dynamic import.
6. CLS: PERF-010 공간 예약. 검증: 개선 전후 `experiments/` 동일 조건 재측정(중앙값·범위).
SQL 후보(별도 승인): 화면 공통 계정 조회 RPC, 회원 서버 검색 RPC, 인덱스(운영 `pg_indexes` 확인 후).

## Phase 3 — UI/UX Polish
UX-001 `<main>`, UX-002~004, 타이포·간격·터치 영역(44 px)·버튼 높이·카드 radius 토큰 전수, 스켈레톤/전체 로딩/빈 화면/오류 화면 규칙 통일, 토스트·모달·바텀시트 일관성, 가격·날짜 표기, 용어, 라이트/다크 대비, 접근성(포커스, aria). 대표 색/아이콘/정체성 유지.

## Phase 4 — Native Experience Polish (실기기 필수)
NATIVE-001(콜드 스타트·스플래시 상한), 002(리스너 정리), 003(햅틱 지점), Safe Area·키보드·하단 고정 버튼·iOS 스와이프 뒤로가기·Android 뒤로가기(모달 우선)·스크롤 복원·백그라운드 복귀 실기기 검증. 기존 내비게이션 정책 유지.

## Phase 5 — Regression QA & Release
전후 성능 비교(동일 하네스), 전체 기능 회귀(unit/integration/E2E), 실기기 QA, 사용자 승인 후 단계적 운영 배포(Vercel Production은 사용자 승인 사항).

## Phase 2 진행 상태 (2026-12-24, `docs/qa/performance-patch-20261223/REPORT.md`)
- PERF-010(CLS): 홈 종목 헤더 토글 자리 확보 — Draft PR(`perf/cls-home-category-head-20261224`), mock CLS 0.31→0.02.
- PERF-006(prefetch): A/B 측정 완료, **기존 `prefetch=false` 유지**(이득 -65ms, 비-prefetch 항목엔 효과 없음, 의도 기반은 악화).
- PERF-001/002/003: 원인·프로토타입 증거 제출, `lib/authAccount.ts` 소유 경계 확인 전 **BLOCKED**.
- 미수행: 프로파일러·번들 분석(2A), 이미지(2C), 재진입 정책(2E), JS/CSS(2F), `<main>` 랜드마크.

## Phase 2 후속 Sprint 진행 상태 (2026-12-24)
| Batch | 상태 | 비고 |
|---|---|---|
| A 기존 PR 처리 | 완료 | #315 `b7352396`·#321·#322 `cdf2acbf` merge commit 병합(필수 CI 통과), #315 브랜치 보존 |
| B CLS(PERF-010) | 부분 완료(#322 병합) | 모바일 회원 9개 0.309→0.0187. 768px+ 그리드 높이 변화·종목 1개·Lighthouse 0.153 재현은 미해결/NOT_MEASURED (`performance-patch-20261223/CLS_REPORT.md`) |
| C 프로파일러·번들 | 측정 완료(Draft #333) | 공통 청크 234KB gzip(Next 런타임 36%·Supabase 27%·React 22%), dompurify 약 10KB 13개 라우트가 지연 로딩 최대 후보, 목록 1000개 규모에서만 long task. 개선 구현은 아직 없음 |
| D 이미지 | 조사·후보(Draft #331) | 원본 무리사이즈 전송 확인(mock). 로드 실패 placeholder만 코드 반영, 아이콘 교체·업로드 리사이즈는 승인 대기 |
| E JS 번들 최적화 | 측정 근거만 확보 | 구현 보류(라이브러리·구조 변경은 별도 승인) |
| F 접근성 | 부분 완료(Draft #332) | `main` 정확히 1개 라우트 44→70, 입력 aria-label 8곳. #311·#263·legal 소유 10개 라우트 BLOCKED, 터치 영역 44px 미만은 디자인 승인 대기 |
| G 인증 요청(PERF-001/002/003) | 보류 | `lib/authAccount.ts` 인증 Sprint 소유 — 읽기 전용 조사·프로토타입만 |
| H prefetch | 정책 유지 | A/B 결과 보존, 기존 `prefetch={false}` |
