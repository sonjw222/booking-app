/*
  #323 탈퇴 계정 접근 차단·권한 회수 — 실제 GoTrue + PostgREST + Edge(delete-account) 일회용 스택 검증(2027-01-02).
  전제: CI 의 이 스택에는 scripts/isolated/withdrawnAccount/applyWithdrawalSql.sh 로 SQL-2/3/1 이 적용돼 있다(운영 미적용). 운영 계정·JWT 는 쓰지 않는다: 매 실행 전용 임시 계정·센터를 만들고 afterAll 에서 정리한다.
  확인
    W1 일반 회원 탈퇴 후 기존 JWT: 프로필 읽기 불가 · deactivated_at 되돌리기(계정 부활) 차단 · is_manager 상승 차단 · 프로필 추가 불가 · my_account_id()=null
    W2 같은 센터의 두 오너가 동시에 탈퇴(실제 병렬 연결): 정확히 한 명만 성공, 다른 한 명은 409 last_owner 이고 그 계정은 그대로 활성
    W3 단독 오너: 409 last_owner, 아무것도 바뀌지 않음
    W4 공동 오너가 있는 오너: 탈퇴 성공 + 센터 권한행 suspended + 남은 오너는 그대로 활성
  관측만 하는 항목(assert 하지 않음, "[observed]" 로그): 탈퇴 계정의 Storage 본인 경로 업로드 — auth.uid() 직접 정책 경로(보고서 '남은 위험').
*/
import { afterAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getFixtureAdminClient, requireEnv } from "./setup";

const url = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
const anonKey = requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const pw = `Qa-wd-${runId}-pw`;
const AT = String.fromCharCode(64);

type U = { label: string; authId: string; accountId: string; profileId: string; client: SupabaseClient; token: string };
const users: U[] = [];
const centerIds: string[] = [];
let seq = 0;

async function makeUser(label: string): Promise<U> {
  const admin = getFixtureAdminClient();
  const email = `qa-wd-${label}-${runId}${AT}example.com`;
  const created = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true });
  if (created.error || !created.data.user) throw new Error(`계정 생성 실패(${label}): ${created.error?.message}`);
  const authId = created.data.user.id;
  const phone = `010-${String(Date.now() % 10000).padStart(4, "0")}-${String(++seq * 37 + Math.floor(Math.random() * 90)).padStart(4, "0")}`;
  const acc = await admin.from("accounts").insert({ auth_id: authId, name: `탈퇴QA-${label}`, phone, is_member: true }).select("id").single();
  if (acc.error || !acc.data) throw new Error(`accounts 생성 실패(${label}): ${acc.error?.message}`);
  const prof = await admin.from("profiles").insert({ account_id: acc.data.id, name: `탈퇴QA프로필-${label}`, is_primary: true }).select("id").single();
  if (prof.error || !prof.data) throw new Error(`profiles 생성 실패(${label}): ${prof.error?.message}`);
  const client = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const si = await client.auth.signInWithPassword({ email, password: pw });
  if (si.error || !si.data.session) throw new Error(`로그인 실패(${label}): ${si.error?.message}`);
  const u: U = { label, authId, accountId: acc.data.id as string, profileId: prof.data.id as string, client, token: si.data.session.access_token };
  users.push(u);
  return u;
}

async function makeCenter(owners: U[]): Promise<string> {
  const admin = getFixtureAdminClient();
  const id = crypto.randomUUID();
  const c = await admin.from("centers").insert({ id, name: `탈퇴QA센터-${id.slice(0, 8)}`, status: "approved", is_internal: true }).select("id").single();
  if (c.error || !c.data) throw new Error(`센터 생성 실패: ${c.error?.message}`);
  centerIds.push(id);
  const role = await admin.from("center_roles").select("id").eq("center_id", id).eq("is_owner", true).single();
  if (role.error || !role.data) throw new Error(`오너 역할 없음: ${role.error?.message}`);
  for (const o of owners) {
    const l = await admin.from("manager_centers").insert({ account_id: o.accountId, center_id: id, role_id: role.data.id, status: "active" });
    if (l.error) throw new Error(`manager_centers 생성 실패: ${l.error.message}`);
  }
  return id;
}

async function withdraw(u: U): Promise<{ status: number; code: string | null }> {
  const r = await u.client.functions.invoke("delete-account");
  if (!r.error) return { status: 200, code: null };
  const ctx = (r.error as { context?: Response }).context;
  let code: string | null = null;
  try { code = ((await ctx?.clone().json()) as { code?: string } | undefined)?.code ?? null; } catch { /* 본문 없음 */ }
  return { status: ctx?.status ?? 0, code };
}

afterAll(async () => {
  const admin = getFixtureAdminClient();
  for (const id of centerIds) {
    await admin.from("manager_centers").delete().eq("center_id", id).then(() => {}, () => {});
    await admin.from("center_roles").delete().eq("center_id", id).then(() => {}, () => {});
    await admin.from("centers").delete().eq("id", id).then(() => {}, () => {});
  }
  for (const u of users) {
    await admin.from("profiles").delete().eq("account_id", u.accountId).then(() => {}, () => {});
    await admin.from("accounts").delete().eq("id", u.accountId).then(() => {}, () => {});
    await admin.auth.admin.deleteUser(u.authId).catch(() => {});
  }
});

