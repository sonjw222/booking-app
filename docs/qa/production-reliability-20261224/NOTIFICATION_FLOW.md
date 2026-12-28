# 알림 흐름 전수 조사 (Batch C-1)

기준: origin/main `2e539076`(2026-12-24). 코드/SQL 정적 조사 + 운영 cron/큐 집계(읽기 전용). 실발송·운영 쓰기 없음.

## 1. 전체 구조 (두 개의 독립 큐)

```
[A] 앱 알림함 + 푸시                         [B] 알림톡(카카오, 유료 애드온)
 이벤트(트리거/RPC/cron SQL)                   evaluate_notification_rules()(cron) / 매니저 수동 발송
   -> push_notification() INSERT notifications   -> messages(status='scheduled', channel='alimtalk')
      (pushed_at = NULL = pending)                  -> cron dispatch-alimtalk(매분) -> send-alimtalk Edge
   -> cron dispatch-web-push(매분)                     claim(UPDATE...RETURNING, 10분 lease)
      -> send-web-push Edge Function                   -> 수신자별 Aligo 호출 -> notification_logs
         pending 200건 -> 웹푸시(VAPID) / FCM v1          sent/failed + 재시도(30분 창)
         -> 결과 판정(pushOutcome) -> pushed_at 기록
```

실시간 알림 팝업(NotificationToaster, Realtime)은 서버 발송과 별개의 클라이언트 경로이며 localStorage 설정으로만 필터된다.

## 2. 알림 종류별 생성 지점

| 흐름 | kind | 생성 지점 | 생성 단계 중복 방지 |
|---|---|---|---|
| 예약 확정/대기 등록 | reservation_confirmed / reservation_waitlisted / new_reservation(매니저) | 트리거 `trg_notify_reservation_insert` (add_notification_triggers.sql) | 행 INSERT 1회당 1회(트리거) |
| 예약 취소 / 노쇼 | reservation_canceled / no_show | `trg_notify_reservation_update` | 상태 전이 시 1회 |
| 대기 -> 확정(승급) | waitlist_promoted | 같은 update 트리거(`fix_manager_cancel_waitlist_promotion`, `fix_waitlist*` 계열 RPC가 status 변경) | 상태 전이 시 1회 |
| 수업 자동 폐강 | admin_cancelled | `run_autocancel_sweep()`(cron dispatch-autocancel, 매분) | `fix_autocancel_duplicate_notification_20261023.sql`로 트리거와의 이중 알림 제거(적용 여부는 verify SQL 대상, 이번 조사에서 미확인) |
| 관리자 대리 예약/취소 | admin_assigned / admin_cancelled | add_admin_assignment.sql 내 RPC | RPC 1회당 1회 |
| 휴일 등록(수업 취소) | (notification) | `add_holiday_safe` (fix_holiday_history_and_notification) | RPC 1회당 1회 |
| 예약 리마인더 | reservation_3days / reservation_today | `notify_upcoming_reservations()` cron `daily-notifications` 0 0 * * *(UTC) = KST 09:00 | `exists(recipient,kind,data.reservation_id)` 사전 검사. **유일 인덱스 없음** |
| 수강권 소진/만료 | pass_used_up / pass_expired | `notify_expiring_passes()` 같은 cron | `exists(recipient,kind,data.membership_id)`. **유일 인덱스 없음** |
| 수강권 발급 | (전용 알림 없음) | 확인한 한 `_issue_membership_*` 경로에 push_notification 호출 없음 | 해당 없음 |
| 공지 | announcement | `create_announcement()` RPC | RPC 1회당 센터 회원 수만큼 |
| 마케팅 | marketing | `create_marketing_message_safe()` (동의 `marketing_consent` 서버 검사: fix_marketing_consent_fanout) | RPC 1회 |
| 문의 / 후기 / 주문 / 환불 | new_inquiry, inquiry_reply, new_review, new_order, refund_completed | 트리거/RPC | 이벤트당 1회 |
| 수업 변경(시간/정원) | 전용 알림 **없음** | `update_class_safe` 는 정원 확대 시 대기 승급만 수행 -> 위 waitlist_promoted | 해당 없음 |
| 알림톡 자동 규칙 | messages 행 | `evaluate_notification_rules()` (cron 같은 job, UTC 00:00) | 규칙/대상 단위. `notification_rules` 유일 인덱스 + 아래 알림톡 claim |
| 알림톡 수동 발송 | messages 행 | 매니저 화면 -> `send-alimtalk`(권한 검증 `_shared/alimtalkAuthz.ts`) | claim + `uq_notification_logs_message_profile_sent` |
| 센터 구독 자동결제 | (알림 아님) | cron dispatch-center-billing (Next API 호출) | 이번 범위 밖(결제) |

