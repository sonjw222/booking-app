# Production Hardening & SQL Preparation Sprint — 결과 (2027-01-02)

운영 SQL·Edge 배포·호스트 변경·실제 회원 데이터 변경·실제 발송은 **하지 않았다.** 운영(ref `bxntqggkfwnhcczsbqtj`) 조회는 SELECT/목록 조회만(정의·집계, 개인정보 행 미조회). SQL 전문과 전체 SHA-256 은 `SQL_APPROVAL_PACKAGE_20270102.md`.

## A. 배포 후 회귀 확인
- main = Production = `e12fd8c6`, Vercel Production 배포 `success`(GitHub Deployments API 기준).
- **운영 공개 경로 GET 스모크(읽기 전용, 쓰기 없음)**: `/`, `/login`, `/search`, `/manager`, `/mypage`, `/purchases`, `/reservation`, `/checkout`, `/products`, `/my-reservations`, `/notifications`, `/center-subscription`, `/legal/refund`, `/legal/business`, `/legal/notices/nicepay-20261030` 모두 200(0.5~1.5초). `/signup`, `/centers`, `/terms`, `/privacy` 는 404 — 앱에 없는 경로(app/ 디렉터리 확인)라 결함 아님. 200 은 클라이언트 셸이므로 **로그인 후 화면 동작의 증거가 아니다.**
- 홈 HTML 에 `카드`·`계좌이체`·`알림톡` 문구 0건. `NICEPAY` 1건은 푸터의 법적 고지 링크(기존).
- **인증 화면(센터 관리자 홈·회원·수업·매출·마이페이지 예약): 운영 로그인 계정이 없어 BLOCKED.** 대체 근거: 최신 main 에서 mock UI 스위트(desktop+mobile Chromium) **162 통과 / 18 skip / 0 실패**(skip 18 은 코드의 조건부 skip — `SHOTS_DIR` 미지정 스크린샷 스펙 6, 프로젝트(뷰포트)별 한정 스펙). 라이트/다크·터치 영역은 #347 의 동일 조건 전/후 측정(89→61, 라이트=다크) 사용.
- 카드결제/계좌이체 OFF: 코드 기본값 OFF(`NEXT_PUBLIC_BANK_TRANSFER_ENABLED`, `NEXT_PUBLIC_LAUNCH_CARD_BILLING_UI`, `NEXT_PUBLIC_LAUNCH_PAID_MESSAGING_UI` 는 `=== "true"` 일 때만 노출). 이번 스프린트에서 env 변경 없음. **운영 Vercel env 실제 값은 Vercel 인증이 없어 NOT_TESTED.**

