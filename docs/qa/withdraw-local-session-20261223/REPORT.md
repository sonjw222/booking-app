# 회원 탈퇴 후 로컬 인증 세션 안정화 (2026-12-23)

## 재현한 결함(수정 전 코드 기준: 코드 읽기 + 단위 테스트)
| # | 시나리오 | 수정 전 | 수정 후 |
|---|---|---|---|
| 1 | 서버 탈퇴 성공 → `signOut()` 이 저장소 예외를 throw | 화면 catch 가 "탈퇴 실패"로 표시하고 로딩 해제 → 사용자가 탈퇴를 다시 요청(서버는 이미 삭제 → 401/404, 혼란) | `{deleted:true, localCleared:false}` 반환, 탈퇴 요청 반복 없이 "로그아웃 다시 시도" 버튼 |
| 2 | `signOut()` 이 `{error}` 를 돌려줌 | 오류 무시, 항상 `/login?withdrawn=1` 이동(세션이 남았을 수 있음) | `signOutVerified()` 로 세션 부재 확인 후에만 이동 |
| 3 | 네트워크 오류로 결과 불명 | 일반 실패 문구, 재클릭 시 재요청 | `state:"unknown"` 별도 문구("로그인이 되지 않으면 탈퇴 완료") |
| 4 | 이메일 계정 재인증(`signInWithPassword`)이 저장소 예외 throw | try 밖이라 미처리 예외·로딩 고착 | try/catch + 저장소 오류 문구 |
| 5 | 연타·중복 요청 | `withdrawing` state(비동기 반영)만 가드 | `useRef` 동기 가드 + 정리 재시도 중복 가드 |

## 구현 범위(정책 변경 없음 — 오류 처리·안내)
`lib/accountDeletion.ts`(결과 구분, `clearLocalSessionAfterDeletion`), `app/mypage/info/page.tsx`. 개인정보 보유·삭제 정책, Edge Function(`delete-account`), FCM 토큰 처리 순서는 변경 없음.

## 2차 보완 (후속 지시 반영)
| 항목 | 처리 |
|---|---|
| 결과 불명 시 연타·무조건 재요청 | 결과 불명(`unknown`)이면 화면이 `unknown_lock` — 버튼이 "상태 확인"으로 바뀌고 **탈퇴 API 를 다시 호출하지 않는다**. 서버(`auth.getUser`)에 사용자 존재 여부만 확인 |
| 500 을 미처리로 단정하지 않음 | `delete-account` 는 ① 푸시 토큰 삭제 → ② 아바타 → ③ accounts 익명화 → ④ profiles 익명화 → ⑤ auth 삭제를 순차 수행하므로 3~5단계 사이 500 은 부분 처리일 수 있다. 500 → `retryable`("일부 정리됐을 수 있고 다시 시도하면 이어서 처리") 문구. 모든 단계가 멱등이라 재시도 안전(Edge Function 주석·코드 확인) |
| 오류 뒤 서버 직접 확인 | 오류·유실 시 `checkAccountStatus()`: 사용자 부재가 **분명한 응답**(`user_not_found`)만 `gone` → 탈퇴 완료로 인정하고 로컬 정리. 존재 확인 → 미처리/부분 처리로 재시도 허용. 확인 불가(만료 JWT 401·네트워크) → `unknown` |
| 로그인 실패를 완료로 단정하는 문구 | 제거("로그인이 되지 않으면 탈퇴가 완료된 것입니다" 삭제). 테스트로 재유입 방지 |
| 성공 응답 계약 | 서버가 `{ ok: true }` 를 준 경우만 성공. 2xx 라도 본문이 다르면 성공으로 인정하지 않고 서버 확인 |
| 정리 실패 후 이동·새로고침·재시작 | 로컬 상태(`local_pending`)는 새로고침하면 사라진다 — 그 상태만으로 서버 결과를 확정하지 않는다. 재접속 시 사용자가 다시 "탈퇴하기"를 누르면 서버 응답(401/403/404)이 오고 `checkAccountStatus()` 로 `gone` 이면 정리만 수행, 확인 불가면 `unknown` 으로 잠금 |
| 정리 재시도 | `retryLocalClear`/`checkWithdrawStatus` 모두 탈퇴 API 미호출(소스 계약 테스트), 동기 ref 가드, 성공 후 이동 중 로딩 유지(`if (!navigating) setWithdrawing(false)`) |
| 재인증 오류 구분 | 잘못된 비밀번호 / 네트워크 / 저장소 / 기타 각각 별도 문구 |

