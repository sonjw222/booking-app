import { supabase } from "./supabaseClient";
import { edgeFunctionErrorMessage } from "./edgeFunctions";
import { signOutVerified } from "./signOutVerified";

// 계정 탈퇴 — supabase/functions/delete-account 참고.
// 개인정보 익명화 + auth.users 삭제(재가입 허용)는 그 Edge Function(service_role) 쪽에서 하고, 여기서는 호출 + 로컬 세션 정리만 담당한다.
// auth.users 가 삭제돼도 이미 발급된 access token 은 만료 전까지 이론상 유효할 수 있어(짧은 수명, stateless 검증) 이 기기의 세션을 확실히 지운다.
//
// 결과를 세 가지로 구분한다(탈퇴 성공 후 로컬 정리 실패를 "탈퇴 실패"로 오인해 탈퇴를 다시 요청하지 않도록):
//   - deleted + localCleared    : 탈퇴 완료, 이 기기 세션도 정리됨
//   - deleted + !localCleared   : 탈퇴는 완료, 이 기기 세션 정리만 실패 → 로그아웃 확인만 재시도(탈퇴 요청 반복 금지)
//   - throw AccountDeletionError: 탈퇴 미완료(definite) 또는 결과 불명(unknown, 네트워크 오류 등)

export const WITHDRAW_LOCAL_CLEAR_FAILED_MESSAGE = "탈퇴는 완료됐지만 이 기기의 로그인 정보를 정리하지 못했어요. 아래 버튼으로 다시 시도하거나, 브라우저의 저장소 설정을 확인하고 앱을 다시 시작해 주세요. 탈퇴를 다시 요청할 필요는 없어요.";
export const WITHDRAW_UNKNOWN_MESSAGE = "네트워크 문제로 탈퇴가 처리됐는지 확인하지 못했어요. 잠시 후 앱을 다시 열어 로그인 상태를 확인해 주세요. 로그인이 되지 않으면 탈퇴가 완료된 것입니다.";

export class AccountDeletionError extends Error {
  // "unknown": 서버가 응답하지 않아(네트워크·릴레이 오류) 탈퇴 여부를 알 수 없음. "failed": 서버가 거절/오류 응답.
  constructor(message: string, readonly state: "failed" | "unknown") {
    super(message);
    this.name = "AccountDeletionError";
  }
}

export type DeletionOutcome = { deleted: true; localCleared: boolean };

function isNetworkLevel(error: unknown): boolean {
  const name = (error as { name?: string } | null)?.name;
  return name === "FunctionsFetchError" || name === "FunctionsRelayError";
}

export async function deactivateCurrentAccount(): Promise<DeletionOutcome> {
  let invokeError: unknown = null;
  try {
    const { error } = await supabase.functions.invoke("delete-account");
    invokeError = error;
  } catch {
    // fetch 자체 예외 — 서버 도달 여부를 알 수 없다
    throw new AccountDeletionError(WITHDRAW_UNKNOWN_MESSAGE, "unknown");
  }
  if (invokeError) {
    if (isNetworkLevel(invokeError)) throw new AccountDeletionError(WITHDRAW_UNKNOWN_MESSAGE, "unknown");
    throw new AccountDeletionError(await edgeFunctionErrorMessage(invokeError, "탈퇴 처리에 실패했어요"), "failed");
  }
  // 서버 쪽 탈퇴는 확정 — 이후 로컬 정리 실패는 탈퇴 실패가 아니다.
  return { deleted: true, localCleared: await clearLocalSessionAfterDeletion() };
}

// 탈퇴 후 이 기기 세션 정리만 재시도할 때도 쓴다(탈퇴 요청은 반복하지 않음). 예외는 삼키고 성공 여부만 돌려준다.
export async function clearLocalSessionAfterDeletion(): Promise<boolean> {
  try {
    return await signOutVerified();
  } catch {
    return false;   // 저장소 예외 등 — "정리 완료"로 표시하지 않는다
  }
}
