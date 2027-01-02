# Edge Function / API 라우트의 raw 오류 응답 — 별도 후보 (2027-01-02, 코드 미변경)

#339 는 앱 쪽 로그·`toUserMessage` 경로의 마스킹을 다룬다. 아래는 **응답 본문에 DB/내부 오류 메시지가 그대로 실리는 위치**이며, Edge Function 수정은 운영 Edge 배포가 필요하므로 이번 승인 범위에서 고치지 않고 후보로만 기록한다.

| 위치 | 응답 |
|---|---|
| `supabase/functions/delete-account/index.ts` 188, 192, 206, 221, 227 | `…: ${nativeResult|webPushResult|accErr|profErr|delErr .message}` (사용자에게 노출될 수 있음) |
| `supabase/functions/send-web-push/index.ts` 225, 234, 256 | `{ error: <pgError>.message }` (cron/서비스 호출이라 사용자 노출 가능성은 낮음) |
| `supabase/functions/dispatch-autocancel/index.ts` 29 | `{ error: error.message }` |
| `supabase/functions/send-phone-otp/index.ts` 112, 149 | `{ error: <pgError>.message }` (미로그인/가입 전 사용자가 호출 가능 → 우선순위 높음) |
| `supabase/functions/send-alimtalk/index.ts` 116, `_shared/alimtalkAuthz.ts` 57 | 권한 메시지(내부 상세 없음 — 낮음) |
| `app/api/payments/{confirm,refund,cancel}` | "결제 서버 설정이 없어요(TOSS_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY)" — **환경변수 이름 노출**(값 아님) |

권장 처리(승인 후): 응답은 일반 문구 + 내부 상세는 `redactErrorForLog` 로 서버 로그에만. 클라이언트가 응답 문구를 분기에 쓰는지(`toUserMessage`의 메시지 매칭) 먼저 확인해 오류 판정이 바뀌지 않게 한다. 배포 순서: 코드 머지 → Edge 배포는 별도 승인.
