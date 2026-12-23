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
export const WITHDRAW_LOCAL_CLEAR_FAILED_MESSAGE = "탈퇴는 완료됐지만 이 기기의 로그인 정보를 정리하지 못했어요. 아래 버튼으로 다시 시도하거나, 브라우저의 저장소 설정을 확인하고 앱을 다시 시작해 주세요. 탈퇴를 다시 요청할 필요는 없어요.";

export type DeletionErrorState = "failed" | "retryable" | "unknown";

export class AccountDeletionError extends Error {
  constructor(message: string, readonly state: DeletionErrorState) {
    super(message);
    this.name = "AccountDeletionError";
  }
}

export type DeletionOutcome = { deleted: true; localCleared: boolean };
export type AccountStatus = "exists" | "gone" | "unknown";

// 서버에 직접 확인(JWT 서명·사용자 존재를 서버가 검증). 로컬 세션 유무로 판단하지 않는다.
// 사용자가 없다는 것이 분명한 응답(user_not_found 등)만 "gone". 만료·네트워크·기타 401 은 "unknown"(로그인 실패를 탈퇴 완료로 단정하지 않음).
export async function checkAccountStatus(): Promise<AccountStatus> {
  try {
    const { data, error } = await supabase.auth.getUser();
    if (!error && data?.user) return "exists";
    const e = error as { code?: string; message?: string } | null;
    const msg = (e?.message ?? "").toLowerCase();
    if (e?.code === "user_not_found" || msg.includes("user from sub claim in jwt does not exist")) return "gone";
    return "unknown";
  } catch {
    return "unknown";
  }
}

function httpStatus(error: unknown): number | null {
  const st = (error as { context?: { status?: number } } | null)?.context?.status;
  return typeof st === "number" ? st : null;
}

export async function deactivateCurrentAccount(): Promise<DeletionOutcome> {
  let invokeError: unknown = null;
  let data: unknown = null;
  let threw = false;
  try {
    const r = await supabase.functions.invoke("delete-account");
    invokeError = r.error; data = r.data;
  } catch {
    threw = true;   // fetch 자체 예외 — 서버 도달 여부를 알 수 없다
  }
  const okBody = !threw && !invokeError && (data as { ok?: unknown } | null)?.ok === true;
  if (okBody) {
    // 서버 쪽 탈퇴 확정 — 이후 로컬 정리 실패는 탈퇴 실패가 아니다.
    return { deleted: true, localCleared: await clearLocalSessionAfterDeletion() };
  }
  // 2xx 이지만 계약({ ok: true })과 다른 응답, 네트워크·릴레이 오류, HTTP 오류 모두 "성공"으로 인정하지 않는다. 서버에 사용자 존재 여부를 직접 확인한다.
  const status = await checkAccountStatus();
  if (status === "gone") {
    // 요청은 실패/유실로 보였지만 서버에서 사용자가 이미 사라짐 → 탈퇴 완료(서버가 확인)
    return { deleted: true, localCleared: await clearLocalSessionAfterDeletion() };
  }
  const http = httpStatus(invokeError);
  const networkLevel = threw || ["FunctionsFetchError", "FunctionsRelayError"].includes((invokeError as { name?: string } | null)?.name ?? "") || (!invokeError && !okBody);
  if (status === "unknown" && (networkLevel || http === null || http === 401 || http === 403 || http === 404)) {
    throw new AccountDeletionError(WITHDRAW_UNKNOWN_MESSAGE, "unknown");
  }
  if (http !== null && http >= 500) {
    // 500: accounts/profiles 익명화 후 auth 삭제 전에 멈췄을 수 있다 — "미처리"로 단정하지 않고 멱등 재시도를 안내
    throw new AccountDeletionError(WITHDRAW_RETRYABLE_MESSAGE, "retryable");
  }
  if (networkLevel) throw new AccountDeletionError(WITHDRAW_RETRYABLE_MESSAGE, "retryable");   // 사용자는 존재 — 재시도 가능
  throw new AccountDeletionError(await edgeFunctionErrorMessage(invokeError, "탈퇴 처리에 실패했어요"), "failed");
}

// 탈퇴 요청 없이 "상태 확인"만 한다. gone 이면 로컬 정리까지 수행해 결과를 돌려준다.
export async function resolveUnknownDeletion(): Promise<"cleared" | "local_failed" | "still_active" | "unclear"> {
  const status = await checkAccountStatus();
  if (status === "exists") return "still_active";
  if (status === "unknown") return "unclear";
  return (await clearLocalSessionAfterDeletion()) ? "cleared" : "local_failed";
}

// 탈퇴 후 이 기기 세션 정리만 재시도할 때도 쓴다(탈퇴 요청은 반복하지 않음). 예외는 삼키고 성공 여부만 돌려준다.
export async function clearLocalSessionAfterDeletion(): Promise<boolean> {
  try {
    return await signOutVerified();
  } catch {
    return false;   // 저장소 예외 등 — "정리 완료"로 표시하지 않는다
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
