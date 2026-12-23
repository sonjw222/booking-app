# 격리 환경(CI) 재현 범위 점검 (2026-12-23)

## 사실
> 정정(2026-12-23 후속): 아래 첫 항목은 `supabase/migrations/` 만 본 것이다. CI Integration/E2E 는 별도 `isolated-supabase/supabase/migrations/`(공유 DEV 스키마-only baseline + 격리 전용 보안 추가분)를 쓴다. 상세 비교·계획은 `SCHEMA_REPRODUCIBILITY_PLAN.md`.

- `supabase/migrations/` 에는 파일이 **1개**(`20261011113106_admin_center_page_draft.sql`)뿐이고, 운영 migration 이력(수백 건)은 저장소에 없다. 즉 새 DB 를 `migrations` 로 초기화해도 운영 스키마·정책이 재현되지 않는다 — 이 상태는 이번 적용 이전부터 동일하며, 6건 적용으로 새로 생긴 차이가 아니다.
- 6건 SQL 은 `docs/qa/**/sql/` 문서이며 `supabase/migrations`·package scripts·워크플로 어디에서도 자동 실행되지 않는다(`tests/sql/db-hardening-20261223.test.mjs` 가 B1~B3 에 대해 검증).
- 운영 migration 이력 6건(20261223071529~20261223072146)은 ChatGPT 의 실행 과정에서 생성됐다. Git 에는 `docs/qa` 원문만 있다.

## 회귀 보호 현황(PGlite 격리 테스트 — CI `tests/sql/*.mjs`)
| 적용 SQL | 격리 테스트 | 비고 |
|---|---|---|
| F1 | `dashboard-summary-permission.test.mjs` | 적용 SQL 원문을 로드해 권한·NULL 방어 검증 |
| F2 | `alimtalk-rules-templates-permission.test.mjs` | 쓰기 정책 |
| F3 | `center-subscriptions-billing-key-access.test.mjs` | 컬럼 접근 |
| B1·B2·B3 | `db-hardening-20261223.test.mjs` | 적용 순서·부분 적용·롤백·공개 조회·가입 쓰기 회귀 |
- 테스트는 SQL 파일 원문을 직접 읽어 실행하므로, 문서 헤더 주석 추가(이번 PR)는 동작에 영향이 없다(수정 후 전체 `node --test tests/sql/*.mjs` 재실행으로 확인).

## 한계·향후 회귀 위험
1. 격리 DB 는 테스트별 **최소 fixture**(스텁 테이블·함수)이며 운영 전체 스키마가 아니다. 운영에만 존재하는 다른 함수·정책이 B1~B3 의 권한 변경과 상호작용하는 경우(예: 새로 추가되는 SECURITY DEFINER 함수가 search_path 미고정, 새 테이블에 anon 쓰기 기본 권한)는 이 테스트로 잡히지 않는다.
2. **재발 방지 후보(운영 변경 아님, 읽기 전용 스냅샷 테스트)**: 운영의 `public` 에서 ① search_path 미고정 SECURITY DEFINER 0개 ② anon 쓰기 권한 0개 ③ 청구키 컬럼 authenticated 조회 불가를 확인하는 읽기 전용 점검 쿼리를 `docs/qa`에 두고 배포 전 수동/스케줄로 실행하는 방안. 자동 실행 경로를 만들면 별도 승인 대상이므로 이번에는 문서화만 한다.
3. 새 DB 초기화 시 6건을 재적용해야 한다면 이 SQL 의 가드(md5/스냅샷)가 운영 전 상태를 요구하므로 **그대로는 새 DB 에 적용되지 않는다**. 별도 스냅샷 기반 초기화 설계가 필요하며 이번 범위 밖(별도 승인).
