import { supabase } from "./supabaseClient";
import { edgeFunctionErrorMessage } from "./edgeFunctions";
import { signOutVerified } from "./signOutVerified";
import { isStorageError } from "./authStorageError";

// 계정 탈퇴 — supabase/functions/delete-account 참고.
// 개인정보 익명화 + auth.users 삭제(재가입 허용)는 그 Edge Function(service_role) 쪽에서 하고, 여기서는 호출 + 로컬 세션 정리만 담당한다.
// auth.users 가 삭제돼도 이미 발급된 access token 은 만료 전까지 이론상 유효할 수 있어(짧은 수명, stateless 검증) 이 기기의 세션을 확실히 지운다.
//
// 결과를 세 가지로 구분한다(탈퇴 성공 후 로컬 정리 실패를 "탈퇴 실패"로 오인해 탈퇴를 다시 요청하지 않도록):
//   - deleted + localCleared    : 탈퇴 완료, 이 기기 세션도 정리됨
//   - deleted + !localCleared   : 탈퇴는 완료, 이 기기 세션 정리만 실패 → 로그아웃 확인만 재시도(탈퇴 요청 반복 금지)
//   - throw AccountDeletionError: state 로 구분 — failed(서버가 거절, 미처리) / retryable(500 등: 계정·프로필 익명화 후 중단됐을 수 있어 부분 처리 가능, 재시도는 멱등) / unknown(응답 유실·네트워크: 서버가 처리했는지 알 수 없음)
// 성공은 서버가 `{ ok: true }` 를 돌려준 경우에만 인정한다(delete-account 계약). 오류 뒤에는 서버에 직접 물어(auth.getUser) 사용자가 실제로 사라졌는지 확인하며, 로컬 상태·로그인 실패만으로 탈퇴 완료를 확정하지 않는다.

export const WITHDRAW_RETRYABLE_MESSAGE = "탈퇴 처리가 중간에 멈췄어요. 일부 정보가 이미 정리됐을 수 있지만 같은 버튼으로 다시 시도하면 이어서 처리돼요.";
export const WITHDRAW_UNKNOWN_MESSAGE = "탈퇴가 처리됐는지 확인하지 못했어요. 네트워크를 확인한 뒤 '상태 확인'을 눌러 주세요. 확인이 끝나기 전에는 탈퇴를 다시 요청하지 않아요.";
export const WITHDRAW_STATUS_UNCLEAR_MESSAGE = "아직 탈퇴 여부를 확인할 수 없어요. 잠시 후 '상태 확인'을 다시 눌러 주세요.";
export const WITHDRAW_STILL_ACTIVE_MESSAGE = "확인 결과 아직 탈퇴가 완료되지 않았어요. 탈퇴하기를 다시 눌러 주세요.";
export const WITHDRAW_ACCOUNT_CHANGED_MESSAGE = "탈퇴를 요청한 계정과 지금 로그인된 계정이 달라 탈퇴 결과를 확인할 수 없어요. 탈퇴를 요청했던 계정으로 다시 로그인해 확인해 주세요. 지금 계정은 로그아웃하거나 탈퇴하지 않았어요.";
export const WITHDRAW_LOCAL_CLEAR_FAILED_MESSAGE = "탈퇴는 완료됐지만 이 기기의 로그인 정보를 정리하지 못했어요. 아래 버튼으로 다시 시도하거나, 브라우저의 저장소 설정을 확인하고 앱을 다시 시작해 주세요. 탈퇴를 다시 요청할 필요는 없어요.";

export type DeletionErrorState = "failed" | "retryable" | "unknown";

export class AccountDeletionError extends Error {
  constructor(message: string, readonly state: DeletionErrorState, readonly uid: string | null = null) {
    super(message);
    this.name = "AccountDeletionError";
  }
}

export type DeletionOutcome = { deleted: true; uid: string; localCleared: boolean; otherAccountActive?: boolean };
// changed: 지금 이 기기에 로그인된 계정이 탈퇴를 요청한 계정과 다르다(계정 전환·다른 탭 로그인·세션 소멸) — 그 계정의 세션을 정리하거나 탈퇴 여부를 판단하지 않는다.
export type AccountStatus = "exists" | "gone" | "unknown" | "changed";

