# 실제 동시성 검증 — 데이터 정합성 후속 (Fix Sprint H, 2026-12-28)

범위: 테스트·문서·SQL **제안 파일**만 추가. 앱 코드·package.json·운영 DB·Storage·환경변수 변경 없음. 운영 SQL 실행 없음. **SQL 실행 필요: NO**(후보 SQL 은 미적용 제안).

## 0. 33/33 은 동시성 검증이 아니다
PR #327 의 `tests/sql/business-integrity-*.test.mjs`(33건)는 PGlite **단일 연결 직렬** 실행이다. "병렬 경쟁 NOT_MEASURED" 라고 #327 보고서가 스스로 밝혔고 이 문서도 그 33/33 을 동시성 통과로 세지 않는다. 아래는 별도로 만든 **독립 DB 세션 N개 동시 실행** 결과다.

## 1. 방법
- 격리 Postgres 17 컨테이너(`fixsprint-race-pg`, 포트 54720; 이미지 `supabase/postgres 17.6.1.165`) 하나를 새로 만들고, `tests/rls-real/run.sh` 와 같은 순서로 **저장소 SQL**(schema.sql + 마이그레이션 ~100개)을 적용. 기존 컨테이너·볼륨은 건드리지 않았고 종료 시 `rm -f -v` 로 본인 것만 정리.
- 각 시나리오 반복마다 서로 독립된 `psql` 세션(= 별개 Postgres 백엔드) N개를 띄우고, advisory-lock barrier 에서 **N개가 전부 접속·대기 중인 것을 확인한 뒤 한꺼번에 해제**해 같은 순간에 RPC 를 호출(authenticated 롤 + JWT sub 설정, SECURITY DEFINER 함수 그대로).
- 판정은 SQL 불변식(정원 초과, 활성 예약 중복, 잔여횟수 범위·이중 차감/환급, 주문당 결제·수강권 1건, 쿠폰 1회 사용, 포인트 잔액 ≥ 0 등). 업무 거절 메시지("이미 예약", "포인트가 부족" 등)는 정상 거절로 세고, 그 밖의 오류(deadlock, serialization 등)는 "예상 밖 오류"로 별도 집계.
- node-postgres 를 쓰지 않은 이유: `pg` 가 의존성에 없고 package.json 수정 금지(psql 프로세스 N개로 동일한 독립 연결 효과).
- 코드: `tests/real-concurrency/{lib.mjs,scenarios.mjs,README.md}`. 실행: `node tests/real-concurrency/scenarios.mjs`.
- **CI 편입 안 함(opt-in)**: 사유 = 약 4분/패스 + 이미지 용량, 공유 `test.yml` concurrency 그룹 점유 증가(기존 CI 잡 영향 우려), 기존 CI 포트와의 충돌 위험 회피. 54720 은 CI 에서 쓰지 않는 포트이고 `RACE_PORT` 로 바꿀 수 있어 이후 별도 워크플로로 올리는 것은 쉽다.

## 2. 결과 (정원 초과·중복·음수·이중 확정 등 위반 건수 / 반복 횟수)
세 가지 연결 수(2·8·16)로 각각 새 컨테이너에서 실행. 표의 값은 "위반 발생 반복 수 / 반복 수".

