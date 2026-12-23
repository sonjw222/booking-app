# 운영 DB 스키마 재현성 — 기술 부채 등록·후속 계획 (2026-12-23)

이번 Sprint 에서 운영 스키마 전체 migration 을 재구성하지 않는다. 운영 DB 에는 SQL 을 추가 실행하지 않는다. 아래는 현황 대조와 계획이다.

## 1. 구성요소별 현황
| 요소 | 위치 | 실제 역할 | 운영과의 관계 |
|---|---|---|---|
| 운영 스키마 | Supabase Production | 진실 원천 | — |
| Supabase migration 이력(운영) | `supabase_migrations.schema_migrations` | 운영에 실행된 SQL 기록(수백 건; ChatGPT 적용 6건은 20261223071529~072146) | 저장소의 `supabase/migrations/` 와 **불일치** |
| 저장소 `supabase/migrations/` | 1개 파일(`20261011113106_admin_center_page_draft.sql`) | 일부 기능 전용(`admin-pagination` 워크플로가 참조) | 운영 스키마를 재현하지 못함 |
| 저장소 루트 SQL | 약 560개 `add_*/fix_*.sql` | 과거 관례(“새 SQL 파일 추가 후 사람이 실행”) — 적용 여부는 파일만으로 알 수 없음 | 운영 적용 이력과 별개 |
| `docs/qa/**/sql/*_proposed.*` | 이번 Sprint 의 6건 등 | 승인 후 수동 적용 후보·감사 이력 | 적용 완료 기록은 `APPLIED.md` |
| 격리 DB baseline(Integration/E2E) | `isolated-supabase/supabase/migrations/20261027000000_baseline_public_schema.sql` 외 | **공유 DEV `public` 스키마-only 덤프** + storage 정책 + 격리 전용 보안 추가분 | DEV 기준이라 운영과 시차 가능 |
| PGlite SQL 테스트 | `tests/sql/*.mjs` | 테스트별 최소 fixture + 실제 SQL 원문 로드 | 부분 재현만 |
| 패리티 도구 | `scripts/isolated/verifyBaselineParity.mjs` | baseline 과 **DEV** 비교(개발자 도구, CI 미실행) | 운영과는 비교하지 않음 |

## 2. 확인된 차이(이번 Sprint 관련)
1. 6건(F1·B1·F3·B2·B3·F2)은 **운영에는 적용**됐으나 격리 baseline(DEV 기준)에 포함됐는지 확인되지 않았다(DEV 적용 여부 미조사 — 읽기 전용 조사 필요). 미포함이면 CI Integration/E2E 는 보안 강화 전 권한으로 돈다: 운영에서만 깨지는 회귀(예: anon 쓰기 회수로 인한 가입·공개 조회 실패)가 CI 에서 안 잡힐 수 있다. 이 위험은 PGlite 회귀 테스트(B3 의 anon 읽기·가입 쓰기 유지)가 부분 보완한다.
2. `verifyBaselineParity.mjs` 의 `KNOWN_ISOLATED_ONLY` 가 "운영 적용·DEV 미적용" 항목을 수동 목록으로 관리하는 관례가 이미 있다(PR #245 사례). 6건도 같은 방식이 선례다.
3. 저장소 루트 SQL 과 운영 migration 이력의 매핑이 없다.

## 3. 후속 계획(각 단계 독립 PR, 운영 변경 없음)
| 단계 | 내용 | 산출물 | 위험 |
|---|---|---|---|
| S1 읽기 전용 대조 | 운영·DEV·격리 baseline 의 `public` 구조·권한(함수 ACL, 테이블 ACL, 정책, search_path)을 `verifyBaselineParity` 와 같은 질의로 3자 비교 | 차이표 문서 | 없음(SELECT 만) |
| S2 6건의 격리 반영 | 차이가 확인되면 6건을 `isolated-supabase/supabase/migrations/` 의 **격리 전용** 파일로 추가(가드 대신 멱등형)하거나 DEV 에 같은 승인 절차로 적용 후 baseline 재덤프 | 격리 migration PR(Draft) | CI E2E 픽스처가 anon 쓰기·청구키 컬럼에 의존하면 실패 가능 → 전체 CI 로 확인, 실패 시 테스트가 아닌 fixture 수정 |
| S3 패리티 CI 화 | 운영 대신 "운영 읽기 전용 스냅샷(메타데이터만)" 을 정기 산출물로 저장해 baseline 과 비교하는 스크립트 | 스크립트·문서 | 운영 접속은 읽기 전용·수동 승인 |
| S4 재발 방지 점검 | 운영 `public` 의 미고정 DEFINER 0, anon 쓰기 0, 청구키 컬럼 접근 제한을 읽기 전용 쿼리로 정례 점검 | `docs/qa` 쿼리 + 절차 | 없음 |
| S5(장기·별도 승인) | 운영 전체 스키마 baseline 을 `supabase db dump` 로 만들어 `supabase/migrations/` 를 재구성(신규 DB 초기화 가능) | 설계 문서부터 | 대규모 — 이번 범위 아님 |

## 4. 원칙
- 운영 DB 에 SQL 을 실행하지 않는다. 운영 접속은 SELECT 뿐이며 민감 데이터(토큰·청구키·개인정보)를 조회·기록하지 않는다.
- 새 격리 migration 은 운영 자동 적용 경로(`supabase/migrations`·워크플로 deploy)에 넣지 않는다.
