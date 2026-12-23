# 회원가입 중 profiles 생성 실패 복구 (2026-12-23)

## 재현·분석(코드 + 단위 테스트; 운영 호출 없음)
| 시나리오 | 수정 전 | 수정 후 |
|---|---|---|
| Auth 성공 → accounts 성공 → **profiles 실패** | `profiles.insert` 결과를 확인하지 않고 "가입 완료" 표시 | 결과 확인·존재 확인 후 1회 재시도, 끝내 실패하면 완료로 표시하지 않고 "로그인하면 이어서 자동 완료" 안내 |
| profiles insert 응답만 유실(실제로는 생성됨) | (재시도 없음) | 재시도 전에 대표 프로필 존재를 조회 → 있으면 재시도하지 않음(중복 방지) |
| 존재 조회도 불가(RLS·네트워크) | — | 중복 위험이 있어 **재시도하지 않음**, 안내만 |
| Auth 성공 → **accounts 실패** | 일반 오류 문구만 표시, 임시 세션 방치, 재가입 시 "이미 가입" | 임시 세션 정리 시도 + "같은 이메일로 로그인하면 이어서 완료" 안내(다시 가입 불필요) |
| 같은 이메일로 로그인해 복구 | 기존 자가 복구 경로 존재: `ensureAccountForCurrentUser` → 계정 있으면 `ensureProfileRow`, 계정 없으면 계정 생성 후 `ensureProfileRow` | 변경 없음(계약 테스트로 존재 확인) |

## 원칙 준수
계정·프로필·개인정보를 삭제하지 않음 / 이미 끝난 단계 반복 안 함(accounts 는 재시도하지 않음) / 중복 계정·프로필 방지(존재 확인) / 기존 계정 연결·OAuth 정책 불변 / 다른 사용자 데이터 접근 없음(조회는 본인 account_id, RLS). **SQL 변경 없음**, 새 자동 생성·삭제·복구 정책 없음(기존 자가 복구 사용).

## 한계
- 기존 한계(기록): 운영 `profiles` 에 account 당 primary 1개 unique 가 없어 동시 insert 를 DB 가 막지 않는다(`lib/authAccount.ts` 주석). 이번 존재 확인은 직렬 재시도의 중복만 줄인다.
- 브라우저 E2E: 가입은 전화 OTP 의존이라 격리 브라우저 QA BLOCKED — 단위·소스 계약 테스트와 CI 로 대체.
- `app/login/page.tsx` 는 PR #311(Draft)도 수정한다 — 병합 시 import·가입 블록 충돌 가능(수동 해결 필요, 기록).
- 결과 로그: tsc 0, 신규 단위 8건 통과, 전체 Vitest 3537 통과, `app/login/page.tsx` ESLint 에러 3건은 main 과 동일(기존).

## 2차 보완 (2026-12-24 후속 지시)
| 발견 | 조치 |
|---|---|
| accounts 실패 분기가 `signOutVerified()` 반환값을 확인하지 않음(임시 세션이 남아도 "정상 안내") | 반환값 확인 — 실패 시 `SIGNUP_ACCOUNT_PENDING_MESSAGE` + `SIGNUP_SIGNOUT_FAILED_MESSAGE` 를 함께 안내(숨기지 않음). 성공 시 `setMode("login")` 로 로그인 화면 안내(가입 폼에 남아 재가입 시도 → "이미 가입" 방지) |
| 계정 생성 단계 예외(응답 유실 포함)에서 임시 세션 정리 없음 | `tempSession` 구간 표식 — catch 에서 확인 정리, 실패 시 구분 안내 |
| profiles 존재 확인~insert 동시성 틈 | **운영 읽기 전용 확인**: 부분 유니크 인덱스 `profiles_one_active_primary_per_account`(account_id where is_primary and deleted_at is null) 존재 → 동시 복구 시 두 번째 insert 는 23505 → 존재 확인으로 ok. 활성 대표 프로필 중복 계정 0건. 단위 테스트(인메모리 유니크 모델)로 동시 2회 복구 → 프로필 1개 확인 |
| `lib/authAccount.ts` 주석 "unique index 없음" | stale — 2026-12-24 확인 내용으로 갱신 |
| 대표 프로필이 없는 계정 | 읽기 전용 집계로 **1건**(개수만, 레코드 미조회). 다음 로그인 때 `ensureProfileRow` 자가 복구 대상이거나 탈퇴 계정일 수 있어 원인은 미조사 → TODO |

- 전화 인증 우회 없음(accounts INSERT RLS `_is_phone_recently_verified` 유지). 구조적 SQL 변경 불필요(유니크 인덱스 이미 존재) → SQL 해당 없음.
- 확인된 한계/NOT TESTED: 실제 이메일 인증·브라우저 가입 플로우 E2E(외부 인증 의존), CI 격리 baseline 에 같은 인덱스가 있는지(스키마 재현성 점검 F 에서 확인).
