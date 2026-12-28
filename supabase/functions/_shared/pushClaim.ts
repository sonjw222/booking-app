// send-web-push 점유(claim) 오케스트레이션 — 순수 로직(Deno/네트워크 의존 없음, 클라이언트는 rpc 인터페이스만 사용).
// SQL: fix_push_notification_claim_20261228.sql (claim/complete/release RPC). 보장 수준은 at-least-once — exactly-once 아님.
import type { NotificationDecision } from "./pushOutcome.ts";

export type RpcResult<T> = PromiseLike<{ data: T | null; error: { message: string; code?: string } | null }>;
export interface RpcClient { rpc(fn: string, args: Record<string, unknown>): RpcResult<unknown>; }

export type ClaimedNotification = {
  id: string; recipient_account_id: string; kind: string; title: string; body: string | null;
  link: string | null; created_at: string; claim_token: string; push_attempts: number;
};

export type ClaimResult =
  | { mode: "claim"; token: string | null; rows: ClaimedNotification[] }
  | { mode: "legacy_required" }                       // RPC 미배포(스키마 선행 적용 전) — 호출부가 기존 방식으로 폴백
  | { mode: "error"; message: string };

export const CLAIM_DEFAULTS = { limit: 200, leaseSeconds: 300, maxAttempts: 5 };

// 함수 없음: PostgREST PGRST202, Postgres 42883.
export function isMissingRpc(err: { code?: string; message?: string } | null): boolean {
  return !!err && (err.code === "PGRST202" || err.code === "42883" || /could not find the function/i.test(err.message ?? ""));
}

export async function claimBatch(client: RpcClient, o: Partial<typeof CLAIM_DEFAULTS> = {}): Promise<ClaimResult> {
  const d = { ...CLAIM_DEFAULTS, ...o };
  const { data, error } = await client.rpc("claim_push_batch", {
    p_limit: d.limit, p_lease_seconds: d.leaseSeconds, p_max_attempts: d.maxAttempts,
  });
  if (isMissingRpc(error)) return { mode: "legacy_required" };
  if (error) return { mode: "error", message: error.message };
  const rows = ((data ?? []) as ClaimedNotification[]).slice().sort((a, b) => a.created_at.localeCompare(b.created_at));
  return { mode: "claim", token: rows[0]?.claim_token ?? null, rows };
}

export type WorkerReport = {
  claimed: number;
  completed: string[];       // DB 가 토큰 일치로 완료 기록한 id
  lostClaim: string[];       // 완료하려 했지만 토큰 불일치(다른 worker 가 재점유) — 무시됨. 이미 외부 발송은 끝난 상태일 수 있다.
  released: string[];
  deliverErrors: number;     // deliverOne 이 예외를 던진 건수(재시도로 처리)
  finalizeError: string | null; // complete/release RPC 실패 — 행은 lease 만료까지 점유 상태로 남고 이후 재발송될 수 있다(R4 잔여 위험)
  decisions: NotificationDecision[];
};

// 점유한 행을 하나씩 발송(deliverOne)하고 결과로 complete/release 한다. deliverOne 은 외부 발송 + stale 정리를 담당한다.
export async function runClaimedBatch(
  client: RpcClient,
  claimed: Extract<ClaimResult, { mode: "claim" }>,
  deliverOne: (n: ClaimedNotification) => Promise<NotificationDecision>,
): Promise<WorkerReport> {
  const rep: WorkerReport = { claimed: claimed.rows.length, completed: [], lostClaim: [], released: [], deliverErrors: 0, finalizeError: null, decisions: [] };
  if (!claimed.token) return rep;
  const doneIds: string[] = [], retryIds: string[] = [];
  for (const n of claimed.rows) {
    let decision: NotificationDecision;
    try { decision = await deliverOne(n); } catch { rep.deliverErrors++; decision = { done: false, reason: "retry" }; }
    rep.decisions.push(decision);
    (decision.done ? doneIds : retryIds).push(n.id);
  }
  if (doneIds.length > 0) {
    const { data, error } = await client.rpc("complete_push_batch", { p_ids: doneIds, p_claim_token: claimed.token });
    if (error) rep.finalizeError = error.message;
    else {
      rep.completed = (data ?? []) as string[];
      const ok = new Set(rep.completed);
      rep.lostClaim = doneIds.filter((id) => !ok.has(id));
    }
  }
  if (retryIds.length > 0) {
    const { data, error } = await client.rpc("release_push_batch", { p_ids: retryIds, p_claim_token: claimed.token, p_error: "retry" });
    if (error) rep.finalizeError = rep.finalizeError ?? error.message;
    else rep.released = (data ?? []) as string[];
  }
  return rep;
}
