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

## 읽기 전용 조사
- Edge Function 순서: ① native_push_tokens/push_subscriptions 삭제(실패 시 탈퇴 중단) → ② 아바타 삭제 → ③ accounts 익명화 → ④ profiles 익명화 → ⑤ auth 사용자 삭제. 클라이언트는 이 순서에 관여하지 않는다(유지).
- 운영(읽기 전용, 개수만): 탈퇴 계정에 남은 푸시 토큰 0, 웹푸시 구독 0.
- **남은 JWT 위험(구현 안 함 — 별도 설계)**: 이미 발급된 access token 은 만료 전까지 서명상 유효하다. `accounts.auth_id` 는 익명화된 채 남고, `public` RLS 정책 중 `deactivated_at` 을 참조하는 것은 **0개**(DEFINER 함수 6개만 참조). 따라서 만료 전 토큰으로 익명화된 계정 행에 대한 기존 권한이 이론상 유지될 수 있다(짧은 수명, 개인정보는 이미 익명화). 완화안(별도 승인): 핵심 정책/`has_permission` 계열에 `deactivated_at is null` 조건 추가 — 권한 구조 변경이므로 이번에 구현하지 않음.
- 결과 불명 상태에서 재요청해도 서버는 멱등(삭제된 사용자는 401/404)이라 데이터 손상 없음.

## 검증
- 단위 `tests/unit/accountDeletion.test.ts` 통과(성공·정리 실패·오류 반환·서버 거절·네트워크 불명·예외·정리 재시도 복구·화면 계약), tsc·ESLint(변경 파일) 0.
- **격리 브라우저 QA: 미수행(BLOCKED)** — 이메일 로그인 상태의 `/mypage/info` 는 계정·프로필 조회 모킹이 많고 재인증이 필요해 단위·소스 계약 테스트와 CI 로 대체. 실기기 탈퇴 QA 는 계정 삭제를 수반하므로 테스트 계정이 필요(BLOCKED).
- 앱 재시작 후 인증 상태 불일치: 실기기 확인 필요(BLOCKED).
- PR #311 과의 충돌 위험: `lib/signOutVerified.ts` 를 호출만 하고 수정하지 않는다. #311 병합 후 `signOutVerified` 가 양쪽 저장소 키를 스캔하므로 `localCleared` 판정이 더 엄격해질 뿐 호환된다. 파일 겹침 없음.
