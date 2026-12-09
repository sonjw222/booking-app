# Issue #289 — Integration `manager-set-attendance` memberships fixture 순서 의존 (2026-12-07)

기준 main `f4558598`(PR #288 병합, Production `dpl_GraYCPUYHaFsZqaSNy6Rk7mrJHPd`) → 브랜치 `fix/integration-membership-fixture-order-20261207`. 모든 검증은 격리 로컬 Supabase(`mwhabit-reviewpath`, 새 스택 `down → up → bootstrapEphemeral`)에서만 수행(운영/공유 DB 연결 없음). 앱 코드·SQL·RLS·결제·환경변수 변경 없음 — **테스트 코드와 문서만** 변경.

## 1. 기존 실패의 정확한 원인 (수정 전 main)
- 새 DB 에서 `npx vitest run --config vitest.integration.config.ts tests/integration/manager-set-attendance-membership-integrity.test.ts` → **10 failed** (`테스트 수강권 생성 실패: new row violates row-level security policy for table "memberships"`, `tests/integration/setup.ts` `createTestMembership` 의 insert).
- 메커니즘: 이 파일은 `asUserB()`(회원 세션)로 `createTestMembership(centerAId, userB.profileId, …)` 를 호출한다. 헬퍼는 현재 세션으로 `memberships` 에서 같은 (profile, center, product null, "통합테스트 수강권") 행을 찾고(있으면 admin 으로 갱신), **없으면 현재 세션으로 insert** 한다. 회원에게는 `memberships` INSERT RLS 가 없다(INSERT 정책은 `has_permission(center_id,'customer.member.issue_pass')` 매니저용 — 앱 정책은 정상). 그래서 다른 파일이 그 행을 미리 만들어 둔 경우에만 통과한다.
- **전수 추적**(임시 계측 — `createTestMembership` 호출마다 세션·찾음 여부 기록, 커밋 안 함, 전체 Integration 새 스택·정상 시각 18:57 KST): 호출 108회, **회원 세션 호출 = `manager-set-attendance-membership-integrity.test.ts` 10회뿐**(나머지 20개 파일은 모두 매니저 세션). insert 경로(찾지 못함)는 6회 모두 매니저 세션. userB@centerA 의 행은 전체 실행 순서상 `admin-assignment-security.test.ts`(매니저 세션 insert)가 먼저 만들어 이 파일이 "찾음"으로 통과한다. → **다른 Integration 파일에는 같은 근본 원인(회원 세션 memberships insert)이 없다**(Issue #289 와 동일 원인은 이 파일 하나).
- 앱 RLS 결함 아님: 매니저 소유 센터에서 회원 세션 insert 가 막히는 것이 올바른 앱 동작이다.

## 2. 시간대 문제와 fixture 문제의 관계 (A. 순서 의존 / B. UTC·KST 날짜 경계 분리)
- **A. 순서 의존(확정)**: 단독 실행이 시각과 무관하게(오후 18:5x 포함) 항상 실패 → 이 결함은 **시각이 아니라 파일 순서 의존**이다.
- **B. 날짜 경계(해당 파일의 날짜 계산은 정상)**:
  - 이 파일이 쓰는 날짜 계산은 `createFutureTestClass({ hoursFromNow: 48 + 24k })`(절대 시간 + 하루 단위 분산, 호출마다 서로 다른 KST 일자 — 자정을 넘어도 분산은 유지)와 `createTestMembership` 의 만료일(`now ± …` 의 UTC 날짜) 뿐이다. 만료일 계산을 `tests/helpers/fixtureDates.ts` 로 분리(동작 동일)하고 **고정 시각 단위 테스트**로 검증: KST 오후(15:00), KST 23:59, KST 00:01(UTC 는 전날), UTC/KST 날짜가 다른 시각(KST 08:59 = UTC 전날 23:59), KST 09:00, 월말 11/30 23:59·12/1 00:01, 연말 12/31 23:59·1/1 00:01, 윤년 2/29·비윤년 2/28 — 모든 경우에 활성 수강권 만료일은 KST 오늘보다 59~61일 뒤, 만료 수강권은 KST 오늘보다 앞(`tests/unit/integrationFixtureDates.test.ts`, 기대값은 `Intl.DateTimeFormat('Asia/Seoul')` 로 독립 계산). 월 경계 수업 시각 계산은 기존 `tests/unit/integrationKstMonthBoundary.test.ts`(Issue #277) 가 같은 방식으로 이미 검증.
  - 저장소에는 **다른 파일의 실제 시각 의존이 이미 문서화**돼 있다(`createFutureTestClass` 주석 [OPS-BOUNDARY]: "CI 가 KST 21:00~23:59 에 시작되면 +3시간이 자정을 넘어 '당일예약' 테스트 전제가 깨진다") — 2026-12-06 23:58 의 main 실패(6개 파일 20건: auto-book·class-cancel-deadline-override·daily-book-limit-wiring 등 "당일/날짜" 성격 파일)는 그 계열의 별개 시각 의존일 가능성이 높다. **이 이슈(#289)의 memberships 순서 의존과는 별개 원인**이며, 본 PR 범위가 아니다(§7 — 자정 실제 시계 검증 결과로 분리 확인).
- 결론: Issue #289 는 **순서 의존(A)** 이 원인이고 수정으로 해결된다. 자정 전후 실패 중 "날짜 경계(B)" 로 판명되는 부분은 다른 파일의 별도 결함이며, 증거는 §7 에 기록한다(본 PR 에서 임의로 고치지 않음).

## 3. 수정 방식 (테스트 전용, 최소 범위)
- `tests/integration/setup.ts` `createTestMembership`: 옵션 `fixtureAdmin?: boolean`(기본 false) 추가. true 면 **찾기·만들기를 `getFixtureAdminClient()`(service_role fixture admin)** 로 수행. 반환값에 `created: boolean`(이 호출이 행을 새로 만들었는지) 추가. **기본 동작은 그대로**라 매니저 세션 호출부 62곳(20개 파일)에는 영향이 없다. (공통 헬퍼의 전체 동작을 바꾸는 대신 옵트인 옵션으로 분리 — 영향 분석: 회원 세션 호출부가 이 파일뿐임이 전수 추적으로 확인됨.)
- `tests/integration/manager-set-attendance-membership-integrity.test.ts`: 로컬 `prepareMembership(profileId)`(= `fixtureAdmin:true`) 로 userB·managerA 수강권을 직접 준비하고, `created === true` 인 행의 id 만 `createdMembershipIds` 에 모아 `afterAll` 에서 **수업·예약 정리 후 그 id 들만** admin 으로 삭제(다른 파일이 만든 공유 "통합테스트 수강권" 행은 건드리지 않음 — 이미 있는 행은 기존 get-or-create 의 갱신 의미 그대로: remaining 등을 요청값으로 되돌림, 이 헬퍼를 쓰는 모든 파일의 확립된 설계).
- `tests/helpers/fixtureDates.ts`(신규, 순수 함수) + `tests/unit/integrationFixtureDates.test.ts`(신규, 고정 시각).
- 앱의 `memberships` 정책·RLS·SQL 은 수정하지 않았다. 회원 권한으로 INSERT 하지 않는다.

## 4. 격리 검증 결과
| 항목 | 수정 전 main | 수정 후 |
|---|---|---|
| 새 DB 대상 파일 **단독 실행** | **10 failed**(RLS) | **11/11 PASS** |
| 같은 DB 에서 **연속 3회** 단독 | — | 11/11 ×3 PASS |
| **전체 Integration**(기본 순서) | 328 passed(정상 시각) | **52 files / 328 passed** |
| **파일 순서 셔플**(`--sequence.shuffle.files`, 시드 1·2·3) | 328 ×3 | 328 ×3 (+시드 7 328) |
| 선행 생성 파일 5개 제외한 부분 실행 | 47 files 291 passed(다른 파일도 같은 행을 만들어 통과) | 47 files 291 passed |
| 대상 파일 단독 직후 전체 실행(같은 DB) | — | 11/11 → 52 files / 328 |
| **fixture 누수**(대상 파일 단독 실행 전후 `memberships`/`classes`/`reservations` 행 수) | — | 0 → 0 (수강권·수업·예약 모두 정리됨; 전체 실행 뒤 공유 "통합테스트 수강권" 5행은 다른 파일이 쓰는 기존 공유 행) |
| 기존 RLS 차단 검증 테스트 | — | 변경 없음(전체 328 PASS 에 포함) |
- 시드 셔플이 main 에서도 통과하는 이유: 무작위 파일 순서에서 대상 파일 앞에 어떤 생성 파일이든(총 20개 파일이 같은 행을 만들 수 있음) 하나만 있으면 통과 — 결함은 "앞선 생성 파일이 전혀 없을 때"(단독·거의 맨 앞 실행) 드러난다. 그래서 단독 실행이 결정적 재현 조건이다.
- 정적·단위: tsc 0 · ESLint **111 E / 27 W**(변경 전과 동일, baseline 변경 없음) · `set-state-in-effect` 36 · Vitest `tests/unit` **3,371 passed**(3,359 + 신규 12) · `next build` PASS(앱 변경 없음 확인).

## 7. 자정(KST) 전후 실제 시계 검증 결과 (2026-12-07 23:41 ~ 12-08 00:09, 격리 스택, 새 스택 반복)
새 격리 스택(`down → up → bootstrapEphemeral`)마다 [수정 전 main 전체][수정 후 전체][수정 전 main 단독][수정 후 단독]을 실제 시계로 반복 실행(수정 전 main 은 임시 계측만 추가한 detached worktree, 시각 조작·모의 시계 없음).
| 시각(KST) | 실행 | 결과 | 실패 파일 |
|---|---|---|---|
|  12-07 23:41 | 수정 전 main 전체 | FAIL — 파일 1 failed · 51 passed (52)  테스트 10 failed · 318 passed · 3 skipped (331) | manager-set-attendance-membership-integrity 10건  |
|  12-07 23:43 | 수정 후 전체 | FAIL — 파일 1 failed · 51 passed (52)  테스트 3 failed · 325 passed · 3 skipped (331) | account-deletion-anonymization 3건  |
|  12-07 23:44 | 수정 전 main 단독 | FAIL — 파일 1 failed (1)  테스트 10 failed · 1 passed (11) | manager-set-attendance-membership-integrity 10건  |
|  12-07 23:44 | 수정 후 단독 | PASS — 파일 1 passed (1)  테스트 11 passed (11) | -  |
|  12-07 23:46 | 수정 전 main 전체 | FAIL — 파일 1 failed · 51 passed (52)  테스트 10 failed · 318 passed · 3 skipped (331) | manager-set-attendance-membership-integrity 10건  |
|  12-07 23:47 | 수정 후 전체 | PASS — 파일 52 passed (52)  테스트 328 passed · 3 skipped (331) | -  |
|  12-07 23:48 | 수정 전 main 단독 | FAIL — 파일 1 failed (1)  테스트 10 failed · 1 passed (11) | manager-set-attendance-membership-integrity 10건  |
|  12-07 23:49 | 수정 후 단독 | PASS — 파일 1 passed (1)  테스트 11 passed (11) | -  |
|  12-07 23:50 | 수정 전 main 전체 | FAIL — 파일 1 failed · 51 passed (52)  테스트 10 failed · 318 passed · 3 skipped (331) | manager-set-attendance-membership-integrity 10건  |
|  12-07 23:52 | 수정 후 전체 | PASS — 파일 52 passed (52)  테스트 328 passed · 3 skipped (331) | -  |
|  12-07 23:53 | 수정 전 main 단독 | FAIL — 파일 1 failed (1)  테스트 10 failed · 1 passed (11) | manager-set-attendance-membership-integrity 10건  |
|  12-07 23:53 | 수정 후 단독 | PASS — 파일 1 passed (1)  테스트 11 passed (11) | -  |
|  12-07 23:55 | 수정 전 main 전체 | FAIL — 파일 1 failed · 51 passed (52)  테스트 10 failed · 318 passed · 3 skipped (331) | manager-set-attendance-membership-integrity 10건  |
|  12-07 23:57 | 수정 후 전체 | FAIL — 파일 1 failed · 51 passed (52)  테스트 1 failed · 327 passed · 3 skipped (331) | class-cancel-deadline-override 1건  |
|  12-07 23:57 | 수정 전 main 단독 | FAIL — 파일 1 failed (1)  테스트 10 failed · 1 passed (11) | manager-set-attendance-membership-integrity 10건  |
|  12-07 23:58 | 수정 후 단독 | PASS — 파일 1 passed (1)  테스트 11 passed (11) | -  |
|  12-08 00:01 | 수정 전 main 전체 | FAIL — 파일 2 failed · 50 passed (52)  테스트 12 failed · 316 passed · 3 skipped (331) | manager-set-attendance-membership-integrity 10건, reservation-cancel-grace-period 2건  |
|  12-08 00:03 | 수정 후 전체 | PASS — 파일 52 passed (52)  테스트 328 passed · 3 skipped (331) | -  |
|  12-08 00:03 | 수정 전 main 단독 | FAIL — 파일 1 failed (1)  테스트 10 failed · 1 passed (11) | manager-set-attendance-membership-integrity 10건  |
|  12-08 00:04 | 수정 후 단독 | PASS — 파일 1 passed (1)  테스트 11 passed (11) | -  |
|  12-08 00:05 | 수정 전 main 전체 | FAIL — 파일 1 failed · 51 passed (52)  테스트 10 failed · 318 passed · 3 skipped (331) | manager-set-attendance-membership-integrity 10건  |
|  12-08 00:07 | 수정 후 전체 | PASS — 파일 52 passed (52)  테스트 328 passed · 3 skipped (331) | -  |
|  12-08 00:07 | 수정 전 main 단독 | FAIL — 파일 1 failed (1)  테스트 10 failed · 1 passed (11) | manager-set-attendance-membership-integrity 10건  |
|  12-08 00:08 | 수정 후 단독 | PASS — 파일 1 passed (1)  테스트 11 passed (11) | -  |

- **A. 순서 의존(확정, 수정으로 해결)**: 수정 전 main 은 **6개 시각 창 모두에서** 전체·단독 실행에서 **대상 파일 10건** 실패(12회 중 12회), 수정 후 단독은 **6/6 PASS**, 수정 후 전체는 대상 파일이 **6회 모두 통과**. → 이 이슈의 실패는 **시각이 아니라 파일 순서 의존**이다(단독 실행은 시각과 무관하게 항상 실패).
- **B. 시각(자정 전후)에 따른 별개 간헐 실패 — 이 PR 범위 밖(수정하지 않음)**: 수정 후 전체 6회 중 4회 통과, 2회는 **대상 파일이 아닌 다른 파일**의 1~3건 실패 — `account-deletion-anonymization` 3건(23:43, **Edge Function 502/500 — 인프라**)·`class-cancel-deadline-override` 1건(23:57). 수정 전 main 에서도 자정 근처에 다른 파일 실패가 나왔다: `reservation-cancel-grace-period` 2건(00:01), 그리고 12-06 23:58 에 6개 파일 20건(`auto-book-membership-security`·`class-cancel-deadline-override`·`daily-book-limit-wiring` 등). 저장소에 이미 문서화된 [OPS-BOUNDARY](`createFutureTestClass` 주석: KST 21:00~23:59 시작 시 "+N시간" 수업이 자정을 넘어 당일/마감 판정 전제가 깨짐)와 같은 계열의 **날짜 경계 의존**으로 보이며, 수정 전·후 모두에서 발생하므로 이 PR 의 변경과 무관하다. 별도 Issue 로 다룰 후보: `class-cancel-deadline-override`·`reservation-cancel-grace-period`·`auto-book-membership-security`·`daily-book-limit-wiring`(자정 전후 실패 재현 시각·파일 기록 — `docs/qa/integration-membership-fixture-order-20261207/logs/midnight-*.txt`).
- 00:01~00:09(KST 12-08, UTC 12-07 15:01~15:09 — UTC/KST 날짜가 다른 시각) 창 2회에서도 수정 후 전체 **328/328**·단독 11/11. 23:41~23:58(KST 12-07 = UTC 14:41~14:58, 날짜 같음) 창 4회는 위 표 참조.
