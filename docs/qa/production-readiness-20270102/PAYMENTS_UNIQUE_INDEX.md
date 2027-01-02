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
