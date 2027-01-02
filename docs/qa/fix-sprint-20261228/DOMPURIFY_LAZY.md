# G-3 DOMPurify 지연 로딩 실험 (2026-12-28)

- 상태: **실험(Draft)**. PR #341(DOMPurify 3.5.2 보안 패치) 선행 필요. #341 병합 전에는 이 PR의 diff에 #341 커밋이 포함된다.
- 기준: #341 HEAD(e5d08994) = "before", 이 브랜치 = "after". package.json/lockfile 변경 없음.
- 결론(요약): **dompurify를 쓰지 않는 라우트의 첫 로드 JS가 약 13.6KB(전송 기준 4.5%) 줄어든다. FCP/LCP는 노이즈 수준(변화 없음). dompurify를 쓰는 센터 상세 후기 경로의 첫 사용 지연은 악화되지 않았다(동일). 단 개선 폭이 작아 "채택은 선택 사항"** (아래 권고).

## 1. 구조 변경과 보안 불변식

| 항목 | 내용 |
|---|---|
| `lib/richTextSanitizer.ts` | 기존 `lib/security.ts`의 동기 sanitize 구현을 그대로 이동(로직 무변경, git rename). dompurify를 정적 import하는 유일한 모듈. |
| `lib/security.ts` | dompurify를 정적 import하지 않는 래퍼. `sanitizeRichTextAsync`(저장용), `sanitizeRichTextForDisplay`(표시용), `preloadRichTextSanitizer`, `extractPlainText`(기존 유지). |
| 호출부 | `lib/reviews.ts`, `lib/center.ts`, `lib/announcements.ts`의 `sanitizeRichText(...)` 호출을 await 방식으로 교체. 이 호출들은 전부 이미 async 데이터 함수 안에 있다. |

