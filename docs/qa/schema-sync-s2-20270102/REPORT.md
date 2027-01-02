# 스키마 재현성 S2 — CI 격리 baseline 을 운영 카탈로그로 동기화 (2027-01-02, Draft)

S1(#324)은 "차이가 있다"는 조사 문서였다. S2 는 그 차이를 **격리 환경에만** 반영하는 델타 마이그레이션이다. 운영 DB 는 읽기 전용 SELECT 만 했고(레코드·PII 미조회, 카탈로그 메타데이터·함수 정의만) 운영에는 어떤 SQL 도 실행하지 않았다.

## 0. 접근 상태
| 대상 | 상태 |
|---|---|
| 운영 | 읽기 전용 조회 완료 (프로젝트 ref 를 명시한 `--linked` 조회, SELECT 만) |
| CI baseline (기존 4개 마이그레이션) | **보존**(수정 없음). 델타를 뒤에 추가 |
| 공유 DEV | **BLOCKED** — 로컬 CLI 미링크, 링크 변경·환경 기동 안 함 |
| 로컬 Docker/Colima 스택 | **사용 안 함**(다른 세션 사용 중, 볼륨 보호). 검증은 PGlite + CI 격리 스택 |

## 1. 방법
1. `scripts/schema-drift/snapshot.sql`(읽기 전용 한 문장)을 운영·baseline 양쪽에서 실행 → (kind,key,val) 2,648행 vs 2,268행.
2. `scripts/schema-drift/compare.mjs` 로 차이 분류(운영에만/baseline에만/정의 상이).
3. `scripts/isolated/sync/generateSyncMigrations.mjs` 가 운영 정의(`prod_detail.sql`, `prod_function_defs.sql` 추출 결과)에서 **차이 나는 객체만** 멱등 DDL 로 생성. SQL 파일 일괄 실행이 아니다.
4. PGlite 에 baseline + 델타를 적재해 다시 비교, SQL 회귀 테스트로 고정.

## 2. 전후 (운영 대비 차이 항목 수)
| 종류 | 전 (운영에만 / baseline에만 / 상이) | 후 |
|---|---|---|
| 테이블 | 12 / 0 / 0 | 0 |
| 컬럼 | 106 / 0 / 0 | 0 |
| 제약조건 | 56 / 0 / 3 | 0 |
| 인덱스 | 27 / 0 / 0 | 0 |
| 트리거 | 27 / 0 / 0 | 0 |
| 정책(public+storage) | 10 / 5 / 23 | 0 |
| 함수 | 52 / 0 / 75 | 0 |
| 테이블 GRANT | 27 / 0 / 178 | 0 |
| 컬럼 GRANT | 62 / 0 / 0 | 0 |
| 확장 | 6 / 0 / 0 | 6 (환경 고유 — §4) |
| **합계** | **669** | **6** |

적용 순서는 의존성 순: `01 테이블·시퀀스·컬럼` → `02 함수(하드닝/예약·취소/주문·결제/기타 순, ACL 포함)` → `03 제약·인덱스·트리거` → `04 정책` → `05 GRANT`.

우선순위 1~5(하드닝 6건, reserve_class/cancel_reservation, 예약 적격성, 주문·수강권·결제, 계좌이체)는 모두 위 델타에 포함되어 `md5(prosrc)` 가 운영과 일치한다(테스트로 고정: reserve_class `4659d564…`, cancel_reservation `7f92d21c…`, manager_dashboard_summary `9cd57c06…` 등).

## 3. 검증
- `node --test tests/sql/isolated-baseline-sync.test.mjs`: 11개 통과 — 적재 오류 0, 재적용 멱등, 개수 일치(테이블 103·함수 224·정책 212·인덱스 210·트리거 64), search_path 미고정 SECURITY DEFINER 0, anon 쓰기 GRANT 0, 핵심 함수 본문 해시 6개 일치.
- 재설치 반복: baseline+델타를 PGlite 에 두 번 적재한 스냅샷이 동일(차이 0).
- **CI 격리 스택(실제 GoTrue/PostgREST) 적용 결과는 PR 의 CI 로 확인** — 아래 §5 에 기록.

## 4. 알려진 잔여·한계
- 확장 6개(pg_cron, pg_net, pg_stat_statements, pgcrypto, supabase_vault, uuid-ossp)는 격리 스택이 기본으로 다르게 제공하는 환경 항목 — 비교기에서 "존재 여부"만 본다. 이 확장을 쓰는 함수(스케줄러 등)는 본문만 동일하고 실행은 격리 스택에서 불가할 수 있다.
- 비교한 범위: 테이블·컬럼(타입/NULL/기본값/생성)·제약·인덱스·트리거·정책·함수(본문 md5·속성·ACL·소유자)·테이블/컬럼 GRANT·enum·뷰 본문 해시. **미비교**: 시퀀스 GRANT, 스키마 GRANT, 기본 권한(ALTER DEFAULT PRIVILEGES), Storage 버킷 설정·`storage` 스키마의 정책 외 객체, Edge Function 코드, 공개 스키마 밖 객체, 테이블 스토리지 옵션.
- 시퀀스는 `nextval` 기본값이 쓰는 것만 생성.
- 제약 3개(orders_status_check, orders_payment_provider_check, payments_payment_provider_check)는 DROP 후 재추가 — 기존 시드 행이 위반하면 CI 에서 드러난다.
- **이 마이그레이션에는 운영 함수 본문·RLS 정의가 들어 있다.** 저장소가 PUBLIC 이면 공개된다(비밀값/URL/토큰/이메일 패턴 스캔은 0건). 공개 여부는 별도 승인 항목(#335 참고).
- `expired-order-qa` 워크플로의 `applyProdParity.sh` 는 옛 SQL 을 baseline 위에 덧씌운다. 동기화 이후에는 중복이거나 함수를 옛 정의로 되돌릴 수 있어 **후속 정리 필요**(이 PR 은 해당 워크플로 경로를 건드리지 않아 트리거되지 않음).
- F1·B1·F3·B2·B3·F2 는 운영에 이미 적용된 것의 반영이며 운영 SQL 은 새로 만들지 않았다.

## 5. CI 결과
PR #349 체크(HEAD `d59297f3`): Build·Lint·Unit·SQL 회귀·Integration·E2E 1~4/4 전부 통과. 초기 실행의 실패 2건은 ① 마이그레이션 목록 고정 단위 테스트(목록 갱신) ② `[24-17]`(운영은 PG 출처 없는 수강권 자가 환불을 거부 — 테스트를 운영 동작 기준으로 수정), E2E 3/4 1회는 도커 네트워킹 인프라 오류로 재실행 통과.

## 6. 재현 절차
```
# 1) 운영 읽기 전용 스냅샷(세션 임시 폴더에 저장 — 저장소에 넣지 않는다)
supabase db query --linked -f scripts/schema-drift/snapshot.sql -o json > prod_snapshot.json
supabase db query --linked -f scripts/isolated/sync/prod_detail.sql -o json > prod_detail.json
supabase db query --linked -f scripts/isolated/sync/prod_function_defs.sql -o json > fn_defs.json
# 2) baseline 스냅샷
node scripts/schema-drift/snapshotPglite.mjs base_snapshot.json
# 3) 생성 + 확인
node scripts/isolated/sync/generateSyncMigrations.mjs <위 JSON 폴더> isolated-supabase/supabase/migrations
node scripts/schema-drift/snapshotPglite.mjs after.json isolated-supabase/supabase/migrations/2027*.sql
node scripts/schema-drift/compare.mjs prod_snapshot.json after.json
```
운영이 바뀌면 같은 절차로 새 날짜의 델타를 만든다(기존 델타는 수정하지 않는다).

## 6. 운영에 함수 수정 SQL 이 적용된 뒤 baseline·고정 해시 동기화 절차 (2027-01-02 준비)
배경: 실센터 파일럿 QA 세션이 `create_class_safe`·`create_recurring_classes_safe`·`update_class_safe`·`manager_set_attendance`·`cancel_reservation`·`manager_book_member` 수정 SQL(미적용 초안)을 작성 중이다. **운영에 적용되기 전에는 이 저장소의 baseline·해시를 바꾸지 않는다**(미적용 SQL 을 적용된 것으로 간주 금지).
적용이 확인되면 한 번에 다음을 한다(기존 마이그레이션 파일은 수정하지 않고 **새 파일로 추가**):
1. 운영에서 **읽기 전용**으로 함수 정의·ACL 을 다시 조회(`scripts/isolated/sync/prod_function_defs.sql` 과 `prod_detail.sql`, 출력은 저장소 밖 보관).
2. `node scripts/isolated/sync/generateSyncMigrations.mjs` 로 새 날짜의 `*_sync_after_<변경명>.sql`(함수만 `create or replace` + ACL)을 생성해 `isolated-supabase/supabase/migrations/` 에 추가하고 `tests/unit/isolatedSupabaseBaseline.test.ts` 의 마이그레이션 목록 기대값에 한 줄 추가.
3. **고정 해시 갱신**(이 두 파일뿐): `tests/sql/isolated-baseline-sync.test.mjs`(6개 함수 md5)와 `tests/sql/kst-rpc-boundaries.test.mjs` 의 `PROD_MD5`(reserve_class / cancel_reservation / calc_deadline) 및 `tests/sql/fixtures/prod-rpc-20261223/*.sql` 스냅샷. 수정된 함수가 `cancel_reservation` 이면 #357 의 시간 판정 테스트 34개가 새 본문에서도 통과하는지 반드시 재실행(시각·마감 로직이 바뀌었을 수 있음).
4. `scripts/schema-drift/snapshotPglite.mjs` + `compare.mjs`(#350 병합 후에는 `drift.mjs`)로 운영 스냅샷 vs baseline 을 비교해 차이가 확장 6건뿐인지 확인, `tests/sql` 전체·Integration 재실행.
5. 파일럿 세션의 SQL 이 적용 전 상태의 본문(md5 가드)과 **S2 baseline 의 현재 본문이 같음**은 이미 양쪽에서 확인됨(파일럿 세션 회신: 6개 함수 md5 일치).
동기화 전에 파일럿 SQL 을 CI 격리 스택에서 먼저 검증하고 싶다면 baseline 을 바꾸지 말고 **그 SQL 을 테스트 안에서만 적용**한다(`tests/sql` 의 트랜잭션 롤백 방식 — #323 브랜치의 `withdrawal-access-s2.test.mjs` 가 예시).