## 3. 단계별 상태 전이

### A. notifications -> 푸시 (send-web-push)
1. **생성**: `push_notification()` INSERT, `pushed_at IS NULL`(pending). 부분 인덱스 `idx_notifications_unpushed`.
2. **선택**: cron이 매분 POST. 함수는 `pushed_at IS NULL ORDER BY created_at LIMIT 200`을 읽는다. **행 선점(claim)/잠금 없음.**
3. **판정 입력 수집**: 수신 계정의 `push_subscriptions`(웹) + `native_push_tokens`(iOS/Android) + `accounts.deactivated_at`.
4. **외부 요청**: 웹은 `web-push`(timeout 10s), 네이티브는 FCM v1(timeout 10s). OAuth 토큰은 매 실행 새로 발급.
5. **결과 처리**(`_shared/pushOutcome.ts`):
   - 대상 0건 -> done(nothing_to_send)
   - 하나라도 delivered -> done
   - 전부 stale/permanent -> done(permanent)
   - 일시 오류/설정 오류 + 30분 이내 -> **pushed_at 비움 = 다음 분 재시도**; 30분 초과 -> done(expired, 포기)
   - 설정 오류(시크릿 없음/OAuth 실패/인증 계열)는 HTTP 500 + 구조화 로그
6. **정리**: 만료 구독/토큰 삭제 -> `pushed_at` 일괄 기록. 기록 실패 시 500.
7. **탈퇴 계정**: 발송 직전 `deactivated_at` 검사로 발송 차단 + 토큰 자가 삭제.

### B. messages -> 알림톡 (send-alimtalk + `_shared/alimtalkDispatch.ts`)
claim(원자 UPDATE, 10분 lease) -> 애드온 확인 -> 이미 sent 로그인 수신자 제외 -> 수신자별 발송 -> 로그 -> 일시 실패 남으면 claim 해제(30분 창 내 재시도) 아니면 sent/failed 확정. 이 경로의 중복/타임아웃/재개는 기존 `tests/unit/alimtalkDispatch.test.ts`가 이미 검증한다(재구현하지 않음).

## 4. 클라이언트 토큰 수명주기

| 단계 | 코드 | 동작 |
|---|---|---|
| 등록(웹) | `lib/webPush.ts` | upsert onConflict `endpoint` |
| 등록(네이티브) | `lib/nativePush.ts` `enableNativePush` | 권한 확인 -> register() -> 토큰 이벤트 -> upsert onConflict `token`, 성공 시에만 로컬 플래그 |
| 자동 등록 | `SessionWatcher` -> `autoRegisterNativePushOnLogin` | in-flight 잠금, 이미 subscribed면 스킵 |
| 해제 | `logout()`(lib/mypage.ts) -> `disableNativePush` | 로컬 플래그 삭제 후 계정+플랫폼 전체 토큰 삭제 |
| 서버 정리 | send-web-push | UNREGISTERED/NOT_FOUND/404/410만 삭제 (#172로 INVALID_ARGUMENT는 삭제 안 함) |
| 탈퇴 | delete-account Edge | 토큰 전체 삭제 + 발송 측 이중 차단 |
| 계정 병합 | link_accounts_by_code | 토큰 account_id 이전 |

## 5. 기존 자동 발송 목록(중단 금지 대상)
cron 5개 모두 active: `dispatch-web-push`(매분), `dispatch-alimtalk`(매분), `dispatch-autocancel`(매분), `daily-notifications`(0 0 * * * UTC), `dispatch-center-billing`(0 1 * * * UTC). 이번 조사에서 어떤 job도 실행·수정·등록하지 않았다. 상세는 CRON_HEALTH_REPORT.md.

## 6. 조사 한계
- 운영 Edge Function 로그, FCM 콘솔, 실기기 수신은 접근 불가 -> NOT_MEASURED.
- 트리거/RPC의 라이브 정의는 조회하지 않았다(저장소 SQL 기준). 라이브와의 드리프트는 NOT_MEASURED.
