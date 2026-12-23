# 계좌이체(무통장입금) 구현 — 운영 기능 OFF / 법률·세무 검토 및 SQL 적용 대기 (2026-12-22)

기준 main `9f8dca0a`. **운영 SQL 1·2·3·4 모두 적용 완료(2026-12-22, 아래 §7; 2026-12-22 읽기 전용 Verify 재실행 전부 통과) · 서버 스위치 OFF · Production 환경변수 미변경 · 운영 기능 OFF · main 병합/배포 미실행.** 설계 문서는 같은 폴더의 `REPORT.md`(2026-12-11 설계), `SQL1_REVIEW.md`(SQL 1 rev3).

## 1. ON/OFF 구조 (fail-closed)
| 계층 | 스위치 | 기본 | 역할 |
|---|---|---|---|
| 화면 | 빌드 환경변수 `NEXT_PUBLIC_BANK_TRANSFER_ENABLED=true` | 꺼짐 | 계좌이체 선택지·입금계좌 메뉴·센터 설정 칩 노출. **보안 근거 아님.** 꺼져 있으면 서버 확인 호출도 하지 않음 |
| 서버(DB) | `public.bank_transfer_settings.enabled` (SQL 2 가 생성, **false 로 시작**) | false | `orders` BEFORE INSERT 트리거가 OFF 면 `bank_transfer` 주문을 거부 — REST 직접 INSERT·RPC·service_role·DB 소유자 모두 |
| 센터 | `center_deposit_accounts`(활성 계좌) + 승인 센터 + 센터 `pay_methods` 허용 | 계좌 없음 | 화면은 `bank_transfer_checkout_available(center)` 가 true 일 때만 표시, 접수 트리거도 같은 조건 재확인 |
- 화면과 서버가 어긋나면 차단: 화면 ON·서버 OFF → RPC false 로 숨김/접수 거부(안내 후 직접결제), 화면 OFF·서버 ON → 화면에 안 보임(서버는 열려 있어도 앱이 보내지 않음. DB 직접 호출은 서버 스위치로만 통제되므로 **서버 스위치 ON 은 화면 ON 과 같은 승인으로만**).
- 서버 스위치는 일반 사용자가 읽기·쓰기 불가(RLS+권한 회수, `bank_transfer_enabled()` 는 boolean 만 반환, anon 불가). 변경은 별도 승인된 운영 SQL 로만(§4 "ON/OFF SQL").
- OFF 로 되돌려도: 기존 주문·스냅샷·입금자명 보존, 조회·취소·입금자명 수정·**입금 확인 후 발급(fulfill_order)** 계속 가능. 신규 접수만 막힘.
- 서버 환경변수 `BANK_TRANSFER_SERVER_ENABLED` 는 쓰지 않음: 앱은 주문을 브라우저에서 DB 로 직접 INSERT 하므로 Next 서버 환경변수는 이 경로를 막지 못한다. DB 스위치가 유일하게 모든 경로를 덮는다.

## 2. 구현 범위(앱)
| 영역 | 변경 |
|---|---|
| `lib/bankTransfer.ts`(신규) | 화면 스위치, `fetchBankTransferAvailable`(fail-closed), 입금 안내·입금자명 RPC, 센터 입금계좌 조회/저장, 입금 확인 문구 |
| `lib/payMethods.ts` | `bankTransferAvailable` 옵션 — 확인된 경우에만 `bank_transfer` 를 직접결제 앞에 추가(센터 `pay_methods` 가 null 이거나 포함할 때). PG `transfer` 와 구분. 기존 호출 결과 불변 |
| Checkout / 장바구니 | 계좌이체 선택 → 입금자명 입력 → 직접결제와 같은 pending 접수 경로(PG provider 없음) → 접수 당시 입금계좌 안내·계좌번호/금액 복사·입금자명 수정. 판매자(센터)·직접 입금·환불 안내. 장바구니는 한 센터일 때만 |
| `lib/orders.ts` | `createOrder(depositorName)`(스냅샷·확인 필드는 보내지 않음), 서버 거부 시 직접결제 안내, 계좌이체 컬럼 조회(미적용 환경 폴백) |
| 관리자 주문 | "계좌이체(무통장입금)" 표시, 입금자명·안내 계좌·입금 확인 상태, 버튼 "입금 확인 후 수강권 발급" + 실제 입금 확인 대화상자 |
| 입금계좌 화면 `/manager/deposit-account`(신규) | 오너·`facility.paymethod` 만, 계좌번호 재입력·본인 명의 확인·변경 시 대기 주문 영향 경고. 메뉴는 화면 스위치 ON 일 때만 |
| 센터 정보 | 결제수단 칩에 "무통장입금(계좌이체)" (화면 스위치 ON 일 때만) |
| 구매내역 | "입금 대기" 표시 + 접수 당시 계좌 스냅샷·입금자명 수정, 결제 완료로 표시하지 않음 |
- 구현하지 않은 것(범위 밖, 정책): 자동 입금확인, 자동 만료·취소·환불, 현금영수증 자동 발급, 부분·초과 입금 자동 처리(관리자 수동).
- 변경 이력 관리: 센터 계좌는 `updated_by/updated_at` 만 기록(마지막 변경). **주문별 접수 당시 계좌는 주문에 스냅샷**으로 남아 분쟁 증빙이 된다. 계좌 변경 전체 이력 테이블은 후속 과제(TODO P2).

