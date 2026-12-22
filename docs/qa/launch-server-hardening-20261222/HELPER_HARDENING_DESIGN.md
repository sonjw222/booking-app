# 기존 helper search_path 보안 개선 설계 (읽기 전용 분석 · 미적용)

운영 P3 정의 기준(2026-12-22).

| 함수 | 현재 | 판단 |
|---|---|---|
| `_is_owner_of_center(uuid)` | SQL STABLE, **SECURITY INVOKER, SET 없음**, 비한정 테이블 | **고정 필요** — 초안 `harden_is_owner_of_center_search_path_20261222_proposed.sql` |
| `has_permission(uuid,text)` | SD, `search_path=public` | 이미 안전. `''` 전환은 본문 전체 한정 필요 — 이득 작아 보류 |
| `is_platform_admin()` | SD, `search_path=public` | 동일, 보류 |
| `my_account_id()` | SD, `search_path=public`, `auth.uid()` 한정 | 동일, 보류 |

## 안전성 검토
- 고정 값은 `public`(`''` 아님): 4개 helper 가 모두 public 객체만 참조하므로 동작 동일. 본문도 `public.` 로 한정.
- INVOKER 유지 → 호출자 RLS 의미 불변. DEFINER 로 바꾸면 `manager_centers` RLS 를 우회하므로 금지.
- `SET` 절이 있는 SQL 함수는 인라인되지 않아 RLS 정책 안에서 약간의 성능 차이 가능 → 적용 전후 `explain` 확인.
- 의존: 정산계좌 정책 2개, `add_account_linking`·`customer_memo`·`schedule_memo` 정책, 구독 RPC 2개, SQL 1 정책. `create or replace` 라 의존 객체 재생성 불필요.
- 효과: SQL 1 의 `upsert_center_deposit_account` 를 이후 `search_path=''` 로 옮길 수 있음(선택).

## QA 계획
1. PGlite: 운영 P3 모사 helper 로 적용 전후 오너/스태프/비오너/플랫폼 관리자 결과 동일, search_path 바꿔치기(공격 스키마에 `manager_centers` 생성) 무력화 확인.
2. `npm run test:sql` 전체, 기존 RLS 통합 테스트.
3. 운영 전: P3 로 본문 일치 확인(읽기 전용) → 별도 승인 → 적용 → `pg_proc` 검증(proconfig, prosecdef=false) → 정산계좌 화면·구독 RPC 스모크.
4. 롤백: 위 SQL 하단 원본 복원문.