### 한계 (정직한 기록)
- `gone` 판정은 GoTrue 가 삭제된 사용자의 `getUser` 에 `user_not_found`(또는 "User from sub claim in JWT does not exist")를 돌려준다는 가정에 의존한다. 이 응답 형태는 **격리 스택에서 실측하지 못했다**(Colima 정지, 실제 계정 삭제 테스트 금지). 형태가 다르면 `unknown` 으로 떨어져 안전 쪽(재요청 잠금·수동 상태 확인)으로 동작한다. CI Integration(`tests/integration/account-deletion-anonymization.test.ts`)은 서버 익명화만 검증하며 클라이언트 흐름은 단위 테스트(모킹)로만 검증했다.
- 격리 브라우저 QA 는 미수행(BLOCKED, 이전과 동일 사유).

## 읽기 전용 조사 — 탈퇴 후 남은 JWT 의 서버 측 접근 가능성
- Edge Function 순서와 FCM 처리(푸시 토큰 삭제 선행, 실패 시 탈퇴 중단)는 변경 없음. 운영 읽기 전용: 탈퇴 계정에 남은 푸시 토큰 0, 웹푸시 구독 0.
- 정책에 `deactivated_at` 참조 0개라는 사실만으로 결론내지 않고 정책이 호출하는 헬퍼를 확인했다(운영 읽기 전용, 함수 본문 검색): **`has_permission`·`is_platform_admin`·`_is_owner_of_center`·`my_account_id` 모두 `deactivated_at` 을 검사하지 않는다.** `deactivated_at` 은 `nicepay_is_reviewer`·`search_staff_candidates`·`admin_assign_reservation`·`evaluate_notification_rules`·`create_marketing_message_safe`·`search_member_candidates` 6개 함수만 참조한다(검색·알림 용도).
- 결론: 탈퇴 후 JWT 만료(access token 수명) 전까지, 서명이 유효한 토큰은 `auth.uid()` 가 익명화된 `accounts.auth_id` 와 계속 매칭되어 **그 계정에 부여된 권한(예: 센터 오너·멤버 권한, 본인 예약/회원권 접근)이 헬퍼 수준에서 차단되지 않는다**. 새 토큰 발급(refresh)은 auth 사용자가 삭제되어 불가. 영향 범위는 토큰 수명(기본 1시간 이내)과 해당 계정이 가진 권한에 한정되며 개인정보는 이미 익명화됐다. 단 센터 오너/매니저가 탈퇴하는 경우의 권한 잔존은 별도 확인 필요(탈퇴 시 센터 소유권 처리 정책은 이번 범위 밖).
- 완화안(구현 안 함 — 권한 구조 변경, 별도 설계·승인·운영 SQL): `my_account_id()`·`has_permission`·`is_platform_admin`·`_is_owner_of_center` 에 `deactivated_at is null` 조건 추가 또는 Edge Function 이 `auth.admin.signOut(userId,'global')` 로 세션을 먼저 폐기(토큰 자체는 만료 전 유효하므로 근본책은 헬퍼 수정). JWT 만료 시간 설정은 이번에 조사하지 못했다(관리 API 접근 없음).

## 검증
- 단위 `tests/unit/accountDeletion.test.ts` 통과(성공 계약·500 retryable·500+사용자부재=완료·응답유실·상태확인불가 unknown·만료 JWT 401 비확정·정리 재시도·재인증 분류·화면 계약), tsc·ESLint(변경 파일) 0.
- PR #311 과 파일 겹침 없음(`lib/signOutVerified.ts` 는 호출만). #311 병합 후 `localCleared` 판정이 양쪽 저장소 스캔으로 더 엄격해질 뿐 호환.