describe("#323 탈퇴 계정 접근 차단·권한 회수(실제 스택)", () => {
  it("W1 일반 회원: 탈퇴 후 같은 JWT 로 데이터 읽기·계정 부활·권한 상승·프로필 추가가 모두 막힌다", async () => {
    const admin = getFixtureAdminClient();
    const m = await makeUser("w1");
    const before = await m.client.from("profiles").select("id").eq("id", m.profileId);
    expect(before.data?.length).toBe(1); // 대조: 탈퇴 전에는 읽힌다

    expect((await withdraw(m)).status).toBe(200);
    const st = await admin.from("accounts").select("deactivated_at, is_manager").eq("id", m.accountId).single();
    expect(st.data?.deactivated_at).toBeTruthy();

    // 같은 JWT(아직 만료 전)로 PostgREST 직접 호출
    const prof = await m.client.from("profiles").select("id").eq("id", m.profileId);
    expect(prof.data ?? []).toHaveLength(0);

    await m.client.from("accounts").update({ deactivated_at: null }).eq("id", m.accountId);
    await m.client.from("accounts").update({ is_manager: true }).eq("id", m.accountId);
    const after = await admin.from("accounts").select("deactivated_at, is_manager").eq("id", m.accountId).single();
    expect(after.data?.deactivated_at).toBeTruthy();   // 계정 부활 불가
    expect(after.data?.is_manager).toBe(false);        // 권한 상승 불가

    await m.client.from("accounts").upsert({ id: m.accountId, auth_id: m.authId, name: "부활시도", deactivated_at: null });   // INSERT..ON CONFLICT 경로
    const up2 = await admin.from("accounts").select("deactivated_at, name").eq("id", m.accountId).single();
    expect(up2.data?.deactivated_at).toBeTruthy();     // UPSERT 로도 부활 불가
    expect(up2.data?.name).not.toBe("부활시도");       // 이름 덮어쓰기도 불가
    const ins = await m.client.from("profiles").insert({ account_id: m.accountId, name: "부활시도" });
    expect(ins.error).toBeTruthy();
    const mine = await m.client.rpc("my_account_id");
    expect(mine.data ?? null).toBeNull();

    // 관측(assert 없음): auth.uid() 직접 정책 경로(Storage)
    const up = await m.client.storage.from("avatars").upload(`${m.authId}/qa-${runId}.txt`, new Blob(["x"]), { upsert: true });
    console.log("[observed] 탈퇴 계정의 avatars 본인 경로 업로드 =>", up.error ? `거부(${up.error.message})` : "허용(auth.uid() 직접 정책 — 보고서 '남은 위험')");
    if (!up.error) await admin.storage.from("avatars").remove([`${m.authId}/qa-${runId}.txt`]).catch(() => {});
  }, 120_000);

  it("W2 같은 센터 두 오너 동시 탈퇴: 정확히 한 명만 성공하고 다른 한 명은 409 last_owner(계정은 그대로 활성)", async () => {
    const admin = getFixtureAdminClient();
    const a = await makeUser("w2a"); const b = await makeUser("w2b");
    const center = await makeCenter([a, b]);
    const [ra, rb] = await Promise.all([withdraw(a), withdraw(b)]);
    const oks = [ra, rb].filter((r) => r.status === 200).length;
    const blocked = [ra, rb].filter((r) => r.status === 409 && r.code === "last_owner").length;
    console.log("[observed] 동시 탈퇴 결과 =", JSON.stringify({ ra, rb }));
    expect(oks).toBe(1);
    expect(blocked).toBe(1);
    const loser = ra.status === 409 ? a : b;
    const st = await admin.from("accounts").select("deactivated_at").eq("id", loser.accountId).single();
    expect(st.data?.deactivated_at).toBeNull();
    const act = await admin.from("manager_centers").select("account_id").eq("center_id", center).eq("status", "active");
    expect((act.data ?? []).map((r) => r.account_id)).toEqual([loser.accountId]); // 센터에는 활성 오너가 정확히 1명 남는다
  }, 180_000);

  it("W3 단독 오너: 409 last_owner, 아무것도 바뀌지 않는다", async () => {
    const admin = getFixtureAdminClient();
    const o = await makeUser("w3"); const center = await makeCenter([o]);
    const r = await withdraw(o);
    expect(r).toEqual({ status: 409, code: "last_owner" });
    const st = await admin.from("accounts").select("deactivated_at").eq("id", o.accountId).single();
    expect(st.data?.deactivated_at).toBeNull();
    const mc = await admin.from("manager_centers").select("status").eq("center_id", center).eq("account_id", o.accountId).single();
    expect(mc.data?.status).toBe("active");
    expect((await withdraw(o)).status).toBe(409); // 재시도해도 같은 결과(멱등)
  }, 120_000);

  it("W4 공동 오너가 있는 오너: 탈퇴 성공, 권한행 suspended, 남은 오너는 활성, 옛 JWT 로 센터 관리 데이터 접근 불가", async () => {
    const admin = getFixtureAdminClient();
    const a = await makeUser("w4a"); const b = await makeUser("w4b"); const center = await makeCenter([a, b]);
    expect((await withdraw(a)).status).toBe(200);
    const rows = await admin.from("manager_centers").select("account_id, status").eq("center_id", center);
    const byAcc = Object.fromEntries((rows.data ?? []).map((r) => [r.account_id, r.status]));
    expect(byAcc[a.accountId]).toBe("suspended");
    expect(byAcc[b.accountId]).toBe("active");
    const seen = await a.client.from("manager_centers").select("center_id").eq("center_id", center);
    expect((seen.data ?? []).filter((r) => r.center_id === center)).toHaveLength(0);
    const cm = await a.client.from("center_members").select("id").eq("center_id", center);
    expect(cm.data ?? []).toHaveLength(0);
    expect((await withdraw(a)).status).toBeGreaterThanOrEqual(400); // 이미 삭제된 사용자 — 재호출 거절
  }, 120_000);
});
