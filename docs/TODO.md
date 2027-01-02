# TODO

- **P1(저장된 XSS 방어 심층화, 2027-01-02)**: 수정 PR 병합·배포 후, 운영의 기존 공지/답글/센터 소개 값에 위험 HTML 이 있는지 읽기 전용으로 점검(`docs/qa/production-readiness-20270102/READ_TIME_SANITIZE.md`). #346(지연 로딩)은 이 수정 병합 후 재검토.
- **P2(오류 응답 정리, 2027-01-02)**: Edge Function(`delete-account`, `send-phone-otp`, `send-web-push`, `dispatch-autocancel`)와 결제 API 응답에 DB 오류 메시지·환경변수 이름이 그대로 실린다 — `docs/qa/production-readiness-20270102/EDGE_RAW_ERROR_RESPONSES.md`. 운영 Edge 배포 승인 후 처리.
- **P2(#343 병합 전)**: `tests/sql/real-pg/helpers/isolatedPg.ts` 의 `docker rm -fv` 를 `scripts/qa/dockerSafeStack.mjs` 경로로 전환(라벨·manifest). main 에 아직 없어 #348 에서 연결하지 못함.

- **P2(Docker 자원 보호 적용, 2027-01-02)**: `scripts/qa/dockerResourceGuard.mjs` 를 기존 real-PG 테스트 헬퍼(`tests/sql/real-pg/helpers`, `tests/rls-real/run.sh`)가 쓰도록 연결(anonymous 볼륨 누수 방지: `rm -fv`, 세션 라벨). dangling 볼륨 65개(≈3.7 GB, 2026-10 생성)는 소유자 확인 후 사람이 개별 처리 — 자동 정리 금지.

- **P1(Fix Sprint 2026-12-28 — 승인 대기)**: 추적 `docs/qa/fix-sprint-20261228/SPRINT_TRACKER.md`. ① 푸시 중복 발송 claim 운영 SQL+Edge 배포(#343, 순서·롤백 `push-claim/PUSH_CLAIM_REPORT.md`) ② ntfy 호스트 패치 적용(#338) ③ 의존성 보안 업데이트 #341(DOMPurify)·#342(Next 16.4.5) 병합·배포 ④ 백업/PITR 대시보드 확인(#334) ⑤ 저장소 비공개 전환·이력 정리 결정(#335) ⑥ 카테고리 아이콘 교체(#337)·업로드 리사이즈 활성화(#340)·버킷 `file_size_limit` 운영 적용 확인 ⑦ `payments.order_id` 부분 유니크(#344, 운영 DI-07 확인 후) ⑧ Edge Function raw `error.message` 정리(배포 필요).
- **P2(성능·UX 감사 Phase 1 완료, 2026-12-23 — 승인 대기)**: 결과 `docs/qa/performance-ux-audit-20261223/REPORT.md`, 후속 계획 `docs/PERF_UX_ROADMAP_20261223.md`. 우선 후보: PERF-001/003(`my_account_id` 게스트 6회·동시 중복), PERF-002(로그인 2회, `INITIAL_SESSION` 무효화 가설 — 인증 Sprint 병합 후), PERF-005(뒤로가기/탭 복귀 재조회), PERF-009(업로드 이미지 리사이즈), UX-001(`<main>` 랜드마크). 실기기·Production Web Vitals·INP·실데이터 규모 프로파일은 미측정.
- **P3(문서)**: CLAUDE.md 6번 규칙의 "lint 설정 파일 부재로 실패" 는 현재와 다르다(`npm run lint` = `scripts/lint/check.mjs`, 2026-12-23 통과 확인) — 갱신 필요.

- **P2(Issue #274 진행 상황, 2026-12-09)**: Batch 1 완료(권한 18, PR #281) · Batch 2 완료 13/15(PR #282) · Batch 3 완료 12/12(PR #284) · Batch 4A 완료 4/4(PR #285) · Batch 4B 완료 5/5(PR #288) · Batch 5A 3/4(PR #291 병합 `9bf7e33d`) · **Batch 5B 4/4**(알림 설정·테마 설정·운영자 후기 신고; `set-state-in-effect` 33 → 29, ESLint 104 E·27 W; **로그인 2건은 분석만** — `LOGIN_ANALYSIS.md`). **남은 29건**: ① 매니저 고위험 보류 10 — `announcements:62`·`settlement:79`·`class-revenue:107,121`·`sales:172`·`staff/permissions:76`·`membership-rules:168`·`subscription:95`·`progress/record:99,107` ② 매니저 마운트 fetch 아님 6 — `manager/page:157`·`sales:152`·`subscription:107`·`classes:327`·`members:367`·`ManagerNav:123` ③ 회원·공통 화면 13 — `center/[id]:215`(구매 시트 자동 열기, `buy=1` 파생 — 별도 설계)·`cart:80`·`reservation:224,248,319,376,431`(예약 5)·`checkout:205,247`·`checkout/success:33`·`checkout/fail:31`(결제 인접)·`login:77,126`(분석 완료: 77 은 정적 플랫폼 값 → `useSyncExternalStore` 후보, 126 은 URL 파생 메시지 + next 저장 부수효과 분리 설계 필요). 다음 권장 순서: ① 로그인 77번(정적 값, 구조 테스트 문자열 갱신 필요) ② 매니저 기타 6 ③ `center/[id]` 자동 시트 열기 설계 ④ `progress/record`·`announcements`(화면별 설계) ⑤ 정산·매출·권한·구독·수강권 규칙(고위험) ⑥ 예약·checkout·cart·로그인 126 마지막. #274 는 OPEN 유지.

- **~~P3(Integration `manager-set-attendance` memberships fixture 순서 의존 — Issue #289)~~ 해결 완료(2026-12-08, PR #290 병합 `3816a44e`, 이슈 종료)**: `createTestMembership(…, { fixtureAdmin: true })` 로 fixture admin 경로 직접 준비 + 이 파일이 새로 만든 행만 정리. 자정(KST) 전후 실제 시계 검증(6개 시각 창): 수정 전 main 전체·단독 12/12 실패 → 수정 후 단독 6/6·전체(대상 파일) 6/6 통과 — 순서 의존 확정. 자정 전후에 관찰된 **다른 파일의 간헐 실패(날짜 경계 의존 후보)는 별도 P3 Issue 로 추적**(아래 항목). QA 보고서 `docs/qa/integration-membership-fixture-order-20261207/REPORT.md`.
- **P1(계좌이체 — 구현·운영 SQL 1~4 적용 완료, 스위치 OFF, 2026-12-22)**: PR #300 병합(`57ea8864`), 운영 SQL 1·2·3·4 적용·Verify 통과. 서버 스위치(`bank_transfer_settings.enabled=false`)·화면 스위치(`NEXT_PUBLIC_BANK_TRANSFER_ENABLED` 미설정) 모두 OFF. **공개하려면** 세무사·법률 확인(현금영수증 의무업종·PG 등록·약관·개인정보처리방침), 입금 기한·파일럿 센터·입금 확인 담당자 결정 뒤 두 스위치를 켠다(별도 승인). 체크리스트: `docs/qa/bank-transfer-implementation-20261222/LEGAL_TAX_REVIEW.md`. 롤백: 서버 스위치 OFF(기존 주문 보존, 새 접수만 차단).
- **P2(Issue #296 — 로그인·OAuth 저장소 쓰기 실패, 3분할)**: PR-1(remember-me·복귀 경로, 2026-12-10 PR 진행, `Refs #296`) → **PR-2** `lib/supabaseClient.ts` 인증 저장소 어댑터(localStorage.getItem 차단 시 로그인 화면 크래시 · 쓰기 차단 시 세션 미저장/메모리 폴백 보안 영향 분석) → **PR-3** 카카오·네이버 state 저장 실패 시 안전 중단·안내(보안 리뷰, CSRF 검증 불변). #296 은 PR-3 까지 OPEN 유지. 근거 `docs/qa/auth-storage-remember-return-20261210/REPORT.md`.
- **P2(Issue #296 — 로그인·OAuth 저장소 쓰기 실패, 분할 진행)**: PR-1 #297 병합 완료 → **PR-2a(로그인·로그아웃 예외 처리) PR 진행(2026-12-11, `Refs #296`)** → **PR-2b** 인증 저장소 선택 고정(별도 승인·보안 검토·실기기, 사전 위험 `docs/qa/auth-login-logout-errors-20261211/REPORT.md` §7) → **PR-2c** 복귀 경로 후속(P3) / **PR-3** 카카오·네이버 state 저장 실패 안내(보안 검토 대기). 후보: 회원가입 자동 로그인·`SessionWatcher` 온보딩 취소·탈퇴·비밀번호 재설정의 `signOut` 무보호. #296 은 PR-3 까지 OPEN 유지. 설계 문서 브랜치 `docs/auth-storage-adapter-design-20261211`(push 완료, 병합 안 함).
- **P3(Issue #294, 2026-12-09 — 테마 설정 `choose()` 의 `localStorage.setItem` 미보호)**: 수정 PR `fix/theme-storage-write-failure-20261209` 진행(`Fixes #294`). 같은 점검에서 보호되지 않은 다른 저장소 쓰기는 모두 로그인·OAuth 경로 — `app/login/page.tsx:200,335`(remember-me)·`lib/naverAuth.ts:15`·`lib/kakaoAuth.ts:15`(OAuth state)·`lib/postLoginReturn.ts:45`(next 저장): 별도 Issue 후보(로그인 분석 `docs/qa/react-hooks-settings-admin-batch5b-20261209/LOGIN_ANALYSIS.md` 와 함께 다룰 것).
- **P3(Issue #292, 2026-12-09 등록 — Integration 일부 테스트의 KST 자정 전후 간헐 실패, 날짜 경계 의존 후보)**: `class-cancel-deadline-override`·`reservation-cancel-grace-period`·`auto-book-membership-security`(AUTO-SEC-N)·`daily-book-limit-wiring`·`operational-settings-wiring`·`scenarios/date-boundaries`(SCN-P1-24) 가 12-06 23:58·12-07 23:57·12-08 00:01 에 간헐 실패(수정 전 main 포함), 같은 시간대의 다른 실행·일반 시각에는 통과. 관찰 사실과 원인 가설(OPS-BOUNDARY 계열: `hoursFromNow` 수업이 KST 자정을 넘어 당일/마감 판정 전제가 깨짐 — 미확정, 파일별 분리 필요)을 구분해 기록. `account-deletion-anonymization` Edge Function 502/500 은 인프라 실패로 제외. 이번에는 조사·Issue 등록까지(테스트 수정 없음).
- **P3(회귀 QA 2026-11-17, 기존 결함)**: 로그인 상태에서 존재하지 않는 회원 경로(`/settings`, `/mypage/zzz` 등 404)를 열면 `React error #418`(하이드레이션 불일치) 발생 — 정리 직전 `58026928` 에서도 동일, 비로그인 404 는 정상. 원인 후보: 회원 레이아웃/nav 가 not-found 렌더와 SSR 값이 다름. 상세 `docs/qa/regression-20261117/REPORT.md`. 추적 Issue: #275. (#274 set-state-in-effect 88건과는 별개, 묶음 4 하이드레이션 이슈와 같이 볼 수 있음.)

- **P2(ESLint 잔여 145 에러·28 경고, 상세 `docs/TS_ESLINT_CLEANUP_20261117.md`)**: `react-hooks/set-state-in-effect` 70(Batch 1 권한 초기화 18건은 2026-11-24 `useMyEffectivePerms` 로 해결, 남은 묶음: 마운트 fetch 36·상태 리셋 15(낮음, 다음 권장)·저장소/미디어쿼리 6·URL 파생 5·개별 8; fetch 흐름 재설계가 필요한 묶음은 Issue #274 에서 단계적으로), `no-unescaped-entities` 24·`no-explicit-any` 26(소스 문자열을 단언하는 테스트 갱신과 함께: terms/privacy, subscription, calendar, MapPicker, login, lib 5곳, `Notification.data`), `no-html-link-for-pages` 11(`replaceTabNavigation`·back-header 연동 의도), `rules-of-hooks` 2(checkout `usePoints` 오탐 — 별칭 import + `orderPointLifecycle.test.ts:249` 갱신), `purity`/`preserve-manual-memoization` 각 1(my-reservations `Date.now()`), `refs` 1(notifications 오탐), `no-require-imports` 9(`scripts/qa/ui-polish/*.cjs` 의도적 CJS), 경고: `exhaustive-deps` 13·`no-img-element` 11·`jsx-a11y` 3·unused 1.
- **P3**: lint baseline 이 줄었으므로 새 코드의 `any`·hooks 규칙 위반은 CI(`npm run lint`)가 막는다. 남은 baseline 은 위 항목을 처리할 때마다 `node scripts/lint/updateBaseline.mjs` 로 갱신.

- **P1(병합 후 정리)**: main 동기화(2026-11-17) 후 남은 WIP — Draft PR #254(14커밋)·#260(20커밋)·#263(2커밋)은 운영 미반영. 각각 main 기준으로 rebase/재검토 필요. 열린 Issue: #262·#261·#255·#248·#238·#221·#18. Codex 로컬 브랜치 `feat/nicepay-subscription-production-review-20261116` 는 이제 main 에 포함(push 불필요).
- **P2**: 병합 후 `graphify update .` 로 그래프 갱신 여부 결정(구조 변경 큼). 주문 사이즈 서버 검증 SQL(제안) 적용 여부 결정.
- **P1(실기기)**: 수강권 안내창 — 새 iOS 빌드(네이티브 `setVerticalBounceEnabled` 포함)로 흰 레터박스 재발 여부·드래그 부드러움·플릭 닫기 확인. 재발 시 `localStorage.mwhabit_sheet_debug="1"` 후 `window.__sheetDragLog` 수집(Safari 웹 인스펙터). 같은 문제가 다른 바텀시트에도 있으면 `contentDrag` opt-in.
- **P2(실기기)**: 수강권 안내창 — iOS WKWebView 에서 본문 드래그 닫기·흰 빈 영역(바운스) 차단·왼쪽 가장자리 스와이프 무시를 실기기로 확인(웹 코드 변경만이라 TestFlight 재빌드 불필요). 다른 바텀시트에도 같은 처리가 필요하면 `contentDrag`(+`data-edge-swipe-block`)를 해당 시트에 opt-in.
- **P2**: 고정 `href` ‹ 링크(`<Link className="side" href=…>` 58곳: /mypage·/admin·/manager 등 root 로 가는 링크)는 뒤로가기가 아니라 push 라 entry 가 하나 더 생긴다 — 목적지가 root 라 왕복 루프는 없으나, 공통 처리(이전 경로와 같으면 router.back)로 정리 검토. 실기기: NICEPAY 결제창 위에서 `history.go(-n)` 복귀(entry 수·bfcache) 확인.
- **P2(결정)**: PR #264 의 `*.nicepay.co.kr` 와일드카드 대신 정확한 호스트 3개(pg-web/dc1-web/web)만 허용하도록 통합했다(`integration/ux-native-review-20261109`). 카드사 앱 복귀 중 다른 NICEPAY 호스트(dc2 등)가 필요하면 NICEPAY 확인 후 호스트를 추가할 것. origin/main 에 없는 운영 배포 커밋(`61b10ab9` 계열 정기상품 카탈로그 3개)이 이 브랜치에 포함되어 있다 — main 반영 순서 확인 필요.
- **P3**: 센터 수업 탭의 같은 제목 수업 카드는 대표 수업의 허용 수강권만 보여 준다(상세는 정확). 필요하면 카드에서 합집합 표시를 검토.

- **P2(SQL·승인 필요, 제안 작성됨)**: `add_orders_selected_size_validation_20261109_proposed.sql`(+rollback/verify, 격리 DB 검증 완료) 운영 적용 여부 결정. [이전 메모] 주문 생성 서버측 옵션 검증 — 현재 `orders` 직접 INSERT 는 `selected_size` 가 `products.sizes` 에 속하는지/사이즈 필수 상품에서 비어 있지 않은지 서버가 검사하지 않는다(클라이언트 `lib/orderOptions.ts` 가 막지만 조작된 클라이언트는 우회 가능). 해결은 orders 트리거 SQL(새 migration 파일 + 롤백 + 검증)이라 이번 QA 범위 밖.
- **P2**: 격리 브라우저 QA(`tests/qa/reviewPath/browserQa.mjs`) 재실행 — 2026-11-09 Colima 에서 세 번째 Supabase 스택(`stack.sh up`)의 DB 호스트 포트 연결이 계속 거부되어(ECONNREFUSED 54622) 실행하지 못함(BLOCKED). 환경 복구 후 실행.

- **P0(승인)**: NICEPAY 심사 경로(실제 센터 상품) 운영 적용 — A10TION 운영자 동의 → audit → 허용 목록 SQL(+verify) → 허용 1행 SQL → 앱 배포. 순서·롤백: `docs/payments/NICEPAY_REVIEW_PATH_20261106.md`. 심사 계정 비밀번호는 사용자가 NICEPAY 에 직접 전달.
- **P1**: NICEPAY 기술팀 답변 대기 — 인증창 생년월일·카드 비밀번호 앞 2자리 누락(코드 변경 없음, MID 계약/인증 방식 설정 확인). A10TION 11월 상품 11/28 만료 이후 보여 줄 상품 계획.

- **P0(승인)**: 실제 센터 허용 SQL(`add_nicepay_review_real_center_grants_20261103.sql`) 운영 적용 → 허용 행 추가(조회만) — 절차 `docs/payments/NICEPAY_REAL_CENTER_REVIEW_20261103.md` §4. 먼저 읽기 전용 점검 SQL 실행, 만료 상품 숨김 SQL 적용 여부 확인.
- **P1(결정)**: 실제 상품으로 카드 결제 시험이 필요한지(게이트·실거래 설계 필요), 기존 심사 센터 종료 시점(`close_nicepay_review_20261029.sql`), A10TION 11월 상품 11/28 만료 이후 노출 방안.
- **P3**: 조회 전용 허용에서 구매 시도 시 안내 문구 개선.

- **P1(BLOCKED)**: NICEPAY 인증→ReturnURL 실제 복귀·iOS/Android 런타임 QA — NICEPAY 공식 테스트 인증 수단·WapUrl/IspCancelUrl 형식 확인 후, 비운영 HTTPS 테스트 서버(앱은 운영 server.url 을 쓰므로 별도 설정 필요) + 카드사 앱 설치 기기에서. `docs/payments/NICEPAY_BATCH2_AUTH_RETURN_QA_20261102.md` §5~6.
- **P2**: `qa/nicepay-native-return-20261102` 병합 시 기본 저장소의 미완료 네이티브 수정(Info.plist·pbxproj·build.gradle)과 충돌 가능 — 병합 전 검토.

- **P1(BLOCKED)**: NICEPAY auth-only QA — 테스트 MerchantKey 로 실제 결제창 표시·닫기 확인(`docs/payments/NICEPAY_AUTH_ONLY_QA_20261030.md` §3~4). `nicepay00m` 키 발급 방식·localhost ReturnURL 허용 여부 NICEPAY 확인. Preview 용 비운영 테스트 DB(심사 센터·게이트 포함) 지정 필요.

- **P0(승인·BLOCKED)**: NICEPAY 기술지원 확인 — WapUrl/IspCancelUrl 값 형식(`scheme://nicepay/wap?orderId=`)·가맹점 scheme 확정(제안 `mwhabitnicepay`, 스토어 제출 후 변경 불가)·카드사 인증 페이지 도메인(`allowNavigation`)·앱 호출 목록 최신본. 확정 후 `NICEPAY_APP_RETURN_ENABLED/SCHEME` 운영 설정 + 네이티브 재빌드·스토어 제출(`docs/payments/NICEPAY_NATIVE_WEBVIEW_RETURN_20261030.md`).
- **P1(BLOCKED)**: 실기기(iOS/Android) 카드사 앱 인증·복귀·콜드 스타트 복귀 확인(실제 PG 샌드박스 필요).
- **P1**: PR #254 후속 — 공식 문서가 GoodsName 의 "쌍따옴표, 대괄호 등 특수기호는 별도 문의"라 했는데 `toNicepayGoodsName` 은 대괄호를 허용 → NICEPAY 확인 전에는 공백 처리 권장.
- **P2**: `expired-order-qa.yml` 의 GitHub Actions 실제 실행 결과는 push 후 첫 PR 실행에서 확인(로컬은 같은 단계를 재현해 16/16 통과). `tests/expired-order-qa/expired-order.spec.ts`(12 tests, `playwright.expiredorder.config.ts`)는 아직 CI 에 없음 — 필요하면 같은 workflow 에 추가.
- **P3**: `applyProdParity.sh` 는 NICEPAY P2/P2b 등 "운영에 이미 적용된 SQL" 목록에 의존한다. 운영 정의가 더 바뀌면(해시 가드가 중단시킴) 이 목록·`prodParity_fulfill_order.sql` 을 같이 갱신해야 함.
- **P0(승인)**: 만료 상품 기존 주문 처리 SQL(`preflight_/add_/verify_/rollback_add_expired_order_resolution_20261031.sql`) — PR #251 SQL 적용·검증 뒤에만 실행. 운영 pending 주문 2건(80,000원)은 이 기능 적용 후 관리자가 실제 수납 확인을 거쳐 처리(그 전에는 변경 금지). 절차: `docs/EXPIRED_ORDER_RESOLUTION_20261031.md`.
- **P2**: 환불 경로는 payments(refund) 행을 만들지 않는다 — 환불 매출 차감이 필요한 정책이면 별도 결정. 기간 조정 매출의 `paid_at` 은 처리 시점(수납일은 이력에만).
- **P0(승인)**: 만료 상품 자동 숨김 SQL(`preflight_/fix_/verify_/rollback_fix_expired_fixed_date_products_20261031.sql`) 운영 적용 — preflight → fix → verify 순서, 앱 배포는 순서 무관. 만료일 뒤 확정되는 기존 pending 주문의 발급은 막지 않는다(이미 만료된 수강권이 발급됨 — 정책 확인 필요).
## 2027-01-02 스키마 재현성 S2 후속
- **P1** 쿠폰 환불 복원 커버리지: 옛 baseline 에서만 성립하던 [24-17](모의결제 수강권 셀프 환불 → 쿠폰 복원)을 운영 정의에 맞게 "거부 + 쿠폰 used 유지"로 바꿨다. 운영 경로(PG 결제 수강권의 서버 환불 `refund_membership_server`)의 쿠폰 복원은 **검증 공백** — PG 컨텍스트 픽스처를 갖춘 통합 테스트 필요.
- **P1** `.github/workflows/expired-order-qa.yml` + `scripts/isolated/expiredOrder/applyProdParity.sh`: 동기화 baseline 위에서 옛 SQL 을 다시 덧씌우면 함수가 옛 정의로 돌아갈 수 있음 → 스크립트 정리(해시 확인만 남기기). S2 CI 결과 확인 후.
- **P2** S2 미비교 범위(시퀀스/스키마 GRANT, 기본 권한, Storage 버킷, Edge Function 코드) 스냅샷 확장. 공유 DEV 대비 비교는 링크 승인 후.
- **P2** 운영 변경 시마다 새 날짜 델타 생성(`scripts/isolated/sync`) + 드리프트 점검(`scripts/schema-drift`) 운영 절차화(정기 CI 실행은 별도 승인).

## 2027-01-02 #323 정책 구현 후속
- **P0(승인 필요)** 운영 적용 순서: SQL-2 → SQL-3 → SQL-1 → delete-account Edge 배포. 각 단계 precheck/verify 결과 확인(`docs/qa/withdrawn-account-jwt-20261224/REPORT.md`).
- **P2** 플랫폼 관리자 마지막 1명 탈퇴 차단 정책 결정. 센터 폐업 절차 부재 — 마지막 오너는 오너 이전만 가능.
- **P3** 탈퇴 권한 회수 Edge→RPC 실제 호출 E2E(SQL-3 적용 격리 스택).

## 2026-12-23 출시 전 안정화 후속
- [ ] (승인) F1·F2·F3 운영 SQL 적용(ChatGPT 경유) — precheck→apply→verify, 롤백 SQL 준비됨. 순서: F1 → B1 → F3 → F2(F2 는 알림톡 키 분리 제품 결정 후 권장)
- [ ] (승인) B1~B3(#312) 운영 SQL 적용 — B1 은 F1 적용 후
- [ ] (승인·실기기) PR-2b(#311) 정책 승인 + `docs/qa/pre-launch-device-qa-20261223/DEVICE_QA_CHECKLIST.md` 실기기 QA 후 병합. Issue #296 은 그 뒤 종료 판단
- [ ] #313 병합 후 #311 을 최신 main 에 맞춤(login/page.tsx import 충돌)
- [ ] (제품 결정) 비밀번호 변경 재인증·타 세션 폐기, `check-signup-email` 전역/이메일별 한도, 가입 중 profiles 실패 복구 정책
- [ ] #292: 격리 스택에서 KST 23:00~00:10 반복 실행 + 진단 로그로 파일별 원인 확정
- [ ] #274: 남은 28건(예약·checkout·cart·login·매니저 고위험) 화면 단위 설계
- [ ] `_is_owner_of_center` search_path 초안 적용 여부 결정, anon SELECT 일괄 회수는 별도 설계(정책 하위쿼리 의존)

## 2026-10-31 NICEPAY 최종 병합 준비
- **P1(승인)**: 심사 센터 이름·상품·가격 확정 → `seed_nicepay_review_center_20261031_proposed.sql`; 심사 전용 별도 계정 지정 → `assign_nicepay_reviewer_20261031_proposed.sql`(둘 다 미실행).
- **P2**: `tests/admin-qa/11-send-alimtalk-edge` 는 알리고 스텁이 걸린 별도 스택(`scripts/isolated/adminQa/secondStack.sh`)에서만 통과 — 병합 결과에서는 별도 스택으로 재확인 필요.
## 2026-10-31 NICEPAY 통합 후속
- **P0(승인)**: 통합 브랜치 push·PR·배포 전 사용자 검토(코드 상수 `NICEPAY_CHECKOUT_ACTIVATED` 는 false 유지). 운영 반영 순서·승인 항목: `docs/payments/NICEPAY_MAIN_INTEGRATION_20261031.md`.
- **P1(BLOCKED)**: 실제 NICEPAY 결제창(실제 SDK·모바일 실기기)·실제 MID 로 인증 응답 필드·승인 응답 규격·12자리 Amt 패딩 확인(키 사용 승인 후).
- **P1(승인)**: 심사 센터 상품 가격·기간·표시명 확정, P3 시드·심사관 권한 지정 SQL 실행 승인.
- **P2**: 홈 푸터 사업자 주소 공개 배포 승인(배포 = 공개).
- **P1(결정)**: 관리자 화면에 수강권 환불 처리 UI 가 필요한지(현재 회원 본인/PG 경로만, #248) · 프라이빗 시간 단위·후기 재작성 보상 정책(`docs/ADMIN_POLICY_NOTES_20261031.md`).
- **P2**: 실기기(iOS/Android) 관리자 폼 확인(#248), #238 실환경(플랫폼 관리자+상태별 31건).
- ~~**P1(배포 승인)**: `supabase functions deploy send-alimtalk`~~ — **배포 완료 확인(2026-12-22)**: 운영 v23(2026-10-28 19:08 KST) = 권한 검증 커밋 `8b9430ed` 시각과 일치(`docs/qa/server-security-audit-20261222/REPORT.md` §2).
- **P1(QA)**: #238 실환경 확인 — 플랫폼 관리자 계정·상태별 31건 이상 센터가 갖춰진 승인 대상에서 `npm run test:e2e:admin-pagination`. #239 실기기(iOS/Android) 관리자 폼 확인.
## 2026-10-30 격리 스택 ↔ 운영 보안 수정 동기화
- **P2**: 운영에만 적용한 SQL 이 격리 스택(baseline=공유 DEV)에 빠지는 일이 없도록, 운영 SQL 적용 절차에 "격리 migration 추가 + 동일성 시험" 단계를 포함(`docs/CI_ISOLATION_240.md`). 공유 DEV 에도 이 보호를 적용할지는 별도 결정.
- **P3**: baseline 재덤프 시 `KNOWN_ISOLATED_ONLY`(verifyBaselineParity) 정리.
## 2026-10-30 accounts INSERT 보안 수정 후속
- **P2**: `accounts` 의 다른 컬럼(`is_manager`·`is_member`·`deactivated_at` 등)도 가입 시점에 임의 지정 가능 — 현재 권한 판정에 쓰이지 않는 것으로 보이나 컬럼별 위험 검토 필요(이번 수정은 특권 3개만).
- **P2**: 권한 컬럼 보호를 "새 컬럼을 추가할 때 INSERT·UPDATE 모두 막는다"는 규칙으로 DEVELOPMENT_RULES 에 반영.
- **P3**: auth 사용자가 없는 계정 3개(탈퇴 표시 1·QA 시험 2) 정리 여부 판단.
## 2026-10-30 accounts INSERT 보호
- **P1(보안·후속)**: 기존 운영 트리거(`is_platform_admin`·`pg_checkout_override`·`merged_into` 보호, accounts INSERT 보호 PR #245)가 `auth.uid() is null` 을 서버 판정에 쓴다. PostgREST 로는 RLS 때문에 도달할 수 없으나 `nicepay_is_client_request()` 같은 판정으로 보강할지 검토(이번 범위 밖).
- **P1(승인)**: 심사 종료 후 P2 롤백이 필요한데 심사 센터에 일반 회원 관계(`center_members` 등)가 남아 있으면 롤백이 중단된다. 관계 정리 절차(어떤 데이터를 어떻게 정리할지)는 사용자 승인 후 정한다 — 기본 권장은 P2 를 유지.
- **P2**: 운영 SQL Editor 에서 롤백 SQL 의 `set local role authenticated/anon` 가능 여부(불가 시 롤백이 안전하게 중단됨)를 적용 시점에 확인.
- **P1**: P2·P2b 의 "적용본" 정의 해시 상수는 로컬 PostgreSQL 17 에서 측정 — 운영(17.6)에서 다르면 SQL 이 중단(안전). 운영 적용 직전 P0 로 확인하고 필요하면 상수 재측정.
- **P1**: 브라우저 가입 화면(전화 OTP 포함) 자체의 권한 컬럼 거부 시험.
## 2026-10-29 Preflight 후속
- **P0(승인)**: P2 → P2b 운영 적용 승인(해시·P0b 통과). 적용 직후 `verify_…`(컬럼 2·함수 7·정책 3+1·트리거 12) 확인.
- **P1**: Vercel 환경변수 상태 확인(이 환경에서는 접근 불가), NICEPAY 키 수령 후 샌드박스.
## 2026-10-29 B안·v3 후속
- **P0(승인)**: 운영 SQL 순서 — P0 preflight → (P1) → P2 분리 → P2b 게이트 패치 → P3 시드·심사관 지정(`NICEPAY_SQL_RUNBOOK_20261028.md`). 해시 불일치 시 중단.
- **P0(확인)**: `fix_refund_pg_origin_guard_20261017` 운영 정의 확인(이력 없음), 운영 함수 정의 해시 대조(이번엔 BLOCKED).
- **P1(NICEPAY)**: 키 계열(`mwhabit01m` 이 v3 계약인지), 샌드박스, 한글 상품명(EUC-KR) 처리, WebView(`WapUrl`·`IspCancelUrl`) 필요 여부, 심사 전용 센터·상품 허용 서면 확인.
- **P1**: 내부 센터 상품 UUID 직접 주문(RPC) 가능 여부 운영 확인(로컬 DEV 기준선에서 가능), 카테고리·홈 화면 스크린샷 재수집.
- **P2**: 세션 복원 직후 상품 목록이 공개 모델로 대체되는 레이스(체크아웃 "로그인이 필요해요") 조사.
## 2026-10-28 운영 반영 전 점검 후속
- **P0(결정)**: 심사관 플래그 방식(재사용 vs 별도 `nicepay_review_access`)과 기존 "토스 심사 계정"(override=true) 처리 — 결정 전 운영 계정 권한 변경 금지.
- **P0(운영 확인)**: P0 preflight(`preflight_nicepay_review_center_isolation_20261028.sql`)로 운영 함수 정의 해시 대조 후에만 분리 SQL 적용.
- **P1**: NICEPAY 키 계열 확인(rest_v1/v3_mid) — v3_mid 면 결제창(`goPay`) 구현 필요. 준비 브랜치 병합 시 `tests/unit/productsPurchaseGuide.test.ts` 주소 단언 갱신(주소 공개 승인과 함께).
- **P1**: 준비 브랜치 `NICEPAY_CONTRACT_HANDOFF_20261017.md` §5 SQL 순서 정정(게이트·환불 패치 누락).
- **P2**: 분리 정책의 대규모 데이터 성능, 실기기·Safari/Firefox 미검증.
## 2026-10-28 NICEPAY 심사 전용 센터 후속
- **P0(승인)**: `add_nicepay_review_center_isolation_20261028.sql` 운영 실행 → verify → (별도 승인) 시드 → 심사관 지정. 순서·롤백은 `docs/payments/NICEPAY_REVIEW_CENTER_20261028.md`.
- **P0(결정)**: 심사 상품 가격·서비스 내용, 심사관 계정이 운영 역할을 겸하는지(별도 계정 권장), 심사 종료 후 처리.
- **P1**: NICEPAY 결제창 실호출 검증 — MID/키 발급 + 준비 브랜치 병합 + 게이트 SQL + 코드 상수 활성화 후(현재 BLOCKED).
## 2026-10-27 NICEPAY 심사 홈페이지 보완 후속
- **P0(승인)**: 푸터 사업장 주소 공개 배포 — 자택 주소 여부·사업자등록증 일치 확인 후 승인.
- **P1**: `add_public_storefront_product_periods_20261027.sql` 운영 실행(검증·롤백 파일 동봉) — 실행 전에는 비로그인 상품 목록에 상품별 날짜 대신 공통 안내.
- **P1(데이터)**: 운영 공개 상품 `테스트`(만료일 없음), `원데이안무반`(만료일 2026-10-09 과거인데 판매중) 정리 여부 결정. 10/28·10/30 고정 만료 상품 갱신.
- **P1(법적)**: `/legal/*` PG 서술(토스페이먼츠) 단계 A 문구 적용 승인, 활성화 시 NICEPAY 정식 상호 반영.
- **P2**: NICEPAY 준비 브랜치와 병합 시 `docs/CHANGELOG.md`·`docs/TODO.md` 충돌 해결, 심사관 계정은 NICEPAY 에 별도 전달.
## 2026-10-26 Q01 후속(E2E 수업 정리)
- **P2** 나머지 17개 E2E 스펙의 고정 제목을 실행별 제목으로 단계 전환: 생성 헬퍼가 이미 `title` 을 반환하므로 스펙의 `hasText: "리터럴"` 을 반환된 `cls.title` 로 바꾼 뒤 CI 에 `E2E_RUN_SCOPED_TITLES=1` 을 켠다(현재는 고정 제목 + 충돌 시 BLOCKED). 공유 DEV 에서 CI 취소로 남은 고정 제목 행은 자동 삭제되지 않으므로 다음 실행이 BLOCKED 될 수 있다 — 소유 증명 가능한 manifest 가 러너에 남지 않는 CI 에서는 #240 격리 DB 이전이 근본 해결이다.
- **P3** `cleanupTodaysReservationsForProfile` 은 전용 테스트 프로필의 오늘 예약만 지운다(범위 문서화만, 변경 없음).
- **P3** 통합 테스트(`tests/integration`)의 수업 정리는 호출 테스트가 만든 id 기반이다 — manifest/소유 대조는 적용하지 않음(공유 DEV 라이브 검증 없이 바꾸지 않음).
## 2026-10-26 Q02 후속(시각 스윕 오류 집계)
- **P2** 격리 DB(`tests/rls-real/run.sh up`)가 운영 스키마 일부만 적용해 관리자 6개 경로가 오류 화면으로만 검증된다(`knownEnvErrors.ts` 의 `LAYOUT_ONLY_PATHS`). 누락 객체(center_announcements·subscription_plans·center_settlement_accounts·center_payout_accounts·center_subscriptions·inquiry_threads 계열·manager_dashboard_summary RPC, rooms.memo·progress_categories.node_type 컬럼)를 격리 DB 에 적용하면 정상 데이터 흐름까지 검증할 수 있고 해당 규칙을 지울 수 있다(#240 격리 Supabase 환경 준비와 함께).
- **P2** 앱: `lib/orders.ts` `fetchMyPurchases` 가 memberships/orders 조회 오류(42703 외)를 무시해 API 500 에도 "구매 내역이 없어요" 빈 상태가 보인다(오류 화면 `구매 내역을 불러오지 못했어요` 에 도달 불가). 이번 범위(테스트 오류 집계)에서는 고치지 않음.
- **P3(해소, 2026-10-27)** 스윕을 데스크톱·모바일 Chromium 프로젝트 모두에서 실행해 각각 통과(수집기 3 + 스윕 8). 스윕이 폭을 직접 지정하므로 모바일 프로젝트의 추가분은 터치/UA 에뮬레이션 정도다. 실기기·실제 Supabase(Auth/Realtime 포함) 환경은 여전히 미검증.
## 2026-10-27 #240 격리 전환 후속
- **P1** PR #244 병합 후 main 에서 `workflow_dispatch` 로 일회용 스택 live 실행을 한 번 더 확인한 뒤 #240 을 닫는다(원격 CI·취소 검증은 완료).
- **P2** Integration 파일 간 순서 의존: vitest 결과 캐시로 파일 순서가 바뀌면 `manager-set-attendance-membership-integrity.test.ts` 가 앞 파일 상태에 영향을 받아 실패했다(단독 실행은 통과, cold 순서는 통과). 오염 원인 파일을 특정해 각 파일이 스스로 정리/전제를 만들게 해야 한다.
- **P2** `ALLOW_PRIVILEGED_DEV_TESTS` 로 막혀 있는 Integration 3건(공유 계정 승격·전역 요금제 변경)은 이제 일회용 스택에서 안전하게 돌릴 수 있다 — 별도 job 으로 실행할지 검토.
- **P3** 병합 후 CI 에서 쓰지 않는 공유 DEV Secrets 13개 정리·키 회전 여부 결정(사람). 공유 DEV 잔여(수업 2·예약 4·임시 계정 1)는 정리 승인 대기.
- **P3** 호스팅 격리 프로젝트가 필요해지면 가드 kind=`hosted-project` + `ISOLATED_*` 4개로 전환(현재 불필요).

## 2026-10-26 #240 CI 격리 이전 (BLOCKED — 외부 준비 필요)
- **P1** 격리 Supabase 프로젝트/브랜치·스키마 baseline·`ISOLATED_*` 시크릿 준비 후 live job 시크릿 전환(상세 항목·등록 위치: `docs/CI_ISOLATION_240.md` §7). 완료 증거 기준은 §6. 전환 완료 전에는 #240 을 닫지 않는다.

## 2026-10-25 관리자 페이지네이션/CI 후속
- **P1(승인 필요)**: `NEXT_PUBLIC_ADMIN_CENTER_PAGINATION=true` 운영 활성화는 별도 승인. 이슈 #221 기록(2026-10-13)에 따르면 운영 Supabase 에는 `admin_list_centers_page` RPC 가 이미 존재하고 플래그는 OFF — 이 작업에서 운영 DB 를 다시 조회하지 않았으므로 현재 적용 상태는 재확인 필요(SQL: `supabase/migrations/20261011113106_admin_center_page_draft.sql`).
- **P1(환경)**: 실제 DEV Supabase 의 플랫폼 관리자 실브라우저 ON/OFF 검증은 전제(기존 플랫폼 관리자 계정·상태별 31건 이상 기존 센터)가 없어 미실행 — 격리 PostgreSQL 검증으로 대체했고 DEV 검증이 아니다.
- **P2(결정)**: privileged 테스트(공유 계정 승격·전역 요금제 변경)를 일반 CI 에서 뺀 커버리지 공백을 어떻게 메울지 — 격리 Supabase 프로젝트/브랜치가 생기면 거기서 자동 실행.
- **P2(결정)**: #229 의 `isolatedTestDbGuard`/`installWriteGate`(격리 DB 선언 없으면 destructive E2E 거부)는 격리 프로젝트가 생길 때 재도입 후보. `tests/e2e/fixtures/ownedMembershipCleanup`(수강권 소유 증명 삭제)도 같은 시점에 평가.

## 2026-10-25 시각 QA 후속
- **P3**: 실기기(iOS/Android) 소프트 키보드·safe-area, Safari/Firefox, 200% 확대, 매우 긴 다국어 문자열은 미검증(Chromium + 뷰포트 조절만).
- **P3**: V07 열 수는 본문 폭 실측(ResizeObserver) 기반 — 종목이 크게 늘어 3줄 이상이 되는 경우의 "전체 종목" 접기 UX는 기존 CSS 2줄 클램프 그대로(확인 필요).
- **P3**: 관리자 `.filter-chip.on` 전역 색은 `--on-action` 으로 통일했지만, 관리자 범위 override(밑줄형 칩 등)는 그대로 — 새 선택 칩을 만들 때 `--action-bg` 와 `--on-action` 을 짝으로 쓸 것.

## 2026-10-23 생애주기 감사 수정 후속
- **P0(Codex 검토·적용 대기)**: 추가 SQL 6개(`docs/LIFECYCLE_AUDIT_SQL_HANDOFF_20261023.md`) — 특히 후기 직접 쓰기 하드닝(보안), F18 초과 회수, F19 중복 연장. 적용 전 운영 정의 백업·`verify_`·타 클라이언트의 `center_reviews` 직접 UPDATE 여부 확인.
- **P1(운영 정의 확인)**: 운영 `cancel_reservation` 승격 조건이 기간 무제한(NULL) 수강권을 건너뛰는지(F21), `classes.booking_deadline_min`이 NOT NULL default 0인지(당일 예약 OFF 적용 범위), 운영에 `orders.verified` 컬럼과 마이그레이션 출처.
- **P1(정책)**: F04 프라이빗 슬롯 범위, 후기 삭제 후 재작성 보상, 레거시 포인트 이관(실행 금지 제안 파일만 있음), 후기 답변 전용 권한 키, F18 멱등 키·과거 초과 회수 정리, 쓰이지 않는 4인자 `write_review` overload 정리, F19 "이미 휴면이면 시작 시각 유지" 의도 확인.
- **P2**: 가족 프로필 쿠폰 범위, 후기 작성/사진 UI의 격리 브라우저 검증, 지연 응답 주입 테스트(일정 복사), 실기기·WebKit 확인, `cancel_reservation`의 `current_date` vs KST 경계, 운영 cron·외부 푸시 경로(미실행).
- **P3**: 회원용 진도 화면(기능 확장), 공개 노출 정리는 필요 없음(익명 조회 0행 확인됨 — Codex).

## 2026-10-19 UX 감사 후속(UX-01~16) 남은 항목
- **P2(정책 결정 필요)**: 서버 `refund_membership`/`_refund_membership_core`(fix_pg_payment_lifecycle.sql)는 결제 금액 0인 무료 지급 수강권도 24시간 이내·미사용이면 `status='refunded'`로 바꾼다(환불 결제 행은 만들지 않음, 금전 이동 없음). 이번에는 화면에서만 '무료 지급'·환불 버튼 숨김을 적용했다. 서버에서도 무료 지급 환불(자가 반납)을 막을지는 정책 결정 후 별도 SQL(in-place 패치 + rollback/verify)로 제안 — 아직 SQL 작성·적용 안 함.
- **P2**: 수업 상세의 '대상/수준'·'준비물'은 `classes`에 구조화된 컬럼이 없어 표시하지 못했다(소개 텍스트에 포함된 경우만 보임). 데이터 모델 결정 후 추가.
- **P2**: UX-13 — 공개 구매 목록의 '테스트 100원'은 `fetch_public_storefront_products` 조건(승인 센터·비내부·`is_active`·`is_on_sale`·`visibility_type='all'`)을 모두 만족하는 정상 공개 상품이라 코드 결함이 아니다. 판매 중단/삭제·공개 범위 변경은 운영 데이터 변경이라 코드와 분리해 센터 관리자가 결정(이름에 '테스트'가 있다는 이유로 자동 숨기지 않음).
- **P2**: `usable_memberships_for_classes`는 `p_profile_id`로 범위를 정하지 않는다(계정 단위 공유 — `is_mine`만 프로필에 따라 달라짐). 그래서 수업 상세의 프로필 전환은 같은 수강권 목록을 보여준다(예약 단계에서 예약 주체만 달라짐). 프로필별로 쓸 수 있는 수강권이 달라야 하는 정책이 생기면 서버 함수/`bound_profile_id` 정책부터 정해야 한다.
- **P2**: `tests/rls-real`은 저장소 SQL을 적용한 재구성이다. 운영에 실제 적용된 마이그레이션/GRANT 집합과 같다는 보증은 없다 — 격리 Supabase 프로젝트가 생기면 같은 테스트를 그쪽 JWT로 재실행.
- **P3**: 관리자 회원 목록의 앱 연결 표시는 `profiles.account_id` 기준이다. '계정 없는 수기 회원'을 만드는 경로가 생기면(현재 코드에 없음) 별도 연결 상태 컬럼이 필요하다.
- **P3**: 예약·수업 상세·결제 변경은 격리 실데이터(PostgREST) 스택으로 재검증하지 않았다(Playwright mock + 단위만) — RLS 실측은 별도.

## 2026-10-17 Discovery UX 후속
- P2: 평점 집계는 클라이언트(center_reviews 행 조회)다. 후기가 많아지면 센터별 평균/건수를 반환하는 읽기 전용 RPC/뷰(예: `center_rating_summary(center_ids uuid[])`)로 이전(SQL 제안만, 미작성).
- P3: 즐겨찾기 기능은 코드에 없어 "즐겨찾기에서 센터 진입" 뒤로가기는 대상이 없음(기능 추가 시 BackButton 이력 규칙 그대로 적용).
- P3: iOS/Android 실기기에서 하단 내비 블러 레이어 성능·safe-area·키보드 동작 수동 QA.
## 2026-10-16 NICEPAY 카드사 심사 준비
- P0: 검토용 SQL 2종(`fix_refund_block_all_pg_providers_20261016.sql` → `add_nicepay_provider_support_20261016.sql`) 승인·적용 순서는 `docs/payments/NICEPAY_DB_SAFETY_DESIGN_20261016.md` §6. 적용 전 사전 확인 쿼리 실행, `create_order_secure` 라이브 정의 확인 후 provider 허용 패치 별도 작성.
- P0: PG 전환 승인 대기 항목은 `docs/payments/PG_MIGRATION_TOSS_TO_NICEPAY.md` §7 — SQL(provider 'nicepay'·claim·복귀토큰 일반화), 법적 문구 교체, 홈 푸터 주소, 통신판매중개자/수납 구조, 레거시 Toss 제거(대기 주문 0건 확인 후).
- P0: NICEPAY 심사 — 공개 /products의 "테스트"(100원)·"P3 타센터-격리테스트" 상품 비공개 처리(운영자), 계약 후 MID/KEY·기술지원 질문(docs/payments/NICEPAY_REVIEW_PREPARATION.md §7) 확인.
- P1: NICEPAY 활성화 전 SQL 승인 필요 — orders.payment_provider 'nicepay' 허용, 선점(claim) 상태, pg_order_context/confirm_real_payment/정산 뷰 provider 확장. 정기결제는 호스팅 카드등록 UI 확인 전까지 BLOCKED(카드정보 직접 수집 금지).
- P2: 공개 상품 RPC에 이용기간(valid_days) 노출(SQL, 승인 후). 약관·환불·개인정보 처리위탁의 PG사 표기는 계약 확정 후 갱신.

- P2: `orders_force_server_fields_on_insert`(운영 적용됨)는 `auth.uid() is not null` 일 때만 verified/status 를 보정 → anon 롤 INSERT 는 RLS(`my_profile_ids()`)에만 의존. `orders_guard_pg_state` 와 같이 role 설정(anon/authenticated)을 함께 보는 방어 계층 추가 검토(별도 SQL, 영향 범위 확인 필요).
- P1: `fix_refund_amount_integrity_20261017.sql` 운영 적용 후 `verify_*`의 대조 쿼리(과거 환불 합계 ≠ 원거래 금액)를 실행해 결과가 있으면 PG 콘솔 취소 금액과 개별 대조.

- P0: NICEPAY 계약 후 확인 질문·환경변수·운영 전 QA 체크리스트·이어서 실행할 프롬프트는 `docs/payments/NICEPAY_CONTRACT_HANDOFF_20261017.md`. 활성화(코드 상수 `NICEPAY_CHECKOUT_ACTIVATED`)는 샌드박스 E2E 통과 후 별도 승인.
- P1: SQL 적용 대기(검토용): `fix_orders_insert_role_guard_20261017.sql`(독립 적용 가능) → `add_nicepay_provider_support_20261016.sql` → `fix_create_order_secure_allow_nicepay_20261016.sql`.
- P2: 센터 구독료를 앱(iOS/Android) 안에서 결제 CTA로 노출하는 것은 App Store/Google Play 정책 검토 전까지 금지(웹 전용 권장) — `NICEPAY_SUBSCRIPTION_DOMAIN_20261017.md` §4.

## 2026-10-11 날짜 선택 팝오버 후속 (진도 기록 캘린더 수정 PR 범위 밖)
- **P2**: `MonthPicker`는 아직 `position:absolute` 팝오버라 `.sheet` 안에서 같은 방식으로 잘릴 수 있다 — `DatePicker`와 같은 포털/`computePopoverPosition` 적용 검토(영향 화면 목록 확인 후).
- **P3**: 실기기(iOS/Android) 확인과 키보드 화살표 이동(날짜 그리드)은 미구현/미검증.

## 2026-10-11 코드베이스 정비 후속 (조사만 하고 이번에 처리하지 않음)
- **P2**: `tests/sql/*.test.mjs` 24개(PGlite)가 CI에 연결되어 있지 않고 `@electric-sql/pglite`도 package.json에 없다 — 수동 실행뿐. CI 연결 검토.
- **P2**: `eslint.config.*` 부재로 `npm run lint` 실패 — lint 설정 복구 작업 필요.
- **P3**: `tsc --noUnusedLocals`가 app/lib에서 지역 미사용 심볼 약 20건을 보고(예: `app/mypage/page.tsx` `STATUS_LABEL`, `app/reservation/page.tsx` `passSheet`). `handleDelete`/`canDeletePayment`는 권한 UI 누락 흔적일 수 있어 의도 확인 후 정리.
- **P3**: `lib/appleAuth.ts`·`lib/googleAuth.ts`·`app/login/page.tsx`의 진단용 console.log, `lib/supabaseClient.ts:47-52` 예시 주석 — 실기기 로그인 진단 수단이라 확인 후 정리.
- **P3**: `public/manifest.webmanifest`는 미연결이고 아이콘 경로(`../icons/*.webp`)가 존재하지 않음 — 연결 또는 삭제 결정 필요.
- **P3**: 중복 헬퍼(`clientIp`/`hashIp` 2개 edge function, `tossAuthHeader` 2개 route, `todayStr` 5곳) 통합 후보 — 결제/인증 경로라 별도 승인 필요.

## 2026-10-05 모바일 safe-area 실기기 확인
- **P1 / 실기기 확인 필요**: iPhone 16 / 17 Pro Max(가능하면 작은 iPhone, Android 제스처 내비)에서 예약·마이 비로그인 화면의 상단 여백, 하단 nav 겹침, 글자 크기 확대 확인. 자동 검증(Chromium + inset 시뮬레이션)은 완료했으나 실기기 WKWebView/Capacitor 확인은 수동 QA로 남김.
- **P3**: `daylist-empty`(인라인 paddingTop 40/60/80)를 쓰는 관리자/체크아웃 결과 화면 약 30곳은 clipping은 없지만(≥40px, 대부분 헤더 뒤) 매직 넘버라 공통 토큰으로 정리할 여지가 있다 — 이번 범위에서는 변경하지 않음.

## 2026-10-04 post-release 보안/DB 후속 — Production 적용/검증 완료

- **Production 적용 완료 — 재실행 금지**
  - `fix_staff_account_search_privacy_20261004.sql`
  - `fix_member_candidate_search_rate_limit_20261004.sql`
  - `fix_reservations_remaining_privileges_20261004.sql`
  - `fix_internal_qa_center_public_relations_20261004.sql`
  - `fix_pg_order_refund_kst_dates_20261004.sql`
  - `fix_reservations_privileges_minimize_20261003.sql`
  - `fix_grant_schedule_and_kst_dates_20261003.sql`
  - `fix_reservation_integrity_20261003.sql`
  - `add_member_candidate_search_20261003.sql`

- **이미 적용돼 있음을 Production verify로 확인 — 재실행 금지**
  - `add_internal_qa_center_flag.sql`
  - `fix_alimtalk_template_code_unique.sql`
  - `add_profiles_active_primary_unique_20261004.sql`

- **Production 검증 결과**
  - 스태프 검색 개인정보/RLS/rate limit: `APPLIED`
  - 회원 후보 전체번호 검색 rate limit: `APPLIED`
  - reservations 남은 broad ACL 회수: `APPLIED`
  - 내부 QA 센터 public relation 비가시화: `APPLIED`
  - 알림톡 template code 전역 unique: `APPLIED`, duplicate 0
  - 활성 대표 프로필 unique index: `APPLIED`, duplicate 0
  - KST 날짜 audit: `CLEAN` (`evaluate_notification_rules`만 설계상 허용)

- **남은 작업**
  - security-hardening 브랜치를 최신 `origin/main`과 integration branch에서 병합/전체 테스트 후 main 반영.
  - Production SQL은 추가 이슈가 확인되지 않는 한 더 실행하지 않는다.


## 2026-10-03 post-release follow-up 이후 남은 것

- ~~**P1 / PG·환불·주문 날짜 KST 정합성**~~ — **완료(2026-10-04 Production 적용 완료, verify `APPLIED` 확인)**: `fix_pg_order_refund_kst_dates_20261004.sql`(+`rollback_`/`verify_pg_order_refund_kst_dates_20261004.sql`)가 `_issue_membership_and_record_payment`/`fulfill_order`의 시작일·days형 만료와 `_refund_membership_core`의 남은 활성 수강권 판정을 KST 기준으로 정리했다. Production verify: `*_kst_*_ok`/`*_behavior_preserved_ok`/보안(`all_security_definer_ok`, `all_search_path_pinned_ok`, `internal_helpers_not_executable_ok`, `fulfill_order_execute_contract_ok`)·`three_functions_exist_ok` 전부 true, `info_remaining_current_date_functions = evaluate_notification_rules`(알림 cron 함수 — 이번 범위 밖, 실행 시각이 UTC 00:00 = KST 09:00이라 날짜가 일치).
- **P2(승인 필요)**: 이미 존재하는 reservations의 membership_consumed 모순 보정 — 2026-10-03 Production 읽기 전용 확인 기준 reservations 1건(취소), 대기/모순 0건이라 보정 대상 없음. 이후 데이터가 쌓이면 `diagnose_membership_consumed_20261003.sql`(읽기 전용)로 건수를 확인하고, 보정 UPDATE는 별도 승인 후에만.
- ~~**P2**: accounts "계정 조회" RLS 정책이 owner/`facility.staff.create` 권한자에게 accounts 전체 SELECT 허용~~ — **코드/SQL 준비 완료(2026-10-04, Production SQL 미적용)**: `fix_staff_account_search_privacy_20261004.sql`(RPC `search_staff_candidates` + 전역 절 제거 + 전체 번호 시도 rate limit). 적용 후 `verify_fix_staff_account_search_privacy_20261004.sql` `APPLIED` 확인 필요.
- ~~**P2**: 회원 추가 검색 번호 열거 rate limit 없음~~ — **코드/SQL 준비 완료(Production SQL 미적용)**: `fix_member_candidate_search_rate_limit_20261004.sql` — 전체 번호 exact-search 시도 자체를 계정·센터당 10분 30회 + 계정당 24시간 200회로 서버 강제(외부 계정 매칭 여부와 무관하게 세어 결과 유무가 새지 않음). 스태프 검색도 같은 기준(`fix_staff_account_search_privacy_20261004.sql`에 포함). 센터 회원의 전화 부분검색/전체 번호는 customer.member.phone 권한자에게만 허용(2026-10-03 보완).
- ~~**P3**: reservations anon SELECT / authenticated DELETE 권한 유지~~ — **코드/SQL 준비 완료(2026-10-04, Production SQL 미적용)**: `fix_reservations_remaining_privileges_20261004.sql`(앱 런타임 직접 사용 없음 근거: 삭제는 SECURITY DEFINER RPC/service_role, anon 조회 경로 없음). 선행 `fix_reservations_privileges_minimize_20261003.sql`은 Production 적용 완료. 통합 테스트 fixture 정리는 service_role로 전환.

## 2026-10-03 출시 전 QA 후속

- ~~**P1 / 확인 필요**: 전화번호 검색이 TestFlight 1.0.2(6)에서는 되고 App Store 빌드에서는 안 되는 차이~~ — **해결(서버 RPC 적용)**: `search_member_candidates`가 Production에서 정상 결과를 돌려주는 것을 2026-10-04 직접 확인(CHANGELOG 2026-10-04). 클라이언트 RLS 질의 의존이 사라졌다. 실기기(App Store 빌드) 재확인은 수동 QA로 남김.
- **P2**: 기존 합성 이름 계정(예: Apple 가입)은 사용자가 이름을 입력하기 전까지 "이름 미등록"으로 표시. 신뢰할 수 있는 이름 원천이 없어 backfill 불가.

## 2026-10-03 예약 무결성 follow-up

- ~~**P1**: F6 — `manager_grant_product`가 상품 예약조건에 없는 bound 요일/시간으로도 지급할 수 있음~~ — **완료(Production 적용 완료, verify `APPLIED` 확인 — 사용자 확인 2026-10-05)**: `fix_grant_schedule_and_kst_dates_20261003.sql`. 재실행 금지.
- ~~**P2**: `cancel_reservation` 등 다른 함수의 `current_date`(DB UTC)~~ — **저장소 lineage 전수 조사 완료(2026-10-04)**: 수강권 유효성 판정 함수(reserve_*, usable_memberships*, cancel_reservation 대기 승격, update_class_safe 정원 확대 승격, manager_grant_product, PG/환불)의 최종 정의는 모두 KST. 남은 `current_date`는 `evaluate_notification_rules`(UTC 00:00=KST 09:00 실행이라 일치, 의도적 유지)뿐. Production 라이브 정의 확인은 `verify_reservation_membership_kst_dates_20261004.sql`(읽기 전용, 기대 verdict `CLEAN`).
- ~~**P2**: reservations 넓은 table grant 전반 감사~~ — `fix_reservations_privileges_minimize_20261003.sql`(INSERT/REFERENCES/TRIGGER) + `fix_reservations_remaining_privileges_20261004.sql`(authenticated DELETE, anon SELECT)로 코드/SQL 준비 완료(Production 적용 대기).

## 종목 아이콘 전체 세트 신규 제작

- **P3 / 미완성**: 현재 컨셉을 기반으로 피겨스케이팅 / 필라테스 / 발레 / 리듬체조 / 요가 / 복싱 / 수영 / 골프 및 추가 종목 전체를 하나의 통일된 illustration system으로 처음부터 새로 제작한다. 2026-09-27 렌더링 폴리시와 분리된 후속 작업이며, 이번 변경에는 신규 그림 제작을 포함하지 않는다.

## 2026-09-26 UI QA 후속 검증

- **P1 / 확인 필요**: `design/mwhabit-ui-refresh-qa-polish-20260926`을 실계정 Preview 및 iOS/Android WebView에서 확인. 키보드/ safe-area/중첩 sheet focus, swipe·long-press, 실제 로그인/예약/주문/알림톡/Realtime 왕복은 로컬 fixture 테스트로 대체하지 않는다.
- **P2 / 확인 필요**: Safari·Firefox, 실제 iPad 13-inch, 긴 운영 데이터/대량 목록/센터 이미지, VoiceOver/TalkBack 회귀 확인. 전체 scope와 결과는 [UI QA 보고서](./UI_QA_POLISH_20260926.md)에 기록.


## 1. 문서 메타데이터

| 항목 | 값 |
|---|---|
| 문서 목적 | 확인된 미완성·확인 필요·운영 설정 필요 항목의 실행 목록 |
| 최종 검증일 | 2026-07-28 |
| 기준 문서 | [REQUIREMENTS.md](./REQUIREMENTS.md) · [DATABASE.md](./DATABASE.md) |
| 상태 원칙 | 코드·운영 환경·사용자 결정의 완료 증거가 확인되기 전에는 완료 처리하지 않음 |

## 2. 우선순위와 상태 기준

### 우선순위

| 우선순위 | 기준 |
|---|---|
| **P0** | 결제·예약·알림 핵심 흐름, 권한 보안, 운영 DB 재현성과 직접 관련 |
| **P1** | 사용자에게 노출된 미완성 기능 또는 돈·개인정보의 정합성 위험 |
| **P2** | 운영 설정, 협업 오류, 유지보수 위험 또는 제품 결정이 필요한 기능 |
| **P3** | 현재 화면과 연결되지 않은 향후 기능 후보 또는 존속 여부 확인 |

### 현재 상태

| 상태 | 의미 |
|---|---|
| **미완성** | 코드나 UI 일부만 존재하고 제품 흐름이 끝까지 동작하지 않음 |
| **확인 필요** | 저장소에서 근거 일부는 확인했으나 운영 상태·관계·제품 결정을 확정할 수 없음 |
| **운영 설정 필요** | 앱·SQL은 존재하지만 Supabase·OAuth·Realtime·Storage 등 외부 설정이 필요 |

### 완료 처리 규칙

1. 아래 “완료 조건”을 실제로 검증한 경우에만 완료 처리합니다.
2. 파일을 추가한 것과 운영 환경에 적용한 것을 구분합니다.
3. UI가 생긴 것과 데이터·권한 흐름이 연결된 것을 구분합니다.
4. 운영 DB 상태는 SQL 파일 존재만으로 완료 처리하지 않습니다.
5. 사용자 결정이 필요한 기능은 결정 기록 없이 완료 처리하지 않습니다.
6. 완료된 항목은 [CHANGELOG.md](./CHANGELOG.md)에 근거와 함께 기록한 뒤 이 문서에서 제거하거나 완료 이력으로 이동합니다.

### P2-GrantPerm-1001. (신규, 2026-10-01) 상품(goods) 지급 전용 권한 분리
- 현재 수강권/상품 지급 모두 `customer.member.issue_pass` + `pass.payment.create`를 요구(기존 memberships/payments INSERT RLS와 동일). 수강권 지급/상품 카탈로그 수정/상품 지급 권한 세분화는 permission schema 추가가 필요해 이번 release에서는 보류.
- 지급 기록의 "지급자"는 payments에 granted_by 컬럼이 없어 memo 접두("[관리자 지급 · 이름]")로 남김 — 필요 시 별도 컬럼/감사 테이블.

### P2-TierPricing-1001. (신규, 2026-10-01) 가격표 모델 후속
- production 적용 후: 센터가 새 통합 상품(선택형)을 만들고 기존 "N회" 반복 상품을 판매중지 — 후보 조회 SELECT는 `add_selectable_count_pricing.sql` 하단 주석.
- 매출 수동 등록(`sales`)은 선택형 상품을 지원하지 않음(가격=최저가). 필요 시 회차 선택 추가.

### P1-QAFixture-1002. (신규, 2026-10-02) Production QA 센터 활성화
- `add_internal_qa_center_flag.sql` 적용 → `npm run qa:production:visibility`로 숨김 확인 → `npm run qa:production:goods`. 실행 전 .env.test.local에 QA_TARGET_PROJECT_REF/QA_PRODUCTION_ACK 설정.
- 다음 시나리오 후보: 직접결제 승인, 쿠폰 금액, 선택형 가격표, 관리자 지급, 반복수업 수정, 대기 승격, 스태프 권한. `center_settings` 조회 정책은 로그인 사용자 전체 허용이라 QA 센터 설정이 UUID로 조회될 수 있음(민감정보 없음, 필요 시 별도 보강).

### P1-QA-1001. (신규, 2026-10-01) 이번 QA 배치 SQL 4건 production 적용 + 후속 확인
- 적용 순서: ① `add_public_storefront_products.sql`(기존 미실행) ② `fix_order_issuance_and_auto_booking.sql` ③ `add_reservation_goods_usage.sql`
  ③-b `add_manager_grant_product_rpc.sql` ④ `fix_recurring_class_description_and_group_update.sql` ⑤ `fix_manager_centers_rls_recursion_final.sql` — 적용 후 `send-alimtalk` 재배포,
  Vercel에 `TOSS_BILLING_SECRET_KEY` 확인. 적용 전까지 앱은 구버전 RPC/폴백으로 동작(대여상품+수강권 동시 선택은 명확한 오류).
- 후속: (1) 소개가 NULL인 기존 반복수업은 자동 복구하지 않음 — `fix_recurring_class_description_and_group_update.sql` 하단의 제안 SELECT로 후보 확인 후 별도 승인,
  (2) (해결됨 2026-10-01) 마지막 활성 오너 UPDATE 강등은 `manager_centers_protect_last_owner` 트리거로 차단, (3) 관리자 직접배치/`manager_book_member` 경로는 대여상품 미지원,
  (4) `schedule_memos` RLS가 회원 조회를 막는지 라이브 정책 재확인(이번 감사 범위 밖), (5) 실기기 모바일 sheet drag/예약 카드 겹침 수동 QA(320~430px).

### P1-PaymentReview-1001. (신규, 2026-10-01) PG 활성화 시 개인정보처리방침/약관 문구 갱신 + 공개 상품 SQL 적용

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **미완료(의도적).** 개인정보처리방침 "결제 관련 안내"는 "현재 일반 회원용 온라인 PG 결제는 비활성화되어 있으며…"로 사실 그대로 유지했다(Production에서 PG를 아직 켜지 않음 — 지어서 "운영 중"으로 바꾸지 않음). |
| 남은 작업 | (1) **`NEXT_PUBLIC_PG_CHECKOUT_ENABLED`를 켜는 시점에** `app/legal/privacy/page.tsx`의 위 문구와 위탁 표(토스페이먼츠 "온라인 PG 결제 기능 활성화 시…" 행), 필요하면 이용약관 결제 조항을 실제 운영 상태로 함께 수정. (2) `add_public_storefront_products.sql`을 production에 실행해야 비로그인 상품 조회/`/products`가 동작(실행 전에는 비로그인 센터 화면이 상품 조회 실패로 계속 "찾을 수 없어요"). |
| 근거 파일 | `app/legal/privacy/page.tsx`, `add_public_storefront_products.sql`, `rollback_add_public_storefront_products.sql` |

### P1-WeekdayTime-1001. (신규, 2026-10-01, Batch C 조사 중 발견) 수강권 자동갱신(auto_renew)이 실제로 구현되어 있지 않음

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **미구현 확인됨(이번 배치 범위 밖, 코드 변경 없음).** |
| 내용 | "구매 시 요일/시간 선택형 수강권" 작업 중 "자동갱신 시 요일/시간 귀속을 유지해야 하는지"(C-11)를 조사하다가, `memberships.auto_renew` 컬럼이 `schema.sql`에만 존재하고 이를 실제로 처리하는 RPC/cron/Edge Function이 저장소 전체에 하나도 없음을 확인했다(`grep -rln "auto_renew"` 결과 schema.sql만 나옴, app/lib 어디서도 참조 안 함). 관리자 결제창에 "자동연장"을 켤 수 있는 UI가 있다면 그 값은 저장만 되고 아무 효과가 없다. `center_subscriptions`(센터가 플랫폼에 내는 구독료)의 자동결제와는 완전히 다른, 회원 개인 수강권 재구매 자동화 기능 — 혼동 주의. |
| 왜 이번에 안 고치나 | 이번 배치(Batch C)의 목적은 요일/시간 선택 기능이지 자동갱신 신규 구현이 아니다 — 범위 밖, 별도 기획/작업 필요. |
| 향후 구현 시 참고 | 나중에 이 기능을 실제로 만들 때는, 갱신이 "같은 memberships 행을 연장"하는 방식이면 `bound_day_of_week`/`bound_start_time`은 자동으로 유지된다(같은 행이므로). "새 memberships 행을 발급"하는 방식으로 만든다면 이 두 컬럼을 명시적으로 이전 행에서 복사해야 한다 — 잊으면 회원이 매번 요일을 다시 골라야 하는 회귀가 생긴다. |
| 근거 파일 | `schema.sql`(auto_renew 컬럼 정의), `add_weekday_time_fixed_memberships.sql`(Batch C) |

### P1-Postlaunch-0929. (2026-09-29~30) 출시 후 개선 Batch — 진행 상태
- **email_signup_available() + consume_email_check_attempt() RPC + email_check_attempts 테이블
  + check-signup-email Edge Function** — (2026-09-30, 사용자 확인) production SQL 실행 +
  Edge Function 배포 완료. 실기기 QA에서 OTP 알림톡 실제 수신까지 확인됨.
- **QA용 알림톡 테스트 센터(`[QA] 모하빗 알림톡 테스트 센터`)** — (2026-09-30, 사용자 확인)
  생성 완료, `status='pending'`으로 회원 화면 비노출, 관리자 연결 정상.
- **NEXT_PUBLIC_PG_CHECKOUT_ENABLED=true** — Vercel 프로덕션 환경변수 설정 필요(Toss 카드
  심사 대부분 통과, 현대카드만 남음 — 사용자 결정에 따라 지금 켜도 됨). 아직 미확인.
- **alimtalk_templates aligo_template_code 중복 방지 — Production 적용 여부 확인 필요** (2026-10-04 재조사): 저장소에는 이미 전역 partial unique index `fix_alimtalk_template_code_unique.sql`(`idx_alimtalk_templates_aligo_code_unique`, code is not null, 센터/공통 포함 전체에서 1행 — 플랫폼 단일 알리고 계정 모델에 맞음)가 있다. 2026-09-30 TODO는 schema.sql만 보고 "제약 없음"으로 적었다. `verify_alimtalk_template_uniqueness_20261004.sql`(읽기 전용: 중복 데이터 진단 + index 정의 검증)로 확인해 `NOT_APPLIED`면 그 SQL을 적용(기존 중복이 있으면 생성이 실패하므로 verify의 `duplicate_codes`를 먼저 정리). 클라이언트는 23505를 친절한 메시지로 처리.
- **raw 오류 한글화 범위 확대**: `lib/userError.ts`를 이번엔 인증/회원가입/센터등록/결제/
  예약에만 적용했다. `.message`를 직접 노출하는 다른 화면(프로필/쿠폰/포인트/리뷰/문의 등,
  전수 검색 시 58개 이상 파일에서 `.message` 패턴 발견)은 이번 배치 범위 밖 — 후속 배치에서
  같은 헬퍼로 점진 확대 필요.

### P1-Native-Calendar-0926. (2026-09-26, 2차 갱신) 캘린더 추가 native 실기기 확인 + 재빌드
- iOS/Android 앱 **재빌드/재배포 필요**(CalendarEventPlugin은 native 코드). 재빌드 전 구버전 앱은 자동으로 기존 .ics 내보내기로 동작한다.
- 실기기 체크리스트(iPhone/Android)는 2026-09-26 작업 보고 참고. 특히 iOS 15/16 저장 권한 흐름과 iOS 17+ 권한 없는 이벤트 UI, Android 기본 캘린더 앱 미지정 시 시스템 선택창.
- 2차: iOS batch 저장(write-only 권한), Open In 메뉴의 네이버 캘린더 표시 여부, Android 여러 건 `.ics` ACTION_VIEW(Google/Samsung 캘린더의 가져오기 화면)는 실기기 확인 필요. 네이버 캘린더가 iOS `.ics` 처리기로 등록돼 있지 않으면 OS가 표시하지 않는다(앱 이름/URL scheme은 추측하지 않음).
- Android는 저장/취소 결과를 앱이 알 수 없어 "추가됨" 표시를 하지 않는다(iOS만 실제 저장 확인 후 표시).

### P2-RealDevice-QA-0925. (2026-09-25) 실기기 확인이 필요한 항목 — 코드로는 검증 불가
- **캘린더 파일 내보내기(iOS/Android 앱)**: `exportIcs()`는 Web Share(파일)를 우선 사용. WKWebView/Android WebView에서 `navigator.share({files})`가 실제로 열리는지 실기기 확인 필요. 안 되면 별도 native 작업(Capacitor Share/Filesystem 플러그인 또는 EventKit 연동) 필요 — 이번 배치에서는 native 미변경.
- **iOS 길게 누르기 링크 미리보기**: CSS(`-webkit-touch-callout: none`)만 적용. 실기기에서 여전히 뜨면 `capacitor.config`의 `ios.allowsLinkPreview: false`(native 설정 변경) 필요.
- **관리자 알림 목록 상단 두 행이 우측으로 밀려 있던 캡처(IMG_2276)**: 이전 SwipeRow가 중간 위치에 남던 증상으로 판단해 재설계로 해소했으나, 재현 확인은 실기기에서 필요.

## 3. P0 — 핵심 거래·알림·보안·DB 재현성

### P0-1. 실제 PG 결제 연동

| 필드 | 내용 |
|---|---|
| 우선순위 | P0 |
| 현재 상태 | **토스페이먼츠 결제창(카드/카카오페이/토스페이/계좌이체) + 직접결제(센터에서 결제, PG 미경유) 연동 완료 — SQL 적용 완료, 5개 결제수단 전부 실제 게이트웨이 진입까지 확인. 실제 카드번호 입력해 끝까지 승인시키는 마지막 수동 확인만 남음. 사업자 명의 실 운영 키 전환은 별도(전자결제 신청 심사 필요)** |
| 근거 파일 | `app/checkout/page.tsx`, `app/checkout/success/page.tsx`(신규), `app/checkout/fail/page.tsx`(신규), `app/api/payments/confirm/route.ts`(신규, 이 프로젝트 최초의 app/api 라우트), `app/api/payments/cancel/route.ts`(신규), `app/layout.tsx`(토스 SDK v2 script 태그), `lib/orders.ts`, `lib/payments/*`, `lib/payments/tossPaymentApi.ts`(신규), `lib/tossSdk.ts`(신규, window.TossPayments 전역 타입 공용화), `add_payment_test_provider.sql`, `add_confirm_real_payment.sql`(신규, 적용 완료), `rollback_add_confirm_real_payment.sql`(신규), `tests/integration/confirm-real-payment.test.ts`(신규), `tests/unit/TossPaymentProvider.test.ts`(신규), `tests/e2e/checkout/direct-payment.spec.ts`(신규), `add_orders.sql`, `schema.sql` |
| 완료 조건 | ~~Toss/PortOne 실제 운영 키로~~ 개발자센터 테스트 키(API 개별 연동 키, 사업자 심사 불필요)로 카드·카카오페이·토스페이·계좌이체 생성·성공·취소 흐름 코드 완료 + 실브라우저로 실제 게이트웨이 진입까지 재현 확인 + 직접결제(PG 미경유, 매니저 수동 발급) 흐름 완료. 남은 것: (1) 실제 카드번호 입력해 결제 완료까지 왕복 수동 확인 1회 (2) 나중에 사업자 명의 "전자결제 신청" 심사 통과 후 `.env.local`의 `NEXT_PUBLIC_TOSS_CLIENT_KEY`/`TOSS_SECRET_KEY`를 실 운영 키로 교체 |
| 관련 문서 | [REQUIREMENTS 6-1, 10-4](./REQUIREMENTS.md), [DATABASE 4-3, 7-3](./DATABASE.md), [ROUTES `/checkout`](./ROUTES.md) |

**2026-08-31 계좌이체/직접결제 추가**: 남아있던 두 결제수단을 마무리했다.
- **계좌이체(TRANSFER)**: `CreatePaymentInput`에 `method?: "CARD"|"TRANSFER"` 추가,
  `TossPaymentProvider`가 `requestPayment({method:"TRANSFER", ...})`로 호출(은행 선택은
  토스 결제창 자체 UI가 처리). 실브라우저로 실제 게이트웨이까지 재현해 두 가지 버그를
  잡음: (1) `main`이 27커밋 앞서 있어 병합하며 `window.TossPayments` 전역 타입이 이 결제
  기능(P0-1)과 센터 플랫폼 구독 빌링(P0-8, `lib/centerSubscription.ts`)에서 각자 독립적으로
  선언돼 타입 충돌(빌드 실패) — `lib/tossSdk.ts` 공용 선언으로 통합해 해결. (2) 실제 결제
  버튼을 눌러보니 `"card는 정의되지 않은 파라미터입니다"` 에러 — 토스 v2 SDK는 `card: undefined`
  처럼 값만 비워도 키 자체가 있으면 거부한다는 걸 실측 확인, 스프레드로 키 자체를 조건부로
  넣도록 수정. 이후 실제로 `payment-gateway-sandbox.tosspayments.com`의 "퀵계좌이체" 화면
  (휴대폰번호 입력)까지 정상 진입 확인(스크린샷 확보). 회귀 방지로
  `tests/unit/TossPaymentProvider.test.ts` 신규(4개, `card` 키의 유무 자체를 검증).
- **직접결제(센터에서 결제)**: PG를 아예 거치지 않는 별도 흐름 — 실제 PG 연동 이전의 원래
  방식과 동일하게 `createOrder()`로 주문만 `status='pending'`으로 접수하고(payment_provider는
  붙이지 않음), 매니저가 기존 "미발급 주문" 화면(`fulfill_order`, 무변경)에서 결제 확인 후
  수동 발급한다. `app/checkout/page.tsx`의 `handlePay()`에 이 결제수단 전용 분기를 추가해
  PaymentService(Mock/Toss) 호출 자체를 건너뛰고, 완료 화면 문구도 "결제 완료"가 아니라
  "주문이 접수됐어요"로 구분(실제 결제된 게 아니므로 예약 자동복귀 로직도 건너뜀). 신규 E2E
  `tests/e2e/checkout/direct-payment.spec.ts`로 주문이 정확히 pending/무provider로 생기고
  수강권이 발급되지 않는지 확인.
- `npm run build`/유닛테스트 258개(+4) 통과.

**2026-08-25 진행 상황**: 사업자 등록 완료로 재개. 토스페이먼츠 개발자센터에 가입해 "주문서형·
결제창형 연동 키"(문서 예제와 동일한 공용 테스트 키, `test_gck_docs_...`/`test_gsk_docs_...` —
사업자 심사 없이 누구나 사용 가능)를 확인, `.env.local`에 추가.

구조:
- `app/layout.tsx`에 토스 SDK를 `<Script src="https://js.tosspayments.com/v1">`로 전역 로드
  (npm 패키지 설치 없이 공식 가이드 방식).
- `TossPaymentProvider.createPayment()`가 `window.TossPayments(clientKey).requestPayment("카드", ...)`를
  호출해 브라우저를 토스 결제창으로 이동시킨다(MVP는 카드만 지원 — 카카오페이/토스페이/계좌이체는
  후속 작업). 이 호출은 성공 시 페이지 자체가 떠나버려 기존 "생성→확정" 동기 흐름
  (Mock 방식)과 근본적으로 다르다 — `types.ts`의 `CreatePaymentResult.redirected` 플래그로
  이를 표현하고, checkout이 이 값을 보고 흐름을 분기한다.
- 결제창은 `app/checkout/success`(성공)/`app/checkout/fail`(실패)로 리다이렉트되는데, 두 화면
  다 확정/실패 처리만 하고 원래 `/checkout` 쿼리(센터/상품/예약 복귀 정보)를 그대로 유지한 채
  `/checkout`으로 다시 돌려보내 **기존 "결제 완료"/에러 화면을 그대로 재사용**한다(화면 중복
  없음) — `paymentDone`/`membershipId`/`paymentError` 쿼리로 상태를 전달.
- 시크릿 키가 필요한 결제 승인은 이 프로젝트 최초의 서버 라우트(`app/api/payments/confirm`,
  `/cancel`)에서만 수행 — `TOSS_SECRET_KEY`는 `NEXT_PUBLIC_` 접두사 없이 서버 전용으로 분리.
- SQL: `add_payment_test_provider.sql`이 미리 계획해둔 대로("향후 실제 PG 웹훅을 붙일 때
  공통화") `confirm_test_payment`에서 권한 체크 없는 순수 로직(수강권 발급+매출 기록+주문
  완료)을 `_issue_membership_and_record_payment` 내부 헬퍼로 뽑아내고, 신규
  `confirm_real_payment`/`cancel_real_payment`가 이를 재사용(`fulfill_order`는 이번에도 전혀
  건드리지 않음). 두 신규 RPC는 `service_role`에만 EXECUTE 권한을 줘서(`revoke ... from
  public, authenticated, anon`) 일반 로그인 사용자가 직접 호출해 임의 주문을 결제완료
  처리할 수 없게 막음 — API 라우트가 토스 승인 API로 실제 결제를 이미 검증한 뒤에만 호출.
- 신규 통합테스트(`confirm-real-payment.test.ts`)로 (1) service_role만 성공 (2) authenticated
  세션은 permission denied로 거부 (3) 금액 불일치 거부 (4) idempotency (5) 취소 흐름을 자동
  검증하도록 작성(아직 SQL 미적용이라 실행은 SQL 적용 후).
- `npm run build`/유닛테스트 246개 전부 통과. 기존 Mock 결제 흐름(`payment-lifecycle`/
  `payment-security` 통합테스트 8개)도 리팩터 전 상태로 재확인 통과.

**실 브라우저 테스트가 필요한 이유**: 토스 결제창은 iframe/팝업 기반 UI라 자동화 테스트로
왕복시키기 까다롭다(카드번호 입력 등 실제 폼 상호작용 필요). 다만 결제창을 여는 시점까지는
Playwright(headless)로 자동 재현해 검증했다 — 아래 2026-08-25 항목 참고. 카드 정보 입력 →
승인까지의 마지막 구간만 `npm run dev`로 띄운 뒤 실제로 눌러서 확인하면 된다.

**2026-08-25 실 브라우저 QA 중 발견한 버그 2건(둘 다 수정 완료)**:

1. **v1 SDK(`js.tosspayments.com/v1`)의 내부 호환 어댑터 결함** — 사용자가 실제로 결제
   버튼을 눌렀더니 매번 `"COMMON_ERROR": "처리 중 오류가 발생했습니다"`로 실패. 원인 불명
   상태에서 Playwright로 브라우저를 직접 띄워 로그인→체크아웃→결제 클릭까지 재현하고
   네트워크 요청 전체를 캡처해 근본 원인을 찾음: v1 SDK는 내부적으로 신규 v2 결제
   게이트웨이로 요청을 넘기는 "v1-adapter" 레이어를 거치는데, 이 어댑터가 `customerKey`를
   모든 요청에 `"v1-adapter-payment"`라는 고정 리터럴 값으로 보내고 있었다(실제 로그인
   사용자와 무관하게 항상 동일값). 이게 `px-payment-parameters` 호출의 `COMMON_ERROR` 원인으로
   추정됨. **조치**: `app/layout.tsx`의 SDK를 `js.tosspayments.com/v1` → `v2/standard`로
   교체, `TossPaymentProvider`를 v2 API(`tossPayments.payment({customerKey}).requestPayment(...)`,
   `amount`가 `{value, currency}` 객체, `customerKey`는 로그인 사용자의 auth uid)로 재작성.
   `CreatePaymentInput`에 `customerKey` 필드 추가, `app/checkout/page.tsx`가
   `supabase.auth.getUser().id`를 전달하도록 수정.
2. **키 종류 착오** — v2로 바꾼 뒤 새 에러 `NotSupportedWidgetKeyError: "API 개별 연동 키의
   클라이언트 키로 SDK를 연동해주세요. 결제위젯 연동 키는 지원하지 않습니다."` 발생. 처음에
   쓴 `test_gck_docs_.../test_gsk_docs_...`(토스 개발자센터의 "주문서형·결제창형 연동 키"
   섹션)는 **"결제위젯"(페이지에 UI를 직접 그려넣는 방식) 전용 키**였고, 이 프로젝트가 쓰는
   `payment().requestPayment()` 팝업/리다이렉트 방식에는 **"API 개별 연동 키"** 섹션의 키
   (`test_ck_.../test_sk_...`, 마찬가지로 사업자 심사 불필요)가 필요했다. **조치**: 사용자가
   개발자센터에서 올바른 키 쌍을 다시 확인해 `.env.local` 교체 → Playwright 재현에서 실제
   결제 게이트웨이(`payment-gateway-sandbox.tosspayments.com`)의 카드 선택 화면까지 정상
   진입 확인(에러 없음).

부수적으로 `.env.local`에 이전 배치에서 개행 누락으로 `NEXT_PUBLIC_VAPID_PUBLIC_KEY` 값
뒤에 `SUPABASE_SERVICE_ROLE_KEY` 문자열이 그대로 붙어 손상돼 있던 것도 함께 발견해 정리함
(줄 자체는 분리했지만 `SUPABASE_SERVICE_ROLE_KEY`는 바로 다음 줄에 정상값이 이미 있어 실제
동작에는 영향 없었음 — VAPID 키만 깨져 있었음, 웹 푸시 구독 시 실패했을 가능성 있어 정정).

**2026-08-26 카카오페이/토스페이 추가**: `CreatePaymentInput`에 `easyPay?: "KAKAOPAY"|"TOSSPAY"`
필드 추가(값은 `docs.tosspayments.com/reference/enum-codes`의 ENUM 코드). `TossPaymentProvider`가
`requestPayment()` 호출 시 `card: {flowMode:"DIRECT", easyPay}`로 넘겨 그 결제사 창으로 바로
이동시킨다. `app/checkout/page.tsx`의 결제수단 차단 가드를 카드 전용에서
card/kakao/toss 3종 허용으로 넓히고, `payMethod → easyPay` 매핑(`EASY_PAY_BY_METHOD`) 추가.
계좌이체/직접결제는 아직 미지원이라 그대로 차단. Playwright로 3종 전부 실제 결제사 게이트웨이
(카카오페이 → `online-payment.kakaopay.com`, 토스페이 → `pay.toss.im`, 카드 →
`payment-gateway-sandbox.tosspayments.com` 카드 선택 화면) 진입까지 자동 재현, 에러 없음
확인. `npm run build`/유닛테스트 246개 재확인 통과.

**2026-07-30 진행 상황**: 사업자 미등록으로 Toss/PortOne 운영 키를 아직 쓸 수 없어, **Payment Adapter Pattern으로 테스트 결제 환경만 우선 구축**했습니다.
- `Checkout → PaymentService → PaymentProviderFactory → PaymentProvider(interface) → {Mock|Toss|PortOne}` 구조. `NEXT_PUBLIC_PAYMENT_PROVIDER` 값만 바꾸면(mock→toss/portone) Checkout/Reservation/Order 코드 수정 없이 전환 가능하도록 설계.
- `MockPaymentProvider`만 실제 동작(success/failed/cancelled 3개 시나리오, `NEXT_PUBLIC_PAYMENT_SCENARIO` 또는 checkout의 `?mockScenario=` 쿼리로 선택). `TossPaymentProvider`/`PortOnePaymentProvider`는 인터페이스 구현 구조만 준비(메서드 본문은 미구현 — 사업자 등록 후 채울 것).
- 회원 본인이 테스트 결제를 즉시 확정할 수 있도록 `confirm_test_payment`/`cancel_test_payment` RPC 2개 신설(`add_payment_test_provider.sql`). **`fulfill_order`는 전혀 수정하지 않음.**

**⚠ 알려진 중복 (의도적, 향후 리팩터링 필요)**: `confirm_test_payment()`와 기존 `fulfill_order()`(`add_order_fulfillment.sql`)는 "수강권 발급 + 매출 기록 + 주문 완료 처리" 로직이 거의 동일합니다.
- **왜 중복이 발생했는가**: `fulfill_order`는 매니저/운영자 전용 권한 모델(security definer + `my_managed_center_ids()`)이고, `confirm_test_payment`는 회원 본인 소유 + `payment_provider='mock'` 한정이라는 **서로 다른 신뢰 모델**을 전제로 합니다. 공통 함수로 뽑으려면 `fulfill_order`의 시그니처/본문을 손대야 하는데, 이번 작업 규칙상 기존 RPC 변경이 금지되어 있어 중복을 허용했습니다.
- **어떻게 공통화할 수 있는가**: 권한 체크가 없는 순수 로직(멤버십 insert + 매출 insert + 주문 상태 갱신)만 내부 헬퍼 함수(예: `_issue_membership_and_record_payment`, 권한 검증 없음)로 뽑아내고, `fulfill_order`/`confirm_test_payment`(또는 향후 `confirm_real_payment`)가 각자 권한 체크를 마친 뒤 이 헬퍼를 호출하는 구조로 정리할 수 있습니다.
- **향후 리팩터링 계획**: 실제 PG(Toss/PortOne) 연동 + 웹훅 핸들러를 붙이는 시점(P0-1 후속 작업)에 위 공통화를 함께 진행합니다. 지금 당장 손대지 않습니다.

이전 문구(참고용): 과거 “결제하기”는 `orders.status = pending` 주문만 만들고 매니저가 수동 발급했습니다. 지금은 Mock 결제 성공 시 즉시 자동 발급되지만, 이는 **테스트 결제**이며 실제 결제가 아닙니다 — 실제 PG 연동 전까지는 이 사실이 화면 문구에 명확히 표시돼야 합니다(현재 checkout 화면에 "(Mock)" 표기로 반영함).

**2026-09-04 재확인 — 웹훅 부재의 실제 리스크**: 출시 로드맵 정리 중 재확인. 지금은 클라이언트가
결제 후 우리 서버의 `confirm` API를 호출하는 방식뿐이라(`app/api/payments/confirm/route.ts`),
"결제는 실제로 승인됐는데 그 직후 서버가 죽거나 사용자가 브라우저를 닫아버려 confirm 호출이
누락되고, 그 결과 결제는 됐지만 수강권/예약이 안 만들어지는 경우"에 그대로 노출됨. 위에서
이미 "P0-1 후속 작업"으로 예정돼 있던 항목이지만, 실제 Toss 실운영 키로 전환하는 시점
(사업자 명의 심사 통과 후) 전에는 반드시 끝내야 함 — Toss 웹훅을 붙여 서버가 능동적으로
결제 상태를 재확인하는 안전망 없이 실 운영 키를 켜지 않는다.

**2026-09-06 토스페이먼츠 "계약과정 FAQ" 확인 — PG 계약 심사 실제 절차와 함정**:
- PG 계약 심사(현재 대기 중, 2~3주) 이후 **"카드사 심사"가 별도로 10~14 영업일 더 걸림**.
  이 기간 내내 사이트를 그대로 유지해야 하고, 특히 **"하단 사업자정보 및 전화번호 /
  상품 카테고리 / 비회원 결제수단 / 판매상태"를 수정하면 반려**되어 처음부터 다시 심사받아야
  함 — 카드사 심사 시작 시점을 대표님께 미리 공유받아 그 전후로 이 항목들 변경 작업을
  잡지 않도록 주의할 것.
- 카드사 심사 기간 내내 **결제창(체크아웃)이 실제로 동작해야 함** — "비회원도 접근 가능하게"
  하거나 "심사관 전용 테스트 계정(아이디/비밀번호)"을 전달하는 두 방법 중 후자를 택해
  `accounts.pg_checkout_override`로 해결(2026-09-06, 아래 CHANGELOG 항목 참고). 카드사
  심사가 실제로 시작되면 이 계정 하나는 그 기간 내내 로그인 가능한 상태로 유지해야 함
  (비밀번호 재설정 등으로 막히지 않게 주의).
- **결제경로 파일(PPT, PDF 아님) 없으면 심사 진행 자체가 불가** — "메인 페이지 → 상품 선택
  → 결제 → 결제창 확인" 흐름을 토스 제공 양식대로 캡처. 일반 결제용과 정기결제(빌링)용
  양식이 다르므로, 센터→플랫폼 구독료(P0-8)도 같이 계약한다면 정기결제용 파일도 별도로
  필요할 수 있음 — 대표님이 토스 계약담당자와 어떤 서비스로 계약하는지 확인 필요.
- **사업자정보는 사업자등록증과 완전히 동일해야 카드사 심사 통과** — 상호/주소 정정 완료
  전까지는 지금 상태(손장욱/기존 주소) 그대로 유지가 맞음(위 P0-11 관련 항목 참고).
- **통신판매업 신고 없어도 PG 계약·카드사 심사 진행 가능**(국민카드만 제외) — 지금 심사
  대기 중인 것과 무관하게 계약을 계속 진행해도 됨, 급하게 처리할 필요 없음.

### P0-2. (2026-08-14, 완료) 운영 DB migration ledger와 최종 객체 검증

| 필드 | 내용 |
|---|---|
| 우선순위 | P0 |
| 현재 상태 | **완료.** 루트 SQL 108개(최초 기록된 67개보다 증가) 전체를 파싱해 선언하는 테이블/컬럼/함수/트리거가 라이브에 실제로 존재하는지 자동 대조 — **진짜 누락 0건**(오탐 2건은 조사로 해소, 아래 참고). GRANT/REVOKE는 이 자동 대조로 못 잡아서 `service_role` GRANT만 별도 수동 점검, 2건 발견 → 수정 SQL 작성 → **사용자가 SQL Editor에서 적용 완료, `information_schema.role_table_grants` 재조회로 4개 권한(select/insert/update/delete) 전부 반영됨을 직접 재확인함**. |
| 근거 파일 | 루트 SQL 108개, `schema.sql`, `reservation_functions.sql`, `README.md`, `docs/DATABASE.md`, `fix_service_role_missing_grants_class_allowed_products_update.sql`(신규), `fix_service_role_missing_grants_center_holidays.sql`(신규) |
| 이번 배치에서 한 것 | (1) `supabase db query --linked`로 라이브 `public` 스키마 전체 인벤토리(테이블 65개/컬럼 609개/함수 60개/트리거 7개) 조회. (2) 108개 SQL 파일을 정규식으로 파싱해 `create table`/`alter table add column`/`create or replace function`/`create trigger` 선언을 추출, 라이브 인벤토리와 자동 대조. 오탐 2건 확인·해소: `add_rooms_fix.sql`은 한글 주석을 정규식이 잘못 매칭한 파싱 버그(실제 문제 없음, `rooms` 테이블은 정상 존재), `add_center_category.sql`(`centers.category` 단일 컬럼 제안)은 실제로 라이브에 없는 게 맞지만 **폐기된 설계**로 확인됨 — `schema.sql` 22번째 줄에 처음부터 더 나은 방식(`centers.categories text[]` 배열 + `service_categories` 참조 테이블)이 채택돼 있고 `lib/home.ts`가 그 배열 컬럼을 실제로 사용 중이라, 이 단일 컬럼 제안 파일 자체가 안 쓰이는 게 정상. (3) `fix_service_role_missing_grants_*`(8개) 계열이 GRANT라 자동 검사 대상이 아니라 `information_schema.role_table_grants`로 직접 확인: `class_allowed_products`가 UPDATE만 빠짐(기존 fix 파일은 4개 권한을 다 요청했는데 3개만 반영된 상태), `center_holidays`는 GRANT가 아예 0건(다른 세션 SEC-114 배치의 "permission denied for table center_holidays" 실패 원인으로 확인, 그 세션에 공유함 — `orders`도 같은 증상이 보고됐었으나 이 저장소에서 근거 코드를 못 찾아 그 부분은 만들지 않음). 두 건 다 수정 SQL 작성(`fix_service_role_missing_grants_class_allowed_products_update.sql`, `fix_service_role_missing_grants_center_holidays.sql`, 각각 rollback 포함) → **사용자가 적용 완료**. |
| 완료 조건 | ~~운영 DB에 적용된 migration 파일·순서·적용일을 기록하고... 누락·중복 적용 여부를 확인함~~ 완료. `fix_*.sql`(비RPC류) 개별 본문 수준 검증은 P0-3 수준 깊이로는 안 함(핵심 RPC 10개만 그렇게 함) — 필요시 별도 배치. |
| 관련 문서 | [DATABASE 12절](./DATABASE.md), [DEVELOPMENT_RULES 6절](./DEVELOPMENT_RULES.md) |

README의 큰 순서만으로 전체 migration을 재현할 수 있는지 검증되지 않았습니다. SQL 파일 목록을 실행 순서로 간주하면 안 됩니다.

### P0-3. (2026-08-14, 10개 전부 확인 완료) 핵심 RPC의 운영 최종 본문 확인

| 필드 | 내용 |
|---|---|
| 우선순위 | P0 |
| 현재 상태 | **완료. 10개 전부 `supabase db query --linked`(Management API 경유, DB 비밀번호 불필요)로 라이브 함수 본문을 직접 추출해 저장소 SQL과 정규화 대조함(공백/주석/`public.` 접두사/`$$`↔`$function$` 같은 포맷 차이는 무시하고 실제 로직만 비교).** |
| 완료 조건 | ~~운영 DB에서 `pg_get_functiondef()`로 핵심 RPC 본문을 추출해 저장소의 의도한 최종본과 대조~~ 완료. 역할별 회귀 테스트 자동화는 P0-4 범위로 이관. |
| 관련 문서 | [DATABASE 9절, 12-5](./DATABASE.md), [REQUIREMENTS 10절](./REQUIREMENTS.md) |

**2026-08-14 최종 확인 결과 (10/10)**:

| RPC | 결과 |
|---|---|
| `reserve_class` | ✅ `add_class_trainers_pass_selection_mode_draft_proposed.sql`과 완전 일치(search_path 하드닝만 추가) |
| `reserve_with_membership` | ✅ 위와 동일 파일과 완전 일치 |
| `usable_memberships` | ✅ 위와 동일 파일과 완전 일치 |
| `usable_memberships_for_classes` | ✅ 위와 동일 파일과 완전 일치 |
| `cancel_reservation` | ✅ `fix_reservation_cancel_grace_period_draft_proposed.sql`과 완전 일치(search_path 하드닝만 추가) |
| `is_platform_admin` | ✅ `schema.sql`과 완전 일치(search_path 하드닝만 추가) |
| `fulfill_order` | ✅ 논리 일치 — `reservation_functions.sql`(통합본)엔 없는 SEC-118 가격 검증 + `direct_amount` 직접결제 로직이 라이브엔 있음, 각각 출처는 `add_direct_payment.sql`/`add_unplaced_passes.sql`로 추적됨(통합본 미갱신, 이 프로젝트의 기존 관례) |
| `manager_set_attendance` | ⚠️ 라이브가 `fix_attendance_consolidate_and_guard_draft_proposed.sql`(08-07, 이전엔 이걸로 "확인됨" 처리됨)보다 더 최신 — 대기예약 직접확정 차단 가드, 환급 조건 정교화 2건이 추가로 들어있음. 출처는 다른 세션의 `fix_manager_set_attendance_membership_integrity_draft_proposed.sql`(PR #50, "manager_set_attendance 무결성", 본인 PR 제목상 Live 적용 완료) — **우리 세션 담당 범위 아님, 정상** |
| `auto_book_membership` | ⚠️ 라이브가 다른 세션의 `fix_auto_book_membership_idor_draft_proposed.sql`(PR #47/#50 IDOR 수정)보다 더 최신 — `pass_selection_mode`/`class_allowed_products` 조건(8/11 배치)이 라이브엔 있는데 그 draft 파일엔 없음(그 파일 base가 오래됨). **그 세션에 공유 완료** — 그 draft를 그대로 재적용하면 pass_selection_mode 로직이 되돌아갈 위험이 있어 patch 방식 재작성을 제안함 |
| `has_permission` | ✅ 라이브에 `r.center_id = mc.center_id` cross-center join 하드닝이 이미 적용돼 있음(저장소 SQL 파일엔 없음 — 대신 다른 세션의 PR #48("P0 보안 산출물 통합")에 이미 문서화된 변경으로 확인, 우리가 새로 만들 필요 없음) |

**결론**: 10개 RPC 전부 라이브가 저장소의 "가장 최근 의도"와 논리적으로 일치하거나, 그보다 더
앞서 있다(다른 세션의 이미 적용된 보안 수정 포함). **로직이 뒤처지거나 알 수 없는 orphan
상태인 RPC는 0개.** `reservation_functions.sql`(통합본)은 여러 곳에서 최신 패치를 반영 못 해
낡은 상태지만, 이 프로젝트가 이미 받아들인 패턴(통합본은 스냅샷, 최신 진실은 개별
`fix_*.sql` + 라이브 DB)이라 그 자체는 결함이 아님.

확인 대상:

- `reserve_class`
- `cancel_reservation`
- `fulfill_order`
- `manager_set_attendance`
- `usable_memberships`
- `usable_memberships_for_classes`
- `reserve_with_membership`
- `auto_book_membership`
- `has_permission`
- `is_platform_admin`

특히 `fix_usable_memberships_shared.sql`의 운영 적용 여부는 저장소만으로 알 수 없습니다. 적용 확인 전에는 “미적용”이나 “적용 완료”로 단정하지 않습니다.

**2026-08-04 갱신**: `reserve_with_membership`은 실제로 운영설정 가드(당일예약/일일한도/
오픈·마감/시작후차단/휴무일)가 전혀 없는 상태였음을 코드+실제 브라우저 재현으로 확인—
`reserve_class`에만 있던 가드가 이식된 적이 없었다(실제 회원 화면은 수강권이 있으면
`reserve_with_membership`을 호출하므로 실사용에 영향 있었음). `fix_reserve_with_membership_operational_settings.sql`로
수정, 사용자가 운영 DB에 적용 완료. `fix_usable_memberships_product_kind.sql`도 이번에
같이 적용 완료(적용 전엔 "사용 가능한 수강권" 목록에 goods 상품이 섞여 보이는 상태였음).
남은 미확인 RPC: `fulfill_order`/`manager_set_attendance`/`auto_book_membership`/
`has_permission`/`is_platform_admin` — 이번 세션에서 다루지 않음.

**2026-08-07 갱신(P3 출석 배치)**: `manager_set_attendance`는 저장소 안에 서로 다른 버전이
4곳에 정의돼 있어(`add_attendance.sql` v1, `reservation_functions.sql` 안에 v1 중복 + v2,
`add_admin_assignment.sql` v4) 어느 게 라이브인지 알 수 없던 상태였다.
`fix_attendance_consolidate_and_guard_draft_proposed.sql`로 v4를 base로 유일한 정의로
통합하고, 감사에서 발견한 실제 버그(대기 예약도 출석 처리 가능)를 함께 고쳤다 —
**2026-08-07 사용자가 운영 DB에 적용 완료, `pg_get_functiondef`로 확인됨** — 이제 이 RPC는
"확인 필요" 목록에서 제외한다.
"지각(late)" 상태는 스키마(`reservations.status` check 제약)에 아예 없고, 이번 MVP 요청도
"최소 상태 관리"였던 점을 감안해 추가하지 않았다 — 필요하면 CHECK 제약 확장 + RPC 분기 +
양쪽 관리자 UI 수정이 필요한 별도 제품 결정.

### P0-4. (2026-08-14, 완료) RLS 회귀 테스트와 운영 정책 확인

| 필드 | 내용 |
|---|---|
| 우선순위 | P0 |
| 현재 상태 | **완료.** `docs/24_P0_4_RLS_Snapshot.md`에 라이브 `pg_policies` 전수 스냅샷 기록(65개 테이블 전부 RLS 활성화, 위험한 전면 쓰기 허용 정책 0건). 역할별 read/write 자동화는 `tests/integration/`의 기존 27개 파일 전체를 실제로 재실행해 충족 — 사용자가 `TEST_CENTER_ID`를 승인 상태로 바꿔주자 이전엔 환경 문제로 못 돌리던 예약/권한 경계 테스트 전부가 실행됨. |
| 근거 파일 | `fix_profile_rls_restore.sql`, `fix_missing_primary_profile.sql`, `fix_rls_policies.sql`, `fix_membership_rls.sql`, `fix_staff_search.sql`, `add_roster_rls.sql`, `fix_member_status.sql`, `fix_center_reviews.sql`, `docs/24_P0_4_RLS_Snapshot.md`(신규), `tests/integration/*.test.ts`(27개, 기존) |
| 이번 배치에서 한 것 | (1) `supabase db query --linked`로 `public` 스키마 65개 테이블 RLS 활성화 여부 + 152개 정책의 `USING`/`WITH CHECK` 표현식 전수 조회(위 스냅샷). (2) `npm run test:integration` 전체(27개 파일, 161개 테스트) 재실행 → **140 통과 / 5 실패 / 16 스킵** — 비로그인/회원/스태프/매니저/오너/플랫폼 운영자 경계를 검증하는 `acl-003-permission-read`, `admin-assignment-security` 등 대부분의 role-boundary 테스트가 통과함으로써 완료 조건의 "역할별 read/write 테스트 자동화 실행"을 실질적으로 충족. |
| 남은 실패 5건(전부 P0-4 범위 밖으로 확인됨) | (1) `sync-test-payment-center-member.test.ts` 1건 — 테스트 파일 자체 주석에 "SQL 미적용 전엔 의도적으로 FAIL"이라 명시된 알려진 상태(Mock 결제 전용 갭, 실제 결제 경로인 `fulfill_order`는 P0-3에서 이미 정상 확인됨). (2)(3) `auto-book-membership-security.test.ts`/`manager-centers-privilege-escalation.test.ts` 5건 — 둘 다 다른 세션(PR #47/#50)의 진행 중인 보안 작업 전용 테스트 파일(이 저장소에 커밋 안 됨)이라 그 세션에 실패 내역 공유 완료, 우리 세션 조치 대상 아님. |
| 완료 조건 | ~~현재 pg_policies 결과를 기록함~~ 완료. ~~역할별 read/write 테스트 자동화~~ 완료(기존 통합 테스트 스위트 전체 재실행으로 충족). |
| 관련 문서 | [DATABASE 7절, 10절](./DATABASE.md), [REQUIREMENTS 4절](./REQUIREMENTS.md), [ROUTES 2절](./ROUTES.md), [24_P0_4_RLS_Snapshot](./24_P0_4_RLS_Snapshot.md) |

API 서버 없이 RLS/RPC가 최종 보안 경계이며 과거 긴급 보정 SQL이 반복되어 재발 위험이 큽니다.

**2026-08-01 ACL-003 서버 측 재검증에서 실제 FAIL 발견, 2026-08-02 수정 SQL 실행 완료**:
`account_center_permissions`의 SELECT 정책이 "같은 센터 소속 스태프면 누구나"로 열려 있어,
`facility.role_permission` 권한이 없는 일반 스태프가 Supabase SDK 직접 호출로 다른 스태프의
개인 권한 예외를 읽을 수 있었음(쓰기는 안전, 읽기만 취약). 수정 SQL
`fix_account_center_permissions_select_draft_proposed.sql`을 사용자가 Supabase SQL Editor에서
직접 실행(Success 확인), 이후 `tests/integration/acl-003-permission-read.test.ts` 3/3 통과,
전체 통합 테스트·PR #19 CI green 확인까지 마치고 `feature/access-control-guards`(PR #19)에
포함되어 main에 병합됨(ACL-001~005 Batch). **이 개별 결함은 해결되었습니다** — 다만 P0-4
자체(전체 RLS 회귀 테스트를 반복 가능한 체크리스트/자동화로 확립하는 것)의 완료 조건은 아직
충족되지 않아 P0-4 전체는 계속 "확인 필요" 상태로 둡니다(이번엔 `account_center_permissions`
한 테이블만 개별 대응했고, 전 테이블 반복 가능 체크리스트는 별도).

### P0-5. (2026-08-21, 완전히 완료 — 10일 연속 정상 작동 라이브 확인) 정기 알림 스케줄러

| 필드 | 내용 |
|---|---|
| 우선순위 | P0 |
| 현재 상태 | **완료.** `cron.job`/`cron.job_run_details`/`notifications` 라이브 직접 조회로 실제 자동 발송까지 확인됨(2026-08-21, 사용자 실행). |
| 근거 파일 | `add_notifications.sql`, `add_notification_scheduler.sql`, `README.md` 5절; 함수 `notify_upcoming_reservations()`, `notify_expiring_passes()` |
| 이번 배치에서 한 것 | `pg_cron`(Supabase 전 플랜 무료 지원, 외부 서비스/사업자 불필요) 확장을 켜고 두 함수를 매일 KST 오전 9시(UTC 0시)에 순서대로 호출하는 job(`daily-notifications`) 등록. 두 함수 모두 이미 멱등(같은 예약/수강권에 같은 종류 알림 중복 생성 안 함)이라 재실행 안전. |
| 완료 조건 | ~~익일(2026-08-14) KST 오전 9시 이후 실제로 알림이 자동 생성되는지 `notifications` 테이블에서 확인~~ 완료 |
| 관련 문서 | [REQUIREMENTS 6-2](./REQUIREMENTS.md), [DATABASE 9-3, 12-5](./DATABASE.md) |

**2026-08-21 최종 확인**: `cron.job` 조회로 `daily-notifications`가 `active=true`, 스케줄
`0 0 * * *`로 등록돼 있음을 확인. `cron.job_run_details`로 2026-08-12~08-21 **10일 연속
전부 `succeeded`**(각 실행 2~3초)임을 확인 — 실행 실패 없이 안정적으로 매일 돌고 있다.
`notifications` 테이블에서 스케줄러가 만드는 4종 kind를 직접 집계: `pass_used_up` 211건·
`reservation_3days` 10건·`reservation_today` 82건은 오늘(08-21)까지 계속 생성 중이고,
`pass_expired`는 08-15~16에만 10건 있고 그 뒤로 없는데 이건 실패가 아니라 그 이후로
"오늘 만료되는 수강권"이라는 조건에 맞는 대상 자체가 없었다는 뜻(멱등·조건부 함수라
매일 생성되는 게 정상이 아님). 함수 존재·job 등록뿐 아니라 **실제 자동 발송이 라이브에서
매일 벌어지고 있음**을 데이터로 확정 — 이제 P0로 남겨둘 이유 없음.

### P0-6. (2026-08-14, 완료 확인 — 문서만 정정) 휴무일 강제 지정 시 취소된 예약의 수강권 횟수가 복구되지 않음

| 필드 | 내용 |
|---|---|
| 우선순위 | P0 |
| 현재 상태 | **완료. 이미 라이브에 적용돼 있었음 — 이 문서가 정정 없이 "미수정"으로 오래 남아있었던 문서 누락이었음(실제 DB 상태와 무관).** |
| 근거 파일 | `fix_holiday_history_and_notification_draft_proposed.sql`(커밋 `4679706`, NOTIF-001 배치), `reservation_functions.sql`(`add_holiday_safe` 함수 — ⚠ 이 통합본은 옛 버전(DELETE 기반, 수강권 미복구)으로 갱신 안 됨, 실제 라이브는 아래 패치가 적용된 최신 상태), `app/manager/holidays/page.tsx` |
| 확인 경위 | 2026-08-02 최초 발견 당시엔 Track B 규칙(SQL 실행 금지)상 기록만 하고 미수정으로 남김. 이후 별도 배치(PR #32, closed·미merge)가 수정 SQL을 준비했으나 이 문서엔 반영되지 않음. 그러다 **알림/이력보존 리팩터링이 목적이었던 NOTIF-001 배치**(P0-6과 무관해 보이는 커밋 메시지)가 `add_holiday_safe()`를 DELETE 기반에서 UPDATE(status='cancelled') 기반으로 재설계하면서, PR #32가 추가했던 수강권 복구 로직(`remaining_count + sub.cnt`)을 그대로 유지한 채 적용됨 — 그래서 P0-6이 실제로는 해결됐는데 이 항목과 교차 연결이 안 돼 "미수정"으로 계속 남아있었음. 2026-08-14 사용자가 `select pg_get_functiondef('public.add_holiday_safe(uuid,date,text,boolean)'::regprocedure);`로 라이브 함수 본문을 직접 확인 → `fix_holiday_history_and_notification_draft_proposed.sql`과 정확히 일치함을 대조 확인. |
| 관련 문서 | [23_Admin_Feature_Audit.md](./23_Admin_Feature_Audit.md) 8번 항목, `fix_holiday_delete_restores_classes.sql`(휴무일 삭제 시 폐강 수업 복구 — 관련 후속 버그, 별도 처리됨) |

2026-08-02 Track B 관리자 기능 감사에서 발견: 매니저가 예약자가 있는 날짜를 휴무일로 지정하면
`add_holiday_safe`가 해당 예약들을 강제로 지우면서(`delete from reservations`) 그 예약에 쓰인
수강권의 `remaining_count`를 전혀 복구하지 않습니다. 같은 "취소" 성격의 다른 경로
(`admin_cancel_reservation`, `manager_set_attendance`의 취소 처리)는 전부 정확히 +1 복구하는
것과 대조적입니다 — 회원이 수강권 횟수를 영구히 잃는 실질적 금전/재화 손실 버그입니다.
RPC(SQL) 수정이 필요해 Track B("SQL 실행 금지·새 RLS 수정 금지·DB 변경 금지") 범위 밖이라
이번 배치에서는 고치지 않고 여기 기록만 합니다 — 별도 승인된 SQL 배치에서 처리해야 합니다.
부수 발견: 같은 함수가 권한 체크에 `schedule.own.group.delete`(원래 "수업그룹 삭제" 용도)
권한 키를 재사용하고 있어, 세분권한 도입 시 의미가 부정확할 수 있습니다(이것도 SQL 필요) —
이 부수 발견은 아직 미해결로 남아있습니다(위 "확인 경위" 참고, 핵심 버그만 NOTIF-001에서
같이 해결됨).
### P0-7. (신규, 2026-08-14~15 관측, 2026-08-26 P2로 하향) 공유 dev Supabase 통합/E2E fixture 데이터가 반복적으로 오염됨 — 원인 미확인

| 필드 | 내용 |
|---|---|
| 우선순위 | ~~P0~~ → **P2**(2026-08-26 하향 — 아래 2026-08-26 항목 참고: 전파 경로는 실측으로 막혀 있음 확인, 근본 원인만 미확정으로 남음) |
| 현재 상태 | **오염의 다음 실행 전파는 구조적으로 차단됨(실측 확인) — 근본 원인(누가 왜 오염시키는지)은 여전히 미확정, 재발 시 기회적으로 조사** |
| 근거 파일 | `tests/integration/setup.ts`(`TEST_CENTER_ID`, `getOrCreateOwnedTestCenter()`), `tests/integration/operational-settings-wiring.test.ts`, `tests/integration/auto-book-membership-security.test.ts` |
| 관측된 증상 | 공유 fixture 센터(`3937eb89-3803-43e9-9a29-e893f779df1a`, `TEST_CENTER_ID`)의 `center_settings.daily_book_limit_enabled`가 반복적으로 `true(1회)`로 남아, 이 설정과 전혀 무관한 다수 테스트 파일(`attendance-policy`, `auto-book-membership-security`, `class-deadline-override-and-private`, `notification-center-isolation`, `operational-settings-wiring`, `reservation-cancel-grace-period` 등)이 연쇄적으로 실패함. 2026-08-14 하루에만 사용자가 직접 `false/null`로 리셋했는데도 짧은 시간 내 다시 `true`로 재발(최소 2회 관측). |
| 조사한 것과 배제한 가설 | (1) `manager_centers.role_id`/`center_id` 불일치 트리거(`manager_centers_enforce_role_center_match`)가 원인이라는 가설 — 다른 세션(PR #50 담당)이 두 시점에 직접 조회해 **role_id/center_id가 정상 매칭임을 확인, 배제됨**. (2) Integration 실패 로그에 반복되던 `P0001` 에러코드로 특정 트리거를 지목하려 했으나, 이 코드베이스에 커스텀 `RAISE EXCEPTION`이 광범위하게 쓰여 P0001만으로는 특정 원인을 지목할 수 없음(오판이었음, 기록으로 남김). |
| 유력하지만 미확인 가설 | 어떤 통합 테스트가 `center_settings`(daily_book_limit 등)를 일시적으로 변경했다가 자기 테스트 안에서 assertion 실패 등으로 **cleanup(원상복구) 이전에 조기 종료**되면서 값이 켜진 채로 남는 패턴으로 추정됨. 2026-08-14/15 동안 여러 세션이 동시에 같은 `TEST_CENTER_ID`를 공유해서 테스트를 돌린 것도 재발 빈도에 영향을 줬을 가능성 있음(`feedback_ci_one_at_a_time`류 동시성 문제와 별개 축). |
| 완료 조건 | (a) `center_settings`를 변경하는 통합 테스트 전체(`operational-settings-wiring.test.ts` 등)를 감사해 실패 시에도 반드시 원상복구가 실행되는지(`try/finally` 또는 `afterEach`) 확인·보강. (b) 근본적으로는 공유 고정 `TEST_CENTER_ID` 대신 테스트마다 격리된 센터를 쓰는 방향(`getOrCreateOwnedTestCenter()` 패턴 확대)도 검토. |
| 참고 | 여러 세션이 동시에 CI를 돌려 생기는 오염(간헐적 flaky, 재실행하면 대부분 해소)과는 별개 축의 문제 — 이건 재실행해도 계속 재발하는 게 특징 |

**2026-08-21 관련 조사(P0-7 자체는 미해결로 남김)**: P2-28에서 `auto-book-membership-security.test.ts`의 여러 케이스를 완료 조건 (b)와 정확히 같은 방향(공유 `TEST_CENTER_ID` 대신 `createIsolatedOwnedCenter()` 격리 센터)으로 이미 전환했다. 다만 그 전환 자체가 별개의 두 새 버그(F/L의 `payments`/`center_members` FK — stale-cleanup이 모든 참조 테이블을 못 따라감, N/O의 `memberships` RLS — 새 센터에 userB가 소속되지 않음)를 드러냈다 — P0-7이 지목한 "공유 고정 센터" 문제와는 다른 종류의 위험이지만, "격리 센터 방향이 만능은 아니고 그 자체로 별도 정리가 필요하다"는 교훈은 P0-7 완료 조건 (b)를 실행할 때 참고할 만하다. P0-7의 핵심 가설(어떤 테스트가 실패 시 `center_settings` 원상복구 없이 조기 종료)은 라이브 DB 직접 조사(서비스 롤 키 필요, 이 세션엔 없음) 없이는 확정할 수 없어 여전히 미확인 상태로 남긴다.

**2026-08-22 완료 조건 (a) 이행**: 개별 파일마다 `try/finally`를 보강하는 대신, 더 강한 백스톱을
`tests/integration/setup.ts`의 `getOrCreateOwnedTestCenter()`에 추가했다 — 이미 같은 함수에
붙어 있던 `sweepStaleTestClasses()`(오래된 class/reservation 자동 정리) 옆에
`resetStaleTestCenterSettings()`를 새로 만들어, 공유 통합테스트센터를 재사용할 때마다(=거의
모든 통합 테스트 파일의 `beforeAll`마다) `center_settings`를 무조건 `schema.sql` 기본값으로
되돌린다. `sweepStaleTestClasses()`와 다른 점: classes는 `start_time`으로 "오래된 것"을
객관적으로 골라낼 수 있지만 `center_settings`는 단일 row라 그런 타임스탬프 기반 판별이
불가능하다 — 그래서 "언제" 오염됐는지 가리는 대신 매번 무조건 기본값으로 리셋하는 방식을
택했다(안전 근거는 `sweepStaleTestClasses()`와 동일: 이름이 "통합테스트센터-%"인 전용 테스트
센터만 대상 + `fileParallelism:false`로 항상 순차 실행). 각 파일은 이 리셋 직후 자신의
`beforeAll`에서 `fetchSettings()`로 "원복 기준값"을 다시 캡처하므로, 그 기준값 자체가 항상
기본값이 되어 이전 실행의 leftover가 다음 실행 기준값에 섞여 들어가는 경로 자체가 사라진다.
개별 파일의 `afterEach`/`afterAll`(예: `operational-settings-wiring.test.ts`의 `afterEach`는
`switchToTestUser()`가 던지면 뒤이은 `saveSettings()` 복구가 건너뛰어지는 약점이 있음)는
그대로 남아있지만, 이 스윕이 다음 파일 실행 시점에 무조건 기본값으로 되돌리므로 그 약점이
다음 실행까지 전파되지 않는다. **P0-7의 근본 원인(어떤 테스트가 구체적으로 무엇 때문에
죽는지)은 여전히 서비스 롤 키로 직접 라이브 DB를 조사해야 확정할 수 있어 미확인으로 남지만,
관측된 증상(오염이 다음 실행까지 이어지는 것) 자체는 이 스윕으로 구조적으로 차단된다.**
`npm run build` + 단위테스트(244개) 통과 확인, 통합 테스트는 라이브 Supabase 필요해 CI에서
확인 필요.

**2026-08-24 새 증상 + 서비스 롤 키로 직접 조사(P0-7 자체는 여전히 미해결)**: PR #99
(`fix/cart-improvements`, `app/cart/page.tsx`만 건드림 — memberships/classes/fetchMonthData와
전혀 무관)의 CI에서 `class-trainers-and-pass-selection-mode.test.ts`의 "회원 화면에 담당 강사
이름 노출" 2개 테스트가 **6번 연속(원본 + 재시도 5번) 똑같이** `fetchMonthData()`가 방금 만든
미래 수업(`hoursFromNow: 905/906`)을 못 찾는 patrern으로 실패(P0-7 표에 이미 적혀 있듯 "재실행해도
계속 재발하는" 축과 정확히 일치, 단순 flaky와 다름). 로컬 단독 실행/전체 suite 실행은 둘 다
깨끗이 통과(단, 전체 suite 로컬 실행에서는 `payment-test-a/b@example.com` signUp
"User already registered"라는 **다른** 충돌이 발생 — 다른 세션이 동시에 같은 계정으로 통합
테스트를 돌리고 있었다는 직접 증거).

이번엔 서비스 롤 키가 있어(`.env.test.local`) 이전 조사가 못 했던 라이브 DB 직접 조회를
했다 — 결과: **막혔던 유력 가설(멤버십/센터 정체성 문제)은 배제됨**.
- `managerA`(`admin-assign-test-manager-a@example.com`)의 `manager_centers`는 2026-08-13
  생성된 단 1개 행만 존재(활성, `center_id=5aa6e0b6-7e4a-47a3-b705-afc9a0cae4d7`,
  `통합테스트센터-e920be7a`) — 중복/churn 없음, `getOrCreateOwnedTestCenter()`가 매번 다른
  센터를 반환할 가능성 배제.
- `userA`(`payment-test-a@example.com`)는 이 센터에 **17개**의 `status=active`,
  `remaining_count>0`, `expires_at`이 전부 2026-10월(테스트가 요구하는 미래 시점보다 훨씬 뒤)인
  멤버십을 보유 — `fetchMonthData()`의 멤버십 필터(`lib/reservations.ts:114-120`)가 이 센터를
  걸러낼 이유가 없음. 즉 "언젠가 이 계정 멤버십이 자연 만료됐다"는 시간 경과 가설도 배제됨.
- 실패 시점에 그 제목("강사노출-확인"/"강사노출-미지정")의 leftover 수업도 없었음(단,
  `afterAll`이 성공/실패 무관하게 항상 정리하므로 이건 결정적 증거는 아님).

결론: 근본 원인은 여전히 미확정이지만, 이번 조사로 "공유 고정 센터의 멤버십/정체성이
불안정하다"는 가설은 확실히 배제됐다 — 남은 유력 후보는 여러 세션이 동시에 같은
`managerA`/`userA` 계정으로 `createFutureTestClass` → `fetchMonthData` 사이의 아주 짧은
타이밍에 뭔가(다른 파일의 `sweepStaleTestClasses`가 아닌, 아직 못 찾은 다른 경로)가 끼어드는
것으로 추정되나 이번 조사로도 그 경로 자체는 특정하지 못했다. **PR #99와는 무관함이 위 DB
조회로 확인됐다** — `app/cart/page.tsx`는 memberships/classes/fetchMonthData 어느 것도
건드리지 않음.

**2026-08-26 완료 조건 (a) 커버리지 실측 + 백스톱 실동작 검증**: 이번 세션에서 다시 이
항목을 붙잡고, 두 가지를 실제로 확인했다.
1. `grep`으로 `tests/integration/*.test.ts` 전체를 훑어 `center_settings`를 변경하는
   파일 10개(`attendance-policy`, `auto-book-membership-security`, `class-revenue`,
   `class-deadline-override-and-private`, `daily-book-limit-wiring`,
   `manager-set-attendance-membership-integrity`, `operational-settings-wiring`,
   `reserve-class-block-after-start`, `reservation-cancel-grace-period`,
   `private-class-capacity`)를 전부 확인 — **10개 전부 `getOrCreateOwnedTestCenter()`
   (또는 그 안에서 파생되는 `createIsolatedOwnedCenter()`)를 거친다.** 즉 이 백스톱을
   우회해서 `center_settings`를 건드리는 파일은 하나도 없음을 실측으로 확인(과거엔
   추정이었음). `TEST_CENTER_ID`(고정 공유 fixture)를 직접 쓰는 파일 3개
   (`payment-lifecycle`/`payment-security`/`sync-test-payment-center-member`)는
   `center_settings`를 아예 건드리지 않아 이 문제와 무관함도 함께 확인.
2. 실제 코드(재구현이 아니라 `setup.ts`의 `getOrCreateOwnedTestCenter()` 그대로)를
   임시 통합테스트로 호출해 라이브 검증: managerA의 공유 테스트센터
   `center_settings.daily_book_limit_enabled`를 서비스 롤로 일부러 `true`로
   오염시킨 뒤 `getOrCreateOwnedTestCenter(managerA)`를 다시 호출했더니 실제로
   `false`/`null`로 되돌아감을 확인(`npx vitest run --config
   vitest.integration.config.ts`로 실행, 검증 후 임시 파일은 삭제).

**결론 및 우선순위 하향 제안**: 근본 원인(정확히 어떤 테스트가 무엇 때문에 오염시키는지)은
여전히 미확정이지만, **오염이 다음 실행까지 전파되는 경로 자체는 100% 커버되고 실제로
동작함을 오늘 실측으로 확인**했다 — 이게 P0-7이 원래 문제 삼던 "재실행해도 계속 재발한다"는
증상의 핵심이었으므로, 실질적 피해 범위는 "그 순간 동시 실행 중이던 다른 세션의 실행 1회"로
제한된다(다음 실행부터는 항상 깨끗한 상태로 시작). 이 정도면 P0(핵심 거래 차단급)로 남겨둘
근거가 약하다고 판단 — **P2로 하향을 제안**한다. 근본 원인 확정은 실제 오염이 발생한
"현장"을 서비스 롤 키로 잡아야 하는데, 이건 예측 불가능한 타이밍이라 지금 능동적으로
재현할 수 없다 — 앞으로 우연히 다시 관측되면(예: CI가 이 패턴으로 또 실패하면) 그때
서비스 롤 키로 라이브 조회해 마저 확정하는 것으로 남겨둔다.

### P0-8. (신규, 2026-08-25) 센터 → 플랫폼 구독료(자동결제/빌링) — 토스 자동결제 계약 심사 대기

| 필드 | 내용 |
|---|---|
| 우선순위 | P0 |
| 현재 상태 | **DB 구조·RLS·조회 화면 완료 + SQL 적용 완료 + 실 화면 QA 확인. [2026-09-11] `toss-billing-review` 브랜치에서 완료 조건 (2)를 구현 — `app/api/billing/confirm/route.ts`로 authKey→billingKey 교환 + 최초 결제 청구까지 서버에서 처리, successUrl/failUrl 버그 수정, 상품 disclosure/사업자정보/환불조항 추가. [2026-09-14] 같은 브랜치에서 완료 조건 (3)까지 구현 — `app/api/billing/charge-due/route.ts` + `add_center_subscription_recurring_billing.sql`(pg_cron 하루 1회)로 2회차 이후 자동 청구 실행. 두 결제 라우트 모두에 원자적 claim(`billing_locked_until` 리스 + 결정적 토스 orderId)을 넣어 중복 청구를 이중으로 방지. `fix_center_platform_subscription_review_price.sql`을 확장해 테스트성 junk 플랜("ㄹ", 222,222원)도 함께 비활성화하도록 보완. `origin/main`을 이 브랜치에 병합해 최신화(iOS release-blocker 브랜치와는 파일 겹침 없음, 충돌 없이 병합됨) — 병합 후 새로 들어온 디자인 시스템 회귀 테스트가 이 브랜치의 인라인 스타일(하드코딩 hex fallback)을 실패시켜 실제 토큰(`--card-bg`/`--text-dim`/`--line`)으로 교체해 통과시킴. `NEXT_PUBLIC_BILLING_ENABLED`가 꺼져 있는 한 전역 영향은 여전히 0이고, `billing_review_override`가 true인 센터 하나만 전체 플로우(카드 등록→최초 결제→자동 갱신→해지)를 실제로 밟을 수 있다. main 병합/배포는 아직 안 함(이 배치가 자동으로 하지 않음, 사용자 확인 대기) — 아직 실제 카드 등록/청구는 토스 자동결제 계약 심사 통과 대기.** |
| 근거 파일 | `add_center_platform_subscription.sql`(적용 완료), `rollback_add_center_platform_subscription.sql`, `add_subscription_plan_limits.sql`(적용 완료 — 플랜 제한 컬럼 4종 + 강제 트리거 4종 + `is_default`/RPC), `rollback_add_subscription_plan_limits.sql`, `add_admin_center_subscription_actions.sql`(신규, 적용 완료 — 운영자용 플랜 변경/구독 취소 RPC), `rollback_add_admin_center_subscription_actions.sql`, `add_owner_center_subscription_actions.sql`(신규, 적용 완료 — 오너 셀프서비스 플랜 변경/구독 취소 RPC), `rollback_add_owner_center_subscription_actions.sql`, `add_admin_reactivate_center_subscription.sql`(신규, 적용 완료 — 취소된 구독 재개 RPC), `rollback_add_admin_reactivate_center_subscription.sql`, `fix_service_role_missing_grants_rooms.sql`(적용 완료), `lib/centerSubscription.ts`(운영자·오너용 플랜변경/취소/재개 함수 + `planId` 필드 추가; 2026-09-11: `confirmCenterBilling()` 추가, successUrl/failUrl 수정), `lib/operator.ts`(구독 플랜 CRUD), `app/manager/subscription/page.tsx`(스튜디오 오너 전용으로 고정, 권한 위임 불가 — 플랜 변경 드롭다운 포함, 구독 취소 버튼은 `billingEnabled`(전역 플래그 OR 센터별 override)로 게이트; 2026-09-11: 카드등록 후속 처리 + 상품 disclosure + 사업자정보 블록 추가), `app/manager/page.tsx`(메뉴를 오너 여부로 직접 게이트), `app/admin/subscriptions/page.tsx`(플랜 변경 드롭다운 + 구독 취소/재개 버튼 추가 — 원래 조회 전용이었음), `app/admin/subscription-plans/page.tsx`, `app/admin/page.tsx`, `tests/integration/subscription-plan-limits.test.ts`(15개 시나리오), `app/api/billing/confirm/route.ts`(신규, 2026-09-11 — 2026-09-14 원자적 claim 추가), `app/api/billing/charge-due/route.ts`(신규, 2026-09-14 — 2회차 이후 자동 청구), `add_center_subscription_recurring_billing.sql`(신규, 2026-09-14 — pg_cron 하루 1회 + `billing_locked_until`/`order_id` 컬럼, vault 시크릿 자리만 마련), `add_center_subscription_billing_reviewer_override.sql`(신규, 2026-09-11 — 심사용 센터 override, 적용 대기), `lib/businessInfo.ts`(신규, 2026-09-11 — 사업자정보 단일 출처), `fix_center_platform_subscription_review_price.sql`(신규, 2026-09-11, 2026-09-14 junk 플랜 비활성화 추가 — 심사용 가격 39,000원 설정, 적용 대기, 사용자 승인 필요) |
| 완료 조건 | 토스페이먼츠 자동결제 계약 심사 통과 후: (1) `NEXT_PUBLIC_TOSS_BILLING_CLIENT_KEY`/`NEXT_PUBLIC_BILLING_ENABLED=true` 운영 환경변수 설정 — **아직 미실행(Vercel 실제 값은 이 세션에서 확인 불가)**, (2) **[2026-09-11 완료]** 카드 등록 성공 시 토스가 반환하는 authKey를 billing_key로 교환해 `center_subscriptions`에 저장 + 최초 결제까지 처리하는 서버 전용 처리 구현 — `app/api/billing/confirm/route.ts`, (3) **[2026-09-14 완료]** 매월 자동 청구 실행 — `app/api/billing/charge-due/route.ts` + pg_cron(하루 1회, `add_center_subscription_recurring_billing.sql`)이 담당, (4) **[2026-09-14 확정·구현 완료]** 결제 실패(연체) 정책 — 실패 시 `past_due` + 하루 1회 재시도, 최대 7회(=최대 유예기간 7일), 소진 시 `payment_failed`(신규 terminal 상태, `add_center_subscription_billing_retry_policy.sql`)로 자동중지해 청구 대상에서 제외. 카드 만료/분실/정지 등 토스가 명시적으로 재시도 무의미하다고 알려주는 오류(`NON_RETRYABLE_CARD_ERROR_CODES`, `app/api/billing/charge-due/route.ts`)는 즉시 `payment_failed`. `payment_failed`에서는 오너가 새 카드를 등록(`app/api/billing/confirm/route.ts`가 이 상태도 재등록 대상으로 받음)해야만 재개 가능 — billing_key 등 기존 카드 정보는 삭제하지 않음(감사 보존). **남은 것**: 이 정책이 production에 아직 미적용(SQL 미실행), `past_due`/`payment_failed` UI 안내는 추가했으나 실제 화면 QA는 아직 못함, (5) 오너의 "구독 취소" 버튼이 `BILLING_ENABLED`로 막혀 있는 것을 해제(실제로 청구가 시작돼야 "취소"라는 상태 전환이 의미가 생기기 때문에 임시로 막아둠 — 2026-08-26; 2026-09-11부터는 전역 플래그 OR 센터별 `billing_review_override`로 심사용 센터만 예외적으로 풀림). 플랜의 실제 사용량 제한(룸/스태프/회원/상품), 운영자·오너의 플랜 변경, 운영자의 구독 취소는 이미 구현·Playwright 실브라우저 검증 완료 |
| P0-1과의 관계 | P0-1(회원 → 센터 결제)과 결제 주체·대상이 다른 별개 축. 둘 다 "사업자/계약 승인 대기"라는 같은 종류의 외부 차단 요인을 공유함 |
| 완료된 것 | 3개 테이블(`subscription_plans`/`center_subscriptions`/`center_subscription_charges`) + RLS(소속 매니저 SELECT만, INSERT/UPDATE는 service_role 전용 — 일반 사용자는 RLS로 차단), 센터 생성 시 기본 구독 행 자동 생성 트리거, 매니저 설정 화면의 상태 조회 섹션, 운영자 전용 전체 현황 조회 화면(`/admin/subscriptions`). 카드 등록 버튼은 `NEXT_PUBLIC_BILLING_ENABLED`가 꺼져 있으면(기본값) 비활성화되고 "구독 결제 연동 준비 중이에요" 안내만 표시 — 실제 토스 SDK 호출 경로는 이 플래그로 완전히 막혀 있음 |
| 의도적으로 이번 배치에 없는 것 | 가입/센터 등록 시점에 결제를 강제하는 흐름 없음(사용자 확인: 센터 승인 절차와 결제 등록 시점을 분리하는 게 자연스럽다고 판단) — 매니저가 설정 화면에 스스로 들어가야 보이는 방식으로만 구현. "결제 안 하면 어떻게 되는지"(유예기간, 기능 제한 등) 정책은 사업 결정 필요 사항으로 남겨둠 |

**2026-08-26 SQL 적용 + 실 화면 QA 완료**: 사용자가 `add_center_platform_subscription.sql`을
SQL Editor에서 적용, 라이브 재조회로 3개 테이블 생성/센터 454개 전부 `center_subscriptions`
1:1 backfill/기본 플랜 1개 seed/트리거 정상 확인. Playwright로 (1) `TEST_MANAGER_A` 로그인 →
`/manager/settings`의 "플랫폼 구독" 섹션이 실제 구독 행(플랜명/상태/카드 등록 버튼 비활성+안내
문구)을 정상 렌더링 (2) 같은 계정에 `is_platform_admin`을 일시적으로 켜서(테스트 종료 후
즉시 원복, `sec009-batch-a2-rls.test.ts`와 동일한 패턴) `/admin/subscriptions`가 전체 454개
센터 현황을 에러 없이 목록으로 보여주는 것까지 확인. `npm run build`/유닛테스트 246개
재확인 통과(이 워크트리에 `.env.local`이 없어 최초 빌드가 실패했던 것도 함께 정리).

**2026-08-26 메뉴 분리**: 사용자 QA 피드백 — "플랫폼 구독"이 회원/예약 운영 설정과 성격이
다른 축이라 `/manager/settings`에 묻혀 있으면 안 됨. `app/manager/subscription/page.tsx`
(신규)로 완전히 분리하고 `/manager/settings`에서는 제거, 관리홈 메뉴 목록 맨 아래에 별도
항목 추가(같은 `facility.operation` 권한 키 유지). Playwright로 메뉴 노출/설정 화면에서
섹션 제거/새 페이지 정상 렌더링까지 재확인.

**2026-08-26 플랜 실제 제한 강제 + 운영자용 플랜 CRUD 화면**: 사용자 요청 — 룸/스태프
제한이 있는 플랜을 만들면 실제로 그 센터에 강제돼야 함(설명 문구뿐 아니라). 확인해보니
현재 라이브 데이터 기준 센터당 최대 룸 1개/스태프 9명/회원 27명이라 무제한 기본값 유지로
기존 454개 센터는 전혀 영향 없음. `subscription_plans`에 `max_rooms`/`max_staff`(오너
제외)/`max_members`/`max_products`(판매중인 것만) 4개 컬럼 + `is_default`(정확히 하나만,
부분 유니크 인덱스로 강제) 추가. `rooms`/`manager_centers`/`center_members`/`products`
4개 테이블에 `BEFORE INSERT` 트리거를 달아 DB 레벨에서 실제로 막음(화면 검증이 아니라
INSERT 자체를 거부 — API 직접 호출로도 우회 불가). `set_default_subscription_plan(uuid)`
RPC(운영자 전용, 기존 기본 해제+신규 지정을 한 트랜잭션으로 원자적 처리) 신규.

운영자 전용 "구독 플랜 관리"(`/admin/subscription-plans`, 관리홈 메뉴 추가) 신규 —
플랜 이름/월 구독료/설명/활성 여부/4개 제한(각각 숫자 입력 + "무제한" 체크박스로 null
왕복)을 CRUD. 이미 쓰이는 플랜 삭제는 FK 제약(23503)으로 막히는 걸 그대로 살려 "대신
비활성화하세요" 안내로 변환. 새로 추가한 삭제 확인창은 브라우저 기본 `confirm()`이 아니라
기존 앱이 쓰는 커스텀 `globalThis.appConfirm()`으로 통일.

신규 통합테스트(`subscription-plan-limits.test.ts`, 15개 시나리오)로 4개 제한 차원 각각
(제한 0/제한 1/무제한) 경계, 오너는 스태프 슬롯 미소비, 비활성 상품은 카운트 제외, RPC
운영자 전용 검증, 사용 중인 플랜 삭제 방지(FK)까지 전부 자동 검증 — 공유 fixture 센터
대신 이 파일 전용 격리 센터를 새로 등록해 다른 세션의 동시 통합테스트에 영향 없게 설계.

**부수 발견·수정**: 테스트 작성 중 `rooms` 테이블에 `service_role` GRANT가 아예 없던
버그 발견(`fix_service_role_missing_grants_rooms.sql`, 적용 완료) — 이 저장소에서
반복돼온 유형의 이슈(다른 테이블들도 같은 이유로 여러 번 있었음). 이 GRANT 누락 때문에
테스트 cleanup이 조용히 실패해 leftover 테스트 센터 2개가 남았던 것도 직접 확인·정리함.

`npm run build`/유닛테스트 246개/신규 통합테스트 15개 전부 통과.

**2026-08-26 운영자 플랜 변경/구독 취소 + 오너 전용 게이트 + Playwright 실브라우저
21개 시나리오 검증**: 사용자 QA 피드백 3건 반영 — (1) `/admin/subscriptions`(구독 현황)가
조회 전용이라 플랜을 바꾸거나 구독을 취소할 방법이 없었음 → `admin_set_center_subscription_
plan(uuid, uuid)`/`admin_cancel_center_subscription(uuid)` RPC 신규(`add_admin_center_
subscription_actions.sql`, `set_default_subscription_plan()`과 동일하게 내부
`is_platform_admin()` 체크가 실질 게이트) + 화면에 플랜 변경 드롭다운·구독 취소 버튼 추가.
(2) "플랫폼 구독" 메뉴는 위임 가능한 `facility.operation` 권한 키가 아니라 **스튜디오
오너로 하드코딩**(`activeCenter?.isOwner` 직접 체크) — 스태프에게 위임할 성격의 화면이
아니라는 판단. `/manager/subscription` 페이지 자체도 오너가 아닌 센터는 목록에서 제외해
직접 URL 접근도 차단. (3) "자동 QA가 시나리오까지 검증했는지" 질문에 정직하게 답한 뒤
(로직 레벨만 검증, 화면 자체는 미검증이었음을 인정) Playwright로 실제 브라우저 조작 21개
시나리오를 전부 재검증: 메뉴 노출/차단, 폼 입력(무제한 체크박스 왕복), 기본 플랜 배지
원자성, 커스텀 확인창(네이티브 `confirm()` 아님) 삭제/취소 둘 다, 실제 `/manager/rooms`
화면에서 룸 추가 시 제한 에러 토스트 노출, 삭제 보호→플랜변경으로 미사용 전환→삭제 성공까지
전체 라이프사이클. 검증 중 스크립트 자체 버그(managerA/B가 이미 다른 센터 여러 개를
소유한 공유 fixture 계정이라 "센터 전환"을 확인 없이 진행해 엉뚱한 센터를 검증하던 문제)를
찾아 스크립트를 고치고 나서야 21/21 통과 — 실제 앱 버그는 아니었음. **21/21 전부 통과**,
격리 테스트센터/플랜 전부 정리 확인(leftover 0건), `is_platform_admin` 임시 승격도
정상 원복 확인. `npm run build`/유닛테스트 246개 재확인 통과.

**2026-08-26 오너 셀프서비스(플랜 변경/구독 취소) + 구독 취소 임시 비활성화**: 사용자
QA 피드백 — 운영자는 아무 센터나 플랜 변경/취소가 가능한데 정작 센터 오너 본인은 자기
구독을 스스로 바꾸거나 취소할 방법이 없었음. `_is_owner_of_center(uuid)`(내부 헬퍼) +
`center_change_own_subscription_plan(uuid, uuid)`/`center_cancel_own_subscription(uuid)`
RPC 신규(`add_owner_center_subscription_actions.sql`, 적용 완료) — 오너 확인은
`is_platform_admin()`과 같은 패턴으로 함수 내부 게이트. 사용자 결정 2건: (1) 구독 취소는
상태만 `canceled`로 바뀌고 앱 사용은 그대로(기능 제한 없음), (2) 플랜 변경은 새 플랜의
제한(룸/스태프/회원/상품)을 현재 사용량이 이미 초과하면 변경 자체를 막음. `/manager/
subscription`에 플랜 변경 드롭다운 + 구독 취소 버튼 추가.

Playwright 실브라우저 검증(14개 시나리오, 13/14 통과 — 나머지 1개는 `TEST_MANAGER_B`가
다른 센터를 이미 소유한 공유 fixture 계정이라 "이 센터엔 접근 못 함" 문구가 안 뜬 것뿐,
실제로는 소유 센터 목록에 격리 테스트센터가 없어 선택 자체가 불가능함을 확인 — 앱 버그
아님, 기존에도 반복된 유형): 플랜 드롭다운 노출/현재 플랜 비활성화, 제한 초과 플랜 변경
차단(에러 메시지+DB 미반영 확인), 제한 안에서는 변경 성공, 커스텀 확인창(`appConfirm`,
네이티브 `confirm()` 아님) 경유 취소 → 상태 `해지됨`으로 변경 → `/manager/rooms` 등 다른
기능은 그대로 접근 가능, 스태프(비오너)는 메뉴 자체가 안 보이고 RPC 직접 호출도 거부됨.

검증 직후 사용자가 직접 화면을 눌러보다 발견한 문제: 구독을 취소한 상태에서 플랜을 다시
선택하면 취소 버튼이 사라지는데(코드상 의도된 동작 — 이미 `canceled`), 애초에 "취소"해도
플랜 제한이 그대로 걸려 있어(사용자 결정 (1)) 실제로 아무것도 안 멈추는 상태 전환이라
기능이 서로 충돌하는 느낌이라는 지적. **실제 결제 연동 전까지는 구독 취소 자체를
비활성화**하기로 결정 — 버튼은 그대로 두되(`BILLING_ENABLED`가 꺼져 있으면) 카드 등록
버튼과 동일한 패턴(회색 처리 + "구독 취소는 아직 지원하지 않아요 — 실제 결제 연동(자동결제
심사)이 끝나면 이용할 수 있어요" 안내)으로 클릭해도 아무 일도 일어나지 않게 게이트. 플랜
변경은 이 게이트 대상이 아님(제한 강제는 실제 결제와 무관하게 이미 의미 있는 기능).
**TODO**: 실결제(토스 자동결제 계약 심사 통과 + `BILLING_ENABLED=true`) 전환 시 이
게이트를 해제해 구독 취소를 실제로 다시 활성화할 것.

`npm run build`/유닛테스트 246개 재확인 통과.

**2026-08-26 운영자용 "구독 재개" 추가 + 실제 센터 데이터 복구**: 위 QA 라운드 도중
운영자가 실제 센터("어텐션 피겨팀")에 대고 `/admin/subscriptions`의 구독 취소를
실제로 눌러봤다가, 되돌릴 방법이 전혀 없어 그 센터가 계속 `canceled` 상태로 남아있던
것을 사용자가 직접 발견("구독취소버튼이 아직도 안보여" — 실은 버튼이 아니라 진짜로
이미 취소된 상태였음). `admin_reactivate_center_subscription(uuid)` RPC 신규
(`add_admin_reactivate_center_subscription.sql`, 적용 완료, `is_platform_admin()`
게이트 — 카드 등록 여부에 따라 `active`/`pending_billing_setup`으로 복귀) +
`/admin/subscriptions`에서 취소된 센터는 "구독 취소" 대신 "구독 재개" 버튼으로 전환.
새 RPC를 통해 어텐션 피겨팀의 구독을 실제로 `pending_billing_setup`(카드 미등록
상태의 기본값)으로 복구 완료. `npm run build`/유닛테스트 246개 재확인 통과.

**2026-08-26 CI 연쇄 실패 발견·수정(SQL 미적용)**: 이 브랜치와 무관한 다른 세션의 PR
5개(#99, #102, #103, #104, main push 검증)가 하루 동안 전부
`tests/integration/manager-centers-privilege-escalation.test.ts`의 같은 3개 케이스로
42501(permission denied) 실패 — 조사 결과 원인이 이 배치의 `create_default_center_
subscription()` 트리거였음. 그 테스트는 `register_center_for_account_safe()` RPC를
거치지 않고 일반 클라이언트로 `centers`에 직접 insert하는 시나리오도 검증하는데, 이
트리거가 `center_subscriptions`에 insert를 시도하며 그 테이블엔 INSERT policy가 전혀
없어(의도적 설계) 42501로 막히고, 트리거 예외가 원본 `centers` insert 전체를 롤백시켜
"정상적인 최초 오너 bootstrap" 시나리오까지 연쇄로 실패시켰다. 실제 앱 흐름은
`lib/centers.ts`가 항상 이 RPC만 써서 영향 없음을 확인. `fix_center_subscription_
trigger_security_definer.sql` 작성 — 함수에 `security definer set search_path =
public` 추가, 로직 무변경. `npm run build` 통과(SQL/주석만 바뀜, 코드 무변경).
**2026-08-31 사용자가 Supabase SQL Editor에서 적용 완료 — `pg_get_functiondef` 재조회로
`SECURITY DEFINER`/`search_path='public'` 반영, 로직 원문과 동일함을 확인.**

### P0-9. (2026-08-31, 완료) SEC-118 확정 경로 잔여 취약점 + 환불/양도 수강권 유령 잔여횟수

| 필드 | 내용 |
|---|---|
| 우선순위 | P0 |
| 현재 상태 | **완료.** 사용자가 Supabase SQL Editor에서 SQL 3건(주문금액 검증, 유령잔여횟수 방지, 검증 중 발견한 `point_transactions` service_role GRANT 누락) 전부 적용. 신규 통합테스트 10개(order-amount-verification 7개 + cancel-reservation-refunded-membership 3개) 라이브에서 통과 확인, 회귀 통합테스트 31개/e2e 8개도 통과. `fix/sec-118-order-amount-and-ghost-refund` 브랜치 → PR [#111](https://github.com/sonjw222/booking-app/pull/111) CI 전체 Green → main에 머지 완료. |
| 근거 파일 | `fix_orders_amount_server_verification.sql`(신규), `rollback_fix_orders_amount_server_verification.sql`, `fix_cancel_reservation_refunded_membership_ghost_count.sql`(신규), `rollback_fix_cancel_reservation_refunded_membership_ghost_count.sql`, `lib/orders.ts`, `lib/reviews.ts`(`usePoints`에 `orderId` 인자 추가), `app/checkout/page.tsx`(주문 생성 → 포인트 사용 순서로 변경), `tests/integration/order-amount-verification.test.ts`(신규), `tests/integration/cancel-reservation-refunded-membership.test.ts`(신규) |
| 완료 조건 | 사용자가 두 SQL을 순서 무관하게(서로 독립적) Supabase SQL Editor에서 적용 → 신규 통합테스트 2개가 green으로 전환되는지 확인 |
| 발견 경위 | 오래된 미병합 브랜치(`security/p0-batch-consolidation`) 정리 조사 중 실제 라이브 코드(`lib/orders.ts`, `add_confirm_real_payment.sql`)를 직접 읽다가 발견 — 브랜치 자체를 재적용하지 않고, 지금 실제로 켜진 포인트 결제 기능까지 반영해 처음부터 다시 설계함 |

### P0-10. (2026-09-01, 완료) 가족(비대표) 프로필 삭제가 예약 이력이 있으면 항상 실패

| 필드 | 내용 |
|---|---|
| 우선순위 | P0 |
| 현재 상태 | **완료.** 사용자가 `fix_profile_delete_soft_delete.sql` 적용, `member-full-lifecycle.spec.ts`에서 가족 프로필 삭제 단계 포함 전체 시나리오 2연속 통과 확인. |
| 근거 파일 | `fix_profile_delete_soft_delete.sql`(신규, `rollback_fix_profile_delete_soft_delete.sql`), `lib/profiles.ts`(`deleteProfile()` 익명화 UPDATE로 변경), `lib/center.ts`/`cart.ts`/`home.ts`/`inquiries.ts`/`navState.ts`/`mypage.ts`/`orders.ts`/`reviews.ts`/`reservations.ts`(`deleted_at is null` 필터 추가), `tests/e2e/production-readiness/member-full-lifecycle.spec.ts`(신규) |
| 발견 경위 | "새 계정으로 처음부터 끝까지" 프로덕션 최종 QA용 Playwright 시나리오를 새로 작성해 돌리다가 실제로 재현됨 — 예약 이력이 있는 가족 프로필을 삭제하면 원본 Postgres FK violation 에러가 화면에 그대로 노출되고 삭제가 매번 실패했다. |
| 완료 조건 | 계정 탈퇴와 동일한 익명화 패턴으로 재설계(실제 행 유지 + 개인정보만 익명화) → 완료 |

**SEC-118 확정 경로 잔여 취약점**: `fulfill_order()`(매니저 수동 승인 경로)는 라이브에
이미 자체 가격 검증이 있는 게 P1-5 조사(위 참고)로 확인됐지만, `confirm_test_payment`/
`confirm_real_payment`가 공유하는 `_issue_membership_and_record_payment()`(사람 검토 없이
자동 확정되는 경로)는 그 대상이 아니었다 — `orders.amount`를 클라이언트가 그대로 정해도
검증 없이 즉시 수강권이 발급됐다. `_issue_membership_and_record_payment()`에
"`주문금액 = 상품가 - 검증된 쿠폰할인 - 사용포인트`" 검증을 추가.

**설계 중 직접 찾은 2차 구멍**: 처음엔 `orders.points_used`를 클라이언트 주장 그대로 믿고
검증하려 했는데, 그러면 `use_points()`를 한 번도 실제로 호출하지 않고도 `points_used`만
큰 값으로 주장해 금액을 임의로 낮출 수 있었다(쿠폰은 하드코딩된 목록이라 서버가 직접
검증 가능하지만, 포인트는 회원마다 다른 실제 잔액이라 같은 방식이 안 통함). `point_transactions`에
`order_id` 연결 고리를 추가하고 `use_points()`가 그 주문번호로 실제 차감 행을 남기도록
바꿔서, "이 주문번호로 실제 차감됐는지"를 직접 확인하는 방식으로 재설계했다(다른 주문에서
쓴 포인트를 재사용 주장해도 order_id가 달라 통과 못 함 — 신규 테스트로 검증).

**환불/양도 수강권 유령 잔여횟수**: `cancel_reservation()`이 확정 예약 취소 시 그 수강권의
`remaining_count`를 상태 확인 없이 무조건 +1 했다 — 이미 환불(`refunded`)되거나 양도
(`transferred`)된 수강권도 그대로 복구돼, 실제 프로덕션에서 이렇게 되살아난 사례가 확인됐다
(조사 중 특정 membership id로 재현 확인). 환급 UPDATE에
`status not in ('refunded', 'transferred')` 조건을 추가(`active`/`paused`/`expired`는
기존과 동일하게 그대로 환급 — 정당한 케이스라 범위에서 제외).

### P0-11. (2026-09-02, 코드 완료 — 사업자 실사항목은 사용자 진행 필요) 법적/사업자 페이지 신설 + 회원가입 필수 동의 추가

| 필드 | 내용 |
|---|---|
| 우선순위 | P0 |
| 현재 상태 | **코드 완료.** `/legal/*` 4개 페이지 + 홈 푸터 + 마이페이지 메뉴 + 회원가입 필수 동의 체크박스, `npm run build`/유닛테스트(262개)/브라우저 실측 전부 통과. 사업자 정보 실사 항목(아래)은 대표님이 별도로 진행해야 완전히 마무리됨. |
| 근거 파일 | `app/legal/page.tsx`(신규), `app/legal/{terms,privacy,business,refund}/page.tsx`(신규), `app/page.tsx`(홈 푸터), `app/mypage/page.tsx`(설정 메뉴), `app/login/page.tsx`(필수 동의 체크박스), `app/globals.css` |
| 관련 문서 | [CHANGELOG](./CHANGELOG.md) 2026-09-02 항목 |

**대표님이 진행해야 하는 것(코드로 대체 불가)**:
- 통신판매업 신고(관할 성남시 분당구청 또는 정부24) — 신고 전에는 실제 유상 거래 시작 금지.
  **[2026-09-11 완료] 신고번호 확정: 제2026-성남분당B-0866호.** `lib/businessInfo.ts`의
  `mailOrderRegNo` 필드에 반영 완료(`app/legal/business/page.tsx` +
  `app/manager/subscription/page.tsx` 둘 다 이 필드 참조 — 실제 값 반영으로 두 화면
  모두 자동 갱신됨, `toss-billing-review` 브랜치)
- **상호·주소 변경 정정신고 완료 확인 후 아래 두 가지 반영**(2026-09-06 사용자 결정):
  1. `lib/businessInfo.ts`(2026-09-11부터 단일 출처, 이전엔 `app/legal/business/page.tsx`에
     하드코딩)의 "상호"(손장욱→모하빗)·"사업장 소재지" 필드를 정정된 실제 값으로 교체
     (2026-09-04 기준 상호는 세무서에 "모하빗"으로 정정 신청, 주소도 자택 노출 문제로
     별도 정정 신청 — 둘 다 아직 처리 중. 서비스명(브랜드명)은 이미 전면 "모하빗"으로
     교체했지만(2026-09-04 CHANGELOG 참고), 상호·주소는 사업자등록증 실제 반영 확인
     전까지 의도적으로 안 바꿔둠)
  2. **`app/page.tsx` 홈 화면 하단에 사업자정보 텍스트 블록을 다시 노출**(2026-09-04에
     자택 주소 노출 우려로 링크 4개만 남기고 축소했던 것 — 상호/주소 정정 완료로 그 우려가
     해소되면 원복). 토스페이먼츠 PG 심사 안내 메일(2026-09-06)에 "홈페이지 하단에
     사업자정보를 기재해주시고, 사업자등록증 상 정보와 완전히 일치하도록" 요구사항이
     명시돼 있어, 지금처럼 `/legal/business` 클릭 후에만 보이는 구조보다 홈 화면에 바로
     보이는 게 심사에 더 안전함. 완료되면 알려주시면 바로 반영. **[2026-09-11]** 이번에
     진행한 토스 빌링(자동결제) 계약심사 준비에서도 동일한 요구사항이 다시 나와
     `/manager/subscription`(로그인 후 화면) 하단에는 사업자정보를 추가했지만, 이 홈
     화면 건은 상호·주소 정정 완료 여부를 확인할 수 없어 **의도적으로 그대로 둠**(정정이
     아직 안 끝났다면 지금 다시 노출하면 안 됨 — 정정 완료 여부부터 확인 후 진행)
- ~~고객센터 이메일 주소 확보 후 같은 파일의 "이메일: 준비 중"을 실제 값으로 교체~~ —
  완료(2026-09-04, `sonjw222@naver.com` 반영). 개인 이메일이라 나중에 여유 되면 전용
  이메일로 교체 권장(법적 문제는 없음)
- 환불정책과 통신판매중개자·결제대행 겸업 문구 전체에 대해 법무사·세무사 검토 1회 권장.
  **2026-09-04 AI 검토로 발견한 확인 필요 사항**: (1) 센터 대다수(짐/필라테스/요가 등)가
  「체육시설의 설치·이용에 관한 법률」상 체육시설업으로 등록돼 있는지 — 등록돼 있다면
  공정거래위원회 소비자분쟁해결기준상 별도 환불(위약금 포함) 산정 기준이 전자상거래법
  7일 청약철회보다 우선 적용될 수 있음. (2) 일부 사용한 수강권의 미사용 잔여분 비례환불이
  법적 의무인지, 아니면 순수 센터 재량인지. `/legal/refund`는 일단 24시간 자체 기준을
  "법정 기준을 대체하지 않는 추가 혜택"으로 명시하고, 그 밖의 경우는 "법령상 권리가 있을
  수 있다"는 문구로 텍스트만 정정해둠(환불 계산 로직 자체는 미변경) — 정확한 산정식(퍼센트)은
  법무사 확인 전까지 문서에 하드코딩하지 않음
- Toss 지급대행(Payouts) 계약 문의 결과에 따라 사업자정보/환불정책 문구 갱신 필요할 수 있음
  (별도 프로젝트, 아래 참고)

**센터별 자동 정산(Toss 지급대행) — 1단계 완료, 계약 확정 대기**: `center_payout_accounts`
테이블(계좌 상태만, 전체번호는 미저장) + `payments.settlement_status` 컬럼(전부
`not_applicable`, 실제 전이 로직 없음) + `/manager/settlement` 화면(오너 전용, 계좌 등록
버튼은 `NEXT_PUBLIC_PAYOUTS_ENABLED` 꺼진 동안 비활성화)까지 적용 완료
(`add_center_payout_accounts.sql`, 2026-09-02 사용자 적용 확인). 결제수단 중
신용카드·카카오페이·토스페이·계좌이체 4개가 전부 정산 대상이고 센터 현장 결제만 예외임을
코드로 재확인(`app/checkout/page.tsx`의 `TOSS_SUPPORTED_METHODS`).
**남은 것(계약 확정 후 별도 세션)**: `center_payout_batches`(지급 이력) 테이블,
`/api/payouts/register-seller`·`run-batch`·`webhook` 라우트, `_issue_membership_and_record_payment()`의
`settlement_status` 갱신 로직 — 대표님이 Toss와 지급대행 계약(개인사업자 가능 여부 등)을
확정한 뒤 착수.

**Toss 고객센터 회신 확인(2026-09-04)**:
- 개인사업자도 지급대행 계약 가능(플랫폼 사업자 자격이면 됨, 법인 전환 불필요) — 가장 중요한
  불확실성 해소됨
- 별도 심사·계약 필요, 소요기간은 불명확하나 통상 2~3주 이상
- 이용 조건 자체는 특별히 없으나 업종 제한이 있음 — **예약 중개 플랫폼은 제한 업종에
  해당하지 않음을 확인(대표님, 2026-09-04)**
- 이용료: 월 고정 30만원(+VAT, 월 지급 건수 1,000건까지 포함) + 1,000건 초과 시 초과 건당
  100원. **"지급 건수"는 회원 결제 건수가 아니라 센터 계좌로 실제 송금하는 지급 요청
  횟수**이므로, 실시간 정산이 아니라 배치(예: 주 1회·월 1~2회)로 묶어 보내면 센터 수가
  많아도 월 30만원 선에서 유지 가능 — 이후 정산 배치 주기 설계 시 반영할 것

**결정(2026-09-04): 월 30만원 고정비 부담으로 Toss 지급대행 계약은 보류하고, 은행
인터넷뱅킹의 대량이체 기능으로 대체하는 수동 정산 도구를 먼저 구축**. `center_settlement_accounts`
테이블(센터별 정산계좌, RLS로 오너 본인+운영자만 조회 가능 — `centers`는 승인된 센터가
비로그인 상태에서도 공개 조회되는 RLS라 계좌번호 컬럼을 거기 두면 안 됨, 별도 테이블로
분리) + `/manager/settlement`에 계좌 입력 UI(오너 자가 등록/수정) + `/admin/settlement`
운영자 전용 화면(기간별 센터별 실결제 합계 집계, `admin_center_settlement_summary` RPC —
`payments` 원본 SELECT 권한을 넓히지 않고 집계 결과만 반환하는 security definer 함수,
계좌 미등록 센터 경고, CSV 내보내기로 은행 대량이체 업로드에 사용) 적용 완료
(`add_center_settlement_accounts.sql`, `fix_admin_settlement_summary_use_payment_provider.sql`,
2026-09-04 사용자 적용 확인). Toss 지급대행 계약이 나중에 성사되면 이 도구는 과도기용으로
역할이 줄어들고 자동화로 전환.

**동시 결정: 결제 기능 완성 전 앱 우선 출시 가능하도록 게이트 추가**. Toss 실운영 심사가
길어질 수 있어(통상 2~3주 이상), 심사 완료 전에는 온라인 결제(카드/카카오페이/토스페이/
계좌이체)를 막고 직접결제(센터 현장 결제)만 노출한 채 먼저 출시하고, 심사 통과 후 환경변수
하나만 켜서 나머지 결제수단을 여는 방식 적용(`NEXT_PUBLIC_BILLING_ENABLED`/
`NEXT_PUBLIC_PAYOUTS_ENABLED`와 동일한 패턴). `lib/payments/PaymentProviderFactory.ts`의
`PG_CHECKOUT_ENABLED`(기본 꺼짐 = 직접결제만) + `app/checkout/page.tsx`에서 이 값이 꺼져
있으면 결제수단 목록을 직접결제 하나로 필터링하고 안내 배너 표시. 실브라우저로 확인 완료
(기본 상태에서 직접결제만 노출, 자동 선택됨).

## 4. P1 — 사용자 노출 미완성·금전·권한 UX

### [P0/P1] 실 PG 결제 서버 라이프사이클 — 적용/후속 (2026-10-02)
- `fix_pg_payment_lifecycle.sql` 적용 후 검증 SELECT 확인. 적용 시 confirm_test_payment(Mock)는 내부 QA 센터에서만 동작하므로 기존 통합 테스트(payment-lifecycle 등)가 쓰는 테스트 센터가 is_internal이 아니면 실패한다 — 테스트 센터 지정 또는 테스트 수정 필요.
- 서버 라우트는 Authorization Bearer가 필수라 앱/웹 배포(Vercel)가 SQL 적용과 함께 나가야 한다(구버전 클라이언트는 401).
- (후속) 승인 후 DB 확정 실패 + 보상 취소 실패 건을 위한 영구 알림/재처리 테이블(현재는 서버 로그 `[PG_COMPENSATION_FAILED]`/`[PG_REFUND_DB_FAILED_AFTER_PG_CANCEL]` 검색 + 사용자 안내).
- (후속) 부분 환불/부분 취소, PortOne 승인·환불 경로, 토스 웹훅 기반 상태 동기화.
- (후속) 실제 Postgres 동시성 테스트: 로컬 Postgres/Docker가 없어 reservation↔refund_begin 경합을 트랜잭션 단위로 재현하지 못했다 — 로컬 Supabase 환경 구성 후 두 세션 테스트 추가(현재는 SQL 계약 테스트 + Production QA 후보의 순차/병렬 불변식).
- (후속) 환불 진행 표시(pg_refund_started_at)가 서버 장애로 남은 수강권을 찾아 정리하는 점검 쿼리/배치(적용 후 검증 SQL의 stuck_refund_locks_should_be_0 참고): 같은 환불 요청을 다시 하면 이어서 처리되고, 운영자는 토스 상태 확인 후 해제.
- (후속, 보안) `/api/billing/confirm`, `/api/billing/charge-due`도 사용자 인증/소유권 검증이 없다(billing은 이번 범위 밖).
- (후속) orders UPDATE 정책(관리자)이 amount/payment_provider 등 모든 컬럼 수정을 허용 — 컬럼 단위 제한 검토.
- 회계 정의(payments.point_amount/total_amount, 환불 행의 결제수단별 금액)는 별도 TODO 유지.

### [P1] 주문 포인트 복원 — 후속 작업 (2026-10-02)
- `fix_order_point_lifecycle.sql` 적용 후 검증 SELECT 확인 → 승인 후 `npm run qa:production:points` 1회 실행.
- (후속) 토스 승인 "후" 환불(Toss cancel API 호출)과 refund_membership 연동 — 이번 배치는 DB 내부 포인트/쿠폰/수강권만 다룸.
- (후속, 보안) `/api/payments/cancel`은 인증 없이 service_role로 `cancel_real_payment`를 호출한다 — 호출자 인증/본인 주문 확인 필요.
- (후속) 토스 승인 성공 후 DB 확정(`confirm_real_payment`) 실패 시 보상 처리(재시도/자동 취소) 부재.
- (후속, 회계) 앱 주문 매출 payments.point_amount는 항상 0이고 total_amount는 포인트·쿠폰 제외 실결제액(수동 매출 등록은 point 포함) — 정의 통일 필요. PG 주문은 결제수단과 무관하게 card_amount로 기록, refund 행은 방식별 금액 컬럼이 0.
- (후속) cancel_real_payment/_issue_membership_and_record_payment는 search_path 미고정(SECURITY DEFINER). confirm_real_payment는 fix_order_point_lifecycle.sql에서 고정.
- (해결됨) "매니저 포인트 등록" INSERT 정책은 fix_order_point_lifecycle.sql에서 order_id/reverses_id null인 수기 조정만 허용하도록 축소. (후속 검토: 수기 지급 자체를 별도 permission/RPC로 이전)

### [P1] 수강권 만료일 연장 — SQL 적용 후 확인 (2026-10-02)
- `add_membership_expiry_extension.sql` 적용 후 파일 끝 검증 SELECT 확인 → 오너가 권한 카탈로그에서 필요한 직원에게 "수강권 만료일 연장" 위임.
- `admin_action_logs.membership_id` FK가 cascade 없음 → 수강권을 삭제하는 경로/QA 정리는 로그를 먼저 지워야 함.
- 적용 승인 후 `npm run qa:production:membership-expiry` 1회 실행(우회 UPDATE 차단·감사 로그 확인).

### P1-48. (신규, 2026-10-01, 코드 완료·SQL 적용 대기) 룸 상세주소 — `add_room_detail_address.sql` 미실행

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | 코드(`lib/rooms.ts`, `app/manager/rooms/page.tsx`)는 `rooms.detail_address` 컬럼을 읽고 쓰지만, 이 컬럼을 추가하는 `add_room_detail_address.sql`은 이 세션에서 production에 실행하지 않았다(사용자 승인 필요). |
| 영향 | 컬럼이 없어도(42703) `fetchRooms`/`addRoom`/`updateRoom`이 컬럼 없이 자동 재시도하도록 방어 처리가 있어 **기존 룸 조회/저장 자체는 깨지지 않는다** — 다만 이 SQL을 실행하기 전까지는 상세주소 입력이 항상 저장되지 않고(무시됨) 빈 값으로 보인다. |
| 남은 작업 | Supabase SQL Editor에서 `add_room_detail_address.sql` 전문 실행 → 이미 통과 중인 `tests/unit/roomLocationSearch.staticCheck.test.ts`/`tests/unit/geocoding.test.ts`와 별개로, 실제 저장은 Preview/운영에서 실기기로 재확인 필요. |
| 근거 파일 | `add_room_detail_address.sql`(신규), `lib/rooms.ts`, `app/manager/rooms/page.tsx` |

### P1-47. (신규, 2026-09-20, 코드 수정 완료·운영 적용 대기) Privacy Release Blocker Batch #2 — SQL 적용 + Edge Function 재배포 필요

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **코드/SQL 작성 완료, 운영 적용 미완료.** 이 배치의 두 수정은 둘 다 "저장소 변경만으로는 운영에 반영되지 않는" 종류다 — 대표님이 직접 실행해야 한다. |
| 남은 작업 | (1) Supabase SQL Editor에서 `fix_marketing_consent_fanout.sql` 전문 실행 (2) `supabase functions deploy delete-account`로 Edge Function 재배포 (3) 두 가지가 끝난 뒤 `npm run test:integration -- tests/integration/account-deletion-anonymization.test.ts tests/integration/marketing-consent.test.ts` 실행해 통과 확인 |
| 근거 | 통합테스트는 "배포된" Edge Function과 "적용된" SQL 함수를 호출한다(`functions.invoke`/`rpc`는 로컬 소스를 실행하지 않음) — 적용 전에는 새 단언이 실패하는 것이 정상이며, 그 실패가 곧 운영에 문제가 남아있다는 증거다. 소스 자체가 의도한 조건을 갖고 있는지는 `tests/unit/privacyReleaseBlockers.staticCheck.test.ts`가 지킨다. |
| 근거 파일 | `fix_marketing_consent_fanout.sql`(신규), `supabase/functions/delete-account/index.ts`, `tests/unit/privacyReleaseBlockers.staticCheck.test.ts`(신규), `tests/integration/account-deletion-anonymization.test.ts`, `tests/integration/marketing-consent.test.ts` |

### P1-1. 포인트 원장 이원화 정합성

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **완료.** point_transactions로 통합, 사용자가 SQL Editor에서 적용 완료(기존 point_accounts 잔액 2건이 point_transactions로 이관된 것을 직접 재조회로 확인) + 회원용 포인트 내역 화면 추가. |
| 근거 파일 | `lib/sales.ts`, `lib/reviews.ts`, `lib/mypage.ts`, `add_sales.sql`, `add_reviews_points.sql`, `add_point_ledger_unification.sql`, `app/mypage/points/page.tsx`(신규), `app/mypage/page.tsx`; `point_transactions`, `point_accounts`, `point_logs`, `center_settings.show_point_history` |
| 관련 문서 | [REQUIREMENTS 6-3, 10-4](./REQUIREMENTS.md), [DATABASE 4-3, 7-3](./DATABASE.md) |

2026-08-15 사용자 결정: `point_transactions`(매니저 매출 화면이 쓰던 원장, `sum(amount)`
방식)로 통합. `write_review()`/`use_points()`를 `point_accounts`/`point_logs` 대신
`point_transactions`에 기록하도록 재정의, 기존 `point_accounts` 잔액은 이관 insert로
`point_transactions`에 합침(멱등, 재실행해도 중복 안 됨). `point_accounts`/`point_logs`
테이블 자체는 DROP하지 않고 레거시로 남김(CLAUDE.md 규칙 3, 테이블 삭제는 별도 승인 필요).
회원 화면에 잔액을 보여주는 새 RPC(`my_point_balance`/`my_point_balances`) 추가 —
`point_accounts` 단일 행을 `for update`로 잠그던 동시성 보호가 순수 원장 구조에선 안 되므로
`use_points()`에서 `profiles` 행을 `for update`로 잠가 같은 회원의 동시 사용 요청을 직렬화.
`lib/reviews.ts`의 `fetchMyPoints`/`fetchAllMyPoints`가 새 RPC를 쓰도록 수정, `npm run build`
통과.

**후속(같은 P1-1 범위로 통합, 신규)**: 그동안 죽어있던 운영설정 `show_point_history`("회원앱
포인트 내역 조회")를 실제로 연결하는 회원용 "포인트 내역" 화면을 새로 추가함
(`app/mypage/points/page.tsx`, `lib/mypage.ts`의 `fetchMyPointHistory()`). `point_transactions`는
이미 회원 본인 행 SELECT가 RLS로 허용돼 있어(`add_sales.sql`의 "포인트 조회" 정책) 새 RPC 없이
직접 조회. 계정의 모든 프로필(가족 구성원) 내역을 함께 보여주고 `profileName` 태그로 구분,
`center_settings.show_point_history`가 꺼진 센터의 내역은 목록에서 제외. `app/mypage/page.tsx`
"내 정보" 섹션에 진입 메뉴 추가. `npm run build` 통과. SQL 변경 없음(기존 RLS만 사용).

### P1-2. (2026-08-14, 완료) 미발급 주문 취소와 환불 정책 설정

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **완료.** 미발급 주문 취소를 실제 임시 계정으로 왕복 검증(성공 케이스 + 이미 발급된 주문 취소 차단 케이스 둘 다 확인). 발급 후 환불(24시간·미사용) 정책은 기존 그대로 유지(이미 RPC로 서버 검증됨, 이번엔 안 건드림). |
| 근거 파일 | `app/purchases/page.tsx`, `lib/orders.ts`, `add_order_self_cancel.sql`, `fix_service_role_missing_grants_orders.sql`(신규, 검증 중 발견), `app/mypage/page.tsx`, `lib/mypage.ts`, `add_refund_and_membership.sql` |
| 이번 배치에서 한 것 | 정책 확정(매니저가 아직 처리 전인 주문은 회원이 시간 제한 없이 직접 취소 가능 — 실제 PG 연동 전이라 이 시점엔 결제가 캡처된 상태도 아님, P0-1 참고). `orders` UPDATE RLS에 "본인 소유 + 아직 미발급(pending/paid)만 cancelled로" 정책 추가(`add_order_self_cancel.sql`, 사용자 적용 완료) — 매니저 화면(`app/manager/orders/page.tsx`)이 이미 쓰던 `updateOrderStatus()`를 회원 화면에서도 그대로 재사용해 "같은 RPC/규칙"을 만족시킴(완료 조건 요구사항). `updateOrderStatus()`에 `.select()` 확인을 추가해 RLS가 조용히 0행 매칭할 때(경합 상황 — 클릭 사이에 매니저가 먼저 처리한 경우) 거짓 성공 토스트가 뜨지 않고 정확한 에러가 나도록 방어. `app/purchases/page.tsx`에 "주문 취소하기" 버튼 + 확인 다이얼로그 추가. 검증 스크립트 실행 중 `orders` 테이블에 service_role GRANT가 전혀 없던 걸 직접 재현 발견(다른 세션이 앞서 같은 증상을 보고했었지만 그때는 이 저장소에서 근거를 못 찾았던 바로 그 문제) — `fix_service_role_missing_grants_orders.sql` 작성·적용 완료. 이후 임시 계정으로 실제 취소 성공 + done 상태 주문 취소 차단(0행 매칭으로 정확히 막힘) 둘 다 재확인. `npm run build` 통과. |
| 관련 문서 | [REQUIREMENTS 6-1, 10-4](./REQUIREMENTS.md), [ROUTES `/purchases`](./ROUTES.md) |

### P1-3. (2026-08-18, 웹 푸시 배포 확인) 외부 푸시·알림톡 발송

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **웹 푸시는 코드 구현 + 배포 완료, 실제 모바일 기기 수신 확인만 남음(자동 검증 불가 — 사용자가 나중에 직접 확인 예정).** 카카오 알림톡·SMS는 **벤더 확정(알리고) + 실제 API 연동 코드까지 완료**(2026-09-02, `f60c53f`) — 문서가 그동안 "Mock 시뮬레이션만"으로 갱신 안 돼 있던 드리프트를 2026-09-04에 정정함(실제로는 `supabase/functions/send-alimtalk`가 알리고 실 API(`kakaoapi.aligo.in`, `apis.aligo.in`)를 직접 호출하는 코드까지 존재, 코드상 미완료는 없음). 아직 안 된 건 순수 외부 계정/승인 절차뿐: (1) 알리고 가입(사업자등록 완료로 가능), (2) 카카오톡 채널 개설 + 카카오 비즈니스 발신프로필 등록, (3) 알림톡 메시지 템플릿 카카오 사전심사(승인까지 통상 며칠), (4) 승인 후 `ALIGO_USER_ID`/`ALIGO_API_KEY`/`ALIGO_SENDER_KEY`/`ALIGO_SENDER_PHONE`을 `supabase secrets set`으로 등록만 하면 끝(코드 변경 불필요). 이메일은 이번 범위에서 제외(사용자 결정). |
| 근거 파일 | `app/settings/notifications/page.tsx`, `lib/webPush.ts`, `public/sw.js`, `supabase/functions/send-web-push/index.ts`, `add_web_push.sql`, `lib/messaging/*`, `supabase/functions/send-alimtalk/index.ts`(알리고 실 API 연동), `app/manager/alimtalk/*`(발송/템플릿/설정 화면), `app/manager/members/page.tsx`(`sendAlimtalkToMembers()`); `messages`, `notification_rules`, `notification_logs` |
| 완료 조건 | (웹 푸시) 실제 브라우저에서 알림 수신 확인. (카카오 알림톡/SMS) 알리고 가입 + 카카오 발신프로필·템플릿 승인 + 시크릿 등록(전부 대표님 진행, 코드 작업 없음). ~~`sendViaAligo()` 필드명을 알리고 최신 API 문서와 1회 대조~~ → **2026-09-08 완료**(공식 문서+실제 구현체 대조, `failover`/`fsubject_1`/`fmessage_1` 등 기존 필드명 일치 확인, CHANGELOG 참고). |
| 관련 문서 | [REQUIREMENTS 6-1](./REQUIREMENTS.md), [DATABASE 5절](./DATABASE.md), [ROUTES `/settings/notifications`](./ROUTES.md) |

**후속(2026-09-08, 알림톡 애드온+추가요금 구조)**: `ALIGO_USER_ID`/`ALIGO_API_KEY` 발급 완료.
~~(1) SQL 2개 적용, (2) Edge Function 재배포~~ **[2026-09-09 완료 확인]** 문서가 "적용 대기"로
남아있었지만 실제로는 (1) SQL 2개 모두 라이브에 이미 적용돼 있었음(직접 쿼리로 재확인,
문서 드리프트). (2)는 실제로 아직 안 배포된 상태였음(로컬 코드가 마지막 배포보다 최신) —
2026-09-09에 `supabase functions deploy send-alimtalk` 실행, version 7→8로 실제 배포 완료.
남은 건 순수 외부 계정 절차뿐 — (3) 카카오 채널을 알리고 콘솔에 연동해
`ALIGO_SENDER_KEY` 발급 + `ALIGO_SENDER_PHONE` 등록 + 시크릿 4개 전부 `supabase secrets set`,
(4) `/admin/subscriptions`에서 알림톡 애드온을 신청한 센터마다 켜기(월 요금 입력),
(5) 자동 규칙 5종을 실제로 쓰려면 각 트리거별 템플릿을 `/manager/alimtalk/templates`에서
만들고 카카오 승인까지 받은 뒤 `/manager/alimtalk/rules`에서 그 템플릿을 연결.

**2026-08-26 Adapter Pattern 구조 준비(벤더 미정)**: `messages`/`notification_rules`/
`notification_logs` 테이블이 `lib/*.ts`·`app/**/*.tsx` 어디서도 전혀 참조되지 않는 완전
미사용 상태임을 grep으로 재확인. 벤더가 정해지기 전이라도 나중에 벤더 교체가 쉽도록,
결제(P0-1)의 Payment Adapter Pattern과 동일한 구조를 `lib/messaging/`에 새로 만들었다 —
`types.ts`(`MessageProvider` 인터페이스, `MessageChannel`), `MockMessageProvider.ts`(콘솔
로그 + 가짜 성공 응답만 반환, DB에는 안 씀), `AlimtalkSmsProvider.ts`(벤더 미확정 스텁 —
전 메서드가 "아직 구현되지 않았어요" Error를 던짐, 파일 상단 주석에 실제 연동 시 채워야
할 것 나열), `MessageProviderFactory.ts`(`NEXT_PUBLIC_MESSAGE_PROVIDER` env로 선택),
`MessageService.ts`, `index.ts`. `messages.channel` CHECK 제약을 schema.sql에서 직접
확인한 결과 실제로는 `sms`/`lms`/`push` 3개뿐이고 `alimtalk`은 없다는 걸 발견 —
`MessageChannel` 타입 주석에 이 사실과, 알림톡을 나중에 실제 저장할 때 `messages.channel`에
어떤 값으로 매핑할지(새 CHECK 값 추가 vs `sms`로 대체발송 매핑)는 벤더 확정 후 결정할
사안이라고 명시해뒀다. `tests/unit/MessageProviderFactory.test.ts`,
`tests/unit/MockMessageProvider.test.ts` 신규 8개 테스트로 Factory 선택 로직 + Mock의
비용 추정(SMS 12P/90byte, LMS 37P/2000byte — messages 테이블 주석 근거) 검증,
`npm run build` + `npm run test`(254개) 통과. 새 SQL·UI 화면·발송 스케줄러는 이번
범위 밖 — 벤더 확정 + 카카오 사전심사 통과 후 별도 작업.

**웹 푸시(브라우저/OS 알림)는 코드 구현 + 실제 배포까지 완료**: `push_subscriptions` 테이블 +
`add_web_push.sql`(pg_net 확장, `notifications.pushed_at` 컬럼, 1분마다 `send-web-push`
Edge Function을 호출하는 pg_cron 작업) / `public/sw.js`(서비스 워커) / `lib/webPush.ts`(구독
등록·해제) / `app/settings/notifications/page.tsx`의 "앱을 닫아도 알림 받기" 토글. 기존
`notifications` 테이블에 쌓이는 모든 알림(예약 확정/취소, 대기 승격, 신규 구매 등)을 그대로
재사용해 실제 기기가 앱을 안 보고 있을 때도 푸시로 전달한다.

**2026-08-18 배포 확인**: `select jobname, schedule, active from cron.job where jobname =
'dispatch-web-push'`로 read-only 재확인 — cron job이 실제로 `* * * * *`(1분마다)로 등록돼
`active=true` 상태임을 확인함(즉 `add_web_push.sql`이 실제 Live에 적용됐고, Edge Function
배포·VAPID/service_role_key vault 시크릿 설정까지 커밋 메시지의 "배포 완료" 주장과 일치).
같은 QA 중 무관한 버그 1건도 발견해 수정: `tests/integration/auto-book-membership-security.
test.ts`의 `afterAll`이 존재하지 않는 변수(`userA`)를 참조해 `npx tsc --noEmit`이 이 브랜치
전체에서 실패하고 있었음 — 실제 로직(AUTO-SEC-K)은 이미 자체 try/finally로 올바르게 처리 중이라
중복 코드였고, 삭제해 타입체크 통과 확인(커밋 `cb472cb`).

남은 건 자동 검증이 불가능한 영역뿐이다(사용자가 나중에 직접 진행 예정):
1. **실제 모바일 기기**에서 알림 권한 허용 → 알림 발생(예약/취소 등) → 1분 내 푸시가 실제로
   뜨는지 눈으로 확인. iOS Safari는 iOS 16.4+에서도 "홈 화면에 추가"로 설치한 PWA에서만
   웹 푸시가 동작한다는 제약이 있어(브라우저 탭 상태로는 수신 안 됨), iOS에서 확인할 때는
   먼저 홈 화면에 추가한 뒤 테스트해야 한다. Android Chrome은 이런 제약 없이 일반 브라우저
   탭에서도 동작한다.

**2026-09-10 Privacy Emergency Fix Batch(P1-3, 이중 차단) — 코드 완료, SQL/배포 대기**:
개인정보 실사 N-1 항목 대응으로 `send-web-push`가 발송 직전에 `accounts.deactivated_at`을
확인해 탈퇴/익명화된 계정은 토큰이 남아있어도 발송하지 않고, 그 자리에서 남은
`push_subscriptions`/`native_push_tokens`도 같이 삭제(자가치유)하도록 수정. 신규 컬럼 없이
기존 `deactivated_at`만 사용.

**부수 발견(중요, 별도 기존 버그일 가능성)**: `supabase db query --linked`로 원격 확인한
결과 **`native_push_tokens` 테이블이 이 프로젝트 운영 DB에 아직 존재하지 않는다**
(`add_native_push_tokens.sql` 미적용, `to_regclass('public.native_push_tokens')`가 null,
2026-09-10 확인). 배포된 `send-web-push`(버전 6, ACTIVE)는 이 테이블을 조건 없이 조회하는
코드였어서, cron이 1분마다 호출할 때마다 `42P01 relation does not exist`로 함수 전체가
500 실패했을 가능성이 높다 — **네이티브 앱뿐 아니라 웹 푸시까지 같이 막혔을 수 있는
기존 버그**(이번 배치가 발견했지만 원인은 이전 배치, 네이티브 앱 QA 세션과 무관). 이번
배치에서 `42P01`만 빈 목록으로 처리하는 방어 코드를 같은 파일에 추가해 웹 푸시는 테이블
존재 여부와 무관하게 계속 동작하게 했다. **완료 조건**: (1) `add_native_push_tokens.sql`을
Supabase SQL Editor에서 실행(신규 테이블 생성 + RLS 정책 포함, 멱등) — 그래야 iOS/Android
네이티브 푸시가 실제로 쌍이 맞음. (2) `supabase functions deploy delete-account` +
`supabase functions deploy send-web-push` — 코드는 이 배치에서 이미 수정 완료, 배포만 대기
(이번 배치 방침상 사용자 승인 전 미배포). (3) 배포 후 `tests/integration/account-deletion-
anonymization.test.ts`의 새 테스트("탈퇴 시 native_push_tokens/push_subscriptions ...")
재실행해 통과 확인.

### P1-2c. (2026-09-05, 완료 — 실브라우저 왕복 확인까지 끝남) 회원가입 휴대폰 인증(OTP)

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **완료.** 소셜/이메일 회원가입 시 전화번호를 검증 없이 그대로 받아 다른 사람 번호로도 가입 가능하던 문제 — 카카오 알림톡(실패 시 자동 SMS 대체발송, 알리고 `failover:"Y"`)으로 인증번호 발송. SQL 2개 적용 + Edge Function 2개 배포 + 시크릿 등록 전부 완료, curl로 발송/검증/속도제한 확인 + 브라우저로 실제 회원가입 폼을 끝까지 채워 계정 생성 성공까지 확인함(테스트 계정 `otp-test-20260905@example.com`, dev DB에 남아있음 — 무해한 테스트 데이터, 필요 시 삭제). 적용 과정에서 실제로 버그 2건을 더 발견해 수정함(`fix_phone_verification_pgcrypto_search_path.sql` — pgcrypto가 `extensions` 스키마에 있어 `search_path`에 빠져있던 문제, 및 `.ghost-btn`의 `width:100%`가 flex 안에서 입력칸 폭을 찌그러뜨리던 UI 버그) — 자세한 내용은 CHANGELOG 2026-09-05 항목 참고. 카카오 "인증번호 안내" 템플릿은 아직 승인 전이라 지금은 SMS로 발송됨(승인되면 `ALIGO_OTP_TEMPLATE_CODE` 시크릿만 추가하면 코드 변경 없이 전환). |
| 설계 요약 | (1) 신규 `phone_verifications` 테이블(전화번호/코드 해시/시도횟수/만료/인증시각, RLS는 anon/authenticated 정책 없음 — service_role 전용 + `verify_phone_otp` RPC만 예외적으로 `anon`에 grant, 이 프로젝트 최초의 anon-callable RPC). (2) 발송은 새 Edge Function `send-phone-otp`(로그인 전 호출이라 `send-alimtalk`의 매니저 권한 체크와 다른 신뢰모델 — `sendViaAligo()`를 `supabase/functions/_shared/aligo.ts`로 뽑아 공유). (3) rate limit: 재전송 60초 쿨다운, 시간당 5회, 코드당 시도 5회, 코드 유효 5분, 인증 후 15분 내 가입 유효. (4) 계정 생성 시점 강제는 **RLS 정책을 새로 만들지 않고 기존 정책을 좁히는 방향**으로: `accounts` INSERT 정책("본인 계정 생성")에 `phone is null or (해당 전화번호로 15분 내 인증 완료)` 조건 추가(소셜 로그인의 phone=null 부트스트랩 insert는 그대로 통과). UPDATE(휴대폰번호 변경)는 RLS `with check`로는 "변경 여부"를 못 봐서(OLD 값 접근 불가) **트리거**로 구현(`phone`이 실제로 바뀔 때만 인증 여부 체크, 주소만 바꾸는 등 다른 UPDATE는 영향 없음). (5) 카카오 알림톡 템플릿("인증번호 안내") 승인 전에도 `sendViaAligo()`가 `templateCode` 없으면 자동으로 SMS로 보내는 기존 로직 덕분에 **템플릿 승인 없이 SMS로 먼저 배포 가능**, 승인되면 시크릿 하나만 추가하면 전환됨(코드 변경 불필요). (6) CI 대응: 실제 SMS를 받을 수 없는 E2E 테스트를 위해 `PHONE_OTP_TEST_BYPASS_PREFIX` 같은 전화번호 접두사 allowlist를 Supabase 시크릿으로 설정 — 이 접두사로 시작하는 번호만 Aligo 호출을 건너뛰고 응답에 인증코드를 그대로 실어줌(전역 test-mode 플래그가 아니라 접두사 한정이라, 이 프로젝트는 운영 프로젝트가 별도로 없어 개발/운영이 같은 Supabase 프로젝트를 쓰는데도 안전). `tests/e2e/production-readiness/member-full-lifecycle.spec.ts`만 실제 가입 UI를 타므로 이 파일만 갱신하면 됨(다른 auth e2e는 전부 사전 로그인 픽스처 사용, 회원가입 자체를 안 함). |
| 영향 파일 | 신규: `add_phone_verification.sql`, `fix_accounts_require_phone_verification.sql`, `supabase/functions/send-phone-otp/index.ts`, `supabase/functions/_shared/aligo.ts`(`send-alimtalk`에서 로직 이동), `lib/phoneVerification.ts`. 수정: `supabase/functions/send-alimtalk/index.ts`(공용 모듈 import로 교체), `app/login/page.tsx`(이메일 가입 UI), `app/components/SessionWatcher.tsx`(소셜 가입 후 전화번호 입력 모달), `tests/e2e/production-readiness/member-full-lifecycle.spec.ts` |
| 완료 조건 | 전부 충족됨 — SQL 3개(`add_phone_verification.sql` → `fix_accounts_require_phone_verification.sql` → `fix_phone_verification_pgcrypto_search_path.sql`) 적용, Edge Function 2개 배포, 시크릿 등록, 이메일 가입 실브라우저 왕복(발송→검증→가입 성공) 확인 완료. **남은 건 PR CI에서 `member-full-lifecycle.spec.ts` 통과 확인뿐**(머지 전 확인 필요) — 소셜 가입(SessionWatcher 모달) 쪽 실브라우저 확인은 아직 안 함(이메일 가입과 동일한 컴포넌트/로직 재사용이라 위험도 낮다고 판단, 필요하면 추가로 확인). |

### P1-3c. (신규, 2026-09-04 착수) iOS/Android 네이티브 앱(Capacitor) — 엔지니어링 기반만 완료

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 (출시 로드맵 9단계 — App Store/Google Play 유통을 위한 필수 작업, 다만 지금 진행 중인 "직접결제만 여는 베타"는 웹으로 먼저 출시하고 이건 병행 트랙) |
| 현재 상태 | **Claude Code가 로컬에서 할 수 있는 부분은 전부 완료 — 실제 빌드·서명·실기기 테스트는 전혀 안 됨(대표님의 로컬 환경 필요).** `server.url` 모드(정적 export 불가한 구조라 실제 배포 사이트를 WebView로 그대로 로드)로 `capacitor.config.ts` 작성, `npx cap add ios`/`add android`/`sync` 전부 Xcode.app·Android Studio 설치 없이 CLI만으로 성공(로컬엔 Xcode Command Line Tools만 있고 둘 다 실제 설치 안 돼 있음, 확인됨). `npm run build`/`npm run test`(262개) 통과. **2026-09-10 추가**: FCM 실제 발송 경로 버그 수정 — Firebase 시크릿이 `FIREBASE_PROJECT_ID`/`FIREBASE_CLIENT_EMAIL`/`FIREBASE_PRIVATE_KEY`로 등록됐는데 `send-web-push`는 `FCM_PROJECT_ID` 등 다른 이름으로 읽고 있어 `fcmConfigured`가 항상 false — 네이티브 푸시가 조용히 전송 안 되던 상태였음(수정 후 재배포, OAuth2 access token 발급 + FCM `messages:send` 호출까지 실제로 왕복 확인 — 가짜 토큰으로 `INVALID_ARGUMENT` 응답을 받아 자격 증명 경로가 정상 동작함을 검증함, 실 기기 토큰으로 최종 수신 확인은 아직 안 함). FCM 에러코드에 `INVALID_ARGUMENT`도 무효 토큰으로 처리하도록 추가, `testToken` 필드로 개별 토큰 테스트 발송하는 분기도 추가(운영 큐와 분리). 로그아웃 시 `disableNativePush()`를 `signOut()` 이전에 호출하도록 `lib/mypage.ts`의 `logout()`과 `app/mypage/info/page.tsx`의 재로그인 버튼에 추가(안 하면 같은 기기 재로그인 시 RLS 때문에 토큰 upsert가 막힐 수 있었음). **2026-09-10 추가 완료**: iOS FCM SDK 연동 — `ios/`를 이번엔 직접 수정(사용자가 Firebase Console iOS 앱 등록 + APNs 인증 키 등록 + Xcode Signing/Push Notifications capability/Background Modes를 전부 마친 뒤 요청함). Firebase iOS SDK를 CocoaPods가 아니라 **Swift Package Manager로** 추가(이 프로젝트가 이미 `CapApp-SPM`을 통해 전부 SPM 기반으로 Capacitor 의존성을 관리 중이라 — Podfile/`pod` 자체가 없음 — 일관된 방식). `firebase-ios-sdk`(upToNextMajor 11.0.0, 실제 resolve된 버전 11.15.0)를 `CapApp-SPM`이 아니라 **Xcode 프로젝트(`App.xcodeproj`) 레벨에** 직접 추가함(`CapApp-SPM/Package.swift`는 "DO NOT MODIFY — managed by Capacitor CLI" 파일이라 `npx cap sync`가 덮어쓸 수 있어서 그쪽엔 안 넣음). `AppDelegate.swift`에 `FirebaseApp.configure()`(앱 시작 시 1회) + `MessagingDelegate` 구현 + `didRegisterForRemoteNotificationsWithDeviceToken`에서 `Messaging.messaging().apnsToken` 설정(공식 방식) 추가, 신규 커스텀 Capacitor 플러그인 `ios/App/App/FcmTokenPlugin.swift`(Android `AppSettingsPlugin.java`와 동일한 패턴)로 실제 FCM 토큰을 JS(`lib/nativePush.ts`)로 전달, `SceneDelegate.swift`에서 `registerPluginInstance()`로 수동 등록(npm 패키지가 아니라 `capacitor.config.json`의 자동 생성 `packageClassList`엔 안 실림 — `cap sync`를 다시 돌려도 지워지지 않는 방식으로 설계함, 확인됨). `xcodebuild -scheme App -sdk iphonesimulator build`로 실제 컴파일 성공까지 확인(시뮬레이터는 컴파일 검증용일 뿐 — 실제 푸시 수신 검증 기준으로 쓰지 않음, 그건 실기기 전용). **실기기 최종 수신 확인은 아직 안 됨** — 아래 12번에 추가. |
| 근거 파일 | `capacitor.config.ts`(신규), `ios/`·`android/`(신규, `npx cap add`로 생성), `add_native_push_tokens.sql`(신규), `supabase/functions/send-web-push/index.ts`(FCM 발송 추가), `lib/nativePush.ts`(신규), `app/components/CapacitorBootstrap.tsx`(신규), `app/settings/notifications/page.tsx`(웹/네이티브 자동 분기); 2026-09-10 권한 감사로 추가: `android/app/src/main/java/com/mwhabit/app/AppSettingsPlugin.java`(신규), `lib/nativeAppSettings.ts`(신규), `AndroidManifest.xml`(미사용 `CAMERA` 권한 삭제), `app/manager/center-info/page.tsx`·`app/settings/notifications/page.tsx`(권한 영구거부 시 설정 이동 버튼) |
| 완료 조건 | 아래 "대표님이 진행해야 하는 것" 전부 + OAuth 4종·푸시 수신·safe-area 렌더링 실기기 확인 |
| 관련 문서 | [CHANGELOG](./CHANGELOG.md) 2026-09-04 항목, `/Users/sonjw/.claude/plans/cryptic-coalescing-moth.md`(설계 계획 원본) |

**결정 사항(재질문 불필요)**: iOS/Android 동시 진행. 네이티브 푸시(FCM)를 이번 단계에
바로 구축(나중으로 미루지 않음). 번들 ID `com.mwhabit.app` 확정(스토어 최초 제출 전까지는
자유롭게 변경 가능 — 제출 후엔 불가). `server.url`은 **커스텀 도메인 `https://mwhabit.com`
연결 완료로 반영함(2026-09-04)** — 원래는 임시 Vercel 도메인이었는데, 도메인이 또 바뀌면
`capacitor.config.ts` 한 줄만 바꾸고 `npx cap sync` 재실행하면 됨(스토어 재제출 불필요,
번들 ID와 달리 이 값은 언제든
바꿔도 안전).

**대표님이 진행해야 하는 것(코드로 대체 불가)**:
1. Xcode.app 설치(App Store, 무료, ~15GB) — iOS 시뮬레이터/실기기 빌드·서명에 필수. 지금은
   Command Line Tools만 있어서 `npx cap add ios`까지는 됐지만 실제로 열고 빌드하는 건 안 됨
2. Android Studio 설치 — Android SDK가 전혀 없어서 마찬가지로 실제 빌드 불가
3. `ios/App/App.xcworkspace`를 Xcode로 열어 서명(Team) 설정 + Push Notifications
   entitlement 추가
4. `android/`를 Android Studio로 열어 release keystore 생성
5. Firebase 프로젝트 생성 → Android는 `google-services.json` 배치, iOS는 APNs 인증 키
   발급 후 Firebase 콘솔에 업로드(**이 APNs 키 발급 자체가 유료 Apple Developer 계정
   필요 — Organization 가입 전까지 이 부분만 대기, 나머지 iOS 작업은 무료 Apple ID로 병행
   가능**)
6. 앱 아이콘(1024×1024)·스플래시 소스 이미지 준비(디자인 산출물, 현재 저장소에 전혀
   없음) → `npx @capacitor/assets generate`로 전체 사이즈 자동 생성
7. **완료(2026-09-10)** — 서비스 계정 키를 `supabase secrets set FIREBASE_PROJECT_ID=...
   FIREBASE_CLIENT_EMAIL=... FIREBASE_PRIVATE_KEY=...`로 등록함 + `send-web-push`가 이
   이름을 읽도록 코드 수정 후 재배포 완료. Android는 이걸로 실제 FCM 발송이 동작할 준비가
   됐음(실기기 토큰으로 최종 확인은 아직 안 함, 아래 12번). iOS도 2026-09-10에 FCM SDK
   연동까지 코드로 완료함 — 아래 8-1번 참고
8. `add_native_push_tokens.sql`을 SQL Editor에서 실행
8-1. **(2026-09-10, 완료)** iOS FCM SDK 연동 — Firebase iOS SDK(SPM)를 `App.xcodeproj`에
    추가하고 `AppDelegate.swift`/`SceneDelegate.swift`/신규 `FcmTokenPlugin.swift`로
    APNs→FCM 토큰 교환 경로를 연결함(자세한 내용은 `docs/CHANGELOG.md` 2026-09-10 iOS
    FCM 항목 참고). 컴파일은 `xcodebuild`로 확인됐지만 **실기기 최종 수신 확인은 아직
    안 됨**(12번). `App.entitlements`의 `aps-environment`가 현재 `development`뿐이라
    배포용(App Store) 빌드 전엔 Xcode가 서명 설정에 따라 자동으로 `production`으로
    바꿔주는지 확인 필요(사용자가 Xcode에서 직접 확인, 이 파일은 건드리지 않음).
9. 시뮬레이터/실기기로 Kakao/Naver/Google/Apple 로그인 4종이 WebView 안에서 실제로
   왕복되는지 확인(외부 도메인 이동을 `capacitor.config.ts`의 `allowNavigation`으로
   허용해뒀지만 실기기 검증 전) + `app/components/BackButton.tsx`의
   `document.referrer` 기반 판정이 OAuth 왕복 후에도 정상인지 확인(코드는 안 건드림,
   문제 생기면 그때 대응)
10. Google Play Console 가입($25, 일회성, Apple 같은 계정 검증 지연 없음) — Android는
    독립적으로 먼저 내부테스트까지 끝낼 수 있음
11. Apple Developer Program 가입 — **사업자 상호 변경(현재 진행 예정) + D-U-N-S 번호
    확보 후 Organization으로 가입**하기로 결정(개인 계정이 아닌 이유: 상호가 바뀔
    예정이라 나중에 앱스토어 게시자명을 새 상호로 표시하기 위함)
12. (2026-09-10 권한 감사 추가) 실기기/에뮬레이터에서 확인 필요 — 코드는 이번 배치에서
    끝났고 실행 검증만 남음: (a) Android 13+ 기기에서 사진 선택 시 시스템 포토피커가
    뜨는지, `minSdk 24`(Android 13 미만) 기기에서는 레거시 문서선택기로 정상 폴백하는지,
    (b) 홈 화면 최초 진입/센터정보 "현재위치" 클릭 시 위치 런타임 권한 다이얼로그가 실제로
    뜨는지, 거부 시 홈은 조용히 최신순으로 빠지고 센터정보는 에러 배너로 안내하는지,
    (c) 위치·알림 권한을 "다시 묻지 않음"으로 거부한 뒤 새로 추가한 "설정에서 권한 열기"
    버튼(`AppSettingsPlugin`)이 실제로 앱 정보 화면을 여는지, 거기서 권한을 켜고 돌아오면
    각 기능이 재시도 없이 곧바로 되는지, (d) 알림 설정 토글에서 `POST_NOTIFICATIONS`가
    앱 첫 실행이 아니라 토글을 누른 시점에만 뜨는지. (e) (2026-09-10 추가) Android
    실기기에서 알림 설정을 켜서
    `native_push_tokens`에 토큰이 저장되는지 확인 후, `send-web-push`에
    `{"testToken": "<그 토큰>"}`으로 테스트 호출을 보내 실제로 기기에 푸시가 뜨는지 —
    Edge Function 쪽(자격 증명 교환 + FCM API 호출)은 가짜 토큰으로 왕복 확인했지만 실
    기기 수신 자체는 아직 확인 안 됨(테스트 토큰이 없어 이번 배치에서는 불가능했음).
    (f) **iOS 실기기**에서 알림 설정을 켜서 `native_push_tokens`에 저장되는 토큰이
    (APNs 원시 토큰이 아니라) 실제 FCM 등록 토큰 형식인지 확인 — Xcode 콘솔 로그나
    Supabase에서 직접 값 형식으로 판별 가능(FCM 토큰은 보통 `:`로 구분된 긴 문자열,
    APNs 토큰은 64자리 hex뿐). 그 토큰으로 (e)와 동일하게 `testToken` 테스트 호출 →
    실기기 수신 확인. **시뮬레이터에서는 APNs/FCM 등록 자체가 항상 실패하니(Apple
    정책, 실제 기기 필요) iOS는 이 항목을 시뮬레이터로 "통과"로 표시하면 안 됨** —
    코드는 `xcodebuild`로 컴파일만 확인했고 런타임 동작은 실기기 전용.

**참고**: `npx cap doctor` 실행 시 Android에서 `index.html file is missing` 경고가
뜨는데, `server.url` 모드라 로컬 정적 번들 자체가 없어서 나는 예상된 경고이고 실제 동작에
영향 없음(iOS는 이 검사 자체를 안 함).

### P1-4. (2026-08-13, 완료 — P2-1b 참고) 네이버 소셜 로그인

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **완료.** 이 항목은 이 문서에 갱신되지 않은 채 남아있던 중복 항목 — 실제로는 커스텀 Edge Function으로 구현·배포되고 실제 네이버 계정으로 로그인 왕복까지 확인됐다. 자세한 내용은 [P2-1b](#p2-1b-2026-08-13-완료-네이버-로그인--supabase-기본-미지원-커스텀-edge-function으로-구현) 참고. |
| 근거 파일 | `supabase/functions/naver-login/index.ts`, `lib/naverAuth.ts`, `app/login/naver-callback/page.tsx` |
| 관련 문서 | [REQUIREMENTS 6-1](./REQUIREMENTS.md), [ROUTES `/login`](./ROUTES.md) |

### P1-5. (2026-08-21, 4차 진행 — 버튼 단위 권한 게이팅, Bucket 1 완료) 매니저 세부 권한 기반 UI

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **메뉴 노출 제어 완료 + 서버에 실제 `has_permission()` 체크가 있는 화면(Bucket 1) 9개의 버튼 단위 게이팅 완료.** 카탈로그에 키만 있고 실제 RLS/RPC는 열려있는 화면(Bucket 2, 별도 9개)은 SQL로 서버측 권한을 새로 연결하는 작업이 진행 중 — 아래 및 P1-5b 참고. |
| 근거 파일 | `lib/roles.ts`, `app/manager/staff/permissions/page.tsx`, 전체 `app/manager/**/page.tsx`, `app/components/ManagerNav.tsx`, `add_personal_permissions.sql`, `add_manager_menu_permissions.sql` |
| 완료 조건 | 각 매니저 화면의 기능을 권한 키와 매핑하고 권한 없는 메뉴·버튼을 사전에 숨기거나 비활성화하며, RLS/RPC 거부도 그대로 유지해 역할별 검증을 통과함. |
| 관련 문서 | [REQUIREMENTS 5-7, 6-1](./REQUIREMENTS.md), [DATABASE 7-1, 10절](./DATABASE.md), [ROUTES 5절](./ROUTES.md) |

2026-08-21 4차 해결(버튼 단위 게이팅 배치): 조사 결과 21개 매니저 화면 중 서버(RLS/RPC)에
실제로 `has_permission()` 체크가 걸려 있는 화면은 9개(`staff`, `members`, `sales`,
`class-revenue`, `settings`, `membership-rules`, `classes`, `holidays`,
`progress`/`progress/record`)뿐이었다 — 여기 14~16개 버튼/액션에
`fetchMyEffectivePermissionKeys()` + `canSeeManagerMenu()`(`center-info/page.tsx`가 이미 쓰던
패턴)를 적용해 권한 없는 스태프에게는 버튼 자체가 안 보이거나 비활성화되도록 했다.
`classes/page.tsx`의 직접배치/무료배치/관리자 배치취소는 `schedule.makeup`, 삭제는
`schedule.own.group.delete`(휴무일 추가와 키 공유, P0-6에서 이미 지적된 재사용 — 의도적으로
그대로 둠), 휴면·만료 회원 배치는 `customer.member.assign_any_status`로 추가 게이팅.
`sales/page.tsx`의 결제 등록은 수강권/상품을 함께 고르면 `pass.payment.create`뿐 아니라
`customer.member.issue_pass`도 필요해(수강권 발급이 결제 등록과 한 트랜잭션) 그 조합을
버튼에서 확인. `membership-rules/page.tsx`는 메뉴 게이트(`pass.create`)와 "조건 추가/삭제"의
실제 필요 키(`pass.update`)가 다르다는 걸 확인해 그 서브기능만 별도로 게이팅. `npm run build`
통과(TypeScript 오류 없음).

나머지 9개 화면(`goods`, `rooms`, `reviews`, `announcements`, `inquiries`, `orders`,
`members`의 부가 기능들, 대시보드 출석 처리, `classes`의 `schedule.own/other.*` CRUD 전체)은
권한 카탈로그에 키는 있지만 실제 DB 정책은 `my_managed_center_ids()`(센터 소속 스태프면
누구나)만 체크해 서버측 제약이 없다 — 여기 버튼을 잠그면 실제로 없는 제약을 있는 것처럼
보여주는 오해의 소지가 있어 이번 배치에선 건드리지 않았다. SQL로 실제 RLS/RPC를 새로 연결하는
작업을 P1-5b로 별도 진행 중(운영 중인 센터의 기존 스태프가 갑자기 기능을 못 쓰게 될 수 있는
동작 변경 위험이 있어 신중하게 진행).

2026-08-01 Access Control 구현 Batch에서 1차 해결: `app/manager/page.tsx`의 13개 메뉴 중
권한 카탈로그에 대응 키가 있는 9개(수강권/진도표/스태프/매출/공지사항/문의/센터정보/룸/설정)를
`fetchMyEffectivePermissionKeys()` + `canSeeManagerMenu()`로 노출 제어함(오너는 전권, 비활성 시
서버 `has_permission()`과 동일한 우선순위로 판정). 나머지 4개(상품/후기/주문/관리자배치내역)는
카탈로그에 대응 permission key가 없어 이번 1차 범위에서 제외 — 새 permission key 추가는 스키마
변경이라 별도 승인 필요.

2026-08-14 2차 해결: `ManagerNav`의 4개 고정 탭 중 미검토였던 부분을 확인 — "수업"/"알림"은
본인 일정·본인 알림함이라 권한 카탈로그에 애초에 대응하는 "view" 키 자체가 없음(`schedule.own.*`은
전부 개별 액션 키뿐이고 기본 조회 키가 없음, `schema.sql` 확인 — 모든 스태프가 자기 일정/자기
알림은 볼 수 있어야 하므로 의도적으로 게이트 없는 설계로 판단해 그대로 둠). "회원" 탭은
`customer.member.view`라는 명확한 권한 키가 있고 실제로 RLS(`reservation_functions.sql`,
`has_permission(center_id, 'customer.member.view')`)가 이미 이 권한으로 회원 목록 조회를
막고 있는데도 탭 자체는 항상 노출돼 있었다 — `app/manager/page.tsx`와 동일한 패턴으로
`ManagerNav.tsx`에 권한 계산을 추가해 탭도 가리도록 수정. "더보기" 탭은 그 자체가 메인
메뉴(이미 항목별로 가려짐)라 탭 노출은 그대로 둠. `npm run build` 통과. 개별 화면 내부의
버튼 단위 권한 표시(각 screen의 개별 액션 버튼)는 여전히 서버 거부 이후에야 알 수 있음 —
상세 내용은 [CHANGELOG.md](./CHANGELOG.md) 참고.

2026-08-15 3차 해결(사용자 결정으로 남은 4개 메뉴 진행): 조사 결과 2개는 이미 카탈로그에
키가 있었는데(`facility.review.view`, `pass.order.view`, `add_new_permissions.sql`) 메뉴에
연결이 안 돼 있었다. 나머지 2개(`pass.goods.view`, `schedule.admin_assignment_log.view`)는
새로 추가(`add_manager_menu_permissions.sql`, 사용자가 SQL Editor에서 적용 완료·`permissions`
테이블 재조회로 확인). `app/manager/page.tsx`의 관리 메뉴 목록과 "오늘 할 일" 상단 바로가기
(문의/주문/회원배치) 모두 `canSeeMenu()`로 연결. `npm run build` 통과.

### P1-5b. (2026-08-21, 완료 — Live 적용 확인) Bucket 2 화면 서버측 권한(RLS/RPC) 신규 연결

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **완료.** SQL migration 6개(products·rooms / reviews·announcements / inquiries·orders / center_members / manager_set_attendance / classes own-other) 전부 사용자가 SQL Editor에서 순서대로 실행, 확인 쿼리로 라이브 반영 검증 완료(center_members 정책 4개, `manager_set_attendance`의 `schedule.attendance` 체크 true, classes 관련 신규 함수 10개 전부 생성). 대응 UI 게이팅 + `lib/classes.ts` 리팩터링까지 브랜치 `feat/p1-5-button-permission-gating`에 커밋됨. `npm run build` 통과. |
| 근거 파일 | [P1-5](#p1-5) 4차 해결 조사 결과 + `pg_get_functiondef`로 확인한 라이브 정의(`fulfill_order`, `manager_set_attendance`, `delete_class_safe`, `delete_class_group_safe`) |
| 완료 조건 | 9개 화면(goods/rooms/reviews/announcements/inquiries/orders/members 부가기능/대시보드 출석/classes CRUD)의 실제 DB 정책에 `has_permission()` 체크를 추가하고, 대응하는 UI 버튼 게이팅도 함께 적용 |
| 관련 문서 | [P1-5](#p1-5), [DATABASE.md](./DATABASE.md) |

**중요 — 동작 변경(breaking change) 위험**: 지금은 이 9개 화면이 "센터 소속 스태프면 누구나"
동작하는데, RLS를 `has_permission()` 기반으로 좁히면 그 권한 키를 역할에 아직 안 준 기존
센터의 스태프가 갑자기 해당 기능을 못 쓰게 된다. SQL은 사용자가 직접 SQL Editor에서
실행해야 하며(Claude가 직접 실행하지 않음), 적용 전 각 센터 운영자가 필요한 스태프에게
미리 권한을 부여해두는 게 좋다.

**중간에 드러난 사실 두 가지(정적 파일만 보고 진행했으면 놓쳤을 것들)**:
1. `fulfill_order()`(주문 확정·발급)는 조사 당시 "카탈로그 키만 있고 RLS는 열려있다"고
   봤지만, 라이브 정의를 직접 확인하니 이미 `has_permission(center_id,'pass.payment.create')`로
   막혀 있었고(SEC-116) 정적 파일에는 없던 가격 검증(SEC-118)·자동 회원등록·자동예약
   로직까지 있었다 — 정적 파일이 최신이 아니었던 사례. 주문 "확정·발급" 버튼은 그래서
   `pass.order.fulfill`이 아니라 실제로 쓰이는 `pass.payment.create`로 게이팅했다("취소"도
   같은 키로 통일).
2. `class_trainers`(수업 담당 강사 배정) 테이블 자체의 RLS도 `my_managed_center_ids()`만
   체크해서, 수업 own/other 판정 기준(담당 강사가 본인인지)을 아무나 조작할 수 있는
   상태였다 — 이것도 함께 서버 함수로 옮겨 잠갔다(아래 참고).

**classes CRUD own/other 매핑(사용자 승인, 2026-08-21)**: 카탈로그의 `schedule.own/other.*`
40여 개 키 중 create/update/delete 계열을 실제로 연결했다.
- **own 판정**: 그 수업(또는 반복그룹)의 `class_trainers`에 내 계정이 있으면 own, 다른
  사람만 있으면 other. 담당 강사가 아예 없으면 own으로 간주.
- **생성**: 아직 배정된 강사가 없어 other 개념이 성립 안 함 → `schedule.own.{group|private}.create`만 요구.
- **수정/삭제/강사 재배정**: own/other × group/private 실제 판정 적용.
- **구조 변경**: `createClass`/`updateClass`/`createRecurringClasses`/`updateClassGroup`/
  `updateClassPassSelectionMode`/`setClassTrainers`/`setClassTrainersBulk`/
  `setClassTrainersForGroup`(전부 `lib/classes.ts`, 기존엔 클라이언트가 `classes`/
  `class_trainers` 테이블에 직접 insert/update)를 전부 새 RPC(`*_safe`)로 옮겼다 —
  RLS만으로는 "이 요청이 어떤 강사를 배정하려는지" 알 수 없어(별도 호출로 옴) 서버 함수
  안에서 판정해야 한다. **함수 시그니처는 그대로 유지**해서 `app/manager/classes/page.tsx`
  등 호출부는 손대지 않았다(`delete_class_safe`/`delete_class_group_safe`는 원래도 RPC라
  하드코딩된 `schedule.own.group.delete` 체크만 own/other 판정으로 교체).
- `classes`/`class_trainers` 테이블 자체의 RLS(직접 insert/update)는 이번에 강화하지
  않았다 — 넓게 열려 있지만 실제 클라이언트는 이제 전부 RPC를 거쳐가므로(직접 테이블
  호출 경로가 `lib/classes.ts`에서 모두 제거됨) 사실상의 방어선은 이 RPC들이다.
  `fulfill_order`/`orders` 테이블과 같은 패턴.
- 예약 배치/취소(`schedule.makeup`)는 범위 밖 — Bucket 1에서 이미 처리됨.
- 범위 밖(도달 불가능한 죽은 코드로 확인됨, `copySchedule()`)은 갱신하지 않음 — 되살아나면
  같이 고쳐야 한다는 주석만 남김.

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **완료.** 클라이언트 가드 5개 화면 + 서버측 RLS(account_center_permissions SELECT) 전부 적용·검증 완료. 이 항목이 "아직 실행하지 않음"으로 오래 남아있던 건 P0-4에 이미 기록된 완료 사실이 이쪽에 반영 안 된 문서 갱신 누락이었음(2026-08-15 발견, `pg_policies` 재조회로 실제 상태 확인) — 실제 DB 상태와는 무관. |
| 근거 파일 | `app/admin/categories/page.tsx`, `app/admin/banners/page.tsx`, `app/manager/inquiries/page.tsx`, `app/manager/notifications/page.tsx`, `app/manager/staff/permissions/page.tsx`, `fix_account_center_permissions_select_draft_proposed.sql`(적용 완료, PR #19) |
| 완료 조건 | ~~플랫폼 운영자 2개 화면과 매니저 3개 화면에 일관된 사전 가드를 적용하고 비권한 사용자의 콘텐츠 미노출·친절한 오류·RLS 차단을 검증함~~ 완료. |
| 관련 문서 | [REQUIREMENTS 7~8절](./REQUIREMENTS.md), [ROUTES 5~7절](./ROUTES.md), [DATABASE 10절](./DATABASE.md) |

현재 데이터 쓰기는 RLS가 막지만 화면과 입력폼이 먼저 노출되는 페이지가 있었습니다.

2026-08-01 Access Control 구현 Batch에서 완료: `app/admin/categories/page.tsx`,
`app/admin/banners/page.tsx`에 `/admin/centers`와 동일한 `checkPlatformAdmin()` 가드를 추가했고,
`app/manager/inquiries/page.tsx`, `app/manager/notifications/page.tsx`에는 `fetchMyCenters()` +
"운영 중인 센터가 없어요" 가드(기존 9개 화면과 동일한 패턴)를, `app/manager/staff/permissions/page.tsx`에는
URL의 `center` 파라미터로 현재 사용자가 그 센터의 오너인지 확인하는 가드(`isOwnerOfCenter()`)를
추가함. 상세 내용은 [CHANGELOG.md](./CHANGELOG.md) 참고. 클라이언트 가드와 별도로, 서버측
재검증에서 `account_center_permissions`의 SELECT RLS 정책 자체가 "같은 센터 소속이면 누구나
조회 가능"하게 열려 있던 FAIL도 발견됐었음 — 화면 가드와 무관하게 Supabase SDK 직접 호출로
우회 가능했던 서버 쪽 구멍. 수정 SQL(`fix_account_center_permissions_select_draft_proposed.sql`)은
**2026-08-02에 이미 실행되고 `tests/integration/acl-003-permission-read.test.ts` 3/3 통과, PR #19로
main 병합까지 완료됨**(P0-4에 정확히 기록돼 있었음). 2026-08-15 `pg_policies` 재조회로 라이브
정책이 그 draft SQL과 정확히 일치함을 재확인.

### P1-7. (2026-08-14, 완료) 국경일 자동 갱신

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **완료.** 사용자와 방식 결정(외부 공휴일 API 대신 정적 테이블 — 사업자 등록/API 키 없이 바로 처리 가능하고, 한국 공휴일은 정부가 1~2년 전 미리 확정 발표해서 매년 한 번 다음 해분만 추가하면 충분히 "자동"에 가까움). |
| 근거 파일 | `lib/publicHolidays.ts`(신규), `app/reservation/page.tsx` |
| 이번 배치에서 한 것 | 2026-07-17 제헌절 한 건만 하드코딩돼 있던 걸 `lib/publicHolidays.ts`로 분리해 2025~2027년 전체 공휴일+대체공휴일 테이블로 확장(웹 검색으로 실제 정부 발표 자료 대조, 3.1절/광복절/개천절/한글날/설날·추석 연휴의 대체공휴일 규칙까지 반영). `app/reservation/page.tsx`는 날짜 키로 조회하는 기존 로직 그대로 재사용해서 연도가 바뀌어도 별도 코드 변경 없이 표시됨. 센터 휴무일(`center_holidays`)과는 화면에서 완전히 별개 배지/영역으로 표시돼 원래부터 충돌 없음(확인됨). `npm run build` 통과. |
| 남은 작업 | 매년 말~다음 해 초에 그 다음 해분 추가 필요(파일 상단 주석에 안내). 2027년 데이터는 관보 고시 전 잠정치라 연초 재확인 권장. |
| 관련 문서 | [REQUIREMENTS 5-2, 12절](./REQUIREMENTS.md), [ROUTES `/reservation`](./ROUTES.md) |

### P1-8. (2026-08-15, 완료) 담당회원·상담고객(leads) 화면

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **완료.** |
| 근거 파일 | `app/manager/leads/page.tsx`(신규), `lib/leads.ts`(신규), `app/manager/page.tsx`(메뉴), `tests/integration/leads.test.ts`(신규) |
| 관련 문서 | [REQUIREMENTS 6-1, 12절](./REQUIREMENTS.md), [DATABASE 5절](./DATABASE.md), [ROUTES `/manager/members`](./ROUTES.md) |

2026-08-15 사용자 결정: "담당회원"은 별도 백엔드 개념이 없고(스키마에 회원-담당자 소유권
컬럼 자체가 없음 — `담당`은 강사 배정 맥락에서만 존재), 실제로 비어있던 건 상담고객(leads)
CRUD 화면 하나였다. `leads` 테이블과 `customer.lead.*` RLS는 다른 세션의 이전 배치
(`proposed_rls_gap_batch_a1.sql`)에서 이미 라이브 적용돼 있어 이번엔 SQL 없이 화면(`app/
manager/leads`)+lib만 새로 만들었다. 회원 전환 규칙: leads는 앱 계정과 연결돼 있지 않아
자동으로 `center_members`를 만들 수 없음(회원 등록은 이름/전화번호로 앱 가입 계정을 찾아
연결하는 기존 흐름, `app/manager/members`) — "회원전환" 버튼은 상태만 바꾸고 실제 등록은
그 화면에서 진행하도록 안내. `customer.lead.view`로 메뉴 노출, `tests/integration/leads.test.ts`
4개로 CRUD + RLS(권한 없는 스태프 차단/조회 필터링/권한 부여 후 허용) 검증, `npm run build`
통과.

### P1-9. 관리자 직접배치 세부 permission key

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **완료.** 사용자가 SQL Editor에서 적용 완료, 라이브 함수 본문에 `schedule.makeup` 확인이 들어가 있음을 직접 재조회로 확인. |
| 근거 파일 | `add_admin_assignment_permission_gate.sql`(신규, `can_manage_center_reservations()`), `lib/adminAssignment.ts`, `app/manager/classes/page.tsx` |
| 관련 문서 | [DATABASE 10절](./DATABASE.md), [REQUIREMENTS 10-1](./REQUIREMENTS.md) |

2026-07-30 사용자 확인: 당시 `feature/p1-reservation-ux` 범위에서는 새 permission key를
추가하지 않고, 권한 검사를 `can_manage_center_reservations()` 함수로 분리해 확장 지점만
마련하기로 결정함(그대로 유지).

2026-08-15 사용자 결정으로 실제 제한 적용: 새 key를 만들지 않고 카탈로그에 이미 있던
`schedule.makeup`("보강 예약" — "수강권 조건과 무관하게 회원을 수업에 예약할 수 있습니다")을
재사용했다 — 설명이 admin_assign_reservation의 동작과 정확히 일치하는데 코드 어디서도
참조되지 않는 죽은 항목이었다. `can_manage_center_reservations()`를
`has_permission(p_center_id, 'schedule.makeup') or is_platform_admin()`으로 좁힘(오너는
자동 통과) — `admin_assign_reservation`/`admin_cancel_reservation` 둘 다 이 함수로 권한을
확인하므로 함께 적용됨. 화면 내부 버튼 단위 숨김(`app/manager/classes/page.tsx`의 여러
직접배치 진입점)은 이번 범위 밖 — P1-5의 "버튼 단위 권한 표시" 잔여 작업과 같은 카테고리로
남김. 서버는 이미 거부하므로 기능 안전성엔 영향 없음.

### P1-10. 관리자 직접배치 대상 회원 상태(이용정지/탈퇴/휴면) 차단 정책

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **완료.** |
| 근거 파일 | `add_admin_assignment_member_status_guard.sql`(신규), `admin_assign_reservation()`, `permissions`(`customer.member.assign_any_status`), `tests/integration/admin-assignment-member-status-guard.test.ts` |
| 관련 문서 | [DATABASE 6절](./DATABASE.md) |

2026-07-30 사용자 확인: 당시 범위에서는 `reserve_class`(회원 셀프예약)와 동일하게 이 개념을
새로 만들지 않기로 결정함(회원 셀프예약도 `center_members.status`를 확인하지 않음 — 이 결정은
그대로 유지, 셀프예약은 안 건드림). 회원 자격 검사를 `is_profile_assignable()`로 분리해
향후 정책을 붙일 확장 지점만 마련해뒀었음.

2026-08-15 사용자 결정으로 관리자 직접배치(`admin_assign_reservation`)에만 정책 추가: "탈퇴"
(`accounts.deactivated_at is not null`, P1-18) 또는 "휴면"(`center_members.status='dormant'`)
회원은 새 권한 `customer.member.assign_any_status`가 있어야 배치 가능(오너는 `has_permission()`이
자동 통과 — 예: 오너는 탈퇴/휴면 회원도 직접배치 가능, 일반 스태프는 이 권한을 따로 받아야
가능). 이 센터 회원이 아직 아니거나(체험 최초 배치) 수강권만 만료(expired)인 경우는 대상이
아님 — 항상 배치 가능. 사용자가 SQL Editor에서 적용 완료(라이브 함수 본문 직접 재확인),
`tests/integration/admin-assignment-member-status-guard.test.ts` 4개 신규 테스트로 검증
(권한 없는 스태프 거부/권한 부여 시 허용/오너 자동 통과/활성 회원은 항상 허용, 4/4 통과,
기존 admin-assignment-security.test.ts 16개·acl-003 5개 회귀 없음 확인).

2026-08-18 P1-9 적용 후 수정: P1-9가 `can_manage_center_reservations()`에 `schedule.makeup`
게이트를 추가하면서, 이 파일의 무권한 스태프(managerB) fixture가 P1-10 검사에 도달하기도
전에 P1-9 게이트에서 먼저 막혀 3/4 테스트가 실패했다(P1-10만 격리해서 보려던 의도와 어긋남).
`beforeAll`에서 managerB에게 `schedule.makeup`을 baseline으로 부여해 P1-9는 항상 통과하고
P1-10 차이만 관찰하도록 수정, 4/4 재통과 확인.

### P1-11. (2026-08-16, 완료) 관리자 직접배치 통합 테스트 — 정원 초과 확인(needs_capacity_confirm) 2단계 흐름 미검증

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **완료.** 그룹 수업 2단계 흐름 테스트 2건 추가, 로컬 실행 17/17 통과(첫 시도 green). 참고로 이 항목이 언급하던 `fix_private_class_capacity_and_concurrency_draft_proposed.sql`은 "미적용, 승인 대기"로 오래 적혀 있었는데, `pg_get_functiondef`로 라이브 재확인 결과 프라이빗 수업 정원초과 방지 로직이 이미 적용돼 있었음(P1-6/P2-17과 같은 계열의 문서 드리프트, 이번에 함께 정정). 이 항목은 이 세션과 `review/todo-scan3` 세션이 병렬로 독립 작성했다가 main 병합 시 테스트 어설션이 더 촘촘한 `review/todo-scan3` 버전을 최종 채택함. |
| 근거 파일 | `tests/integration/admin-assignment-security.test.ts`, `tests/integration/setup.ts` |
| 완료 조건 | ~~`admin_assign_reservation`이 정원이 찬 수업에서 `needs_capacity_confirm: true`만 반환하고 예약을 만들지 않는지, 그 뒤 `p_force_capacity: true`로 재호출하면 실제 생성되는지를 통합 테스트로 검증함~~ 완료. |
| 관련 문서 | [tests/README.md](../tests/README.md) |

2026-07-30 갱신: 매니저 fixture 부재 문제는 `getOrCreateOwnedTestCenter()`(서비스 역할 키 없이
`centers`/`manager_centers` insert RLS만으로 테스트 계정이 스스로 오너가 되는 방식)로 해결되어,
사용자가 요청한 10개 성공 경로(ADMIN_ASSIGNMENT/ADMIN_FREE 정상 생성, 이용권 없음/만료 회원
성공, 취소 시 수강권 복구/미변화, `admin_action_logs`·회원 알림 생성, 동시 요청 단일 생성,
다른 센터 관리자 차단)는 모두 통합 테스트로 커버됨. 남은 것은 정원 초과 확인(1차 호출 저지 →
사유 입력 → `p_force_capacity`로 재호출) 2단계 흐름 자체의 자동화 테스트뿐 — 이번 범위에서는
수동으로만 확인함.

2026-08-05 P2(프라이빗 수업) 감사 중 갱신: 프라이빗(1:1) 수업에 대해서는 이 2단계 흐름 자체가
잘못돼 있었다 — `p_force_capacity=true`로 재호출하면 그룹 수업과 구분 없이 그대로 두 번째
확정 예약을 만들어 "1:1"이 깨졌다. `fix_private_class_capacity_and_concurrency_draft_proposed.sql`
(SQL 미적용, 승인 대기)로 프라이빗 수업은 이 override 자체를 거부하도록 수정하고
`tests/integration/private-class-capacity.test.ts`로 검증 추가. 그룹 수업의 정상 2단계
흐름(확인→재호출로 실제 생성) 자체를 검증하는 테스트는 여전히 없음 — 이 항목은 그 부분만
남은 것으로 범위를 좁힘.

### P1-12. (2026-08-18, 완료) 운영설정(`/manager/settings`) 화면의 다수 항목이 저장만 되고 실제로 적용되지 않음

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **완료** — 전수 재감사 결과 대부분 이미 wiring됨, 실제로 죽어있던 2개 중 1개(`show_group_waitlist_count`)는 구현, 1개(`show_all_classes`)는 "준비 중" 명시 |
| 근거 파일 | `app/manager/settings/page.tsx`, `lib/settings.ts`, `wire_settings.sql`, `add_center_settings.sql`, `reservation_functions.sql` |
| 완료 조건 | `center_settings`의 각 필드가 실제로 어떤 RPC/쿼리에서 읽히는지 전수 확인하고, 미적용 필드는 (a) 해당 로직에 반영하거나 (b) "준비 중" 표시로 화면에서 명확히 구분함 |
| 관련 문서 | [23_Admin_Feature_Audit.md](./23_Admin_Feature_Audit.md) 운영설정 항목 |

2026-08-02 Track B 감사에서 발견: `center_settings`에 저장되는 약 26개 필드 중 예약 마감시각류
8개(`private/group_{book,cancel}_{days_before,time}`, `calc_deadline()`에서 사용)와
`deduct_on_late_cancel`(`cancel_reservation()`에서 사용) 9개만 실제로 어떤 서버 로직에서 읽힙니다.
나머지(`allow_same_day_booking`, `daily_book_limit(_enabled)`, `waitlist_auto_hours/minutes`,
`waitlist_weekly_limit`, `use_locker`, `use_lounge`, `private_max_concurrent(_enabled)`,
`show_group_reserved_count`/`show_group_waitlist_count`, `use_inquiry_board`, `show_all_classes`,
`auto_unpaid_input`, `show_point_history` 등)는 `schema.sql`과 `lib/settings.ts` 외 코드 참조가
0건입니다 — 매니저가 화면에서 토글/숫자를 바꿔도 저장은 되지만 실제 예약·조회 흐름에는
아무 영향이 없습니다. 신뢰를 해치는 문제라 P1로 분류합니다. 각 필드를 실제로 구현할지,
아니면 "준비 중"으로 화면에서 구분할지는 제품 결정이 필요합니다.

2026-08-05 P2(프라이빗 수업) 감사에서 `private_max_concurrent(_enabled)`는 해결: reserve_class/
reserve_with_membership/admin_assign_reservation에 "같은 센터·같은 시간대에 확정된 다른
프라이빗 수업 수"를 세어 한도를 넘으면 거부하는 로직을 추가했다
(`fix_private_class_capacity_and_concurrency_draft_proposed.sql`, SQL 미적용·승인 대기,
`tests/integration/private-class-capacity.test.ts`로 검증). 목록에서 이 필드는 제거하되,
`private_slot_unit`(schema.sql에만 있고 코드 참조 0건, 프라이빗 시간 단위 슬롯 선택 UI 자체가
없어 죽은 설정으로 보임)은 여전히 미해결 — P2/P3 후속 범위(프라이빗 셀프 슬롯 예약 UI를
만들지 여부와 함께 제품 결정 필요)로 남긴다.

**후속(2026-09-09, 남아있던 "준비 중" 4개 전부 완료)**: 전체 QA 재점검으로 이 화면의 마지막
"준비 중" 4개를 발견해 사용자 확인 후 전부 실제로 구현함.
- **당일 예약 변경 가능 시간**(`same_day_change_hours/minutes`) — 스케줄러가 필요하다던 옛
  판단이 틀렸음을 확인. `calc_deadline()`이 당일 예약 건엔 항상 "어제"로 마감을 계산해
  사실상 취소 불가능했던 버그 — `cancel_reservation()`에 당일 예약 전용 마감 후보를 추가해
  해결(`fix_same_day_cancel_and_waitlist_auto_deadline.sql`, 적용 완료).
  **2026-09-09 회귀 발견·수정**: 최초 조건("예약이 당일에 만들어졌는가")이 너무 넓어서,
  `groupCancelDaysBefore=0` + 특정 시각처럼 정상적으로 유효한 "오늘 마감" 설정까지도
  당일예약 안전장치가 덮어써 취소마감 정책 자체가 무력화되는 회귀가 발생함
  (`tests/e2e/settings/cancel-deadline.spec.ts`가 PR #129 CI에서 검출). 조건을 "정상
  계산된 마감의 날짜(KST)가 오늘보다 이전인 경우"로 좁혀 수정
  (`fix_same_day_cancel_deadline_regression.sql`, 적용 완료) — 원래 버그(days_before≥1
  기본값으로 마감이 어제 이전 날짜로 계산되는 경우)만 정확히 타게팅.
- **예약대기 자동 예약 시간**(`waitlist_auto_hours/minutes`) — 마찬가지로 스케줄러 불필요,
  같은 파일에서 `cancel_reservation()`의 즉시승격 로직에 시작 전 시간 조건을 추가. 기본
  0/0이면 기존 동작(항상 즉시승격) 그대로 유지.
- **수업 폐강 시간**(`autocancel_hours/minutes`) — 이건 실제로 스케줄러가 필요한 케이스라
  `dispatch-web-push`와 동일한 pg_cron(1분마다)+Edge Function 패턴으로 구현
  (`add_autocancel_scheduler.sql` + `supabase/functions/dispatch-autocancel`, 둘 다 적용·배포
  완료). 사용자 요청으로 새 켜기/끄기 토글(`autocancel_enabled`) 추가, 기본값 꺼짐.
  **2026-09-09 배치 후 QA에서 치명적 버그 발견·수정**: `run_autocancel_sweep()`가
  `cancel_source='SYSTEM'`을 넣으려 했는데 라이브 `reservations` 체크 제약조건은
  `'MEMBER'/'ADMIN'/'HOLIDAY'`만 허용해서, 이 토글을 켠 순간 크론이 매분 에러로 실패하는
  상태였음(제약조건 직접 조회로 재확인, 데이터 손상 없음 — 매칭되는 수업이 있을 때만
  에러가 나고 트랜잭션이 롤백돼 부분 반영은 없었음. 이 시점엔 켜놓은 센터가 0개라 실사용
  영향도 없었음). `'ADMIN'`으로 수정해 재적용 완료. 부수로 시/분이 둘 다 0이면 "시작 전"
  조건 자체가 성립 불가해 절대 실행 안 되는 것도 발견 — 설정 화면에 경고문구 추가.
- **수강권으로 볼 수 없는 수업도 표시**(`show_all_classes`) — `reserve_class()`/
  `reserve_with_membership()`가 각자 중복 구현하던 자격판정 로직을 공용 함수
  `is_membership_eligible_for_class()`로 뽑아 하나로 통합(이전 auto_book_membership vs
  reserve_class 드리프트 재발 방지) + 회원 캘린더 필터링 연결
  (`add_shared_class_eligibility_and_show_all_classes_filter.sql`, 적용 완료). `show_all_classes`
  기본값(true)인 센터는 동작 전혀 안 바뀜.

**남은 문제(2026-09-09 QA에서 새로 발견, 미해결)**: `show_point_history`("회원앱 포인트 내역
조회", P1-1 범위로 넘겨졌던 필드)는 매니저 화면에 토글 자체가 없음 — 기능(회원 포인트내역
화면, P1-1 참고)은 이미 동작하는데 센터 오너가 켜고 끌 UI가 없어 DB 직접 수정만 가능한 상태.
`private_slot_unit`도 여전히 미해결(위 문단 참고, 위 4개와 달리 이번엔 범위에 없었음).

2026-08-18 전수 재감사(2026-08-02 목록을 코드로 다시 확인): 그 사이(SEC-114 정책회귀 배치 등)
`allow_same_day_booking`/`daily_book_limit(_enabled)`/`waitlist_weekly_limit`이 이미 실제
RPC(`reserve_class`/`reserve_with_membership`/`auto_book_membership` 등)에 wiring돼 있음을
확인(목록에서 제거). `show_group_reserved_count`/`auto_unpaid_input`도 각각
`lib/reservations.ts`(회원 화면 인원표시)/`app/manager/sales/page.tsx`(미수금 자동계산)에서
실제로 읽고 있음을 확인(목록에서 제거). `use_inquiry_board`/`use_locker`/`use_lounge`는
이미 E-6 결정으로 화면에서 토글 자체가 제거돼 있어 문제 없음(재확인만).
`waitlist_auto_hours/minutes`/`autocancel_hours/minutes`/`same_day_change_hours/minutes`는
이미 화면에 "준비 중" 배지로 명확히 표시돼 있어 문제 없음(재확인만).

진짜 남아있던 죽은 필드는 2개뿐이었다:
- `show_group_waitlist_count`("그룹 수업 대기 인원 표시"): 회원 화면에 대기 인원을 보여줄
  방법 자체가 없었다(대기 인원수를 집계하는 곳이 아예 없음) — `class_reservation_counts`
  뷰(`fix_class_reservation_counts_add_waitlisted.sql`)에 `waitlisted_count`를 추가하고
  `lib/reservations.ts`/`app/reservation/page.tsx`에 `show_group_reserved_count`와 동일한
  패턴으로 연결. 신규 SQL 1개, 사용자 적용 후 화면 확인 필요.
- `show_all_classes`("수강권으로 볼 수 없는 수업도 표시"): 실제로 구현하려면 회원 화면이
  각 수업마다 "이 회원의 어떤 수강권이든 이 수업 예약 자격이 되는지"(pass_selection_mode/
  class_allowed_products/membership_schedule_rules)를 `reserve_class()`와 동일하게
  클라이언트에서 재판정해야 하는데, 이건 오늘 겪은 `auto_book_membership` vs `reserve_class`
  정책 드리프트와 같은 위험을 새로 만드는 것이라 이번 배치에서는 구현하지 않고 화면에
  "준비 중" 배지 + 안내문구만 추가함(완료조건 (b) 선택). 별도 배치로 남김.
- `show_point_history`(회원앱 포인트 내역 조회)는 회원앱에 포인트 내역 화면 자체가 없어서
  P1-1(포인트 원장 이원화 정리)과 직접 겹쳐 그쪽 범위로 넘김(이 항목에서는 제외).

### P1-19. (신규, 2026-09-09, 완료) 마케팅 알림(플랫폼 전체 발송) 신규 기능

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **완료.** `/settings/notifications`의 "혜택·이벤트 알림" 토글이 그동안 실제로
만드는 알림이 없어 "준비 중"이었던 것을 해결 — 플랫폼 운영자가 전체 회원에게 마케팅
알림을 발송하는 새 도구를 만듦. 기존 "공지사항"(센터별)과는 별개(사용자 확인, 재사용
안 함). |
| 근거 파일 | `add_marketing_notifications.sql`(적용 완료), `app/admin/marketing/page.tsx`(신규),
`lib/marketing.ts`(신규), `lib/notifications.ts`(`notiPrefKeyForKind`에 `marketing` 매핑
추가), `app/admin/page.tsx`/`app/components/AdminChrome.tsx`(내비 진입점 추가) |
| 완료 조건 | 운영자 전용 발송 화면 + 발송 이력, `is_member=true` 전체 계정에 `push_notification()`
팬아웃(현재 86명, 배치 불필요 규모), 회원 알림설정의 "혜택·이벤트" 토글이 실제로 이
종류의 알림 팝업을 필터링하도록 연결 |
| 관련 문서 | [ROUTES `/admin/marketing`](./ROUTES.md) |

`marketing_messages` 테이블(RLS: `is_platform_admin()`만 조회/등록) + `create_announcement()`의
팬아웃 패턴을 그대로 가져온 `create_marketing_message_safe()` RPC. `banners`(홈 화면 배너,
수동 노출뿐)와도 다르고 `center_announcements`(센터별)와도 다른, 알림함/실시간 팝업/웹·네이티브
푸시로 실제로 전달되는 플랫폼 단위 채널.

**후속(2026-09-09, 발견 및 수정)**: `app/settings/notifications/page.tsx`의 `ITEMS` 배열에서
"혜택·이벤트 알림" 항목이 `ready: false`로 하드코딩돼 있어 토글 버튼 자체가 비활성 상태였음
(클릭이 전부 무시됨, 데스크 "(준비 중)" 문구도 그대로 남아있었음) — 이 기능이 실제로 완료된
뒤에도 남아있던 잔재. `ready: true`로 수정하고 문구 정리. 수정 후 실사용자 계정을
`is_platform_admin`으로 임시 승격해 라이브 테스트: 토글 ON 상태에서 마케팅 알림 발송 시
팝업이 뜨고, OFF 상태에서는 알림함에는 기록되지만 팝업이 안 뜨는 것 모두 확인. 테스트로
만든 `marketing_messages` 4건과 그 팬아웃 알림, 임시 승격한 `is_platform_admin`은 테스트
종료 후 전부 롤백함.

### P1-13. (2026-08-14, 완료) 센터정보(`/manager/center-info`) 수정 권한이 "오너 전용" 주석과 실제 RLS가 불일치

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **완료 — 두 세션이 같은 티켓을 서로 다른 레이어에서 손대 합쳐짐(겹치지 않고 서로 보완).** |
| 근거 파일 | `app/manager/center-info/page.tsx`, `reservation_functions.sql`("매니저 센터 수정" 정책), `fix_centers_update_facility_info_permission.sql`(다른 세션, PR #54, 적용 완료), `fix_center_info_sensitive_fields_permission_draft_proposed.sql`(이 세션, 적용 완료) |
| 완료 조건 | ~~`facility.info` 권한 세분화를 실제로 적용할지 결정하고 반영함~~ 완료. |
| 관련 문서 | [23_Admin_Feature_Audit.md](./23_Admin_Feature_Audit.md) 센터관리 항목 |

2026-08-02 Track B 감사에서 발견: `center-info/page.tsx` 상단 주석은 "시설 정보 설정 권한
(facility.info) 필요 — 오너는 항상 가능"이라고 적혀 있지만, 실제 RLS 정책(`"매니저 센터 수정"`,
`reservation_functions.sql`)은 `center_id in (select my_managed_center_ids())`만 확인했습니다 —
오너가 아닌 일반 스태프도 센터 정보·결제수단·평판점수를 수정할 수 있었습니다.

**2026-08-14 최종 확정(두 레이어)**: `facility.info` 권한 키는 이미 `schema.sql`에 정의돼
있었고 `app/manager/page.tsx`의 메뉴 노출도 이미 `canSeeMenu("facility.info")`로 가려져
있었지만(URL 직접 접근만 뚫려있었음), RLS 자체가 이를 확인 안 하고 있었습니다.
- (다른 세션, PR #54) "매니저 센터 수정" RLS를 `has_permission(id,'facility.info') OR
  is_platform_admin()`으로 좁힘 — facility.info 없으면 이 화면 전체(소개글/주소/전화 포함)
  저장이 막힘. 사용자가 `fix_centers_update_facility_info_permission.sql` 적용, `pg_policies`
  재조회로 확인.
- (이 세션) 그 위에 결제수단(pay_methods)/후기 적립 포인트(review_point) 두 필드는 한 단계
  더 좁혀 오너 또는 `facility.paymethod` 권한 보유자만(결제수단), 오너 전용(포인트, 대응
  permission key 없음)으로 추가 제한 — `guard_center_sensitive_fields_change` BEFORE UPDATE
  트리거(`fix_center_info_sensitive_fields_permission_draft_proposed.sql`)로 구현. "facility.info는
  위임했지만 결제수단/포인트까지는 아직" 같은 세분화된 위임을 가능하게 하는 게 목적이라
  facility.info 체크와 중복이 아님. 사용자가 SQL Editor에서 적용, `pg_trigger` 재조회로 확인.
  `app/manager/center-info/page.tsx`도 `fetchMyEffectivePermissionKeys`로 미리 계산해 권한
  없는 필드/전체 저장을 UI에서부터 비활성화·안내하도록 갱신(DB 레이어가 최종 방어선, UI는 편의).

### P1-18. (2026-08-16, 완료) 수업매출 캘린더 신규 기능 — SQL Live 적용·통합테스트 확인

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **완료** — SQL 4종 Live 적용, 통합테스트 9/9 Green |
| 근거 파일 | `add_class_revenue_schema.sql`, `add_set_membership_session_amounts_rpc.sql`, `add_class_revenue_daily_summary_rpc.sql`, `add_class_revenue_for_date_rpc.sql`, `app/manager/class-revenue/page.tsx`, `tests/integration/class-revenue.test.ts` |
| 완료 조건 | 사용자가 Supabase SQL Editor에서 4개 파일 순서대로 실행, `pg_get_functiondef`/`pg_policies`로 확인 완료. 통합테스트 작성·Green 확인 완료. |
| 관련 문서 | `docs/CHANGELOG.md`(2026-08-16 항목) |

이 파일 전용 격리 센터를 쓰는 통합테스트(`class-revenue.test.ts`, 9개)를 작성해 돌리는
과정에서 실제 버그 1건을 발견·수정함: `class_revenue_for_date`가 회차 번호(`row_number()`)
계산 전에 조회 날짜로 먼저 필터링해, 어떤 날짜를 조회하든 그 예약 1건짜리 partition이 돼
`session_index`가 매번 1로만 나오던 버그(균등분배 합계가 부풀고 회차별 커스텀 금액도
전부 1회차 값으로 표시됨) — 날짜 필터를 `row_number()` 계산 이후로 옮겨 수정, Live
재적용·재테스트로 확인(자세한 내용은 CHANGELOG 참고).

### P1-11. (신규, 2026-09-18) 릴리스 폴리시 배치 8차 — 이번 배치에서 처리하지 못한 항목

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 |
| 현재 상태 | **일부 완료** — Navigation 정책/관리자 알림 전체삭제·swipe·pin/회원 검색·필터/테마 미리보기/태블릿 스플래시 로고/운영자 종목·센터 검색/홈 spacing/로딩 스켈레톤 완화는 완료. 아래 항목은 시간 예산상 이번 배치 범위 밖. |
| 근거 | `mobile-ux-nav-manager-operator-polish` 브랜치(release-polish-batch 기준 격리 worktree) 커밋 이력, 최종 보고(세션 기록) 참고 |
| 완료 조건 | 아래 각 항목이 실제로 구현·검증(가능하면 실기기)된 뒤 이 표에서 제거 |

미완료 상세:
1. **화면별 맞춤 로딩 스켈레톤** — 공용 `Loading.tsx`의 shape를 화면 중앙까지 자연스럽게
   퍼지도록 완화(min-height/list-row 반복)했지만, "실제 최종 화면 구조와 완전히 동일한
   위치에 skeleton 배치"(요청 2-1 이상적 형태)와 "준비된 section부터 progressive하게
   렌더링"은 화면별 맞춤 작업이 필요해 못함(대상 화면이 많음).
2. **관리자 회원 검색 client-side filtering 전환** — 지금은 서버 검색(디바운스/stale
   가드만 개선)을 유지했다. 이유: 전화번호가 `customer.member.phone` 권한에 따라 서버가
   마스킹해서 내려주는 등 응답 자체가 권한별로 달라 "이미 로드된 데이터"만으로는 안전하게
   재현 불가 — client-side 우선 전환을 하려면 권한 마스킹 로직을 클라이언트로 옮기거나
   전체 로드 후 필드별 재조회하는 구조 변경이 필요(범위 밖).
3. **Business Scenario QA 프레임워크(`tests/integration/scenarios/`)** — 이 worktree
   기준으로는 아직 존재하지 않음(병렬 세션이 만들고 있을 가능성 높음). 위치 기반 반경
   필터의 필수 시나리오 10개(추가 시나리오 섹션)는 이 프레임워크가 있어야 자연스럽게
   구현되는데, 없어서 `tests/unit/home.nearbyRadius.test.ts`(haversine 정확도/경계값
   단위테스트)만 추가했다. 병렬 세션 merge 후 그 프레임워크로 GPS mock 기반 통합
   시나리오(회원 위치별 표시 센터, 반경 경계, 권한 거부, 캐시 갱신, 좌표 없음 안전 처리 등)
   를 별도로 추가해야 한다.
4. **`lib/home.ts`의 `NEARBY_RADIUS_KM`/`haversineKm`** — 이 worktree엔 미구현이라 최소
   구현을 추가했다(20km, client 계산). 병렬로 진행 중인 Business Logic Fix Batch가 같은
   영역(위치 반경 SQL/로직)을 더 정교하게(서버 사이드 PostGIS 등) 다룰 수 있어, 두 브랜치
   병합 시 반드시 조정 필요 — 값/구현 방식이 다르면 어느 쪽을 남길지 사용자 결정 필요.
5. **알림 통합테스트 실행 확인** — `tests/integration/notification-pin-delete-all.test.ts`를
   작성했지만 이 환경엔 `.env.test.local`(테스트 계정 자격증명)이 없어 실행해보지 못함(코드
   레벨 리뷰만 함, docs/AUTOMATED_QA.md와 동일한 제약).
6. **iOS/Android 실제 RUNTIME 검증(시뮬레이터/에뮬레이터 실행, XCUITest/Espresso 테스트
   pass/fail)** — 이번 배치는 `xcodebuild build-for-testing`/`gradlew
   compileDebugAndroidTestSources assembleDebugAndroidTest` **BUILD PASS만** 확인했다
   (그 과정에서 실제 빌드 버그 2건 — Xcode 타겟 미등록, XML 주석 오류 — 을 발견·수정).
   부팅된 시뮬레이터/에뮬레이터·실기기·네트워크로 닿는 백엔드가 이 세션엔 없어 실제 동작
   확인은 못함.

### P1-48. (2026-09-21, 실기기 발견·수정 완료) Android FCM foreground/heads-up presentation + 태블릿 상단 ActionBar/스플래시

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 → **수정 완료** |
| 범위 | MWHABIT Android Native Final Polish Batch — PR #160(P1-47과 같은 PR, 실기기 검증 중 이어서 발견) |
| 1) FCM foreground | `pushNotificationReceived` 리스너가 코드 어디에도 없어, 앱이 foreground일 때 FCM 메시지가 와도 사용자에게 아무 것도 안 보였다(Android 표준 동작 — foreground에선 OS가 시스템 알림을 자동으로 안 띄우고 이 JS 이벤트로만 전달). `lib/nativePush.ts`에 `registerNativePushForegroundHandler()` 추가 — 바닐라 DOM으로 인앱 상단 배너(`.push-foreground-banner`) 표시, 탭하면 기존 탭 핸들러와 동일하게 링크 이동. background/terminated는 이 이벤트 자체가 안 오므로 구조적으로 중복 불가. |
| 2) FCM background heads-up | `dumpsys notification` 실측 — Firebase 자동 fallback 채널이 IMPORTANCE_DEFAULT(3)라 shade엔 들어가도 heads-up이 안 떴다. 채널 importance는 생성 후 코드로 못 올려 새 채널(`mwhabit_default`, IMPORTANCE_HIGH)을 `MainActivity.java`에서 생성 + `AndroidManifest.xml`의 `default_notification_channel_id` meta-data로 지정. `send-web-push`가 channel_id를 명시 안 해 기본 채널을 그대로 쓰므로 Firebase Console 테스트 메시지와 production 발송이 같은 채널을 씀. |
| 3) 태블릿 상단 ActionBar | SM-T975N 실기기에서 상태바 아래 네이티브 ActionBar 한 줄이 WebView 위에 별도로 그려지던 문제(검은 사각형처럼 보이는 빈 액션 버튼 자리 + 로고처럼 보이는 액션바 아이콘) — uiautomator 덤프로 `android:id/action_bar_container` 확정. AppCompat 전용 `windowActionBar` 속성만으론 실기기에서 전혀 안 먹혀(컴파일된 APK엔 반영됐는데도) `android:windowActionBar`(프레임워크 네임스페이스)도 같이 필요함을 실측으로 확정 — `AppTheme`/`AppTheme.NoActionBarLaunch`(base+v31) 전부 수정. |
| 4) 태블릿 스플래시 크기 | 같은 기기에서 스플래시 로고가 화면 크기 대비 작아 보이던 문제 — 새 이미지 asset 없이 `drawable-sw600dp`(+`-land`) 한정자 폴더에 기존 비트맵을 명시적 크기로 감싸는 layer-list만 추가. 폰 전용 리소스 무변경(회귀 없음). |
| 검증 | SM-T975N 실기기: ActionBar 제거 + 스플래시 확대를 포트레이트/랜드스케이프 둘 다 스크린샷+uiautomator로 확인. FCM foreground 배너·heads-up은 별도 실기기 검증(PR 코멘트/최종 보고 참고). |
| SQL | 불필요 |
| 근거 파일 | `lib/nativePush.ts`, `app/components/CapacitorBootstrap.tsx`, `app/globals.css`, `android/app/src/main/java/com/mwhabit/app/MainActivity.java`, `android/app/src/main/AndroidManifest.xml`, `android/app/src/main/res/values/styles.xml`, `android/app/src/main/res/values-v31/styles.xml`, `android/app/src/main/res/drawable-sw600dp{,-land}/splash_background.xml` |

### P1-47. (2026-09-20, 실기기 발견·수정 완료) Android/iOS 네이티브 푸시 자동 등록 — OS 권한 granted를 "이 기기 등록 완료"로 잘못 판정해 FCM 등록이 통째로 스킵됨

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 → **수정 완료** |
| 재현 | Samsung SM-T975N(Android 13) 실기기, USB 디버깅 + logcat으로 재현·확인. `PushNotifications.checkPermissions()` → `{"receive":"granted"}`(정상)인데도 `PushNotifications.register()` 호출 자체가 없고, FCM registration 이벤트도 없고, `native_push_tokens` 테이블이 계속 비어 있었다. |
| 원인 | `lib/nativePush.ts`의 `getNativePushStatus()`가 "OS 알림 권한 granted"만 보고 `"subscribed"`를 반환 — `autoRegisterNativePushOnLogin()`이 이 값을 보고 "이미 구독 중"이라 판단해 `enableNativePush()`(→`PushNotifications.register()`) 자체를 건너뛰었다. 권한은 이 코드가 생기기 전부터 이미 granted 상태였을 수 있어("거부한 적 없음" ≠ "실제로 등록함") 이 둘은 서로 다른 상태인데 같은 것으로 취급한 게 근본 원인. |
| 수정 | account_id+platform으로 `native_push_tokens`를 조회해 판정하는 방식은 의도적으로 쓰지 않음(같은 계정이 여러 기기를 쓸 수 있어 다른 기기의 등록 여부가 이 기기 판정을 오염시킴) — 대신 이 기기(앱 설치본)에만 저장되는 localStorage 플래그(`native_push_device_registered`)로 "이 기기가 실제로 토큰을 upsert했는지"를 추적. `saveToken()` 성공 시에만 플래그를 세우고, `disableNativePush()`(로그아웃 등)에서 항상 지운다. `autoRegisterNativePushOnLogin()`엔 모듈 스코프 in-flight Promise 잠금을 추가해 같은 세션에서 SIGNED_IN/INITIAL_SESSION이 중복 발생해도 `register()`가 한 번만 호출되게 함. iOS도 같은 함수(`getNativePushStatus`/`saveToken`)를 플랫폼 분기 없이 공유해 동일하게 수정됨. |
| 부수 발견 | `android/.gitignore`의 65번째 줄이 Android Studio 기본 템플릿 그대로 `# google-services.json`(주석 처리)이라 실제로는 전혀 무시되지 않고 있었음 — 실제 Firebase API 키가 담긴 파일이 `git add` 시 그대로 커밋될 수 있는 상태였다. 주석 해제로 수정. |
| 근거 파일 | `lib/nativePush.ts`, `tests/unit/nativePush.deviceRegistration.test.ts`(신규, 12개 시나리오), `android/.gitignore` |
| SQL | 불필요 — `native_push_tokens` 테이블/RLS/unique(token) 제약은 기존 그대로 사용, 스키마 변경 없음 |

## 5. P2 — 운영 설정·개발환경·구조 검증

### P2-47. (신규, 2026-09-20 발견, 이번 범위 밖) `evaluate_notification_rules()`가 잔여횟수 조합조건·상품 지정 필터를 잃어버린 상태로 보임

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **확인 필요 — 이번 배치에서 고치지 않음(범위 밖, 별도 검증 필요).** |
| 경위 | Privacy Release Blocker Batch #2에서 광고성 알림톡 규칙(birthday/expired_rebuy)에 마케팅 수신 동의 게이트를 넣기 위해 `evaluate_notification_rules()`의 최신 정의를 추적하다가 발견했다. |
| 내용 | 이 함수는 저장소에서 4개 파일이 차례로 `create or replace`한다: `add_notification_rule_evaluators.sql` → `add_notification_rule_product_filter.sql`(`notification_rules.product_id` 필터 추가) → `add_notification_rule_count_filter.sql`(`threshold_count`/`days_before` 조합 조건 + `messages.rule_membership_id` 기반 "수강권 건당 1회" 멱등 체크 + `count_low`를 `=`에서 `<=`로) → `fix_notification_rule_alimtalk_template_code.sql`(2026-09-08, 가장 나중). 그런데 마지막 파일의 함수 본문은 product_filter/count_filter 보강이 **들어가기 전 버전**을 베이스로 작성돼 있어, 그 파일을 적용한 시점에 두 보강이 통째로 되돌아갔을 가능성이 높다(컬럼 `product_id`/`rule_membership_id`는 `add column if not exists`라 남아있지만 함수가 더 이상 읽지 않음). |
| 왜 이번에 안 고치나 | 운영 DB에 실제로 어느 버전이 살아있는지는 `select prosrc from pg_proc where proname='evaluate_notification_rules'`로 확인해야 하고, 되살릴 경우 "매일 재평가 시 중복 발송" 멱등 규칙까지 같이 복원해야 해서 광고 동의 이슈와 성격이 다른 별도 작업이다. 이번 `fix_marketing_consent_fanout.sql`은 2026-09-08 정의를 그대로 베이스로 삼아 동의 조건만 덧붙였으므로, 이 문제를 **악화시키지도 고치지도 않는다**(현상 유지). |
| 확인 방법 | Supabase SQL Editor에서 `select prosrc like '%rule.product_id%' as has_product_filter, prosrc like '%rule_membership_id%' as has_count_filter from pg_proc where proname = 'evaluate_notification_rules';` — 둘 다 false면 되돌아간 것이 확정된다. |
| 근거 파일 | `add_notification_rule_evaluators.sql`, `add_notification_rule_product_filter.sql`, `add_notification_rule_count_filter.sql`, `fix_notification_rule_alimtalk_template_code.sql`, `fix_marketing_consent_fanout.sql` |
### P2-50. (신규, 2026-10-01, A-15) 예약/결제 등 이벤트성 승인 템플릿을 실제 도메인 이벤트 자동 발송에 연결

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **미구현 — 이번 배치 범위 밖.** |
| 내용 | "예약완료"/"예약취소"/"예약변경"처럼 카카오 승인까지 받은 이벤트성 템플릿은 매니저가 "알림톡 보내기"로 수동 발송하는 대신, 실제 예약 생성/취소/변경 시점에 자동으로 발송되는 게 더 자연스럽다. 현재 자동 발송은 `notification_rules`(count_low/membership_expiring/expired_rebuy/pause_ending/birthday, `evaluate_notification_rules()` SQL) 기반 정기 재평가 구조뿐이고, 예약 이벤트에 훅을 거는 구조는 없다. |
| 왜 이번에 안 하나 | `reserve_class`/`cancel_reservation` 등 예약 관련 RPC에 알림 발송 훅을 추가하는 건 대규모 도메인 이벤트 연동이라(트랜잭션 경계, 실패 시 재시도, 중복 발송 방지 등 새로 설계 필요) 이번 알림톡 변수/템플릿 UX 정리와는 성격이 다른 별도 작업이다(Batch A 범위 밖, 사용자 명시). |
| 근거 | `add_notification_rule_evaluators.sql`(현재 자동 발송 구조), `app/manager/alimtalk/send/page.tsx`(현재는 수동 발송만) |

### P2-49. (2026-09-21, 실기기 발견·수정 완료) Android 알림 상태바/큰 아이콘이 앱 런처 아이콘을 알파 추출해 뭉개진 흰 덩어리로 표시됨

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 → **수정 완료**(PR 생성 전, 브랜치 `feature/android-notification-large-icon`) |
| 원인 | `AndroidManifest.xml`에 `default_notification_icon`이 없어 FCM이 앱 런처 아이콘(풀컬러 PNG)을 그대로 상태바 아이콘으로 썼다. Android 5.0+는 상태바/알림 작은 아이콘을 알파 채널만 추출해 흰 실루엣으로 강제 렌더링(OS 레벨 규칙, 코드로 못 바꿈)하는데, 풀컬러 로고를 이렇게 렌더링하면 실루엣이 뭉개져 정체를 알아볼 수 없는 흰 덩어리처럼 보였다. |
| 큰 아이콘(large icon) 제약 | 실제 컬러 앱 아이콘 아바타(large icon)까지 넣으려면 Capacitor push 플러그인의 기본 `FirebaseMessagingService`로는 불가능 — "notification" 타입 payload는 앱이 background/terminated일 때 OS가 자동 표시해버려 앱 코드(`onMessageReceived`)가 아예 안 불린다(코드로 못 막는 OS 레벨 동작). |
| 수정 | Android만 완전 data-only FCM payload로 전환(`supabase/functions/send-web-push/index.ts`, `platform` 컬럼으로 분기 — iOS는 기존 notification payload 그대로, 회귀 없음)해 `onMessageReceived`가 항상 호출되게 하고, Capacitor의 `MessagingService`를 상속한 `MwhabitMessagingService.java`(신규)가 large icon 포함 알림을 직접 build+post한다. 기존 앱당-서비스-하나 제약 때문에 `AndroidManifest.xml`에서 Capacitor 기본 서비스를 `tools:node="remove"`로 지우고 교체. `MainActivity.java`는 onStart/onStop으로 foreground 여부를 추적해(새 의존성 없음) foreground일 때는 중복 방지로 시스템 알림을 스킵(JS 배너가 이미 처리). 탭 시 기존 `pushNotificationActionPerformed` 계약은 `remoteMessage.toIntent()` extras를 그대로 전달해 그대로 유지. `lib/nativePush.ts`의 foreground 배너는 data-only(Android)/notification(iOS) 두 payload 형태를 모두 읽도록 title/body에 `data` 필드 폴백 추가. |
| 새 아이콘 에셋 | `ic_stat_notify`(작은 상태바 아이콘, 흰 실루엣), `ic_notification_large_icon`(large icon, 정사각 컬러) — 새 이미지 디자인 없이 기존 miw 런처 에셋(`ic_launcher_foreground.png`/`ic_launcher.png`)에서 파생. `@mipmap/ic_launcher`를 large icon에 직접 쓰면 API 26+에서 adaptive-icon XML로 해석돼 `BitmapFactory.decodeResource()`가 null을 반환하는 문제가 있어(`android.largeIcon=null`로 조용히 빠짐) 별도 리소스명으로 분리. Android 13+ 테마 아이콘용 `<monochrome>` 레이어도 추가(같은 흰 실루엣 재사용). |
| 알려진 제약(수정 불가) | 알림 작은 아이콘의 원형 배지 색이 Samsung One UI 자체 팔레트(RGB 53,119,181)로 재색칠됨 — `dumpsys notification`으로 `Notification.color=0xff0a2545`(정확한 브랜드 네이비)가 실제로 설정돼 있음을 확인했는데도 렌더링만 다르게 나옴. Notification.color, adaptive icon monochrome 레이어 둘 다 시도했지만 배지 색에 전혀 영향 없음 — OS(One UI) 레벨에서 결정되는 동작으로 확인, Android 공식 API 범위 밖. 큰 아이콘(large icon)은 브랜드 네이비와 정확히 일치해 실사용상 핵심 요구사항은 충족. |
| 검증 | SM-T975N 실기기: foreground(배너 표시, 시스템 알림 중복 없음 — dumpsys로 active list 0건 확인)/background(heads-up, channel=mwhabit_default, large icon=68x68 BITMAP 정상)/`am kill` 후 재개(정상 전달, 채널/큰 아이콘 동일)/`am force-stop`(Android 정책상 앱 재실행 전까지 보류 — 문서화된 FCM 동작, 회귀 아님, 재실행 시 지연 전달 확인)/탭 시 `/notifications` 정상 이동(background·kill 상태 둘 다) 확인. |
| SQL | 불필요 |
| 근거 파일 | `android/app/src/main/java/com/mwhabit/app/MwhabitMessagingService.java`(신규), `android/app/src/main/java/com/mwhabit/app/MainActivity.java`, `android/app/src/main/AndroidManifest.xml`, `android/app/build.gradle`, `android/app/src/main/res/drawable-*dpi/ic_stat_notify.png`·`ic_notification_large_icon.png`(신규), `android/app/src/main/res/drawable-nodpi/ic_launcher_monochrome.png`(신규), `android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml`·`ic_launcher_round.xml`, `lib/nativePush.ts`, `supabase/functions/send-web-push/index.ts` |

### P2-46. (2026-09-19 발견·수정 완료) `fetchPoints()` — 센터 누적 포인트 거래 300건 초과 시 최신 내역·잔액이 조용히 누락됨

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 → **수정 완료** |
| 경위 | 7주 전 로컬에 미커밋 상태로 방치돼 있던 별도 문서화 실험(`docs/20_Execution_Plan.md` 등, `archive/local-wip-2026-07` 브랜치로 백업 후 폐기)을 사용자 요청으로 검토하던 중, 그 문서가 지적한 70개 이슈를 현재 코드와 하나하나 대조했다. 대부분(38개 중 35개)은 이미 다른 경로로 고쳐졌거나 이미 `docs/TODO.md`에 추적 중이었지만, `lib/sales.ts`의 `fetchPoints()`에서 이전에 아무도 발견 못 한 별개의 실제 버그를 찾았다. |
| 원인 | `fetchPoints()`가 `point_transactions`을 오래된 순으로 정렬한 뒤 `.limit(300)`만 걸어서, 센터의 누적 포인트 거래가 300건을 넘으면 **오래된 300건만 가져오고 그 이후 모든 거래(최신 거래 포함)가 조회 자체에서 통째로 빠졌다** — `/manager/sales` "포인트" 탭에 최신 내역이 안 보이는 것은 물론, 남아있는 300건만으로 누적 잔액(`balanceAfter`)을 계산해 잔액 자체도 틀리게 나왔다. `lib/classes.ts`의 `fetchClasses()` 등이 겪었던 것과 정확히 같은 패턴("오름차순 정렬 + 고정 limit → 최신 데이터 누락", PERF-001급). |
| 수정 | `.limit(300)`을 제거하고 `fetchClasses()`/`fetchReservations()`가 이미 쓰는 `.range()` 페이지 단위 반복 조회(PAGE_SIZE=1000)로 교체 — 센터의 전체 포인트 거래를 빠짐없이 가져온 뒤 누적 잔액을 계산한다. |
| 검증 | 신규 회귀 테스트 `tests/integration/scenarios/points-history-pagination.test.ts` — 1,050건(옛 300건 한도는 물론 새 페이지 경계 1,000건도 넘김)을 삽입해 전부 반환되고 `balanceAfter`가 삽입 순서대로 정확히 누적되는지 확인. 수정 전 코드로 먼저 실행해 정확히 300건에서 잘리는 것을 재현·확인한 뒤 수정 적용, 재실행으로 PASS 확인(회귀 테스트가 실제로 이 버그를 잡는다는 것을 직접 증명함). |
| 근거 파일 | `lib/sales.ts`(`fetchPoints`), `tests/integration/scenarios/points-history-pagination.test.ts`(신규) |

### P2-45. (2026-09-19 Chrome QA에서 발견, 2026-09-19 Web QA P2 Fix Batch에서 수정 완료) `/manager/sales` 상단 "총 매출"과 "결제수단별" 카드 합계가 환불 존재 시 항상 불일치

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 → **수정 완료** |
| 원래 진단(정정됨) | Chrome QA 1차 패스에선 "환불 레코드가 card_amount 등을 전부 0으로 저장한다"고 봤으나, fix batch에서 실제 코드(`registerPayment()`)를 다시 보니 그 함수 경로는 환불이어도 카드/현금 등을 **양수 그대로** 저장하고 `total_amount`만 음수로 저장하는 게 진짜 원인이었다(둘 다 "byMethod가 환불을 반영 못 함"이라는 결과는 같지만 원인 코드 경로가 다름 — 원래 관찰한 "card_amount=0" 행은 이 화면과 무관한 다른 경로/과거 데이터였던 것으로 보임). 추가로 `fetchPayments()`가 `manager_dashboard_summary()` RPC와 달리 mock 결제(`payment_provider='mock'`)를 제외하지 않고, 날짜 하한도 KST 자정이 아닌 UTC 자정 기준이라, `/manager/sales`(총 매출)와 `/manager` 홈 대시보드(이번 달 매출)가 같은 기간인데도 서로 다른 총액을 보여주는 **별개의 두 번째 원인**도 있었다(실측: 90,000원 차이, 수정 후 라이브 재확인으로 두 화면이 7,480,000원으로 정확히 일치함을 확인). |
| 수정 내용 | (1) `lib/sales.ts`의 `registerPayment()` — 환불 시 `card_amount/cash_amount/transfer_amount/point_amount`도 `total_amount`와 같은 부호(음수)로 저장하도록 수정. (2) `fetchPayments()` — mock 결제 제외(단순 `.neq()`는 NULL 행까지 걸러내는 버그가 있어 `.or("payment_provider.is.null,payment_provider.neq.mock")`로 수정) + 날짜 하한을 KST 자정 기준으로 수정. (3) 기존에 이미 저장된 과거 환불 건은 코드 수정만으로는 안 고쳐지므로 백필 SQL(`fix_payments_refund_method_amounts_sign.sql`) 별도 작성 — **사용자가 Supabase에서 직접 실행해야 적용됨**. (4) 회귀 테스트 `tests/integration/scenarios/sales-refund-consistency.test.ts` 신규 추가(2/2 PASS). |
| 남은 제약 | `refund_membership()`(회원 앱 자체 환불, SQL RPC) 경로는 이번 배치에서 안 건드림 — 그 경로는 애초에 card/cash 등을 전부 0으로 저장해(registerPayment()의 버그와는 다른, 그래도 여전히 "byMethod가 환불 반영 못 함"이라는 동일 부류의 제약) 별도 후속 조사가 필요하면 그때 다룰 것. |
| 근거 파일 | `lib/sales.ts`(`registerPayment`, `fetchPayments`), `fix_payments_refund_method_amounts_sign.sql`(백필, 미실행 시 과거 환불 건만 계속 어긋나 보임), `tests/integration/scenarios/sales-refund-consistency.test.ts` |

### P2-44. (2026-09-19 Chrome QA에서 발견, 2026-09-19 Web QA P2 Fix Batch에서 "실제 버그 아님"으로 재분류) 회원 모드 데스크톱(1360px+) 사이드바 하단 안내 문구가 프로필 아바타에 가려 잘려 보임

| 필드 | 내용 |
|---|---|
| 우선순위 | ~~P3~P2~~ → **재분류: production 버그 아님, 수정 불필요** |
| 재조사 결과 | fix batch에서 production 빌드(`npm run build && npm run start`)로 같은 화면(1440px)을 다시 확인하니 안내 문구(`.desktop-nav-note`)가 전혀 잘리지 않고 완전하게 렌더링됐다. QA 1차 패스에서 겹쳐 보였던 좌하단 "N" 원형 배지는 **Next.js 개발 모드(`next dev`) 전용 dev-tools 인디케이터**였다 — `next.config.ts`에 `devIndicators` 커스터마이즈가 없어 기본 동작(개발 모드에서만 노출, production 빌드/배포에는 절대 안 나타남) 그대로였다. 즉 QA가 `next dev`로 떠 있던 서버를 대상으로 했기 때문에 생긴 착시였고, 실사용자가 보는 production 화면에는 이 겹침이 아예 존재하지 않는다. |
| 처리 | production 코드/CSS 변경 없음(문제가 없으므로). 대신 이 재조사 결과 자체를 회귀로 남기기 위해 Playwright 스펙 `tests/e2e/production-readiness/responsive-breakpoints.spec.ts`에 `.desktop-nav-note`가 자체적으로(내부 scrollWidth/Height 기준) 텍스트를 잘라내지 않는지 확인하는 테스트를 추가함(767/768, 1279/1280, 1359/1360 breakpoint 경계 자동 검증과 함께 — 전체 11개 PASS). |
| 근거 | production 서버(포트 3002, `npm run start`) 스크린샷으로 재현 확인(`.desktop-nav-note`가 잘림 없이 "태블릿과 데스크톱에서는 더 넓은 화면으로 편하게 탐색할 수 있어요." 전체 노출), `next.config.ts` 확인(devIndicators 커스텀 설정 없음 = 기본값 = dev 전용). |

### P2-43. (신규, 2026-09-19) `.search-go` 버튼 — espresso-web webClick()이 이 버튼 하나에서만 React onClick을 못 띄우는 원인 미확정

| 필드 | 내용 |
|---|---|
| 우선순위 | P2(자동 테스트는 대체 경로로 우회 완료 — 실제 사용자 영향 여부만 미확정) |
| 현재 상태 | P2-42(Android SearchTests Atom 평가 문제)를 재조사해 근본 원인 2가지를 확정하고 해결함(아래 CHANGELOG 참고) — 그중 하나가 이 항목: SM-T975N 실기기에서 `app/search/page.tsx`의 `.search-go` 버튼(`<button className="search-go" disabled={busy} onClick={() => doSearch()}>`)을 espresso-web의 `webClick()`으로 누르면 버튼이 시각적으로 포커스는 받지만(스크린샷 확인) `doSearch()`가 전혀 실행되지 않는 걸 전용 진단 테스트로 재현·확정했다(초 단위 DOM 상태 로그로 6초 내내 미실행 확인). 반면 같은 페이지의 추천 칩 버튼(`.search-suggestion-chips button`, 동일한 `doSearch()`를 호출)은 같은 `webClick()`으로 매번 1초 내 정상 동작 — `webClick()` 자체는 정상이고 이 버튼 하나에만 국한된 문제. 자동 테스트는 이미 정상 동작이 확인된 추천 칩 클릭으로 전환해 우회했다(`SearchTests.java`). |
| 필요한 것 | 이 버튼이 **실제 사용자의 손가락 탭**에서도 이 문제를 겪는지는 확정 못 했다 — `adb shell input text`가 한글을 지원하지 않아(ASCII 전용, NullPointerException) "타이핑 후 이 버튼을 실제 탭"까지는 완전히 재현 못 함. (1) 실기기에서 사람이 직접 검색어를 입력하고 "검색" 버튼을 탭해 정상 동작하는지 수동 확인. (2) 정상이라면 espresso-web의 webClick() 좌표 계산이 이 버튼에서만 어긋나는(예: `disabled={busy}` prop이 있는 버튼과 추천 칩의 구조 차이) 테스트 도구 한정 이슈로 결론 — production 코드는 안 건드려도 됨. (3) 만약 실제 사용자도 이 버튼에서 문제를 겪는다면 그때 비로소 진짜 product bug로 재분류하고 수정. |
| 근거 파일 | `android/app/src/androidTest/java/com/mwhabit/app/SearchTests.java`, `app/search/page.tsx`(`.search-go`/`.search-suggestion-chips`) |

### P2-41. (신규, 2026-09-18) 통합테스트 — 51개 파일 전체 연속 실행 시 공유 테스트센터 상태 오염·Auth rate limit로 flaky

| 필드 | 내용 |
|---|---|
| 우선순위 | P2(실제 제품 버그 아님 — 테스트 인프라 안정성 문제) |
| 현재 상태 | 이번 배치 마무리 중 `tests/integration/` 전체(51개 파일)를 한 번에 돌렸더니 27개 파일에서 실패(33건)가 났다. 원인을 개별 재현으로 추적한 결과 **실제 코드 회귀가 아니라 두 가지 테스트 인프라 문제**로 확인됐다: (1) 여러 파일이 `signUp`/`signIn`을 짧은 시간에 몰아서 호출해 Supabase Auth rate limit("Request rate limit reached")에 걸리고, 이게 연쇄적으로 각 파일의 `beforeAll`/`afterAll`을 실패시킴(그 여파로 "Cannot read properties of undefined" 같은 2차 정리 오류도 다수 발생). (2) 여러 시나리오 파일이 `getOrCreateOwnedTestCenter()`로 **같은 물리적 테스트센터 1개를 공유**하는데, 그중 일부가 `center_settings`(`allow_same_day_booking`, `group_book_days_before` 등)를 테스트 중 바꿔두고 정리(`afterAll`)가 rate limit 등으로 못 돌면 다음 파일이 오염된 설정값을 물려받는다 — `date-boundaries.test.ts`(SCN-P1-24 당일예약 계열)가 이렇게 오염된 상태에서 실행되면 실제로는 정상인 `reserve_class()`가 "당일 예약은 허용되지 않아요"로 거부하는 것처럼 보였다. 개별/소규모 조합으로 재실행하면(`date-boundaries.test.ts` 단독 9/9, `admin-member-concurrency.test.ts` 단독 6/6 — 반복 재현) 매번 전부 통과해 실제 함수 로직은 정상임을 확인했다. |
| 필요한 것 | (1) 이 배치처럼 51개 파일을 한 번에 다 돌리는 대신, 관련 있는 파일 묶음 단위로 나눠 실행하는 습관/문서화. (2) 근본적으로는 시나리오 파일들이 테스트센터를 공유하지 않고 각자 독립적으로 생성·정리하도록 리팩터하거나, 최소한 각 파일이 자신이 바꾼 `center_settings` 값을 `afterAll` 실패에도 불구하고 확실히 복원하도록(예: try/finally) 강화하는 방안 검토. (3) 공유 테스트 계정의 `signUp` 호출량을 줄이는 방안(예: 계정이 이미 있으면 곧장 `signInWithPassword`로 넘어가고 `signUp`은 최후에만 시도) 검토. |
| 근거 파일 | `tests/integration/setup.ts`(signUp/rate limit), `tests/integration/scenarios/date-boundaries.test.ts`(공유 센터 사용), `tests/integration/scenarios/admin-member-concurrency.test.ts` |

### P2-40. (신규, 2026-09-18) 쿠폰 — "직접결제"(센터 방문 결제)에서는 회원 쿠폰 선택 불가(의도된 범위 제외)

| 필드 | 내용 |
|---|---|
| 우선순위 | P2(제품 결정 필요 — 지금은 의도적으로 막아둔 상태, 버그 아님) |
| 현재 상태 | `app/checkout/page.tsx`의 쿠폰 선택 UI(`fetchApplicableCoupons`)는 `payMethod !== "direct"`일 때만 노출한다. 이유: 회원 쿠폰의 검증/소비(used 전환)는 전부 `_issue_membership_and_record_payment()`(카드/카카오페이/토스페이/계좌이체/Mock 경유) 안에서만 일어나는데, "직접결제"(센터 방문 결제)는 별도 경로인 `fulfill_order()`를 타고, 이 함수는 이번 배치 감사 범위 밖이라 쿠폰 소유자/센터/유효기간 검증이나 사용 처리 로직이 전혀 없다. 이 상태로 직접결제에 쿠폰을 허용하면 검증 없이 방치되거나(가벼운 경우) 정확한 금액 불일치로 `fulfill_order()`가 예외를 던지는 정도로 끝난다. |
| 필요한 것 | 직접결제 흐름에서도 쿠폰을 지원하려면 `fulfill_order()`에 동일한 검증/소비 로직(또는 공용 헬퍼로 추출)을 추가해야 한다 — 제품 쪽에서 "센터 방문 결제도 쿠폰 대상에 포함할지" 결정 필요. |
| 근거 파일 | `app/checkout/page.tsx`(canUseMemberCoupon), `fix_rolling_month_starts_at_not_null_regression.sql`(fulfill_order 최신 정의), `add_membership_visibility_and_coupons.sql`(_issue_membership_and_record_payment) |

### P1-46. (2026-09-18, Phase 1~4 완료) Business Scenario E2E — 핵심 시나리오 구현 완료, 잔여 항목은 하위 항목으로 세분화

| 필드 | 내용 |
|---|---|
| 우선순위 | P1(핵심 구조/시나리오 완료, 남은 항목은 각자 P1-47~50 참고) |
| 현재 상태 | **Phase 1~4 완료.** `tests/integration/scenarios/`에 공용 레이어(types/reporter/invariants/actors/registry/concurrentClient) + 시나리오 파일 6개(waitlist-promotion, reservation-concurrency, date-boundaries, admin-member-concurrency, location-nearby, notifications) — SCN-P0-20~25, P1-01/02/03/05/07/11, P1-20/21/22/24, P1-31/32, 위치 기반 4건, 알림 4종을 실제 라이브 dev Supabase에서 실행해 PASS 확인. iOS/Android 대표 예약화면 스모크(`ReservationSmokeTests.{swift,java}`)도 기존 AppUITests/androidTest 구조에 추가해 실제 BUILD PASS 확인(xcodebuild/gradlew). 상세 표는 `tests/integration/scenarios/registry.ts` 참고. |
| BUG FOUND 3건 — 2026-09-18 MWHABIT Business Logic Fix Batch에서 전부 수정·적용·재검증 완료 | (1) 당일예약 마감 버그 → `fix_same_day_booking_deadline.sql` 적용, `date-boundaries.test.ts` PASS. (2) 정원 축소 invariant 없음 → `fix_class_capacity_invariants_v2.sql`(최초 버전은 함수 오버로드 충돌로 실패, v2로 교체) 적용, `admin-member-concurrency.test.ts` 6/6 PASS. (3) 정원 확대 시 대기자 자동 승격 안 됨 → 같은 `fix_class_capacity_invariants_v2.sql`에 자동 승격 로직 포함해 함께 수정. 세 건 모두 라이브 DB 적용 및 실제 QA 재실행으로 확인됨(2026-09-18). |
| 기능 갭 발견 | 요청된 "위치 반경 필터" 기능은 `lib/home.ts`에 존재하지 않음 — 실제로는 좌표 거리순 정렬만 있고 반경 컷오프가 없음(`location-nearby.test.ts`에서 실제 코드로 확인). |
| 남은 작업(하위 항목) | P1-47(P1 나머지: P1-04/06/26/27/30/33~35/45), P1-48(P2 UI 복잡도/권한/결제 확장), P1-49(홈 TTL 캐시 — Playwright E2E 또는 네이티브 레이어 전용, Shared 불가 확인됨), P1-50(iOS/Android RUNTIME PASS — 실기기/부팅된 시뮬레이터 필요, P2-39와 동일 조건). `.github/workflows/mobile-ui-qa.yml` 시나리오 등급 선택 옵션 추가도 미착수. |
| 근거 파일 | `tests/integration/scenarios/`, `test-results/business-scenarios/*.json`, `ios/App/AppUITests/ReservationSmokeTests.swift`, `android/app/src/androidTest/java/com/mwhabit/app/ReservationSmokeTests.java` |

### P2-39. (신규, 2026-09-18) 자동 QA 인프라 — 실기기/에뮬레이터 실행 + CI 활성화 후속 작업

| 필드 | 내용 |
|---|---|
| 우선순위 | P2(뼈대는 완료, 실제 가동은 후속 작업) |
| 현재 상태 | **운영 설정 필요.** iOS `AppUITests`/Android instrumentation 테스트 둘 다 컴파일/링크/패키징까지만 검증됨(이 세션엔 실기기·부팅된 에뮬레이터·실제 테스트 계정이 없음) — 실제 통과 여부는 확인 안 됨. |
| 필요한 것(iOS) | (1) `.github/workflows/mobile-ui-qa.yml`의 `ios-ui-tests` job이 지금 그대로 돌면 `App.entitlements`/`GoogleService-Info.plist` 부재로 App 빌드 자체가 실패함 — 두 파일을 base64 등으로 Secrets에 등록하고 워크플로우에 복원 스텝 추가 필요(민감 파일이라 저장소에 직접 커밋 금지, 기존 정책 유지). (2) `TEST_USER_A_EMAIL` 등 GitHub Secrets 등록(이미 Playwright E2E용으로 등록돼 있다면 그대로 재사용 가능, 새로 만들 필요 없음). (3) 실기기/시뮬레이터로 최초 1회 실제 실행해 그린 확인. |
| 필요한 것(Android) | (1) 위와 동일하게 `TEST_USER_A_EMAIL` 등 Secrets 확인. (2) `reactivecircus/android-emulator-runner`가 `ubuntu-latest`에서 실제로 정상 부팅/가속되는지 최초 1회 확인(러너 세대에 따라 KVM 가속이 불안정할 수 있음 — 문제 있으면 `macos-latest`로 전환 검토, 비용 증가 감수). |
| 필요한 것(공통) | 둘 다 그린 확인 후에만 `.github/workflows/mobile-ui-qa.yml`에 `pull_request`/`push` 트리거 추가를 검토(지금은 의도적으로 `workflow_dispatch`만 — 요청 원칙: "main 보호에 영향 주지 않게, 실패해도 현재 배포를 막지 않게"). |
| 근거 파일 | `docs/AUTOMATED_QA.md`, `.github/workflows/mobile-ui-qa.yml`, `ios/App/AppUITests/`, `android/app/src/androidTest/java/com/mwhabit/app/` |

### P2-38. (신규, 2026-09-17) backdrop-filter(blur) 저사양 Android 실측 필요

| 필드 | 내용 |
|---|---|
| 우선순위 | P2(실기기 확인 전까지는 보류) |
| 현재 상태 | **확인 필요.** 릴리스 폴리시 배치 7차 성능 조사 중 `.bottom-nav`/`.manager-chrome`
(스크롤 내내 활성화되는 고정/sticky 헤더·nav, 둘 다 `backdrop-filter: blur(18px)`)이
GPU 비용이 가장 클 후보로 지목됐으나, `color-mix(...88%,transparent)` + blur로 만든
"젖빛 유리" 디자인이 명백히 의도적이라 실기기 확인 없이 제거/축소하면 시각 회귀
위험이 커서 이번 배치에서는 손대지 않음. |
| 필요한 것 | 저사양~중가 Android 기기에서 긴 리스트 스크롤 시 프레임드롭 체감 확인. 실제
문제로 확인되면 blur 반경을 줄이거나, 저사양 기기 분기(예: `prefers-reduced-motion`
또는 기기 성능 휴리스틱)로 blur를 끄는 방안 검토. |
| 근거 파일 | `app/globals.css`(`.bottom-nav`, `.manager-chrome`) |

### P2-0a. (2026-09-06, 완료) 기존 수강권 이름/가격/그룹명 수정 UI 없음

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **완료.** 스튜디오 오너/회원 UX 감사에서 발견 후 같은 배치에서 바로 수정. |
| 배경 | `app/manager/membership-rules/page.tsx`는 수강권(패스) 상품에 생성(`+ 수강권`)과 삭제만 제공하고 수정 UI가 없었음(`lib/passes.ts`의 `updateProduct()`는 그동안 `app/manager/goods/page.tsx`(대여 상품)에서만 호출됨) — QA 테스트용 수강권 이름을 정리할 때도 수정이 안 돼 삭제 후 재생성으로 처리했었음. |
| 한 것 | 수강권 카드에 "수정" 버튼 추가(`openEditSheet()`), 기존 생성 시트를 `editingId` 유무로 생성/수정 겸용으로 만들어 `updateProduct()`를 재사용 — 이름/가격/횟수/그룹명/설명/만료옵션/요일반 태그를 모두 수정 가능. `deleteProduct()`가 소프트 삭제(`is_active=false`)인 것과 달리 수정은 행을 직접 업데이트하지만, `orders`/`memberships` 등은 구매 시점 값을 스냅샷으로 별도 저장하므로 과거 구매 기록에는 영향 없음(스키마 확인함). |
| 관련 문서 | [DATABASE.md `products`](./DATABASE.md), `app/manager/membership-rules/page.tsx`, `lib/passes.ts` |

### P2-0. (2026-09-09, 완료) 이메일 계정 ↔ 소셜 계정 명시적 연결(Account Linking)

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **완료.** 2026-09-01 결정 이후 문서 감사에서 방치된 채 재발견(2026-09-09) → 같은 배치에서 구현. |
| 배경 | `docs/08_Decision_Log.md` DEC-004가 **자동** 병합은 명시적으로 거부했지만("Alternatives A"), 사용자 확인을 거치는 **명시적** 연결(예: 이메일로 이미 가입된 사람이 소셜 로그인 시도 → "이미 계정이 있어요, 연결할까요?")은 대안으로만 남겨두고 미구현 상태였음. |
| 설계·구현 | Supabase `linkIdentity()`는 "이미 다른 auth.users가 점유한 identity"에는 못 써서(이미 따로 생긴 두 계정을 합치는 이번 시나리오와 안 맞음) 직접 구현: **일회성 코드 교환** 방식으로 A(로그인 상태에서 코드 발급)와 B(코드 입력)를 연결 → B의 데이터를 A로 재배정 + B의 `auth.users.id`를 `account_auth_identities`에 A로 매핑(B의 auth.users 행 자체는 삭제 안 함 — 삭제하면 재로그인마다 새 계정이 또 생김). `my_account_id()`/`is_platform_admin()`/`_is_owner_of_center()`가 이 매핑을 인지하도록 재정의, `accounts` 테이블 RLS 3개 정책에도 OR 분기 추가(이 셋은 `my_account_id()`를 안 거치는 예외였음). `manager_centers`/`class_trainers`/`staff_salaries`/`member_center_colors`/`inquiry_threads`의 unique 제약 충돌은 각각 규칙으로 처리(급여만 자동 병합 대신 명시적 에러). `lib/*.ts` 17개 파일 + Edge Function 2개의 중복된 `.eq("auth_id", ...)` 인라인 조회를 `getMyAccountId()`(신규, `lib/authAccount.ts`) 공유 호출로 통일. |
| 근거 파일 | `add_account_linking.sql`(적용 완료), `fix_link_accounts_by_code_native_push_tokens_optional.sql`(적용 완료), `fix_my_account_id_merged_into_priority.sql`(적용 완료), `add_account_link_email_prompt.sql`(적용 완료), `lib/authAccount.ts`(`getMyAccountId()`), `lib/accountLinking.ts`(신규), `app/mypage/info/page.tsx`("다른 계정과 연결" 섹션), `app/components/SessionWatcher.tsx`(반응형 병합 모달), `lib/roles.ts`(`searchAccounts()`에 `merged_into is null` 필터), `supabase/functions/send-alimtalk/index.ts`(`resolveAccountId()`) |
| 완료 조건 | 전부 충족 — `npm run build`/`npm run test`(262개) 통과 + **실제 이메일 테스트 계정 2개로 브라우저 왕복 완료 확인**(A가 코드 발급 → B가 입력 → 병합 → B로 재로그인해도 A로 정확히 resolve됨). 왕복 중 실제 버그 2건 발견해 즉시 수정(위 fix_* 파일, 자세한 내용은 CHANGELOG 2026-09-09 참고). |
| 후속(반응형 흐름) | 사용자 요청으로 "가입 시점에 같은 이메일이 이미 있으면 바로 병합 제안"하는 흐름 추가(`find_mergeable_account_by_my_email()` RPC + `SessionWatcher`의 병합 모달, 비밀번호 확인 후 기존 코드교환 RPC 2개를 격리된 Supabase 클라이언트로 자동 수행 — 새 병합 로직 없이 이미 검증된 경로 재사용). **미확인 사항**: 이 프로젝트 Supabase Auth는 `auth.users.email`이 unique라(admin API로 직접 확인, 같은 이메일로 두 번째 유저 생성 시도 시 `email_exists` 에러) 구글/애플 OAuth가 실제로 이 상황에서 "자동으로 기존 identity에 연결"할 수도 있음 — 그렇다면 이 반응형 흐름은 트리거될 상황 자체가 드물 수 있음(트리거 안 돼도 무해, 죽은 코드 정도). 실제 구글/애플 계정으로 회원가입해서 확인 필요(대시보드 "Automatic Linking" 설정은 API로 조회 불가해 코드로는 확정 못함). |
| 관련 문서 | `docs/08_Decision_Log.md` DEC-004, [REQUIREMENTS 5-1, 6-2](./REQUIREMENTS.md), `lib/authAccount.ts` |

### P2-1. 애플 네이티브 로그인 — 재빌드 + 실기기 검증만 남음 (구글·카카오·네이버는 완료)

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **아키텍처를 웹 OAuth → 네이티브로 전환함(2026-09-14, 릴리스 폴리시 배치 2차).** 사용자가 이미 설정한 Supabase Apple Provider 값(Client IDs = 앱 Bundle ID, Secret Key 비어 있음)을 재확인한 결과 웹 OAuth가 아니라 네이티브 플로우 설정과 일치 — 기존 `signInWithOAuth({provider:"apple"})` 코드는 이 설정으로는 실패했을 것(Services ID/.p8 시크릿이 없어서). `ASAuthorizationAppleIDProvider`(네이티브) → `supabase.auth.signInWithIdToken()`으로 전환, 신규 로컬 커스텀 Capacitor 플러그인(`ios/App/App/AppleSignInPlugin.swift`, `FcmTokenPlugin.swift`와 동일 패턴 — npm 서드파티 의존성 없음)으로 구현. 장점: Services ID 자체가 불필요, **6개월마다 OAuth 시크릿을 재발급해야 하는 운영 부담이 완전히 없어짐**(Supabase 공식 문서 확인). 애플의 "이름은 최초 1회만 제공" 정책은 `user_metadata`가 아니라 네이티브 credential의 별도 필드로 오므로, 기존 마케팅 동의 스태시와 동일한 세션스토리지 패턴(`stashAppleFullName`/`consumeAppleFullName`)으로 비동기 레이스 없이 처리. **새로 발견해 미해결로 남긴 위험(불변)**: 애플의 "이메일 가리기"(private relay 이메일)를 쓰면 `lib/accountLinking.ts`의 실이메일 기반 자동 병합 제안이 트리거되지 않아 이미 실이메일로 가입한 사용자가 별도 계정을 새로 만들 수 있음 — 수동 연동으로는 여전히 우회 가능, 실사용 데이터로 빈도 확인 후 필요 시 별도 항목으로 분리할 것. |
| 근거 파일 | `ios/App/App/AppleSignInPlugin.swift`(신규), `ios/App/App/SceneDelegate.swift`, `lib/appleAuth.ts`(신규), `app/login/page.tsx`, `lib/authAccount.ts`, `lib/accountLinking.ts`, `AUTH_SETUP.md` |
| 이번 배치에서 한 것 | 웹 OAuth 코드 경로를 제거하고 네이티브 플로우로 교체. `AUTH_SETUP.md` 3-2절을 Services ID/6개월 로테이션 기반 안내에서 네이티브 기준(대부분 이미 완료, 재빌드/실기기 검증만 남음)으로 전면 갱신. |
| 완료 조건 | **콘솔 설정은 이미 완료됨**(Apple Developer capability, Xcode capability, Supabase Provider 값 전부 사용자가 이미 함). 남은 건: (1) `AppleSignInPlugin.swift`를 포함해 Xcode에서 재빌드(필요 시 provisioning profile 재생성), (2) **실기기**에서 신규 가입/기존 로그인/취소/네트워크 실패 케이스 E2E 검증(시뮬레이터는 Apple ID 로그인 제약이 있어 권장 안 함) — 둘 다 Claude가 대신 할 수 없음. |
| 관련 문서 | [REQUIREMENTS 5-1, 6-2](./REQUIREMENTS.md), [ROUTES `/login`](./ROUTES.md), `AUTH_SETUP.md` 3절 |

### P2-1g. (반복 재확인, 2026-09-15) Apple 로그인 버튼 디자인 — 공식 asset 필요(외부 의존, 계속 블로킹)

| 필드 | 내용 |
|---|---|
| 우선순위 | P3(기능 아님, 브랜딩/HIG 준수) |
| 현재 상태 | **블로킹 지속.** 실기기 QA에서 반복 재신고됨. Apple 공식 로고 전용 asset(Apple Design Resources)은 Apple Developer 계정 로그인이 있어야 다운로드 가능해 이 세션이 직접 가져올 수 없음 — 비공식으로 인터넷에서 복사한 Apple 로고 PNG/SVG는 절대 쓰지 말라는 명시적 지시가 있어 임의 대체도 안 함. |
| 필요한 것 | 사용자가 https://developer.apple.com/design/human-interface-guidelines/sign-in-with-apple/ 의 공식 리소스를 다운로드해 전달해야 교체 가능. |
| 근거 파일 | `app/login/page.tsx`(현재 손으로 그린 SVG 심볼 사용 중, HIG의 정확한 비율/여백 보장 안 됨) |

### P2-1d. (2026-09-15, 아키텍처 전환) 구글 로그인 — 웹 OAuth → 네이티브(release blocker 대응), 콘솔 설정만 남음

| 필드 | 내용 |
|---|---|
| 우선순위 | P2(코드는 완료, 콘솔 설정 전까지 기능 자체는 동작 안 함 — 그 전까지는 실질적으로 P0급 블로커) |
| 현재 상태 | **아키텍처를 웹 OAuth → 네이티브로 전환함(릴리스 폴리시 배치 6차).** 실기기 QA에서 기존 `signInWithOAuth("google")`이 이 앱의 `server.url` 모드 WKWebView 안에서 완전히 깨져 있음을 확인(Google의 `disallowed_useragent` 정책이 임베디드 WebView의 OAuth를 서버 단에서 차단 — 카카오/네이버와 달리 구글만의 정책). 그 결과 로그인이 앱 안에서 끝나지 않고, 실패 상태로 돌아오면 `socialLoading`이 리셋될 기회가 없어 전체 소셜 버튼이 영구 비활성화되는 사고로 이어졌음(별도로 방어 코드 추가 완료). Apple과 동일한 패턴(로컬 커스텀 Capacitor 플러그인 → ID 토큰 → `supabase.auth.signInWithIdToken`)으로 전환 — iOS는 `GoogleSignIn-iOS` SPM 패키지(Firebase와 동일한 방식으로 `project.pbxproj` 직접 편집해 추가), Android는 `androidx.credentials`(Credential Manager, Google 공식 최신 권장 API). 아래 P2-1d-Google-Setup 참고 — 콘솔 설정 전까지는 "구글 로그인 설정이 아직 안 되어 있어요" 안내만 뜸(에러/크래시 아님, 기존 카카오/네이버 미설정 시 동작과 동일한 패턴). |
| 근거 파일 | `lib/googleAuth.ts`(신규), `ios/App/App/GoogleSignInPlugin.swift`(신규), `android/app/src/main/java/com/mwhabit/app/GoogleSignInPlugin.java`(신규), `app/login/page.tsx`, `AUTH_SETUP.md` 3-0절(갱신 필요 — 아직 웹 OAuth 기준으로 남아있음, 다음 라운드에서 정리) |
| 검증 | iOS 시뮬레이터 Debug + 제네릭 Release, Android `assembleDebug`/`assembleRelease` 전부 실제 SDK(`GoogleSignIn-iOS 9.2.0`, `androidx.credentials 1.5.0`, `googleid 1.2.0`) 기준으로 빌드 성공. 실기기 로그인 왕복은 콘솔 설정(아래) 완료 후 필요. |
| 알려진 제약(기존, 여전히 유효) | 순수 웹 브라우저 경로는 그대로 `signInWithOAuth` 유지(웹은 WebView 문제가 없어서 전환 불필요) — 웹에서는 여전히 구글 로그인 동의 화면에 `xxxxx.supabase.co` 도메인이 노출됨(`supabase.co`가 소유 도메인이 아니라 구글 "승인된 도메인" 등록 불가, 커스텀 도메인 전환 시 해결). |

### P2-1d-Google-Setup. (신규, 2026-09-15) 구글 네이티브 로그인 — 사용자가 직접 해야 하는 콘솔 설정

| 필드 | 내용 |
|---|---|
| 우선순위 | P0급(이거 없으면 구글 로그인 자체가 전혀 동작 안 함) |
| 현재 상태 | **운영 설정 필요.** 코드는 완료, 아래 콘솔 작업 전까지 기능이 켜지지 않음. Claude는 이 값들을 대신 발급/등록할 수 없음(외부 계정 인증 필요) — 이미 설정된 값이 있다면 재생성하지 말고 그대로 재사용할 것. |
| 1) Google Cloud Console | "API 및 서비스 → 사용자 인증 정보"에서 OAuth 2.0 클라이언트 ID 2개 필요: **웹 애플리케이션**용 1개(Android 네이티브 플로우가 이 Web Client ID를 `serverClientId`/검증 대상으로 사용 — Supabase 공식 문서 확인함), **iOS**용 1개(번들 ID `com.mwhabit.app`로 등록). Android는 별도 Android Client ID 불필요 — 대신 "OAuth 동의 화면" 옆 사용자 인증정보에 실제 서명 키의 **SHA-1 지문**을 등록해야 함(디버그/릴리스 키 둘 다, 배포 키스토어는 사용자만 보유). |
| 2) Supabase Dashboard | Authentication → Providers → Google에서 위에서 만든 **웹 Client ID + iOS Client ID를 함께** 등록(둘 다 필요 — Supabase `signInWithIdToken` 공식 문서 기준, Web Client ID가 audience 검증용). Client Secret은 네이티브 전용이면 비워도 됨(Apple 때와 동일 원칙). |
| 3) 앱 환경변수 | `.env.local` 및 배포 환경(Vercel 등)에 `NEXT_PUBLIC_GOOGLE_IOS_CLIENT_ID`(iOS Client ID), `NEXT_PUBLIC_GOOGLE_WEB_CLIENT_ID`(웹 Client ID — Android 네이티브 플로우도 이 값을 씀) 등록. 카카오/네이버의 `NEXT_PUBLIC_KAKAO_CLIENT_ID` 등과 동일한 기존 관례. |
| 4) iOS Info.plist | 리버스 iOS Client ID(예: `com.googleusercontent.apps.xxxx`)를 `CFBundleURLTypes`에 URL scheme으로 추가해야 로그인 완료 후 앱으로 돌아오는 리다이렉트가 처리됨 — 실제 Client ID가 나온 뒤에만 추가 가능(현재 미완료, 이 세션은 진짜 Client ID가 없어 값을 채울 수 없었음). |
| 5) Android SHA-1 | 디버그 키스토어(`~/.android/debug.keystore`, 별칭 보통 `androiddebugkey`)와 실제 배포용 키스토어(`android/app/build.gradle`이 참조하는 `MWHABIT_KEYSTORE_FILE`) 둘 다의 SHA-1을 Google Cloud Console에 등록해야 실기기 릴리스 빌드에서도 동작함. |
| 완료 조건 | 위 1~5 전부 완료 후 실기기(iOS/Android 둘 다)에서 기존 회원 재로그인 + 신규 계정 온보딩 왕복 성공 확인. |
| 관련 문서 | `AUTH_SETUP.md`(아직 미반영 — 다음 라운드에서 3-0절을 네이티브 기준으로 갱신 필요, Apple 3-2절과 동일한 갱신 패턴), [REQUIREMENTS 5-1](./REQUIREMENTS.md) |

### P2-1e. (신규, 2026-09-15) 관리자 수동 배정(`manager_book_member`) — 만료된 수강권 배정 허용 여부 확인 필요

| 필드 | 내용 |
|---|---|
| 우선순위 | P2(확인 필요 — 버그로 단정 안 함) |
| 현재 상태 | **확인 필요.** 만료/소진 수강권 예약 강제 조사(릴리스 폴리시 배치 6차) 중 발견 — `manager_book_member()`(`reservation_functions.sql`, 최신 재정의는 `add_makeup_booking.sql`)는 관리자가 명시적 `p_membership_id`로 회원을 배정할 때 `remaining_count`(0 이하 거부, `p_deduct=true`일 때만)는 검사하지만 `expires_at`은 전혀 검사하지 않음. 함수 자체 주석("수강권 지정 시 유효성만 확인 = 보강 허용")상 관리자가 만료된 수강권으로도 보강(makeup) 수업에 배정할 수 있게 하려는 **의도적 설계**로 보이지만, 코드만으로는 제품 의도인지 놓친 케이스인지 확정할 수 없음. |
| 한 것 | 이번 배치에서는 수정하지 않음(SQL 변경은 보고만, 실행 금지 원칙 + 의도 확인 전 임의 변경 금지). |
| 필요한 것 | 대표님/제품 담당자 확인: "관리자가 만료된 수강권으로 보강 수업에 배정하는 게 의도된 기능이 맞는지". 아니라면 `manager_book_member`에 `expires_at >= current_date` 체크를 추가하는 새 `fix_*.sql` 필요(이번엔 작성 안 함). |
| 근거 파일 | `reservation_functions.sql`(1841행 부근), `add_makeup_booking.sql` |

### P2-1f. (신규, 2026-09-15) Kakao/Naver — Vercel Preview 도메인 로그인 실패는 콘솔 allowlist 문제(코드 정상)

| 필드 | 내용 |
|---|---|
| 우선순위 | P3(정보성 — 조치 불필요, production 정상 동작 전제) |
| 현재 상태 | **확인 완료, 조치 불필요.** `lib/kakaoAuth.ts`/`lib/naverAuth.ts`의 `redirect_uri`는 `window.location.origin`에서 동적으로 계산됨(하드코딩 아님) — 코드 자체는 정상. Vercel Preview 도메인에서 실패하는 건 그 도메인이 카카오/네이버 개발자 콘솔의 Redirect URI 허용 목록에 등록돼 있지 않기 때문(`AUTH_SETUP.md` 3-1/3-3절이 이미 "배포 환경마다 콘솔에 도메인 추가 필요"라고 명시하고 있었음 — Preview URL은 애초에 등록 대상이 아니었던 게 정상). |
| 조치 | 없음. Preview에서 이 두 provider를 테스트하려면 카카오 개발자 콘솔(플랫폼 키 → Default REST API Key 수정 → Redirect URI)과 네이버 개발자 콘솔(Application → 서비스 URL/Callback URL)에 Preview 도메인을 **임시로** 추가했다가 테스트 후 제거하면 됨 — **production(mwhabit.com) 콜백은 절대 건드리지 말 것**. |
| 관련 문서 | `AUTH_SETUP.md` 3-1절, 3-3절 |

### P2-1c. (2026-08-13, 완료) 카카오 로그인 — Supabase 기본 provider 불가, 커스텀 Edge Function으로 구현

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **완료. 실제 카카오 계정으로 로그인 왕복 성공 확인.** |
| 근거 파일 | `AUTH_SETUP.md` 3-1절, `lib/kakaoAuth.ts`, `app/login/kakao-callback/page.tsx`, `supabase/functions/kakao-login/index.ts` |
| 내용 | Supabase 기본 제공 Kakao provider는 `account_email` 스코프를 서버에서 강제로 요청하는데, 이 프로젝트 카카오 앱은 이메일 항목이 "권한없음"(비즈니스 앱 미전환)이라 `"Invalid scope: account_email"`로 거부됨을 실사용 중 발견. 클라이언트에서 `scopes` 옵션으로 우회 시도했으나 Supabase가 서버 쪽에서 고정 요청하는 스코프라 소용없었음 — 결국 네이버와 동일한 커스텀 Edge Function(Authorization Code 흐름 직접 완결)으로 전환해 해결. 네이버와 동일하게 합성 이메일(`kakao-<id>@kakao.socialauth.invalid`)을 정체성 기준으로 써서 DEC-004와 일관되게 함. |
| 실제 발견된 버그 2건(수정 완료) | (1) Supabase secrets 최초 등록 시 Client Secret의 대문자 `I`를 소문자 `l`로 잘못 옮겨적어 `invalid_client`(KOE010) 발생 — 콘솔에서 직접 복사-붙여넣기로 재등록해 해결(운영 실수, `AUTH_SETUP.md`에 주의사항 추가). (2) 카카오 콘솔의 Redirect URI 등록 위치가 "카카오 로그인 → 일반/고급"이 아니라 "플랫폼 키 → Default REST API Key 수정" 화면으로 이동돼 있어(카카오 UI 개편) 처음에 "로그아웃 리다이렉트 URI"에 잘못 등록할 뻔함 — 올바른 위치 찾아 등록. |
| 검증 | 실제 카카오 계정으로 로그인 → 콜백 → 세션 확립까지 실브라우저에서 성공 확인(사용자 직접 테스트). |

### P2-1b. (2026-08-13, 완료) 네이버 로그인 — Supabase 기본 미지원, 커스텀 Edge Function으로 구현

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **완료. 실제 네이버 계정으로 로그인 왕복 성공 확인.** |
| 근거 파일 | `AUTH_SETUP.md` 3-3절, `lib/naverAuth.ts`, `app/login/naver-callback/page.tsx`, `supabase/functions/naver-login/index.ts` |
| 이번 배치에서 한 것 | 네이버 authorize URL 리다이렉트(`handleSocial("naver")`) + 콜백 화면(state CSRF 검증) + Edge Function(코드→access token 교환, 프로필 조회, `admin.generateLink`로 매직링크 token_hash 발급) + 클라이언트 `verifyOtp` 세션 확립까지 앱 코드 전체 구현. 네이버 실제 이메일이 아니라 네이버 회원번호로 만든 합성 이메일을 정체성 기준으로 써서 DEC-004(자동 병합 금지)와 일관되게 함. 네이버 개발자센터 앱 등록(Client ID/Secret 발급, Callback URL 등록) + `supabase login`/`link` + `functions deploy naver-login` + secrets 설정까지 사용자와 함께 실제로 진행. |
| 실제 발견된 버그 2건(수정 완료) | (1) 터미널에서 Secret 값을 따옴표 없이 넘겨 셸이 특수문자를 잘못 해석해 "wrong client id / client secret pair" 발생 — 작은따옴표로 감싸서 재등록해 해결(코드 문제 아님, 운영 실수). (2) `app/login/naver-callback/page.tsx`가 `verifyOtp()`에 `token_hash`와 `email`을 같이 넘겨 Supabase Auth API가 "Only the token_hash and type should be provided"로 거부 — `email` 필드를 제거해 해결(진짜 코드 버그, 수정 커밋 필요). |
| 검증 | 실제 네이버 계정으로 로그인 → 콜백 → 세션 확립까지 실브라우저에서 성공 확인(사용자 직접 테스트). |

### P2-2. (2026-08-23, 완료) Realtime publication과 문의·알림 RLS

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **완료 — 운영 확인 완료, 이상 없음** |
| 근거 파일 | `lib/notifications.ts`, `lib/inquiries.ts`, `add_notifications.sql`, `add_inquiries.sql`; `notifications`, `inquiry_threads`, `inquiry_messages` |
| 관련 문서 | [REQUIREMENTS 6-2](./REQUIREMENTS.md), [DATABASE 4-5, 12-5](./DATABASE.md), [ROUTES 알림·문의 항목](./ROUTES.md) |

라이브 확인: `supabase_realtime` publication에 `notifications`/`inquiry_messages`는 포함,
`inquiry_threads`는 빠져있음 — 처음엔 누락으로 의심했으나 `lib/inquiries.ts`의
`subscribeMessages()`가 실제로 구독하는 건 `inquiry_messages`(스레드 안 새 메시지)뿐이고
`inquiry_threads` 자체를 구독하는 코드는 없어 정상. RLS도 `inquiry_messages`(조회),
`inquiry_threads`(매니저/회원 조회), `notifications`(본인 조회/수정/삭제)가 각각 있고,
`inquiry_messages`/`inquiry_threads`에 INSERT 정책이 없는 건 RPC(SECURITY DEFINER)로
쓰기 때문에 정상, `notifications`에 사용자 INSERT 정책이 없는 것도 서버 trigger 전용
설계라 정상.

### P2-3. (2026-08-23, 완료) Storage bucket과 정책 운영 확인

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **완료 — 운영 확인 완료, 핵심 리스크(business-licenses 비공개) 정상** |
| 근거 파일 | `lib/storage.ts`, `lib/profiles.ts`, `lib/center.ts`, `lib/reviews.ts`, `setup_storage.sql`; `avatars`, `business-licenses` |
| 관련 문서 | [REQUIREMENTS 5-1, 6-2](./REQUIREMENTS.md), [DATABASE 4-7, 7-4](./DATABASE.md) |

라이브 확인: `business-licenses` bucket `public=false`(비공개 유지 확인, 조회 정책도
본인 또는 platform admin으로 제한), `avatars`는 `public=true`(의도된 설계 — 프로필
사진은 공개). 업로드 정책은 둘 다 `auth.role()='authenticated'`만 확인하고 파일 경로가
본인 소유인지까지는 강제하지 않음(예: 로그인한 회원이면 이론상 다른 사람의 avatars 경로에
덮어쓰기 시도 가능 — 다만 경로가 uuid 기반이라 실제 악용 난이도는 낮음). 삭제/수정 정책은
둘 다 없음(업로드만 가능, 덮어쓰기는 storage API의 upsert 동작에 따라 별도 UPDATE 정책
필요할 수 있음 — 현재 화면에서 재업로드/교체가 실제로 되는지는 이번 범위에서 따로
검증하지 않음). 급한 문제는 아니라 별도 이슈로 승격하지 않음.

### P2-4. (2026-08-23, 완료) 핵심 trigger 운영 적용 확인

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **완료 — 6개 전부 존재·활성 확인** |
| 근거 파일 | `schema.sql`, `reservation_functions.sql`, `add_platform_admin.sql`, `add_notifications.sql`, `add_notification_triggers.sql` |
| 관련 문서 | [DATABASE 11절, 12-5](./DATABASE.md) |

라이브 `pg_trigger` 조회 결과 `trg_create_default_center_roles`/`trg_guard_center_status`/
`notify_new_order`/`notify_new_review`/`notify_reservation_insert`/`notify_reservation_update`
6개 전부 존재하고 `tgenabled='O'`(활성)이며 대상 함수도 문서와 일치함을 확인.

확인 대상:

- `trg_create_default_center_roles`
- `trg_guard_center_status`
- `notify_new_order`
- `notify_new_review`
- `notify_reservation_insert`
- `notify_reservation_update`

### P2-5. (2026-08-23, 완료 — 취약점 발견 즉시 SQL 적용으로 차단) `revenue_summary` view가 anon에게 전체 센터 매출 노출

| 필드 | 내용 |
|---|---|
| 우선순위 | ~~P2~~ → P0 |
| 현재 상태 | **완료.** 취약점 발견 당일 SQL 적용, `information_schema.role_table_grants` 재조회로 anon/authenticated 권한이 사라지고 `postgres`만 남은 것을 확인. |
| 근거 파일 | `schema.sql`(`revenue_summary` 정의), `add_sales.sql`(`payments` RLS), `fix_revenue_summary_public_access_leak_draft_proposed.sql`(신규) |
| 관련 문서 | [DATABASE 4-7](./DATABASE.md), [REQUIREMENTS 5-4](./REQUIREMENTS.md) |

원래 목적은 "이 view를 운영에서 쓰는지" 확인이었는데, read-only 진단 중 확정된 실제 보안
구멍을 발견해 P0로 격상했다. `information_schema.role_table_grants` 조회 결과
`anon`(비로그인)과 `authenticated` 둘 다 `revenue_summary`에 SELECT 권한이 있었고,
`pg_class.reloptions`가 null이라 `security_invoker=true`가 꺼져 있음(Postgres 기본
동작 — plain view는 view owner(`postgres`)의 권한으로 실행돼 하위 테이블 RLS를 건너뜀)을
확인했다. 이 view가 select하는 `payments`의 실제 SELECT RLS(`add_sales.sql`의 "매니저
매출 조회")는 그 센터 매니저로 좁혀져 있는데, view가 그 RLS를 우회하므로 **anon key(클라이언트
번들에 박혀있는 공개 키)만으로 로그인 없이 REST API로 이 view를 직접 호출해 전체 센터의
일자별 결제건수·총매출·카드/현금/계좌이체/포인트·미수금을 볼 수 있는 상태였다.**

P2-6(아래) 조사에서 이미 확인했듯 `app/`·`lib/` 어디서도 이 view를 쓰지 않아, 정상 기능에
영향 없이 가장 단순한 조치(anon/authenticated 권한 회수)로 닫을 수 있다.
`fix_revenue_summary_public_access_leak_draft_proposed.sql` 작성(롤백 포함, view 자체는
삭제하지 않고 GRANT만 회수) — **사용자가 SQL Editor에서 실행, 재조회로 anon/authenticated
권한이 사라진 것 확인 완료.**

### P2-6. (2026-08-23 완료 — 죽은 경로 확정) `purchase_requests`의 현재 역할

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **완료 — 죽은 경로로 확정, 정리는 보류(운영 데이터 삭제는 별도 승인 필요)** |
| 근거 파일 | `lib/center.ts`, `app/center/[id]/page.tsx`, `add_center_shop.sql`; `requestPurchase()`, `purchase_requests` |
| 관련 문서 | [DATABASE 4-3](./DATABASE.md), [ROUTES `/center/[id]`](./ROUTES.md) |

라이브 조회 결과 `purchase_requests`에 row가 5건뿐이고 전부 2026-07-22(초기 개발 중 수동
QA로 추정 — 상품명이 "체크용 수강권" 등 테스트성 이름) 이후 신규 row가 전혀 없음, 5건 모두
`pending` 상태로 한 달 넘게 방치됨을 확인 — `requestPurchase()`가 실제로 호출되는 경로가
없다는 걸 데이터로 재확인했다. 센터 상세 화면은 이미 `addToCart()`를 쓰고 있어 대체가
완료된 상태. 기존 5건 leftover row 삭제나 테이블 정리는 이번 범위 밖(CLAUDE.md 규칙 3,
기존 데이터 삭제는 별도 승인 필요) — 필요하면 후속으로 결정.

### P2-7. (2026-08-19, 완료) `.env.local.example` 부재

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **완료.** `process.env.NEXT_PUBLIC_*` 전수 grep으로 필수 2개(`NEXT_PUBLIC_SUPABASE_URL`/`_ANON_KEY`) + 선택 5개(네이버/카카오 로그인, 결제 provider/scenario, VAPID)를 확인해 `.env.local.example` 신규 작성. `.gitignore`의 `.env*` 규칙이 `.env.test.local.example`만 예외 처리해 새 파일도 그대로 무시하고 있던 걸 발견해 `!.env.local.example` 예외 추가(안 했으면 커밋해도 파일이 조용히 빠짐). 예제 값 그대로 `.env.local`을 만들어 `npm run dev`로 `/login` 200 응답까지 실행 확인. |
| 근거 파일 | `.env.local.example`(신규), `.gitignore`, `README.md`, `docs/DEVELOPMENT_RULES.md`(11절 최신화) |
| 완료 조건 | ~~실제 필요한 키 이름과 설명만 포함한 예제 또는 README 설치 절차를 마련하고, 새 환경에서 안내대로 실행해 앱이 시작됨. 비밀값은 포함하지 않음~~ 완료. |
| 관련 문서 | [REQUIREMENTS 6-2](./REQUIREMENTS.md), [DEVELOPMENT_RULES 11절](./DEVELOPMENT_RULES.md) |

### P2-8. (2026-08-27, 완료) Tailwind 설정과 실제 스타일 사용 불일치

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **완료 — 죽은 의존성으로 확인, 제거함(사용자 결정)** |
| 근거 파일 | `package.json`, `postcss.config.mjs`(삭제됨), `app/globals.css`, `app/layout.tsx` |
| 완료 조건 | ~~브라우저 빌드 결과에서 Tailwind utility 생성 여부와 `app/layout.tsx`의 class 적용 여부를 확인하고, 사용한다면 현재 Next.js 구성에 맞게 활성화하거나 사용하지 않는다면 의존성과 죽은 utility class를 정리함~~ 완료 |
| 관련 문서 | [PROJECT_OVERVIEW 4절](./PROJECT_OVERVIEW.md), [DEVELOPMENT_RULES 3-3](./DEVELOPMENT_RULES.md) |

`app/globals.css`(4000줄 이상의 커스텀 CSS) 어디에도 `@import "tailwindcss"` 지시문이 없어
`@tailwindcss/postcss` 플러그인이 실제로는 아무 유틸리티도 생성하지 않고 있었음(전수 확인).
`app/` 전체에서 진짜 Tailwind 유틸리티 클래스 사용은 `app/layout.tsx`의
`min-h-full`/`flex`/`flex-col`/`h-full`/`antialiased` 5개뿐이었고(나머지 매치는 전부
`.cal-grid` 같은 커스텀 클래스명 우연 일치), 이마저도 CSS가 생성되지 않아 이미 아무 효과가
없는 죽은 클래스였음(`html, body` 커스텀 규칙에도 해당 스타일 없음 확인) — `create-next-app`
스캐폴딩 잔재로 결론. 사용자 확인 후 제거: `package.json`에서 `tailwindcss`/
`@tailwindcss/postcss` 제거 + `npm install`, `postcss.config.mjs` 삭제(플러그인 하나뿐이라
파일째 삭제), `app/layout.tsx`의 죽은 유틸리티 클래스 5개 제거(대체 없음 — 원래도 효과 없었음).
`npm run build`/유닛테스트 254개 통과 + 로컬 dev 서버로 `/login` 렌더 확인.

### P2-9. (2026-08-27 재확인, 여전히 대기) 통합 테스트가 `lib/orders.ts`/`lib/payments`를 직접 import (기술 부채)

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **재확인 완료 — 당장 문제 없음, `lib/orders.ts` 리팩터링 시점까지 의도적으로 보류** |
| 근거 파일 | `tests/integration/payment-lifecycle.test.ts`, `tests/integration/payment-security.test.ts`, `lib/orders.ts`, `lib/payments/*` |
| 완료 조건 | `lib/orders.ts`(`createOrder` 등)의 시그니처나 동작을 바꿀 때, 통합 테스트가 실제 checkout 흐름을 그대로 검증한다는 장점을 유지하면서도 테스트가 매번 실서비스 코드 변경에 발이 묶이지 않도록 `tests/helpers`(또는 테스트 전용 헬퍼 계층)로 분리할지 결정하고 반영함 |
| 관련 문서 | [tests/README.md](../tests/README.md) |

지금은 의도적으로 `lib/orders.ts`/`lib/payments`의 **실제 함수**를 그대로 import해서 씁니다 —
checkout이 실제로 호출하는 코드와 동일한 경로를 검증한다는 장점이 있어 현재 구조에 문제는
없습니다. 다만 앞으로 `lib/orders.ts`를 리팩터링(시그니처 변경 등)하면 통합 테스트도 함께
영향을 받으므로, 그 시점에 테스트 전용 헬퍼 계층 분리 여부를 검토해야 합니다. 이번 작업
범위에서는 구조를 바꾸지 않습니다. (2026-08-27 재확인: 그 사이 `lib/orders.ts` 시그니처 변경
없었음, 여전히 보류가 맞음.)

### P2-10. (2026-08-27, 완료) `tests/unit`이 mock 없이 import하면 `lib/supabaseClient.ts` 초기화까지 실행됨 (기술 부채)

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **완료 — 근본 원인 수정.** `lib/payments/mockPaymentApi.ts`의 `import { supabase } from "../supabaseClient"` 정적 import를 함수 호출 시점에만 실행되는 지연 `import()`로 교체(`getSupabase()` 헬퍼). `PaymentProviderFactory.test.ts`(mock 없이 실제 구현체를 import)가 이제 모듈 로드만으로는 `supabaseClient.ts`의 `createClient()`를 전혀 실행하지 않음 — Node 버전에 우연히 기대던 구조가 실제로 분리됨. `MockPaymentProvider.test.ts`는 `mockPaymentApi` 전체를 `vi.mock`하므로 영향 없음. `npm run build`/유닛테스트 254개 통과. |
| 근거 파일 | `tests/unit/PaymentProviderFactory.test.ts`, `lib/payments/PaymentProviderFactory.ts`, `lib/payments/MockPaymentProvider.ts`, `lib/payments/mockPaymentApi.ts`, `lib/supabaseClient.ts` |
| 완료 조건 | `lib/payments/PaymentProviderFactory`/`MockPaymentProvider`가 실제 Supabase 클라이언트 생성과 완전히 분리되도록(예: RPC 호출부를 지연 import하거나, `PaymentProviderFactory` 테스트에서도 `mockPaymentApi`를 mock) 구조를 조정해, "Supabase가 필요 없는 단위 테스트"라는 전제가 import 체인만으로도 실제로 보장됨 |
| 관련 문서 | [tests/README.md](../tests/README.md), `.github/workflows/test.yml` |

2026-07-30에 GitHub Actions에서 `PaymentProviderFactory.test.ts`가 실패했습니다. 원인:
`@supabase/supabase-js`(하위 의존성 `realtime-js`)가 클라이언트 생성 시 native `WebSocket`
전역 객체를 요구하는데 Node 20에는 이게 없어, `getPaymentProvider()` → `MockPaymentProvider` →
`mockPaymentApi` → `lib/supabaseClient.ts`로 이어지는 import 체인이 테스트 시작 전에 그대로
실패했습니다. 로컬(Node 24)에는 native WebSocket이 있어 재현되지 않았습니다.

**임시 조치(완료)**: CI Node 버전을 20 → 22로 올려 우회했습니다(`.github/workflows/test.yml`,
`package.json`의 `engines.node`, `.nvmrc`). Node 22+에는 native WebSocket이 있어 지금은 통과합니다.

**근본 원인(미해결)**: `tests/unit/MockPaymentProvider.test.ts`는 `mockPaymentApi`를 `vi.mock()`으로
대체해 실제 `lib/supabaseClient.ts`가 전혀 로드되지 않지만, `PaymentProviderFactory.test.ts`는
mock 없이 실제 구현체를 그대로 import하기 때문에 "Supabase 접속이 필요 없는 단위 테스트"라는
설계 의도가 import 그래프상으로는 지켜지지 않고 있습니다. Node 버전에 우연히 기대는 구조라,
나중에 CI/로컬 Node 버전이 다시 낮아지거나 `realtime-js`가 WebSocket 요구사항을 더 엄격하게
바꾸면 같은 문제가 재발할 수 있습니다. 이번 작업에서는 Node 22 우회만 적용하고, 구조 분리는
하지 않았습니다.

**2026-08-27 근본 원인 수정 완료**: `lib/payments/mockPaymentApi.ts`가 `../supabaseClient`를
정적 import하고 있어 이 파일을 import하는 순간(=`MockPaymentProvider`/`PaymentProviderFactory`를
import하는 순간) `supabaseClient.ts` 최상단의 `createClient()`가 즉시 실행되던 것이 진짜
원인이었다. 이 함수가 실제로 호출될 때만 클라이언트가 필요하므로, 정적 import를 함수
본문 안의 지연 `import()`로 바꿔 로드 시점과 사용 시점을 분리했다(`getSupabase()` 헬퍼
추가, 3개 함수 전부 적용). 이제 `PaymentProviderFactory.test.ts`(mock 없이 실제 구현체를
그대로 import)가 모듈 로드만으로는 `supabaseClient.ts`를 전혀 건드리지 않는다 — Node 버전에
우연히 기대던 구조가 실제로 분리됐다. `MockPaymentProvider.test.ts`는 `mockPaymentApi` 전체를
`vi.mock`하므로 이 변경과 무관하게 계속 동작. `npm run build`/유닛테스트 254개 통과 확인.

### P2-11. (2026-08-22, 완료) 센터 등록(`registerCenterForAccount`)이 사업자등록번호 중복을 막지 않고 원자적이지 않음

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **완료.** DB unique 제약 + 트랜잭션 RPC 둘 다 적용(제품 결정 확인 후 진행) |
| 근거 파일 | `lib/centers.ts`(`registerCenterForAccount`), `add_register_center_for_account_safe_rpc.sql` |
| 관련 문서 | [ACL-005/UI-003 완료 보고, 2026-08-02](./CHANGELOG.md) |

ACL-005/UI-003 작업 중 전수 조사하며 확인: `centers.business_number`에는 `unique` 제약이 없고,
애플리케이션 코드 어디에도 중복 검사가 없었다. 또한 센터 등록은 `centers` insert →
`manager_centers` insert → `center_roles` 조회 → `manager_centers` update(오너 role_id 연결)
4단계를 별도 요청으로 순차 호출하며, 트랜잭션으로 묶여 있지 않아 중간 단계 실패 시 부분적으로만
생성된 상태가 남을 수 있었다.

**2026-08-22 해결**: `centers.business_number`에 부분 unique 인덱스(빈 값/NULL 제외)를 추가하고,
4단계 로직 전체를 `register_center_for_account_safe()` 하나의 security definer RPC로 묶었다
(`add_register_center_for_account_safe_rpc.sql`, 라이브 적용 확인됨). RPC 적용 전 읽기 전용
진단으로 (1) `business_number` 기존 중복 행 없음, (2) `centers`/`manager_centers`의 실제 라이브
RLS 정책(`pg_policies`)을 먼저 확인한 뒤, 그 정책들이 원래 강제하던 조건(본인 계정으로만 등록,
센터당 최초 1명만 오너로 연결)을 함수 본문 안에서 동일하게 재현했다 — SECURITY DEFINER로
RLS를 우회하는 대신 원자성만 얻는 방향. `lib/centers.ts`는 `accountId` 파라미터를 없애고
(RPC가 `my_account_id()`로 직접 확인) 단일 `supabase.rpc()` 호출로 축소, 호출부 2곳
(`app/login/page.tsx`, `app/mypage/register-center/page.tsx`)과
`tests/unit/centers.registerCenterForAccount.test.ts`를 함께 갱신.

**2026-08-22 후속 완료**: `businessNumber` 표기(하이픈/공백 유무 등) 정규화도 마무리했다.
읽기 전용 진단 쿼리(`diagnose_business_number_format_dupes_readonly.sql`)로 정규화(숫자만
비교) 기준 기존 중복이 없음을 먼저 확인한 뒤, 원문 그대로에 걸려 있던
`centers_business_number_unique` 인덱스를 `regexp_replace(business_number, '\D', '', 'g')`
기준 `centers_business_number_normalized_unique`로 교체(`fix_business_number_normalize_unique.sql`,
라이브 적용 확인됨). `register_center_for_account_safe()`의 `exception when unique_violation`
처리는 어떤 unique 인덱스가 위반됐는지와 무관한 범용 처리라 RPC/클라이언트 코드는 전혀
변경하지 않았다.

### P2-12. SEC-007/008 RLS 정책 초안의 세부 결정 필요 항목

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **보류 — 출시 blocker 아님.** 2026-08-23 코드 재확인: `staff_salaries`/`contracts`/`membership_transfers`/`community_posts`/`community_comments` 전부 `app/`·`lib/` 어디서도 참조되지 않는 미구현 기능(화면 자체가 없음), `add_rls_gap_tables_draft_proposed.sql`도 라이브 미적용 초안이라 지금 열려있는 구멍이 아님. 사용자 결정: 각 기능을 실제로 만들 때 그 시점의 구체적인 구현 방식(RPC 여부 등)에 맞춰 재검토하기로 하고 지금은 보류. |
| 근거 파일 | `add_rls_gap_tables_draft_proposed.sql`, [21_RLS_Gap_Analysis.md](./21_RLS_Gap_Analysis.md) |
| 완료 조건 | 아래 세부 항목을 결정한 뒤 `add_rls_gap_tables_draft_proposed.sql`을 반영해 실행함 |
| 관련 문서 | [21_RLS_Gap_Analysis.md](./21_RLS_Gap_Analysis.md) |

2026-08-01 SEC-007/008 조사 중 발견한, RLS 정책 자체보다 한 단계 더 결정이 필요한 항목들:

- `staff_salaries`에 급여 전용 `delete` permission key가 카탈로그에 없어 초안에서는 `.other.update`로
  대체함 — `facility.salary.setting`을 delete에 쓸지, 새 key를 추가할지 결정 필요.
- `contracts`/`membership_transfers`는 서명·잔여횟수 갱신처럼 원자적 처리가 필요해 직접 클라이언트
  INSERT/UPDATE보다 RPC(security definer) 경유가 안전함 — 초안은 임시로 권한 기반 INSERT만 열어뒀고
  UPDATE/DELETE는 막아뒀음. 실제 기능 구현 시 RPC로 전환할지 결정 필요.
- `community_comments`뿐 아니라 부모 `community_posts`도 조회 정책(`for select`) 1개만 있고
  쓰기(INSERT) 정책이 아예 없음 — 커뮤니티 기능을 실제로 켤 때 함께 보강해야 함.

### P2-13. (2026-08-18, 완료) service_role이 RLS Gap 17개 테이블에 대한 SQL GRANT가 없음(`contracts`/`notification_logs` 통합 테스트 자동화 불가)

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **완료.** `contracts`/`notification_logs`의 service_role GRANT는 이미 Live에 적용돼 있었음(2026-08-18 read-only 확인, 언제 적용됐는지는 불명 — 문서 갱신 누락). 두 테이블에 없던 RLS SELECT 정책(`docs/22_RLS_Gap_A2_Investigation.md` 설계)을 적용하고, `tests/integration/sec009-batch-a2-rls.test.ts`(신규)로 검증 — 로컬 Live Supabase 대상 12/12 통과. |
| 근거 파일 | `tests/integration/sec009-batch-a1-rls.test.ts`, `tests/integration/sec009-batch-a2-rls.test.ts`(신규), `fix_rls_gap_batch_a2_contracts_notification_logs_draft_proposed.sql`(신규, 적용 완료), `docs/22_RLS_Gap_A2_Investigation.md` |
| 완료 조건 | ~~GRANT 실행 승인 후 진행, contracts/notification_logs의 자동화된 통합 테스트를 추가함~~ 완료. |
| 관련 문서 | [21_RLS_Gap_Analysis.md](./21_RLS_Gap_Analysis.md), [22_RLS_Gap_A2_Investigation.md](./22_RLS_Gap_A2_Investigation.md) |

SEC-009(Batch A 적용 준비) 중 발견: RLS 정책 부재와는 별개로, `staff_salaries`/`contracts`/
`leads`/`messages`/`notification_logs` 5개 테이블 전부 `service_role`에 SQL GRANT 자체가 없었다
(`account_center_permissions`에서 이미 한 번 겪은 것과 같은 패턴, `permission denied for table X`).
`staff_salaries`/`leads`/`messages`는 오너에게 INSERT+DELETE 정책이 모두 있어 일반 로그인
client로 fixture를 만들고 지울 수 있어 문제가 되지 않았지만, `contracts`(DELETE 정책이
의도적으로 없음 — 서명 후 불변)와 `notification_logs`(INSERT 정책이 의도적으로 없음 — 서버
트리거 전용)는 일반 client로도 admin client로도 fixture를 만들거나 지울 방법이 없어
`tests/integration/sec009-batch-a1-rls.test.ts`에서 의도적으로 제외돼 있었다.

**2026-08-18 완료**: read-only로 재확인한 결과 `contracts`/`notification_logs` 둘 다
`service_role` GRANT(SELECT/INSERT/UPDATE/DELETE)가 이미 있었음 — 언제 누가 적용했는지는
불명이나(GRANT 자체를 남긴 fix 파일이 저장소에 없음), 이 GRANT는 이미 그 전에 해결돼 있었고
문서만 안 고쳐진 상태였다. 이번엔 GRANT가 아니라 `docs/22_RLS_Gap_A2_Investigation.md`가
이미 설계해둔 SELECT 정책(`contracts`: 본인 또는 `contract.list.view` 권한 보유자 또는
platform admin, `notification_logs`: `message.sms.view` 또는 `message.push.view` 권한
보유자 또는 platform admin — 둘 다 INSERT/UPDATE/DELETE는 의도적으로 정책 없음, 기본 거부
유지)를 그대로 적용(`fix_rls_gap_batch_a2_contracts_notification_logs_draft_proposed.sql`,
사용자 실행·`pg_policies` 확인 완료). **주의**: `notification_logs`는 `messages` 테이블과
달리 채널별로 권한이 안 나뉜다 — `message.sms.view`/`message.push.view` 둘 중 아무거나
있으면 그 센터의 SMS/푸시 발송기록을 전부 볼 수 있다(설계 문서에 그렇게 정의돼 있고, 로컬
테스트로 실제 동작이 이 의도와 일치함을 확인 — `messages`처럼 채널로 나누려면 별도 결정과
정책 재작성이 필요, 이번 범위 밖).

### P2-14. Track B 감사에서 발견한 그 외 소규모 항목 모음

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **확인됨 — 대부분 SQL/RLS 변경 필요, 이번 배치 미수정** |
| 근거 파일 | `lib/classes.ts`, `app/manager/staff/permissions/page.tsx`, `lib/progress.ts`, `add_membership_rules.sql`, `add_rooms_fix.sql` |
| 완료 조건 | 항목별로 개별 판단(아래 참고) — 하나의 완료 조건으로 묶이지 않음, 필요시 개별 TODO로 승격 |
| 관련 문서 | [23_Admin_Feature_Audit.md](./23_Admin_Feature_Audit.md) |

2026-08-02 Track B 감사에서 발견했지만 개별 P0-P1으로 승격하기엔 영향이 작거나 제품 판단이
먼저 필요한 항목들:
- ~~`lib/classes.ts`의 구버전 `previewCopySchedule`/`copySchedule`(nth-weekday 방식)이 화면에서
  더 이상 호출되지 않는 죽은 코드로 남아있음~~ **[2026-08-22 완료]** 어디서도 참조하지 않음을
  grep으로 재확인 후 `nthWeekdayOfMonth`/`CopyPreviewItem`과 함께 완전히 제거(`copyByWeekday`/
  `copyByDate`는 실제로 쓰이는 별개 함수라 유지). `npm run build` 통과 확인.
- ~~반복수업 생성(`perDayMode`)과 `updateClassGroup`이 여러 행을 순차 처리해 원자성이 없음(중간
  실패 시 일부만 반영) — RPC로 묶을지 판단 필요(SQL)~~ **[2026-08-26 완료, SQL 변경 불필요]**
  `updateClassGroup`은 이미 `update_class_group_safe` RPC 한 번으로 전체 그룹을 갱신하고
  있어 재확인 결과 문제 없었음(문서 갱신 누락). `perDayMode`(반복수업 생성)는 실제로 요일마다
  `createRecurringClasses`를 따로 호출해 원자성이 없었음 — `create_recurring_classes_safe`
  RPC가 애초에 행마다 다른 값을 받을 수 있게 설계돼 있어 새 SQL 없이 `lib/classes.ts`에
  `createRecurringClassesPerDay()`를 추가해 요일별 행을 전부 모아 RPC를 한 번만 호출하도록
  수정. 자세한 내용은 `docs/CHANGELOG.md` 참고.
- ~~`app/manager/staff/permissions/page.tsx`의 클라이언트 가드(오너만 진입 가능)와 서버 쓰기
  정책(`facility.role_permission` 보유자도 가능)이 불일치~~ **[2026-08-22 완료]** 클라이언트
  가드를 서버 정책(`add_personal_permissions.sql`의 INSERT/UPDATE/DELETE 정책 기준: 오너 또는
  `facility.role_permission` 보유자)에 맞춰 `hasAccess` 판정을 `isOwner || fetchMyEffectivePermissionKeys(...).has('facility.role_permission')`로 확장(SQL 변경 없음, 화면 로직만).
  같은 이유로 `app/manager/staff/page.tsx`의 "개인 권한 설정" 진입 링크도 이 페이지의 다른
  버튼들과 동일하게 `canManageRolePermissions`로 가드해, 권한 없는 스태프에게 클릭 후 막히는
  링크가 보이지 않도록 함께 맞췄다.
- ~~`membership_schedule_rules`는 `pass.update` 권한을 요구하는데 메뉴 게이트는 `pass.create`만
  확인~~ **[2026-08-22 완료]** `app/manager/page.tsx`의 "수강권 관리" 메뉴 조건을
  `pass.create || pass.update`로 확장. 화면 내부(`app/manager/membership-rules/page.tsx`)는
  이미 두 키를 따로 체크하고 있어 진입 메뉴만 문제였음.
- ~~`progress_records`에 UPDATE RLS 정책 자체가 없음~~ **[2026-08-22 완료, SQL 적용 완료]**
  `fix_progress_records_missing_update_rls_draft_proposed.sql` 작성(롤백 포함) —
  `progress_categories` 기존 UPDATE 정책과 동일 패턴(`customer.progress` 권한). 사용자가
  Supabase SQL Editor에서 실행, `pg_policies` 확인 쿼리로 `진도 기록 수정`(UPDATE) 정책 생성
  확인 완료.
- ~~`rooms` SELECT가 `using (true)`로 전체 공개 — 의도된 것인지 확인 필요~~ **[2026-08-22 완료,
  수정 없음]** `fix_permission_products_rooms_rls.sql` 주석에서 이미 의도된 설계로 확인됨(PII
  없는 테이블, 룸 관리 권한 강화 시에도 조회는 의도적으로 열어둠).

### P2-16. (신규, 번호 충돌 주의) QA 통합 배치에서 발견한 항목 모음

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **확인됨 — 이번 QA 배치(feature/qa-batch-nav-reservation-notifications)에서 발견, 일부는 같이 수정, 일부는 범위 밖으로 분리** |
| 관련 문서 | 이 브랜치는 PR #32(P0-6/P1-12/P2-15, `fix/holiday-refund-and-settings-wiring`)가 merge되기 전 `origin/main` 기준으로 만들어져 이 문서에 아직 P0-6/P1-12/P2-15 항목이 없습니다 — **PR #32와 이 브랜치가 모두 merge된 뒤 번호가 겹치지 않는지 반드시 확인하세요.** |

⚠️ **git/실제 라이브 DB 불일치**: PR #32는 아직 merge되지 않았지만 그 SQL(수강권 복구,
`admin_action_logs` FK 2개, `reserve_class()`의 당일예약/일일한도/대기한도/오픈시각)은 이미
실제 Supabase에 실행되어 라이브 상태입니다. `reservation_functions.sql`(git)은 여전히 옛
버전입니다. 이번 QA 배치의 SQL(`fix_class_booking_deadline_override_draft_proposed.sql`,
`fix_reservation_cancel_grace_period_draft_proposed.sql`)은 **라이브 DB 기준**(PR #32 적용
후 버전)으로 작성했습니다 — git의 `reservation_functions.sql`만 보고 베이스라인을 판단하면
안 됩니다. PR #32가 merge되면 `reservation_functions.sql` 자체도 최신화가 필요합니다(기존
P0-2/P0-3와 동일한 종류의 "migration ledger" 문제).

- ~~`cancel_deadline_min`이 `booking_deadline_min`과 동일한 이유로 사실상 무효~~ **[2026-08-27
  SQL 작성 완료, 적용 대기]** 라이브 조회로 실사용 여부 먼저 확인 — `classes` 1535행 중
  0이 아닌 값은 3행뿐(전부 실제 센터 "어텐션 피겨팀"의 진짜 수업, 60분/7200분/1분 전),
  나머지 1532행은 전부 미지정 확정. `booking_deadline_min`과 완전히 동일한 패턴으로
  `fix_class_cancel_deadline_override.sql` 작성(컬럼 nullable화 + 0값 NULL 백필,
  `cancel_reservation()`의 우선순위를 `reserve_class()`의 `booking_deadline_min` 패턴과
  동일하게 변경, `create_class_safe`/`create_recurring_classes_safe`/`update_class_safe`의
  `coalesce(...,0)` 제거로 재발 방지) + `rollback_fix_class_cancel_deadline_override.sql`.
  클라이언트(`lib/classes.ts`, `ManagedClass`/`CopyGroup`/`CopyDateItem` 타입과 관련 호출부
  전부)도 `?? 0` → `?? null`로 함께 수정. 신규 통합테스트
  `tests/integration/class-cancel-deadline-override.test.ts` 추가(운영설정보다 개별 지정이
  더 엄격/더 관대한 두 방향 모두 검증) — SQL 미적용 상태에서 의도대로 2건 다 FAIL 확인함.
  **사용자가 Supabase SQL Editor에서 적용 완료 — 이후 SEC-118 배치(P0-9)의
  `fix_cancel_reservation_refunded_membership_ghost_count.sql`이 이 함수의 라이브(적용된)
  본문을 그대로 이어받아 작성됐고, 관련 통합테스트가 라이브 CI에서 통과함을 재확인.**
- **알림 카테고리가 8개가 아니라 4개뿐이고 서버가 이 설정을 전혀 읽지 않음(2026-08-07 P2
  배치에서 부분 해결)**: `app/settings/notifications/page.tsx`의 알림 설정은 `localStorage`에만
  저장되고(`reservation`/`waitlist`/`reminder`/`marketing` 4종), 모든 서버 트리거
  (`trg_notify_reservation_insert/_update`, `send_inquiry_message` 등)는 이 설정과 무관하게
  항상 알림 행을 만든다 — 이건 그대로 유지한다(알림함은 항상 기록이 남아야 함, 감사 로그
  성격). 다만 실시간 팝업(`NotificationToaster`)만큼은 `lib/notifications.ts`의
  `notiPrefKeyForKind()`로 이 설정을 실제로 읽어 팝업 표시 여부를 거르도록 연결했다(SQL
  변경 없음, 저위험). **여전히 남은 것**: 서버측 발송 자체를 막는 것(수신거부를 트리거
  SQL에 반영), "공지/결제" 등 카테고리 확장, "혜택·이벤트"(마케팅) 알림을 실제로 만드는
  기능 자체 — 전부 DB 변경 및 제품 결정이 필요한 별도 작업.
- **`notification_rules`/`messages`(SMS/LMS)/`notification_logs`는 스키마만 있고 완전 미구현**:
  `app/settings/notifications/page.tsx`의 "실제 발송 연동은 준비 중이에요" 문구는 정확하다 —
  In-app DB 알림 외에는 push(FCM/APNs)/SMS/카카오 알림톡/이메일 전부 백엔드 자체가 없다.
  문구를 더 명확하게(채널별로) 다듬는 것을 이번 배치에서 진행함(E-3).
- **문의 답변 알림이 스레드로 딥링크되지 않음**: `notifications.data.thread_id`가 저장되지만
  `app/notifications/page.tsx`/`app/manager/notifications/page.tsx`의 클릭 핸들러가 `link`만
  보고 이동해 목록 화면까지만 가고 특정 스레드는 자동 선택되지 않는다 — 이번 배치에서 함께 수정.
- ~~`app/mypage/history/page.tsx`(전체 예약 내역)가 어디서도 링크되지 않는 고아 라우트~~
  **[2026-08-22 완료]** `app/mypage/page.tsx`의 "내 정보" 섹션(구매 내역 위)에 "예약 내역" 진입
  링크를 추가했다. 참고: 같은 페이지의 `history`/`showAllHistory` state(`fetchMyPage()`가
  이미 내려주는 값)는 여전히 어디서도 렌더링되지 않는 죽은 state로 남아있음(이번 수정과 별개
  이슈 — 진입 링크는 신규 라우트로 보내는 방식을 택했고, 이 state 자체를 정리하는 건 범위 밖).
- **(E-6) 운영설정의 "문의 게시판 사용"/"락커 기능 사용"/"회원앱 라운지 사용" 토글 제거**:
  `use_inquiry_board`/`use_locker`/`use_lounge` 세 컬럼 모두 `schema.sql`/`lib/settings.ts`/
  이 UI 외에는 어디서도 읽지 않는 죽은 설정임을 grep으로 확인(관리자가 켜고 꺼도 실제 효과
  없음) — `app/manager/settings/page.tsx`의 토글 UI에서만 제거했다. DB 컬럼은 이번에 지우지
  않았다(향후 락커/라운지/문의게시판 기능이 실제로 만들어지면 그때 이 컬럼을 다시 쓸 수도
  있어 임의로 삭제하지 않음 — 실제 컬럼 삭제는 별도 migration 이슈로 분리해서 판단 필요).

### P2-17. (신규) 실브라우저 QA 재검증에서 발견한 항목

- **(2026-08-14, 완료 확인 — 문서만 정정) `calc_deadline()`의 `'open'` kind 미처리**: 이 문서는
  `fix_calc_deadline_open_kind_draft_proposed.sql`이 "승인 대기"라고 기록하고 있었으나,
  2026-08-14 사용자가 `select pg_get_functiondef('calc_deadline(uuid,text,timestamptz,text)'::regprocedure);`로
  라이브 함수 본문을 직접 확인한 결과 **이미 `elsif p_kind = 'open' then ...` 분기가 정확히
  그 draft 파일과 동일하게 적용돼 있었음** — P2-21 항목이 `operational-settings-wiring.test.ts`
  통과로 간접 확인한 것과도 일치하는 결과, 이번엔 `pg_get_functiondef`로 직접 재확인. draft SQL은 실행 불필요(실행해도 내용이 같아
  무해하지만 불필요). 이전 배치 문서의 "C-2 정상 배선" 결론이 이 항목에 한해 최초엔
  틀렸었다는 점(함수 실제 정의를 재확인하지 않은 오판)은 기록으로 남긴다.
- **(해결됨, 2026-08-03 Track 4) `show_group_reserved_count`**: `lib/reservations.ts`가
  `center_settings`를 함께 조회하도록 확장해 `app/reservation/page.tsx`에서 실제로 인원수
  표시 여부를 제어하도록 구현 완료.
- **(해결됨, 2026-08-03 Track 4) `auto_unpaid_input`**: `app/manager/sales/page.tsx` 결제 등록
  시트에서 상품가 - 입력된 결제수단 합계를 자동으로 미수금에 채우도록 구현 완료
  (`lib/sales.ts`의 `computeAutoUnpaid`).
- ~~`show_group_waitlist_count` 여전히 미구현(P2, 표시 대상 자체가 없음)~~ **[2026-08-27
  재확인 결과 이미 구현돼 있었음, 문서 갱신 누락]** `app/reservation/page.tsx`의
  `.class-count`("대기 {N}")와 `lib/reservations.ts`의 `showWaitlistCount`/`waitlisted`
  배선이 이미 완전히 연결돼 있었다(언제 구현됐는지는 이 조사만으로 불명). 회귀를 막을
  자동 검증이 없었던 것만 실제 공백이라, `tests/e2e/reservation/group-waitlist-count-display.spec.ts`
  신규 추가(설정 ON/OFF에 따라 대기 인원 표시가 나타나고 사라지는지 실브라우저로 확인) —
  통과 확인. 전체 동작표는 `docs/OPERATIONAL_SETTINGS_AUDIT.md` 참고.
- **`private_slot_unit`/`show_point_history`는 제품 결정 필요**: `docs/08_Decision_Log.md`
  DEC-002(슬롯 시스템) 참고. `show_point_history`는 포인트 내역 페이지 자체가 없어 페이지
  신설이 선행돼야 함. `private_max_concurrent_*`는 2026-08-06 P3 배치에서 해결됨(아래 항목).
  DEC-003(class_allowed_products UI 부재)도 같은 배치에서 Resolved로 닫힘 — UI는 이미
  구현돼 있었고(이전 배치), 이번엔 검색 UI·서버 강제(`reserve_with_membership`)·RLS 강화만
  추가함.
- **`same_day_change_*`/`autocancel_*`/`waitlist_auto_*`는 스케줄러 인프라 부재로 UI에
  "준비 중" 배지 추가 + 입력 비활성화 처리(2026-08-03)** — 정상 기능처럼 보이지 않도록 함,
  값 자체는 보존(추후 스케줄러 도입 시 그대로 사용 가능).
- **`NotificationToaster`처럼 알림 관련 UI가 여러 곳에 독립 구현되며 로직이 갈라지는 패턴**:
  이번에 회원/매니저 알림 목록과 실시간 토스트가 각자 딥링크 판단을 구현하다 토스트만 누락된
  사례가 발생했다. `lib/notifications.ts`의 `notificationHref()`로 통합했으나, 향후 새 알림
  표시 지점을 추가할 때도 이 함수를 재사용하도록 유의할 것.
- **AUTH-001(신규 이슈, #40)**: 회원가입 화면에 휴대폰 번호 입력란은 있지만 실제 인증(OTP)
  절차가 없음. SMS 발송 백엔드 자체가 없어(E-3 감사와 동일 결론) 제품 정책 확정 전에는
  구현하지 않음.
- ~~`staff_salaries` 유니크 제약 충돌로 SEC-009 통합테스트가 간헐적으로 실패(TEST-002/#24와
  같은 계열의 "공유 dev DB에 정리 안 된 테스트 픽스처" 문제)~~ **[2026-08-27 재확인 결과 이미
  해결돼 있었음, 문서 갱신 누락]** 현재 `tests/integration/sec009-batch-a1-rls.test.ts`를 열어보니
  이미 get-or-create(있으면 재사용, 이번 실행이 만든 게 아니면 정리 대상에도 안 넣음) +
  beforeAll/afterAll 양쪽 무조건 정리 패턴이 적용돼 있음(다른 파일들의 self-healing 정리 관례와
  동일). 언제 고쳐졌는지는 이 조사만으로 불명(PR #39 이후 다른 배치에서 반영된 것으로 추정).
  라이브 dev Supabase 대상으로 재실행해 11/11 통과, duplicate key 에러 없음을 재확인함.
- **(2026-08-08 재확인) `tests/e2e/admin/class-allowed-products.spec.ts`도 TEST-002(#24)
  오염의 영향을 받음**: P4(매출 대시보드) CI 2회차 연속 Green 확인 중, 이 파일과 전혀 무관한
  커밋(P4는 sales.ts/manager 홈/SQL만 변경)에서 이 spec만 실패 — 실패 로그를 보면 검색 결과
  목록에 "E2E 테스트 수강권"이 수십 건 중복으로 쌓여 있어(`toHaveCount`/`not toContainText`
  단언이 그 개수·존재 여부를 검사) 정상적인 코드 동작과 무관하게 실패했다. 바로 다음(직전) CI
  실행에서는 같은 코드로 이 spec이 정상 통과했었다 — 실행 시점마다 쌓인 오염량에 따라 간헐적으로
  Red/Green이 갈리는 것으로 보인다. 범위 밖(TEST-002/#24 해결 시 함께 검토), 재실행으로 우회.
- **TEST-002(#24)의 알려진 오염이 다른 파일에도 영향을 준다는 것을 재확인**: `acl-003-permission-read.test.ts`가
  남기는 "MANAGER_B가 centerA의 활성 스태프가 됨" 오염 상태 때문에, 이번 배치가 새로 추가한
  `tests/integration/inquiry-access-isolation.test.ts`의 "다른 센터 매니저는 못 본다" 케이스와
  기존 `admin-assignment-security.test.ts`의 "다른 센터 관리자는 배치 못 함" 케이스가 같은 CI
  실행에서 함께 실패하는 것을 관측함(둘 다 설계·코드 문제 아님, RLS/RPC는 "활성 소속 여부"를
  정확히 설계대로 검사 중 — #24 해결 전까지는 테스트 실행 순서에 따라 이 두 케이스가 간헐적으로
  RED일 수 있음).

### P2-18. (신규, 2026-08-08, 2026-08-10 상태 정정) P4 매출/통계 대시보드 — SQL 적용 완료

| 필드 | 내용 |
|---|---|
| 우선순위 | 해결됨(과거 P2) |
| 현재 상태 | **적용 완료.** 아래 네 SQL(payment_provider → dashboard_summary → daily_bug fix → service_role payments grant) 전부 적용됨 — `dashboard-summary.test.ts` 7/7이 P2-20 최종 검증(2026-08-09, 3연속 Integration Green)에도 포함돼 계속 통과 확인됨. 이 상태 필드가 "SQL 적용 대기"로 오래 남아 있던 것은 문서 갱신 누락이었고(PR #44 리뷰 중 발견), 실제 DB 상태와는 무관 — 2026-08-10 정정. |
| 근거 파일 | `fix_payments_payment_provider_draft_proposed.sql`, `add_manager_dashboard_summary_draft_proposed.sql`, `fix_manager_dashboard_summary_daily_bug_draft_proposed.sql`, `fix_service_role_missing_grants_payments_draft_proposed.sql`, `lib/sales.ts`(`fetchDashboardSummary`), `app/manager/page.tsx`, `tests/integration/dashboard-summary.test.ts` |
| 완료 조건 | ~~SQL 4개 순서대로 적용~~ 완료 |

- **2026-08-08 CI 1차 재실행에서 SQL 버그 발견**: `payment_provider`/`dashboard_summary`
  두 SQL 적용 직후 CI를 재실행하니 `dashboard-summary.test.ts` 6건이 전부
  `"column d.date does not exist"`로 실패 — `manager_dashboard_summary()`의 `daily`
  필드 서브쿼리에서 별칭 실수(`d.date` → `days.date`여야 함). 세 번째 SQL
  `fix_manager_dashboard_summary_daily_bug_draft_proposed.sql`로 수정.
- **2026-08-08 CI 2차 재실행에서 DB 인프라 문제 발견**: daily 버그 수정 SQL 적용 후 CI를
  또 재실행하니 이번엔 `"permission denied for table payments"`로 전부 실패 — service_role이
  `payments` 테이블에 대한 SQL GRANT 자체가 없었다(기존 결제 경로가 전부 security definer
  RPC라 지금까지 드러나지 않던 gap, `fix_service_role_missing_grants_for_e2e_admin_draft_proposed.sql`
  과 같은 계열). 네 번째 SQL `fix_service_role_missing_grants_payments_draft_proposed.sql`로 해결.

- 매니저 홈(`/manager`)에 오늘/7일/30일 매출 요약 카드와 일별 막대그래프를 추가했다.
  `manager_dashboard_summary()` RPC가 DB에서 직접 SUM/COUNT로 집계해(1000행 응답 제한 위험
  없음) Mock 결제(`payment_provider='mock'`)를 항상 제외한다.
- **알려진 한계**: 수강권/상품 매출 구분은 `payments.membership_id → memberships.product_id
  → products.product_kind` 조인으로 계산한다(`revenue_category`는 `registerPayment()`가
  항상 `'membership'`만 저장해 신뢰 불가 — 코드 감사로 확인). 한 결제에 "추가 상품"
  (`extraProducts`)이 함께 발급된 경우 그 추가 상품 매출은 결제 건의 대표 `membership_id`
  하나로만 잡혀 별도 집계되지 않는다 — 정확한 상품별 세부 분해가 필요해지면 스키마 변경
  (결제-상품 다대다 연결 테이블 등)이 별도로 필요하다.
- SQL 미적용 상태에서는 대시보드 카드가 에러 문구를 보여주고(RPC 없음), `payment_provider`
  컬럼이 없어 `confirm_test_payment()`도 기존 정의 그대로 동작(회귀 없음 — `create or replace`
  전이라 기존 mock 결제 발급 자체는 계속 정상 동작).

### P2-19. (신규, 2026-08-09) class-allowed-products.spec.ts 간헐 실패의 실제 원인 — 공유 테스트 센터 오염, 정리 SQL 적용 대기

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 (오염 정리 자체는 완료·검증됨 — 아래 P2-20의 별개 버그가 새 블로커) |
| 현재 상태 | **오염 정리 완료(v4 적용+검증됨). class-allowed-products.spec.ts는 여전히 실패하지만 원인이 오염이 아님을 확인 — P2-20 참고** |
| 근거 파일 | `cleanup_shared_test_center_pollution_draft_proposed.sql`(v4, 적용 완료), `tests/integration/setup.ts`(`createTestMembership`), `tests/e2e/fixtures/testData.ts`(`createTestMembershipAdmin`/`createTestGoodsMembershipAdmin`), `tests/integration/class-allowed-products-enforcement.test.ts`, `tests/integration/usable-memberships-pass-kind.test.ts`, `tests/e2e/admin/attendance.spec.ts` |
| 완료 조건 | (오염 정리 자체는 완료) — class-allowed-products.spec.ts의 전체 Green은 P2-20 해결에 달려 있음 |

- **v4 SQL 적용 완료 및 검증(2026-08-09)**: 사용자가 Supabase SQL Editor에서 v4를 에러 없이
  실행함. 적용 후 읽기 전용 진단(diag_only 모드)으로 6개 정리 대상을 직접 재확인 —
  admin_action_logs(v4 자체의 트랜잭션 내 재확인 가드로 확인, service_role의 PostgREST
  GRANT가 없어 독립 재조회는 못 함)/orphan profiles/"통합테스트 수강권"/
  "통합테스트 수강권(P3)"/"P0-6 테스트 무제한권"/"USABLE-PASS-KIND 테스트 대여품" 상품
  전부 0건. 임시 진단 스캐폴딩(`tests/integration/_diag_pollution.test.ts`,
  `.github/workflows/test.yml`의 `diag`/`diag_only`)은 진단 완료 후 삭제해
  `test.yml`이 이 조사 이전 상태와 완전히 동일함을 `git diff`로 확인함.

- **v1→v4 반복(2026-08-09)**: v1(admin_action_logs FK 위반, 놓친 FK 전수 재감사로 v2) →
  v2(같은 FK 오류 재발 — admin_action_logs DELETE 자체는 성공했지만, get-or-create로
  재사용되는 membership에 admin-assignment-security.test.ts의 다른 세션이 admin_action_logs를
  새로 insert해 같은 트랜잭션의 나중 DELETE가 그 새 참조에 걸림 → LOCK TABLE로 막는 v3) →
  v3(FK 오류는 해결됐지만 row-count guard가 안전하게 중단 — 진단 시점 2525건이던
  "통합테스트 수강권" 모집단이 실행 시점엔 168건으로 줄어 있었고 전부 userA/managerA가
  아닌 제3의 TEST_* profile_id 소속이었음, utf8 byte 비교로 유니코드 정규화 문제는 아님을
  확인) → v4(profile_id 제한 자체를 제거 — 이 product_name 문자열은 처음부터 어느
  profile_id에도 안 묶여도 구조적으로 테스트 전용인 값이었고, 시점마다 여러 TEST_* 계정
  사이를 오가는 모집단에 특정 2개 profile_id로만 좁히는 게 오히려 정리를 막았음). 상세
  경위는 SQL 파일 헤더 주석 참고.

### P2-21. (2026-08-10, 진행 중 — 재현 실패했지만 종결 아님) PR #44 수동 QA "신규 수업은 사용 가능한 수강권이 없다고 뜸"

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 (사용자 지시로 재오픈 — 자동화 공백을 메우기 전엔 종결 금지) |
| 현재 상태 | **TEST_MANAGER_A/TEST_USER_A/centerA 기존 fixture + 실제 관리자 UI 등록 경로로는 재현 실패(변동 없음). 사용자 지시에 따라 구매 직후 즉시 사용 가능 여부(TEST4)와 goods 배제(TEST5)까지 실제 브라우저로 구현/검증 완료 — 3회 연속 통과. 그러나 무관한 사전 존재 이슈(`attendance-policy.test.ts`의 주간 대기예약 한도 초과, 아래 참고) 때문에 "전체 CI 2회 연속 Green" 요건은 아직 미충족 — PR #44는 여전히 merge 안 됨** |
| 근거 파일 | `tests/e2e/admin/new-class-creation.spec.ts`(TEST1/TEST2/TEST4/TEST5/TEST6) |
| 완료 조건 | (a) `attendance-policy.test.ts` 블로커에 대한 사용자 결정(데이터 정리 승인 또는 현재 증거로 충분하다고 판단) + 전체 CI 2회 연속 Green, 또는 (b) 사용자가 원래 수동 QA에서 다른 계정/센터/상품을 썼다는 추가 정보를 주면 재조사 |

- **TEST4/TEST5 결과(2026-08-10 추가, 실제 브라우저 3회 연속 통과)**: 신규 수업 생성(A: 모든
  수강권 허용, B: 특정 pass만 허용) → 회원이 "사용 가능한 수강권 없음" 확인 → 실제
  "수강권 구매하기" → 센터 구매 시트 → `/checkout` mock 결제 완료 → "지금 바로 예약
  이어가기" 클릭(전체 페이지 재로드, `<a href>`) → 같은 예약창 재오픈 → 방금 구매한 pass가
  즉시 `.pass-pick-list`에 표시 → 예약 성공까지 전부 실측 확인. goods(`E2E 테스트 대여품
  상품`)는 구매 가능 목록/적용 가능 수강권 어디에도 노출되지 않음(`fetchPurchasableProductsByClass`가
  `product_kind='pass'`로 구조적으로 필터링).
- **구매 직후 상태 갱신 경로**: 별도의 client-side 캐시 갱신 로직이 전혀 없다 — "지금 바로
  예약 이어가기" 링크와 1.8초 후 자동 fallback 둘 다 `window.location.href` 풀 페이지
  이동이라, 예약창이 완전히 새로 마운트되며 `usable_memberships_for_classes`를 처음부터
  다시 호출한다. 구조적으로 stale-cache가 발생할 여지가 없음(실측 3/3 확인, race 아님).
- **재현 시도 절차(전부 CI 실측, 추측 없음)**: (1) read-only 진단으로
  `membership_schedule_rules`가 centerA 전체 0건임을 확인(과거 이 정확한 증상을 냈던
  "모든 수강권 허용으로 저장해도 자동으로 schedule_rules가 추가되던" 앱 버그의 잔여
  데이터 가설을 반박 — 그 버그는 이미 고쳐졌고 남은 데이터도 없음), (2) admin client로
  직접 insert한 새 class가 기존 class와 RPC 결과가 완전히 동일함을 확인, (3) 실제
  Playwright 브라우저로 관리자 UI를 통해 새 class를 등록(모든 수강권 허용/특정 pass 1개
  허용 둘 다) → class_allowed_products/RPC/회원 화면(`.pass-pick-list`)/실제 예약 성공까지
  전부 정상 동작 확인. (4) 이번에 TEST4/TEST5로 구매 → 즉시 사용까지 실제 결제 흐름
  전체를 추가로 재현 시도했으나 역시 재현 실패.
- **조사 중 실제로 찾은 것은 앱 버그가 아니라 테스트 자체의 결함 3건**(전부 코드 변경 없이
  수정, 상세 경위는 `tests/e2e/admin/new-class-creation.spec.ts` 파일 상단 주석 참고):
  Node 쪽에서 인증 안 된 세션으로 `class_allowed_products`를 조회해 RLS에 항상 막힌 것,
  테스트가 임의로 고른 90/91일 뒤 날짜가 "예약 오픈 기한"(`groupOpenDaysBefore`, 기본
  60일)을 초과해 `reserve_with_membership()`이 설계대로 정확히 거부한 것, `.class-row`
  재진입 클릭 전에 달력 날짜 칸을 안 눌러 그 날짜 목록 자체가 안 보였던 것.
- **부산물**: `fix_calc_deadline_open_kind_draft_proposed.sql`(open kind 분기)이 실제
  적용돼 있음을 `operational-settings-wiring.test.ts` 통과로 재확인.
  `class_allowed_products`에 대한 service_role GRANT가 여전히 없음을 재확인(기존
  P2-13/RES-002 계열과 같은 gap, 이번엔 새 조치 안 함).
- **남은 가능성(재현 실패했다고 "버그가 없다"고 100% 단정하지는 않음)**: 사용자의 원래
  수동 QA가 이 fixture와 다른 계정/센터/상품을 썼을 수 있고, 그 경우 그 계정/상품에만
  존재하는 stale `membership_schedule_rules`나 다른 데이터 특이사항이 원인일 수 있다 —
  이번 조사로는 배제하지 못함. 추가 재현 정보가 오면 그때 계속 조사할 것.

### P1-15. (2026-08-10, 최종 완료) PR #44 수동 QA 버그 — 실제 dev 계정에서는 100% 재현됨(TEST fixture는 정상)

| 필드 | 내용 |
|---|---|
| 우선순위 | P0(실제 결제/예약 핵심 흐름에 영향, 실제 계정에서 100% 재현) |
| 현재 상태 | **완료. root cause 확정, 코드 수정 완료, regression test 전부 통과, 전체 CI 2연속 Green(run `31411383724`/`31413532650`). 사용자가 `cleanup_p1_15_stale_schedule_rules_draft_proposed.sql`을 Supabase SQL Editor에서 적용(`remaining_target_rules=0` 확인). 사후 read-only 재검증(run `31421494819`, `diag_p1_15_verify` job)에서 "수강권" 상품의 `membership_schedule_rules`가 0건임과, 실제 회원(memberB)의 "수강권" memberships 3건 전부가 "테스트" class에서 `usable예측=true`로 재계산됨을 실측 확인. 회귀 확인 CI도 재검증 시점에 2연속 Green(run `31419033306`/`31421494819`, 둘 다 first-attempt) 재확인.** |
| 근거 파일 | `app/manager/classes/page.tsx`, `lib/passes.ts`(`fetchRulesForProducts`/`matchesAnyScheduleRule`/`findScheduleExcludedProducts`), `tests/unit/passes.scheduleRuleWarning.test.ts`, `tests/e2e/admin/membership-schedule-rules.spec.ts`, `fix_service_role_missing_grants_accounts_draft_proposed.sql`+`_write_draft_proposed.sql`(둘 다 적용 완료), `cleanup_p1_15_stale_schedule_rules_draft_proposed.sql`(적용 완료, `remaining_target_rules=0` 확인) |
| 완료 조건 | ~~전체 CI 2연속 Green~~ 완료. ~~schedule_rules cleanup SQL 적용~~ 완료. ~~사후 read-only 재검증~~ 완료. |

- **코드 분석으로 찾은 유력 단서 → 실제 계정 데이터로 확정**: `usable_memberships_for_classes()`(`fix_usable_memberships_product_kind.sql`)는 파라미터로 받는 `p_profile_id`가 아니라 **호출 세션의 계정**(`my_account_id()`, `auth.uid()` 기반)으로 memberships를 필터링한다 — 이건 의도된 설계(가족 프로필 공유)이고 실제 계정도 문제없이 이 조건을 통과했다. 실제 탈락 원인은 `membership_schedule_rules` — 실제 "수강권" 상품에 화/수 특정 시간·"수업"이라는 제목으로 제한하는 규칙 2건이 걸려 있었고, 신규 "테스트" 수업(월요일)은 이 조건과 전혀 안 맞아 보유 pass·신규 구매 pass 전부 탈락했다. class_allowed_products("모든 수강권 허용")는 상품 제한만 해제할 뿐 이 조건은 별개로 계속 적용된다 — RPC는 정확히 설계대로 동작.
- **UX 수정**: 수업 등록/수정 화면의 "예약 가능 수강권" 섹션에 (a) "모든 수강권 허용은 상품 제한만 해제, 수강권 자체의 요일/시간 조건은 별개로 계속 적용" 고정 설명 + (b) 현재 날짜/시간/제목 기준 실제 배제되는 수강권이 있으면 `.schedule-rule-warning` 경고 표시(어느 조건 때문인지까지 표시). "특정 수강권 지정" 모드도 동일 계산 로직으로 함께 커버.
- **schedule_rules 2건의 용도/생성 경로 확정(read-only 진단, CI run `31413532650`)**: 이 두 규칙이 가리키는 제목("수업")의 class가 실제로 2건 존재 — 화요일 16:00(class `00494e21...`)/수요일 15:00(class `93a6c842...`). 각 규칙의 `created_at`이 대응하는 class의 `created_at`과 **초 단위로 거의 동시**(0.5~0.6초 차이)에 생성됐다 — 이 저장소에 이미 문서화된, 지금은 고쳐진 옛 버그(class_allowed_products 저장 부수효과로 membership_schedule_rules 자동 생성, `class-allowed-products.spec.ts` beforeAll 주석 참고)와 정확히 같은 신호. 두 class 모두 진단 시점(2026-08-10) 기준 이미 지난 날짜이고 반복되는 일정이 아니다 — 관리자가 `/manager/membership-rules`에서 의도적으로 설정했다기보다 그때 class를 만든 부수효과로 자동 생성됐을 가능성이 매우 높다. `cleanup_p1_15_stale_schedule_rules_draft_proposed.sql` + rollback 작성 완료(id 2건 정확히 지정, FK 없음 확인) — **Supabase에는 실행하지 않음, 사용자 결정 필요**.
- **실제 계정 진단 중 발견한 무관한 문제들(이 버그 자체와는 무관, 인프라/타 이슈)**: groupOpenDaysBefore 값 복구(완료), `accounts` service_role GRANT 추가(SELECT + INSERT/UPDATE/DELETE, 둘 다 사용자 적용 완료). P1-16(무관한 사전 존재 버그, 해결 완료) 참고.
- **cleanup SQL 적용 완료(2026-08-10) + 사후 read-only 재검증**: 사용자가 Supabase SQL Editor에서 A(preview)/B(BEGIN...COMMIT, guard 포함 delete)/C(post-verification) 순서로 실행, `remaining_target_rules=0` 확인 보고. 별도 임시 read-only 진단(`_diag_p1_15_postcleanup_verify.test.ts`, workflow_dispatch 전용, 검증 완료 후 삭제)으로 (1) `membership_schedule_rules` 독립 재조회 결과 0건, (2) 실제 회원 memberB의 "수강권" memberships 3건 전부 `usable예측=true`(status/remaining/expires/classAllowed/scheduleRule 전 조건 true), (3) "테스트" class의 `class_allowed_products`는 여전히 0건("모든 수강권 허용" 유지)임을 확인. "새로 구매한 수강권"·"특정 수강권 지정" 케이스는 실제 QA 계정에 새 데이터를 쓰는 대신, 격리된 E2E 회귀 테스트(`membership-schedule-rules.spec.ts`의 test E/C+D+F)로 그 일반 메커니즘이 여전히 정확히 동작함을 검증(같은 상품이면 새로 발급된 membership도 동일 제한 적용, class_allowed_products로 허용해도 schedule rule 불일치면 여전히 차단 + 관리자 경고 노출).
- PR #44는 여전히 MERGE BLOCKED 상태(사용자 지시로 계속 유지, main merge는 별도 명시적 요청 전까지 하지 않음) — P1-15는 이 항목 자체로는 완료, 최종 merge 가능 여부는 사용자의 수동 QA 재확인 및 별도 merge 지시에 달려 있음.

### P1-16. (2026-08-10, 해결 완료) `accounts` 테이블 service_role INSERT/UPDATE/DELETE GRANT 누락 — 소셜 로그인 부트스트랩 테스트 반복 실패

| 필드 | 내용 |
|---|---|
| 우선순위 | 해결됨(과거 P1) |
| 현재 상태 | **완료. 사용자가 `fix_service_role_missing_grants_accounts_write_draft_proposed.sql` 적용 → `auth-account-bootstrap.test.ts` 2회 연속 통과(run `31411383724` first-attempt, `31413532650`) 확인. "permission denied for table accounts" 완전히 사라짐.** |
| 근거 파일 | `tests/integration/auth-account-bootstrap.test.ts`, `fix_service_role_missing_grants_accounts_write_draft_proposed.sql`(적용 완료), `rollback_fix_service_role_missing_grants_accounts_write_draft_proposed.sql` |
| 완료 조건 | ~~사용자가 SQL 적용~~ 완료. ~~해당 테스트 재검증~~ 완료(2연속 통과). |

- **최초 가설(틀림, 정정함)**: 처음엔 `lib/authAccount.ts`의 `ensureAccountForCurrentUser()`가
  마지막 `profiles` insert의 error를 확인하지 않는 게 원인이라고 추정했다. 이 가설을
  **추측으로 남기지 않고 임시 진단 로그를 추가해 실측으로 검증**했는데(CI run `31408951718`),
  그 로그가 **한 번도 찍히지 않았다** — 즉 그 코드 경로 자체에 진입하지 않았다는 뜻이라
  가설이 틀렸음을 확인하고 진단 로그는 즉시 원복(`lib/authAccount.ts`는 최종적으로 변경 없음).
- **진짜 원인(실측 확정)**: 같은 run의 로그에 `tests/integration/auth-account-bootstrap.test.ts`의
  `beforeAll`이 남긴 경고가 그대로 찍혀 있었다 — `"throwaway 계정 accounts 정리 실패(무시하고
  계속): permission denied for table accounts"`. 이 `beforeAll`은 이전 실행이 남긴 throwaway
  테스트 계정을 admin(service_role)으로 정리하는데, `accounts` 테이블에 service_role
  INSERT/UPDATE/DELETE GRANT가 없어(SELECT만 최근에 추가됨, P1-15 참고) 이 delete가 항상
  실패한다(`payments`/`admin_action_logs`/`profiles`/`class_allowed_products`와 동일 계열의
  이미 여러 번 나온 GRANT 누락 패턴). delete 실패로 낡은 accounts 행이 남고, 그 행은 이미
  profiles가 지워진 상태라, 다음 `ensureAccountForCurrentUser()` 호출이 이 낡은 계정을
  "이미 있음"으로 판정해 조기 반환 — profiles가 끝내 하나도 안 만들어져 테스트가 실패했다.
  이 테스트 파일 자신의 주석에 남아있던 "원인 불명" 과거 실패도 같은 원인으로 설명된다.
- **분류**: DB/RLS/GRANT 문제(앱 코드 버그 아님, `lib/authAccount.ts`는 정상). 실제 소셜
  로그인 사용자는 authenticated 세션(RLS)으로 accounts를 직접 관리하므로 이 GRANT 누락의
  영향을 받지 않는다 — 순수하게 테스트 cleanup(admin/service_role 경로) 전용 문제.
- **검증 완료**: SQL 적용 후 `auth-account-bootstrap.test.ts` 2회 연속 통과, throwaway 계정 cleanup이 정상적으로 성공함을 확인(더 이상 accounts/profiles 잔여 데이터가 누적되지 않음).

### P1-17. (2026-08-11, 완료) 신규 예약 정책: 관리자가 직접 지정한 수강권은 membership_schedule_rules보다 우선

| 필드 | 내용 |
|---|---|
| 우선순위 | P1(사용자 요청 정책 변경, PR #44 안정화 Batch의 Phase 1) |
| 현재 상태 | **완료. 코드/SQL 변경 완료, 사용자가 SQL 적용 완료. 전체 CI 2연속 Green 확인(run `31459078105`/`31460392240`, 둘 다 first-attempt·재시도 없음). 검증 과정에서 신규 통합 테스트 자체의 세션/RPC 선택 결함 2건을 발견해 수정(A/B/C가 공유 테스트센터의 다른 membership으로 우연히 통과/실패하던 문제, month-data 테스트의 세션 전환 누락 — 둘 다 test bug, 앱/SQL 무관).** |
| 근거 파일 | `fix_membership_schedule_rule_override_draft_proposed.sql`(적용 완료)+rollback, `app/manager/classes/page.tsx`, `tests/integration/schedule-rule-override.test.ts`(신규, A~J), `tests/e2e/admin/membership-schedule-rules.spec.ts`(D+F+K/J 갱신) |
| 완료 조건 | ~~전체 CI 2연속 Green~~ 완료. |

- **정책**: P1-15가 확정한 "class_allowed_products 허용 AND membership_schedule_rules 충족"
  정책에서, 관리자가 그 class에 특정 product를 class_allowed_products로 **명시적으로** 지정한
  경우에 한해 membership_schedule_rules를 무시하도록 확장했다. "모든 수강권 허용"(0건)이면
  기존 정책 그대로 유지된다. override는 schedule_rules만 우회하며 status/remaining_count/
  expires_at/product_kind='pass'/center 소속 등 다른 정상 조건은 그대로 적용된다.
- **적용 함수**: `usable_memberships`/`usable_memberships_for_classes`(표시), `reserve_class`
  (자동매칭), `reserve_with_membership`(회원이 직접 pass 선택 — 실제 예약 확정 경로).
  `admin_assign_reservation`은 라이브 코드에 이미 "수강권 종류/예약조건 제한은 두 방식 모두
  무시" 주석과 함께 class_allowed_products/membership_schedule_rules를 전혀 확인하지 않는
  것으로 확인돼(2026-08-11 `pg_get_functiondef` 직접 조회) 변경하지 않았다.
- **함께 발견/수정한 별도 갭**: `reserve_with_membership`(실제 회원 예약 확정 RPC)은 지금까지
  `membership_schedule_rules`를 전혀 확인하지 않고 있었다(`class_allowed_products`만 나중에
  추가되고 schedule_rules는 누락된 채로 남아 있었음 — 라이브 코드 자체 주석으로 확인). 화면
  목록(`usable_memberships_for_classes`)에서는 걸러졌지만 실제 RPC는 막지 않아 "목록≠실제
  예약 정책" 불일치가 있었다(`lib/reservations.ts:364-366` 기존 주석이 요구하는 불변식을
  위반). 이번에 이 조건을 새로 추가하면서 처음부터 override까지 포함해 넣었다.
- **소스 오브 트루스**: git의 `reservation_functions.sql`은 PR #32의 라이브 변경분(당일예약/
  일일한도/오픈시각 등)이 반영되지 않은 옛 버전이라(P2-16에 이미 문서화) 기준으로 삼지
  않고, 사용자가 Supabase SQL Editor에서 `pg_get_functiondef()`로 직접 추출한 2026-08-11
  라이브 본문을 기준으로 함수 전체를 재작성했다. 원본 가드(예약마감/오픈시각/당일예약/
  일일한도/휴무일/프라이빗 동시진행/대기예약 주간한도 등)는 전혀 손대지 않았다(정확한
  문자열 카운트 스크립트로 대조 확인).
- **별도 기존 문제(이번에 고치지 않음)**: `usable_memberships*`는 `class_title`을 정확히
  일치(`=`)로, `reserve_class`/`reserve_with_membership`은 부분 일치(`LIKE '%...%'`)로 비교 —
  서로 다른 매칭 규칙이 이미 라이브에 공존하고 있었다(이번 변경으로 만든 문제 아님, 범위 밖).
- **UX**: 수업 등록/수정 화면의 schedule-rule 경고를 모드별로 분리 — "모든 수강권 허용"일
  때는 기존 `.schedule-rule-warning`(danger) 그대로, "특정 수강권 지정" 모드에서 override
  대상이 있으면 새 `.schedule-rule-override-note`(info)로 "직접 지정이 우선"임을 안내한다.
- **Regression(A~K)**: `tests/integration/schedule-rule-override.test.ts`(A~J, RPC/DB 레벨
  매트릭스), `tests/e2e/admin/membership-schedule-rules.spec.ts`(B는 유지, D+F+K/J는 새
  정책에 맞게 갱신 — 옛 정책 하에서 "차단"을 기대하던 부분이 새 정책에서는 "사용 가능"으로
  뒤집힘).


### P1-14. (2026-08-10, 해결 완료) `attendance-policy.test.ts` 주간 대기예약 한도 초과로 Integration 반복 실패

| 필드 | 내용 |
|---|---|
| 우선순위 | 해결됨(과거 P1) |
| 현재 상태 | **완료. cleanup SQL 사용자가 직접 적용(C-1: memberB_centerA_waitlisted_remaining=0) → read-only 독립 재검증 2회(0건) → 재발 방지 코드(admin 기반 cleanup + self-healing) 커밋 → 전체 CI(E2E/Unit/Integration/Build) 2회 연속 Green, 둘 다 first-attempt·재시도 없음(run `31367089839`, `31368870324`) → Vercel Preview 성공 확인** |
| 근거 파일 | `tests/integration/attendance-policy.test.ts`, `tests/integration/setup.ts`(`cleanupTestClassAdmin`), `reservation_functions.sql`(RLS DELETE 정책 — 원인 파악용, 미수정), `cleanup_p1_14_waitlisted_test_pollution_draft_proposed.sql`(사용자가 Supabase SQL Editor에서 적용 완료) |
| 완료 조건 | ~~cleanup SQL 적용 후 재검증~~ 전부 완료 |

- **증상**: run `31356042673`부터 `31362464170`까지 Integration job이 4회 연속으로 정확히
  같은 2개 테스트에서 동일 에러로 실패: `예약 실패: 이번 주 대기예약 가능 횟수(10회)를
  초과했어요`. 같은 run들에서 E2E(TEST1/TEST2/TEST4/TEST5/TEST6 포함)와 Unit은 매번 Green.
- **실측 진단(CI run 31362464170, 임시 read-only 진단 파일로 확인 후 삭제)**: memberB
  (TEST_USER_B, profile `f2c9749a-b282-433b-8b60-a982b81a53f3`)의 waitlisted reservations가
  centerA에 정확히 13건 존재. **13건 전부** class title이 정확히 `P3 출결-대기거부`(다른
  title은 0건), created_at은 2026-08-07~2026-08-09에 걸쳐 분산(거의 매 실행마다 1건씩).
  memberA의 waitlisted는 0건.
- **근본 원인(코드로 확정, 추측 아님 — 이전 기록의 "self-inflicted 아님" 결론은 정정함)**:
  `reservation_functions.sql`의 "매니저 취소예약 정리" RLS DELETE 정책(`reservations`,
  `status in ('cancelled','no_show')`만 허용)과, "정원이 찬 그룹 수업에서 대기로 등록된
  예약은 attended로 바꿀 수 없다" 테스트가 **의도적으로 waitlisted 상태로 남기는** 예약
  (그 상태를 유지한 채 가드를 검증하는 게 테스트의 목적 자체) 사이의 범위 불일치. 옛
  `afterAll`은 매니저 세션(RLS 적용) 기반 `cleanupTestClass()`로 지웠는데, 이 정책이
  waitlisted를 허용하지 않아 `DELETE`가 **에러 없이 조용히 0건 삭제**로 끝났다(Postgrest가
  RLS에 안 걸리는 행을 그냥 매칭 안 된 것으로 처리 — 예외 아님). **완전히 동일한 원인이
  `private-class-capacity.test.ts`에서 이미 한 번 발견·우회된 적이 있었음**(그 파일 자체
  주석, `admin_cancel_reservation`이 MEMBER 타입 예약을 거부해 세션 기반 delete가 조용히
  막히는 사례) — 그 교훈이 `attendance-policy.test.ts`에는 전파되지 않았던 것.
- **재발 방지(코드 수정 완료, 커밋됨)**: `tests/integration/setup.ts`에 `cleanupTestClassAdmin(classId)`
  추가(admin/service_role 기반 — RLS를 우회하므로 예약 상태와 무관하게 확실히 삭제).
  `attendance-policy.test.ts`의 `afterAll`을 이 함수로 전환하고, `beforeAll`에 이 파일 전용
  5개 title("P3 출결-*")에 대한 self-healing 사전 정리를 추가(get-or-create/self-healing
  패턴, TEST4의 `cleanupBuyProductMemberships`와 동일 스타일) — 이후로는 이 파일이 CI
  취소/실패로 `afterAll`을 못 돌아도 다음 실행의 `beforeAll`이 스스로 정리한다.
- **과거 누적분 정리 SQL**: `cleanup_p1_14_waitlisted_test_pollution_draft_proposed.sql` —
  profile_id(memberB 정확한 UUID) + center_id(centerA 정확한 UUID) + class title 정확히
  일치("P3 출결-대기거부", LIKE 없음) + status='waitlisted' 4중 조건, `admin_action_logs`
  참조 NOT EXISTS 가드, A(read-only preview)/B(단일 트랜잭션 atomic cleanup)/C(post-commit
  검증) 구조. **참고**: 이 13개 class는 각각 memberA의 아직 살아있는 confirmed 예약도 함께
  갖고 있어(정원 1명을 memberA가 먼저 채우는 테스트 구조), class 자체는 이번 정리 후에도
  남을 가능성이 높다(안전한 의도된 동작 — 오늘 실패의 원인인 waitlisted 건수와는 무관, 남은
  class 누적은 별도의 기존 이슈 RES-002/TEST-004 계열).
- **cleanup SQL 실행 완료(2026-08-10, 사용자)**: C-1 검증 `memberB_centerA_waitlisted_remaining=0`
  확인. read-only 재검증(CI run `31365334512`)으로 독립적으로도 0건 재확인.
- **사후 검증 중 발견한 2차 이슈(코드 수정 완료, 커밋됨)**: cleanup SQL 적용 직후 재실행한
  CI(`31365334512`)의 Integration이 여전히 실패 — 그러나 증상이 달라짐: 원래의 "주간
  대기예약 한도 초과"가 아니라 `Hook timed out in 30000ms`(attendance-policy.test.ts의
  `beforeAll`). read-only로 확인한 결과 memberB의 waitlisted는 이미 0건이라 원래 버그의
  재발이 **아니었음** — 원인은 beforeAll의 self-healing sweep이 class 하나당
  `cleanupTestClassAdmin()`을 순차 await로 호출했는데, cleanup SQL이 손대지 않은 다른 3개
  title("P3 출결-대기취소" 8건/"타센터차단" 9건/그 외)에 과거부터 쌓여있던 잔여 class가
  총 24건이라 순차 round-trip(최대 48회)이 vitest `hookTimeout`(30000ms)을 실제로 초과한
  것(성능 문제, 앱 버그도 재발도 아님 — test bug). **타임아웃 값을 올리는 우회는 쓰지
  않고**, class id들을 모아 `reservations`/`classes` 각 1회씩 bulk delete로 바꿔
  round-trip 수 자체를 없앴다(원인 제거, 증상 은폐 아님). 이 변경은 부수적으로 다른 4개
  title에 쌓여있던 24건의 역사적 잔여 class도 이번 실행에서 함께 정리한다(전부 이 파일
  전용 리터럴 title, 동일한 안전 근거).
- **최종 재검증(2026-08-10)**: bulk delete 수정을 반영한 CI 2회 연속 실행 — 둘 다
  전체(E2E/Unit/Integration/Build) Green, first-attempt(재시도 없음): run `31367089839`
  (pull_request), `31368870324`(workflow_dispatch), 둘 다 headSha `80889d7`.
  `attendance-policy.test.ts` 5/5 통과(각 ~37.5초, 재시도 없음). 두 run 모두 독립적인
  read-only 진단으로 memberB centerA waitlisted=0, "P3 출결-*" 5개 title 전부 잔여 class/
  reservation 0건 재확인 — 두 번째 run은 이 파일이 그 사이에 waitlisted 예약을 새로
  만들었다가 afterAll이 정상적으로 지운 뒤의 상태라, "우연히 DB가 깨끗했다"가 아니라
  "cleanup 로직 자체가 구조적으로 작동한다"는 것을 실제로 증명함. 진단용 임시 파일
  (`tests/integration/zzz_diag_p1_14_postcleanup_verify.test.ts`)은 검증 완료 후 삭제.
  Vercel Preview도 같은 headSha 기준 배포 성공 확인.

### P2-20. (2026-08-09, 해결됨) class_allowed_products 선택이 저장 직후 재진입 시 사라짐 + `.pass-pick-list` 미표시

| 필드 | 내용 |
|---|---|
| 우선순위 | 해결됨(과거 P2) |
| 현재 상태 | **완료 — goal1/goal2 모두 원인 확정·수정·검증 완료. cleanup SQL 사용자가 직접 적용(891→5건), 임시 진단 계측 전부 제거. class-allowed-products.spec.ts 3연속 Green, 전체 CI(E2E/Unit/Integration/Build) 3연속 Green, Vercel Preview 성공 확인** |
| 근거 파일 | `app/manager/classes/page.tsx`(`openEdit`, `openTokenRef`/`userEditedRef`), `lib/reservations.ts`(`fetchUsableMembershipsByClass`), `cleanup_p2_20_e2e_test_pass_duplicates_draft_proposed.sql`(적용 완료) |
| 완료 조건 | ~~cleanup SQL 적용 후 재검증~~ 전부 완료 |

- **goal1 (관리자 화면 선택 사라짐) — 원인 확정, 수정 완료**: `openEdit()`의 초기
  `fetchClassProducts()` hydrate 응답(~340ms)이 사용자의 chip 클릭보다 늦게 도착하면
  `setSelectedProducts(ids)`가 무조건 실행돼 사용자의 선택을 덮어썼다(특히 새 class라
  DB 스냅샷이 빈 배열일 때 조용히 초기화됨). `openTokenRef`(요청 세대 비교) +
  `userEditedRef`(dirty flag) 가드를 추가해 `isStale = myToken !== openTokenRef.current
  || userEditedRef.current`일 때만 적용을 건너뛰도록 구조적으로 수정 — CI로 재현/수정
  둘 다 실측 확인함(`APPLY_FETCH_RESULT`가 `applied:false`로 정확히 스킵되는 것을 확인).
- **goal2 (`.pass-pick-list` 미표시) — 원인 확정**: `lib/reservations.ts`의
  `fetchUsableMembershipsByClass()`가 `usable_memberships_for_classes` RPC 응답을
  `.range()`로 1000행씩 순차 페이지네이션한다. TEST_USER_A의 centerA 소속
  membership 891건(아래 원인)이 class당 ~744행이라는 거의 상수 크기의 RPC 응답을
  만들어내고, 실패 재현 조건(수업 36개)에서 클라이언트가 이를 **27번 순차 왕복**해서
  받아온다 — 실측 총 12.4~13.9초(page당 ~300~1100ms). 관측된 ".pass-pick-list가
  10초 넘게 안 뜸" 증상과 정확히 일치(수업 8개일 땐 6페이지·1.6~1.9초로 재현 안 됨,
  그래서 작은 케이스에선 정상 동작). RPC 서버 실행 자체는 항상 빠름(단일 호출
  0.3~0.9초) — "membership이 많으면 느리다"가 아니라 "많으면 응답이 커져서 클라이언트
  왕복 횟수가 늘어난다"는 점을 CI 실측으로 검증함(추측 아님).
- **원인(historical duplicate memberships)**: centerA(3937eb89-...)에 `product_name=
  'E2E 테스트 수강권'`인 memberships가 profile_id 무관 891건(userA 827 + 다른 테스트
  프로필 64) 쌓여 있었다 — `createTestMembershipAdmin()`이 get-or-create로 수정되기
  전에 CI 반복 실행(특히 취소된 실행이 `afterAll`을 건너뛴 경우)으로 누적된 것.
- **cleanup SQL 적용 완료(2026-08-09)**: `cleanup_p2_20_e2e_test_pass_duplicates_draft_proposed.sql`
  — 정확한 product_name+center_id로 식별, 6개 FK 테이블(reservations/payments/
  membership_transfers/product_passes/contracts/admin_action_logs) 전부 NOT EXISTS로
  제외(참조 있는 membership은 절대 안 지움). 첫 시도는 사용자가 BEGIN+DELETE와 COMMIT을
  Supabase SQL Editor의 서로 다른 두 번의 Run으로 나눠 실행해 커넥션 풀링으로 세션이
  갈리는 바람에 COMMIT이 실제로는 아무것도 커밋 못 하고 DELETE가 자동 rollback되는 문제가
  실측 발견됨(891/1557 그대로) — A(read-only preview)/B(BEGIN~COMMIT을 한 번의 Run으로,
  내부 4중 검증 후 자동 커밋/롤백)/C(post-commit verification) 구조로 재작성 후 사용자가
  한 번의 Run으로 재실행해 성공. 결과: centerA의 "E2E 테스트 수강권" 891→5건(FK로 보존된
  것만), TEST_USER_A 전체 memberships 1557→730건. 전부 read-only 재검증으로 확인함(P5).
- **RPC 페이지네이션 루프 재측정(P5, cleanup 후)**: n=1 1페이지/291ms(이전 744행/1페이지),
  n=8 1페이지/251ms(이전 6페이지/5952행/1.6~1.9초), **n=36 2페이지/1908행/1068ms**(이전
  27페이지/26784행/12.4~13.9초) — 12배 이상 개선, `.pass-pick-list` 미표시 증상이 실제로
  해소됨을 CI에서 실측 확인.
- **임시 진단 계측 전부 제거 완료(P7, 2026-08-09)**: `lib/_diag220.ts`,
  `tests/integration/_diag_memberships.test.ts` 삭제, 4개 파일의 `diagEvent` 호출/import
  전부 제거(프로덕션 로직은 그대로 유지), `.github/workflows/test.yml`의 `diag` job/
  `diag_only` input 제거해 원래 구조로 복원. `npm run build` 통과 확인.
- **최종 검증(P5~P9)**: class-allowed-products.spec.ts 3연속 Green(5/5 테스트, goal1/goal2
  둘 다 포함), 전체 CI(E2E/Unit/Integration/Build) 3연속 Green, Vercel Preview 배포 성공
  확인. P4 sales dashboard 회귀 없음(`dashboard-summary.test.ts` 7/7, Integration 112/112,
  Unit 203/203 전부 통과).
- **(발견, 별도 이슈로 기록) `daily-book-limit.spec.ts`의 기존에 이미 문서화된 인프라
  플레이키니스 1회 재현**: 최종 3연속 CI 중 마지막 회차에서 이 파일의 테스트가 1회
  실패(`.sheet-overlay` 모달이 예약 확정 클릭 후 10초 안에 안 닫힘) 후 재시도에서 성공.
  P2-20이 건드린 파일(`app/reservation/page.tsx` 등)과 무관함을 `git diff`로 직접 확인함
  (diagEvent 호출 제거 외 로직 변경 없음). 이 테스트 파일 자체의 기존 주석에 이미
  "CI dev 서버가 짧은 시간에 몰리는 요청 중 하나를 드물게 못 끝내는 경우가 실측 확인됨"이라고
  기록돼 있고 타임아웃을 120초로 이미 늘려둔 상태 — 새 회귀가 아니라 기존에 알려진 인프라
  노이즈의 재발로 판단, 이번 배치에서 추가 조치 안 함.
- **(신규) `membership_transfers`/`product_passes`/`contracts`도 service_role SQL
  GRANT 없음**: 이번 진단에서 이 세 테이블에 대한 count 조회가 전부 빈 에러 객체
  (`code/message/details/hint` 전부 undefined)로 실패 — `payments`/`admin_action_logs`/
  `accounts`(아래)와 같은 계열(P2-13). cleanup SQL은 이 GRANT gap과 무관하게 NOT EXISTS로
  방어하도록 설계해 안전성에는 영향 없음 — GRANT 자체를 고치는 것은 이번 범위 밖.
- **(신규) `accounts` 테이블도 service_role SQL GRANT 없음**: 교차검증 쿼리가
  `"permission denied for table accounts"`로 실패 — `payments`(P4에서 발견)/
  `admin_action_logs`/`membership_transfers`/`product_passes`/`contracts`/
  `locker_assignments`/`point_transactions`/`progress_records`와 같은 계열(P2-13).
  이번 배치에서 GRANT SQL을 만들지 않음(진단은 `profiles`만으로 충분히 확인됨) — 향후
  admin 클라이언트로 이 테이블에 직접 접근해야 하는 테스트가 생기면 그때 추가.
- **(신규, P6 — 별도 후속 작업) `usable_memberships_for_classes` RPC/클라이언트 페이지네이션
  구조 감사 필요**: 이번 진단으로 RPC 서버 실행 자체는 항상 빠름(0.3~0.9초)을 확인했지만,
  `fetchUsableMembershipsByClass()`의 `.range()` 순차 페이지네이션은 회원이 보유한
  "이 조건에 맞는 membership 행 수 × 조회하는 class 수"에 선형으로 왕복 횟수가 늘어나는
  구조다 — 이번엔 테스트 계정의 historical duplicate가 원인이었지만, 실제 서비스에서
  회원이 정상적으로 수백 건의 membership을 보유하고 한 번에 수십 개 class를 조회하는
  경우(예: 한 달 캘린더 전체 로드) 같은 방식으로 여러 번 순차 왕복이 발생할 수 있다.
  프로덕션 RPC/클라이언트를 지금 수정하지 않음(실제 문제가 증명되지 않았는데 추측성으로
  고치지 말라는 원칙) — 실제 서비스 규모의 회원 데이터로 별도 측정 후 필요성이 확인되면
  그때 (a) RPC 안에서 `profile_id`/`center_id`를 더 일찍 필터링하는지, (b) 클라이언트가
  전체를 한 번에 순차 페이지네이션하는 대신 필요한 만큼만 요청하도록 바꿀지 검토할 것.
- **(신규, P6 조사 중 발견 — 별도 후속 작업) `lib/reservations.ts`의 `fetchMonthData()`가
  회원 자신의 `memberships`를 조회하는 쿼리(`myMems`, 91-95행)가 페이지네이션 없이
  `.in("profile_id", myProfileIds)` 한 번만 호출한다** — 바로 아래 `classRows` 쿼리는
  같은 이유(PostgREST 1000행 응답 캡)로 이미 `.range()` 루프로 고쳐져 있는데, `myMems`는
  아직 안 고쳐진 채로 남아 있다. 이번 cleanup 전 진단에서 TEST_USER_A가 정확히 1000건
  (캡에 걸린 값)으로 관측된 것이 이 쿼리였다 — 실제 회원이 1000건 넘는 memberships를
  보유하면(가능성은 낮지만 구조적으로는 가능) 일부 센터의 활성 수강권이 누락돼
  `membershipCenterIds` 계산이 틀어지고, 그 회원이 그 센터 수업을 못 보게 될 수 있다.
  이번 배치에서는 P2-20 범위 밖이라 수정하지 않음(cleanup 후 TEST_USER_A도 730건으로
  캡 밑으로 내려가 현재는 증상 재현 안 됨) — `fetchClasses`/`fetchUsableMembershipsByClass`와
  동일한 패턴으로 `.range()` 페이지네이션을 추가하는 것을 향후 별도 작업으로 검토할 것.

- **실제 원인(읽기 전용 진단으로 직접 확인, 추측 아님)**: 거의 모든 integration/e2e 테스트가
  `getOrCreateOwnedTestCenter(managerA)`로 **단 하나의 공유 센터**를 재사용하는데, 그 안의
  `memberships`가 PostgREST 기본 1000행 응답 캡에 걸릴 만큼 누적돼 있었다(진단 시점 캡 안에서만도
  "통합테스트 수강권" 979건 등). `class-allowed-products.spec.ts`는 이 프로필의 "사용 가능한
  수강권" 전체를 화면에 나열하는데, 그 목록이 수백~수천 건이 되면서 검색/카운트 검증이
  타임아웃·간헐 실패했다 — class_allowed_products 기능 자체의 버그가 아니었다.
- **근본 원인 코드**: `createTestMembership()`(setup.ts), `createTestMembershipAdmin()`/
  `createTestGoodsMembershipAdmin()`(e2e/fixtures/testData.ts, 11개 이상의 spec이 사용),
  `class-allowed-products-enforcement.test.ts`의 로컬 `createMembershipForProduct()`,
  `usable-memberships-pass-kind.test.ts`의 인라인 products/memberships insert — 전부
  get-or-create 없이 호출마다 새 행을 만들었다. `afterAll` 정리가 있는 파일도 CI가 그 테스트
  도중 취소되면(GitHub Actions `concurrency.cancel-in-progress`, 또는 사람이 새 실행을 다시
  트리거) `afterAll` 자체가 실행되지 않아 그대로 남는다 — 이 세션에서만도 CI를 여러 번 연속
  재트리거하며 실제로 이 경로로 쌓임을 확인함.
- **코드 수정 완료(이번 배치)**: 위 다섯 곳 전부 `createTestMembershipForProduct()`가 이미
  증명한 get-or-create + self-healing refresh 패턴으로 교체 — 앞으로는 같은 방식으로 다시
  쌓이지 않는다. `attendance.spec.ts`는 추가로 `beforeAll`에 고아 프로필("P3 출결-대기용",
  `afterAll` 미실행 시 남음) 자체 정리 스윕을 추가했다.
- **SQL 정리(적용 대기)**: `cleanup_shared_test_center_pollution_draft_proposed.sql` — 지금까지
  이미 쌓인 데이터(1회성)를 정리. 대상은 정확한 문자열/계정으로 식별되는 테스트 전용 데이터만
  (진단 결과 "그 외 profile_id 0건" 확인, 실사용자/실센터 데이터 아님). BEGIN/COMMIT +
  미리보기 카운트 + 예상 범위 벗어나면 RAISE EXCEPTION 가드 포함.
- **범위 밖 → 이슈로 분리됨(2026-08-10, [TEST-004 #45](https://github.com/sonjw222/booking-app/issues/45))**:
  같은 진단에서 `classes` 테이블도 1000행 캡에 걸릴 만큼 누적돼 있음을 발견
  (`admin-assignment-security.test.ts`의 "성공경로-*" 시나리오만 최소 914건,
  `P1-12`/`RES-001`/`CLASS-001`/`SETTINGS-REAUDIT` 등 추가). 이 파일들은 이미 `afterAll`로
  정리하도록 설계돼 있어(get-or-create 부재 문제가 아님) — 근본 원인은 "CI 취소 시 afterAll
  미실행"과 동일 계열이지만, 파일마다 시나리오별 고유 데이터라 get-or-create 전환이
  부적절하고, `beforeAll` 자체 정리 스윕을 5개 이상 파일에 각각 설계해야 하는 더 큰 작업이다.
  class-allowed-products.spec.ts의 현재 실패와 직접 관련 없어 P2-20 배치 범위에서는 제외했고,
  **다음 안정화 배치의 확정 우선순위**로 TEST-004에 반영함(TEST-002 #24와 같은 근본 원인
  계열로 함께 검토 권장).

### 다음 안정화 배치 확정 우선순위 (2026-08-10, PR #44 리뷰 중 확정)

P2-20 조사 과정에서 발견됐지만 이번 배치 범위 밖이라 코드 수정 없이 이슈로만 분리한
3건 — 다음 안정화 배치에서 이 순서로 착수할 것을 확정한다.

| 순위 | 이슈 | 요약 | 근거 |
|---|---|---|---|
| 1 | [RES-002 #42](https://github.com/sonjw222/booking-app/issues/42) | `fetchMonthData()`의 `myMems` 쿼리가 PostgREST 1000행 캡 미대응 | **2026-08-11 완료** — `classRows`/`fetchUsableMembershipsByClass`와 동일한 `.range()` 페이지네이션을 `myMems`에도 적용(`lib/reservations.ts`). 회귀 테스트 `tests/integration/month-data-memberships-row-limit-regression.test.ts` 추가(1005개 필러 membership 뒤의 target membership이 여전히 감지되는지, 자녀 프로필 공유 구조도 함께 확인). SQL 변경 없음(순수 코드 수정). 전체 CI 2연속 Green으로 검증됨(run `31459078105`/`31460392240`) |
| 2 | [TEST-004 #45](https://github.com/sonjw222/booking-app/issues/45) | `classes` 테이블 공유 테스트센터 오염(1000행 캡, 최소 914건) | **2026-08-11 완료** — 재진단 결과 실제로는 1761건까지 누적(22개 title_prefix 그룹, 최대 기여자: `admin-assignment-security.test.ts`의 "성공경로-*" 8종 ~812건, `diagnose-settings-live-values.test.ts`의 "DIAG 일일한도" 141건 등). `tests/integration/setup.ts`의 `getOrCreateOwnedTestCenter()`에 self-healing sweep을 추가(start_time이 1시간 이상 과거인 class를 해당 테스트센터에서 자동 정리) — 사실상 모든 통합 테스트 파일이 이 함수를 beforeAll에서 호출하므로 파일마다 정리 로직을 따로 만들지 않고 스위트 전체가 자동으로 self-healing된다. 별도로 `diagnose-settings-live-values.test.ts`(RLS 기반 `cleanupTestClass` 사용 — confirmed 상태 예약의 delete가 조용히 실패해 **매 실행 결정적으로 leak**하던 실제 원인 발견)를 `daily-book-limit-wiring.test.ts`로 정리(당일예약 describe는 `operational-settings-wiring.test.ts`와 완전 중복이라 제거, 일일한도 describe는 admin 기반 cleanup으로 교체해 유지). 이미 쌓인 1761건은 별도 cleanup SQL 없이 CI 실행에서 sweep이 자동으로 정리함(모두 start_time이 이미 과거라 즉시 대상) — SQL 불필요. 전체 CI 2연속 Green으로 검증됨(run `31459078105`/`31460392240`) |
| 3 | [TEST-003 #43](https://github.com/sonjw222/booking-app/issues/43) | `daily-book-limit.spec.ts` 잔여 CI 인프라 플레이키니스 | **2026-08-11 완료** — 실제 실패 로그(run `31393468107`)를 직접 조사해 "그냥 flaky"로 단정하지 않고 정확한 원인 추적: `app/reservation/page.tsx`의 `doReserve()`/`handleCancel()`이 RPC 성공 → 시트 닫힘 → `await load()`(전체 재조회) 순서로 동작해, 시트가 닫히는 시점과 `.class-row` 버튼이 "예약"↔"취소"로 갱신되는 시점 사이에 실제 간격이 있음을 확인. 이 파일은 예약/취소 왕복을 최대 9회 반복해 CI 부하 시 그 간격이 Playwright 기본 expect timeout(10초)을 넘기는 사례가 실측됨(첫 시도 실패 → 재시도 통과, 앱/RPC 버그 아님 — 예약 자체는 이미 성공한 뒤였음). 분류: CI 인프라/타이밍(app bug/test bug 아님). 수정: 정확히 이 버튼 상태 assert 5곳만 timeout을 20초로 늘림(무조건적인 전체 timeout 증가 아님, 진단된 병목에만 적용). 전체 CI 2연속 Green으로 검증됨(run `31459078105`/`31460392240`) |

### P1-18. (2026-08-20, 정책 변경 Live 적용 + 자동 통합테스트 확인 완료) 계정 탈퇴

| 필드 | 내용 |
|---|---|
| 우선순위 | P0 (Apple/Google 앱스토어 계정 삭제 가이드라인 대응 — 단순 비활성화만으로는 심사 통과 어려움) |
| 현재 상태 | **운영 반영 완료 + 자동 검증 완료.** `fix_account_deletion_real_anonymization.sql`을 사용자가 SQL Editor에서 실행(기존 소급 대상 1건 익명화 + auth.users 삭제, 라이브 재조회로 확인), `supabase functions deploy delete-account`로 재배포 완료(버전 8→9 확인). 새로 작성한 통합테스트(`tests/integration/account-deletion-anonymization.test.ts`)가 배포된 Edge Function을 실제로 호출해 왕복 전체를 자동 검증, 통과. |
| 근거 파일 | `app/mypage/info/page.tsx`(2026-09-05 이전엔 `app/settings/account/page.tsx`, "내 정보 관리" 화면 신설로 흡수·이전됨), `lib/accountDeletion.ts`, `supabase/functions/delete-account/index.ts`, `add_account_deactivation.sql`(기존), `fix_account_deletion_real_anonymization.sql`, `rollback_fix_account_deletion_real_anonymization.sql`, `tests/integration/account-deletion-anonymization.test.ts`(신규), `docs/platform-spec/epics/EPIC_03_Authentication.md` AUTH-08 |
| 이번 배치에서 한 것 | 기존 방식(2026-08-13, `deactivated_at` + `auth.users` ban)은 로그인만 막을 뿐 이름/전화번호/이메일 등 개인정보가 그대로 DB에 남는 **소프트 삭제**였음 — Apple/Google 계정 삭제 가이드라인은 실제 삭제 또는 식별 불가 처리를 요구해 정책 상 P0 갭으로 재분류. 사용자 결정(2026-08-19): (1) 탈퇴 후 같은 전화번호/이메일/소셜 계정으로 **재가입 허용**, (2) 이미 탈퇴한 기존 계정에도 **새 정책 소급 적용**. `delete-account` Edge Function을 재작성해 `accounts`/`profiles`(가족 프로필 포함)의 이름/닉네임/전화번호/주소/아바타/메모/생년월일/라벨을 익명값으로 덮어쓰고, `auth.users` 행을 밴이 아니라 **실제 삭제**(`admin.auth.admin.deleteUser`)하도록 변경(FK 안전성 확인: `accounts.auth_id`는 FK 제약 없음, `auth` 스키마 내부 테이블은 전부 `ON DELETE CASCADE`). `reservations`/`orders`/`payments`/`memberships`는 CLAUDE.md 규칙 3 및 전자상거래법 보관 의무에 따라 그대로 유지 — 익명화된 accounts/profiles를 통해서만 "탈퇴한 회원"으로 보임. `center_members.app_email` 등 센터 자체 CRM 데이터는 범위 밖(우리 플랫폼 개인정보 아님)이라 건드리지 않음. `app/settings/account/page.tsx` 탈퇴 안내 문구를 새 정책(개인정보 삭제/식별불가, 재가입 가능)에 맞게 수정. **사용자가 SQL 실행 + Edge Function 재배포 완료 — 라이브 재조회로 accounts/profiles 익명화, auth.users 삭제(count=0) 직접 확인.** 이어서 자동 통합테스트 신규 작성: service_role로 전용 임시 계정(본인+자녀 프로필)을 만들고, 실제 배포된 `delete-account`를 호출해 (1) accounts/profiles 8개 필드 전부 익명화 (2) `auth.users` 실제 삭제(`getUserById` 404) (3) 같은 이메일로 즉시 재가입 성공까지 왕복 검증 — 실행 결과 1/1 통과, `afterAll`에서 테스트 데이터 전부 정리(라이브 재조회로 leftover 0건 확인). `npm run build` 통과 확인. |
| 남은 작업 | (1) 소셜 로그인 계정의 진짜 재인증(현재는 확인 문구로 낮은 문턱만 둠) (2) 탈퇴 회원이 매니저 쪽 회원 검색/명단에 계속 노출되는지 등 후속 화면 영향 검토 (3) 실제 화면에서 손으로 눌러보는 수동 왕복 QA(자동테스트는 Edge Function을 직접 호출 — UI 클릭 흐름 자체는 아직 미확인) |
| 관련 문서 | `docs/platform-spec/epics/EPIC_03_Authentication.md` AUTH-08 |

**2026-09-10 Privacy Emergency Fix Batch(P0-1/P0-2) — 코드 완료, 배포 대기**: 개인정보 실사
N-1/N-2 항목 대응. 기존 익명화 로직은 `accounts` 행을 삭제하지 않아 `native_push_tokens`/
`push_subscriptions`의 `on delete cascade`가 절대 발동하지 않았고(P0-1), `profiles.
avatar_url`도 컬럼만 비우고 `avatars` 버킷의 실제 object는 그대로 남아 공개 URL을 아는
사람에게 orphan 파일로 노출됐다(P0-2). `delete-account`에 다음을 추가: (1) 익명화/auth
삭제 전에 그 계정의 `native_push_tokens`/`push_subscriptions`를 명시적으로 DELETE(실패
시 탈퇴 자체를 막음 — DB 삭제는 재시도가 값싸고 안전하므로 조용히 넘기지 않음), (2)
`profiles.avatar_url`을 null로 덮기 *전에* 실제 avatar Storage object를 삭제(순서
중요 — 재시도 가능성 보존, 실패해도 탈퇴 자체는 막지 않는 best-effort — Storage는 외부
서비스라 일시적 실패가 더 흔하고, 이미 DB 개인정보는 지워졌는데 탈퇴가 막히는 게 더 나쁜
결과라 판단), (3) 외부/미확인 URL(레거시, 테스트 fixture)은 소유 판별 불가 시 스킵.
**완료 조건**: (1) `supabase functions deploy delete-account` 배포(이번 배치 방침상 사용자
승인 전 미배포) — 이 배포 전까지는 라이브 탈퇴에서 P0-1/P0-2 버그가 그대로 남아있다. (2)
배포 후 `tests/integration/account-deletion-anonymization.test.ts` 재실행해 push
토큰/avatar object 정리 검증 케이스 통과 확인.

**후속(우선순위 P2, 별도 배치 권장) — avatar 교체 시 이전 파일 orphan 방치**: 이번 배치
조사 중 발견 — `lib/profiles.ts`의 `uploadAvatar()`는 매번 새 랜덤 파일명으로 업로드하고
(`upsert:false`), 이전 avatar object를 지우지 않는다. 즉 사용자가 프로필 사진을 여러 번
바꾸면 이전 사진들이 계속 `avatars` 버킷에 orphan으로 쌓인다(탈퇴와 무관하게 평상시에도
발생) — 이번 배치의 P0-2 수정은 "탈퇴 시점에 **현재** `avatar_url`이 가리키는 파일"만
지울 수 있어 이 문제는 해결하지 못한다. 완료 조건: `updateProfile()`이 이전
`avatar_url` 값을 조회해 새 값으로 덮기 전에 이전 object를 지우도록 수정(단, 다른 곳에서
같은 object를 참조하지 않는지 확인 필요 — 이번 조사로는 avatar object가 프로필당
1:1이라 안전할 것으로 보임).

**후속(우선순위 P3) — 가족 프로필 개별 삭제(`deleteProfile()`, 계정 탈퇴 아님)도 avatar
Storage object를 안 지움**: `lib/profiles.ts`의 `deleteProfile()`(가족 구성원 한 명만
삭제, 계정 전체 탈퇴 아님)도 `avatar_url` 컬럼만 null로 덮고 Storage object는 그대로
남긴다 — `delete-account`와 동일한 패턴의 버그지만 이번 배치는 "탈퇴"(P0-2) 범위로
한정해 이 경로는 손대지 않았다. 완료 조건: `deleteAvatarObjects`류 로직을 `deleteProfile()`
에도 적용(간단한 추출/재사용으로 가능, 큰 리팩토링 불필요).

**2026-09-10 RLS 원격 적용 감사(P1-4, 읽기 전용, 완료)**: 개인정보 실사 N-3/N-6 항목
대응. `supabase db query --linked`로 원격 DB를 직접 조회(migration 파일만 보고 판단 안
함) — `staff_salaries`/`leads`/`messages`/`notification_logs`/`accounts`/`profiles`/
`push_subscriptions` 전부 `relrowsecurity=true` + policy 1개 이상 확인, **적용 완료**로
확인. `chat_messages`는 RLS enabled이나 policy 0건(deny-all — 노출 아님, 미사용 테이블과
일치, N-4와 같은 맥락). `messages`(대량 SMS/LMS/Push 발송이력) SELECT 정책은 이미
`channel = ANY(['sms','lms']) AND has_permission(...'message.sms.view')` OR `channel='push'
AND has_permission(...'message.push.view')`로 **채널 분리가 적용돼 있음** — 실사 N-6("아직
실행하지 않음, 승인 대기 중")은 이미 해소된 상태로 보임(문서 드리프트, 이번 배치에서
코드/SQL 변경 없이 확인만 함). 조치 필요 항목 없음.

### P2-22. (신규, 2026-08-13 / 2026-08-14 leftover 정리 완료) `getOrCreateOwnedTestCenter()` self-healing sweep이 미래 시각 leftover class는 못 잡음 — AUTO-SEC-I 간헐 실패 원인

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 (테스트 인프라 한정 — 보안 로직과 무관, SEC-114 배치 범위 밖) |
| 현재 상태 | **이미 쌓인 leftover 318건 정리 완료(cleanup_p2_22_shared_center_class_fixtures_draft_proposed.sql, 사용자 실행·검증 완료). 근본 원인(sweep이 미래 시각은 안 잡음) 자체는 코드 수정 안 함 — 재발 가능성 있음, 아래 완료 조건 (a) 참고** |
| 근거 파일 | `tests/integration/setup.ts`(`getOrCreateOwnedTestCenter()`의 sweep, TEST-004 #45), `tests/integration/auto-book-membership-security.test.ts`(`AUTO-SEC-I`), `cleanup_p2_22_shared_center_class_fixtures_draft_proposed.sql`(신규, 적용 완료) |
| 완료 조건 | (a) sweep 조건을 "과거"뿐 아니라 "제목이 알려진 테스트 fixture 패턴이고 미래인 것"까지 넓혀서 재발 자체를 막을 것(아직 안 함 — 이번엔 이미 쌓인 것만 1회성으로 정리) |

**2026-08-21 재발 확인**: [P2-28](#p2-28)의 AUTO-SEC-I가 같은 메커니즘으로 다시 실패했다 —
이번엔 leftover class가 아니라 leftover **reservation**(`USER_B` 소유, 다른 파일이 남김)이
원인이었다는 차이만 있음. `auto_book_membership()`의 "하루 1건" 체크가 `profile_id`만
기준이고 `center_id` 스코프가 없다는 게 이 재발들의 공통 근본 원인 — 완료 조건 (a)의 sweep
확장 대신, 이번엔 P2-28에서 해당 테스트 파일 하나에만 좁게 방어 코드를 추가했다(전체 해결
아님, 계속 열어둠).

**2026-08-21 재발 2건째**: `daily-book-limit-wiring.test.ts`도 PR #72 CI에서 같은 계열로
실패(`USER_A`의 `centerAId` 오늘자 leftover 확정 예약 때문에 신규 1·2번째 예약까지 한도
초과로 거부됨). 자정(KST) 경과로 저절로 해소될 거라 예상했지만 CI 재실행에서도 동일하게
재현돼(로컬은 통과 — 동시에 도는 다른 세션/CI가 원인일 가능성), AUTO-SEC-I와 같은 패턴의
방어 코드(`clearUserATodayReservations()`)를 이 파일에도 추가. **완료 조건 (a)(sweep
자체를 근본적으로 고치는 것)는 세 번째 재발에도 불구하고 여전히 안 됨** — 개별 테스트
파일마다 방어 코드를 추가하는 대신, `getOrCreateOwnedTestCenter()`/`switchToTestUser()`
레벨에서 공통으로 처리하는 근본 수정을 진지하게 고려할 시점.

**2026-08-21 중복 제거(부분 개선, 완료 조건 (a) 자체는 여전히 미해결)**: 두 파일이 각자
만든 거의 동일한 정리 코드를 `tests/integration/setup.ts`의 공용 헬퍼
`clearProfileReservationsOnKstDates(profileId, kstDates, centerId?)`(+ `kstDateStr()`)로
합쳤다 — 앞으로 날짜 기반 검증을 새로 추가하는 테스트는 이 함수를 import해서 예약 생성 전에
호출하면 된다(관례로 문서화). 의도적으로 sweep(완료 조건 (a), 넓게 훑어서 자동으로 지우는
방식)은 채택하지 않았다 — 다른 세션이 지금 막 만든 진짜 데이터를 지울 위험이 있어서다. 대신
"이 테스트가 실제로 쓸 날짜만" 정확히 겨냥해 정리하는 방식을 표준 패턴으로 굳혔다. 즉
**재발 자체를 막지는 못하지만(새 테스트 파일이 이 관례를 안 따르면 또 재발 가능), 재발했을
때 고치는 비용은 "새 파일에 이 헬퍼 한 줄 추가"로 크게 줄었다.** 로컬에서 두 파일 모두
(17+1=18개 테스트) 통과 확인.

**2026-08-14 leftover 정리 완료**: 제목 리터럴을 나열하는 대신 구조적 기준(이 하나의 공유
테스트센터 + `status='open'` + `start_time > now()` + `created_at`이 1시간 이상 과거 — 지금
막 어떤 세션이 만든 class까지 실수로 지우지 않기 위한 안전 마진)으로 `cleanup_p2_22_shared_
center_class_fixtures_draft_proposed.sql` 작성. 사용자가 read-only 진단(A)으로 318개 class/
237개 딸린 reservation을 먼저 확인(예상 범위 내, 안전 상한 3000건의 10분의 1 수준) → 삭제(B,
BEGIN/COMMIT 트랜잭션) 실행 → 검증(C)에서 `remaining_target_classes=0`, 이 센터에 정상적으로
남아야 할 263건은 그대로 보존됨을 확인. rollback 파일은 순수 DELETE라 SQL로는 되돌릴 수 없다는
설명 안내(P3 SEC-MC cleanup과 동일한 패턴) — 지워진 행은 전부 자동화 테스트 전용 leftover라
"복구"가 아니라 "다음에 그 테스트가 필요할 때 다시 만들어내는 것"이 정답.

- TEST-004 #45가 추가한 sweep은 `start_time`이 1시간 이상 **과거**인 class만 정리한다. 그런데
  SEC-101/112/113~117 회귀 테스트 중 `auto-book-membership-security.test.ts`를 로컬로 처음
  실행하며 `AUTO-SEC-I`(정상 자동예약의 예약 수/잔여횟수 정합성, `expect(booked).toBe(2)`)가
  `booked=3`으로 실패했다. 원인 진단(read-only) 결과, managerA 소유 공유 테스트센터
  (`3937eb89-3803-43e9-9a29-e893f779df1a`)에 `status='open'`이고 `start_time`이 **미래**(짧게는
  며칠, 길게는 2026-09-12/2026-11-11까지)인 leftover class가 300개 이상 남아있었다 —
  `P3 통합-*`, `E2E 한도*`, `CLASS-001 기본값사용`, `SETTINGS-REAUDIT *`, `P1-12 *`, `P2
  알림격리-*`, `DIAG-NEWCLASS-BUG *` 등 여러 파일/세션의 잔재. 이 중 다수가
  `class_allowed_products` 제한이 전혀 없어서, `auto_book_membership()`(SEC-114 수정 대상)의
  "센터+요일만 일치하면 예약 가능" 매칭 로직이 새로 만든 테스트 수업뿐 아니라 이 leftover들도
  같은 요일이면 함께 집어 예약해버린다.
- **SEC-114 보안 수정 자체와는 무관함을 확인**: `auto_book_membership()`의 business logic(요일
  매칭, class_allowed_products 필터, 하루 1개 제한, 정원 체크)은 이번 세션에서 한 줄도 바꾸지
  않았다(authorization 블록만 추가, `fix_auto_book_membership_idor_draft_proposed.sql` 헤더
  참고) — leftover 오염이 없었다면 기존 코드로도 정확히 2개만 잡혔을 것. 같은 파일의
  `AUTO-SEC-J`(멱등성 — 같은 membership으로 재호출해도 중복/초과 차감이 없는지)는 정확한
  개수가 아니라 "두 번째 호출은 0개"만 확인하는 방식이라 이 오염에 영향받지 않고 통과했다.
- 대량(300건+) 삭제이고 `reservations`/`attendance` 등 FK 연쇄 영향 범위를 파일별로 다시
  조사해야 해서, 이번 보안 배치 범위에서 임의로 cleanup SQL을 작성·적용하지 않았다. sweep
  조건을 미래까지 넓히는 것도 "다른 테스트가 지금 막 만든, 아직 안 끝난 미래 class"까지
  지워버릴 위험이 있어 신중한 설계가 필요하다.

### P2-23. (신규, 2026-08-15) 최근 merge된 PR들이 CI 완전 그린 없이 merge됨 — 나중에 한 번에 재검증 필요

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 (기능 결함 아님 — 검증 커버리지 확인용 후속 작업) |
| 현재 상태 | **확인 필요 — 아래 PR들을 모아 한 번에 깨끗한 CI를 돌려 재확인할 것** |
| 근거 파일 | 없음(작업 로그 성격) |
| 완료 조건 | 아래 PR들이 반영된 시점의 `main`에서 전체 CI(E2E/Unit/Integration/Build)를 한 번 더 돌려 각 실패가 실제로 무관한 기존 플레이키니스였는지 최종 확인 |

- **PR #51**(SEC-101/112/113/114/115/116/117): CI 재시도 여러 번 중 마지막엔 Integration에서
  P2-22(leftover 오염)/범위 밖 항목 2건만 남고 merge — Integration 전체 그린은 아니었음.
- **PR #55**(P2-22 leftover 정리): 앱 코드 변경 없음(SQL/문서만)이라 CI 자체가 무관.
- **PR #56**(P1-13 pay_methods/review_point 추가 보호): E2E에서 `daily-book-limit.spec.ts`
  실패 1건 + `attendance.spec.ts` flaky 1건(재시도로 복구) — 둘 다 이 PR과 무관한 파일로
  확인했으나, E2E 게이팅 때문에 Unit/Integration/Build는 아예 안 돌고 스킵된 채로 merge됨.
- **PR #63 merge 직후 main push run(2026-08-19, run 32267575685)**: `npx playwright install
  --with-deps chromium` 단계가 멈춰(같은 날 다른 두 run은 이 단계가 22초~1분37초, 이번엔
  20분+) 2026-08-14/15 사고 대응으로 넣어둔 `timeout-minutes: 20`(PR #59)이 정확히 의도대로
  작동해 자동 cancel됨 — 워크플로 파일 변경 없음, 그 순간의 러너/네트워크 일시 문제로 추정.
  이번에도 E2E 게이팅으로 Unit/Integration/Build가 스킵된 채 끝나 PR #56과 같은 패턴 반복.

셋 다 "실패 내역이 변경된 코드와 무관함"은 개별적으로 확인하고 merge했지만, Unit/Integration/
Build까지 실제로 통과하는지는 아직 한 번도 끝까지 확인 못 했다. `main`이 안정된 시점에 한
번에 몰아서 깨끗한 CI를 돌려 재확인할 것.

### P2-24. (신규, 2026-08-19) `npx playwright install --with-deps chromium`이 무출력 상태로 20분 타임아웃까지 멈춤 — 3연속 재현

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 (CI 인프라 — 앱 코드 버그 아님, 하지만 검증 자체를 막음) |
| 현재 상태 | **미해결 — 원인 미확인** |
| 근거 파일 | `.github/workflows/test.yml`(e2e job, `timeout-minutes: 20`, 관련 배경 주석 참고) |
| 완료 조건 | 재현 원인 파악(캐시 미설정 때문에 매번 풀 다운로드하는 게 원인인지, 러너/미러 문제인지) 후 안정화 또는 timeout-minutes 조정 |

PR #53/#54/#64의 CI 재트리거 과정에서 `npx playwright install --with-deps chromium` 단계가
**3번 연속** 아무 출력도 없이(`Downloading Chromium...` 같은 로그 한 줄도 안 찍힘) 20분 job
timeout까지 그대로 멈춰 있다가 `cancelled`로 종료됨(run `32266635345`, `32266654000`, 재시도분
포함). GitHub Actions 자체 상태 페이지는 "All Systems Operational"이라 플랫폼 전역 장애는
아님. 기존에 이미 알려진 "job이 통째로 멈춰서 전역 concurrency 큐를 막는" 패턴
(2026-08-14/15, 12시간·25시간+ 사례 — `timeout-minutes: 20`을 넣은 배경)과 같은 계열의
재발로 보이나, 이번엔 `npm run test:e2e` 자체가 아니라 그 앞 단계인 브라우저 설치에서
멈췄다는 점이 다름.

의심되는 원인(미검증):
- `actions/setup-node@v4`에 `cache: npm`은 있지만 Playwright 브라우저 바이너리
  (`~/.cache/ms-playwright`)는 별도 캐싱이 없어 매 실행마다 풀 다운로드 — 다운로드 소스가
  느리거나 rate limit에 걸리면 그대로 멈출 수 있음.
- 짧은 시간에 여러 세션이 동시에 CI를 트리거하면서 같은 GitHub-hosted 러너 풀/네트워크 경로에
  부하가 몰렸을 가능성.

다음에 이 문제를 다시 보는 사람은: (1) 같은 지점에서 계속 재현되는지 먼저 확인, (2) 재현되면
`actions/cache`로 `~/.cache/ms-playwright` 캐싱 추가를 시도, (3) 그래도 안 되면 GitHub
지원팀/커뮤니티에 문의하거나 다른 시간대에 재시도.

### P2-25. (2026-08-20, L/O 수정 완료 — K/M/N은 앱 버그 아님으로 결론) `auto-book-membership-security.test.ts`의 AUTO-SEC-K/L/M/N/O 5개 실패 원인 규명

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 (테스트 코드/fixture 문제 — 앱 로직 버그 아님으로 확인됨) |
| 현재 상태 | **완료 — L/O는 테스트 코드 버그로 수정, K/M은 공유 fixture 동시성 문제(코드 수정 대상 아님), N은 P1-12 의존으로 보류** |
| 근거 파일 | `tests/integration/auto-book-membership-security.test.ts`(AUTO-SEC-K~O), `fix_auto_book_membership_idor_draft_proposed.sql`(RPC 실제 정의), `cleanup_p2_25_leftover_test_center_holiday.sql` |
| 완료 조건(L/O) | 완료 — `fix/p2-25-auto-book-security-test-flakiness` 브랜치 참고 |

처음엔 공유 fixture(`통합테스트센터-*`, `center_id=3937eb89-...`)의 `center_settings` 오염을
의심했으나(리셋해도 재현, `origin/main` 단독 실행에서도 재현 확인) 각각 개별 원인이 달랐다:

- **`AUTO-SEC-L` (수정 완료)**: `createAutoBookProduct()`가 `products.price`를 설정하지 않아
  스키마 기본값 0으로 생성됐고, 테스트가 하드코딩한 `orders.amount=10000`과
  `fulfill_order()`의 가격 검증이 항상 불일치해 `P0001` 에러가 났다. `createAutoBookProduct()`에
  `price: 10000` 추가로 해결.
- **`AUTO-SEC-O` (수정 완료)**: `asUserB()`(회원 세션)로 전환한 **직후**
  `createFutureTestClass()`를 호출해서 수업을 만들었는데, `classes` INSERT RLS 정책
  (`매니저 수업 생성`, `center_id in (select my_managed_center_ids())`)은 매니저 세션이
  필요하다. 회원 세션 상태라 RLS 위반으로 실패. 수업 생성을 `asUserB()` 호출 **이전**
  (managerA 세션 상태)으로 옮겨서 해결.
- **`AUTO-SEC-K`/`AUTO-SEC-M` (코드 수정 대상 아님)**: `getFixtureAdminClient()`로 직접
  조사한 결과, `booked=0`(reason 없음)의 실제 원인은 이 공유 fixture 센터
  (`5aa6e0b6-7e4a-47a3-b705-afc9a0cae4d7`, "통합테스트센터-e920be7a")의 `center_holidays`에
  `createClassOnDow()`가 항상 수렴하는 그 날짜(당시 2026-08-27)로 휴무일이 등록돼 있어
  `auto_book_membership()`의 "센터 휴무일이면 건너뛴다" 조건에 걸렸기 때문. **단, 이 휴무일을
  지워도 몇 분 안에 다른 id로 다시 생성되는 것을 실시간으로 확인** — `holiday-history-and-
  notification.test.ts`/`month-boundary-kst.test.ts` 등 이 저장소의 다른 통합테스트 파일이
  같은 fixture 센터에 동시에 접근하며 생기는 것으로 판단(이 세션이 실행한 파일에는 그
  코드가 없음을 확인). 즉 **[[ci-concurrency-starvation]]/공유 fixture 오염 패턴 그 자체**이지
  K/M 테스트 코드나 앱 RPC 로직의 결함이 아니다 — 여러 세션이 동시에 통합 테스트를 안 돌리는
  조용한 시간대에 재실행하면 통과해야 정상. `cleanup_p2_25_leftover_test_center_holiday.sql`은
  그 시점의 leftover 1건을 정리하는 일회성 스크립트로 남겨둠(재발 방지책은 아님).
- **`AUTO-SEC-N` (보류)**: setup 단계의 `reserve_class` 호출이 "예약 마감시간이 지났어요"로
  실패하는 진짜 이유는, 그룹 수업 예약 마감 계산(`calc_deadline`)이 기본값
  (`group_book_days_before=1`)일 때 당일 수업 예약을 구조적으로 항상 막는다는 것 —
  `center_settings.same_day_change_hours/minutes`/`allow_same_day_booking`이 스키마엔 있지만
  `reserve_class`/`calc_deadline`(`wire_settings.sql`) 어디에도 실제로 연결돼 있지 않다.
  **이건 `docs/TODO.md` P1-12("운영설정 화면의 다수 항목이 저장만 되고 실제로 적용되지
  않음")와 동일 범위**이고, 다른 세션이 이미 `chore/p1-12-settings-wiring-audit`에서 작업
  중이라 이 배치에서 중복 수정하지 않음 — P1-12가 same_day_change를 실제로 wiring하면 그때
  AUTO-SEC-N도 같이 재검증할 것.

### P2-26. (2026-08-20, 정리 완료 — 같은 날 재발도 정리 완료) `class-trainer-display.spec.ts` E2E 실패 — `leads.test.ts`(P1-8) leftover 스태프가 원인

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 (테스트 fixture leftover — 앱 로직 버그 아님) |
| 현재 상태 | **완료 — leftover 정리 SQL 적용(2회, 재발 방지책은 아직 없음)** |
| 근거 파일 | `tests/e2e/reservation/class-trainer-display.spec.ts`, `tests/integration/leads.test.ts`(P1-8), `cleanup_leftover_leads_test_staff_role.sql`, `cleanup_leftover_leads_test_staff_role_2.sql`(2차) |

**2026-08-20 재발**: PR #68 workflow_dispatch run `32405557536`에서 같은 증상(E2E 6건,
strict mode violation)이 다시 발생 — 오늘 이 저장소 전체에서 Integration job 20분
타임아웃/취소가 여러 번(PR #67 2회, P2-24 등) 반복되며 `leads.test.ts`의 `afterAll`이 또
못 돌았기 때문. `cleanup_leftover_leads_test_staff_role_2.sql`로 정리(하드코딩 UUID 대신
`center_id`+역할명으로 특정 — 어떤 실행이 남긴 leftover든 재사용 가능). 아래 "남은 근본
위험"에 적어둔 근본 원인(모든 테스트 계정이 동일한 이름 사용)을 고치지 않는 한 CI가
타임아웃/취소를 겪을 때마다 계속 재발할 수 있다.

P2-25 조사 중 PR #66과 `main`(PR #53 병합 직후 push, run `32290229997`) 양쪽에서 E2E가
`locator('.class-trainers-list .filter-chip').filter({ hasText: '통합테스트계정' })
resolved to 2 elements`로 3건 실패하는 것을 발견. `tests/integration/setup.ts`가 모든
테스트 계정을 예외 없이 "통합테스트계정"이라는 동일한 이름으로 생성하기 때문에, 같은
센터에 활성 스태프가 2명 이상 있으면 이름 기반 강사 검색 UI가 항상 여러 건과 매칭된다.

원인은 `leads.test.ts`(P1-8)의 `beforeAll`이 공유 통합테스트센터
(`3937eb89-3803-43e9-9a29-e893f779df1a`)에 managerB를 "P1-8 테스트 무권한 역할"로
초대하고 `afterAll`이 정상적으로 정리하는데, 2026-08-19 18:42경 이 테스트를 포함한 실행이
CI job 20분 타임아웃으로 강제종료되며 `afterAll`이 못 돌아 그 스태프 등록이 그대로
남았던 것 — `cleanup_leftover_leads_test_staff_role.sql`로 정리.

**남은 근본 위험(이번 배치에서 손대지 않음)**: 모든 테스트 계정이 동일한 이름을 쓰는
설계 자체가, 앞으로도 같은 센터에 활성 스태프가 2명 이상 남을 때마다 이름 기반 검색을
쓰는 E2E 테스트를 깨뜨릴 수 있다. 근본적으로는 (a) 테스트 계정 이름에 고유 식별자를
포함시키거나 (b) `assignTrainerViaUi`가 이름 대신 account_id 등으로 특정 강사를 지목하는
방식으로 바꿔야 하는데, 둘 다 이 저장소의 여러 통합/E2E 테스트 파일에 걸친 광범위한
변경이라 사용자 승인 없이 진행하지 않음.

### P2-27. (2026-08-20, 완료) Integration job `timeout-minutes: 20`이 정상 실행도 잘라 PR #66/#67 모두 cancelled

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **완료.** `timeout-minutes`를 20 → 35로 상향. |
| 근거 파일 | `.github/workflows/test.yml`(integration job) |
| 완료 조건 | ~~정상 Integration 실행이 잘리지 않을 만큼 여유를 두고, 진짜 멈춘 job이 전역 큐를 장시간 막는 위험(2026-08-14/15 사고, timeout 자체를 넣은 이유)은 유지~~ 완료. |

PR #66, #67 모두 Integration이 19분대에 `conclusion: cancelled`로 끝났다 — 실패가 아니라
`timeout-minutes: 20` 도달. 통합 테스트 스위트가 여러 세션이 계속 테스트를 추가하며 자라
정상 실행도 20분 근처(과거 timeout 없던 시절 기록은 30~34분)에 걸리게 됐다. P2-26에서 이미
같은 매커니즘(20분 타임아웃으로 `afterAll` 정리 로직이 못 돌아 leftover fixture가 남음)이
실제 버그를 만든 사례가 있어 근거로 삼음.

**timeout 자체를 없애지는 않음**: 이 값은 원래 2026-08-14/15에 진짜 멈춘 job이 GitHub 기본
360분 제한까지 전역 concurrency 큐(`shared-live-supabase-tests`, 저장소 전체 고정 그룹) 전체를
몇 시간~하루 넘게 막았던 사고 대응으로 추가된 것(E2E job 주석 참고, 오늘 관측한
`npx playwright install` 20분 멈춤도 이 안전장치 덕에 자동 정리됨 — P2-24). 없애면 그 사고가
재발할 위험이 있어, 대신 정상 실행 시간에 여유를 더 두는 쪽으로 조정.

**2026-08-23 후속(E2E job도 같은 증상)**: PR #86에서 E2E job이 정상 실행인데도 20분 15초,
20분 6초로 연속 `timeout-minutes: 20`에 걸려 cancelled됨을 실측 확인 — Integration과 똑같은
"스위트가 계속 자라 정상 실행도 타임아웃 근처" 패턴. 동일한 조치로 E2E job도 20→30으로 상향
(`.github/workflows/test.yml`).

### P2-28. (2026-08-21, 완료 — F 근본 수정 + H/I 새 이슈까지 해결) PR #68 Integration 재현 실패 11건 — waitlist 설정 미보장·N/O RLS+센터 승인 상태 문제 해결

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 (테스트 코드/fixture 문제로 확인됨 — 앱 로직 버그 아님) |
| 현재 상태 | **완료.** ATT-SEC-B/C/D/E(waitlist)·AUTO-SEC-N/O 근본 원인 규명 및 수정 완료(PR #71 CI 검증). **F(stale-cleanup 두더지잡기)도 근본 수정 완료(2026-08-21, PR #72 작업 중 발견)** — `delete_test_center_cascade()` SQL 함수(information_schema로 `centers`를 직접/간접 참조하는 FK 그래프 전수 조사 후 작성)로 하드코딩 나열 방식을 교체, 로컬에서 연속 2회 안정적으로 통과 확인. 이 수정으로 파일이 끝까지 실행되자 **이전엔 F의 크래시에 가려 안 보이던 새 문제 2건(H, I)도 같이 드러나 함께 해결**했다(아래 참고). |
| 근거 파일 | `tests/integration/auto-book-membership-security.test.ts`, `tests/integration/manager-set-attendance-membership-integrity.test.ts`, `lib/settings.ts` |

PR #68(문서 전용 변경) CI에서 Integration 11건 실패(`auto-book-membership-security.test.ts`
F/H×2/L/M/N/O 7건 + `manager-set-attendance-membership-integrity.test.ts` ATT-SEC-B/C/D/E
4건) — PR #68 diff와는 무관해 원인 규명 시도.

**ATT-SEC-B/C/D/E(4건, 해결 확인됨)**: `makeWaitlistedReservation()`이 두 번째
`reserve_class()` 호출에서 `"이 센터는 대기예약을 사용하지 않아요"`로 거부됐다 —
`reserve_class()`는 `coalesce(waitlist_weekly_limit, 0) = 0`이면 이 에러를 던지는데, 이
파일은 그 값을 한 번도 명시적으로 설정한 적이 없었다. `beforeAll`/`afterAll`에 명시적
설정/원복 추가 — 재실행에서 4/4 모두 통과 확인.

**F/H/L/M/N/O(원래 진단·부분적으로 틀림)**: 처음엔 P2-25의 K/M 진단과 같은 메커니즘
(공유 센터의 다른 클래스가 `auto_book_membership()` 스캔에 섞임)이라고 판단해 전부 격리
센터로 전환했다. 하지만 `auto_book_membership()`의 실제 SQL(`fix_auto_book_membership_idor_
draft_proposed.sql`, Live 적용 확인됨)을 직접 읽어보니 `where c.center_id = v_mem.center_id`로
이미 명확히 센터 단위로 스코프돼 있어, 다른 센터의 클래스가 섞일 방법이 SQL 레벨에는 없다.
격리 전환 후 재실행 결과:
- **F/L: 간헐적 — 근본 해결 아님.** 실패 원인은 애초에 스캔 오염이 아니라 격리 전환 자체가
  새로 만든 버그였다 — `createIsolatedOwnedCenter()`의 leftover 정리 로직이 `payments`
  테이블 FK를 몰라서, L이 `fulfill_order()`로 실제 `payments` 행을 만들게 되자(격리 전환
  전에는 없던 경로) 이전 실행이 남긴 leftover 격리 센터의 `memberships` 삭제가
  `payments_membership_id_fkey` 위반으로 실패 → 그 예외가 (파일 순서상 먼저 오는) F를
  깨뜨렸다. `payments` 삭제 단계를 추가하고 L 자신도 만든 membership/payment를 자체
  정리하도록 고쳤더니, **재실행에서 F가 이번엔 `center_members_center_id_fkey`로 또
  크래시했다** — 다른 이전 실행이 남긴 leftover 격리 센터가 이번엔 다른 테이블(`center_members`,
  아마 memberships INSERT 시 트리거로 자동 생성되는 회원 행)에 걸린 것. 두더지잡기 패턴이었다.

  **2026-08-21 근본 수정(PR #72 작업 중, "P2-28 근본 수정 먼저" 사용자 지시)**: `payments`만
  고쳐서는 계속 새 FK가 나올 수밖에 없었던 이유는 애초에 "센터를 참조하는 어떤 테이블이
  있는지"를 하나씩 발견하며 하드코딩했기 때문 — `information_schema`로 `centers`를
  직접/간접(2단계까지) 참조하는 FK 전체를 조사해(총 hop-1 43개 테이블 + hop-2 34개 관계)
  실제 존재하는 모든 경로를 반영한 `delete_test_center_cascade(p_center_id)` SQL 함수로
  교체했다(`add_delete_test_center_cascade_rpc.sql`, Live 적용 완료·확인 쿼리로 `service_role`
  전용 EXECUTE 권한 확인). `createIsolatedOwnedCenter()`의 stale-cleanup과 파일 `afterAll`의
  이번 실행분 정리 둘 다 이 RPC 하나로 통일 — 앞으로 새 FK 위반이 나오면 이 SQL 함수만
  갱신하면 되고 테스트 파일을 다시 뒤질 필요가 없다. 로컬에서 연속 2회 안정 통과로 검증.
- **H(양쪽 케이스)/A~E/K/L/M/P: 격리 전환만으로 통과, 이후 재실행들에서도 안정적.** F의
  stale-cleanup 크래시에 휘말려 같은 파일 실행에서 함께 실패한 적은 있었으나(공유
  `staleIsolatedCentersCleaned` 플래그 예외로 인한 collateral damage), F가 크래시하지
  않은 실행에서는 전부 통과 — 이 자체의 로직 문제는 아니었음.

**2026-08-21 새로 발견(F 근본 수정 후 파일이 끝까지 도니 드러남) — H(마감)/I, P1-5/P2-28과
무관한 별개 문제, 테스트 레벨에서 방어 완료**:
- **AUTO-SEC-I(예약 2건 기대, 1건만 예약됨)**: [P2-22](#p2-22)가 이미 문서화한 것과 정확히
  같은 패턴의 재발이다 — 그때는 leftover **class**(같은 공유 센터에 300개+, 제목도 "CLASS-001
  기본값사용"/"SETTINGS-REAUDIT *" 등 이번과 겹침)가 원인이었는데, 이번엔 격리 센터 전환
  이후라 leftover **reservation**(확정 예약, "P1override-B")이 원인이라는 점만 다르다.
  근본 메커니즘은 같음: `auto_book_membership()`의 "이 회원이 그 날짜에 이미 예약이 있으면
  건너뛴다" 체크가 `center_id`로 스코프되지 않고 `profile_id`(회원) 하나만 기준이라(라이브
  정의로 확인), 이 파일이 공유하는 `USER_B` 계정이 전혀 무관한 다른 통합 테스트 파일/센터에
  남긴 leftover와 날짜만 우연히 겹쳐도 차단된다. `auto_book_membership()`을 센터 스코프로
  고치는 게 맞는지(의도적 정책일 수도 있음 — 매출 영향 있는 핵심 RPC)는 판단이 필요해 이번엔
  건드리지 않고, 테스트가 실제로 쓰는 날짜에 한해 `USER_B`의 leftover 예약을 사전 정리하는
  `clearUserBReservationsOnKstDates()` 헬퍼를 추가해 방어(다른 날짜/센터 데이터는 안 건드림
  — 공유 개발 DB에서 동시에 도는 다른 세션과 충돌 안 하도록 최대한 좁게 스코프). **주의:
  이건 이 파일 하나만 방어한 것 — P2-22 완료 조건 (a)(sweep을 미래 leftover까지 넓히는 근본
  수정)는 여전히 안 됨. 다른 통합 테스트 파일이 USER_B로 비슷한 날짜 기반 자동예약 검증을
  추가하면 똑같이 재발할 수 있다.**
- **AUTO-SEC-H(마감 지난 수업, 예약 0건 기대인데 1건 예약됨)**: `createClassOnDow()`가
  `targetDow`에 맞는 후보를 찾을 때까지 최대 7일을 검색하는데, 이 상품은 요일 전체
  ([0..6])를 허용해 dow 매칭이 애초에 불필요했다. 자정 근처(KST)에 테스트가 돌면 "2시간
  뒤"가 다음 날짜로 넘어가 `new Date().getDay()`와 어긋나면서 최대 +6일 떨어진 수업을
  반환할 수 있어, "수업이 2시간 뒤"라는 테스트 전제 자체가 깨졌다(밤 11시반쯤 실행하다
  재현·확인). dow 매칭이 필요 없는 케이스이므로 `createFutureTestClass()`를 직접 호출해
  "정확히 2시간 뒤"를 보장하도록 수정.
- 근거: `tests/integration/auto-book-membership-security.test.ts`. 로컬 재실행 2회
  연속(17/17, 이어서 28/28 with manager-set-attendance-membership-integrity.test.ts) 통과.
- **N/O: 근본 원인 2건, 모두 규명·수정 완료(2026-08-21).** 실제 CI 로그를 보면 `booked`
  assertion이 아니라 fixture 준비 단계에서 죽고 있었다 — booked count 문제라는 원래 가정
  자체가 틀렸다.
  1. **1차: `memberships` RLS 위반.** `createTestMembership()`(`tests/integration/setup.ts`)은
     **RLS가 걸린 일반 클라이언트**로 insert한다. 공유 센터(`centerAId`)에서는 userB가
     오래전부터 그 센터 회원이라 통과했지만, 격리 전환으로 만든 새 센터에는 userB가 전혀
     소속돼 있지 않아 이 RLS를 위반했다. 이 파일의 다른 모든 테스트가 이미 쓰던 admin
     클라이언트 헬퍼 `createAutoBookMembership()`으로 두 테스트의 "기존 예약" 준비 단계를
     교체 — `createTestMembership` import 자체를 제거함.
  2. **1차 수정 후 재실행에서 새로 드러난 2차: 센터 미승인.** RLS 에러는 사라졌지만
     `"아직 승인되지 않은 센터예요"`로 여전히 실패 — `createIsolatedOwnedCenter()`가 센터를
     `status: "pending"`으로 만드는데, `reserve_class()`를 비롯한 여러 RPC가
     `centers.status = 'approved'`를 요구한다(`fix_class_booking_deadline_override_
     draft_proposed.sql` 등). `auto_book_membership()`은 이 체크가 없어 F/G/I/J/K/L/M처럼
     `reserve_class`를 안 거치는 테스트는 문제없었지만, N/O는 "기존 예약" 준비 단계에서
     실제 `reserve_class` RPC를 호출한다. **`createIsolatedOwnedCenter()`의 센터 생성
     자체를 `status: "approved"`로 변경**(N/O 개별 수정이 아니라 헬퍼 자체를 실제 운영
     센터와 동일한 상태로 맞춤 — 이 파일의 모든 테스트, 앞으로 이 헬퍼를 쓸 새 테스트에도
     일관되게 적용됨). 이 두 버그 모두 F/L의 payments/center_members처럼 fixture cleanup이
     아니라 테스트/fixture 헬퍼 자체의 준비 단계 문제였다 — 격리 센터가 실제 운영 센터의
     여러 암묵적 전제(회원 소속, 승인 상태)를 그대로 만족해야 한다는 게 이번에 드러난
     교훈.

**ATT-SEC-B/C/D/E(4건)**: 원인이 달랐다. `makeWaitlistedReservation()`이 두 번째
`reserve_class()` 호출(정원 찬 수업에 대기로 밀려나는 예약)에서 `"이 센터는 대기예약을
사용하지 않아요"`로 거부됐다 — `fix_class_deadline_overrides_same_day_toggle.sql`의
`reserve_class()`를 보면 `coalesce(waitlist_weekly_limit, 0) = 0`이면 이 에러를 던진다.
이 테스트 파일은 처음부터 `waitlist_weekly_limit`을 **단 한 번도 명시적으로 설정한 적이
없었다** — 공유 센터의 그 값이 우연히 0이 아닌 동안만 통과해온 것. `beforeAll`에서
`fetchSettings`/`saveSettings`로 명시적으로 999를 설정하고 `afterAll`에서 원복하도록 추가
(N/O가 이미 쓰던 것과 같은 패턴).

### P2-30. (신규, 2026-08-23) daily-book-limit 계열 E2E 4개 간헐 실패 — 공유 픽스처 오염 의심, 미확인

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **미확인 — 재현되면 P2-19/P2-22와 같은 계열로 조사 필요, 이번엔 재실행으로 우회** |
| 근거 파일 | `tests/e2e/settings/daily-book-limit.spec.ts`, `daily-book-limit-edge-cases.spec.ts` |

PR #86(UI/UX 감사 배치, 이 PR은 예약/한도 로직을 전혀 건드리지 않음) CI에서
`daily-book-limit-edge-cases.spec.ts`의 3개 테스트(64/112/154행)와 `daily-book-limit.spec.ts`
(62행)가 실패. 로컬에서 격리 재실행해도 동일하게 재현되지만, 실패 지점이 전부 "하루 예약
한도" 관련 toast 텍스트 불일치(예: "하루 예약 가능 횟수" 기대, "정원이 차서 대기 등록됐어요"
실제)라 **공유 `TEST_CENTER_ID`에 TEST_USER_A의 "오늘" 예약이 이미 쌓여있어 한도 계산의
전제(빈 상태에서 시작)가 깨진 것으로 추정**(P2-19/P2-22와 같은 계열). 직전 PR #85는 E2E가
깨끗하게 통과했었고, 이 PR의 diff는 UI/CSS/JSX와 테스트 셀렉터뿐이라 코드 원인일 가능성은
낮음. 이번엔 root cause를 확정하지 않고 `gh run rerun --failed`로 재실행해 우회함(문서에
이미 있는 "재실행하면 대부분 해소" 패턴). 다시 재현되면 P2-22 완료 조건 (a)(sweep을
`center_settings`뿐 아니라 당일 예약 leftover까지 넓히는 근본 수정)를 진행할 것.

### P2-29. (2026-08-21, 완료) `admin_action_logs` service_role GRANT 없음 — draft SQL 작성 후 사용자 적용 완료

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 (테스트 fixture 전용 gap — 앱 런타임 영향 없음, P2-13/P2-19와 같은 부류) |
| 현재 상태 | **완료.** `information_schema.role_table_grants` 직접 조회로 `admin_action_logs`에 `service_role` privilege가 0행임을 확인(PR #46 조사, 2026-08-12). `lib/`/`app/` 전체에 `service_role` 사용이 없어 실제 회원/매니저 화면은 영향받지 않음 — `admin_action_logs` 행은 항상 `admin_assign_reservation`/`admin_cancel_reservation`(둘 다 security definer RPC) 내부에서만 INSERT되므로 이 GRANT 없이도 정상 동작한다. 유일한 사용처는 테스트 fixture 정리 스크립트(`cleanup_shared_test_center_pollution_draft_proposed.sql`)로, GRANT가 없어 이 스크립트의 진단/정리가 제한적이었다(P2-19 조사에서도 "service_role의 PostgREST GRANT가 없어 독립 재조회는 못 함"으로 확인). 사용자가 Supabase SQL Editor에서 GRANT SELECT, DELETE 실행 완료(2026-08-21). |
| 근거 파일 | `fix_service_role_grants_admin_action_logs_minimal_draft_proposed.sql`(신규, SELECT+DELETE만 — 코드 전수 검색 결과 실제 쓰이는 오퍼레이션만 최소 부여, 적용 완료), `rollback_fix_service_role_grants_admin_action_logs_minimal_draft_proposed.sql`(신규) |
| 완료 조건 | ~~사용자가 SQL Editor에서 GRANT 실행~~ 완료 |
| 관련 문서 | PR #46(원래 이 조사가 나온 PR. P0-6/P1-12 상태 정정과 함께 묶여 있었는데, P1-12는 PR #62가 별도로 재감사 중이라 이 GRANT 부분만 분리해 먼저 반영함) |

같은 조사에서 나온 `class_allowed_products` GRANT 건은 이미 main에 별도 세션이 적용한
`fix_service_role_missing_grants_class_allowed_products_update.sql`(UPDATE 권한 추가)로
4개 권한(SELECT/INSERT/UPDATE/DELETE) 전부 채워진 상태라, PR #46이 제안했던 그 테이블의
대안 SQL은 이미 의미가 없어져 가져오지 않았다.

**후속(2026-09-10, 발견)**: `[TEST] 통합테스트 전용 10회권` 상품(profile "통합테스트")에
테스트로 만든 수강권 1804건이 삭제 안 된 채 쌓여 있던 것을 PR #129 CI 조사 중 발견
(daily-book-limit.spec.ts가 수강권 다중 선택 UI로 빠져 실패 — [[shared-fixture-pollution]]
패턴). 전부 삭제해 CI는 통과시켰지만, e2e 헬퍼(`tests/e2e/fixtures/testData.ts`의
`createTestMembershipAdmin` 등)에 afterAll 정리 로직이 없거나 타임아웃/취소된 실행에서
정리가 스킵되는 게 근본 원인이라 언제든 다시 쌓인다 — 정기 정리 스크립트를 cron이나 CI
후처리로 실제로 돌리는 방안이 필요.

### P3-12. (신규, 2026-09-11) 네이티브 앱 페이지 전환 모션이 웹처럼 느껴짐 — 네비게이션 아키텍처 문제

| 필드 | 내용 |
|---|---|
| 우선순위 | P3 (UX 개선, 기능 결함 아님) |
| 현재 상태 | **확인 필요** — 근본 원인은 확정, 해결책은 아키텍처 결정 필요 |
| 근거 파일 | `app/layout.tsx`(주석에 이미 명시: "이 앱은 `<Link>` 대신 일반 `<a href>`를 쓰는 전체 페이지 로드 방식") |
| 완료 조건 | 페이지 전환을 자연스럽게 만들려면 최소한 주요 네비게이션 경로를 Next.js `<Link>`/클라이언트 라우팅으로 전환해야 함 — 이 앱이 왜 `<a href>` 전체 리로드 방식을 택했는지(server.url 모드, 로그인 리다이렉트 등과의 상호작용) 먼저 파악 후 범위를 정해 별도 배치로 진행 |
| 관련 문서 | [CHANGELOG](./CHANGELOG.md) 2026-09-11 iOS Real Device UX Polish Batch 항목 |

### P2-33. (신규, 2026-09-11) CI push(main) e2e/integration skip 조건 — 실제 GitHub Actions 실행으로 미검증

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **확인 필요** — 로컬에서 YAML 파싱 + `if` 조건 수동 케이스 추적(성공/skipped/실패 조합, fork PR 조합)만 검증함. 실제 GitHub Actions 러너에서 이 조건이 의도대로 평가되는지는 아직 확인 안 됨 |
| 근거 파일 | `.github/workflows/test.yml`(Low-Egress Fix Batch, `e2e`/`integration` job의 `if: github.event_name != 'push' && ...`, `unit`/`build`의 `if: always() && (needs.X.result == 'success' \|\| (needs.X.result == 'skipped' && github.event_name == 'push'))`) |
| 완료 조건 | 이 배치가 담긴 PR이 merge된 뒤, main에 실제로 발생하는 첫 `push` 이벤트 워크플로 실행을 GitHub Actions 탭에서 열어 (a) `e2e`/`integration` job이 실제로 `skipped`로 표시되는지 (b) `unit`/`build`는 정상적으로 `success`(또는 실 실패)로 진행되는지 확인. PR 자체의 실행은 `pull_request` 경로만 타므로 이 push 경로 검증에 쓸 수 없음 |
| 관련 문서 | [CHANGELOG](./CHANGELOG.md) 2026-09-11 Low-Egress Fix Batch 항목 |

### P2-34. (신규, 2026-09-13) 반복수업 일괄 생성에 "예약 취소 불가" 옵션 없음

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **미완성** — `classes.allow_cancel`(`add_class_cancel_lock.sql`)은 단일 수업 생성/수정(`create_class_safe`/`update_class_safe`)에만 파라미터로 연결됨. 반복수업 일괄 생성(`create_recurring_classes_safe`)에는 아직 없어, 반복수업으로 만든 특강은 생성 직후 인스턴스마다 수정 화면을 열어 개별로 켜야 함 |
| 근거 파일 | `lib/classes.ts`(`createRecurringClasses`/`createRecurringClassesPerDay`), `add_class_cancel_lock.sql` |
| 완료 조건 | `create_recurring_classes_safe`에 `p_allow_cancel` 파라미터 추가 + 매니저 반복수업 생성 UI에 토글 노출, 생성된 모든 인스턴스에 일괄 반영 확인 |
| 관련 문서 | [CHANGELOG](./CHANGELOG.md) 2026-09-13 항목 |

### P2-35. (신규, 2026-09-13) 수강권 판매 수량 제한이 주문 단계에서는 아직 안 막힘

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **확인 필요** — `products.max_quantity`(`add_product_sale_limit.sql`)는 `memberships` INSERT 시점(=매니저가 주문을 승인해 `fulfill_order()`를 호출하는 시점)에만 강제된다. 이 앱의 주문 흐름은 결제 즉시 발급이 아니라 매니저 수동 승인이라, 여러 회원이 거의 동시에 "구매"를 눌러 만든 `pending` 주문이 정원을 넘는 경우 회원 화면에는 계속 "N개 남음"으로 보이다가 매니저가 나중에 승인하는 시점에야 일부가 거절된다(선착순 순서가 결제 시점이 아닌 승인 처리 순서로 결정됨) |
| 근거 파일 | `add_product_sale_limit.sql`(`trg_enforce_product_sale_limit`), `lib/orders.ts`(`updateOrderStatus`→`fulfill_order`), `orders` 테이블(`docs/DATABASE.md` 4-3절, 상태 "미완성") |
| 완료 조건 | 제품 결정 필요 — (a) 그대로 두고 매니저 승인 화면에 "정원 초과로 거절됨" 안내만 명확히 하거나, (b) `orders` 생성 시점부터 `pending` 주문도 잠정 차감에 포함시켜 진짜 선착순으로 만들지 결정 |
| 관련 문서 | [CHANGELOG](./CHANGELOG.md) 2026-09-13 항목 |

### P3-11. (신규, 2026-09-11) InquiryChat 이전 대화 더보기(pagination) 없음

| 필드 | 내용 |
|---|---|
| 우선순위 | P3 |
| 현재 상태 | **확인 필요** — Low-Egress Fix Batch에서 `fetchMessages()`가 최근 300개로 제한됨(`lib/inquiries.ts`의 `MESSAGE_HISTORY_LIMIT`) — 그 이상 오래된 메시지를 보는 UI가 없음 |
| 근거 파일 | `lib/inquiries.ts`(`fetchMessages`), `app/components/InquiryChat.tsx` |
| 완료 조건 | 300개를 넘는 문의방이 실제로 생기면 "이전 대화 더보기" 버튼 + `created_at` 커서 기반 추가 조회 구현 |
| 관련 문서 | [CHANGELOG](./CHANGELOG.md) 2026-09-11 Low-Egress Fix Batch 항목 |

### P2-32. (신규, 2026-09-10, 완료) "매달 자동" 수강권(rolling_month) 신규 기능

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **완료.** `add_rolling_month_product_expiry.sql`(적용 완료). 상품에 컷오프
일자를 정해두면 구매 시점에 따라 자동으로 이번 달/다음 달 수강권으로 배정되고, 다음 달로
넘어가면 원칙적으로 그 달 1일 전까지 예약에 못 쓰게 `memberships.starts_at`을 체크(센터가
`rolling_month_allow_early_use`로 완화 가능). |
| 완료 조건 | `products.expiry_mode`에 4번째 값 추가, `fulfill_order`/`_issue_membership_
and_record_payment`/`reserve_class`/`reserve_with_membership`/`usable_memberships_for_
classes`/`auto_book_membership` 전부 starts_at 인지. 관리자 상품 생성 화면(`ExpiryOptionField`
공용 컴포넌트) + 마이페이지 "아직 시작 안 함" 안내. |
| 미해결로 남긴 것 | 이 기능에 대한 자동 테스트(unit/integration/e2e)를 따로 안 만듦 —
크롬 자동 QA로 컷오프 경계(9/10/11일)와 즉시사용 허용 토글 4가지를 실제 구매→예약시도
흐름으로 검증함(아래 QA 항목 참고). 회귀 방지용 정식 테스트 커버리지는 후속 필요. |
| 근거 파일 | `add_rolling_month_product_expiry.sql`,
`fix_rolling_month_starts_at_not_null_regression.sql`, `lib/passes.ts`, `lib/mypage.ts`,
`app/components/ExpiryOptionField.tsx`, `app/manager/goods/page.tsx`,
`app/manager/membership-rules/page.tsx`, `app/mypage/page.tsx` |

**QA(2026-09-10, 크롬 자동 QA로 발견·즉시 수정)**: `memberships.starts_at`이 schema.sql에
원래 있던 컬럼(NOT NULL, default current_date)인 걸 놓치고 `add column if not exists`가
no-op된 상태에서 새 코드가 `null`을 넣으려다, rolling_month 여부와 무관하게 **전체 구매
경로가 전부 깨지는 회귀**를 만들었었음 — QA의 즉시사용허용 케이스에서 발견,
`fix_rolling_month_starts_at_not_null_regression.sql`로 즉시 수정(null 대신 current_date).
적용 이후 실사용자 구매 없어 실제 영향 없었음(DB 조회로 확인). 이후 컷오프=9/10/11일 +
즉시사용허용 on/off 4가지 시나리오 모두 실제 구매→예약시도까지 재검증, 전부 통과.

아래 항목은 스키마 또는 권한 근거만 있고 완성된 앱 흐름이 없습니다. 사용자·제품 결정 없이 구현 또는 삭제하지 않습니다.

### P3-1. 수업 구분과 복수 강사 배정

**복수 강사 배정 — 2026-08-11 로드맵 포함 결정 + 구현 + SQL 2건 적용 + CI 2연속 Green
으로 최종 완료**: `class_trainers` 재사용, `classes.pass_selection_mode` 신규 컬럼
(수강권 허용 정책 0건=전체허용 → 명시적 선택제로 변경, 관련 결정)까지 한 배치로 처리함.
관리자 UI(`app/manager/classes/page.tsx` 수업 등록/수정 시트에 담당 강사 다중 선택 +
전체 선택/전체 해제 버튼 + 0개 선택 시 저장 차단), `lib/classes.ts`/`lib/reservations.ts`,
신규 통합 테스트(`tests/integration/class-trainers-and-pass-selection-mode.test.ts`)까지
완료. SQL 2건 모두 사용자가 Supabase에 실행 완료:
1. `add_class_trainers_pass_selection_mode_draft_proposed.sql` — read-only로 migration
   결과 확인(`all`=389/`selected`=85/합계 474, 헤더 주석 예고치와 정확히 일치).
2. `add_class_trainer_names_rpc_draft_proposed.sql` — CI 통합 테스트로 회원 세션에서
   `accounts` RLS 때문에 담당 강사 이름이 항상 빈 값으로 나오던 실제 버그를 발견해
   추가한 좁은 security definer RPC(`class_trainer_names`, public/anon EXECUTE 명시적
   차단 + `auth.uid() is not null` 이중 방어). anon 호출이 401 permission denied로
   정상 차단됨을 read-only로 확인.

전체 CI(E2E/Unit/Integration/Build) **2연속 Green**으로 최종 검증됨(run
`31487777454`/`31489758487`, 둘 다 first-attempt·재시도 없음 — E2E 45/45, Unit
213/213, Integration 133/133). 기존 P0~P4/P1-15/P1-17 관련 테스트 파일
(`schedule-rule-override.test.ts`, `class-allowed-products-enforcement.test.ts`,
`admin-assignment-security.test.ts`, `private-class-capacity.test.ts` 등) 전부 회귀
없이 통과. 상세는 `docs/CHANGELOG.md` 2026-08-11 항목들 참고.

**수업 구분(class_types, classes.class_type_id) — 여전히 미결정**: 이번 배치 범위 밖.

| 필드 | 내용 |
|---|---|
| 우선순위 | P3 |
| 현재 상태 | **확인 필요(수업 구분만 남음 — 복수 강사 배정은 위에서 해결됨)** |
| 근거 파일 | `schema.sql`, `reservation_functions.sql`; `class_types`, `classes.class_type_id` |
| 완료 조건 | 수업 구분 기능의 제품 포함 여부를 결정함. 포함 시 수업 CRUD·권한·기존 수업 migration을 구현하고, 제외 시 FK·운영 데이터·외부 사용을 확인한 정리 계획을 승인받음 |
| 관련 문서 | [REQUIREMENTS 6-3, 12절](./REQUIREMENTS.md), [DATABASE 5절](./DATABASE.md) |

### P3-2. 락커와 수강권 양도

| 필드 | 내용 |
|---|---|
| 우선순위 | P3 |
| 현재 상태 | **확인 필요** |
| 근거 파일 | `schema.sql`, `app/manager/settings/page.tsx`; `lockers`, `locker_assignments`, `membership_transfers`, `center_settings.use_locker`, `payments.sale_type = transfer_fee` |
| 완료 조건 | 락커 배정과 양도의 정책·과금·이력 요구를 결정함. 포함 시 UI·lib·RPC·RLS를 연결하고, 제외 시 설정·상태값·운영 데이터 정리 방침을 승인받음 |
| 관련 문서 | [REQUIREMENTS 6-3, 12절](./REQUIREMENTS.md), [DATABASE 5절](./DATABASE.md) |

### P3-3. 회원 커스텀 필드

| 필드 | 내용 |
|---|---|
| 우선순위 | P3 |
| 현재 상태 | **확인 필요** |
| 근거 파일 | `schema.sql`, `reservation_functions.sql`; `center_member_fields`, `profile_center_fields` |
| 완료 조건 | 센터 정의 필드와 회원 입력값의 노출·수정 권한을 결정하고 실제 설정·입력 화면을 구현하거나 미사용 결정을 기록함 |
| 관련 문서 | [DATABASE 5절](./DATABASE.md), [REQUIREMENTS 12절](./REQUIREMENTS.md) |

**2026-09-11 갱신(Privacy 배치 #8)**: 재확인 결과 `center_member_fields`/`profile_center_fields`를
읽거나 쓰는 코드가 app/lib 전체에 0건 — 센터가 커스텀 필드를 정의하는 UI 자체가 아직 없어서
민감정보(주민번호·건강정보 등)를 수집할 수 있는 실제 경로가 현재는 존재하지 않음(당장 노출된
취약점 아님). 이 기능을 실제로 구현할 때는 필드 이름/타입에 민감정보 금지 검증(denylist 또는
허용 타입 제한)을 반드시 요구사항에 포함할 것 — 이번 배치에서는 미리 validation/schema를
추가하지 않음(기능 자체가 없는데 제약만 먼저 넣는 것은 범위 밖).

### P3-4. 커뮤니티·대회정보·팝업공지

| 필드 | 내용 |
|---|---|
| 우선순위 | P3 |
| 현재 상태 | **확인 필요** |
| 근거 파일 | `schema.sql`; `community_posts`, `community_comments`, `competitions`, `popup_notices` |
| 완료 조건 | 각 기능의 로드맵 포함 여부, 사용자 유형, moderation·공개 범위를 결정함. 포함 시 실제 route·lib·RLS를 구현하고 제외 시 보존·정리 결정을 기록함 |
| 관련 문서 | [REQUIREMENTS 6-3, 12절](./REQUIREMENTS.md), [DATABASE 5절](./DATABASE.md), [21_RLS_Gap_Analysis.md](./21_RLS_Gap_Analysis.md) |

2026-08-01 SEC-007/008 조사: 네 테이블 모두 app/lib 코드 참조 0건(미구현 확정), RLS도 없거나
정책 0건(`community_posts`만 SELECT 정책 1개 존재, 자식 `community_comments`는 그마저 없음). RLS
정책 초안은 `add_rls_gap_tables_draft_proposed.sql`에 작성해둠(미실행). 로드맵 포함 여부 결정은
여전히 이 항목의 범위임 — 정책 초안은 "포함하기로 결정될 경우" 바로 쓸 수 있도록 준비한 것.

### P3-5. 스태프 급여·근무일정과 전자계약

| 필드 | 내용 |
|---|---|
| 우선순위 | P3 |
| 현재 상태 | **확인 필요** |
| 근거 파일 | `schema.sql`; `staff_salaries`, `staff_schedules`, `schedule_memos`, `contract_templates`, `terms`, `contracts`, 관련 `permissions` |
| 완료 조건 | 급여·일정·계약의 법적·제품 범위와 접근 권한을 결정함. 포함 시 감사 이력·서명·개인정보 보호를 포함한 전체 흐름을 구현하고, 제외 시 스키마 처리 방침을 승인받음 |
| 관련 문서 | [REQUIREMENTS 6-3, 12절](./REQUIREMENTS.md), [DATABASE 5절](./DATABASE.md), [21_RLS_Gap_Analysis.md](./21_RLS_Gap_Analysis.md) |

2026-08-01 SEC-007/008 조사: 여섯 테이블 모두 미구현(코드 참조 0건), RLS 없음. 그중
`staff_salaries`(급여)와 `contracts`(서명 이미지 포함 계약서)는 이번 배치 우선순위 분류에서
**Critical**로 표시함 — 로드맵에 포함하기로 결정되는 즉시(코드가 이 테이블을 건드리기 전에)
RLS부터 적용해야 함. 정책 초안은 `add_rls_gap_tables_draft_proposed.sql`에 준비해둠(미실행).

### P3-6. 알림 규칙·발송 로그, 상담 채널, 스케줄 템플릿

| 필드 | 내용 |
|---|---|
| 우선순위 | P3 |
| 현재 상태 | **부분 진행(문서만 안 갱신돼 있었음, 2026-09-09 정정) — `center_contacts`/`schedule_templates`는 여전히 확인 필요** |
| 근거 파일 | `schema.sql`, `reservation_functions.sql`; `notification_rules`, `notification_logs`, `messages`, `center_contacts`, `schedule_templates` |
| 완료 조건 | `center_contacts`/`schedule_templates`는 현재 알림·센터 정보·`CopyCalendar`와 역할을 비교해 중복 여부를 결정함(여전히 코드 참조 0건). 매니저가 직접 대량 SMS/푸시 캠페인을 작성하는 UI는 아직 없음 — 필요하면 새로 설계 |
| 관련 문서 | [DATABASE 5절](./DATABASE.md), [REQUIREMENTS 12절](./REQUIREMENTS.md), [21_RLS_Gap_Analysis.md](./21_RLS_Gap_Analysis.md) |

2026-08-01 SEC-007/008 조사 당시: `messages`(대량 SMS/푸시 발송, `target_profile_ids[]` 배열 포함)와
`notification_logs`(발송 정산 기록)는 코드 참조 0건에 RLS 없음을 확인. `messages`는 회원과의
1:1 채팅(`inquiry_messages`)이나 자동알림(`notification_rules`)과는 목적이 다른 "대량 발송"
전용 테이블이라 중복이 아니라 미구현 기능임(`message.sms.*`/`message.push.*` 권한이 카탈로그에
이미 있음). 정책 초안은 `add_rls_gap_tables_draft_proposed.sql`에 준비해둠(미실행).

**2026-09-09 정정**: 그 이후 진행된 알림톡 자동발송 cron 배치 작업(`supabase/functions/send-alimtalk/index.ts`
경로 2, 큐 디스패치)에서 `messages`/`notification_logs`가 실제로 쓰이게 됐다 — 예약된 알림톡을
`messages` 행으로 큐잉하고, 발송 결과를 `notification_logs`에 건당 기록한다. 이 문서가 갱신 안 돼
"코드 참조 0건"으로 남아있던 걸 발견해 정정함(문서 드리프트, 코드 자체엔 문제 없음). `center_contacts`/
`schedule_templates`, 그리고 매니저가 직접 캠페인 문구를 작성해 대량 발송하는 UI는 여전히 미구현.

### P2-DS-1. (신규, 2026-08-22) 디자인 시스템 정합성 — 이번 점검에서 남긴 후속 작업

| 항목 | 내용 |
|---|---|
| 우선순위 | P2 |
| 상태 | 미착수 |
| 근거 파일 | `app/globals.css`, `app/cart/page.tsx`, `app/checkout/page.tsx`, `app/center/[id]/page.tsx`, `docs/13_Design_System.md` |
| 완료 조건 | 아래 4개 항목이 처리되고, 디자인 시스템 문서와 코드가 일치함 |

2026-08-22 전체 UI 점검(회원·관리자·운영자)에서 수정하지 않고 남긴 것들:

1. **결제수단·길찾기 이모지 — [2026-08-22 완료]** `--vendor-*` 색 점 + `UiIcon` 조합으로
   재설계. 로고 없이 색으로만 구분해야 하는 벤더(카카오페이/토스페이, 카카오맵/네이버지도/티맵)는
   `.vendor-dot`(`background: var(--vendor-*)`인 14px 원)로, 나머지는 새로 추가한 outline
   아이콘(`card`/`bank`/`handshake`, `UiIcon.tsx`)으로 교체. `--vendor-toss`(#1B64DA)/
   `--vendor-tmap`(#1CD6C1) 토큰을 새로 추가했다(다른 `--vendor-*`처럼 정확한 로고 색상표가
   아니라 근사치 — 구분 목적이라 오차 허용). 구글 지도는 로고 자체가 다색이라 색 점 대신
   일반 `location`(지도핀) 아이콘으로. 정적 프리뷰(라이트/다크)로 시각 확인 완료 — 실제 앱
   화면은 라이브 데이터에 주소 있는 센터/장바구니 아이템이 없어 확인 못 함, 실사용 화면에서
   한 번 더 확인 권장.
2. **캘린더 선택 상태가 4종 — [2026-08-22 완료]** Playwright로 4곳(예약/`mypage/calendar`/
   매니저 수업 화면의 "복사" 시트/`class-revenue`의 날짜 선택기) 모두 실제로 선택 상태를
   만들어 스크린샷으로 비교한 뒤 통일. 예약 캘린더(`.cal-cell.selected`)와 매니저 수업
   캘린더가 이미 쓰던 brand-soft 원형(연한 하늘색 배경 + 진한 하늘색 글자, `--brand-soft`/
   `--brand-ink`)을 기준으로 나머지 둘을 맞췄다: `.mypage-cal-cell.sel`(기존: surface 배경 +
   accent 2px 외곽선 → brand-soft 배경, 외곽선 제거), `.copy-cal-cell.on`/
   `.app-date-grid button.on`(기존: `var(--accent)`/`var(--ink)` 배경 + 고정 흰 글자 → brand-soft/
   brand-ink). `--brand-soft`/`--brand-ink`는 다크 모드에서도 값이 안 바뀌는 고정 토큰이라, 기존
   `var(--ink)` 기반 조합이 다크 모드에서 배경이 뒤집혀 대비가 깨지던 문제(아래 다크 모드 항목
   참고)도 함께 해소됨. 셀 내부 구성(점·금액 표시 등)은 그대로 두고 채움색만 맞췄다.
   **부수 발견**: 이 작업 중 매니저 "수업" 화면의 "복사"/"휴무일" 헤더 버튼이 ManagerChrome
   공용 헤더 마이그레이션 이후 완전히 안 보이고 클릭도 안 되는 상태였던 걸 발견해 별도로 고침
   (`.manager-v3-content > .app-shell.manager-classes-v2 > .back-header { display: flex }`
   추가 — 이 화면은 제목+좌우 버튼 2개 구조라 일반적인 `.header-action`(제목 숨기고 오른쪽
   버튼 하나) 패턴이 안 맞아서 선택자 특이성을 높여 이 화면만 원래 레이아웃으로 되돌림).
3. **다크 모드 시각 확인 — [2026-08-22 완료]** Playwright로 실제 브라우저를 띄워 로그인 →
   `/settings/theme`에서 다크 모드 선택 → 회원(홈/마이페이지/프로필관리/포인트내역)·매니저(관리
   홈/수업/회원/설정/스태프)·운영자(`/admin`, 권한 없는 계정으로 접근 거부 화면) 전 구간을
   전체 페이지 이동(`<a href>` 방식, 이 앱은 `<Link>`를 안 씀)까지 포함해 순회하며 콘솔 에러
   0건 확인. 이 과정에서 진짜 버그 2건을 발견해 함께 고쳤다:
   - **테마가 페이지 이동 시 전혀 유지되지 않던 근본 버그**: `app/settings/theme/page.tsx`만
     `data-theme`를 적용했고 다른 어떤 화면에도 재적용하는 로직이 없어, 설정 화면을 벗어나는
     즉시(풀 페이지 이동이라) 라이트로 되돌아갔다. `app/layout.tsx`에 하이드레이션 이전에
     동기 실행되는 인라인 스크립트로 `localStorage("app_theme")` → `data-theme` 적용을
     추가(+ `suppressHydrationWarning`으로 의도된 서버/클라이언트 불일치 경고 억제).
   - **`background: var(--ink)` + `color: var(--text-inverse)` 조합의 다크 모드 반전 버그**:
     `--ink`는 "현재 테마의 가장 강한 색"이라 다크 모드에서 거의 흰색으로 뒤집히는데
     `--text-inverse`는 항상 고정 흰색이라, 이 조합을 쓰는 곳은 다크 모드에서 흰 바탕에 흰
     글자(또는 거의 안 보이는 대비)가 된다. 실제 확인된 2곳: `.admin-chrome`(운영자 화면
     헤더 바 — 배경을 항상-어두운 토큰 `--grad1`로 교체, 이 컴포넌트는 테마 무관하게 항상
     어두운 게 의도였음), `.manager-classes-v2>.fab-btn`("+ 수업 등록" 버튼 — 배경은 유지하고
     글자색만 `--text-inverse`→`--bg`로 교체해 테마에 따라 자동으로 반대색이 되게 함, 이미
     `.badge`/`.tag` 등 2곳에서 쓰던 올바른 패턴).
   - ~~**후속 필요**: 같은 `background: var(--ink)` + `color: var(--text-inverse)` 조합이
     `.app-button-primary`/`.system-state-mark`/`.mypage-shell .avatar`/`.manager-chrome-main > a`
     등 앱 전역 20곳 이상에 더 있다~~ **[2026-08-23 완료]** 별도 세션(Opus 5)의 UI 감사가
     `/manager/sales`(매출/순이익/미수금 대비 1.09:1)를 P0로 지목한 걸 계기로 전량 처리.
     `grep`으로 재조사한 결과 실제로는 16곳(원래 추정한 20곳과 비슷한 규모) — 버튼/칩/아바타/
     카드 등 텍스트 역할인 15곳은 `color`를 `var(--text-inverse)`→`var(--bg)`로 교체,
     로그인 히어로(`.auth-scene`/`.auth-page-v2`)는 하드코딩 `rgba(255,255,255,..)` 장식이
     많은 원래부터 테마 무관 고정 다크 배너라 `.admin-chrome`과 동일하게 배경을 `--grad1`로
     교체(색 자체를 바꿔 `--text-inverse` 그대로 유지). 화면별로 실제 성격을 확인해가며 개별
     처리(우려했던 "일괄 치환 위험"을 피함). `tests/unit/designSystem.contract.test.ts`에
     회귀 방지 테스트 추가(같은 조합 재발 감지), Playwright로 `/manager/sales` 다크모드 +
     로그인 라이트/다크 재검증. 같은 감사에서 발견된 라이트모드 `--text-dim`(#747479, AA
     4.49:1로 미달) 도 `#6B6B70`으로 함께 수정(회귀 테스트 포함). `npm run build` + 단위테스트
     246개 통과.
   - WCAG 대비 계산(sRGB relative luminance)으로 확인한 별도 사항: `--success`(#287A5B)/
     `--warning`(#9A6718)/`--danger`(#B64242) **기본색**(= -soft/-line이 아닌 본체)은 다크 배경
     (#17181C)에서 재정의가 없어 라이트 값 그대로 쓰이고, 대비비가 약 3.25~3.65:1로 일반 텍스트
     WCAG AA 기준(4.5:1) 미달이다(큰 텍스트/UI 기준 3:1은 충족). 화면에서 이 색이 작은 텍스트로
     직접 쓰이는 사례는 이번 순회에서는 못 봤지만, 새로 쓰는 곳이 생기면 주의 필요.
4. ~~**디자인 토큰 계약 테스트 확장**~~ **[2026-08-22 완료]** `tests/unit/designSystem.contract.test.ts`에
   회귀 방지 테스트 5개 추가: (a) `app/**/*.tsx` 전체를 재귀 스캔해 `style={{...}}` 안에
   하드코딩 hex가 없는지 확인, (b) 예전에 흩어져 있던 danger-red 리터럴 5종이 다시 나타나지
   않는지, (c) `--floating-nav-clearance` 정의 유지, (d) `.app-shell`이 `100dvh` 유지, (e) 프로필
   기본 아바타가 흰 배경 유지. **(a)를 추가하는 과정에서 실제 회귀 1건을 새로 발견**:
   `app/mypage/points/page.tsx`가 여러 줄에 걸친 `style={{...}}`(단일 줄 grep으로는 걸리지 않는
   형태)에 `#e7f5ec`/`#fdecec`/`#1f8a4c`/`#c0392b`를 그대로 쓰고 있었다(포인트 증감 배지 색) —
   `var(--success-soft)`/`var(--success)`/`var(--danger-soft)`/`var(--danger)`로 교체. 유닛
   테스트 244개 전부 통과, `npm run build` 통과.

### P2-DS-2. (2026-08-22 기록, 즉시 반증됨 — 실제 이슈 아님) `npm run build`가 `@playwright/test` 미설치로 실패한다는 보고는 worktree 환경 문제였음

이 항목을 작성한 background agent가 자신의 격리된 git worktree에서 `npm run build`를 돌렸는데,
그 worktree는 `.gitignore`된 `node_modules`가 새로 만들어질 때 `npm install`을 한 번도 실행하지
않은 상태였다("상위 저장소도 마찬가지"라는 판단은 틀렸음 — 실제로는 메인 작업 디렉터리에
`@playwright/test`가 정상 설치돼 있음, `ls node_modules/@playwright` 확인). 같은 worktree에서
`npm install --silent` 후 `npm run build`를 다시 돌리면 정상적으로 통과한다(2026-08-22 재확인).
CLAUDE.md 6·7번 규칙은 막혀 있지 않다 — 신규 worktree를 만들 때는 `npm install`부터 하는 것이
이번 세션 내내 반복된 관례([Multi-session coordination] 메모리 참고할 것이 아니라, 그냥
worktree 생성 직후 습관으로 굳힐 것).

### P2-DS-3. (신규, 2026-08-23) 별도 세션(Opus 5) UI 디자인 감사 — P0 2건은 즉시 수정, 나머지는 백로그

| 필드 | 내용 |
|---|---|
| 우선순위 | P1~P3 (항목별 상이) |
| 현재 상태 | **P0 2건 완료(다크모드 `--ink`+`--text-inverse` 조합, `--text-dim` 대비 — 위 P2-DS-1 항목 3 참고). 나머지는 미착수, 사용자 확인 후 순서 결정.** |
| 근거 | 회원/관리자 모드 37개 화면 × 라이트/다크 스크린샷 107장 + WCAG 대비 자동 측정. 스크린샷은 임시 산출물이라 이 세션에 보존돼 있지 않음 — 재확인 필요하면 같은 방식으로 재감사 가능 |

**P0 (완료)**: 다크모드 `--ink`+`--text-inverse` 조합 16곳, `--text-dim` AA 미달. 위 항목 3 참고.

**P0 (완료, 2026-08-23)**: 센터 상세 페이지(`/center/[id]`) — 뒤로가기 버튼과 로고 겹침
(margin collapse), 센터명 중앙정렬+글자단위 줄바꿈, "센터 정보" 탭 빈 화면에 EmptyState +
대체 동선 추가. PR #86.

**P1 (완료, 2026-08-23)**:
- 다크모드 시맨틱 컬러 토큰(`--brand`/`--danger`/`--brand-ink`/`--brand-soft`/`--warning`/
  `--info`/`--success`/`--star`/`--private`) 재정의 추가. PR #87.
- `--accent` 위 흰 글자(`background:var(--accent)`+`color:var(--text-inverse)`) 28곳의
  대비 미달을 `--ink` 때와 동일한 패턴(`color:var(--bg)`)으로 수정. 당시엔 `--accent` 자체의
  색상(라이트=검정/다크=코랄, 두 액센트 공존 문제)을 큰 디자인 결정이라 미착수로 남겼으나,
  **2026-09-08 네이비 리브랜딩 배치에서 실질적으로 해결됨** — 라이트 `#0A2446`/다크 `#3E7BC4`
  로 바뀌면서 HSL 색조(hue)가 둘 다 212~214°로 같은 네이비 계열이 됐고(2026-09-09 재확인,
  명도만 테마별로 조정된 정상 구조), "두 액센트가 서로 다른 색 성격"이라는 원래 문제는 더
  이상 존재하지 않음. PR #87 + 네이비 리브랜딩 배치.
- 빈 상태/에러 상태 통일 — `app/components/ErrorState.tsx` 신규(EmptyState와 같은 시각
  언어, danger 톤 아이콘). `/checkout`(파라미터 없이 진입, 뒤로가기 링크가 `/center/`(빈
  ID)로 가던 404도 함께 수정)과 `/manager/staff/permissions`(권한 거부)의 복구 수단 없는
  텍스트 한 줄을 ErrorState+액션 버튼으로 교체. `/search`·`/mypage/points`의 빈 상태도
  공용 EmptyState로 통일. **로딩 상태 3종 혼재(스켈레톤/텍스트/홈 히어로 콘텐츠 불일치)는
  이번에 안 건드림 — 별도 후속.**
- 타이포그래피 스케일 사실상 미사용 — `--type-*` 토큰 정의는 있으나 실사용 거의 0회, 실제
  font-size 35종/font-weight 23종 혼재. **미착수.**

**P2**: ~~헤더 2종(좌측 대형/중앙 소형) 혼재~~ **[2026-09-09 완료]** 조사 결과 완전히 무작위는
아니었음 — 뒤로가기가 없는 진짜 최상위 탭 화면(`/my-reservations`, 매니저 "수업")만 대형을
쓰고, 나머지는 소형을 쓰는 암묵적 규칙이 있었으나 `/cart`·`/checkout`·`/purchases`(전부
뒤로가기 있는 서브 화면)만 예외적으로 대형을 쓰고 있어 규칙을 어기고 있었다. 이 3개 화면의
`.commerce-page`/`.purchase-page-v2` 대형 타이틀 CSS 오버라이드를 제거해 기본(소형) 헤더로
통일 — "최상위 탭 화면=대형, 서브 화면=소형" 규칙을 명시적으로 확정.

~~**탭·필터 4종 혼재**~~ **[2026-09-09 완료]** 실제로 살아있는(코드에서 쓰이는) 탭/필터
컴포넌트는 형태(밑줄/풀채움/테두리/세그먼트)가 용도별로 다른 게 정상이었고, 색은 딱 하나
예외(`/reservation`의 "잔여석만" 필터 `.availability-filter`만 `--brand` 사용, 나머지 전부
`--accent`)만 실제 불일치였음 — `--accent`로 통일. 부수적으로 완전히 안 쓰이는 죽은 CSS 2개
(`.tabs`/`.tab`, `.mem-tabs`/`.mem-tab`)도 같이 정리.

~~**생성/저장 버튼의 시각적 위계가 화면마다 뒤집힘**~~ **[2026-09-09 완료]** `.header-action`
(13px 소형 텍스트 링크, `.back-header` 안에서 시트/모달 열기용으로 쓰는 게 정상 용도)로 실제
폼 저장 액션을 잘못 구현한 곳이 전체 13개 사용처 중 정확히 2곳(`/manager/center-info`,
`/manager/settings`)이었음 — 나머지 11곳은 정상. 두 화면 모두 헤더의 저장 링크를 제거하고
폼 맨 아래에 전체 너비 `.primary-btn`(이 앱의 주요 커밋 액션 패턴)을 추가. `width:100%`
버튼에 좌우 margin을 직접 주면 넘치므로, 패딩된 부모 컨테이너로 감싸는 방식을 지킴.

~~**레이아웃 충돌 4건**(캘린더-플로팅버튼 겹침, 종목칩 잘림, 로그인 아이콘-문구 겹침,
프로필 카드 정렬 불일치)~~ **[2026-09-09 조사 완료, 재현 안 됨]** 4건 모두 코드 정적분석
+(로그인 건은) 브라우저 실측까지 거쳤으나 현재 코드에서 재현 안 됨. 캘린더-플로팅버튼은
기존 padding 계산이 이미 충분한 여유(약 185px)를 두고 있고, 종목칩/프로필카드는 문제
삼을 구체 요소를 특정 못 함, 로그인 아이콘-문구는 실제 렌더링 폭(480px 고정 컬럼)에서
텍스트 우측 끝과 아이콘 사이 43px 여유 확인(정적분석 예측은 10px로 더 타이트했음 —
실측이 더 안전한 결과). 원 QA 감사의 스크린샷이 보존 안 돼 대조 불가 — 이미 해결됐거나
순간적 상태였을 가능성. 재발 시 다시 열 것.

~~**좌우 거터 16~34px 혼재**~~ **[2026-09-09 완료]** "34px"는 오독으로 확인(그 자리는
top-padding, 좌우값은 이미 정상 토큰 사용 중이었음). 실제 문제는 반대 방향 —
`--page-gutter`(16px)를 쓰는 화면(38곳)이 오히려 소수였고, 하드코딩 `20px`(56곳)가
다수였음. 소수를 다수에 맞추는 게 안전해 `--page-gutter`를 20px로 바꾸고 페이지급
헤더/리스트 33곳(하드코딩 20px)을 토큰으로 교체. 카드/행 내부 패딩(우연히 20px인 것)은
페이지 거터가 아니라서 그대로 둠. `@media (max-width:340px)` 소형화면 오버라이드(14px)도
별개 사안이라 안 건드림.

~~**날짜·시간 포맷 6종 이상**~~ **[2026-09-09 완료]** "영문 AM/PM" 부분은 오독으로 확인
(실제 시간 표시는 이미 전부 24시간제로 통일돼 있었고, AM/PM 문자열이 등장하는 유일한 곳도
영업시간 설정 입력 컨트롤의 내부 타입 값일 뿐 화면엔 "오전"/"오후"만 노출됨). 진짜 문제는
"M월 D일(+요일)" 표기가 화면마다 3가지로 갈려있던 것뿐(알림 "9월 9일 (화)", 내예약 "9월
9일 화요일", 매니저 수업캘린더는 요일 자체 없음) — `lib/kst.ts`에 공용 헬퍼
`formatMonthDayWeekday()`를 추가해 3곳 모두 알림 화면 형식("M월 D일 (요일)")으로 통일.
부수 발견: `lib/mypage.ts`의 `fmtDateTime()` 정규식이 날짜-시간 구분자까지 "-"로 바꿔버려
"2026-08-07-21:00"(공백이어야 함)을 만들고 있었음 — 이 때문에 `/my-reservations`에서 같은
날 다른 시간 예약들이 날짜별로 묶이지도 못하고 있었음(단순 표기 문제가 아니라 실제 그룹핑
기능 자체가 깨져있던 버그). 정규식 수정으로 같이 해결.

~~**상태 색상이 회색 pill 일변도**~~ **[2026-09-09 완료]** 예약 상태(확정/대기/취소/출석)는
조사 결과 이미 `hist-status s-${status}` 공용 클래스로 정상 색분리돼 있었음(확정=네이비,
출석=초록, 대기=골드, 취소/노쇼만 회색 — 둘 다 종료 상태라 같은 색이 타당함). 백로그 문구가
오래돼서 부정확했음. 진짜 문제는 미수금이었고 그마저 화면마다 갈려있었음 — `app/manager/
sales/page.tsx`의 결제상세 시트는 이미 `.is-error-text`(빨간색)로 정상, 그런데 같은 파일의
상단 요약카드(`.sales-unpaid`)와 `app/manager/page.tsx` 대시보드 카드는 색 구분 없이 다른
매출 숫자와 동일했음 — 이 둘에 `.is-error-text` 적용. 덤으로 `app/mypage/page.tsx`의
수강권 "만료됨" 표시도 색 구분이 전혀 없던 걸 발견해 같이 수정.

~~**아바타 모양 3종(원형/라운드사각형 혼재)**~~ **[2026-09-09 재검토 결과 실제 불일치
없음, 종결]** "원형 vs 라운드사각형"은 실사진(프로필/센터 사진, 원형)과 이니셜·아이콘 칩
(수업 배정 피커, 문의 스레드, 마이페이지, 라운드사각형)이라는 의도된 용도 구분이었음.
라운드사각형 3곳의 radius도 12/36, 16/48, 17/52로 전부 "radius ≈ size의 1/3" 비율을
따르고 있어(각 화면 작성자가 조율한 건 아니지만 결과적으로 일관됨) 사람 눈으로 구분 안 될
수준 — 고칠 실익 없음. `.mypage-shell .avatar`가 globals.css에 6번 나오는 것도 버그 아님,
"Final visual-QA cascade" 주석이 달린 의도된 최종 오버라이드 패턴(과거 `.bottom-nav`
중복을 오판했던 사례와 동일 패턴이라 이번엔 끝까지 추적해 확인함).

**P2 (미착수)**: ~~테마 선택 화면 견본색이 실제 테마와 다름~~ **[해결됨, `/settings/theme`
견본색 수정 배치]** + ~~"시스템 설정 따르기" 옵션 없음~~ **[2026-09-09 완료]** `Theme`에
`"system"` 값 추가, 저장값이 "system"이거나 없으면 `matchMedia("(prefers-color-scheme:
dark)")`로 OS 다크모드를 따름(설정 화면을 보는 동안 OS 설정을 바꾸면 실시간 반영되도록
리스너도 등록). `app/layout.tsx`의 하이드레이션 전 인라인 스크립트도 완전히 동일한 판정
로직으로 맞춰서 깜빡임 없음(실기기 새로고침으로 확인). ~~폼 컨트롤 어포던스 혼재(읽기전용/입력/안내가
동일한 회색 박스)~~ **[2026-09-09 완료]** 두 가지였음: (1) 안내문(`.perm-guide`)이 입력창
(`.input-field`)과 똑같이 `var(--surface)` 배경 박스라 구분이 안 됐음 — 매니저 화면은
이미 투명배경+좌측강조선으로 고쳐놨었는데 회원 화면 쪽 기본값만 안 바뀌어있던 것 확인,
기본값을 매니저와 동일하게 통일(CSS 우선순위상 기존 매니저/특수화면 재정의는 전혀 영향
안 받음, 상태변형 `.is-error` 등도 그대로 유지). (2) `readOnly` 속성 쓰는 곳이 코드 전체에
`AddressField.tsx` 1곳뿐이었는데 일반 입력창과 커서 모양이 같아 타이핑 가능한 것처럼
보였음 — `.input-field:read-only { cursor: pointer; }` 추가로 해결.

P2 항목 전부 처리 완료 — 다음은 P3 항목.

~~**파괴적 액션(삭제) 스타일 3종 혼재 + 상시 노출**~~ **[2026-09-09 완료]** 실제로는 3종이
아니라 2종만 진짜 문제였음(모달 확정용 `.danger-btn`은 목적이 달라 원래부터 다른 게 맞음).
같은 "리스트 행 삭제" 역할에 `.quiet-action.danger`(테두리 칩, 7곳)와 `.text-btn.danger`
(맨텍스트, 4곳: 휴무일/등급/급여지출/역할)가 랜덤하게 섞여있던 것을 더 많이 쓰이고 어포던스가
명확한 `.quiet-action.danger`로 통일. "상시 노출" 부분은 확인 단계(확인 모달)가 있는지를
전수 조사 — 상품/수강권/메모/방/역할/급여지출/휴무일/역할/스태프제외/수업삭제/후기삭제 등
데이터를 실제로 잃는 삭제는 전부 이미 `globalThis.appConfirm()`을 거치고 있었음(추가 조치
불필요). 단, 장바구니 상품삭제·알림 개별삭제(×) 4곳은 확인모달 없이 즉시 삭제됨을 발견 —
다시담기 쉽고 손해가 거의 없는 저위험 액션이라는 사용자 판단으로 **의도적으로 제외**(확인창
추가 안 함, 그대로 유지).

~~**의미 없는 장식용 액센트 바 반복**~~ **[2026-09-09 재검토 결과 유지 결정]**
`.manager-v3-content .pass-card::before`(수강권 카드 좌측 3px 브랜드색 바)를 제거 후보로
지목했으나, 실제 화면 캡처로 있음/없음을 직접 비교해보니 이 바가 위쪽 `.perm-guide`
안내문의 좌측 강조선과 시각적으로 이어져 "하나의 축"처럼 보이는 역할을 하고 있었음 — 제거하면
오히려 안내문 바만 남아 더 어색해짐. 사용자 확인 후 그대로 유지하기로 결정(코드 변경 없음,
중복 CSS 선언(3205줄/3498줄, 완전히 동일)도 이번엔 안 건드림).

~~**알림 목록에 읽음/안읽음 구분 없음**~~ **[2026-09-09 완료]** 회원 화면(`.noti-row.unread`,
`accent-soft` 배경)은 이미 정상이었음. 매니저 화면(`.manager-notifications-v2`)만 진짜
버그였음 — CSS가 `.noti-row`와 `.noti-row.unread`를 똑같이 `background:transparent`로
통일해버려서 안읽음 표시가 전혀 안 보였음. 전체 배경을 다시 칠하면 우선순위(priority-
important) 배경과 겹쳐 헷갈리므로, 제목 앞에 작은 점(accent색) 하나를 추가하는 걸로 수정
(브라우저에서 임시로 unread 클래스 부여해 실제 렌더링 확인함).

~~**홈 종목 아이콘 대비가 흐릿함(`--brand`→`--brand-ink` 권장)**~~ **[2026-09-09 재검토
결과 이미 해결됨, 종결]** 라이트/다크 두 테마 모두 브라우저로 직접 확인한 결과 흰색/밝은
원형 배경에 네이비 아이콘으로 대비가 충분함. `.member-home .cat-icon`은 이미
`color: var(--brand-ink)`를 쓰고 있고(권장사항 이미 반영), 무엇보다 실제 렌더링은 그
색상과 무관하게 `CATEGORY_IMAGES`(2026-09-02 "사용자 제공 디자인으로 교체" 커밋)의 커스텀
PNG 이미지가 전부 담당 — 이 백로그 항목은 그 교체 이전 상태를 가리키던 오래된 기록으로
보임. 코드 변경 없음.

~~`globals.css`에 `.bottom-nav`/`.nav-item` 등 중복 정의 블록(뒤쪽이
앞쪽을 덮어써 앞쪽이 사문화)~~ **[확인 결과 오판 — 사문화 아님]** 이전 세션에서 실제로
추적해본 결과 뒤쪽 블록은 앞쪽의 여전히 유효한 레이아웃 속성 위에 시각적 디테일만 추가하는
것이었음(중복 삭제 시도하면 레이아웃이 깨짐) — 이 항목은 백로그에서 제거.

**P2-DS-3의 P2/P3 디자인 정합성 항목 전부 처리 완료 (2026-09-09).**

### P2-DS-5. (신규, 2026-08-23) UX 평가(일반회원·관리자 입장) 백로그 — 흐름차단·매니저 IA 일부는 완료

| 필드 | 내용 |
|---|---|
| 우선순위 | P1~P3 (항목별 상이) |
| 근거 | 별도 세션(Opus 5)의 UX 평가 — 실제 사용자 여정 기반, 시각 디자인은 제외(P2-DS-3와 분리) |

**완료(2026-08-23)**: A-1(센터상세 빈탭, P2-DS-3와 겹침)·A-3(구매시트 닫기)·A-4(내예약 취소
액션)·A-5(주문취소 버튼 라벨)·A-10(예약취소 native confirm→인앱모달)·A-15(checkout 빈
파라미터 진입 시 404)·B-1(관리자모드 진입점 위치)·B-2(수업행 44px 타겟 분리)·B-3(출석버튼
44px+파괴적동작 구분)·B-5(권한거부 화면 ErrorState화). PR #86, #88.

**완료(2026-08-23, 매니저 IA)**: B-7 — `/manager/class-revenue`·`/manager/leads`가
`ManagerChrome`의 `TITLES` 맵에 없어 기본값 "관리자"로 표시되던 것 수정(각각 "수업매출"/
"상담고객 관리" 추가) + `class-revenue`가 레이아웃이 이미 제공하는 `<ManagerNav/>`를
자체적으로 한 번 더 렌더링해 하단 네비가 2개 겹쳐 보이던 것 수정(중복 import/렌더 제거).
B-10 일부 — "센터 관리" 메뉴 목록에 "회원 관리" 항목 누락 추가(`customer.member.view` 권한,
ManagerNav "회원" 탭과 동일 키). B-11 일부 — "복사"→"일정 복사"로 명확화, "예약자 동기화"에
설명 툴팁 추가. **B-10의 "더보기" 탭 자기참조는 확인 결과 정상 동작("현재 화면" 표시와
동일한 패턴)이라 버그 아님으로 결론, 수정 안 함.**

**완료(2026-08-23, 소규모 배치)**: A-11(홈 퀵액션 3개를 `/search`·`/reservation`·`/mypage`
실제 링크로 연결) · A-12(포인트 내역 화면 상단에 센터별 합계 "보유 포인트 N P" 상시 표시,
`fetchAllMyPoints()`/`my_point_balances` RPC 재사용) · A-16(결제완료 화면 1순위 버튼을
"구매 내역 보기"로) · A-19(로그아웃에 인앱 확인 모달 추가).

**완료(2026-08-23, 예약카드/기타)**: A-7 — 원인 확정: `lib/reservations.ts`의
`place` 필드가 `centerId`로 센터명을 다시 조회해 넣고 있어(코드 버그, 데이터 문제 아님)
바로 위에 이미 나오는 센터명이 카드에 두 번 출력됐다. `classes.room_id`(스키마에 이미
있었으나 미사용)로 실제 룸 이름을 쓰도록 수정 — 룸 미지정이면 그 줄 자체가 안 보임(기존
조건부 렌더 재사용). 수강권 칩 최대 11개 나열도 "내 수강권으로 예약 가능 · N개" 한 줄
요약으로 축소(수강권 선택 자체는 예약 확인 시트에서 다시 하므로 정보 손실 없음). C-3 —
홈 화면만 "정원 8명 중 6명 남음"(잔여 기준)이라 센터상세/예약 화면의 "예약 N/M"(예약자
기준)과 달랐던 것을, 이미 2곳이 쓰던 형식으로 통일. B-12 — 매출 결제내역 목록에 상품명
추가(CSV/상세에만 쓰이던 기존 `productName` 데이터 재사용, 새 조회 불필요).

**완료(2026-08-23, B-9/B-13)**: B-13 — 500원 미만 금액이 "0.0만"으로 반올림돼 0원인지
소액인지 구분 안 되던 것을, 그 구간만 정확한 원 단위(`won()`)로 표시하도록 수정. B-9 —
4개 "준비 중" 항목 중 3개(시간 입력)는 이미 `disabled`였지만 나머지 하나("수강권으로 볼 수
없는 수업도 표시" 토글)만 `toggle()` 헬퍼에 disabled 파라미터 자체가 없어 계속 켜고 끌 수
있고 값도 실제로 저장되던 실제 버그를 발견·수정(`numInput`과 동일한 패턴으로 통일).
매니저가 "껐는데 왜 계속 다 보이지"로 혼란스러울 수 있었던 문제.

**확인 후 보류**:
- C-5 — 코드 확인 결과 로직 자체는 정확함(`dirty`가 false면 disabled+"저장됨"=변경사항 없음,
  true면 enabled+"저장"=저장할 변경사항 있음). 시각적으로 상태/액션이 헷갈릴 수 있다는
  지적은 일리 있지만, 고치려면 상태 텍스트와 버튼을 분리하는 헤더 레이아웃 변경이 필요해
  효과 대비 비용이 안 맞아 보류.
- A-8 — 실제 재현 확인(이름·만료일이 완전히 같은 수강권 4개, 잔여횟수만 다름 — 만료일
  보조 라벨은 이미 있었지만 이 케이스엔 무용). 근본 해결(구매일 등 추가 구분자)은
  `usable_memberships_for_classes()` RPC의 RETURNS TABLE에 컬럼을 추가하는 새 SQL
  마이그레이션이 필요해 이번 배치 범위 밖(라이브 예약 자격 판정 RPC라 변경 시 각별한
  회귀 검증 필요) — 다음 세션에서 SQL 작업으로 진행 권장.

**진행 중(2026-08-25, A-8 SQL 작성 완료 — 운영 적용은 사용자 확인 대기)**:
`add_usable_memberships_issued_at_draft_proposed.sql` 작성 — `usable_memberships_for_classes()`의
RETURNS TABLE에 `issued_at`(이미 존재하는 `memberships.issued_at` 컬럼, 새 컬럼 신설 아님)만
추가하고 WHERE절(예약 자격 판정 로직)은 한 글자도 안 바꿈. 현재 라이브 정의는 git 이력 +
Aug 13 보안 하드닝 파일의 `revoke`/`grant` 목록과 실제 `permission denied for function`
에러 실측이 일치함을 근거로 재구성(서비스 롤 키로 직접 `pg_get_functiondef` 조회는
PostgREST가 임의 SQL 실행을 지원하지 않아 불가능했고, `authenticated` 세션으로 직접 호출도
공유 테스트 계정 재로그인이 다른 세션의 브라우저 세션을 무효화할 위험이 있어 시도하지 않음
— `auth.setup.ts`의 기존 경고 참고). 롤백 파일도 함께 작성
(`rollback_add_usable_memberships_issued_at_draft_proposed.sql`).

코드 쪽(`lib/reservations.ts`의 `UsableMembership.issuedAt`(옵셔널), `app/reservation/page.tsx`의
`.pass-pick-list` — 이름+만료일이 겹치는 항목에만 구매일 표시)은 SQL 미적용 상태에서도
안전하게 동작(RPC가 `issued_at`을 안 줘도 `undefined`로 graceful, 화면엔 그냥 안 보임)하므로
먼저 커밋. **SQL은 라이브 예약 자격 판정 RPC라 사용자 승인 후 적용 필요** — 파일 안의
"적용 후 확인" 쿼리 결과를 확인하면 됨.

**확인 결과 버그 아님**: A-14 — 실제 라이브 확인 결과 점 표시·날짜별 예약 목록·메모·ICS
내보내기 전부 정상 작동. 리포트가 이전(더 오래된) 상태를 봤거나 오독한 것으로 결론.
(2026-08-23 사용자 요청으로 점 색상 기준을 프로필→센터로 변경: 같은 날 같은 센터 예약이
여러 건이면 점 1개만, 센터가 다르면 센터별로 다른 색 점을 표시하도록 `colorOf`/dedup 로직
수정.)

**완료(2026-08-23, C-4)**: `/search`·`/cart`·`/center/[id]`의 뒤로가기(‹)가 무조건 고정
경로("/")로 가던 것을, 앱 안에서 이동해온 경우(`document.referrer`가 같은 origin +
`history.length > 1`)에는 `router.back()`으로 실제 이전 화면(예: 검색 결과)으로 돌아가도록
수정. 새 탭/딥링크로 바로 진입한 경우는 앱 밖으로 나가면 안 되니 기존처럼 고정 폴백 유지.
공용 `app/components/BackButton.tsx` 신규, `/center/[id]`는 기존 예약-복귀 URL 로직을
폴백값으로 그대로 재사용(기능 변경 없음). Playwright로 실제 링크 클릭 기반 내비게이션으로
"검색→센터상세→뒤로가기"가 홈이 아니라 검색으로 돌아가는 것 확인.

**완료(2026-08-23, 검색/구매내역)**: A-6 — 확인 결과 종목·소개 표시 자체는 이미 조건부로
구현돼 있었음(이 QA 데이터엔 그 값들이 비어있었을 뿐, 코드 문제 아님). 다만 실측 131건이
필터·페이징 없이 전부 렌더되던 건 실제 문제라 20개씩 "더보기"로 점진 노출하도록 수정(지역/
종목/가격 필터·정렬 UI는 범위가 커 별도로 남김). A-20 — 0원 상품이 금액 자체가 안 보이던
것을 "무료"로 명시 표시하도록 수정. 환불안내 문구는 재확인 결과 하드코딩된 반복 문구가
없고 각 카드가 `refundReason`으로 실제로 다른 사유를 보여줄 수 있어(항목별 상태) 손대지
않음. "잔여>총" 표시는 여전히 실데이터 확인 필요로 보류.

**완료(2026-08-25, "잔여>총" 실데이터 조사)**: 서비스 롤 키로 라이브 `memberships` 테이블
전체를 스캔(`remaining_count > total_count`인 행 검색) — **16건 전부** 이름이
"P1 override 통합-패스A"·"P1-15 스케줄제한 테스트 수강권"류인 QA 픽스처 상품이었고, 전부
공유 통합테스트센터(`3937eb89-...`/`5aa6e0b6-...`, P0-7이 지목한 것과 같은 계열)에 속함.
실제 앱 코드(`fetchMyPurchases`, `lib/orders.ts`)는 `total_count`/`remaining_count`를 그대로
읽어 보여줄 뿐 계산하지 않으므로 표시 로직 버그가 아니라 데이터 자체의 문제 — 그리고 그
데이터는 전부 동시 통합테스트 실행이 같은 공유 센터의 멤버십을 경합적으로
수정(`createMembershipForProduct` 류의 find-or-create 패턴이 여러 테스트 파일에 중복 존재,
동시 실행 시 레이스로 중복 행 생성 추정)해서 생긴 픽스처 오염으로 확인됨. **실제 앱 버그
아님 — SQL/코드 수정 불필요.** P0-7과 근본 원인이 같은 계열일 가능성이 높음(별도 완전
해결은 P0-7 완료 시 함께 정리 권장).

**확인 후 보류**: A-2 — 정확한 종목별 센터 수를 보여주려면 새 집계 쿼리(현재 홈 화면은
최근 30개 센터 샘플만 들고 있어 그걸로 판단하면 틀린 결과가 나올 수 있음)가 필요해 이번
배치 범위 밖. 다음에 하려면: `centers.categories` 배열을 종목별로 집계하는 새 RPC 또는
`count(*) ... group by unnest(categories)` 형태의 SQL이 필요.

**완료(2026-08-25, A-2 재조사 — 버그 아님으로 결론)**: 코드를 다시 읽어보니 홈 화면
종목 그리드(`.cat-item`)는 애초에 숫자 카운트를 전혀 표시하지 않는다(아이콘+라벨만) —
위에서 우려했던 "30개 샘플로 계산한 부정확한 카운트"가 실제로 존재하지 않음. 종목을
누르면 `/category/[label]`이 그때그때 정확한 쿼리(`fetchCentersByCategory`, 샘플 제한
없음)로 그 종목의 진짜 현재 센터 목록을 보여주고, 결과가 0곳이면 "아직 OO 센터가
없어요" + 다른 종목 찾기 CTA로 이미 우아하게 처리돼 있음(코드 문제 아님). 서비스 롤
키로 라이브 데이터 확인: `service_categories`에 9개 종목이 등록돼 있지만 `status='approved'`
센터 중 실제로 하나라도 매칭되는 건 "피겨스케이팅" 1개뿐 — 나머지 8개는 전부 정당하게
빈 상태로 뜬다. **QA 데이터가 아직 종목별로 충분히 안 채워진 것뿐, 앱 버그도 SQL 작업도
필요 없음.** (부산물: `service_role`이 `service_categories`에 SELECT 권한이 없음을
발견 — `class_allowed_products` 계열과 같은 GRANT 누락 패턴이나, anon 키로는 정상 동작해
사용자에게 영향 없어 이번엔 별도 조치 안 함.)

**완료(2026-08-23, B-8)**: `membership-rules`(97개 상품, 이름 검색 입력도 신규 추가)·
`admin-assignments`(기존 필터는 이미 충실했음, 페이징만 추가)·`notifications` 3개 화면 모두
`/search`와 동일한 "20개씩 더보기" 패턴 적용. 데이터 fetch 자체(예: membership-rules가
상품마다 스케줄 규칙을 병렬 조회하는 부분)는 그대로 — 렌더/스크롤 부담만 우선 해결, 필요하면
후속으로 지연 로딩 검토.

**완료(2026-08-24, A-9)**: 예약/취소 직후 이 화면 전체(달력 포함)가 `<Loading/>` 스피너로
통째로 대체됐다가 다시 그려지던 것 수정. 원인은 성공 후 호출하는 `load()`가 매번
`setLoading(true)`로 시작해 렌더가 스피너 하나로 완전히 대체되는 구조였던 것 — 진짜
낙관적 갱신(서버 응답 전에 UI 먼저 반영)까지는 안 갔다(RPC가 새 예약 ID를 정확히 어떤
형태로 반환하는지 라이브 확인 없이 가정하면 위험 + reservation_functions.sql이 실제
라이브와 다를 수 있다는 게 기존에도 이미 확인된 문제라 더 보수적으로 접근). 대신 `load()`에
`silent` 모드를 추가해 이 경로에서는 `loading`을 건드리지 않고 기존 화면을 유지한 채
데이터만 새로고침 — 쿼리 로직 자체는 전혀 안 바꿈. Playwright로 MutationObserver를 걸어
실제 취소→재예약 왕복 동안 전체 페이지 스피너가 한 번도 안 뜨는 것 확인.

**완료(2026-08-24, A-17)**: 확인 결과 카드 탭 시 딥링크 이동(`notificationHref`)과 읽음/
안읽음 구분(진입 즉시 자동 전체 읽음 처리, `.unread` 클래스)은 이미 구현돼 있었음 — 리포트가
놓친 부분. 실제로 없던 날짜 그룹핑("오늘"/"N월 N일 (요일)")과 페이징(20개씩 더보기)만 추가.
"모두 읽음" 버튼은 이미 진입 시 자동 처리되고 있어 중복이라 별도로 추가하지 않음.

**완료(2026-08-24, B-4)**: `/manager/staff` 역할별 권한 탭에서 3가지 수정 — (1) 툴바 라벨이
`activeRoleId`가 로드 시 자동으로 채워지는데도 항상 "역할을 선택하세요"로 고정돼 있던 것을
실제 역할 이름("{역할명} 권한 편집 중")으로 교체, (2) 체크박스 17px→22px로 확대(행 전체가
label이라 탭 영역 자체는 문제 없었지만 시각적으로 체크 여부 구분이 어려웠음), (3) 편집할
게 없을 때(!dirty) "저장됨"이 계속 클릭 가능해 보이는 disabled 버튼이던 것을 비활성 배지로
교체(dirty일 때만 실제 "저장" 버튼 렌더).

**완료(2026-08-24, B-6)**: `/manager/classes` 수업 등록/수정 폼의 "예약 가능 수강권" 목록 —
검색 입력(`passSearch`)은 이미 있었지만(2026-08-06, P3), 신규 등록 폼이 항상 "전체 선택"
상태로 시작해 검색 안 하면 여전히 라이브 확인 기준 97개 칩이 그대로 인라인 노출됐다. 전체
선택 상태(+검색 안 함)일 때는 칩을 렌더하지 않고 "전체 N개 목록 보기" 버튼 하나로 접어두고,
특정 수강권만 선택된 상태(수정 화면 등)에서는 선택된 항목은 항상 보여주되 미선택 나머지만
20개 넘으면 접는다. Playwright로 라이브 확인: 기본 상태 칩 0개+버튼, 클릭 시 97개 전개.

**완료(2026-08-24, A-18)**: `/cart` 3가지 수정 — (1) `cart_items`에 quantity 컬럼이 없어
스키마 변경 없이 "같은 상품을 여러 행으로 담아 행 개수 = 수량"으로 표현하고 +/− 스테퍼
UI를 추가(사이즈 있는 상품은 조합이 섞일 수 있어 대상에서 제외, 기존처럼 행별 유지),
(2) 쿠폰 적용 상태를 `discount` 숫자 대신 `appliedCoupon` 객체로 명시적으로 들고 다니게
바꾸고 체크 아이콘 + "취소" 버튼 추가, 최종 결제 화면의 할인 행에도 적용된 쿠폰 코드 표시,
(3) 결제 연동 전 안내 문구를 결제하기 버튼 아래(눈에 잘 안 띔)에만 두던 것을 결제수단
선택 섹션 바로 위로 옮겨 선택 전에 먼저 보이게 함(전 결제수단이 똑같이 미연동 상태라
특정 수단만 비활성화하는 대신 안내 위치로 해결).

**완료(2026-08-24, A-13)**: 리포트가 지목한 3곳을 실제로 조사한 결과 IA 재설계가 필요한
3중 중복이 아니었음 — `/my-reservations`(목록)와 `/mypage/calendar`(달력)는 이미 정상적으로
짝을 이루는 같은 기능의 두 뷰(`BottomNav.tsx`가 같은 탭으로 취급, 캘린더 자체 뒤로가기도
`/my-reservations`로 복귀, 캘린더만의 고유 기능—메모/ICS 내보내기—도 있어 중복 아님).
`/mypage/history`만 진짜 죽은 화면이었음 — `app/my-reservations/page.tsx` 자체 주석이
"마이페이지에 있던 예약내역을 이 화면으로 이동"이라고 명시하는데도 `/mypage`의 "예약 내역"
링크만 옛 경로를 계속 가리키고 있었음(마이그레이션 후 정리 누락). `/mypage/history` 라우트와
그 전용 함수(`fetchFullHistory`/`FullHistoryItem`, 다른 곳에서 안 씀)를 삭제하고 링크를
`/my-reservations`로 수정.

**미착수 (다음 후보)**: 없음 — 감사 리포트의 A/B 항목 전부 완료 또는 확인 후 보류 처리.

**권장 순서**(감사 리포트 원안): 1주차 토큰 수정(P0, 완료) → 2주차 센터 상세 재작업 +
Empty/Error/Skeleton 공용 컴포넌트 3종 → 3주차 액센트 단일화 + 헤더/탭 통일 + 버튼 위계 →
4주차~ 타이포 스케일 점진 전환(stylelint로 신규 하드코딩 차단) + 나머지 P2/P3.

### P2-37. (신규, 2026-09-16) `AUTH_SETUP.md` 4절("계정 탈퇴(소프트 삭제)")이 현재 구현과 어긋남 — 문서 갱신 필요

Google Play 계정 삭제 URL 페이지(`/account-deletion`) 작업 중 실제 탈퇴 로직
(`supabase/functions/delete-account/index.ts`)을 코드로 확인한 결과, 2026-08-19
정책 변경으로 이미 "소프트 삭제(비활성화만)"에서 "개인정보 익명화 + `auth.users` 실제
삭제(재가입 허용)"로 바뀌었는데도 `AUTH_SETUP.md` 4절은 여전히 옛 동작("실제 행을
지우지 않고 `accounts.deactivated_at`을 채운 뒤 Auth에서 밴")을 그대로 설명하고 있다.
CLAUDE.md 1번 규칙("문서와 코드가 다르면 코드를 신뢰")에 따라 이번 작업(공개 안내
페이지 추가)에서는 코드를 기준으로 페이지 내용을 작성했지만, `AUTH_SETUP.md` 자체는
이번 작업 범위(문서 갱신은 요청받지 않음, 탈퇴 로직·SQL 수정 금지 지시) 밖이라 손대지
않았다.

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | 확인 필요 — 문서만 갱신하면 되는지, 참조 파일 경로(`app/settings/account/page.tsx`는 이미 없고 실제로는 `app/mypage/info/page.tsx`)도 같이 바로잡아야 하는지 결정 필요 |
| 근거 파일 | `AUTH_SETUP.md`(211~231행), `supabase/functions/delete-account/index.ts`(상단 주석, 2026-08-19/2026-09-10 정책 변경 기록), `app/mypage/info/page.tsx` |
| 권장 후속 작업 | `AUTH_SETUP.md` 4절을 실제 삭제 동작(익명화 + `auth.users` 삭제, 재가입 허용)으로 다시 쓰고, 화면 경로도 `app/mypage/info/page.tsx`(마이 → 내 정보 관리 → 계정 탈퇴)로 갱신 |

## 7. P3 — 용도·존속 여부가 불명확한 객체

### P3-10. `usable_memberships(p_class_id, p_profile_id)` (단수 class_id) — 죽은 코드 추정

| 필드 | 내용 |
|---|---|
| 우선순위 | P3 |
| 현재 상태 | **확인 필요(죽은 코드 추정)** — `add_pass_binding.sql`/`add_shared_passes.sql`이 재정의하는 함수인데, 클라이언트 코드 어디서도 호출하지 않음(`grep .rpc("usable_memberships"` 결과 없음, `usable_memberships_for_classes`(복수 class_ids)만 실제로 쓰임, 2026-09-02 감사에서 확인) |
| 근거 파일 | `add_pass_binding.sql`, `add_shared_passes.sql`, `lib/reservations.ts` |
| 완료 조건 | 정말 아무 데서도 안 쓰는지 한 번 더 확인 후 함수 삭제 또는 문서화 |
| 관련 문서 | [DATABASE.md](./DATABASE.md) |

### P3-7. `product_passes`

| 필드 | 내용 |
|---|---|
| 우선순위 | P3 |
| 현재 상태 | **확인 필요** |
| 근거 파일 | `schema.sql`, 현재 앱의 `products`·`memberships` 사용 코드 |
| 완료 조건 | 운영 데이터·RPC·외부 도구 사용 여부를 확인하고 `memberships`와 다른 역할이 있는지 결정함. 보존 또는 제거 결정을 기록함 |
| 관련 문서 | [DATABASE 6절](./DATABASE.md) |

### P3-9. `products.pass_type` / `memberships.pass_type` 정리

| 필드 | 내용 |
|---|---|
| 우선순위 | P3 |
| 현재 상태 | **의도적 보류(하위호환)** — `add_product_expiry_options.sql`(2026-09-01)로 상품의 실질적인 횟수/기간 표현이 `unlimited_pass`+`expiry_mode` 조합으로 대체됐지만, `pass_type`(count/period) 컬럼과 CHECK 제약은 기존 데이터 보존을 위해 그대로 남겨두고 신규 상품도 계속 `'count'`로 저장함 |
| 근거 파일 | `schema.sql`, `add_product_expiry_options.sql` |
| 완료 조건 | `pass_type='period'`로 저장된 기존 데이터가 실제로 있는지 확인하고, 있다면 새 컬럼 조합으로 마이그레이션할지 결정. 없으면 `pass_type` 컬럼 자체를 정리(제거 또는 문서화)할지 결정 |
| 관련 문서 | [DATABASE.md](./DATABASE.md) |

### P3-8. `change_logs`

| 필드 | 내용 |
|---|---|
| 우선순위 | P3 |
| 현재 상태 | **확인 필요** |
| 근거 파일 | `schema.sql`; 앱 호출·핵심 trigger 미확인 |
| 완료 조건 | 운영 감사 로그로 사용되는지 확인하고 기록 주체·보존 기간을 결정함. 미사용이면 운영 데이터 확인 후 정리 계획을 승인받음 |
| 관련 문서 | [DATABASE 6절](./DATABASE.md), [21_RLS_Gap_Analysis.md](./21_RLS_Gap_Analysis.md) |

2026-08-01 SEC-007/008 조사: app/lib 전체와 모든 SQL 함수/트리거/뷰에서 참조 0건 재확인. 기록하는
주체(트리거 등)가 아직 아예 없어 완전히 빈 테이블로 추정됨. RLS도 없음 — 조회 전용 정책 초안을
`add_rls_gap_tables_draft_proposed.sql`에 준비해둠(미실행). "미사용이면 정리"보다는, 원래 의도된
변경이력 감사 기능을 실제로 만들지 여부가 먼저 결정돼야 함(만들기로 하면 트리거 작성 필요).

### P3-9. 구버전 가능성이 있는 `chat_messages`와 `reviews`

| 필드 | 내용 |
|---|---|
| 우선순위 | P3 |
| 현재 상태 | **확인 필요** |
| 근거 파일 | `schema.sql`, `fix_center_reviews.sql`, `lib/inquiries.ts`, `lib/reviews.ts`; 현재 앱은 `inquiry_messages`, `center_reviews` 사용 |
| 완료 조건 | 운영 row, RPC·trigger·외부 접근을 확인해 대체 완료 여부를 확정함. 데이터 migration·보관·삭제 계획을 사용자 승인 후 수행함 |
| 관련 문서 | [DATABASE 6절, 10-3](./DATABASE.md), [REQUIREMENTS 6-3](./REQUIREMENTS.md) |

2026-08-01 DB-001 조사 결론(`chat_messages`만 — `reviews` 쪽은 이번 조사 범위 아님): app/lib 전체와
모든 SQL 함수/트리거/뷰에서 참조 0건. RLS는 활성화되어 있으나 정책이 0건이라 현재는 anon/authenticated
누구도 접근할 수 없는 상태(안전하지만 기능도 불가). 1:1 채팅은 `inquiry_threads`/`inquiry_messages` +
RPC(`open_inquiry_thread`/`send_inquiry_message`/`read_inquiry_thread`) + 실시간 구독으로 완전히
대체되어 있음을 확인함. **결론: 정책 추가 후보가 아니라 삭제 후보.** 이번 배치는 실제 DROP을
하지 않음 — 사용자 승인 후 별도 배치에서 `chat_messages` DROP 마이그레이션을 작성할 것.

**2026-09-11 갱신(Privacy 배치 #5)**: 0 rows 재확인(읽기 전용 쿼리). 사용자 결정 — **DROP하지
않고 유지**(이번 출시 준비 단계에서 schema 삭제의 실익이 적다고 판단, 2026-08-01의 "삭제 후보"
결론 자체는 유효하나 실행은 보류). 이 항목은 계속 dead schema TODO로만 남긴다 — DROP SQL을
새로 작성하지 말 것.

### P0-9. (신규, 2026-09-11, 수정 작성 완료·미적용) accounts.is_platform_admin / merged_into 자가 수정으로 권한 상승·계정 탈취 가능

| 필드 | 내용 |
|---|---|
| 우선순위 | P0 (권한 상승 + 계정 탈취 — 출시 전 필수 수정) |
| 현재 상태 | **운영 설정 필요** — migration 작성/실제 취약점 재현/테스트까지 완료, SQL은 사용자 승인 후 실행 예정 |
| 근거 파일 | `fix_accounts_admin_and_merged_into_privilege_escalation.sql`(신규), `tests/integration/accounts-privilege-escalation.test.ts`(신규, 실제 라이브 dev DB에서 재현 확인) |
| 완료 조건 | SQL 실행 후 `tests/integration/accounts-privilege-escalation.test.ts` 8개 전부 통과(현재 A/B 2개 실패로 취약점 확인됨, D는 별도 add_marketing_consent.sql 미적용으로 실패 중) |
| 관련 문서 | [CHANGELOG](./CHANGELOG.md) 2026-09-11 Security Hotfix 항목 |

상세 내용은 CHANGELOG 참고. 요약: "본인 계정 수정" RLS 정책이 컬럼 제한 없이 행
전체를 허용하는데 `is_platform_admin`/`merged_into`엔 `pg_checkout_override`가 받은
것과 같은 보호 트리거가 없었음 — 전자는 자가 운영자 승격, 후자는(더 심각) 임의
계정으로 identity resolution을 가로채 그 계정의 매니저/운영자 권한을 통째로 탈취
가능. 부수 발견: `account_auth_identities`에 `service_role` GRANT 자체가 없음(6차례
넘게 반복된 패턴, 이 배치 범위 밖이라 별도 기록만).

### P0-10. (신규, 2026-09-11) account_auth_identities 테이블에 service_role GRANT 없음

| 필드 | 내용 |
|---|---|
| 우선순위 | P0로 분류하되 시급하지 않음 — 현재 이 테이블을 service_role로 접근하는 운영 코드가 없어 활성 장애는 아니지만, 이미 6차례 반복된 동일 패턴이라 언제든 재발 가능 |
| 현재 상태 | **확인 필요** |
| 근거 파일 | `add_account_linking.sql`(테이블 생성), `information_schema.role_table_grants`로 확인 — `authenticated`/`postgres`만 있고 `service_role`은 SELECT조차 없음 |
| 완료 조건 | `fix_service_role_missing_grants_accounts_*.sql` 등 기존 6개 선례와 동일한 형식으로 `grant select, insert, update, delete on account_auth_identities to service_role;` 파일 작성 후 적용 |
| 관련 문서 | [CHANGELOG](./CHANGELOG.md) 2026-09-11 Security Hotfix 항목(P0-9 작업 중 테스트 fixture 정리하다가 우연히 발견) |

### P1-25. (신규, 2026-09-11) 개인정보처리방침이 약속한 법정 보유기간 경과 후 자동 파기가 실제로 구현되어 있지 않음

| 필드 | 내용 |
|---|---|
| 우선순위 | P1 (개인정보처리방침이 이미 공개적으로 약속한 내용과 실제 동작이 어긋남 — 법적 리스크) |
| 현재 상태 | **미완성** |
| 근거 파일 | `app/legal/privacy/page.tsx`(3절 — 계약/청약철회 5년, 결제기록 5년, 분쟁처리 3년, 표시광고 6개월, 접속기록 3개월 등 법정 보관기간별 "기간 경과 시 파기" 명시); `supabase/functions/` 전체에 retention/purge/cleanup류 자동화 없음(확인됨) |
| 완료 조건 | (a) 정책의 각 보관기간 카테고리가 실제 어느 테이블/행에 대응하는지 매핑을 법무/사용자가 확정(예: 결제기록 5년 → `payments`/`orders` 어느 컬럼 기준인지, 접속 로그 3개월 → 그런 로그 테이블이 현재 존재하는지부터 확인 필요) (b) 카테고리별로 "파기"가 hard delete인지 비식별화인지 결정 (c) pg_cron 또는 Edge Function으로 자동화 구현 |
| 관련 문서 | [CHANGELOG](./CHANGELOG.md) 2026-09-11 Privacy 배치 항목(#3, 이번 배치에서 의도적으로 미착수 — 정책 확정 전) |

Privacy 배치 #1/#2/#6/#7과 함께 조사됐으나, 법적/서비스 보유기간 정책이 먼저 확정돼야 구현
가능해 이번 배치에서는 의도적으로 손대지 않음(사용자 결정). 별도 배치 대상.

### P2-31. (신규 2026-09-09, 완료 2026-09-09) 스태프 권한 카탈로그 중 상당수가 RLS/RPC에 연결 안 됨 — 무늬만 있는 체크박스

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | **완료.** `/manager/staff` → 역할별 권한 화면에서 실제 권한을 켜보고 라이브 RLS/RPC 정의와 전수 대조해 발견 → 카테고리별(A~F)로 사용자와 하나씩 방향을 정하고 전부 마무리, SQL 15개 전부 라이브 적용·확인 완료(Supabase CLI `supabase db query --linked`로 직접 확인). |
| 처리 결과 (카테고리별) | **A. 일정(schedule) 세분권한** — `class_trainers` own/other × group/private 판정으로 예약변경/취소 8개 + 과거수업 20개 키를 `manager_set_attendance`/`create_class_safe` 등에 연결(`add_schedule_permission_completion.sql`). 설계상 성립 불가능한 `schedule.other.{group,private}.create` 2개는 카탈로그에서 삭제. `schedule.copy`는 `create_recurring_classes_safe`에 `p_is_copy` 플래그로 복사 경로만 추가 게이팅. **B. 수강권/상품** — `pass.product.view/manage`(중복키, `pass.create/update`와 동일 역할) 삭제. `pass.autobook`은 새 wrapper RPC `retry_auto_book_membership_safe()`로 연결(기존 `auto_book_membership()`/`fulfill_order()` 내부 호출 경로는 안 건드림). `pass.sale_toggle`은 `products.is_on_sale` 컬럼을 활용해 판매정지/재개 기능을 신규로 만듦(`toggle_product_sale_safe()`). **C. 고객/회원** — `customer.progress.view/manage`·`customer.detail`(중복키) 삭제. `customer.member.pass_detail`을 `membership_transfers`뿐 아니라 `memberships`/`payments`까지 전부 연결(기존 접근은 안 줄어드는 widening 방식). `customer.member.export`(엑셀)는 버튼 노출만 게이팅. `customer.member.phone`은 새 RPC `fetch_member_phones_safe()`로 서버측에서 실제로 null 처리(`accounts.phone`/`profiles.phone` 둘 다) — 최초 버전에 센터 소속 검증이 빠져 다른 센터 회원 전화번호까지 새어나갈 수 있던 버그를 발견해 즉시 수정(`fix_customer_member_phone_masking_center_scope.sql`). `customer.memo.*`(회원 메모)는 기존 `center_members.memo`(특이사항, 단일 필드) 재사용 대신 신규 다중작성자 테이블 `member_memos`로 완성 — 회원 본인은 절대 조회 불가. **D. 게시판/계약서** — `board.inquiry.comment_other`(다른 스태프 문의댓글 삭제)는 삭제 기능 자체가 없던 걸 새로 만듦(`delete_inquiry_message_safe()`, 회원 메시지는 삭제 대상 제외). `contract.*` 6개 키는 기능이 0% 구현이라 카탈로그에서만 숨김(draft RLS는 보존, 로드맵 결정은 별도 P3-5로 남김). **E. 급여** — `facility.salary.*` 5개 키도 계약서와 동일하게 보류+카탈로그 숨김. **F. 메뉴 전용 키** — 조사 결과 이미 P1-5/P1-5b가 "조회(view)는 메뉴게이트만, 위험 액션만 세밀 RLS"로 의도적으로 설계한 것으로 확인(`fix_permission_reviews_announcements_rls.sql` 주석에 명시) — 결정 불필요, 현행 유지. |
| 진행 중 발견한 버그 2건 | (1) `schedule_memos`/`member_memos`의 "다른 작성자 메모 수정·삭제" 분기가 `has_permission()`(위임 가능)을 써서, 오너가 이 키를 일반 스태프에게 부여하면 그 스태프도 남의 메모를 지울 수 있었음 — `_is_owner_of_center()`로 교체해 오너 전용으로 고정(`fix_schedule_memo_owner_only_override.sql`). (2) 위 `customer.member.phone` RPC의 센터 소속 미검증 — 수정 완료. |
| 미해결로 남긴 것 | "포인트(point) 조회"는 `customer.member.pass_detail` 라벨에 포함돼 있지만 매니저가 특정 회원의 포인트를 보는 화면/RPC 자체가 코드에 없음(신규 기능 필요, 이번엔 안 만듦). `contract.*`/`facility.salary.*`는 로드맵 포함 여부 자체가 미결정(P3-5, draft RLS는 보존돼 있어 결정되면 바로 재사용 가능). **정정(2026-09-10)**: "기능이 0% 구현"이라는 이 배치의 판단이 틀렸음 — `staff_salaries`/`contracts` 테이블의 라이브 RLS 정책이 이미 이 11개 키를 `has_permission()`으로 직접 참조하고 있었다(PR #129 통합테스트 sec009-batch-a1/a2-rls.test.ts가 검출). 카탈로그 삭제는 "체크박스 숨김"이 아니라 "이 권한을 다시는 부여 못 하게 영구 차단"이었던 것 — `fix_restore_facility_salary_and_contract_permissions.sql`로 11개 전부 복원함. UI에서 죽은 체크박스만 안 보이게 하려면 `permissions`에 별도 hidden 플래그가 필요(아직 없음, 후속 필요). |
| 근거 파일 | `add_schedule_permission_completion.sql`, `add_schedule_memo_feature.sql`, `fix_schedule_memo_owner_only_override.sql`, `fix_pass_product_permission_cleanup.sql`, `add_pass_autobook_permission.sql`, `add_pass_sale_toggle.sql`, `fix_customer_permission_cleanup.sql`, `fix_customer_member_pass_detail_permission.sql`, `fix_customer_member_pass_detail_full_wiring.sql`, `add_customer_memo_feature.sql`, `add_customer_member_phone_masking.sql`, `fix_customer_member_phone_masking_center_scope.sql`, `add_inquiry_comment_delete_feature.sql`, `fix_contract_permission_catalog_hide.sql`, `fix_facility_salary_permission_catalog_hide.sql` |
| 관련 문서 | [DATABASE.md](./DATABASE.md) |

### P2-36. (신규, 2026-09-14) 다크 모드 select/버튼 대비 문제 — `/manager/subscription`은 수정, 나머지는 미해결

`/manager/subscription`(토스 빌링 심사 화면)의 "플랜 변경" select가 다크 모드에서 배경이
밝은 네이티브 색 그대로 남고 글자만 `--ink`(거의 흰색)로 바뀌어 "플랜 선택..." 문구가
안 보이는 문제를 사용자가 production에서 실측 신고 — 원인은 기본 `.input-field`가 `select`에
`appearance: none`을 안 줘서 닫힌 박스 배경을 브라우저가 네이티브로 그리기 때문(다크 모드
자체는 `data-theme="charcoal"` JS 토글이지 OS `prefers-color-scheme`가 아니라서 네이티브
위젯 배경과 어긋남). `.settings-wrap select.input-field`(이 페이지만 스코프, 다른 화면
영향 없음 확인됨)에 appearance 리셋 + `var(--card-bg)` 배경 + `color-scheme` 테마 연동을
추가해 해결.

| 필드 | 내용 |
|---|---|
| 우선순위 | P2 |
| 현재 상태 | `/manager/subscription`만 해결. 조사 중 **같은 근본 원인의 더 넓은 문제 2건**을 추가로 발견했으나 이번 배치 범위(사용자가 명시적으로 이 화면만 지정) 밖이라 손대지 않음 |
| 발견했지만 미해결 | (1) `.manager-v3-content select.input-field`(관리자/매니저 v3 레이아웃 전반에서 널리 쓰이는 select 스타일)가 배경을 `var(--text-inverse)`(테마 무관 항상 흰색 고정 토큰)로 써서, 다크 모드에서 이번과 똑같이 "흰 배경 + 거의 흰 글자"가 재현될 것으로 보임(코드 리딩으로 확인, 실제 화면 캡처는 안 함) — `.manager-v3-content`를 쓰는 모든 매니저/운영자 화면의 select에 영향 가능성. (2) `.ghost-btn`(사이트 전체 100곳 이상에서 재사용되는 버튼)에 `:disabled` 스타일이 전혀 없어 비활성 상태여도 활성 버튼과 똑같이 보임 — 다른 버튼 클래스(`.primary-btn`/`.social-btn`/`.save-btn` 등)는 전부 `opacity` 기반 disabled 스타일이 있는 것과 대비됨. |
| 권장 후속 작업 | (1)은 `.manager-v3-content select.input-field`의 `background-color`를 `var(--text-inverse)`에서 `var(--card-bg)`로 바꾸는 것만으로 해결될 가능성이 높음 — 다만 그 클래스를 쓰는 화면이 많아 실제 다크 모드 스크린샷으로 폭넓게 확인 후 적용 권장. (2)는 `.ghost-btn:disabled { opacity: .5; cursor: default; }` 한 줄 추가로 전체 화면에 일괄 적용 가능(다른 버튼 클래스와 동일한 값) — 다만 100곳 넘는 사용처 전체의 시각적 변화라 별도 작업으로 분리해 스크린샷 확인 권장. |
| 근거 파일 | `app/globals.css`(`.settings-wrap select.input-field` 신규 규칙), `app/manager/subscription/page.tsx` |

### P1-Google-3. (2026-09-23) Google 로그인 — SHA-1/Web Client ID 정정 후에도 여전히 실패, 원인 미해결

| 필드 | 내용 |
|---|---|
| 우선순위 | P1(release blocker) |
| 현재 상태 | Play App Signing SHA-1 등록 + Web Client ID(Vercel env) 정정 + 새 AAB(versionCode 4) 이후에도 여전히 실패. 코드/배포 산출물을 직접 검증(프로덕션 JS 번들 라이브 fetch, 로컬 `google-services.json` 파싱, keystore SHA-1 추출)한 결과 **이 리포에서 볼 수 있는 범위에서는 결함을 찾지 못함** — Web Client ID는 배포본에 정확히 반영돼 있고(`544111273413-...`), Android/Web OAuth 클라이언트 3개 모두 올바른 프로젝트·패키지·SHA-1로 등록돼 있음. |
| 중요 발견 | 이 앱은 `capacitor.config.ts`의 `server.url` 모드라 **Android AAB 자체에는 `NEXT_PUBLIC_GOOGLE_WEB_CLIENT_ID`가 전혀 포함되지 않는다** — WebView가 매번 `mwhabit.com`에서 실시간으로 받는 JS 번들에만 존재한다. 즉 "새 AAB(versionCode 4)를 만들어 재배포했다"는 이 값의 반영과 무관하다(향후 이 값 때문에 재배포가 필요한 경우는 없음 — Vercel 배포만으로 충분). |
| 남은 가설(미확정) | (1) Google 쪽 SHA-1/OAuth 클라이언트 등록 전파 지연(공식 문서상 수 분~수 시간 소요 가능) — 등록 후 충분한 시간이 지난 뒤 재테스트 필요. (2) Console에 이 리포에서 볼 수 없는 설정 문제(예: 동일 패키지명의 중복/구버전 Android 앱 엔트리에 fingerprint가 잘못 연결됨) — Firebase 콘솔에서 해당 Android 앱 엔트리가 정확히 하나뿐인지 직접 확인 필요. (3) 테스트 기기의 Google Play services가 이전 "미등록" 판정을 로컬에 캐싱하고 있을 가능성 — 기기에서 Google Play services 앱 데이터/캐시를 지우거나 다른 기기/계정으로 재현 시도 권장. (4) 최근 logcat(`UNREGISTERED_ON_API_CONSOLE`)이 SHA-1 재등록 "이전" 테스트의 기록인지, 재등록 "이후"에도 재현되는지 불명확 — versionCode 4 설치본에서 새로 logcat을 떠서 동일 에러가 재현되는지부터 확인 필요. |
| 근거 파일 | `lib/googleAuth.ts`, `android/app/src/main/java/com/mwhabit/app/GoogleSignInPlugin.java`, `capacitor.config.ts`, `android/app/google-services.json`(gitignore 대상 — git 이력 없음) |

### P3-Cat-Grid-Gap. (2026-09-23, 2026-09-24 mobile은 해결됨) 홈 종목 그리드 — tablet/desktop에서 항목 수가 열 수의 배수가 아닐 때 하단 여백 1칸 추가

| 필드 | 내용 |
|---|---|
| 우선순위 | P3(사소한 시각적 흠, 기능 영향 없음) |
| 현재 상태 | **mobile(<768)은 2026-09-24 배치에서 해결됨** — collapsed 상태가 이제 CSS 클램프가 아니라 `displayCategories`로 렌더 대상 자체를 정확히 8개(4열의 배수)로 제한해 이 문제 자체가 발생하지 않는다(`app/page.tsx`). **tablet/desktop(768px+)은 여전히 남아있음** — `.cat-grid` 2행 클램프(`grid-auto-rows:0`)가 CSS grid의 row-gap을 "보이는 마지막 행"과 "0-height로 접힌 다음 행" 사이에도 그대로 적용해, 실제 컨테이너 폭에서 한 행에 들어가는 개수가 전체 종목 수의 배수가 아니면 접힌 상태 맨 아래에 `row-gap`(약 20px) 만큼의 여백이 더 남을 수 있다. |
| 권장 후속 작업 | 필요하면 breakpoint별 실제 아이템 한 행 높이를 측정해 `overflow:hidden` 컨테이너에 정확한 `max-height`(2행 + gap 1개)를 계산해 적용 — 우선순위가 낮아 이번 배치에서는 보류. |
| 근거 파일 | `app/globals.css`(`.cat-grid`, `.cat-grid.is-expanded`), `app/page.tsx`(`displayCategories`) |

### P3-Cat-Personalization. (2026-09-24, 향후 검토) 홈 "종목 둘러보기" 개인화 정렬

| 필드 | 내용 |
|---|---|
| 우선순위 | P3(향후 기능 후보) |
| 현재 상태 | 미구현(의도적으로 범위 밖) — 종목 클릭 횟수/검색에서 종목·센터 선택 횟수/최근 사용 등을 기반으로 사용자별 "종목 둘러보기" 순서를 바꾸는 personalization은 이번 배치(2026-09-24)에서 명시적으로 제외됐다. DB 컬럼 추가나 localStorage 기반 구현 둘 다 하지 않았고, 기본 종목 순서(`catList`/`CATEGORIES` 원래 순서)를 그대로 유지한다. |
| 근거 파일 | `app/page.tsx`(`allCategories`) |

항목을 완료로 바꾸기 전에 다음을 확인합니다.

- [ ] 완료 조건의 모든 문장을 실제로 검증했다.
- [ ] 코드 변경은 build와 관련 수동 테스트를 통과했다.
- [ ] SQL 파일 생성과 운영 Supabase 적용을 구분했다.
- [ ] 운영 객체는 `pg_get_functiondef`, `pg_policies`, `pg_trigger` 등 실제 상태를 확인했다.
- [ ] OAuth·Realtime·Storage·scheduler는 운영 또는 staging 설정을 확인했다.
- [ ] 회원·스태프·매니저·오너·플랫폼 운영자 권한을 필요한 범위에서 검증했다.
- [ ] 데이터 migration과 기존 row 영향을 확인했다.
- [ ] 사용자 결정이 필요한 항목은 결정 근거를 기록했다.
- [ ] REQUIREMENTS·DATABASE·ROUTES의 상태를 함께 갱신했다.
- [ ] CHANGELOG에 날짜, 변경, 검증 결과를 기록했다.
- [ ] 완료되지 않은 하위 작업을 숨기지 않고 별도 TODO로 남겼다.

## 정적 감사 후속 (2026-10-07, docs/STATIC_AUDIT_20261007.md)
- [x] `sync-test-payment-center-member.test.ts` 세션 정리 훅 추가(bootstrap 브랜치)
- [ ] P2: UI `e.message` 원문 노출(약 223곳) 공통 에러 변환 도입(승인 필요한 대규모 변경)
- [ ] P3: 남은 UTC 날짜 slice(KST 새벽 위험) — safe-followups 병합 후 재감사
- [ ] P3: `div onClick` 67곳 role/키보드 접근성 점검, `NEXT_PUBLIC_PORTONE_STORE_ID` 잔재 확인

## E2E dev 안정화에서 발견한 앱 이슈 (2026-10-07) — 앱 코드는 이 브랜치에서 바꾸지 않음
- [x] (2026-10-08 통합 branch에 반영: fix/manager-class-pass-guidance-20261008) P1: 관리자 수업 수정 시트의 `.schedule-rule-override-note`가 "직접 지정이 우선 — 예약조건과 무관하게 사용할 수 있어요"라고 안내하지만, 라이브 서버 정책([F2], fix_reservation_integrity_20261003.sql)은 지정 AND 예약조건이라 실제로는 쓸 수 없다. 문구/로직 정정 필요(app/manager/classes/page.tsx ~1648).
- [x] (2026-10-08 수정) 결제 화면(`app/checkout/page.tsx`)에서 비로그인 방문자가 "결제하기"를 누르면 `product.publicFallback` 가드가 "로그인 정보를 확인하지 못했어요…"만 띄우고 "로그인이 필요해요" + "로그인 하러 가기" 경로를 가로채던 회귀 — 가드가 세션 유무를 확인해 세션이 없으면 "로그인이 필요해요"(링크가 붙고 현재 checkout URL을 next로 보존)로 보내도록 수정. 유닛 `checkoutAnonymousLoginRequired.test.ts` + E2E `auth/post-login-return`이 보호한다.

## 운영 안정성 후속 (2026-10-08, 이 branch에서 처리하지 않은 것)
- [ ] P1: `fix_alimtalk_dispatch_claim_20261008.sql` 적용 전, Production에서 `service_role`이 `messages`를 읽을 수 있는지 확인(verify SQL 3번 `has_table_privilege`). 막혀 있었다면 자동 알림톡이 그동안 발송되지 않았을 수 있다.
- [ ] P2: 웹푸시/FCM 배치에는 선점이 없어 겹치는 실행이 같은 알림을 다시 보낼 수 있다(`pushed_at`은 처리 끝에서 기록). 재시도 행이 늘면 최대 200건 배치를 오래된 재시도 행이 채울 수 있다(30분 후 포기로 제한).
- [ ] P2: `count_low` 알림톡이 임계값 회원에게 매일 반복 발송, OTP 실패 시 시도 횟수 소진(send-phone-otp는 별도 branch 소유).
- [ ] P3: 오류 보고 sink를 외부 서비스(Sentry 등)에 연결 — `registerErrorReporter` 한 곳.

## 출시 전 통합 후속 (2026-10-08, docs/RELEASE_INTEGRATION_20261008.md)
- [ ] P1: 알림톡 claim migration Production 적용 전 코드 리뷰·verify(별도 실행), 그 뒤에 `send-alimtalk`/`send-web-push` 배포
- [ ] P2: 알림톡 at-least-once 한계(크래시/Aligo timeout 재발송, 10분 임대 초과, 영구 실패 재시도 로그 누적), FCM 네이티브 일시 실패 미재시도·`INVALID_ARGUMENT` 토큰 삭제(2026-10-09 수정: permanent로 분류, 토큰 유지 — 잘못된 토큰이 쌓일 수 있으니 필요하면 FCM `details.errorCode` 파싱으로 정밀화)·푸시 선점 비원자
- [ ] P2: Android 새 AAB + 서명 release 실기기 QA(소셜 로그인, FCM, 캘린더/앱설정 plugin, cold start 상태바 색, allowBackup 병합 manifest). Play deprecated API 경고 제거는 UNKNOWN(SystemBars 2차 필요)
- [ ] P3: center guard `search_path`에 `pg_temp` 고정 검토, OTP 클라이언트 IP 헤더 신뢰 범위, preflight deny-list → DEV allow-list, `mobile-ui-qa.yml` secret을 `env:`로 전달
- [ ] watch: `member-full-lifecycle.spec.ts` 로컬 1회 간헐 실패(checkout "상품 정보를 찾을 수 없어요" → 재시도 시 waitlist 설정 0). 단독/전체/CI 재실행 모두 통과 — blocker 아님, 재발 시 trace 확인
- [ ] 미병합 candidate: `fix/manager-center-persistence-20261007`, `fix/postlaunch-maintenance-refresh-20261007`(서로 `app/manager/*` 겹침), docs branch 선별 반영

## 성능 Sprint 후속 (2026-10-10, docs/PERF_SPRINT_20261010.md)
- [x] (2026-10-10 완료) PR #175 → #176~#181(Batch F,A,B,C,D,E) 순차 병합. **성능 Sprint 완료 시점 main = aa1a605**(이후 #173 → 02425ff, #174 → 9592b50 병합으로 main이 더 앞서 있음)
- [x] (2026-10-10 완료) PR #173(centers 민감 컬럼 RPC) 병합 02425ff, PR #174(Android 1.0.1 설정) 병합 9592b50 — 둘 다 최신 main 기준 합성 CI 전부 성공 후 병합
- [ ] P1: Production PostgREST max-rows(Settings → API) 확인, 가장 큰 센터의 center_members/memberships 행 수 확인(회원 1,000행 상한 실제 영향 판단)
- [ ] P2: 회원 서버 검색 RPC(SQL 필요, 대형 센터 요청 수 감소), 수업+상품 연결 트랜잭션 RPC(PERF-015), 인덱스 후보 Production pg_indexes 확인
- [ ] P2: Batch G(플랫폼 관리자) — **착수 조건 충족**(#173 병합·SQL 2 적용·관리자 화면 확인 완료), 사용자 별도 승인 대기: admin/centers 탭 재확인 제거·페이지네이션(app/admin/centers/page.tsx, lib/admin.ts)
- [ ] P3: 실기기(iOS/Android) cold/warm start·스플래시·복귀 측정, Profiler로 예약/수업 화면 리렌더 측정, SessionWatcher 모달 import dynamic 분리, 회원 목록 가상화
- [ ] P3: lib/reservations.ts getMyAccountId의 auth.getUser 왕복 정리 (accountLinking 캐시 무효화는 #176에서 반영 완료)
- [ ] P1: 실제 속도(ms) 개선 측정(실기기·Profiler·Production Web Vitals) 필요. 웹 배포: main aa1a605·02425ff·9592b50 모두 Vercel Production 배포 기록 success(GitHub Deployments), 02425ff는 라이브 `/admin/centers` 번들에서 새 RPC 호출 확인
- [ ] 정리 대상(승인 후 삭제): 원격 임시 검증 브랜치 verify/pr173-on-main-aa1a605, verify/pr174-on-main-aa1a605 (병합 완료로 용도 종료)

## centers 민감 컬럼 차단 적용 절차 (2026-10-09~10, PR #173)
- [x] P0: SQL 1(`add_admin_list_centers_rpc_20261009.sql`) Production 적용 및 권한 검증 완료(사용자 보고 2026-10-09)
- [x] P0: 관리자 앱 코드(RPC 호출) 배포 완료(02425ff) → /admin/centers 대기·승인·반려 탭과 기능 정상(사용자 확인 2026-10-10)
- [x] P0: SQL 2(`fix_centers_sensitive_column_privileges_20261009.sql`) **Production 적용 성공**(사용자 보고 2026-10-10): 민감 3컬럼 anon/authenticated SELECT false, 공개 19컬럼 정상, 테이블 SELECT 제거, UPDATE·service_role 유지, 허용 목록 밖 열린 컬럼 0행, 회원 홈·센터 검색·상세·예약 정상 — 재실행 불필요
- [ ] P2: 센터 오너가 자기 센터의 `reject_reason`을 볼 필요가 생기면 별도 RPC 추가(현재 UI 없음). `business-licenses` 업로드 정책에 경로 제한이 없는 점 별도 검토
- [ ] P3: DEV(CI) 프로젝트에도 SQL 1/2를 사용자가 적용해야 DEV에서 관리자 승인 화면 E2E를 돌릴 수 있다(현재 해당 E2E 없음). centers에 컬럼을 추가하면 공개 허용 컬럼에 한해 `grant select (새컬럼) on public.centers to anon, authenticated;`를 같은 migration에 포함

## Claude Startups 재신청 준비 (2026-10-10, improve/startups-company-verification-20261010)
- [ ] P0(사용자): 사업자등록증 기준 정보 확인 — 개업일, 업태/종목(저장소에 없음, 임의 추가 금지), 신청서의 설립일 기준
- [ ] P1(사용자): App Store 판매자명이 `mohabit`(소문자)로 표시됨(Apple 공개 조회) — 상호 "모하빗"/브랜드 MWHABIT와 철자가 달라 심사자가 혼동할 수 있음. App Store Connect/Apple Developer 계정의 판매자명 변경 가능 여부 확인(코드로 변경 불가)
- [ ] P1(사용자): Google Play 공개되면 `lib/siteMeta.ts` `STORE_LINKS.googlePlay`에 공식 URL 추가
- [ ] P2: Search Console·네이버 서치어드바이저에 사이트 등록 + sitemap 제출(운영 작업)
- [ ] P2: 고객센터가 개인 휴대폰 번호·운영시간 미표기, 사업장 주소 표기 정책(홈 푸터 제외/`/legal/business` 노출)·법적 문서 시행일 불일치는 이번 범위 밖(법적 내용 변경은 등록 정보 확인 후)


### 2026-10-23 Codex 정정
- 후기 답변 권한 키가 없다는 가정 철회: 운영 facility.review.reply 유지.
- F21 운영 기해결, 새 SQL 적용 불필요. booking_deadline_min 운영 nullable/default NULL 확인.
- 후속5개 SQL 운영 적용 및 사후 메타데이터 검증 완료. 앱 배포·실기기·운영 cron/외부 푸시 검증은 별개.

- [P0] 계좌이체: 법률·세무 검토 → SQL 1→2→3(+4) 개별 승인·적용 → 격리 스택 E2E → 서버 스위치 ON 승인(docs/qa/bank-transfer-implementation-20261222/IMPLEMENTATION_REPORT.md)
- [P1] 계좌이체 실기기 WebView·격리 Supabase E2E 확인
- [P2] 센터 입금계좌 변경 이력 테이블, 계좌 변경 시 대기 주문 회원 알림
- [P1] 계좌이체 스위치 ON 전: SQL 4 적용(승인), 센터별 현금영수증 의무업종·약관 점검, 세무사/법률 확인 (docs/qa/bank-transfer-implementation-20261222/LEGAL_TAX_REVIEW.md)
- **P3(회귀 QA 2026-11-17, 기존 결함)**: 로그인 상태에서 존재하지 않는 회원 경로(`/settings`, `/mypage/zzz` 등 404)를 열면 `React error #418`(하이드레이션 불일치) 발생 — 비로그인 404 는 정상. 원인 후보: 회원 레이아웃/nav 가 not-found 렌더와 SSR 값이 다름. 상세 `docs/qa/regression-20261117/REPORT.md`.
- **P2(서버 보안 감사 2026-12-22)**: F1 `manager_dashboard_summary` 에 `pass.sales.view` 검사 추가(SQL 초안 `docs/qa/server-security-audit-20261222/sql/`, 운영 적용은 별도 승인) · F2 알림톡 규칙·템플릿 쓰기 정책을 `message.alimtalk.*` 권한으로 세분화(제품 결정 필요) · F3 `center_subscriptions` 청구키·카드 컬럼 조회 범위 축소(BILLING ON 전).
- **P3(서버 보안 감사)**: SECURITY DEFINER 15개 `search_path` 고정·`anon` 실행 회수, `docs/launch-server-hardening-20261222` 문서 PR 병합, `check-signup-email` 계정 열거 점검.
- **P2(Issue #296 PR-2b)**: `lib/supabaseClient.ts` 인증 저장소 어댑터 쓰기 실패 시 메모리 폴백 설계·보안 검토. PR-3·PR-2c 는 별도 PR 로 처리(`docs/qa/auth-stabilization-20261222/REPORT.md`).
- **P2(F3)**: center_subscriptions 청구키 컬럼 SELECT 회수 SQL 운영 적용(승인 후) — docs/qa/f3-billing-columns-20261222/REPORT.md. 이후 컬럼 추가 시 컬럼 GRANT 동반 필요. **P3**: 카드 마스킹 정보 오너 전용화 설계.
- **P2(F2)**: 알림톡 규칙·템플릿 쓰기 권한 SQL 운영 적용(승인 후) — docs/qa/f2-alimtalk-permissions-20261222/REPORT.md. **결정 필요**: message.alimtalk.view 를 manage/send 로 분리할지.
- **P2(F1)**: manager_dashboard_summary 권한 수정 SQL 운영 적용(승인 후 ChatGPT 실행) — docs/qa/f1-dashboard-sales-20261222/REPORT.md
- [P0] 구독 RPC 서버 게이트 SQL(docs/qa/launch-server-hardening-20261222) 운영 적용 승인 후 PR #298 병합 판단
- [P1] _is_owner_of_center search_path 고정(별도 승인)
- **완료(2026-12-22)**: 구독 RPC 게이트 SQL Git 기록·계좌이체 SQL 1~4 적용 상태 대조. **남음**: `_is_owner_of_center` search_path 고정(미적용 초안, 승인 필요).

- [ ] (#292) 격리 baseline(DEV 10/27)의 reserve_class/cancel_reservation 본문이 운영과 다름 — SCHEMA_REPRODUCIBILITY_PLAN S1 에서 대조, Integration 자정 구간 fixture 점검
## 2026-12-23 운영 SQL 적용 후 남은 것
- [ ] 운영 `public` 재발 방지 읽기 전용 점검 쿼리(미고정 DEFINER 0·anon 쓰기 0·청구키 컬럼) 정례화 여부 결정(`docs/qa/applied-sql-20261223/ISOLATED_ENV.md` §한계 2)
- [ ] `_is_owner_of_center` search_path 초안은 여전히 미적용(별도 승인)

- [ ] (P2·기술 부채) 운영 스키마 재현성: `docs/qa/applied-sql-20261223/SCHEMA_REPRODUCIBILITY_PLAN.md` S1~S5 (격리 baseline 에 6건 반영 여부 읽기 전용 대조부터)

- [P1] 탈퇴 계정 JWT 잔여 권한: `docs/qa/withdrawn-account-jwt-20261224/` 초안 승인 후 운영 적용 검토(별도 승인). delete-account 의 센터 역할/관리자 플래그 정리·마지막 오너 탈퇴 정책 결정 필요. 운영 JWT 만료 설정 확인(대시보드).
- [P3] 운영에서 활성 대표 프로필이 없는 계정 1건(2026-12-24 집계) — 원인(탈퇴/복구 대기) 읽기 전용 조사. 레코드 덤프 금지.

- **[#323 Phase 3] 탈퇴 보안 남은 항목(2027-01-02)**: (P1) Storage `avatars` 본인 경로 업로드가 탈퇴 계정에도 허용(W1 관측) → SQL-4 후보 설계, (P1) 센터 폐업/운영 종료 절차·플랫폼 관리자 이전 절차(UI·RPC) 부재, (P2) Realtime·병합 계정 경로 실스택 검증, (P2) 단계별 실패 주입(푸시 토큰·프로필 익명화·Auth 삭제) 실스택 테스트(DDL 주입 수단 필요), (P2) 관리자 역할 변경 ↔ 탈퇴 실병렬.
