# Security · Reliability · Performance Fix Sprint 트래커 (2026-12-28)

상태: TODO / IN_PROGRESS / PASS / BLOCKED / NOT_MEASURED / NEED_APPROVAL. **PASS 는 실제로 검증한 항목만.** 신규 PR 은 모두 Draft. 운영 SQL·Edge 배포·호스트 설정 변경·운영 배포는 하지 않았다(승인 필요).
시작 main `cdf2acbf` → 병합 후 main 은 PR 목록 기준(최종 SHA 는 최종 보고).

## 이전 Sprint 완료 항목 (이번 Sprint 에서 병합)
| PR | 내용 | 병합 전 확인 |
|---|---|---|
| #325 | 의존성·개인정보 감사 | 민감정보 스캔(이메일·전화·토큰·절대경로·운영 ref) 0건, CI 통과 |
| #326 | 알림 신뢰성 mock 테스트·조사 | CI 통과 |
| #327 | 정합성 테스트(PGlite 단일 연결 **직렬**) | 직렬 PASS 만 기록, **진짜 병렬은 NOT_MEASURED(→ #344 에서 별도 검증)** |
| #328 / #329 / #330 | 운영 모니터링·QA preflight·트래커 | CI 통과 |
| #333 | 번들·프로파일러 **측정**(개선 아님) | 로그의 로컬 절대 경로(6곳) 제거 후 병합 |
| #331 | 이미지 FallbackImg(placeholder 만, **전송량 개선 아님**) | 코드 검토 결함 4건 + 브라우저 QA 버그 1건 수정, 시나리오 5종×2화면 |
| #332 | `<main>` landmark + aria-label | 태그 한정 CSS/JS 선택자 없음 확인, CI 통과. 실기기·스크린리더 NOT_TESTED |

