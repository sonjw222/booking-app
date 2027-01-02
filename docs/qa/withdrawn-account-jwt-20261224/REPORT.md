# 탈퇴 계정 JWT 잔여 권한 보안 조사 (2026-12-24, Draft · SQL 미적용)

운영 DB 접근은 **읽기 전용(SELECT)** 만 사용했다. 운영 SQL·권한 정책 변경·데이터 변경 없음. 레코드·PII·토큰 미기록(개수만 조회).

## 1. 결론 요약
| 항목 | 결과 |
|---|---|
| 현상 | `delete-account` 는 auth 사용자를 삭제하지만, **이미 발급된 access token(JWT)은 만료 전까지 서명상 유효**하다. PostgREST/RLS 는 `auth.uid()` 를 JWT 의 `sub` 로만 읽고 auth.users 존재를 확인하지 않는다. `accounts.auth_id` 는 FK 없음(탈퇴 계정도 값 유지) → `my_account_id()` 가 탈퇴한 계정 id 로 계속 해석된다. |
| 핵심 결함 | 운영 `my_account_id` / `has_permission` / `is_platform_admin` / `_is_owner_of_center` 어디에도 `deactivated_at` 검사가 없다. `delete-account` 도 `manager_centers`·`is_manager`·`is_platform_admin` 을 **정리하지 않는다**(accounts 의 name/phone/address/deactivated_at 와 profiles 만 익명화). |
| 영향 범위 | `my_account_id` 를 직접 쓰는 RLS 정책 36개 + 헬퍼(has_permission/is_platform_admin/_is_owner_of_center) 경유 정책 106개 + 이를 쓰는 SECURITY DEFINER 함수 94개 + storage 정책 1개. |
| **현재 실제 노출** | 운영의 탈퇴 계정은 **1건**, 해당 계정은 platform admin/manager 플래그 없음·센터 역할 0건·연결 ID 0건·auth.users 에 이미 없음. → **현재 시점 악용 가능한 권한 보유 탈퇴 계정 0건**(개수 조회). |
| 잠재 위험 | 센터 오너·스태프·플랫폼 관리자가 탈퇴하면, 탈퇴 직전 토큰(기본 1시간)으로 최대 만료 시점까지 센터 데이터(회원 개인정보·매출·설정 변경)에 접근·변경 가능. 일반 회원 토큰은 익명화된 본인 계정/예약 기록 범위. |
| 심각도 | **Medium** — 현재 영향 0건, 시간 제한(JWT 만료), 본인 토큰 소지자만 가능(본인이 이미 그 권한을 가졌던 사람). 다만 오너/관리자 탈퇴 시 권한이 즉시 끊기지 않는다는 점은 접근 통제 결함이며 서버 측 차단이 필요하다(클라이언트 signOut/UI 숨김은 해결책이 아님: 토큰은 클라이언트 밖에서 재사용 가능). |

## 2. 호출 경로(읽기 전용 확인)
- `my_account_id()`: `select coalesce((select coalesce(merged_into,id) from accounts where auth_id=auth.uid()), (select account_id from account_auth_identities where auth_id=auth.uid()))` — SECURITY DEFINER, `search_path=public`.
- `is_platform_admin()`: `accounts.is_platform_admin where id = my_account_id()`.
- `has_permission(center, key)`: `manager_centers.account_id = my_account_id()` + `status='active'` 의 역할/허용/거부.
- `_is_owner_of_center(center)`: `manager_centers.account_id = my_account_id()` + `center_roles.is_owner`.
- 즉 **모든 권한 판정이 `my_account_id()` 한 곳을 통과**한다 → 이 함수에서 차단하면 RLS·RPC·storage 정책이 한꺼번에 막힌다.
- Edge Function: 사용자 JWT 를 쓰는 함수는 `auth.getUser()`(서버 검증 → 삭제된 사용자는 `user_not_found`)를 사용한다(delete-account 등 2개). 나머지(로그인·OTP·cron 계열 5~6개)는 사용자 권한 JWT 에 의존하지 않는다. `service_role` 은 `auth.uid()` 가 null 이므로 이 변경의 영향이 없다.

