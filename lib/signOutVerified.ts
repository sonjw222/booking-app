import { supabase } from "./supabaseClient";

// 로그아웃(세션 폐기) 후 이 기기에 로컬 세션이 실제로 남지 않았는지 확인한다 — 이동·완료 안내는 호출 화면이 정한다(lib/mypage.ts logout()은 /login 이동까지 포함하므로 별개).
// signOut()의 오류 객체 반환·예외(저장소 removeItem 실패 등)를 구분 없이 "미완료 후보"로 보고, 세션이 "없다"고 확인된 경우에만 true.
export async function signOutVerified(): Promise<boolean> {
  let failed = false;
  try {
    const { error } = await supabase.auth.signOut();
    failed = !!error;
  } catch {
    failed = true;
  }
  if (!failed) return true;
  try {
    const { data, error } = await supabase.auth.getSession();
    return !error && !data.session;
  } catch {
    return false;
  }
}