## B. 운영 SQL 후보 최종 검증 (읽기 전용)
### 공통
- 운영 PG 17.6, 함수 소유자 모두 `postgres`, `create_order_secure` 는 SECURITY DEFINER + `search_path=public`, ACL `postgres, authenticated` 실행. 적용 SQL 3종 모두 **드리프트 가드**(함수 본문 md5 / 인덱스 정의 / 컬럼 타입)로 불일치 시 중단.
- 브랜치 3개(#343 #352 #353)에 최신 main 병합(문서 충돌만), 각 테스트 통과, SQL 해시 변경 없음(#343 제외 — 아래).

### B-2 #352 payments 부분 유니크 인덱스
- 운영: 유니크 인덱스 없음(`payments_pkey`, `idx_payments_center_date`, `idx_payments_order`), 중복 그룹 **0**, 20행. 조합: new/paid 8(주문 연결 5, NULL 3), refund/paid 7(NULL), service/paid 5(NULL).
- `payments` 에 INSERT 하는 운영 함수 5개: `_issue_membership_and_record_payment`, `fulfill_order` 만 `order_id` 를 넣음(나머지 — `_refund_membership_core`, `collect_unpaid_payment`, `manager_grant_product` — 는 `order_id` NULL → 인덱스 대상 아님). `fulfill_order` 는 주문 행 `FOR UPDATE` + `status='done'` 조기 반환이라 한 주문에서 `new/paid` 가 두 번 들어갈 수 없다(정의 확인). 환불·미수금 회수·수기 매출·분할결제(한 행의 card/cash/transfer 분리 컬럼)는 모두 영향 없음. 트리거는 `payments_bank_transfer_breakdown`(BEFORE INSERT) 1개뿐 — 인덱스와 무관.
- 대기 중인 다른 PR: #367 은 NULL order_id 테스트 행, #369 는 `refund` 행만 삽입 → 충돌 없음. #349/#350/#323 은 운영 카탈로그 스냅샷(베이스라인)에 이 함수들이 포함되어 있어 **적용 후 베이스라인 동기화 필요**(후속).
- 잠금/소요: 적용 SQL = 단일 트랜잭션, `lock_timeout 3s`, `statement_timeout 30s`. 20행이라 밀리초. 생성 중 payments 쓰기만 잠시 대기(읽기 불가 아님). 실패 시 전체 롤백(INVALID 잔해 없음). 중복 발견 시 **삭제·수정 없이 중단**(preflight P1 로 행 식별 후 사람이 결정).
- 롤백: `drop index if exists uq_payments_order_new_paid` (트랜잭션). 앱 호환: 인덱스 위반은 23505 — 정상 경로에서는 발생하지 않으며, 발생하면 RPC 전체가 실패(이중 기록 대신 실패).

### B-3 #353 selected_size v2
- 운영: 트리거·함수 없음, `create_order_secure` 본문 md5 `3abc04d97fca19a803f054587b68526c`(가드와 일치). 상품 69개(사이즈 있음 14), **공백/빈/NULL 원소 0, 중복 사이즈 0**. 주문 30건(사이즈 선택 2): 사이즈 없는 상품에 사이즈 0, 사이즈 상품에 미선택 0, 허용 외 값 0 — **기존 데이터 위반 0**(임의 변경 없음).
- 구버전 SQL(`*_20261109_proposed.sql` 3종)은 브랜치에 남아 있으나 **실행 금지**(대체됨, 구 제안은 `XXL` 우회 허용).
- 동시성: 상품 UPDATE 와 주문 INSERT 는 `FOR SHARE` 로 직렬화(임시 PG 에서 ≈2초 대기, 교착 없음). 사이즈 불필요 상품 처리 16개 시나리오 통과.

### B-4 #343 push claim v2
- 운영: 신규 컬럼·RPC 없음, cron `dispatch-web-push` 매 1분 active, 미발송 0, notifications 187행/19 MB(bloat 후보), 웹 구독 0·네이티브 토큰 6.
- **신규 발견 — 운영 Edge 버전 격차**: 운영 `send-web-push` 는 v18(2026-09-20)이며 main 에는 이후 커밋 3건이 있다. 새 Edge 배포는 이 3건도 함께 내보낸다. main 의 Edge 는 기존 컬럼만 써서 현재 DB 와 호환됨(확인). 관찰 계획에 '완료된 알림만 pushed_at 기록' 동작 변화 포함.
- **신규 수정 — 잠금 위험**: 적용 SQL 에 `lock_timeout` 이 없었다 → `begin; set local lock_timeout='3s'; set local statement_timeout='60s'; ... commit;` 로 감쌈(롤백 SQL 도 동일). 머리말의 낡은 수치(컬럼 4/RPC 3/중복 상한 2)를 정정(9/4/5). 갱신 해시는 패키지 문서.
- 나머지(RPC 4개·lease·늦은 워커·재시도 상한·대량 백로그·탈퇴 사용자·결과 불명·구버전 워커 경합·관찰 계획)는 `PUSH_CLAIM_APPLY_RUNBOOK.md` 참고. 중복 상한: 일반 경로 5회, 크래시/불명 경로 2회, **exactly-once 아님**, 구 Edge 동시 실행·알림 행 중복 생성은 상한 밖.

## C. Docker 보호 가드 후속
- `tests/sql/real-pg/helpers/isolatedPg.ts`(#343 브랜치)를 가드에 연결: 세션 라벨 + manifest 등록, 정리는 `removeIfOwned`(소유 입증된 본인 컨테이너만). `docker rm -fv` 직접 호출 제거. 제약: 가드의 runId 는 40자 이하 → 스택 이름을 `iso-<8hex>` 로 짧게.
- 실제 docker 로 real-PG 31건 실행: 통과, 전후 컨테이너·볼륨 목록 동일(8 / 68). prune·볼륨 삭제·Colima 재시작 없음. 직접 docker 호출은 여전히 가드를 우회할 수 있다(`COLIMA_VOLUME_INCIDENT.md` 한계 유지).

## D. ntfy (#338)
- 최신 main 병합 후 파이썬 테스트 16건 통과. 정책 후보 유지(동일 경고 최초 1회, warning 24시간 뒤 최대 1회, 해결 경고 반복 금지, 백오프 상한 30분). 토픽 교체 절차 문서 유지(실제 문자열 Git/로그 금지). **PR 에 `__pycache__/*.pyc` 가 추적되고 있어 제거 + `.gitignore`.** 호스트·LaunchAgent·테스트 알림 없음.

## E. 성능/이미지
- #346 병합 보류: JS -13.6 KB(-4.5%), FCP/LCP 노이즈, `lib/reviews.ts` 등 read 경로 async 화로 #361 과 충돌 → 보류.
- #337: 실제 Chromium 렌더 비교(DPR 1/2/3, 26~68px, 라이트/다크): 최대 채널 차이 8/6(DPR1)·20/16(DPR3), 16 초과 화소 0~1개, 용량 232,807→70,058 B(-69.9%), 알파 동일. 교체는 미수행(원본 보존 커밋 후 별도 승인).
- #340 기본 OFF 유지. 이미지 담당 다른 세션의 PR 은 없음(열린 PR 목록 확인).

## F. Graphify / 문서
- 규칙 10 에 따라 `graphify update .`(AST 로컬 추출, LLM·외부 전송 없음)를 **최신 main 인 이 워크트리에서** 실행: 13,540 노드 / 22,314 엣지 / 1,418 커뮤니티. 메인 체크아웃(`booking-app`)는 오래된 브랜치+미커밋 변경이 있고 오늘 다른 세션이 갱신해 건드리지 않았다. `graphify-out/` 는 로컬 `.git/info/exclude` 로 제외(Git 에 추가 안 함). 235개 JSON 산출물은 노드 0(정상).
- CHANGELOG / TODO / SPRINT_TRACKER 갱신.

## G. 다른 세션과의 중복·충돌 (열린 PR diff 대조)
- #349/#350/#323: 운영 카탈로그 기반 베이스라인·드리프트 도구 — SQL 적용 후 베이스라인 동기화 필요(충돌 아님).
- #358/#364/#369: `selected_size` 언급(읽기/표시), 실제 검증 로직과 중복 아님. #367/#369: payments 삽입은 NULL order_id/refund 라 #352 와 무충돌. #368/#370/#372~#375: 대상 객체 무관.
- #323, 파일럿 QA 예약·출석 SQL, 인증·스키마 안정화, 백업 세션: 구현·수정하지 않음.

## SQL 권장 순서 (승인·백업 확인 후, 운영 실행은 대표/ChatGPT)
0. **선행: 복구 가능한 운영 백업 확인**(최초 백업 + 복원 검증). 미확인이면 보류.
1. #352 payments 인덱스: preflight → apply → verify (독립, 위험 최저).
2. #353 selected_size: preflight → apply → verify.
3. #343 push claim v2: preflight → apply(SQL) → verify → **새 Edge 배포(send-web-push)** → 관찰(+3분/15분/35분/2시간/24시간). 롤백은 **Edge 먼저 이전 버전으로 → 2분 이상 대기 → rollback SQL**(반대 순서는 발송 503 중단).
- 1·2·3 은 서로 독립이므로 한 번에 하나씩, 각 verify 확인 후 다음으로.

## 남은 BLOCKED / NOT_TESTED
운영 인증 화면 스모크(계정 없음), Vercel Preview/env 실제 값, 실기기 터치·HEIC, 복구 가능한 백업(다른 세션 진행 중), 모달/태블릿/데스크톱 터치.
