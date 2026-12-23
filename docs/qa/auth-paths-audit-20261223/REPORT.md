# 인증 진입점 보안·안정성 점검 (2026-12-23) — 코드 읽기 기반, 운영 계정 호출 없음

기준 main `c88ad932`. 이 PR 의 코드 변경은 **기존 인증 동작을 보존하는 저위험 수정**만 포함한다(정책 변경 없음). 정책이 바뀌는 항목은 아래 "설계·승인 필요"로 분리.

## 점검 결과
| # | 진입점 | 발견 | 심각도 | 조치 |
|---|---|---|---|---|
| 1 | 회원가입 후 자동 로그인(`handleSignup`) | ① `signUp`/`signInWithPassword` 의 저장소 예외를 잡지 않아 무응답(로딩만 해제) ② 임시 세션 `signOut()` 결과를 무시하고 항상 "가입 완료" 표시(세션이 남아도 로그아웃된 것으로 오해) ③ `profiles` insert 결과 무시(계정은 있고 대표 프로필이 없을 수 있음) | ①② P2 ③ P3 | ①② 수정(이 PR). ③ 미수정 — 실패 시 계정만 생성된 상태의 복구 정책 필요(승인) |
| 2 | 온보딩 취소(SessionWatcher) | `signOut` 실패를 무시하고 무조건 `/login` 이동 → 세션이 남은 채 이동 | P2 | 수정: `logout()` 사용(성공 시에만 이동, 실패 시 안내·재시도) |
| 3 | 회원 탈퇴(`deactivateCurrentAccount`) | 서버 삭제 후 `signOut()` 결과 무시 — 계정은 삭제됐고 로컬 토큰만 잔존(서버 검증 시 무효) | P3 | 미수정(표시 문구 정책 필요). 문서화 |
| 4 | 비밀번호 재설정 확인 | 임시 세션 `signOut()` 결과 무시 후 "변경됨/로그인하러 가기" 표시 | P2 | 수정: 실패 시 비밀번호는 변경됐음을 알리고 앱 재시작 안내 |
| 5 | 비밀번호 변경(마이페이지) | 변경 후 다른 기기 세션 폐기·재인증 없음(Supabase 기본 동작에 의존) | P3 | **정책 결정 필요**(재인증/타 세션 폐기) — 미수정 |
| 6 | 이메일 인증 후 복귀 | 이 프로젝트는 Confirm email 이 꺼져 있음(코드 주석·가입 흐름 가정). 복귀 경로는 #305 의 `sanitizeNextPath`·TTL 레코드로 보호 | — | 변경 없음 |
| 7 | `check-signup-email` | 이메일 존재 여부를 boolean 으로 반환(기능 목적상 불가피) — 방어는 IP 해시 기준 10분 20회 + 원자적 RPC. 한계: 분산 IP 열거는 막지 못함, 이메일별/전역 한도 없음, `x-forwarded-for` 첫 값은 클라이언트 위조 가능(cf-connecting-ip 우선이라 현재는 완화) | P3 | 미수정 — 한도 정책(전역·이메일별) 설계 필요. 운영 호출 부하 테스트 금지로 실측 안 함 |
| 8 | OAuth 콜백(카카오·네이버) | #305 에서 state fail-closed·삭제 확인·1회 소비 적용 완료 | — | 변경 없음 |
| 9 | Capacitor `signInWithIdToken`(Apple/Google) | nonce 해시 사용, 오류는 콘솔에 오류 객체만(토큰 미출력). 저장소 예외는 호출 화면 try/catch(PR-2a)로 처리 | — | 변경 없음 |

## 중복 요청·재시도·로그
- 로그인·소셜은 `loading`/`socialLoading` 가드로 중복 클릭 차단(기존). 로그아웃은 `logoutInFlight` 합류(PR-2a).
- 가입 실패 후 재시도: 오류 후 `finally` 에서 `loading` 해제되어 재시도 가능. 이미 가입된 이메일은 "이미 가입된 이메일" 문구(열거 정보는 `check-signup-email` 과 동일 수준).
- 개인정보 로그: 확인한 경로에서 이메일·토큰을 로그로 남기는 코드 없음(오류 객체 `console.error`만).

## 변경 파일
`lib/signOutVerified.ts`(신규), `app/login/page.tsx`, `app/reset-password/confirm/page.tsx`, `app/components/SessionWatcher.tsx`, `lib/authStorageError.ts`(문구 2개), `tests/unit/signOutVerified.test.ts`(8 테스트).

## PR-2b(#311)와의 충돌
`app/login/page.tsx` 에서 서로 다른 구역을 수정(#311 은 remember 저장 함수·핸들러 시작부, 이 PR 은 `handleSignup` 하단·import). 병합 순서에 따라 import 줄 충돌 가능 → 이 PR 을 먼저 병합하고 #311 을 최신 main 에 맞춘다.

## 검증
tsc 0, 신규 단위 8 통과(전체 Vitest 는 PR 본문 참고), 실기기·운영 계정 검증은 BLOCKED.

## 2차 보완 (2026-12-23) — 비밀번호 재설정 확정 화면
- 결함: ① `updateUser` 직후 로딩을 풀어 로그아웃 확인 중 재클릭 시 변경 요청이 다시 나갈 수 있음 ② `updateUser` 예외 미처리(로딩 고착 가능) ③ 로그아웃만 실패해도 재시도 시 변경 요청을 반복 ④ SDK 오류 `message` 를 화면에 그대로 표시.
- 수정: 흐름을 `lib/passwordResetFlow.ts`(`submitPasswordReset`)로 분리 — 변경+로그아웃 확인이 끝날 때까지 로딩 유지(`inflightRef` 동기 가드, `finally` 한 곳에서 해제), 예외 처리, 변경 성공 후 로그아웃 실패 시 `passwordChanged` 로 다음 시도는 **로그아웃 확인만**(버튼 라벨 "로그아웃 다시 시도"), 오류는 `toUserMessage`/고정 문구만 표시.
- 검증: 단위 18건(`passwordResetFlow`·`signOutVerified`), Vitest 3,529 통과, tsc 0, 격리 브라우저 QA 15/15(`tests/qa/authPaths/resetConfirm.mjs`, 더미 Supabase·외부 호스트 차단): 정상, 연속 Enter+연타(PUT 1회), 변경 중·로그아웃 대기 중 로딩 유지, 저장소 삭제 실패→재시도→복구 후 완료(PUT 총 1회), 네트워크 실패 후 재시도, 세션 없음/401, 6자 미만, 로그인·재설정 요청 화면 기본 렌더.
- 회원가입·온보딩 취소: 단위 계약 테스트로 회귀 확인(가입 signOut 결과 확인·저장소 예외 안내, 온보딩 취소는 `logout()` 성공 시에만 이동). 브라우저 E2E(가입 OTP·온보딩 모달)는 가입 전화 인증 의존으로 이번에는 **BLOCKED**(CI E2E 결과로만 확인).