주의: 이미 Draft PR/Git 이력에 올라간 정보(예: #333 로그 경로, 감사 문서가 다룬 파일 경로)는 현재 파일을 고쳐도 이력에서 지워지지 않는다. 이력 재작성·공개 설정 변경은 하지 않았다.

## 이번 Sprint 착수 항목
| 영역 | PR | 상태 | 요약 |
|---|---|---|---|
| B-2 DOMPurify | #341 | PASS(로컬)/CI 확인 | 3.4.12→3.5.2, 83개 corpus golden 동일 |
| B-3 Next.js | #342 | PASS(로컬)/CI 확인 | 16.2.10→**16.4.5**(전 권고의 최고 수정 버전, 16.5.3 불필요), 라우트 표·헤더 동일, 결제 게이트 503 유지. Preview/실기기 NOT_TESTED |
| C 푸시 중복 발송 claim | #343 | PASS(실제 PG 독립 커넥션 2/5 worker) / 운영 적용 NEED_APPROVAL | at-least-once 보증, exactly-once 주장 안 함. SQL·Edge 배포 미실행 |
| D ntfy 반복 알림 | #338 | PASS(mock 16 테스트) / 호스트 적용 NEED_APPROVAL | 패치·적용·롤백 명령 준비, 호스트 미변경 |
| E 백업·복구 | #334(병합됨, 2027-01-02) | BLOCKED/NOT_MEASURED(문서만 병합 — **백업 확인 완료 아님**) | 요금제·백업 시각 미확인(대시보드 필요). 링크된 DB 가 운영인지 불확실 |
| F-1 비공개 전환 분석 | #335(병합됨) | PASS(문서) | 전환 미실행 |
| F-2 이메일 placeholder | #336(병합됨) | PASS | 6파일 7줄, 적용 SQL 본문·법적 고지 변경 없음 |
| F-3 에러 마스킹 | #339 | PASS(로컬) | 판정 분기 유지, Edge Function raw message 는 배포 필요라 미수정 |
| G-1 카테고리 아이콘 | #337 | 후보만 | 실제 `public/` 미교체 |
| G-2 이미지 전송량 | #340 | 설계 + 비활성 유틸 | 운영 분포 NOT_MEASURED(조회 DB 가 운영인지 불확실) |
| G-3 DOMPurify 지연 로딩 | #346 | 측정 완료 / 채택 선택(우선순위 낮음) | 홈·검색 초기 JS -13.6KB(-4.5%), FCP/LCP 변화 없음(노이즈), 센터 상세 변화 없음, 첫 사용 지연 악화 없음. 원본 HTML 비노출을 구조로 강제. #341 병합 후 rebase 필요. 다른 라우트 첫 사용 지연 NOT_MEASURED |
| G-4 터치 영역 | #347 | PASS(390×844 mock) / 일부 보류 | 44px 미만 74→49건, 레이아웃 이동 0·스크린샷 픽셀 diff 0, 겹침 하락 0. 캘린더 날짜 셀 31개(디자인 승인 필요)·매니저/관리자 칩은 보류. 실기기·가로·태블릿 NOT_TESTED/NOT_MEASURED |
| H 실제 병렬 경합 | #344(병합됨 — 테스트·문서만, **제안 SQL 은 미적용 파일로만 존재**) | PASS(해당 연결 수·반복 수) / 운영 대조는 2027-01-02 아래 참고 | 한도 경합 29/30 재현(수정본 0/30), `payments.order_id` 유니크 부재 재현 |

## 위반·일탈 기록
- 푸시 에이전트가 Colima 의 dangling anonymous 볼륨 7개를 삭제(소유는 생성 시각·내용으로 추정). 규칙상 삭제 금지 대상이었으므로 일탈로 기록한다.
- 이미지/백업/동시성 에이전트가 읽기 전용 SELECT 를 실행한 DB 는 규모(센터 10행)상 운영이 아닐 수 있다 → 운영 수치로 인용 금지.

## Production Readiness Sprint (2027-01-02) 상태
운영 사실은 사용자가 전달한 2027-01-02 읽기 전용 확인 결과이며, 실제 적용 전 다시 precheck 해야 한다: 운영 main/Production `8c1420f0`(이후 문서 PR 병합으로 main 은 전진, 앱 코드 변경 없음), 동일 주문 신규 paid 중복 그룹 0건, `uq_payments_order_new_paid`·`orders_validate_selected_size` 트리거/함수·`claim_push_batch` 모두 미적용. 이전 Sprint 의 "조회 DB 가 운영인지 불확실" 수치(센터 10행 등)는 운영 값이 아니다.

| 항목 | PR | 상태 |
|---|---|---|
| A Colima 사고 조사·재발 방지 | #348 | Draft — 읽기 전용 조사 문서 + 가드 스크립트/테스트 22개. 실제 삭제·호스트 변경 없음 |
| B-1 #334·#335·#336·#344 | 병합 | 민감정보 스캔(로컬 절대경로·실제 이메일·토큰·운영 ref) 0건(#336 의 `qa-dummy@naver.com` 은 더미 픽스처), CI 전부 통과. #344 병합은 SQL 적용이 아님: 루트 `*_proposed.sql` 은 어떤 워크플로도 적용하지 않음 |
| B-1 #345 | 이 PR | 상태 갱신 후 병합 |
| B-2 #339 / B-3 #347 | Draft 유지 | 앱 코드라 병합 시 Production 자동 배포 발생 — 배포 승인 불분명 → Ready 후보까지 |
| C #341 / #342 | Draft 유지 | 진행 중 |
| D #343 / E SQL 3종 / F ntfy·백업 / G / H | 진행 중 | 아래 갱신 |

## 2027-01-02 Hardening 스프린트 — 실제 Git/배포 상태 (main = Production = `e12fd8c6`, READY)
| 항목 | 상태 |
|---|---|
| 병합·배포 완료(8) | #348 #341 #342 #339 #361 #347 #359 #355 — 병합마다 CI 전체 통과 + Production 배포 success 확인 |
| 운영 SQL 후보 | #352 / #353 / #343 — **미적용**, 사전검증 완료(`HARDENING_SPRINT_20270102.md`), 전문·해시 `SQL_APPROVAL_PACKAGE_20270102.md`. 백업 확인 + 별도 승인 대기 |
| 보류 | #346(병합 비권장), #337(교체 승인 대기), #340(기본 OFF), #338(호스트 승인 대기), #323(다른 세션) |
| BLOCKED | 운영 인증 화면 스모크, Vercel Preview/env, 복구 가능한 백업(다른 세션) |

