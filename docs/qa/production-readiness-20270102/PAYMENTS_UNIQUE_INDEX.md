# payments.order_id 부분 유니크 인덱스 (E-1, 2027-01-02) — 제안·운영 미적용

후보(#344 `fix_payments_order_new_paid_unique_20261228_proposed.sql`)를 운영 적용 가능한 독립 파일 4개로 재정리했다. 이전 제안 파일은 단순 `create unique index`(쓰기 잠금) 형태라 **이 세트가 대체**한다.

| 파일 | 역할 |
|---|---|
| `preflight_payments_order_new_paid_unique_20270102.sql` | 읽기 전용 사전 확인(중복 그룹, 같은 정의/이름 인덱스의 **정의·유효성**, 규모, 분포) |
| `fix_payments_order_new_paid_unique_20270102.sql` | 적용(`CREATE UNIQUE INDEX CONCURRENTLY`, 트랜잭션 밖 단독 실행) |
| `verify_payments_order_new_paid_unique_20270102.sql` | 정의·`indisvalid`·중복 0 확인 |
| `rollback_payments_order_new_paid_unique_20270102.sql` | `DROP INDEX CONCURRENTLY` |

## 검토 결과
- **운영 현황(사용자 전달 2027-01-02, 적용 직전 재확인 필요)**: 동일 주문 신규 paid 중복 그룹 0건, `uq_payments_order_new_paid` 미적용. 저는 운영을 직접 조회하지 못했다(BLOCKED).
- **같은 이름 ≠ 올바른 정의**: preflight P2 가 이름뿐 아니라 `indexdef`/`indisunique`/`indisvalid` 를 본다. 이름이 같은데 정의가 다르거나 INVALID 면 적용하지 말고 원인 확인.
- **다른 이름의 동등 인덱스**: 저장소 baseline 에는 `idx_payments_order(order_id)`(비유니크)만 있다. 유니크 인덱스가 다른 이름으로 이미 있으면 P2 의 `indisunique` 조건에 걸려 나온다.
- **부분 조건의 적절성**: `order_id IS NOT NULL AND sale_type='new' AND status='paid'`.
  - 수기 등록(`lib/sales.ts`)은 `order_id` 를 쓰지 않는다 → NULL, 영향 없음.
  - 환불은 `sale_type='refund'`(음수), 미수금 수납은 `'unpaid_pay'`, 서비스 지급은 `'service'` → 조건 밖.
  - 결제수단 분할은 한 행의 `card/cash/transfer/point/direct_amount` 열이다(복수 행 아님) → 분할 결제 때문에 같은 주문에 `new/paid` 2행이 생기는 정상 경로 없음.
  - 직접결제는 `fulfill_order`(주문 행 잠금 + `done` 가드)에서 1회만 기록 → 정상 흐름 차단 없음.
  - `status`·`sale_type`·`order_id` 를 `new/paid` 상태로 **되돌리는 UPDATE** 는 저장소에 없다(`update payments` 전수 확인: memo 갱신 등).
- **NULL**: 부분 조건이 `order_id IS NOT NULL` 이므로 NULL 다수는 제약과 무관. FK 는 `ON DELETE SET NULL` 이라 주문 삭제로 NULL 이 되면 제약에서 빠진다(중복 생성 불가).
- **생성 중 신규 중복**: `CONCURRENTLY` 는 중복이 동시에 들어오면 실패·INVALID 잔해를 남긴다 → verify V2 로 확인, rollback 으로 제거 후 재시도. 쓰기는 막지 않는다.
- **잠금/크기**: `CONCURRENTLY` 는 쓰기 차단 잠금이 없다(SHARE UPDATE EXCLUSIVE). 운영 테이블 크기는 P4 로 확인.
- **제약 위반 시 동작**: 같은 주문의 2번째 `new/paid` INSERT → `23505`. 이 위반은 실제 이중 결제 신호다.
- **#344 병합과의 관계**: 병합은 파일만 추가한다. 어떤 워크플로도 루트 `*_proposed.sql`/이 파일을 적용하지 않는다(확인). 적용은 사람이 SQL Editor 에서.

## 실제 동시성 근거
`tests/real-concurrency` S9: 함수 밖 동시 INSERT 로 중복 30/30 재현, 인덱스 적용 시 차단. `fulfill_order` 경로는 중복 0(S5/S6).

## 상태
운영 SQL 실행: **NO**. 적용은 별도 승인.

## 로컬 실측(임시 PostgreSQL 16 컨테이너, 운영 아님 — 단순화한 orders/payments 테이블)
preflight(중복 0) → apply(`CONCURRENTLY`, 정의 일치·`indisvalid=t`) → 같은 주문 2번째 `new/paid` INSERT 가 유니크 위반으로 거절 → 환불 행·`order_id NULL` 다수 행은 허용 → 중복이 이미 있을 때 생성 실패 + `indisvalid=false` 잔해 → rollback(`DROP INDEX CONCURRENTLY`)으로 제거까지 확인했다. 컨테이너는 라벨 붙은 자기 것만 `rm -fv` 로 정리. 운영 스키마와의 차이(다른 컬럼/제약/트리거)는 NOT_MEASURED.

## 2027-01-02 보강 — 운영 읽기 전용 대조와 적용 방식 변경 (Controlled Production Integration Sprint G-2)
조회 대상: **운영 project ref `bxntqggkfwnhcczsbqtj`**, SELECT 만(정의·집계).
| 항목 | 운영 실측 |
|---|---|
| 기존 인덱스 | `payments_pkey`, `idx_payments_center_date`, `idx_payments_order`(비유니크 btree(order_id)). `uq_payments_order_new_paid` 및 유사 이름 **없음** |
| 중복 그룹(`order_id is not null and sale_type='new' and status='paid'`) | **0그룹** (최대 중복 0) |
| 분포 | new/paid 8(order_id 보유 5), refund/paid 7(order_id 0), service/paid 5(order_id 0). 한 주문에 결제 행이 2개 이상인 주문 0 |
| 규모 | 20행, 696 kB, 조회 시점 활성 세션 1 |
| 스키마 | `order_id uuid NULL`, `sale_type`/`status` NOT NULL, FK `ON DELETE SET NULL`, CHECK: sale_type ∈ {new,renew,trial,upgrade,refund,unpaid_pay,transfer_fee,service}, status ∈ {pending,paid,refunded,failed} |
※ 행 수가 작아 "현재 0"이 미래 안전을 보장하지 않는다 — 이 인덱스는 **이중 결제 INSERT 를 막는 방어선**이다.

### 케이스별 영향(부분 조건 `order_id IS NOT NULL AND sale_type='new' AND status='paid'`)
- 직접결제(`pay_method='direct'` 주문 8건 존재): 확정 시 주문당 new/paid 1건 — 영향 없음(코드 경로상 중복 INSERT 없음).
- 수기 매출 입력: `order_id` NULL → 조건 밖. 환불: `sale_type='refund'` → 조건 밖. 미수금 수납(`unpaid_pay`)·서비스 지급(`service`)·renew/trial/upgrade/transfer_fee → 조건 밖.
- 분할결제: 한 행의 컬럼(현금/카드/포인트 금액)이라 한 주문에 new/paid 행이 여러 개가 아님(코드 확인).
- 상태 전환: pending→paid 로 갈 때 이미 paid 행이 있으면 23505 로 거절(의도한 이중결제 방지). paid→refunded 는 조건에서 벗어나므로 제약 해제(재결제 허용).
- 주문 삭제: FK SET NULL 로 order_id 가 NULL 이 되면 조건 밖으로 빠진다(제약 해제 방향, 위반 불가).
- 생성 시점 중복: 동시 INSERT 2건이면 하나는 23505 — 애플리케이션이 이 오류를 어떻게 다루는지(사용자 문구) 는 NOT_TESTED. `fulfill_order` 는 행 잠금 + done 가드를 쓰므로 정상 흐름에서는 발생하지 않는다.

### 적용 방식 변경(CONCURRENTLY → 기본 트랜잭션)
- 운영 payments 는 20행/696 kB 이므로 `CREATE UNIQUE INDEX CONCURRENTLY` 의 이점(쓰기 비차단)이 사실상 없고, 단점이 남는다: 트랜잭션 밖에서 실행해야 하고(SQL Editor 다중 문장 불가), 실패 시 **INVALID 인덱스 잔해**가 남으며, 사후 검증·롤백이 원자적이지 않다.
- 기본 `fix_payments_order_new_paid_unique_20270102.sql`: 단일 트랜잭션, `lock_timeout 3s`(긴 트랜잭션 뒤에 줄서서 다른 쓰기를 막지 않음), `statement_timeout 30s`, 드리프트 가드(컬럼 타입, **같은 이름 인덱스는 정의 문자열까지 정확히 일치**해야 통과, INVALID 잔해 중단), 중복 그룹이 있으면 **삭제·병합 없이 중단**, 같은 트랜잭션 사후 검증(unique+valid+ready). 대안 `_concurrently_…_alt.sql` 은 테이블이 커졌을 때를 위해 보존.
- 검증(임시 PG16, 8개 시나리오): 정상 적용·유효성, 재적용 멱등, 2번째 new/paid 거절(23505) 및 refund/NULL order/refunded/service 허용, 다른 정의의 동명 인덱스에서 중단, 중복 존재 시 중단(행·인덱스 불변), 블로킹 쓰기 중 lock_timeout 3s 후 실패(인덱스 잔해 없음), verify 통과·rollback 제거, ALT 파일 정상.
- 운영 중복 발견 시 처리안(자동 삭제 금지): preflight P1 로 그룹/주문 ID 를 확인 → 각 그룹의 `paid_at`·금액·provider_order_id·연결 주문 상태를 비교 → 실제 이중 결제면 환불 절차(정책 결정), 단순 중복 기록이면 한 건을 `status`/`order_id` 정정하는 별도 승인 SQL. 이번 운영 조회는 중복 0 이었다.
- **운영 SQL 실행: NO.**
