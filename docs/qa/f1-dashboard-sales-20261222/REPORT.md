# F1 — `manager_dashboard_summary` 매출 조회 권한 수정 (2026-12-22)

**운영 SQL 은 이 PR 에서 실행하지 않았다.** SQL 은 `docs/qa/server-security-audit-20261222/sql/fix_manager_dashboard_summary_sales_permission_20261222_proposed.*` (main 에 기록됨, supabase/migrations 대상 아님)에 있고 이 PR 에서 개선했다.

## 실제 운영 정의 확인(읽기 전용)
- `has_permission(uuid,text)`: SECURITY DEFINER, `search_path=public`, 오너=true → 활성 매니저(`manager_centers.status='active'`)만 → `deny` 우선 → `allow` → 역할 권한 → 그 외 false. 전체를 `coalesce(...,false)` 로 감싸 **NULL 을 반환하지 않음**.
- `is_platform_admin()`: `coalesce((select is_platform_admin from accounts where id = my_account_id()), false)` — NULL 없음.
- 대상 함수 현재 정의 md5 = `89c3e0fc4736a0be8b3c17c961f38318` (감사 스냅샷 파일과 동일, 정의 변경 없음). **이전 초안의 md5 리터럴(`6cc6…`)이 잘못돼 있었고, 읽기 전용 precheck 로 발견해 교정했다.**

## SQL 변경점(초안 대비)
1. 권한 검사를 `coalesce(has_permission(p_center_id,'pass.sales.view'),false) OR coalesce(is_platform_admin(),false)` 로 — **NULL 이면 거부**.
2. 같은 트랜잭션 안의 안전장치: 함수·`has_permission`·`is_platform_admin` 존재 확인 + **현재 정의 md5 가 감사 시점과 다르면 아무것도 바꾸지 않고 예외로 중단**.
3. 집계 로직·반환 JSON 키·시그니처(`uuid,date,date → json`)는 운영 정의와 동일(테스트로 키 집합 비교). `search_path = public, pg_temp` 고정, `anon` 실행 회수.
4. Verify 에 NULL 방어 문구·반환형 확인 추가.

## 앱 변경 (`app/manager/page.tsx`)
- `canSeeSales = activeCenterId && canSeeMenu("pass.sales.view")` 가 true 일 때만 RPC 호출. 권한 조회 중(`myPerms=null`)·조회 실패·권한 없음이면 호출하지 않음.
- 결과를 `{key: 센터|기간, data, error}` 로 저장하고 현재 키와 같을 때만 표시 → 센터·기간·계정 전환 직후 이전 매출이 한 프레임도 보이지 않음. 동기 setState 제거로 이 파일의 ESLint 오류 2→1(남은 1건은 기존 `no-html-link-for-pages`).

## 권한별 결과(격리 PGlite, 수정 적용 후)
| 호출자 | 결과 |
|---|---|
| 오너 | 허용(수정 전과 동일 값) |
| 플랫폼 관리자 | 허용 |
| `pass.sales.view` allow 스태프 | 허용 |
| 권한 없는 스태프 | 거부 |
| 명시적 deny 스태프 | 거부 |
| 비활성 스태프(권한 보유였어도) | 거부 |
| 타 센터 오너·비소속·anon | 거부 |
| has_permission/is_platform_admin 이 NULL 이어도 | 거부 |
| 정의가 감사 시점과 다를 때 적용 시도 | 예외로 중단, 함수 불변 |
| 롤백 | 감사 시점 정의 복원, 수정 전과 동일 동작 |
수정 전 재현: 권한 없는 스태프·deny 스태프가 센터 매출 합계를 받음(타 센터·mock 결제 제외 확인).

## 검증
tsc 0 · 변경 파일 ESLint 신규 오류 0 · SQL 회귀(12건) · Vitest(소스 계약 3건 포함) · 아래 최종 수치는 PR 본문. **BLOCKED**: 관리자 홈 실제 로그인 브라우저 QA(스태프 계정 필요 — 운영 계정 사용 금지), 운영 적용 후 실계정 호출.

## SQL 적용 순서(승인 후 ChatGPT 실행)
1. `*.precheck.sql` — 4개 모두 true
2. `*_proposed.sql` (트랜잭션 + 안전장치 포함)
3. `*.verify.sql` — 전부 true
4. 문제 시 `*.rollback.sql`
앱 배포는 SQL 적용과 순서 무관(앱은 권한 없으면 RPC 를 부르지 않고, SQL 이 먼저 적용돼도 권한 있는 사용자는 영향 없음).
