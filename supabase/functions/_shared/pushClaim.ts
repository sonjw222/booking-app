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

// 배치 50 × 행당 최대 기기 수 × 5초 타임아웃이 lease 안에 끝난다는 보장이 없으므로: 작은 배치 + 행별 소유 재검증(lease 연장) + 처리 시간 예산.
export const CLAIM_DEFAULTS = { limit: 50, leaseSeconds: 120, maxAttempts: 5, maxPrepareFailures: 30, maxUnknownResults: 1 };
/** 새 행을 시작하지 않는 시점(ms). Edge 실행 한도보다 충분히 짧게. 남은 행은 카운터 변화 없이 해제(unstarted)한다. */
export const BATCH_BUDGET_MS = 90_000;

export type ClaimMode = "claim" | "legacy_allowed";
/** PUSH_CLAIM_MODE 가 정확히 "legacy_allowed" 일 때만 RPC 부재 시 구 방식으로 폴백한다. 그 외(미설정 포함)는 fail-closed. */
export function resolveClaimMode(v: string | undefined | null): ClaimMode { return v === "legacy_allowed" ? "legacy_allowed" : "claim"; }

// 함수 없음: PostgREST PGRST202, Postgres 42883.
export function isMissingRpc(err: { code?: string; message?: string } | null): boolean {
  return !!err && (err.code === "PGRST202" || err.code === "42883" || /could not find the function/i.test(err.message ?? ""));
}

export async function claimBatch(client: RpcClient, o: Partial<typeof CLAIM_DEFAULTS> = {}): Promise<ClaimResult> {
  const d = { ...CLAIM_DEFAULTS, ...o };
  const { data, error } = await client.rpc("claim_push_batch", {
    p_limit: d.limit, p_lease_seconds: d.leaseSeconds, p_max_attempts: d.maxAttempts,
    p_max_prepare_failures: d.maxPrepareFailures, p_max_unknown_results: d.maxUnknownResults,
  });
  if (isMissingRpc(error)) return { mode: "legacy_required" };
  if (error) return { mode: "error", message: error.message };
  const rows = ((data ?? []) as ClaimedNotification[]).slice().sort((a, b) => a.created_at.localeCompare(b.created_at));
  return { mode: "claim", token: rows[0]?.claim_token ?? null, rows };
}

export type WorkerReport = {
  claimed: number;
  attempted: number;         // begin_push_attempt 가 true 를 돌려줘 실제 발송을 시작한 행
  completed: string[];       // DB 가 토큰 일치로 종료 기록한 id
  lostClaim: string[];       // 소유를 잃어 발송하지 않았거나(begin=false) 완료 기록이 무시된 id — 발송 후 완료 무시는 중복 가능
  sentButNotRecorded: string[]; // 외부 발송은 했는데 완료 기록이 실패/무시됨(결과 불명 → 재점유 시 중복 가능)
  released: string[];
  unstarted: string[];       // 처리 시간 예산 초과/소유 상실로 발송하지 않고 해제한 id
  deliverErrors: number;
  finalizeError: string | null;
  decisions: NotificationDecision[];
};

const OUTCOME_OF: Record<NotificationDecision["reason"], string | null> = {
  delivered: "delivered", nothing_to_send: "nothing_to_send", permanent: "permanent", expired: "expired", retry: null,
};

// 행마다 ① begin_push_attempt(소유 재검증+lease 연장+시도 +1) ② 발송 ③ 즉시 완료/해제 를 수행한다.
// 소유를 잃은 행(begin=false)은 절대 발송하지 않는다. 예산(budgetMs)이 지나면 남은 행은 발송하지 않고 unstarted 로 해제한다.
export async function runClaimedBatch(
  client: RpcClient,
  claimed: Extract<ClaimResult, { mode: "claim" }>,
  deliverOne: (n: ClaimedNotification) => Promise<NotificationDecision>,
  o: { leaseSeconds?: number; budgetMs?: number; now?: () => number } = {},
): Promise<WorkerReport> {
  const lease = o.leaseSeconds ?? CLAIM_DEFAULTS.leaseSeconds, budget = o.budgetMs ?? BATCH_BUDGET_MS, now = o.now ?? Date.now;
  const rep: WorkerReport = { claimed: claimed.rows.length, attempted: 0, completed: [], lostClaim: [], sentButNotRecorded: [], released: [], unstarted: [], deliverErrors: 0, finalizeError: null, decisions: [] };
  if (!claimed.token) return rep;
  const token = claimed.token, t0 = now();
  const note = (e: string | null) => { if (e && !rep.finalizeError) rep.finalizeError = e; };
  const release = async (ids: string[], kind: "unstarted" | "retry", err: string) => {
    const { data, error } = await client.rpc("release_push_batch", { p_ids: ids, p_claim_token: token, p_error: err, p_kind: kind });
    if (error) note(error.message); else return (data ?? []) as string[];
    return [] as string[];
  };
  for (let i = 0; i < claimed.rows.length; i++) {
    const n = claimed.rows[i];
    if (now() - t0 > budget) {                       // 예산 초과: 나머지는 발송하지 않고 반환
      const rest = claimed.rows.slice(i).map((r) => r.id);
      rep.unstarted.push(...await release(rest, "unstarted", "budget_exceeded"));
      break;
    }
    const b = await client.rpc("begin_push_attempt", { p_id: n.id, p_claim_token: token, p_lease_seconds: lease });
    if (b.error) { note(b.error.message); rep.unstarted.push(n.id); continue; }   // 소유 확인 불가 → 발송하지 않는다(fail-closed)
    if (b.data !== true) { rep.lostClaim.push(n.id); continue; }                   // 다른 worker 가 가져감/이미 종료 → 발송 금지
    rep.attempted++;
    let decision: NotificationDecision;
    try { decision = await deliverOne(n); } catch { rep.deliverErrors++; decision = { done: false, reason: "retry" }; }
    rep.decisions.push(decision);
    const outcome = OUTCOME_OF[decision.reason];
    if (decision.done && outcome) {
      const { data, error } = await client.rpc("complete_push_batch", { p_ids: [n.id], p_claim_token: token, p_outcome: outcome });
      if (error) { note(error.message); rep.sentButNotRecorded.push(n.id); }
      else if (((data ?? []) as string[]).includes(n.id)) rep.completed.push(n.id);
      else { rep.lostClaim.push(n.id); rep.sentButNotRecorded.push(n.id); }
    } else {
      rep.released.push(...await release([n.id], "retry", "retry"));
    }
  }
  return rep;
}