**원본 HTML이 sanitize 전에 렌더되는 경로가 구조적으로 없다.** sanitize는 렌더 컴포넌트가 아니라 데이터 계층(lib/*)에서 수행되고, 함수는 sanitize 완료 후에야 값을 resolve한다. 컴포넌트는 "준비 전" 상태(null/원본)를 받을 일이 없으므로 `dangerouslySetInnerHTML`에는 이전과 동일하게 sanitize된 문자열만 도달한다. 별도의 렌더 시점 placeholder나 hydration 분기가 없어 CLS/SSR 영향도 없다(클라이언트 fetch 이후 값 교체 타이밍은 기존과 동일).

- 저장 경로(후기 작성/수정, 답글, 공지 작성/수정, 센터 소개): 청크 로드 실패 시 **reject**(미정화 데이터 저장 금지).
- 표시 경로(후기 목록, 내 후기, 매니저 후기, 신고 목록): 청크 로드 실패 시 **태그 제거 + HTML 이스케이프한 순수 텍스트**로 대체(원본 HTML 비노출). 서식은 잃지만 안전.
- 로드 Promise는 모듈 수준 1회 캐시, 실패 시 캐시를 비워 재시도 가능.
- `fetchReviews` 등은 Supabase 요청과 **병렬로** 청크를 선로드(`preloadRichTextSanitizer`)해 첫 사용 지연을 숨긴다.
- 동일성: 출력은 #341의 83개 corpus golden(3.4.12 기준)과 동일(`tests/unit/security.lazy.test.ts`가 async 결과를 동기 구현 및 golden과 비교). 기존 보안 테스트는 import 경로(`lib/security` → `lib/richTextSanitizer`)만 바꿨고 단언은 그대로다.

### 참고(기존 동작, 이번에 바꾸지 않음)
렌더 지점 중 후기 `content`만 읽기 시점에 sanitize된다. 후기 답글, 공지 본문, 센터 소개 블록은 **저장 시점에만** sanitize되고 읽기 시점 sanitize는 없다(이번 PR 이전부터). 따라서 읽기 경로에서 dompurify가 실제로 필요한 곳은 후기 계열뿐이고, 나머지 라우트가 dompurify를 번들에 싣던 것은 저장 경로(매니저 화면) 때문이다. 읽기 시점 방어 심층화는 별도 검토 대상(TODO 후보).

## 2. 번들 분석 (`next build`, Turbopack)

| 항목 | before | after |
|---|---|---|
| dompurify 청크 (gzip -9) | 13.7KB (raw 35.4KB) | 13.7KB (raw 35.3KB) |
| 청크를 정적 참조하는 page 매니페스트 | 13개 라우트(`/products` `/category/[label]` `/center/[id]` `/admin/reviews` `/checkout` `/search` `/manager/announcements` `/manager/members` `/manager/center-info` `/manager/reviews` `/mypage/points` `/cart` `/notifications`) | 0개(동적 import로만 로드) |
| 공통 청크 | 필수 런타임(Next/React/Supabase)은 그대로. dompurify는 원래 공통 청크가 아니라 위 13개 라우트에서 로드되던 별도 청크. | 동일(공통 청크 변화 없음) |

즉 "공통 청크 234KB 감소"가 아니라 **13개 라우트에서 초기 로드가 사라지는 약 13.7KB(gzip)** 이다.

## 3. 브라우저 측정

환경: mock Supabase(고정 지연 100ms), `next start` production build(mock env), Chromium 모바일 에뮬레이션(390x844, DPR3), CPU 4x, Fast4G(9Mbps/RTT 70ms), cold(매 측정 새 컨텍스트), before/after 번갈아 실행, N=9. 하네스: `docs/qa/fix-sprint-20261228/experiments/dompurify.lazy.ts`(기존 #333 하네스 `support.ts` 재사용), 원자료: `experiments/dompurify-lazy-raw.json`. JS KB는 Resource Timing `transferSize` 합(헤더 포함). 실기기·실서버 측정은 NOT_MEASURED.

| 라우트 | 지표 | before median | after median | after p75 | 비고 |
|---|---|---|---|---|---|
| 홈(dompurify 비사용) | JS 전송 | 302.4KB | **288.8KB (-13.6KB, -4.5%)** | 288.8 | 요청 19→18개, 분산 0 |
| 홈 | FCP=LCP | 284ms | 292ms | 292 | stdev 5.9/7.6ms, 노이즈 범위(관측 해상도 4ms). 변화 없음으로 판정 |
| 검색(비사용) | JS 전송 | 302.4KB | **288.8KB (-13.6KB)** | 288.8 | |
| 검색 | FCP=LCP | 264ms | 264ms | 268 | 동일 |
| 센터 상세(후기 있음) | JS 전송 | 330.6KB | 331.1KB (+0.5KB) | 331.1 | 후기 fetch가 로드 시점에 시작되어 청크를 병렬 선로드 → 총량 동일(+동적 import 로더) |
| 센터 상세 | LCP | 1044ms | 1028ms | 1040 | stdev 6.1/10.6ms, 차이 16ms는 노이즈 수준 |
| 센터 상세 **첫 사용**: 후기 탭 클릭→`.review-content` 표시 | ms | 900.5 | 899.5 | 902.6 | stdev 10.7/5.4. **악화 없음** |
| 센터 상세: navigation→첫 후기 표시 | ms | 1473 | 1466 | 1470 | 동일 |
| 센터 상세(후기 없음) | JS 전송 | 330.6KB | 331.1KB | | 후기 fetch 시 선로드되므로 이 화면은 절감 없음 |
| 보안 확인 | 후기 영역의 `script`/`img` 노드 | - | 0 (전 회차 합계 0) | | 목 데이터에 `<script>` 포함 |

※ 첫 사용 지연: 센터 상세는 후기 fetch 시작과 동시에 청크를 요청하므로(네트워크 대기와 병렬) 지연이 추가되지 않는다. 이 지연이 생길 수 있는 곳은 "청크를 아직 받지 않은 상태에서 저장 버튼을 누르는" 매니저 저장 경로(예: 공지 저장)로, 이 경우 저장 시 청크 요청 1회(약 13.7KB gzip)가 직렬로 추가된다. 이 경로는 이번에 측정하지 않았다(NOT_MEASURED). 편집 화면 진입 시 `preloadRichTextSanitizer()`를 호출하는 보강이 가능하나 이번 범위에서는 하지 않았다.

## 4. 검증

| 항목 | 결과 |
|---|---|
| `npx tsc --noEmit` | 0 오류 |
| `npm run lint` | 신규 오류 0(기존 baseline 101 유지) |
| 전체 vitest | 아래 최종 결과 참조(PR 본문) |
| 보안 테스트 | `security.test`, `security.node-env.test`, `security.dompurify-upgrade.test`(83 corpus golden) 통과, `security.lazy.test` 신규 |
| `npm run build` | 성공 |
| 브라우저 기능 | 센터 후기 목록 렌더/탭 클릭, 목 데이터 XSS 노드 0 확인 |
| NOT_TESTED | 매니저 저장 경로 UI e2e, 실기기, 느린 네트워크에서 청크 로드 실패 시 UI(단위 테스트로 fallback만 검증) |

## 5. 권고

- **병합 비권장은 아니나 우선순위 낮음(선택 채택).** 이득은 13개 라우트(홈 제외 일부 포함)의 초기 JS 약 13.6KB 감소뿐이며 FCP/LCP 개선은 측정되지 않았다(노이즈). 첫 사용 지연 악화는 없다.
- 더 큰 효과가 필요하면 후속으로 (a) 후기·공지 읽기 sanitize를 서버/DB 저장 시점에 일원화해 클라이언트 dompurify 의존을 줄이거나, (b) 편집 화면 진입 시 선로드를 추가하는 것을 검토.
- 채택하려면 #341 병합 후 이 브랜치를 rebase(#341 커밋 중복 제거)해야 한다.
- 관련 문서/PR 수치는 모두 위 측정 환경(mock, 에뮬레이션)에 한정된다. 운영 환경 개선 효과로 해석하지 말 것.

## CHANGELOG 항목 초안
- 2026-12-28: perf(G-3) DOMPurify 지연 로딩 실험 — sanitize 구현을 `lib/richTextSanitizer.ts`로 분리하고 `lib/security.ts`는 동적 import 래퍼로 전환(저장 경로는 실패 시 reject, 표시 경로는 이스케이프 텍스트 fallback). 비사용 라우트 초기 JS -13.6KB, FCP/LCP 변화 없음.

## TODO 후보
- P3: 후기 답글·공지 본문·센터 소개 블록의 읽기 시점 sanitize 도입 여부 검토(현재 저장 시점만).
- P3: 매니저 편집 화면 진입 시 `preloadRichTextSanitizer()` 선로드 및 저장 경로 첫 사용 지연 측정.