| ID | 시나리오 | 연결 2 ×30 | 연결 8 ×30 | 연결 16 ×10 | 예상 밖 오류 |
|---|---|---|---|---|---|
| S1 | 마지막 예약 정원 경쟁(정원 1, 서로 다른 회원이 동시 예약) | 0/30 | 0/30 | 0/10 | 0 |
| S2 | 동일 회원 중복 예약(같은 회원·수업·수강권 연타) | 0/30 | 0/30 | 0/10 | 0 |
| S3 | 예약↔취소 경합(확정자 취소 ×3 세션 + 신규 예약 + 대기자 승급; 연결 수는 최소 3) | 0/30 | 0/30 | 0/10 | 0 |
| S4 | 수강권 횟수 경합(잔여 1 수강권을 서로 다른 수업 N곳에 동시 사용) | 0/30 | 0/30 | 0/10 | 0 |
| S5 | 직접결제 주문 확정 경쟁(같은 주문에 `fulfill_order` 동시) | 0/30 | 0/30 | 0/10 | 0 |
| S6 | 중복 수강권 발급(`fulfill_order` ↔ 회원 자가취소 경합) | 0/30 | 0/30 | 0/10 | 0 |
| S7 | 쿠폰 중복 차감(같은 member_coupon 을 쓰는 주문 N건 동시 발급) | 0/30 | 0/30 | 0/10 | 0 |
| S8 | 포인트 중복 차감(같은 주문 `use_points` 중복 + 잔액 부족 주문 경쟁) | 0/30 | 0/30 | 0/10 | 0 |
| S11 | 일일/프라이빗 한도 경합, 수정 후(`fix_reservation_limit_race_20261023.sql` 적용) | 0/30 | 0/30 | 0/10 | 0 |
| S10 | **같은 시나리오, 수정 전(저장소 기본 본문)** — 4세션 고정 | 29/30 | 29/30 | 10/10 | 0 |
| S9 | **[특성화]** `payments.order_id` 유니크 부재: 함수 밖 INSERT N개 동시 | 30/30 | 30/30 | 10/10 | 0 |

결과 분포 예: S1 은 매 반복 `confirmed=1, waitlisted=N-1`; S5/S6 은 `order=done,payments=1` 또는 `order=cancelled,payments=0` 중 하나로만 끝남(경합이 실제로 양쪽 결과를 만들었음: S6 취소 승리 2~7/30). S7 은 매 반복 정확히 1건만 done.

### 운영 본문 스냅샷으로 재검증
`tests/sql/fixtures/prod-rpc-20261223/{reserve_class,cancel_reservation}.sql`(2026-12-23 운영 `pg_get_functiondef`)를 위 스키마 위에 덮어 설치(설치 후 `md5(prosrc)` 앞 8자리 = 운영 값 `4659d564`/`7f92d21c` 와 일치 확인)하고 예약을 `reserve_class` 로 호출. 연결 8 ×30:

| S1 | S2 | S3 | S4 | S11(한도) |
|---|---|---|---|---|
| 0/30 | 0/30 | 0/30 | 0/30 | 0/30 |

운영 `reserve_class` 스냅샷에는 `limit-race-lock`(advisory lock)이 이미 들어 있다 → **한도 경합 수정(`fix_reservation_limit_race_20261023.sql`)은 `reserve_class` 에 한해 운영 반영된 것으로 보인다.** `reserve_with_membership` 의 운영 본문은 스냅샷이 없어 NOT_MEASURED.

