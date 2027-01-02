# 측정 방법론 및 재현 (Phase 1)

기준 main: `c88ad932f2d66ee63de1aa9634d4ffae37f9cf01` (2026-12-23 fetch 시점 origin/main = 작업 브랜치 시작점). 앱 코드 변경 없음.

## 환경
| 항목 | 값 |
|---|---|
| 머신/OS | macOS (Darwin 27.3.0), Node v24.19.0 |
| 앱 | Next.js 16.2.10 (Turbopack) / React 19.2.4 / @supabase/supabase-js ^2.110.5 / Capacitor ^8.5 — `npm ci --ignore-scripts`, lockfile 변경 없음 |
| 빌드 | `npm run build` 성공(`logs/build.log`), **production** 서버 `next start -p 3417`(Vercel 아님: 압축은 next 기본 gzip, Vercel의 Brotli/CDN 아님) |
| 브라우저 | Playwright 번들 Chromium(chromium-1234) 헤드리스 |
| Viewport | 390×844, DPR 3, 모바일 UA, ko-KR, Asia/Seoul |
| 스로틀링 | CDP: CPU 4× 감속, 네트워크 9 Mbps↓/1.5 Mbps↑/RTT 70 ms (메모리 시나리오만 스로틀 없음) |
| 백엔드 | **실제 Supabase 미접속.** `tests/ui-mock/support/mockSupabase.ts`(기존 목)로 브라우저 단에서 응답 + 모든 요청에 **고정 100 ms 지연** 추가. 가짜 URL로 빌드(`NEXT_PUBLIC_SUPABASE_URL=https://abcdefghij0123456789.supabase.co`) |
| 반복 | 화면당 cold 5회(새 브라우저 컨텍스트) + 같은 컨텍스트 재진입 5회. 중앙값과 범위 기록 |
| 포트/프로세스 | 3417만 사용, 내가 띄운 `next start`만 종료. 다른 세션 포트·컨테이너·DB·fixture 미접촉. Colima는 꺼져 있어 기동하지 않음 |

## 왜 목(mock)인가
- 공유 DEV Supabase/`tests/rls-real`(컨테이너 `qa-rls-pg` 등 이름 고정)은 다른 세션과 충돌 위험이 있고 운영은 금지 → 격리되고 재현 가능한 목을 선택.
- 결과적으로 **측정되는 것**: 클라이언트 번들 비용, 요청 *개수·중복·순서·재조회 패턴*, 렌더/메모리/리스너, 전체 리로드 여부, 콘솔 오류.
- **측정되지 않는 것**: 실제 DB/RLS/RPC 응답 시간, 실제 데이터량, CDN/Vercel 지연, 실제 이미지 전송량, 실기기 성능.
- LCP·"마지막 요청 종료"는 100 ms 고정 지연 × 직렬 단계 수의 영향을 크게 받는다. 절대값을 운영 체감으로 해석하지 말고 **화면 간 상대 비교와 요청 구조**로만 사용.