## 3. SQL 1~4 (운영 적용 완료 2026-12-22 — 재실행 금지, 파일: `docs/qa/bank-transfer-implementation-20261222/sql/`)
각 SQL 마다 `.precheck.sql`(읽기 전용) · `.verify.sql`(읽기 전용) · `.rollback.sql` 포함. 적용은 **한 번에 하나, 승인 → 실행 → Verify → 다음.**
| # | 파일 | 변경 대상 | 앱/기능 영향 | 선행 | 롤백 시 데이터 위험 |
|---|---|---|---|---|---|
| 1 | `add_center_deposit_accounts_20261211.sql` | 신규 테이블+RLS+RPC 2개(최초 적용 전용, 기존 객체 있으면 중단, SECURITY DEFINER search_path 고정) | 없음(저장소만) | 운영 P1~P4 통과(완료) | 입금계좌 삭제(행이 있으면 중단) |
| 2 | `add_orders_bank_transfer_20261211.sql` | `orders` 컬럼 7개, 트리거 2개, RPC 3개, 신규 `bank_transfer_settings`(**OFF**) | 서버 스위치 OFF 라 계좌이체 접수 불가 상태로 도입. 직접결제·카드 등 기존 주문 불변(위조 deposit_* 만 제거) | SQL 1 | 계좌이체 주문 기록이 있으면 중단(백업 후 승인 시에만) |
| 3 | `add_payments_bank_transfer_breakdown_20261211.sql` | `payments` BEFORE INSERT 트리거 1개 | bank_transfer 주문 발급 시 매출을 `transfer_amount` 로 분류. 다른 결제수단·환불 불변 | SQL 2 | 없음(트리거만 제거) |
| 4 | `fix_manager_resolve_expired_order_bank_transfer_20261211.sql` | 함수 재정의(허용 결제수단 조건 1곳) | 판매 기간이 지난 상품의 계좌이체 대기 주문 처리 | 기존 `add_expired_order_resolution_20261031.sql` | 원본 정의로 복원 |
- SQL 2·3 은 SECURITY DEFINER 함수(`search_path=public`)와 invoker 가드 트리거(기존 `orders_guard_expired_resolution` 와 이름·역할 분리, BEFORE 트리거는 이름순 실행이라 충돌 없음 — 테스트로 공존 확인은 스텁 환경, **운영 정의 대조는 Precheck 필요**). SQL 4 는 repo 원본과 diff 2줄뿐(검증함); 운영 함수가 원본과 같은지는 Precheck 로 확인.
- **ON/OFF SQL(별도·승인 필요, 아직 파일 미적용)**: 켜기 `update public.bank_transfer_settings set enabled = true, updated_at = now(), note = '<승인 근거>' where singleton;` / 끄기 `... enabled = false ...`. 켜기 전 필수: 법률·세무 검토 완료, SQL 1~3(+필요 시 4) 적용·Verify 통과, 앱 화면 스위치 ON 배포 승인.
- 적용 후 즉시 확인: Verify 전체 통과 + `bank_transfer_settings.enabled = false`.

## 4. 법률·세무 출시 전 체크리스트(미완료 — 검토 전까지 운영 OFF 유지)
- [ ] 판매자는 센터, 모하빗은 주문·예약 중개 — 계약·이용약관과 실제 운영 일치 확인(회원 입금액은 센터 계좌로 직접 이동, 모하빗이 수령·보관·정산하지 않음). ※ 기존 `/manager/settlement` 문구는 "회원 결제 대금은 플랫폼 계좌로 먼저 수납"이라 PG 결제 기준 — 계좌이체와 구조가 다르다는 점을 약관에 구분 명시
- [ ] 통신판매중개자 의무·판매자 신원정보 표시(센터 상호·대표·사업자번호·연락처 노출 위치 확인)
- [ ] 선지급식 통신판매 구매안전서비스(에스크로) 적용 여부
- [ ] 환불·청약철회 정책(계좌이체 환불 계좌 수집 방식, 환불 책임 주체)
- [ ] 전자금융거래법상 별도 등록 여부(모하빗이 자금 이동에 관여하지 않는다는 전제 검증)
- [ ] 현금영수증 발급 의무와 안내 문구(센터 책임, 자동 발급 미구현)
- [ ] 부가가치세·수수료 매출 구분(모하빗 수수료가 있다면 별도)
- [ ] Apple·Google 오프라인 서비스 결제 정책(앱 내 안내·표현)
- [ ] 입금 기한·미입금 처리·부분/초과 입금 운영 정책, 입금자명 수집 문구
- 법적 위험이 확인되면: 서버 스위치 OFF + 화면 OFF 로 즉시 차단, 이미 접수된 주문·기록은 보존.