### 결함 판정
- **재현된 결함**: S10(저장소 기본 본문의 일일 한도 1·프라이빗 동시 한도 1 초과, 29/30) — 이미 수정 파일(`fix_reservation_limit_race_20261023.sql`)이 있고 수정 후 0/30 으로 확인. 신규 SQL 불필요, **운영 적용 여부 확인 필요**(`reserve_with_membership` 본문 md5 확인 — §4 읽기 전용 쿼리 3).
- **재현된 구조적 약점(결함 단정 아님, #327 관찰 O-2 확인)**: S9 — `payments.order_id` 에 유니크가 없어 함수 밖 INSERT 는 동시에 들어오면 중복 행이 실제로 생김(30/30). `fulfill_order` 경로(S5/S6/S7)는 주문 행 잠금 + done 가드로 안전. 후보 SQL: `fix_payments_order_new_paid_unique_20261228_proposed.sql`(부분 유니크 인덱스 1개, precheck/verify/rollback 포함, `rollback_…` 파일 별도). 격리 DB 에서 후보 적용 후 S9 0/30(210건 거절), S5·S6 0/30 유지. **미적용**. 운영에 이미 중복이 있으면 인덱스 생성이 실패하므로 DI-07 먼저(§4).
- **결함 없음(해당 반복 횟수·연결 수)**: S1~S8, S11, 운영 스냅샷 S1~S4. 위 표의 횟수·연결 수에서만이며 **완전 증명이 아니다**(경합은 확률적, 단일 호스트·로컬 지연, 격리 DB 는 운영과 다름).

## 3. 운영 스키마와 다른 부분 (#324 S1 보고서 + 이번 환경 대조)
| 항목 | 운영 | 이번 격리 DB(저장소 SQL) | 영향 |
|---|---|---|---|
| `reserve_class` | md5 `4659d564…` | 저장소 파일 본문(`26b69157…`) — 운영과 다름. 운영 스냅샷 fixture 로 별도 재검증(위) | 본문 동일성은 스냅샷 패스에서만 성립 |
| `cancel_reservation` | md5 `7f92d21c…` | `60fcabb8…` — 운영과 다름. 스냅샷 패스에서 운영 본문 사용 | 동일 |
| `reserve_with_membership`, `fulfill_order`, `use_points` 등 | 운영 본문 미확보(스냅샷 없음) | 저장소 본문(`ea6c14e2`/`858eed84`/…) | S5~S8 은 "저장소 본문 기준" |
| `orders.verified` 컬럼 | 운영에 있음(추정) | 저장소 마이그레이션에 없어 `tests/rls-real/05_shims.sql` 로 보정 | 금액 검증 경로 일부만 동일 |
| `selected_size` 서버 검증(`orders_validate_selected_size` 트리거) | **운영 적용 여부 불명**(#327: BLOCKED) | 제안 파일(`add_orders_selected_size_validation_20261109_proposed.sql`) 미적용 = 트리거 0개. `orders.selected_size` 컬럼은 있음 | 이번 동시성에서 selected_size 미검증 |
| `payments.order_id` 유니크 | 저장소 SQL 에 없음. 운영 실제 인덱스는 **미확인**(§4) | 없음(idx 만) → S9 재현 | 후보 SQL 제안 |
| 보안 하드닝 6건(F1·B1·F3·B2·B3·F2) | 반영됨(운영) | **미반영**(anon 쓰기 GRANT 등 — 이번 테스트는 authenticated/관리자 경로, 권한 거절 동작은 검증 대상 아님) | 권한 회귀 미탐지 |
| 운영에만 있는 함수 53개(NICEPAY·계좌이체·만료 주문 해결 등) | 있음 | 없음 | 해당 경로 동시성 NOT_MEASURED |
| 함수 본문 상이 65개(공통 170개 중, baseline 기준) | — | 이번 DB 는 baseline 이 아니라 rls-real 적용 순서라 개수는 다를 수 있음 | 예약·결제·상품 함수 상당수가 운영과 다를 수 있음 |
| 테이블/인덱스 수 | 103 테이블 / 210 인덱스 | 73 테이블(public) | 정의 단위 동등성 미검증(S2 계획) |
| Postgres 버전 | 17.x(Supabase) | 17.6 | 동일 계열 |
| `pg_cron`/Realtime/Storage/Auth 확장 동작 | 있음 | 없음/shim(`auth.uid()`) | 트리거·알림 외부 연동 미검증 |

## 4. 운영 읽기 전용 대조 — **BLOCKED**
- 메인 체크아웃의 Supabase CLI 는 `supabase db query --linked` 가 `Cannot find project ref` 로 실패(링크 메타 파일은 있으나 CLI 가 링크 상태로 인식하지 않음; `projects list` 에서도 linked=false). 계정에 프로젝트가 2개(하나 INACTIVE CI)이긴 하나 운영 ref 를 **추측해 `--project-ref` 로 조회하지 않았고** 링크를 바꾸지도 않았다. 운영 조회 0건, 쓰기 0건.
- 승인·링크 확인 후 읽기 전용으로 실행할 것(식별자 출력 없음, `begin read only` 로 감싸기):
  1. `docs/qa/production-reliability-20261224/sql/business_integrity_checks_count_only_readonly.sql`(PR #327, COUNT 21종) — 특히 DI-01/02/03(정원·중복·음수), **DI-07(주문당 new·paid 결제 2건 이상: 후보 인덱스 생성 가능 여부)**, DI-09b(쿠폰 이중 사용), DI-10c(포인트 음수).
  2. `select exists(select 1 from pg_trigger where tgname='orders_validate_selected_size' and not tgisinternal) as trigger_exists;` (selected_size 적용 여부)
  3. `select proname, left(md5(prosrc),8) from pg_proc where pronamespace='public'::regnamespace and proname in ('reserve_with_membership','fulfill_order','use_points','reserve_class','cancel_reservation');` (운영 본문 동일성: 한도 경합 수정·본 문서 대상 함수 확인)
  4. `select indexdef from pg_indexes where schemaname='public' and tablename='payments';` (order_id 유니크 존재 여부)
- 실행 명령 예(승인 후): `supabase db query --linked -f <위 SQL 파일>` — `begin read only;` 로 감싼 임시 파일 사용.

## 5. SQL 후보 (미적용, 신규 결함 SQL)
파일: `fix_payments_order_new_paid_unique_20261228_proposed.sql`, `rollback_fix_payments_order_new_paid_unique_20261228_proposed.sql`.
```sql
-- PRECHECK(읽기 전용, 0 이어야 함)
select count(*) as dup_orders from (select order_id from payments
  where order_id is not null and sale_type = 'new' and status = 'paid' group by order_id having count(*) > 1) d;
-- APPLY
create unique index if not exists uq_payments_order_new_paid
  on public.payments (order_id) where order_id is not null and sale_type = 'new' and status = 'paid';
-- VERIFY(읽기 전용)
select indexdef from pg_indexes where schemaname='public' and indexname='uq_payments_order_new_paid';  -- 1행
-- ROLLBACK(조건: 정상 결제가 이 인덱스로 거절된다는 보고 시)
drop index if exists public.uq_payments_order_new_paid;
```
주의: 환불 행(sale_type≠new)·order_id NULL 수기 결제는 영향 없음. 정상 흐름에서 같은 주문에 new·paid 를 2건 만드는 경로가 있는지(예: 분할 결제)는 운영 코드/데이터로 확인되지 않았다 → 적용 전 DI-07 과 `lib/` 의 payments 삽입 경로 검토 필요. 정책 판단이 필요한 항목이라 **자동 적용 금지**.

## 6. 한계·NOT_MEASURED
- 관리자 배치(`admin_assign_reservation`)·강제취소·휴일 취소·수강권 양도/환불/만료 연장의 동시성, NICEPAY/계좌이체 경로, 알림 트리거 부수효과: 미측정.
- S3 의 "대기 승급 ↔ 신규 예약" 은 확정 정원 초과와 승급 누락만 검사(위반 0). 수업 마감·취소 마감 시각 경계는 이 테스트 범위 밖(#292).
- 단일 호스트 지연(수 ms)에서의 결과이며, 운영의 네트워크·PgBouncer(트랜잭션 풀링)·부하 환경은 재현하지 않았다.
- S10(수정 전)은 저장소 기본 본문 기준 기준선이다. 이미 수정 적용된 DB 에서 `RACE_REUSE` 로 재실행하면 위반 0 으로 나오므로 새 컨테이너 필수(README).

## 7. 재현
```bash
node tests/real-concurrency/scenarios.mjs                                   # 기본: 연결 8, 반복 30, 새 컨테이너
RACE_PROD_RPC=1 RACE_ONLY=S1,S2,S3,S4,S11 node tests/real-concurrency/scenarios.mjs   # 운영 본문 스냅샷
RACE_PRE=fix_payments_order_new_paid_unique_20261228_proposed.sql RACE_ONLY=S5,S6,S9 node tests/real-concurrency/scenarios.mjs  # 후보 SQL 효과(격리 DB)
```

## 8. CHANGELOG 항목 초안 / TODO 후보 (docs/CHANGELOG.md·TODO.md 는 코디네이터가 통합)
- CHANGELOG(2026-12-28): `test(concurrency): 독립 DB 세션 N개 실제 동시성 검증 하네스(tests/real-concurrency, opt-in) 추가 — 예약 정원/중복/취소/수강권 횟수/주문 확정/쿠폰·포인트. 저장소 기본 본문의 한도 경합(수정 전 29/30) 재현·수정 후 0/30, 운영 reserve_class 스냅샷 0/30. payments.order_id 유니크 부재 후보 SQL(미적용) 추가.`
- TODO 후보: (P2) 운영 읽기 전용으로 DI-07·본문 md5 확인 후 `fix_payments_order_new_paid_unique_20261228_proposed.sql` 적용 여부 결정 / (P2) `reserve_with_membership` 운영 본문 확인 → `fix_reservation_limit_race_20261023.sql` 운영 반영 확인 / (P3) `admin_assign_reservation`·강제취소 운영 본문 확보 후 동시성 시나리오 추가 / (P3) 이 하네스를 별도 워크플로로 CI 편입 검토.
