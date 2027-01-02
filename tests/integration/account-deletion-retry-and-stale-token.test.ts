/*
  #317 — 탈퇴 재시도 안전성과 탈퇴 후 기존 토큰의 서버 응답 형태(격리 스택에서 실제 확인).
  실제 운영 계정은 사용하지 않는다: 매 실행 전용 임시 계정을 만들고 afterAll 에서 정리한다.
  확인 항목
    1) delete-account 를 같은 JWT 로 두 번째 호출하면 거절된다(삭제된 사용자) — 데이터는 첫 호출의 익명화 상태 그대로(재시도 안전·무해)
    2) 탈퇴 후 같은 access token 으로 auth.getUser() 를 호출하면 어떤 응답 형태(status/code)가 오는가 → lib/accountDeletion.ts 의 "gone" 판정(user_not_found)이 실제와 맞는지 근거
  관측한 응답 형태는 로그("[observed]")로 남긴다(토큰·개인정보는 기록하지 않는다).
*/
import { describe, it, expect, afterAll } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getFixtureAdminClient, requireEnv } from "./setup";

describe("탈퇴 재시도·기존 토큰 응답 형태", () => {
  const url = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
  const anonKey = requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const email = `qa-del-retry-${runId}@example.com`;
  const password = `Qa-del-retry-pw-${runId}`;
  const phone = `010-${runId.slice(0, 4)}-${runId.slice(-4).padStart(4, "0")}`;
  let authId = "";
  let accountId = "";

  afterAll(async () => {
    const admin = getFixtureAdminClient();
    if (accountId) {
      await admin.from("profiles").delete().eq("account_id", accountId).then(() => {}, () => {});
      await admin.from("accounts").delete().eq("id", accountId).then(() => {}, () => {});
    }
    if (authId) await admin.auth.admin.deleteUser(authId).catch(() => {});
  });

  it("두 번째 delete-account 는 거절되고, 탈퇴 후 기존 토큰의 getUser 응답 형태를 기록한다", async () => {
    const admin = getFixtureAdminClient();
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error || !created.data.user) throw new Error(`테스트 계정 생성 실패: ${created.error?.message}`);
    authId = created.data.user.id;
    const acc = await admin.from("accounts").insert({ auth_id: authId, name: "재시도QA", phone, is_member: true }).select("id").single();
    if (acc.error || !acc.data) throw new Error(`accounts 생성 실패: ${acc.error?.message}`);
    accountId = acc.data.id as string;
    await admin.from("profiles").insert({ account_id: accountId, name: "재시도QA프로필", is_primary: true });

    const client: SupabaseClient = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const signIn = await client.auth.signInWithPassword({ email, password });
    if (signIn.error || !signIn.data.session) throw new Error(`로그인 실패: ${signIn.error?.message}`);
    const token = signIn.data.session.access_token;

    const first = await client.functions.invoke("delete-account");
    expect(first.error).toBeFalsy();

    // 1) 같은 JWT 로 재호출 — 삭제된 사용자이므로 거절(401/404 등). 익명화 상태는 그대로.
    const second = await client.functions.invoke("delete-account");
    expect(second.error).toBeTruthy();
    const status = (second.error as { context?: { status?: number } } | null)?.context?.status ?? null;
    console.log("[observed] second delete-account status =", status);
    expect(status === null || status >= 400).toBe(true);
    const after = await admin.from("accounts").select("name, phone, deactivated_at").eq("id", accountId).single();
    expect(after.data?.phone).toBeNull();
    expect(after.data?.deactivated_at).toBeTruthy();

    // 2) 탈퇴 후 기존 토큰으로 getUser — 응답 형태 관측(서명은 유효하지만 사용자는 없다)
    const probe = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const got = await probe.auth.getUser(token);
    const err = got.error as { status?: number; code?: string; message?: string } | null;
    console.log("[observed] getUser(deleted user's token) =>", JSON.stringify({ status: err?.status ?? null, code: err?.code ?? null }));
    expect(err).toBeTruthy();
    expect(got.data.user).toBeNull();
    // lib/accountDeletion.ts checkAccountStatus 의 "gone" 판정 근거: code user_not_found(또는 같은 의미의 메시지)
    expect(err?.code === "user_not_found" || /user from sub claim in jwt does not exist/i.test(err?.message ?? "")).toBe(true);
  });
});