## 5. 검증 결과
| 항목 | 결과 |
|---|---|
| TypeScript(`tsc --noEmit`) | 오류 0 |
| ESLint | 변경 파일별 main 대비 비교: 신규 오류 0 (입금계좌 화면의 hooks 오류 1건은 발견 즉시 수정) |
| Vitest | 301 files / 3437 passed (main 300 files / 3421 + 신규 16), 10 skipped |
| SQL(PGlite `npm run test:sql`) | 382/382 (계좌이체 25: 서버 스위치 OFF 우회 차단·ON→OFF 보존·권한·롤백 가드·Verify/Precheck 포함) |
| Production build | 기본(OFF)·ON 둘 다 통과 |
| 브라우저 QA(격리 빌드, 모의 Supabase, 외부 호스트 차단, 실제 주문·결제 0건) | OFF 빌드: 계좌이체 미노출(서버가 true 여도), 서버 호출 0건, 강제 선택도 직접결제로만 접수 / ON 빌드: 서버 true·센터 허용일 때만 노출, false·오류·미허용·URL/저장소 강제는 숨김, 접수 요청 `bank_transfer`/pending/스냅샷 필드 미전송, 안내 계좌·복사·입금자명 수정, 직접결제 회귀 / 관리자: 오너·권한 스태프만 입금계좌·발급, 권한 없는 스태프 차단, 확인 대화상자 전 발급 0건 |
| Integration(CI), iOS/Android WebView | CI 에서 확인 / **실기기 WebView 는 BLOCKED**(클립보드 복사 포함 실기기 확인 필요) |
| 격리 Supabase 스택(실제 `fulfill_order`·쿠폰·포인트·자동예약 조합) | **미실행** — 운영 `fulfill_order` 정의와의 조합은 PGlite 스텁으로만 검증. SQL 적용 후 격리 스택 E2E 필요(BLOCKED) |

## 6. 알려진 제한·BLOCKED
- 격리 Supabase 스택 E2E(쿠폰·포인트·자동예약·주문 취소 복원 조합)·실기기 WebView 미확인.
- 입금 확인 시 매출 분류는 SQL 3 적용 후에만 정확(미적용 시 분류 0).
- 센터 계좌 변경 이력 전체 보존·계좌 변경 알림은 후속(TODO).
- 센터가 `pay_methods` 를 지정한 경우 센터 정보에서 "무통장입금(계좌이체)" 를 선택해야 노출(전체 허용 센터는 계좌 등록만으로 노출 — 서버 스위치 ON 이후).

## 7. 운영 SQL 적용 기록 (2026-12-22, 프로젝트 `bxntqggkfwnhcczsbqtj`, 사용자 승인: SQL 1·2·3)
| SQL | Precheck | 적용 | Verify |
|---|---|---|---|
| 1 `add_center_deposit_accounts_20261211.sql` | P1 16행: STOP 0 / REVIEW 1(`_is_owner_of_center` search_path 미고정 — 설계가 전제) | 완료 | 11/11 통과 |
| 2 `add_orders_bank_transfer_20261211.sql` | 10항목 전부 통과(기존 bank_transfer 주문 0건) | 완료 | 11/11 통과 · **서버 스위치 `enabled=false`** |
| 3 `add_payments_bank_transfer_breakdown_20261211.sql` | 전부 통과 | 완료 | 통과(기존 payments 20건의 transfer_amount 변화 없음) |
- 적용 후 상태: `bank_transfer_orders=0`, `deposit_accounts=0`, `server_switch_enabled=false`. 앱 코드(PR #300)는 미배포라 화면에 변화 없음.
- **적용 완료**: SQL 4(만료 상품 대기 주문 처리, 2026-12-22 승인 후 적용·Verify 2/2). **미적용**: 서버 스위치 ON(`bank_transfer_settings.enabled=false` 유지, 법률·세무 검토 + 별도 승인).
- 롤백: SQL 3 → 2 → 1 순서, 각 `.rollback.sql`(데이터가 있으면 중단·승인 필요).
