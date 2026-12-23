# DB 스키마 재현성 S1 — 운영 vs CI 격리 baseline 비교 (2026-12-24, 문서 PR)

범위: 읽기 전용 비교. 운영은 `SELECT` 만, CI baseline 은 저장소 파일 정적 분석. **레코드·PII·토큰 미조회**(개수·본문 md5·정의만). 운영 변경 없음. 계획 문서: `docs/qa/applied-sql-20261223/SCHEMA_REPRODUCIBILITY_PLAN.md`.

## 0. 비교 대상과 접근 상태
| 대상 | 상태 |
|---|---|
| 운영(Production) | 읽기 전용 조회 완료(함수 224개 인벤토리·정책·인덱스·권한 개수·확장) |
| CI 격리 baseline | `isolated-supabase/supabase/migrations/*`(4개 파일) 정적 분석 완료. CI 는 이 4개만으로 스택을 띄운다(`supabase start`), 루트 `add_*/fix_*.sql` 560여 개는 자동 적용되지 않음 |
| 공유 DEV | **BLOCKED** — 로컬 CLI 가 이 프로젝트에 링크돼 있지 않고(IPv6 미지원 안내), 링크 변경·정지된 환경 시작은 하지 않는다. baseline(2026-10-27 shared-DEV schema-only dump)과 `scripts/isolated/verifyBaselineParity.mjs`(DEV↔baseline 비교)가 있으나 이 세션에서 실행하지 못함 |

## 1. 개요 수치 (운영 | baseline)
| 항목 | 운영 | baseline | 비고 |
|---|---|---|---|
| public 함수(이름 기준) | 223 | 170 | 운영에만 53개, baseline 에만 0개 |
| 함수 본문 md5 동일 / 상이 | — | 105 동일 / **65 상이** | 공통 170개 중 |
| SECURITY DEFINER 중 search_path 미고정 | **0** | **20 이름** | B1 미반영 |
| 테이블 / 정책 / 인덱스 / 트리거 | 103 / 205 / 210 / 64 | 91 / 200 / 57 / 35 | 개수만 비교(정의 동등성은 미검증) |
| anon 테이블 쓰기류 GRANT | **0** | 87문 | B3 미반영 |
| anon 실행 가능 함수 | 89 | GRANT 12문(다른 방식으로 PUBLIC 실행 가능성 있음) | B2 반영 여부는 §2 |
| 확장 | pg_cron, pg_net, pg_stat_statements, pgcrypto, plpgsql, supabase_vault, uuid-ossp | 격리 스택 기본(일부 없음 — `KNOWN_ISOLATED_ONLY` 목록 참조) | |
| 활성 대표 프로필 유니크 인덱스 `profiles_one_active_primary_per_account` | 있음 | 있음 | 일치 |

