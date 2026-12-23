import { isStorageError, LOGIN_STORAGE_ERROR_MESSAGE, PASSWORD_RESET_SIGNOUT_FAILED_MESSAGE } from "./authStorageError";
import { toUserMessage } from "./userError";

/*
  비밀번호 재설정 확정 흐름(순수 로직) — updateUser(비밀번호 변경) → 임시 세션 로그아웃 확인을 한 번에 처리한다.
  - 이미 비밀번호가 바뀌었다면(passwordAlreadyChanged) updateUser 를 다시 호출하지 않고 로그아웃 확인만 재시도한다.
  - 예외·오류 객체 모두 안전한 한국어 문구로만 변환한다(SDK 내부 메시지를 화면에 싣지 않음).
*/
export const RESET_LINK_EXPIRED_MESSAGE = "재설정 링크가 만료됐거나 이미 사용됐어요. 다시 요청해주세요.";

export type ResetOutcome =
  | { kind: "done" }
  | { kind: "error"; text: string }                    // 비밀번호는 바뀌지 않음 — 다시 시도 가능
  | { kind: "changed_signout_failed"; text: string };  // 비밀번호는 바뀜 — 로그아웃 확인만 재시도

type UpdateUserResult = { error: { message?: string } | null };

function isSessionError(message: string): boolean {
  return /session|expired|invalid.*token|jwt/i.test(message);
}

export async function submitPasswordReset(
  deps: { updateUser: (password: string) => Promise<UpdateUserResult>; signOut: () => Promise<boolean> },
  password: string,
  passwordAlreadyChanged: boolean,
): Promise<ResetOutcome> {
  if (!passwordAlreadyChanged) {
    let result: UpdateUserResult;
    try {
      result = await deps.updateUser(password);
    } catch (e) {
      return { kind: "error", text: isStorageError(e) ? LOGIN_STORAGE_ERROR_MESSAGE : toUserMessage(e) };
    }
    if (result.error) {
      const raw = result.error.message ?? "";
      return { kind: "error", text: isSessionError(raw) ? RESET_LINK_EXPIRED_MESSAGE : toUserMessage(result.error) };
    }
  }
  let signedOut = false;
  try { signedOut = await deps.signOut(); } catch { signedOut = false; }
  return signedOut ? { kind: "done" } : { kind: "changed_signout_failed", text: PASSWORD_RESET_SIGNOUT_FAILED_MESSAGE };
}
