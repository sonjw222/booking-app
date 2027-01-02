// Supabase Edge Function: 웹 푸시 + 네이티브(FCM) 푸시 발송 (P1-3 일부 + Capacitor 배치)
//
// add_web_push.sql이 등록한 pg_cron 작업("dispatch-web-push")이 1분마다 이 함수를
// 호출한다(요청 본문 없음, service_role 키로 인증). 이 함수는:
//   1) notifications 테이블에서 아직 발송하지 않은 행(pushed_at is null)을 찾고
//   2) 각 수신자(recipient_account_id)의 push_subscriptions(웹, VAPID)과
//      native_push_tokens(iOS/Android 네이티브 앱, FCM)를 모두 조회해
//   3a) 웹은 VAPID로 서명한 Web Push 메시지를 브라우저 푸시 서비스로 보내고
//   3b) 네이티브는 FCM HTTP v1 API로 보낸다(add_native_push_tokens.sql 참고 — iOS
//       WKWebView는 VAPID 웹푸시 구독 자체를 지원하지 않아 네이티브 앱엔 이 경로가 필수)
//   4) 만료/무효 구독·토큰(404/410, FCM UNREGISTERED 등)은 해당 행을 지운다
//   5) 알림별로 결과를 판정해(_shared/pushOutcome.ts) "끝난 것"만 pushed_at을 채운다(2026-10-08):
//      하나라도 전달됨 / 전부 되살릴 수 없는 실패(만료 토큰 등) / 보낼 대상 없음 → pushed_at 기록.
//      일시 실패(5xx/429/네트워크)나 FCM 설정·토큰 발급 실패로 아무 기기에도 못 보냈으면 pushed_at을
//      비워 다음 분에 재시도(알림 생성 후 30분까지, 이후 포기). 설정 누락은 응답 500 + 구조화 로그로 드러낸다.
//
// 2026-09-10 Privacy Emergency Fix Batch (P1-3, 이중 차단): supabase/functions/delete-account가
// 토큰을 지우는 것과 별개로, 이 함수도 발송 직전에 accounts.deactivated_at을 확인해
// 탈퇴/익명화된 계정이면 토큰이 실수로 남아 있어도 보내지 않는다 — 그리고 그 자리에서
// 남은 토큰/구독을 같이 정리한다(자가치유). 같은 배치에서 native_push_tokens 테이블이
// 아직 운영 DB에 없는 경우(add_native_push_tokens.sql 미적용)도 방어해, 그 테이블이
// 생기기 전까지는 웹 푸시가 통째로 500을 내지 않고 계속 동작하게 했다.
//
// 이미 로그인/화면을 보고 있는 사용자에게는 실시간 팝업(NotificationToaster, Realtime
// 구독)이 따로 동작하므로, 이 푸시는 "앱을 안 보고 있을 때"를 위한 보완 채널이다.
//
// 필요한 환경변수(add_web_push.sql 상단 안내 참고, `supabase secrets set`으로 등록):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY — Edge Function에 기본 주입되거나 프로젝트 설정에서 확인
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY     — `npx web-push generate-vapid-keys`로 생성
//   VAPID_SUBJECT                            — 예: mailto:admin@example.com (푸시 서비스가 발신자
//                                               확인용으로 요구, 실제 발송에는 영향 없음)
//   FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY — Firebase 콘솔의 서비스
//                                               계정 키(JSON 파일의 project_id/client_email/
//                                               private_key 3개 필드). private_key는 개행이
//                                               포함된 문자열이라 `supabase secrets set`에 그대로
//                                               붙여넣기. ⚠ 2026-09-10: 이전에는 이 파일이
//                                               FCM_PROJECT_ID 등으로 읽고 있었는데 실제
//                                               등록된 시크릿 이름은 FIREBASE_*였다 — 이름이
//                                               맞지 않아 fcmConfigured가 항상 false였고
//                                               네이티브 푸시가 조용히 발송되지 않던 버그였음
//                                               (수정됨, docs/CHANGELOG.md 참고).
//
// 테스트 발송(운영 알림 큐를 건드리지 않고 특정 토큰 1개로만 발송 확인):
//   POST 본문에 { "testToken": "<FCM 토큰>", "title": "...", "body": "...", "data": {...},
//   "platform": "ios"|"android" }를 담아 호출하면 notifications 큐 스윕을 건너뛰고 그 토큰
//   하나에만 즉시 보낸다. platform 생략 시 기존 동작(iOS/알림 메시지 형식)과 동일하게
//   "ios"로 간주 — Android data-only 경로를 테스트하려면 반드시 "android"를 명시해야 한다.
//   cron이 호출할 때는 본문이 항상 '{}'라 testToken 필드가 없으므로 일반 발송 경로와 절대
//   겹치지 않는다. service_role 키로만 호출 가능(verify_jwt=true).
// 배포: `supabase functions deploy send-web-push`