## 3. JWT 만료 설정
- 격리/로컬 설정 `jwt_expiry = 3600`(1시간). **운영 프로젝트의 실제 설정은 대시보드(Auth 설정)에서만 확인 가능 — 이 세션에서는 BLOCKED**(Management API 접근 안 함). 기본값 3600 가정, 확인 필요.
- 탈퇴 후 refresh token 은 사용자 삭제로 무효가 되므로 **추가 갱신은 불가**, 잔여 시간은 남은 access token 수명(최대 만료 설정값)이다.

## 4. 역할별 탈퇴 직전 토큰의 접근 범위(격리 DB 재현)
`tests/sql/withdrawn-account-jwt.test.mjs`(PGlite, 운영 함수 본문 그대로 + `auth.uid()` 모델)
| 역할 | 현재(재현) | 차단 초안 적용 후 |
|---|---|---|
| 일반 회원 | `my_account_id` 가 익명화 계정으로 해석(본인 예약/수강권 접근 가능, 개인정보는 이미 익명) | NULL |
| 센터 오너 | `_is_owner_of_center`·`has_permission` true 잔존 | false |
| 스태프 | 역할 권한 true 잔존 | false |
| 플랫폼 관리자 | `is_platform_admin` true 잔존 | false |
| 병합 계정/연결 ID | 대상이 탈퇴하면 원본 JWT 도 잔존 | 차단 |

## 5. 최소 서버 측 차단 설계 (초안)
`my_account_id()` 한 함수만 교체: 해석된 계정(또는 로그인 auth_id 의 계정)이 `deactivated_at is not null` 이면 NULL. 시그니처·SECURITY DEFINER·search_path·GRANT 불변, 데이터 변경 없음. 파일: `sql/fix_my_account_id_deactivated_block_20261224_proposed.sql` (+ precheck / verify / rollback).
- **영향 검토**: 공개 읽기(anon/`auth.uid()` null)는 변화 없음. 예약·결제·출석 기록은 보존·익명화 상태 그대로(행 삭제 없음), 다른 사용자(센터 직원)가 보는 탈퇴 회원 기록은 직원 본인의 `my_account_id` 를 통하므로 영향 없음. 회원가입 복구/로그인: 탈퇴 계정은 auth 사용자가 없어 로그인 불가 → 영향 없음. 소셜/재가입은 새 auth_id·새 계정 생성. service_role 은 `auth.uid()` null 이라 무관. 성능: 계정 PK 조회 1회 추가(정책당 호출 빈도 높음 → 적용 전 `explain` 확인 권장).
- **보완 과제(별도 승인)**: `delete-account` 가 센터 오너/스태프/관리자를 탈퇴시킬 때 `manager_centers.status`/`is_manager`/`is_platform_admin` 도 정리해야 하는지, 마지막 오너 탈퇴 차단 여부는 정책 결정 사항 — 이번 초안 범위 밖(TODO).