## 2. 질문별 결과
1. **F1·B1·F3·B2·B3·F2 가 CI baseline 에 반영됐는가 → 전부 미반영(운영 적용 전 상태)**. F1: `manager_dashboard_summary` 본문 상이(운영 `9cd57c06…` ≠ baseline `434afb64…`). B1: baseline 에 search_path 미고정 SECURITY DEFINER 20개. B3: baseline 에 `GRANT ALL ON TABLE … TO anon` 계열 87문(예: `center_subscriptions` anon ALL; 운영 anon 쓰기 0). F3: baseline 에서 `billing_key` 컬럼 접근 제한 미반영(테이블 전체 GRANT). F2: 알림톡 정책 이름이 운영 `…알림톡권한자…`, baseline `…매니저…`로 다름. → **CI 의 Integration/E2E 는 보안 하드닝 이후 권한 모델을 검증하지 못한다**(하드닝이 만든 permission denied 회귀를 CI 가 잡지 못함, 반대로 baseline 의 넓은 권한 때문에 통과하는 테스트가 있을 수 있음).
2. **`reserve_class` / `cancel_reservation` 불일치 → 확인**. 운영 `reserve_class` `4659d564…`, baseline `53bb66a3…`; `cancel_reservation` 운영 `7f92d21c…`, baseline `e13d64ff…`. 어느 저장소 SQL 파일과도 md5 일치하지 않는다(#319 에서 운영 `pg_get_functiondef` 스냅샷을 fixture 로 보존·md5 고정). → #292(간헐 Integration 실패)는 **CI 가 운영과 다른 예약/취소 함수로 돌고 있다**는 점이 원인 후보로 남는다(미확정).
3. **#304 적격성 테스트의 CI 스키마 일관성**: 관련 함수 `filter_eligible_class_ids`, `fetch_purchasable_products`, `can_write_class`, `create_class_safe`, `reserve_with_membership` 모두 baseline 본문이 운영과 **상이**. `tests/integration/scenarios/membership-visibility-coupons.test.ts` 등이 이 함수 군에 의존 → CI 통과가 운영 동작 보증이 아니다. (`calc_deadline`·`has_permission` 은 일치.)
4. **루트 SQL ↔ 실제 운영 적용 상태 매핑**: 루트에 `add_*/fix_*.sql` 약 560개, `supabase/migrations/` 는 1개, 운영 `supabase_migrations.schema_migrations` 에는 2026-12-23 적용 6건 등 일부만 기록. **루트 SQL 파일명만으로는 운영 적용 여부를 알 수 없다**(예: `reserve_class` 는 어떤 파일과도 일치하지 않음 = 파일 외 경로(대시보드/ChatGPT 직접 실행 등)로 바뀐 이력). 적용 여부의 진실은 운영 카탈로그뿐.
5. **Integration/E2E 신뢰도 영향**: (가) 보안 하드닝 6건 미반영 → 권한 회귀 미탐지, (나) 비즈니스 함수 65개 본문 상이 → 예약·결제·상품 노출·알림 관련 결과가 운영과 다를 수 있음, (다) 운영에만 있는 함수 53개(NICEPAY·계좌이체·만료 주문 해결·`nicepay_*`·`bank_transfer_*` 등)는 CI 에서 아예 없음 → 해당 기능 테스트는 이 스택에서 검증 불가(해당 테스트는 별도 isolated 월드/PGlite 사용). 따라서 CI 초록 = "baseline 스키마에서의 동작"이지 "운영에서의 동작"이 아니다.
6. **S2 우선순위 설계(제안, 이번 PR 은 실행하지 않음)**
   - **P1(필수)**: 운영 카탈로그 기준 함수 정의·권한·정책을 **함수 단위 델타 마이그레이션**으로 baseline 에 추가(`isolated-supabase/supabase/migrations/2026…_sync_prod_functions.sql`): ① 상이 65개 중 예약·취소·결제·상품·권한 핵심 함수부터, ② 하드닝 6건(F1·B1·F3·B2·B3·F2)의 최종 상태, ③ 운영 전용 53개. 생성 방법은 운영 `pg_get_functiondef` 읽기 전용 덤프(비밀 없음) → 파일화 → 로컬 격리 DB 에 적용해 md5 동일성 확인.
   - **P2**: 테이블 컬럼·제약·인덱스(103 vs 91 테이블, 인덱스 210 vs 57)의 정확한 델타 산출(이번엔 개수만 비교). 정책·트리거 정의 동등성 비교.
   - **P3**: baseline 재생성 절차(`scripts/isolated/dumpBaseline.md`)를 "공유 DEV → 운영 카탈로그"로 기준 전환할지 결정(DEV 와 운영의 차이 자체도 점검).
   - 하지 않음: 전체 baseline 일괄 재생성, 운영 DB 클론, `supabase/migrations` 자동 배포 구성.
7. **정기 스키마 드리프트 점검 제안**: 주 1회(또는 SQL 적용 직후) 읽기 전용 스크립트로 ① 운영 함수 이름·인자·SECURITY DEFINER·search_path·anon/authenticated 실행 권한·`md5(prosrc)` 목록, ② 정책 수/정의 md5, ③ 테이블 GRANT 요약을 JSON 으로 추출해 저장소의 `docs/qa/schema-snapshots/` 기준 파일과 비교, 차이를 리포트(자동 수정 없음). 같은 JSON 을 CI baseline(PGlite/격리 DB 적용 결과)에도 생성해 **운영↔baseline** 차이 건수를 숫자로 추적(0 목표). 비밀·레코드 없이 정의만 다루며, 운영 접근은 읽기 전용 계정(승인된 방식)으로 제한.

## 3. 한계·NOT TESTED
- 공유 DEV 비교 BLOCKED(§0). 테이블 컬럼/타입/기본값/제약, 인덱스·정책·트리거 **정의 단위** 비교는 개수만(S2 P2).
- baseline 함수 파서는 정적 정규식 기반이라 달리 정의된 함수 일부를 놓칠 수 있다(이름 집합이 운영의 부분집합이라는 점은 일관됨). md5 비교는 본문(`prosrc`) 기준이며 속성(`SECURITY DEFINER`/`search_path`)은 별도 비교.
- 운영 읽기 쿼리 파일은 세션 임시 폴더에만 두고 저장소에 넣지 않았다.