import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { SignJWT, importPKCS8 } from "npm:jose@5.9.6";
import { claimBatch, resolveClaimMode, runClaimedBatch, type ClaimedNotification } from "../_shared/pushClaim.ts";
import {
  classifyFcmError, classifyWebPushError, decideNotificationOutcome, summarizeBatch,
  type DeliveryResult, type NotificationDecision,
} from "../_shared/pushOutcome.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY")!;
const VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY")!;
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@example.com";
const FCM_PROJECT_ID = Deno.env.get("FIREBASE_PROJECT_ID") ?? "";
const FCM_CLIENT_EMAIL = Deno.env.get("FIREBASE_CLIENT_EMAIL") ?? "";
const FCM_PRIVATE_KEY = Deno.env.get("FIREBASE_PRIVATE_KEY") ?? "";

const BATCH_SIZE = 200;
const FETCH_TIMEOUT_MS = 10_000;   // 외부 호출(FCM/OAuth)이 멈춰 함수가 끝나지 않는 것을 방지
const FCM_TOKEN_SCOPE = "https://www.googleapis.com/auth/firebase.messaging";

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// FCM_* 시크릿이 아직 등록 안 됐으면(Firebase 미연동 상태) 네이티브 발송을 조용히
// 건너뛴다 — 웹푸시는 그대로 동작해야 하므로 이 함수 전체를 실패시키지 않는다.
const fcmConfigured = !!(FCM_PROJECT_ID && FCM_CLIENT_EMAIL && FCM_PRIVATE_KEY);

// FCM HTTP v1은 서비스 계정 JWT를 access token으로 교환해야 한다(OAuth2 Server-to-Server
// 흐름) — firebase-admin SDK는 Deno Edge 런타임 호환이 불안정해 jose로 직접 서명한다.
// 매 실행(1분 주기)마다 새로 발급 — access token은 1시간 유효하지만 재사용 캐싱은
// 이 함수의 짧은 실행 수명을 고려해 생략(단순함 우선, 트래픽이 커지면 재검토).
async function getFcmAccessToken(): Promise<string | null> {
  if (!fcmConfigured) return null;
  try {
    const privateKey = await importPKCS8(FCM_PRIVATE_KEY.replace(/\\n/g, "\n"), "RS256");
    const now = Math.floor(Date.now() / 1000);
    const jwt = await new SignJWT({
      scope: FCM_TOKEN_SCOPE,
      aud: "https://oauth2.googleapis.com/token",
    })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuer(FCM_CLIENT_EMAIL)
      .setIssuedAt(now)
      .setExpirationTime(now + 3600)
      .sign(privateKey);

    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: jwt,
      }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.access_token ?? null;
  } catch {
    return null;
  }
}

// FCM 응답 분류(UNREGISTERED/NOT_FOUND → 만료 토큰 삭제, INVALID_ARGUMENT → permanent(토큰 유지), 인증 오류 → 설정 오류, 그 외 → 일시 오류)는 _shared/pushOutcome.ts.