## 6. 검증
- PGlite 7건 통과(재현·차단·정상 영향 없음·병합/연결 ID·service_role/무 JWT·verify/rollback·draft 무변경). 운영 미적용.
- NOT TESTED: 실제 GoTrue+PostgREST 에서 삭제된 사용자의 토큰으로 RLS 접근(Integration 스택 필요 — `tests/integration/account-deletion-retry-and-stale-token.test.ts`(#317)가 `getUser` 응답 형태를 관측하며, 같은 스택에서 후속으로 PostgREST 호출 재현 가능); 운영 JWT 만료 설정; 성능 영향.

## 7. 적용 절차 제안(승인 필요 — 이 PR 에서는 적용하지 않음)
1. precheck SQL → 전부 ok  2. fix SQL 실행  3. verify SQL → 전부 ok  4. 일반 로그인·예약·마이페이지·관리자 화면 응답 확인  5. 문제 시 rollback SQL.

## 2027-01-02 보강 (안전장치·추가 검증) — 여전히 Draft·미적용
### 변경
- `fix`: 한 트랜잭션에서 ① **드리프트 가드**(운영 `md5(prosrc)` = `e10c7cec…`, SECURITY DEFINER·search_path·소유자 postgres·반환형 uuid·ACL 까지 확인, 다르면 중단) ② 적용 전 상태를 임시 테이블에 기록 ③ `create or replace`(소유자·ACL 유지) ④ **사후 검증**(새 본문 해시 `6ad0a62e…`, 소유자/SECURITY DEFINER/search_path/변동성/반환형/ACL 이 적용 전과 동일, 존재하지 않는 uid → NULL, 정상 계정 → 자기 계정, 탈퇴 계정 → NULL). 검증이 하나라도 어긋나면 예외 → 전체 롤백. 스모크는 트랜잭션 로컬 claim 으로 하며 행 내용을 출력하지 않는다.
- `rollback`: 현재 본문이 새 본문일 때만 실행, 운영 원본 본문을 복원한 뒤 해시(`e10c7cec…`)·ACL 을 검증. 운영 본문은 **CRLF 줄바꿈**이라 붙여넣기에서 줄바꿈이 바뀌어도 되도록 CR 을 지운 뒤 CRLF 로 복원한다.
- `precheck`/`verify`: 문자열 검색 대신 해시·속성·ACL 비교. precheck 에 "권한 흔적을 가진 탈퇴 계정 수"(참고값) 추가.

### 추가 검증 결과
| 항목 | 결과 |
|---|---|
| PGlite 단위 시나리오(정상·탈퇴·오너·스태프·플랫폼 관리자·병합·연결 ID·무 JWT) | 11/11 통과(드리프트 가드, ACL·소유자 보존, 정확 롤백 및 재롤백 중단, 트랜잭션 원자성 신규) |
| 운영 동기화 baseline(#349 델타 적용본) 위에서 precheck → fix → verify → rollback → 재적용 | 전부 통과, 롤백 후 해시 `e10c7cec…` 복원 |
| 같은 baseline 의 실제 RLS(`profiles`) | 탈퇴 JWT: 적용 전 자기 프로필 1건 조회 → 적용 후 0건. 정상 JWT 영향 없음 |
| my_account_id 를 직접 쓰는 정책 수(실측) | 36 (S1 추정과 일치) |

### 남은 경로와 판단
- `auth.uid()` 를 직접 쓰는 SECURITY DEFINER 함수 22개를 본문으로 분류: 12개는 `my_account_id`/`has_permission` 등 헬퍼도 함께 사용(차단됨), 나머지는 주로 트리거 가드·"로그인 여부" 확인이다. `set_order_depositor_name` 은 `my_profile_ids()` 로 소유권을 확인하므로 차단됨. **로그인 여부만 확인하는 함수**(`center_accepts_bank_transfer`, `class_trainer_names`)는 탈퇴 JWT 로 만료 시점까지 호출 가능하지만 노출 정보는 센터 공개 수준이다(낮음, 이번 초안 범위 밖).
- `_account_id_for_auth(uuid)`(pg_order_context·pg_refund_* 계열)는 같은 해석 로직이지만 service_role 전용이며 서버가 GoTrue 로 검증한 uid 만 넘긴다(탈퇴 사용자는 GoTrue `user_not_found` 403). 이번 초안에는 넣지 않았다 — 필요하면 별도 승인 항목.
- Storage 정책: 실측 정책 조회(`my_account_id`/`has_permission` 직접 참조)에서 storage 스키마는 0건. 다른 경로(`storage.foldername`/버킷 규칙) 위주라 이번 변경의 영향 없음으로 보지만, 실제 Storage API 로는 **NOT TESTED**.
- OAuth 로그인/신규 가입·프로필 자동 복구: 신규 auth uid 는 `accounts` 행이 없으면 원래도 NULL 이며(가입 중 `accounts` INSERT RLS 는 `auth_id = auth.uid()` 기반) 이번 변경 경로 밖 — 격리 스택 E2E(가입 스펙)로 확인 필요(**NOT TESTED**, CI 에서 S2 baseline 위에 이 SQL 을 적용한 실행은 미수행).
- 성능: 정책마다 호출되는 함수라 계정 PK 조회(`exists`)가 1회 늘어난다. 운영 `explain (analyze)` 비교 쿼리를 verify 파일 주석에 넣어 두었다. 실측은 **NOT TESTED**.
- **정책 결정은 여전히 승인 대상**: 마지막 센터 오너의 탈퇴 허용 여부, 탈퇴 시 센터 역할·관리자 플래그 자동 제거.

## 2027-01-02 정책 반영 보강 (#323 단독으로는 불충분 — 발견과 대책)
사용자 승인 정책(설계·격리 구현 승인, 운영 SQL·배포 승인은 아님): ① 마지막 오너는 다른 오너 지정 전 탈퇴 불가 ② 스태프 탈퇴 시 센터 권한 제거 ③ 플랫폼 관리자 탈퇴 시 관리자 권한 제거 ④ 거래 이력은 삭제하지 않음 ⑤ 탈퇴 계정의 기존 JWT 로 센터 관리·회원 데이터 접근 불가.

### 발견 (운영 동기화 baseline(#349) 위 실제 RLS, `tests/sql/withdrawal-access-s2.test.mjs`)
| # | 발견 | 심각도 |
|---|---|---|
| 1 | **SQL-1(`my_account_id` 차단)만으로는 우회된다.** 정책 "본인 계정 수정"(`auth_id = auth.uid()`)에 `deactivated_at` 보호가 없어, 탈퇴 후에도 유효한 JWT 로 `update accounts set deactivated_at = null` 을 하면 접근이 전부 복구된다(accounts 3·profiles 2·center_members 1·manager_centers 2 — 재현). 자기 행 수정으로 `is_manager=true` 도 가능. | **높음**(JWT 유효기간 내, 본인이 전 센터 스태프였던 경우) |
| 2 | 현재 탈퇴 Edge Function 은 `manager_centers`·`is_manager`·`is_platform_admin` 을 건드리지 않는다 → 탈퇴 후에도 권한행이 남는다(SQL-1 이 막는 이유가 되지만 정책 ②③ 위반 상태). | 중 |
| 3 | 마지막 오너 보호 트리거는 UPDATE 에만 있어 DELETE 는 보호하지 않는다(자기 행 DELETE 는 `manager_centers` FK 로 막힘). 정책 ① 의 사전 차단은 없다(탈퇴가 오너 공백 센터를 만들 수 있음). | 중 |
| 4 | 자기 `accounts` 행 DELETE 는 FK(restrict)로 막혀 이력 손실 없음(확인). | 정보 |

### 대책 (SQL 3종 — 모두 미적용 초안, 각각 precheck/fix/verify/rollback)
| SQL | 파일(`docs/qa/withdrawn-account-jwt-20261224/sql/`) | 위험 | 내용 |
|---|---|---|---|
| SQL-1 | `*_my_account_id_deactivated_block_20261224_proposed.sql` | 중(핵심 헬퍼 교체) | 기존 #323 |
| SQL-2 | `*_accounts_deactivation_immutable_20270102_proposed.sql` | 낮음(트리거 추가) | 사용자 JWT 는 `deactivated_at` 변경·탈퇴 계정 수정 불가. service role·SQL Editor 는 영향 없음 |
| SQL-3 | `*_withdraw_account_revoke_access_20270102_proposed.sql` | 낮음(신규 함수, 서비스 롤 전용) | 마지막 오너면 `{ok:false, reason:last_owner}`(무변경), 아니면 `manager_centers`→`suspended`(삭제 아님), 관리자·매니저 플래그 해제, 멱등 |
- **적용 순서: SQL-2 → SQL-3 → SQL-1 → (승인 후) delete-account Edge 배포.** SQL-1 은 SQL-2 없이 단독 적용 금지(우회 가능). SQL-3 없이 Edge 를 먼저 배포해도 "함수 없음(PGRST202/42883)"일 때만 기존 동작으로 계속하므로 깨지지 않는다.
- 코드: `supabase/functions/delete-account/index.ts` 에 권한 회수 단계 추가(푸시 정리·익명화·`deleteUser` 보다 먼저). 마지막 오너는 409 + 사유 문구(클라이언트는 기존 `edgeFunctionErrorMessage` 경로로 그대로 표시, 클라이언트 변경 없음). **배포하지 않았다.**
- 테스트: `tests/sql/withdrawal-access-s2.test.mjs` 9개(기준선, SQL-1 우회 특성화, SQL-1+2 차단, SQL-2 정상 수정 비차단·service 허용, SQL-3 마지막 오너·공동 오너·멱등·이력 보존·플랫폼관리자·실행권한, precheck→fix→verify→rollback 반복), `tests/unit/deleteAccount.revokeAccess.contract.test.ts` 4개, 기존 `withdrawn-account-jwt.test.mjs` 11개 유지.

### `auth.uid()` 직접 경로 22개 분류 (운영 정의 기준)
- **헬퍼 병용(SQL-1 로 차단) 12**: enforce_accounts_insert_privileged_columns, enforce_accounts_is_platform_admin_admin_only, enforce_billing_review_override_admin_only, enforce_pg_checkout_override_admin_only, guard_center_insert, link_accounts_by_code, manager_resolve_expired_order, my_account_id, search_staff_candidates, upsert_center_deposit_account 등.
- **트리거 가드 9**(호출자 자신의 쓰기 제약, 탈퇴 JWT 의 쓰기는 SQL-1/2 및 RLS 가 막음): enforce_accounts_merged_into_via_linking_only, memberships_guard_*, orders_* 가드.
- **로그인만 확인**: center_accepts_bank_transfer, class_trainer_names(읽기, 낮음). `my_visible_account_ids` 는 정책·함수에서 쓰이지 않고 직접 RPC 만 가능하며, SQL-3 이 권한행을 suspended 로 바꾸면 빈 결과. `find_mergeable_account_by_my_email` 은 `auth.users` 행이 삭제돼 null. `set_order_depositor_name` 은 `my_profile_ids()`(계정 해석 기반)로 차단.
- 계정 병합·소셜 연결: SQL-1 은 `merged_into`/`account_auth_identities` 경로를 그대로 보존하고(기존 테스트 유지), 탈퇴는 "지금 로그인한 accounts 행"만 대상으로 한다.

### 한계·승인 대기
- 플랫폼 관리자가 마지막 한 명일 때의 차단 여부는 정책에 없어 **구현하지 않았다**(결정 필요).
- 센터 폐업 절차는 저장소에 없다 → 마지막 오너는 "오너 이전"만 가능(폐업 절차 완료 판정은 NOT IMPLEMENTED).
- SQL 실행 중 실패·재시도: SQL-3 은 탈퇴 표시 전에 실행되므로, 이후 단계가 실패하면 계정은 남고 권한만 회수된 상태가 될 수 있다 → 같은 탈퇴 재시도는 멱등(권한은 이미 suspended).
- NOT TESTED: 실제 Storage API, OAuth·가입 E2E(SQL 적용 스택), 운영 성능, Edge 런타임에서 SQL-3 RPC 호출(배포 전이라 CI 스택에 SQL-3 없음 — 함수 없음 경로만 검증).


## 2027-01-02 Phase 3 보완
### B-1 Edge fail-closed — 응답 분류(코드: `classifyRevokeResult`, 테스트 18개+)
| 상황 | 분류 | 응답 | 탈퇴 진행 |
|---|---|---|---|
| `{ok:true,…}` | ok | — | 진행 |
| `{ok:false,reason:last_owner}` | last_owner | 409 `code=last_owner` | 중단(아무것도 안 바뀜) |
| `{ok:false,reason:last_platform_admin}` | last_platform_admin | 409 `code=last_platform_admin` | 중단 |
| 오류 PGRST202/42883(함수 없음) | not_installed | **503** `revoke_unavailable` | 중단 — **SQL 보다 Edge 를 먼저 배포하면 모든 탈퇴가 막힌다(순서 필수)** |
| 그 밖의 DB 오류 | db_error | 500 `revoke_failed` | 중단 |
| null / undefined / 문자열 / 배열 / ok 없음 / ok:"true" / ok:false+이유 불명 | unexpected | 500 `revoke_failed` | 중단 |
| 응답 유실(네트워크 오류) | 클라이언트 재시도 | — | RPC 멱등 → 재시도 안전 |
성공으로 보는 경로는 `ok === true` 하나뿐(이전의 "함수 없으면 경고만 남기고 계속"을 제거).
### B-2 탈퇴 단계별 실패 시 남는 상태 (코드 순서 분석 + 실측 표기)
처리 순서: 0 권한 회수(RPC) → 1 푸시 토큰 삭제 → 2 아바타 Storage 삭제(best-effort) → 3 accounts 익명화+deactivated_at → 4 profiles 익명화 → 5 Auth 사용자 삭제.
| 실패 지점 | 남는 상태 | 재시도 | 근거 |
|---|---|---|---|
| 0 단계 자체 실패/거절 | 변경 없음 | 오너 이전 후 재시도 | 실측 W3(409 후 재시도도 409, 계정·권한 그대로) |
| 1 푸시 토큰 삭제 실패(권한은 이미 회수) | 센터 권한 suspended·관리자 플래그 해제, 계정은 아직 활성(로그인 가능) | 안전(RPC 멱등, 토큰 삭제 멱등). **권한은 자동 복구하지 않음** — 복구는 별도 보안 문제를 만든다 | 코드 분석 + PGlite 멱등(SQL-3). 실스택 주입 **NOT TESTED**(DDL 주입 수단 없음) |
| 3 계정 익명화 실패 | 위와 동일 + 푸시 토큰 삭제됨 | 안전 | 코드 분석 |
| 3 성공·4 프로필 익명화 실패 | accounts 익명화+deactivated_at 설정(옛 JWT 는 SQL-1/2 로 차단), 프로필 개인정보가 남음 | 안전(update 멱등; 같은 JWT 가 아직 유효하므로 재호출 가능) | 코드 분석. 남은 프로필 정보는 재시도 전까지 service_role 만 읽음 |
| 5 Auth 삭제 실패 | DB 쪽은 모두 완료, Auth 사용자는 살아 있음(로그인 가능하나 my_account_id()=null 로 데이터 접근 불가) | 안전(재호출 시 익명화·권한 회수는 no-op, deleteUser 재시도) | 코드 분석 + W1(deleteUser 이후 옛 JWT 차단) |
| 응답 유실(서버는 성공) | 완료 상태 | 두 번째 호출은 401(삭제된 사용자) | 기존 통합 테스트 `account-deletion-retry-and-stale-token`(관측: 401, getUser=403 user_not_found) |
| 같은 오너 두 명 동시 탈퇴 | 정확히 한 명만 성공 | 나머지는 409 | **실측 W2(실제 병렬 연결, GoTrue·Edge·RPC)**: `{409 last_owner, 200}` |
| 관리자 역할 변경 ↔ 탈퇴 동시 | 같은 advisory lock 키 `manager_centers_owner:<center_id>`(기존 트리거 `manager_centers_protect_last_owner` 와 동일)로 직렬화 | — | 키 일치 코드 확인. 역할 변경 쪽과의 실병렬 주입 **NOT TESTED** |
모든 단계를 하나의 DB 트랜잭션으로 묶을 수 없다(Auth·Storage 는 외부). 그래서 DB 내부 원자 처리 = RPC 1개(오너 판정+정지+플래그 해제를 한 트랜잭션), 외부 작업은 멱등 재시도로 설계.
### B-3 탈퇴 계정 접근 경로 (격리 스택 실측 = W1, PGlite 실RLS = withdrawal-access-s2)
| 경로 | 결과 | 근거 |
|---|---|---|
| profiles 읽기 | 차단 | W1 |
| accounts `deactivated_at=null` 로 부활(UPDATE) | 차단(SQL-2) | W1 + PGlite |
| accounts UPSERT(INSERT..ON CONFLICT)로 부활·이름 덮어쓰기 | 차단(UPDATE 경로로 떨어져 트리거가 막음) | W1(추가) |
| accounts `is_manager` 상승 | 차단 | W1 |
| profiles INSERT | 차단(my_account_id() null) | W1 |
| `my_account_id()` | null | W1 |
| 센터 관리 데이터(manager_centers/center_members) — 권한 회수된 오너 | 0행 | W4 |
| memberships/reservations/payments | `my_account_id()`/프로필 기반 RLS → SQL-1 로 차단(PGlite 정책 패턴 12개 helper 사용 함수 분류) | PGlite. **실스택 개별 테이블 주입 NOT TESTED** |
| SECURITY DEFINER RPC | helper 경유 12개 차단, `auth.uid()` 직접 사용 22개 분류는 본 REPORT 상단 표 | PGlite |
| **Storage `avatars` 본인 경로 업로드** | **허용됨(남은 위험)** — auth.uid() 직접 정책 | **W1 관측(로그)**. 위험: 옛 JWT 수명(최대 약 1시간) 동안 공개 버킷에 본인 폴더 업로드. 개인정보 유출이 아니라 저장소 오남용 수준. 후보 SQL-4(정책에 `my_account_id() is not null` 조건) 는 별도 설계 — 미작성 |
| Realtime | **NOT TESTED** | 구독 채널이 위 RLS 를 따르므로 같은 결과일 것으로 추정(미검증) |
| 계정 병합·소셜 연동 경로 | 코드 확인: `my_account_id()` 는 병합 흡수 계정 처리 유지, 탈퇴 판정은 primary 계정 기준. E2E 실측 **NOT TESTED** | 정적 분석 |
정상 계정 회귀: 로그인·프로필 수정·가입·정상 탈퇴는 기존 Integration 333개 + E2E 전부 통과(이 SQL 을 적용한 스택에서).
### B-4 마지막 오너·관리자 정책
| 대상 | 동작 | 상태 |
|---|---|---|
| 일반 회원 | 정상 탈퇴 | 실측 W1 |
| 일반 직원 | 권한 suspended 후 탈퇴 | PGlite |
| 다른 활성 오너가 있는 오너 | 정상 탈퇴 | 실측 W4 |
| 마지막 센터 오너 | 409 + 안내(오너 이전 또는 운영 종료) | 실측 W3 |
| 마지막 활성 플랫폼 관리자 | 409 `last_platform_admin`(이번에 추가) + 안내 | PGlite(10개). 실스택 **NOT TESTED** |
기존 구현 조사: **오너 지정**은 `app/manager/staff`(역할 변경)로 가능하고 트리거가 마지막 오너 강등을 막는다. **센터 폐업/운영 종료 절차·UI 는 없음**, **플랫폼 관리자 이전 절차·UI 는 없음(DB 플래그 직접 수정)** → 별도 설계 대상으로 TODO 기록. 이 정책은 "무기한 차단"이 아니라 "이전 후 탈퇴"이며, 이전 수단(오너=있음, 관리자=없음, 폐업=없음)이 부족한 부분은 승인 사항.
### B-5 기존 탈퇴 계정(운영 읽기 전용 집계, 식별자 미출력)
탈퇴 계정 1건 · 관리자 플래그 0 · 매니저 플래그 0 · 활성 센터 권한행 0 · 활성 오너 행 0 · 활성 플랫폼 관리자 1명. → 정리할 기존 데이터 없음. **활성 플랫폼 관리자가 1명뿐이라 그 한 명이 탈퇴하면 운영 관리 공백이 생기므로 last_platform_admin 규칙이 실제로 필요하다.**
### SQL 재검토(적용 순서·롤백)
- 순서: SQL-2(트리거) → SQL-3(RPC) → SQL-1(`my_account_id`) → 승인 후 Edge 배포. **Edge 를 SQL-3 보다 먼저 배포하면 모든 탈퇴가 503** (fail-closed 의 대가). SQL-1 단독 금지(SQL-2 없이는 자기 부활로 우회).
- SQL-2: 가드(이미 있으면 중단)·SECURITY DEFINER·search_path=public·소유자 postgres·anon/authenticated 실행 불가·service_role/SQL Editor(auth.uid() null)는 영향 없음. 정상 사용자는 자기 accounts 수정 가능(deactivated_at 만 막힘).
- SQL-3: service_role 전용·idempotent. SQL 적용~Edge 배포 사이: 기존 Edge 는 이 RPC 를 호출하지 않으므로 영향 없음(그 동안 기존 동작).
- 롤백 순서(역순): **Edge 를 이전 버전으로 되돌림 → SQL-1 rollback → SQL-3 rollback → SQL-2 rollback.** SQL-2 를 먼저 롤백하면 SQL-1 이 남은 동안 우회가 열린다.
- **롤백으로 복구되지 않는 것: SQL-3 가 이미 `suspended` 로 바꾼 manager_centers 행과 해제한 is_platform_admin/is_manager 플래그(의도된 권한 회수라 자동 복구하지 않는다), Edge 가 이미 익명화·삭제한 계정·프로필·Auth 사용자.**
