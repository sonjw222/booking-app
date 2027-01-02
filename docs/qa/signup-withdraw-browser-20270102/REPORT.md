# 회원가입(#318)·회원탈퇴(#317) 격리 브라우저 QA (2027-01-02)

방식: Next dev 서버(더미 `https://dummy.supabase.co`) + Playwright. 외부 호스트는 전부 차단, Supabase REST/Auth/Functions 는 `page.route` 로 모킹. 운영·DEV 접속 없음. 실제 SMS·알림톡·결제·푸시 없음.
스크립트: `tests/qa/withdrawBrowser/withdraw.mjs`(15), `tests/qa/signupBrowser/signup.mjs`(9). 결과 **24/24 PASS, 재현된 결함 0건 → 앱 코드 수정 없음**.

## 회원탈퇴 (15/15)
| # | 시나리오 | 결과 |
|---|---|---|
| W1 | 정상 탈퇴: delete-account 1회, `/login?withdrawn=1`, 로컬 세션 제거 | PASS |
| W2/W2b | 서버 500 + 사용자 존재 확인 → "같은 버튼으로 다시 시도", 잠금·표식 없음, 재시도 성공 | PASS |
| W3/b/c | 서버 500 + 상태 확인 실패 → "상태 확인" 잠금, 표식(uid·시각) 기록, 잠금 중 delete-account 재호출 0 | PASS |
| W4 | 응답 유실(요청 abort) + GoTrue 403 `user_not_found` → 탈퇴 완료로 확인, 정리 후 이동 | PASS |
| W5/b | 결과 불명 상태에서 새로고침 → 잠금 복원, 상태 확인(존재) → 잠금 해제·delete-account 증가 없음 | PASS |
| W6 | 다른 계정으로 전환 → "계정이 달라" 안내, 현재 세션 유지·logout 요청 0 | PASS |
| W7 | 더블 클릭 → delete-account 1회 | PASS |
| W8 | 잠금 표식 23시간(잠금 유지) / 25시간(잠금 없음) | PASS ×2 |
| W9/b | 탈퇴 완료 + 로컬 정리 실패(저장소 removeItem 예외) → "탈퇴는 완료됐지만…" + "로그아웃 다시 시도", 재시도가 delete-account 를 다시 부르지 않음 | PASS ×2 |

## 회원가입 (9/9)
| # | 시나리오 | 결과 |
|---|---|---|
| G1 | 정상 가입: signUp·accounts·profiles 각 1, 임시 세션 logout, 로그인 화면 | PASS |
| G2 | accounts 실패 + 세션 정리 성공 → 로그인 전환 + 보류 안내, profiles 시도 0 | PASS |
| G3 | accounts 실패 + 세션 정리 실패 → 정리 실패 안내 노출, 가입 폼 유지 | PASS |
| G4 | accounts 응답 유실(abort) → 예외 경로에서도 임시 세션 정리·로그인 전환 | PASS |
| G5 | profiles 실패(존재 없음) → INSERT 정확히 2회, 프로필 보류 안내 | PASS |
| G6 | profiles 실패 + 존재 확인 실패 → 재시도 없음(INSERT 1회) | PASS |
| G7 | signUp 응답 유실 → accounts 시도 0, 가입 화면 유지 | PASS |
| G8 | 더블 클릭 → signUp 1·accounts 1 | PASS |
| G9 | accounts 실패 후 새로고침 → 남은 Supabase 세션 0 | PASS |

## 한계 — BLOCKED / NOT TESTED
- **BLOCKED(실기기·외부 의존)**: 실제 휴대폰 OTP(SMS/알림톡) 발송·수신, 실제 이메일 인증 메일, iOS/Android 앱 WebView·네이티브 저장소 동작. 대체: OTP 는 모킹한 함수·RPC 응답 기준, 단위 테스트(`signupProfile`, `accountDeletion`)와 격리 스택 통합 테스트로 계약 확인.
- **NOT TESTED**: 기존 계정 로그인 시 누락된 accounts/profiles 자동 복구의 브라우저 흐름(단위 테스트만), OAuth(카카오/네이버/구글) 가입 회귀, 이메일 provider 탈퇴의 비밀번호 재인증 분기(소셜 provider 경로로 검증), 다중 탭 동시 탈퇴.
- 모킹이므로 GoTrue/PostgREST 실제 응답 형태는 #317 통합 테스트(`account-deletion-retry-and-stale-token`, CI 실측 403 `user_not_found`)에 의존.