async function sendFcm(accessToken: string, token: string, platform: string, payload: {
  title: string; body: string; link: string; data?: Record<string, string>;
}): Promise<DeliveryResult> {
  // data는 FCM 요구사항상 문자열 값만 허용 — link를 항상 포함하고(기존 알림 탭 이동
  // 규칙과 동일한 키), 호출부가 추가로 넘긴 값이 있으면 합친다(link는 덮어쓰지 않음).
  const data: Record<string, string> = { ...(payload.data ?? {}), link: payload.link };

  // Android 알림 아이콘 실기기 QA(2026-09-21) — "notification" 키가 있는 메시지는 앱이
  // background/terminated일 때 Android FCM SDK가 자체적으로(OS 레벨, 코드로 못 막음)
  // 알림을 자동 표시해버려 android/app/.../MwhabitMessagingService.java의
  // onMessageReceived가 아예 호출되지 않는다 — 그러면 컬러 앱 아이콘(large icon)을 넣을
  // 방법이 없다. 그래서 Android만 완전 data-only로 보내 항상 onMessageReceived가 호출되게
  // 하고, title/body도 data 안에 넣는다. iOS는 절대 건드리지 않는다 — APNs가 알림을
  // 자체적으로 잘 띄우고 있고(별도 아이콘 이슈 없음), notification 키를 빼면 iOS 알림
  // 자체가 안 뜨는 회귀 위험이 있다.
  const message: Record<string, unknown> = { token, data };
  if (platform === "android") {
    data.title = payload.title;
    data.body = payload.body;
  } else {
    message.notification = { title: payload.title, body: payload.body };
  }

  let res: Response;
  try {
    res = await fetch(
      `https://fcm.googleapis.com/v1/projects/${FCM_PROJECT_ID}/messages:send`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ message }),
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      },
    );
  } catch {
    // 네트워크/타임아웃 — 배치 전체를 죽이지 않고 이 토큰만 일시 실패로 처리한다(재시도 대상).
    return { kind: "transient", error: "network" };
  }
  if (res.ok) return { kind: "delivered" };
  const errBody = await res.json().catch(() => ({}));
  const status = errBody?.error?.status;
  return classifyFcmError(typeof status === "string" ? status : undefined, res.status);
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "POST만 지원합니다" }, 405);

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  // 테스트 발송 경로 — 본문에 testToken이 있으면 notifications 큐를 건드리지 않고 그
  // 토큰 하나에만 즉시 보낸다. cron이 매분 호출하는 본문은 항상 '{}'라 이 필드가 없으므로
  // 일반 "미발송 알림 전체 스윕" 경로와 절대 겹치지 않는다(별도 함수를 새로 만들지 않고
  // 이 함수 안에 격리된 분기로 둔 이유). service_role 키가 없으면 이 함수 자체를 호출할
  // 수 없다(verify_jwt=true)는 점이 "누구나 접근 가능한 전체 발송"과의 유일한 차이가
  // 아니라 최소한의 안전장치 — 실제 광범위 발송(대상 지정 없이 전체 계정)은 이 경로로는
  // 절대 도달 불가능하고 testToken을 명시해야만 동작한다.
  let body: Record<string, unknown> = {};
  try {
    const text = await req.text();
    if (text) body = JSON.parse(text);
  } catch {
    return json({ error: "본문이 올바른 JSON이 아닙니다" }, 400);
  }

  if (typeof body.testToken === "string" && body.testToken.length > 0) {
    if (!fcmConfigured) {
      return json({ error: "FIREBASE_PROJECT_ID/FIREBASE_CLIENT_EMAIL/FIREBASE_PRIVATE_KEY 시크릿이 등록되지 않았습니다" }, 500);
    }
    const accessToken = await getFcmAccessToken();
    if (!accessToken) {
      return json({ error: "FCM access token 발급에 실패했습니다(서비스 계정 자격 증명을 확인하세요)" }, 500);
    }
    const title = typeof body.title === "string" ? body.title : "테스트 알림";
    const bodyText = typeof body.body === "string" ? body.body : "FCM 테스트 발송입니다";
    const link = typeof body.link === "string" ? body.link : "/notifications";
    const extraData =
      body.data && typeof body.data === "object" && !Array.isArray(body.data)
        ? Object.fromEntries(
            Object.entries(body.data as Record<string, unknown>).map(([k, v]) => [k, String(v)]),
          )
        : undefined;
    const platform = body.platform === "android" ? "android" : "ios";
    const result = await sendFcm(accessToken, body.testToken, platform, {
      title,
      body: bodyText,
      link,
      data: extraData,
    });
    return json({ testSend: true, ok: result.kind === "delivered", result: result.kind, stale: result.kind === "stale" });
  }

  // 원자적 점유: claim_push_batch RPC(FOR UPDATE SKIP LOCKED + lease)로 행을 선점한 뒤에만 발송한다. 보장 수준은 at-least-once(exactly-once 아님).
  // RPC 가 없을 때: 기본은 fail-closed(503, 발송 안 함 — 알림은 큐에 남아 지연될 뿐 중복/유실되지 않는다).
  // 적용 전환 구간에서만 PUSH_CLAIM_MODE=legacy_allowed 를 명시적으로 켜 구 방식으로 폴백할 수 있다(로그에 매번 경고).
  const claimMode = resolveClaimMode(Deno.env.get("PUSH_CLAIM_MODE"));
  const claimed = await claimBatch(admin as never);
  if (claimed.mode === "error") return json({ error: claimed.message }, 500);
  if (claimed.mode === "legacy_required" && claimMode !== "legacy_allowed") {
    console.error("[send-web-push]", JSON.stringify({ event: "claim_rpc_missing_fail_closed" }));
    return json({ error: "claim RPC 가 없어 발송을 중단했어요(스키마 적용 순서 확인)" }, 503);
  }
  let pending: Pick<ClaimedNotification, "id" | "recipient_account_id" | "kind" | "title" | "body" | "link" | "created_at">[];
  if (claimed.mode === "claim") {
    pending = claimed.rows;
  } else {
    console.warn("[send-web-push]", JSON.stringify({ event: "claim_rpc_missing_legacy_mode" }));
    const { data, error: pendingErr } = await admin
      .from("notifications")
      .select("id, recipient_account_id, kind, title, body, link, created_at")
      .is("pushed_at", null)
      .order("created_at", { ascending: true })
      .limit(BATCH_SIZE);
    if (pendingErr) return json({ error: pendingErr.message }, 500);
    pending = data ?? [];
  }
  if (pending.length === 0) return json({ processed: 0, sent: 0 });

  // 수신자 조회 등 사전 단계가 실패하면 점유한 행을 바로 풀어 다음 분에 재시도한다(풀지 않으면 lease 만료까지 대기).
  const abortBatch = async (message: string): Promise<Response> => {
    if (claimed.mode === "claim" && claimed.token) {
      await admin.rpc("release_push_batch", { p_ids: pending.map((n) => n.id), p_claim_token: claimed.token, p_error: "prepare_failed", p_kind: "prepare_failed" });
    }
    return json({ error: message }, 500);
  };

  const accountIds = [...new Set(pending.map((n) => n.recipient_account_id))];
  const { data: subs, error: subsErr } = await admin
    .from("push_subscriptions")
    .select("id, account_id, endpoint, p256dh, auth")
    .in("account_id", accountIds);

  if (subsErr) return await abortBatch(subsErr.message);

  // native_push_tokens는 add_native_push_tokens.sql이 아직 이 프로젝트 운영 DB에 적용되지
  // 않았으면 존재하지 않는다(2026-09-10 확인) — "42P01 relation does not exist"만 빈
  // 목록으로 취급해 웹푸시는 계속 정상 동작하게 하고, 그 외 실패는 그대로 알린다.
  const nativeQuery = await admin
    .from("native_push_tokens")
    .select("id, account_id, token, platform")
    .in("account_id", accountIds);
  if (nativeQuery.error && (nativeQuery.error as { code?: string }).code !== "42P01") {
    return await abortBatch(nativeQuery.error.message);
  }
  const nativeTokens = nativeQuery.error ? [] : nativeQuery.data;

  // P1-3 (이중 차단): 탈퇴/익명화된 계정(accounts.deactivated_at is not null)은 토큰이
  // 실수로 남아 있어도 절대 발송하지 않는다 — delete-account의 토큰 삭제만 믿지 않고
  // 발송 측에서도 독립적으로 걸러낸다. 발견되면 남아있는 토큰/구독도 이 자리에서 같이
  // 정리한다(자가치유 — 아래 staleSubscriptionIds/staleNativeTokenIds가 실제 DELETE함).
  const { data: accountRows, error: accountsErr } = await admin
    .from("accounts")
    .select("id, deactivated_at")
    .in("id", accountIds);
  if (accountsErr) return await abortBatch(accountsErr.message);
  const deactivatedAccountIds = new Set(
    (accountRows ?? []).filter((a) => a.deactivated_at !== null).map((a) => a.id),
  );

  const subsByAccount = new Map<string, typeof subs>();
  for (const s of subs ?? []) {
    const list = subsByAccount.get(s.account_id) ?? [];
    list.push(s);
    subsByAccount.set(s.account_id, list);
  }

  const nativeByAccount = new Map<string, typeof nativeTokens>();
  for (const t of nativeTokens ?? []) {
    const list = nativeByAccount.get(t.account_id) ?? [];
    list.push(t);
    nativeByAccount.set(t.account_id, list);
  }

  // FCM 시크릿 미등록이면 fcmConfigured=false, access token 발급 실패면 fcmAccessToken=null — 어느 쪽이든 "발송했다"고
  // 기록하지 않는다: 네이티브 대상이 있는 알림은 아래에서 unavailable 결과로 모이고(재시도 대상) 응답/로그에 설정 오류로 드러난다.
  const fcmAccessToken = await getFcmAccessToken();
  const nowMs = Date.now();

  let sent = 0;
  const staleSubscriptionIds = new Set<string>();
  const staleNativeTokenIds = new Set<string>();
  const decisions: NotificationDecision[] = [];
  const completedIds: string[] = [];
  const configErrors = new Set<string>();

  const deliverOne = async (n: (typeof pending)[number]): Promise<NotificationDecision> => {
    // 탈퇴/익명화된 계정이면 남아있는 토큰이 있어도 이번 배치에서 전부 지우고 발송은
    // 건너뛴다(P1-3) — 보낼 대상이 없는 것과 같으므로 완료 처리해 무한 재시도되지 않게 한다.
    if (deactivatedAccountIds.has(n.recipient_account_id)) {
      for (const s of subsByAccount.get(n.recipient_account_id) ?? []) staleSubscriptionIds.add(s.id);
      for (const t of nativeByAccount.get(n.recipient_account_id) ?? []) staleNativeTokenIds.add(t.id);
      return { done: true, reason: "nothing_to_send" };
    }

    const targets = subsByAccount.get(n.recipient_account_id) ?? [];
    const nativeTargets = nativeByAccount.get(n.recipient_account_id) ?? [];
    const link = n.link ?? "/notifications";
    const payload = JSON.stringify({
      title: n.title,
      body: n.body ?? "",
      link,
      kind: n.kind,
    });
    const results: DeliveryResult[] = [];

    // 기기별 발송을 병렬로: 한 알림의 처리 시간이 (기기 수 × 10s) 가 아니라 ≈ 10s 로 제한되어 행 lease(120s)를 넘길 수 없다
    // (순차였을 때는 응답 없는 기기가 12개 이상이면 lease 가 끝나 다른 worker 가 같은 행을 재점유하고 중복 발송할 수 있었다).
    const webResults = await Promise.all(targets.map(async (s): Promise<DeliveryResult> => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          { timeout: FETCH_TIMEOUT_MS },
        );
        sent++;
        return { kind: "delivered" };
      } catch (err) {
        const r = classifyWebPushError((err as { statusCode?: number })?.statusCode);
        if (r.kind === "stale") staleSubscriptionIds.add(s.id);
        return r;
      }
    }));
    results.push(...webResults);

    if (nativeTargets.length > 0) {
      if (!fcmConfigured) {
        configErrors.add("fcm_not_configured");
        for (let i = 0; i < nativeTargets.length; i++) results.push({ kind: "unavailable", reason: "fcm_not_configured" });
      } else if (!fcmAccessToken) {
        configErrors.add("fcm_token_unavailable");
        for (let i = 0; i < nativeTargets.length; i++) results.push({ kind: "unavailable", reason: "fcm_token_unavailable" });
      } else {
        const nativeResults = await Promise.all(nativeTargets.map(async (t) => {
          const r = await sendFcm(fcmAccessToken, t.token, t.platform, {
            title: n.title,
            body: n.body ?? "",
            link,
          });
          if (r.kind === "delivered") sent++;
          else if (r.kind === "stale") staleNativeTokenIds.add(t.id);
          else if (r.kind === "unavailable") configErrors.add(r.reason);
          return r;
        }));
        results.push(...nativeResults);
      }
    }

    return decideNotificationOutcome(results, nowMs - Date.parse(n.created_at));
  };

  let claimFinalizeError: string | null = null;
  if (claimed.mode === "claim") {
    const report = await runClaimedBatch(admin as never, claimed, deliverOne);
    decisions.push(...report.decisions);
    claimFinalizeError = report.finalizeError;
    if (report.lostClaim.length > 0 || report.unstarted.length > 0 || report.sentButNotRecorded.length > 0) {
      console.warn("[send-web-push]", JSON.stringify({ event: "claim_issue", lost: report.lostClaim.length, unstarted: report.unstarted.length, sentNotRecorded: report.sentButNotRecorded.length }));
    }
  } else {
    for (const n of pending) {
      const decision = await deliverOne(n);
      decisions.push(decision);
      if (decision.done) completedIds.push(n.id);
    }
  }

  if (staleSubscriptionIds.size > 0) {
    await admin.from("push_subscriptions").delete().in("id", [...staleSubscriptionIds]);
  }
  if (staleNativeTokenIds.size > 0) {
    await admin.from("native_push_tokens").delete().in("id", [...staleNativeTokenIds]);
  }

  // 점유 모드: complete/release RPC 실패 시 행은 lease 만료(기본 5분)까지 점유 상태로 남고 이후 재점유돼 재발송될 수 있다(R4 잔여 위험, at-least-once).
  if (claimFinalizeError) {
    console.error("[send-web-push]", JSON.stringify({ event: "claim_finalize_failed" }));
    return json({ error: "점유 완료 기록에 실패했어요" }, 500);
  }
  // 폴백 모드: 끝난 알림만 pushed_at을 채운다 — 재시도 대상은 비워 둬 다음 분 cron이 다시 집는다.
  if (completedIds.length > 0) {
    const { error: markErr } = await admin
      .from("notifications")
      .update({ pushed_at: new Date().toISOString() })
      .in("id", completedIds);
    if (markErr) {
      console.error("[send-web-push]", JSON.stringify({ event: "mark_pushed_failed", completed: completedIds.length, code: (markErr as { code?: string }).code ?? null }));
      return json({ error: "pushed_at 기록에 실패했어요", completed: completedIds.length }, 500);
    }
  }

  const summary = summarizeBatch(decisions, configErrors);
  // 운영자가 Supabase Edge Function 로그에서 바로 찾을 수 있는 구조화 로그(알림/계정/토큰 값 없이 건수만).
  if (summary.configErrors.length > 0 || summary.retryScheduled > 0 || summary.byReason.expired > 0) {
    console.error("[send-web-push]", JSON.stringify({ event: summary.configErrors.length > 0 ? "config_error" : "delivery_issue", ...summary, sent }));
  }

  return json(
    {
      processed: summary.processed,
      sent,
      completed: summary.completed,
      retryScheduled: summary.retryScheduled,
      expired: summary.byReason.expired,
      configErrors: summary.configErrors,
      staleRemoved: staleSubscriptionIds.size,
      staleNativeTokensRemoved: staleNativeTokenIds.size,
    },
    // 설정 누락(FCM 시크릿 없음/토큰 발급 실패/인증 오류)은 정상 200으로 숨기지 않는다 — cron의 net._http_response에서 바로 보인다.
    summary.configErrors.length > 0 ? 500 : 200,
  );
});
