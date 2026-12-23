import { supabase } from "./supabaseClient";

// 회원가입 중 대표 프로필(profiles) 생성 — 결과를 확인하고, 이미 만들어졌는지 확인한 뒤 한 번만 재시도한다.
// - 중복 프로필 방지: 재시도 전에 대표 프로필 존재 여부를 조회한다(첫 insert 가 성공했지만 응답이 유실된 경우).
// - 끝내 실패하면 { ok:false } — 호출부가 "가입 완료"로 표시하지 않고, 다음 로그인 때 ensureAccountForCurrentUser(ensureProfileRow)가 자동 복구한다는 안내를 한다.
// - 계정·프로필을 삭제하거나 다른 사용자 데이터를 건드리지 않는다.
export const SIGNUP_PROFILE_PENDING_MESSAGE = "가입 정보는 저장됐지만 프로필 생성을 마치지 못했어요. 같은 이메일로 로그인하면 이어서 자동으로 완료돼요. 가입을 다시 하실 필요는 없어요.";
export const SIGNUP_ACCOUNT_PENDING_MESSAGE = "계정 정보를 모두 저장하지 못했어요. 같은 이메일과 비밀번호로 로그인하면 이어서 완료돼요. 다시 가입하지 않아도 돼요.";

async function hasPrimaryProfile(accountId: string): Promise<boolean | null> {
  try {
    const { data, error } = await supabase.from("profiles").select("id").eq("account_id", accountId).eq("is_primary", true).is("deleted_at", null).limit(1);
    if (error) return null;   // 확인 불가
    return !!data && data.length > 0;
  } catch {
    return null;
  }
}

async function insertOnce(accountId: string, name: string): Promise<boolean> {
  try {
    const { error } = await supabase.from("profiles").insert({ account_id: accountId, name, is_primary: true });
    return !error;
  } catch {
    return false;
  }
}

export async function createPrimaryProfileWithRecovery(accountId: string, name: string): Promise<{ ok: boolean }> {
  if (await insertOnce(accountId, name)) return { ok: true };
  // 실패 — 응답만 유실됐을 수 있으니 존재 확인 후에만 재시도(중복 방지). 확인 자체가 불가능하면 재시도하지 않는다(중복 위험 > 지연 복구).
  const exists = await hasPrimaryProfile(accountId);
  if (exists === true) return { ok: true };
  if (exists === null) return { ok: false };
  return { ok: await insertOnce(accountId, name) };
}