## 3차 보완 (2026-12-24 후속 지시)
| 발견 | 조치 |
|---|---|
| HTTP 500 과 `getUser` 확인 실패가 함께 오면 retryable 로 분류될 수 있었음 | 서버 상태를 모르면(`unknown`) 500·4xx·네트워크 어느 경우든 **unknown**(재요청 잠금). retryable 은 "사용자 존재가 확인된" 500/네트워크일 때만 |
| 상태 확인이 요청 당시와 같은 계정을 대상으로 한다는 보장 부족 | 요청 직전 로컬 세션의 `uid` 를 캡처(없으면 요청하지 않음). `checkAccountStatus(uid)`: 확인 전후 로컬 세션 uid 와 `getUser().id` 가 모두 같을 때만 exists/gone, 아니면 `changed`. 정리 직전에도 재확인 — **다른 계정이 로그인돼 있으면 로그아웃하지 않는다**(`otherAccountActive`, 화면은 `done` 단계로 잠금) |
| 새로고침·재시작 후 결과 불명 | `localStorage` 표식(`uid`+시각, 24h TTL) — 서버 결과를 대신하지 않고 **재요청 잠금용**일 뿐, 해제는 서버 확인(`exists`/`gone`)으로만. 같은 계정이 로그인돼 있을 때만 `unknown_lock` 으로 시작(다중 탭 공유). 저장소 실패 시에는 같은 화면의 state 잠금만 유지 |
| 정리 재시도·상태 확인이 탈퇴 API 호출 | 두 경로 모두 `deactivateCurrentAccount` 를 호출하지 않음(소스 계약 테스트) |

### delete-account 단계별 재시도 멱등성 (코드 확인)
① 푸시 토큰·구독 DELETE: 이미 없으면 0행 성공 / ② 아바타 삭제: best-effort(재시도 시 `avatar_url` 이 이미 null 이면 대상 없음 — 알려진 한계, 주석 명시) / ③ accounts 익명화 UPDATE·④ profiles 익명화 UPDATE: 같은 값 재덮어쓰기 무해 / ⑤ `auth.admin.deleteUser`: 성공 후에는 같은 JWT 가 거절되므로 재호출은 계정 조회 전에 401 로 끝남. 부분 처리(③·④ 성공, ⑤ 실패) 후 같은 JWT 재시도는 ①~⑤ 를 다시 안전하게 수행. **통합 테스트로 확인**: `tests/integration/account-deletion-retry-and-stale-token.test.ts`(CI Integration 에서 실행 — 두 번째 호출 거절·익명화 상태 불변·탈퇴 후 기존 토큰의 `getUser` 응답 형태(status/code) 관측 로그 `[observed]`, `gone` 판정 근거 검증).

### 검증 상태
- 단위 33건(응답 유실, 500+상태확인 실패, 500+존재, 500+gone, 부분 처리 후 재시도, 계정 전환, 다중 탭 표식, JWT 만료, 저장소 삭제 실패·복구, 정상). tsc 0, 변경 파일 ESLint 0.
- **격리 환경의 실제 GoTrue `user_not_found` 확인 — CI 일회용 스택에서 확인 완료(2026-12-24)**: 탈퇴(admin.deleteUser) 후 **기존 access token 으로 `auth.getUser()` → `status 403 / code user_not_found`**, 같은 JWT 로 `delete-account` 재호출 → **401**(거절·익명화 상태 불변). `gone` 판정(`code === "user_not_found"`)이 실제 응답과 일치. (아래는 로컬 시도 기록) 로컬에서는 **BLOCKED**(Colima 정지 — 공유·정지 환경을 임의로 시작하지 않음). 대신 위 Integration 테스트가 CI 의 일회용 스택에서 실제 응답 형태를 단언한다 — 실패하면 `gone` 판정 조건을 실제 형태에 맞춰 수정한다(그 전까지 `gone` 미확인 시 unknown 으로 안전하게 동작).
- 브라우저 QA: 미수행(이메일 로그인 + 계정 삭제 의존, BLOCKED).
