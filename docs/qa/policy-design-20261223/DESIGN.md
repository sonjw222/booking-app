# 정책 결정 후속 설계 (2026-12-23) — 설계만, 운영 구현·SQL 실행 없음

모하빗은 정식 출시된 운영 서비스이므로 모든 변경은 하위 호환·점진 적용을 전제로 한다.

## 1. 비밀번호 변경 시 재인증 및 다른 기기 세션 처리
- 현재: `supabase.auth.updateUser({ password })` 만 호출(마이페이지·재설정). 현재 비밀번호 재확인 없음, 다른 기기 세션은 SDK/프로젝트 설정에 따름. 탈퇴는 이미 비밀번호 재확인을 요구.
- 제안(단계):
  1. **재인증(마이페이지 변경)**: 이메일 계정은 현재 비밀번호 입력 → `signInWithPassword` 로 검증(성공 시 같은 사용자일 때만 진행)한 뒤 `updateUser`. 소셜 전용 계정은 변경 대상 아님(기존 `isEmailProvider` 분기 재사용).
  2. **타 세션 폐기**: 변경 성공 후 `signOut({ scope: "others" })` 호출(이 기기 세션 유지). 실패는 변경 성공을 되돌리지 않고 "다른 기기 로그아웃은 완료하지 못했어요" 안내.
  3. 재설정(이메일 링크) 경로는 링크가 재인증 역할 → 변경 후 `scope: "global"` 로그아웃 후 로그인 화면(현재 동작과 동일, `signOutVerified` 로 확인).
- 승인 필요: 재인증 문구/UX, 타 세션 폐기 기본 적용 여부(분실 기기 대응 vs 편의), 알림(이메일) 발송 여부.
- 위험: 재인증 단계 추가로 비밀번호 변경 실패 경로 증가 → 오류 문구·재시도 UX 필요. PR-2b 어댑터와 독립.

## 2. check-signup-email 전역·IP·이메일별 요청 제한
- 현재: IP 해시 기준 10분 20회(`consume_email_check_attempt`, advisory lock 원자). 분산 IP 열거·이메일별/전역 한도 없음. 결과는 존재 여부 boolean(기능 목적상 노출).
- 제안: `email_check_attempts` 에 `email_hash`(SHA-256+서버 pepper) 열 추가 → 정책 3축
  - IP: 10분 20회(유지) / 이메일별: 같은 이메일 1시간 5회(동일 이메일 반복 조회 차단, 응답은 429 가 아니라 동일 문구로 지연) / 전역: 1분 N회 초과 시 CAPTCHA 또는 일시 차단(임계값은 가입 트래픽 실측 후 결정).
  - 응답 균일화: 사용 가능/불가 응답 시간 차 최소화(고정 지연), 오류 문구 동일.
  - 개인정보: 이메일 평문 저장 금지(해시만), 보존기간 24h 이내 삭제 크론.
- 구현 범위: SQL(테이블 열·RPC 교체) + Edge Function 변경 → **운영 SQL·Edge 배포 승인 필요**, 이번에는 구현하지 않음. 격리 DB 테스트(동시성·경계)와 함께 별도 Draft 로 진행 권장.

## 3. 회원가입 후 profiles 생성 실패의 안전한 복구
- 현재 `handleSignup`: `signUp` → (필요 시) `signInWithPassword` → `accounts` insert → `profiles` insert(**결과 미확인**) → `signOut`. profiles 실패 시 계정만 있고 대표 프로필 없음, 사용자에게는 "가입 완료" 표시.
- 제안: ① `profiles` insert 오류 확인 → 실패 시 재시도 1회 → 그래도 실패하면 **로그아웃하지 않고** "프로필 생성 실패" 화면에서 재시도 버튼 제공(이미 accounts 가 있으므로 재가입 불가 안내 방지). ② 로그인 시점 보정: 대표 프로필이 없으면 `ensureAccountForCurrentUser` 류 부트스트랩에서 생성(서버 RPC `ensure_primary_profile` 로 멱등 생성 — 운영 SQL 승인 필요). ③ 감사: 대표 프로필 없는 계정 수를 읽기 전용 쿼리로 먼저 측정.
- 승인 필요: 로그인 시 자동 보정 허용 여부, RPC 신설.

## 4. 회원 탈퇴 완료 후 로컬 세션 정리
- 현재: `deactivateCurrentAccount` 가 서버(delete-account, service_role) 성공 후 `signOut()` 결과를 확인하지 않음 — 계정은 삭제됐고 로컬 토큰만 남을 수 있음(서버에서는 무효).
- 제안: `signOutVerified()` 사용. 실패해도 **탈퇴는 성공으로 안내**하되 "이 기기의 로그인 정보를 지우지 못했어요. 앱을 다시 시작해 주세요" 보조 안내 + 로컬 세션 키 직접 정리 시도(어댑터 `removeItem`, PR-2b 의 양쪽 삭제 활용). 재시도 버튼은 불필요(서버 계정 없음) — 다음 앱 실행 시 `SessionWatcher` 가 사용자 부재를 감지해 로그인 화면으로 보내는지 확인 필요.
- PR-2b 와 파일 경계가 겹치지 않음(`lib/accountDeletion.ts`). 낮은 위험 → 승인 후 바로 구현 가능.

## 5. 알림톡 manage/send 권한 분리 — 현재 방침: 기존 `message.alimtalk.view` 유지 + F2 서버 쓰기 검사 강화
- 현재(F2 #309 병합·SQL 미적용): `notification_rules`·`alimtalk_templates` 쓰기 정책을 `has_permission(center_id,'message.alimtalk.view') or is_platform_admin()` 으로 제한하는 SQL 초안. 새 키 없음.
- 방침: 당분간 키를 분리하지 않는다. 대신
  1. F2 적용(승인 후) — 일반 매니저의 규칙·템플릿 직접 쓰기 차단.
  2. 서버 측 추가 검사 후보: `send-alimtalk` Edge Function 이 호출자 `has_permission(..., 'message.alimtalk.view')` 를 이미 확인하는지 점검(발송 경로) — 코드 확인 후 보고서화(이번 범위 외, 운영 호출 금지).
  3. 훗날 분리 시 호환 설계: 새 키 `message.alimtalk.manage`/`.send` 를 추가하되, **기존 `view` 보유자에게 자동 부여하는 데이터 이행**과 정책 이중 허용(`view` OR 새 키) 기간을 두어 무중단 전환. 신규 키 SQL 은 이번에 작성하지 않음.
- 기존 자동 알림(크론 `evaluate_notification_rules`, SECURITY DEFINER)은 영향 없음 — F2 테스트에서 확인.