// ── 결과 불명 표식: 새로고침·재시작·다른 탭에서도 "상태 확인 전 탈퇴 재요청 금지"를 유지한다. 서버 결과를 대신하지 않는다(재요청 잠금용일 뿐, 해제는 서버 확인으로만).
const PENDING_KEY = "mwhabit.pendingWithdrawal";
const PENDING_TTL_MS = 24 * 3600 * 1000;
export function readPendingWithdrawal(): string | null {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { uid?: string; at?: number };
    if (!v.uid || typeof v.at !== "number" || Date.now() - v.at > PENDING_TTL_MS) return null;
    return v.uid;
  } catch { return null; }
}
function setPendingWithdrawal(uid: string): void { try { localStorage.setItem(PENDING_KEY, JSON.stringify({ uid, at: Date.now() })); } catch { /* 저장소 실패 — 같은 화면 안의 잠금(state)만 유지 */ } }
export function clearPendingWithdrawal(): void { try { localStorage.removeItem(PENDING_KEY); } catch { /* 무시 */ } }

async function currentUserId(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();   // 로컬 저장소 읽기
    return data.session?.user?.id ?? null;
  } catch { return null; }
}

// 서버에 직접 확인(JWT 서명·사용자 존재를 서버가 검증). 탈퇴를 요청한 "그 계정"(expectedUid)에 대해서만 판단한다.
// - 로컬 세션이 다른 계정이거나 사라졌으면 changed(판단 불가), getUser 가 다른 id 를 돌려줘도 changed.
// - 사용자 부재가 분명한 응답(user_not_found)이고 확인 전후 로컬 세션이 같은 계정일 때만 gone. 만료·네트워크·기타 401 은 unknown(로그인 실패를 탈퇴 완료로 단정하지 않음).
export async function checkAccountStatus(expectedUid: string): Promise<AccountStatus> {
  try {
    if ((await currentUserId()) !== expectedUid) return "changed";
    const { data, error } = await supabase.auth.getUser();
    if (!error && data?.user) return data.user.id === expectedUid ? "exists" : "changed";
    const e = error as { code?: string; message?: string } | null;
    const msg = (e?.message ?? "").toLowerCase();
    const notFound = e?.code === "user_not_found" || msg.includes("user from sub claim in jwt does not exist");
    if (!notFound) return "unknown";
    return (await currentUserId()) === expectedUid ? "gone" : "changed";
  } catch {
    return "unknown";
  }
}

function httpStatus(error: unknown): number | null {
  const st = (error as { context?: { status?: number } } | null)?.context?.status;
  return typeof st === "number" ? st : null;
}

