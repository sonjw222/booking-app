/*
  Issue #296 PR-2a — 브라우저 저장소(localStorage/sessionStorage) 오류가 로그인·로그아웃 처리를 멈추거나 화면 예외로 새지 않게 하는 공용 도우미.
  인증 저장소 어댑터(lib/supabaseClient.ts)·세션 저장 방식은 건드리지 않는다(PR-2b 범위).
*/

export const LOGIN_STORAGE_ERROR_MESSAGE = "로그인 정보를 저장하지 못했어요. 브라우저의 저장소 설정을 확인한 후 다시 시도해 주세요.";
export const OAUTH_STATE_STORAGE_ERROR_MESSAGE = "브라우저 저장소를 사용할 수 없어 소셜 로그인을 시작하지 못했어요. 이메일 로그인을 이용하거나 브라우저의 저장소 설정을 확인한 후 다시 시도해 주세요.";
export const LOGOUT_FAILED_MESSAGE = "로그아웃을 완료하지 못했어요. 브라우저의 저장소 설정을 확인한 후 다시 시도해 주세요.";

export const SIGNUP_SIGNOUT_FAILED_MESSAGE = "가입은 완료됐지만 이 기기의 임시 로그인 상태를 정리하지 못했어요. 브라우저의 저장소 설정을 확인하고 앱을 다시 시작한 뒤 로그인해 주세요.";
export const PASSWORD_RESET_SIGNOUT_FAILED_MESSAGE = "비밀번호는 변경됐지만 이 기기의 임시 로그인 상태를 정리하지 못했어요. 브라우저의 저장소 설정을 확인하고 앱을 다시 시작한 뒤 새 비밀번호로 로그인해 주세요.";

const STORAGE_ERROR_NAMES = new Set(["SecurityError", "QuotaExceededError", "NS_ERROR_DOM_QUOTA_REACHED", "NS_ERROR_FILE_CORRUPTED", "InvalidStateError"]);

// supabase-js 는 서버 오류는 { error } 로 돌려주지만, 세션 저장(어댑터 setItem) 중 저장소 예외는 그대로 throw 한다.
export function isStorageError(e: unknown): boolean {
  const name = typeof e === "object" && e !== null ? (e as { name?: unknown }).name : undefined;
  return typeof name === "string" && STORAGE_ERROR_NAMES.has(name);
}