## 지표 정의
- FCP/LCP/CLS/long task: PerformanceObserver(buffered). DCL/load: Navigation Timing.
- "마지막 요청 종료"(settled): 이동 시작 후 마지막 네트워크 요청 종료까지(500 ms 무요청 시 종료). 핵심 콘텐츠 표시/조작 가능 시점의 **근사치**이며 TTI가 아님.
- long task 합계: 50 ms 초과분의 합(TBT 유사). **INP는 NOT MEASURED**(상호작용 기반 필드 지표라 이번 하네스로 측정하지 않음). TBT/long task를 INP로 대체 보고하지 않는다.
- API 요청: `*.supabase.co`로 가는 요청(OPTIONS 제외). 중복 = 같은 method+URL(+쿼리)이 한 이동에서 2회 이상.
- 전송량: Resource Timing `transferSize`(JS/CSS/이미지/문서). **재진입(repeat)에서도 HTTP 캐시 효과는 측정되지 않았다**: Playwright `page.route`가 Chromium HTTP 캐시를 끈다. 따라서 "Warm Cache" 전송량은 **NOT MEASURED**; repeat는 "같은 프로세스에서의 재진입(JS 엔진 워밍)"만 의미. (운영에서는 `/_next/static/*`가 `immutable, max-age=31536000`이라 실제 warm 전송은 훨씬 작다 — 헤더는 확인, 효과는 미측정.)
- 이동 경로: 클릭 → URL/셀렉터 준비까지의 시간, 이동 중 API/문서 요청 수, `window.__marker` 소실 여부로 전체 리로드 판정. 하단 탭은 "URL 변경까지"가 대부분이라 콘텐츠 완성 시간이 아님.
- 메모리: CDP `HeapProfiler.collectGarbage` ×2 후 `JSHeapUsedSize`, `Memory.getDOMCounters`(nodes/jsEventListeners/documents), 40회 반복·10회마다 기록.
- Lighthouse 13.9.1(scratch 디렉터리에 설치, 저장소 의존성 변경 없음): 모바일 프리셋(기본 시뮬레이션 스로틀)으로 `/`, `/search`, `/legal/terms`를 각 3회. **API 모킹이 불가해** Supabase 요청은 DNS 실패 → 쉘/정적 자산 중심 값이며 `errors-in-console`은 이 때문.

## 데이터 충실도 한계
- member 화면: 목이 고정 데이터를 응답 → 화면 기능 상태 유효.
- manager/admin 화면: 목이 `manager_centers`/`accounts`만 채우고 나머지는 빈 배열 → 셸·번들·요청 패턴만 유효. `/manager` 홈은 빈 RPC 응답에서 `TypeError`(목 부족 아티팩트)로 오류 화면이 뜬다(`logs/screen-states.tsv`). 관리자 이동 경로(J6)와 관리자 메모리 시나리오는 **NOT MEASURED**.
- 결제/알림톡/카드결제 관련 실제 호출 없음, 운영 SQL 없음.

## 재현
```bash
npm ci --ignore-scripts
NEXT_PUBLIC_SUPABASE_URL=https://abcdefghij0123456789.supabase.co NEXT_PUBLIC_SUPABASE_ANON_KEY=mock-anon-key NEXT_PUBLIC_ALLOW_MOCK_PAYMENT=false npm run build
NEXT_PUBLIC_SUPABASE_URL=https://abcdefghij0123456789.supabase.co NEXT_PUBLIC_SUPABASE_ANON_KEY=mock-anon-key npx next start -p 3417 &
cd docs/qa/performance-ux-audit-20261223/experiments
PERF_RUNS=5 npx playwright test -c playwright.perf.config.ts pages      # 화면별 → logs/raw/pages-*.json
PERF_RUNS=5 PERF_MEM_ITER=40 npx playwright test -c playwright.perf.config.ts journeys   # 이동 경로 + 메모리
npx playwright test -c playwright.perf.config.ts shots                   # 스크린샷(목 데이터)
node aggregate.mjs                                                       # BASELINE.csv / journeys.csv / memory.csv
```
환경변수: `PERF_PORT, PERF_API_DELAY(ms), PERF_CPU, PERF_RTT, PERF_ONLY(route 부분일치 필터)`.
번들 수치는 `.next/diagnostics/route-bundle-stats.json`(→ `bundle.csv`, gzip은 chunk를 직접 압축해 계산).

## 알려진 측정 한계 / 실패 기록
- 첫 journeys 실행이 셀렉터(`main, .page`) 오류로 15분 timeout → 중단 후 수정·재실행(원자료 폐기).
- manager 목은 처음에 `Content-Range` 헤더 미노출로 "매니저 권한 없음"이 나와 수정 후 manager/admin 구간만 재측정(앞선 결과는 새 결과로 대체, `aggregate.mjs`가 같은 role:route는 나중 파일 우선).
- React Profiler·Chrome DevTools Performance 트레이스·실기기·Production Web Vitals·Lighthouse(API 포함 화면)는 이번에 **수행하지 못했다**(NOT MEASURED/BLOCKED).