export async function deactivateCurrentAccount(): Promise<DeletionOutcome> {
  const uid = await currentUserId();
  if (!uid) throw new AccountDeletionError("로그인 정보를 확인하지 못했어요. 다시 로그인한 뒤 시도해 주세요.", "failed");   // 요청 대상 계정을 특정할 수 없으면 보내지 않는다
  let invokeError: unknown = null;
  let data: unknown = null;
  let threw = false;
  try {
    const r = await supabase.functions.invoke("delete-account");
    invokeError = r.error; data = r.data;
  } catch {
    threw = true;   // fetch 자체 예외 — 서버 도달 여부를 알 수 없다
  }
  if (!threw && !invokeError && (data as { ok?: unknown } | null)?.ok === true) {
    // 서버 쪽 탈퇴 확정 — 이후 로컬 정리 실패는 탈퇴 실패가 아니다.
    clearPendingWithdrawal();
    return finishConfirmedDeletion(uid);
  }
  // 2xx 이지만 계약({ ok: true })과 다른 응답, 네트워크·릴레이 오류, HTTP 오류 모두 "성공"으로 인정하지 않는다. 같은 계정에 대해 서버 존재 여부를 직접 확인한다.
  setPendingWithdrawal(uid);   // 확인이 끝날 때까지 재요청 잠금(새로고침·재시작 포함)
  const status = await checkAccountStatus(uid);
  if (status === "gone") { clearPendingWithdrawal(); return finishConfirmedDeletion(uid); }   // 요청은 실패/유실로 보였지만 서버에서 사용자가 이미 사라짐
  if (status !== "exists") throw new AccountDeletionError(status === "changed" ? WITHDRAW_ACCOUNT_CHANGED_MESSAGE : WITHDRAW_UNKNOWN_MESSAGE, "unknown", uid);   // 500 이든 4xx 든 서버 상태를 모르면 완료/미처리로 판단하지 않는다
  clearPendingWithdrawal();   // 사용자 존재 확인 — 모호하지 않음
  const http = httpStatus(invokeError);
  const networkLevel = threw || ["FunctionsFetchError", "FunctionsRelayError"].includes((invokeError as { name?: string } | null)?.name ?? "") || !invokeError;
  if (networkLevel || (http !== null && http >= 500)) throw new AccountDeletionError(WITHDRAW_RETRYABLE_MESSAGE, "retryable");   // 사용자 존재 + 부분 처리 가능 → 멱등 재시도 안내
  throw new AccountDeletionError(await edgeFunctionErrorMessage(invokeError, "탈퇴 처리에 실패했어요"), "failed");
}

async function finishConfirmedDeletion(uid: string): Promise<DeletionOutcome> {
  const r = await clearLocalSessionAfterDeletion(uid);
  return r === "changed" ? { deleted: true, uid, localCleared: true, otherAccountActive: true } : { deleted: true, uid, localCleared: r === "cleared" };
}

// 탈퇴 요청 없이 "상태 확인"만 한다. expectedUid 는 탈퇴를 요청했던 계정(표식 또는 호출부가 보관).
export async function resolveUnknownDeletion(expectedUid: string | null): Promise<"cleared" | "local_failed" | "still_active" | "unclear" | "changed"> {
  const uid = expectedUid ?? readPendingWithdrawal();
  if (!uid) return "unclear";
  const status = await checkAccountStatus(uid);
  if (status === "exists") { clearPendingWithdrawal(); return "still_active"; }
  if (status === "unknown") return "unclear";
  if (status === "changed") return "changed";   // 다른 계정이 로그인돼 있다 — 그 세션을 건드리지 않고, 표식은 유지(원래 계정으로 다시 로그인하면 확인)
  clearPendingWithdrawal();
  const r = await clearLocalSessionAfterDeletion(uid);
  return r === "cleared" ? "cleared" : r === "changed" ? "changed" : "local_failed";
}

// 탈퇴 후 이 기기 세션 정리만 재시도할 때도 쓴다(탈퇴 요청은 반복하지 않음). 정리 직전에 로그인된 계정이 요청 계정과 같은지 다시 확인한다 — 다른 계정이면 로그아웃하지 않는다.
export async function clearLocalSessionAfterDeletion(expectedUid: string): Promise<"cleared" | "failed" | "changed"> {
  try {
    const cur = await currentUserId();
    if (cur !== null && cur !== expectedUid) return "changed";
    return (await signOutVerified()) ? "cleared" : "failed";
  } catch {
    return "failed";   // 저장소 예외 등 — "정리 완료"로 표시하지 않는다
  }
}

export type ReauthResult = "ok" | "wrong_password" | "network" | "storage" | "other";
export function classifyReauthFailure(e: unknown, returned?: { status?: number; code?: string; message?: string; name?: string } | null): ReauthResult {
  if (isStorageError(e)) return "storage";
  const x = (returned ?? (e as { status?: number; code?: string; message?: string; name?: string } | null)) ?? {};
  if (x.code === "invalid_credentials" || x.status === 400) return "wrong_password";
  const msg = (x.message ?? "").toLowerCase();
  if (x.name === "AuthRetryableFetchError" || x.status === 0 || msg.includes("fetch") || msg.includes("network")) return "network";
  return "other";
}
