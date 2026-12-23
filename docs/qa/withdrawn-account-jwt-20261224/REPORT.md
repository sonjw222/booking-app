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
