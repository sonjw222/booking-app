import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("../../lib/supabaseClient", () => ({ supabase: { from } }));
import { createPrimaryProfileWithRecovery, SIGNUP_PROFILE_PENDING_MESSAGE } from "../../lib/signupProfile";

let inserts = 0;
function setup(opts: { insert: Array<{ error: unknown } | "throw">; exists?: { data: unknown[] | null; error: unknown } | "throw" }) {
  inserts = 0; const q = [...opts.insert];
  from.mockReset().mockImplementation(() => ({
    insert: async () => { inserts++; const r = q.shift() ?? { error: null }; if (r === "throw") throw new TypeError("fetch failed"); return r; },
    select: () => ({ eq: () => ({ eq: () => ({ is: () => ({ limit: async () => { if (opts.exists === "throw") throw new Error("net"); return opts.exists ?? { data: [], error: null }; } }) }) }) }),
  }));
}
beforeEach(() => from.mockReset());

describe("createPrimaryProfileWithRecovery", () => {
  it("첫 insert 성공 → 1회만 insert", async () => { setup({ insert: [{ error: null }] }); expect(await createPrimaryProfileWithRecovery("a", "n")).toEqual({ ok: true }); expect(inserts).toBe(1); });
  it("첫 실패 + 대표 프로필 이미 존재(응답 유실) → 재시도하지 않음(중복 방지)", async () => {
    setup({ insert: [{ error: { message: "x" } }], exists: { data: [{ id: "p" }], error: null } });
    expect(await createPrimaryProfileWithRecovery("a", "n")).toEqual({ ok: true }); expect(inserts).toBe(1);
  });
  it("첫 실패 + 없음 확인 → 한 번 재시도해 성공", async () => {
    setup({ insert: [{ error: { message: "x" } }, { error: null }] });
    expect(await createPrimaryProfileWithRecovery("a", "n")).toEqual({ ok: true }); expect(inserts).toBe(2);
  });
  it("두 번 모두 실패 → ok:false(2회까지만)", async () => {
    setup({ insert: [{ error: { message: "x" } }, { error: { message: "y" } }] });
    expect(await createPrimaryProfileWithRecovery("a", "n")).toEqual({ ok: false }); expect(inserts).toBe(2);
  });
  it("존재 확인 불가(조회 오류/예외) → 중복 위험이 있어 재시도하지 않고 ok:false", async () => {
    setup({ insert: [{ error: { message: "x" } }], exists: { data: null, error: { message: "rls" } } });
    expect(await createPrimaryProfileWithRecovery("a", "n")).toEqual({ ok: false }); expect(inserts).toBe(1);
    setup({ insert: ["throw"], exists: "throw" });
    expect(await createPrimaryProfileWithRecovery("a", "n")).toEqual({ ok: false }); expect(inserts).toBe(1);
  });
  it("insert 예외(네트워크) 후 존재 없음 → 재시도", async () => {
    setup({ insert: ["throw", { error: null }] });
    expect(await createPrimaryProfileWithRecovery("a", "n")).toEqual({ ok: true }); expect(inserts).toBe(2);
  });
});

describe("화면 계약(소스)", () => {
  const login = readFileSync("app/login/page.tsx", "utf8");
  it("profiles 결과를 확인하고, 실패 시 정상 완료 메시지를 내지 않는다", () => {
    expect(login).toMatch(/createPrimaryProfileWithRecovery\(account\.id, name\)/);
    expect(login).not.toMatch(/await supabase\.from\("profiles"\)\.insert\(\{\s*account_id: account\.id/);
    const i = login.indexOf("if (!profileResult.ok)"); const j = login.indexOf("SIGNUP_SUCCESS_MESSAGE", i);
    expect(i).toBeGreaterThan(0); expect(login.slice(i, j)).toMatch(/return;/);   // 실패 분기는 성공 메시지 이전에 return
    expect(SIGNUP_PROFILE_PENDING_MESSAGE).toMatch(/다시 하실 필요는 없어요/);
  });
  it("자가 복구 경로(ensureProfileRow)가 존재한다", () => {
    expect(readFileSync("lib/authAccount.ts", "utf8")).toMatch(/ensureProfileRow\(existing\.id/);
  });
});

describe("동시 복구 · 중복 응답 (운영 부분 유니크 인덱스 profiles_one_active_primary_per_account 모델)", () => {
  // 인메모리 DB: 계정당 활성 대표 프로필 1개 — 두 번째 insert 는 23505 로 거절된다(운영 인덱스와 동일).
  function sharedDb() {
    const rows = new Set<string>(); let attempts = 0;
    from.mockReset().mockImplementation(() => ({
      insert: async (r: { account_id: string }) => {
        attempts++; await Promise.resolve();   // 경합 지점
        if (rows.has(r.account_id)) return { error: { code: "23505", message: "duplicate key" } };
        rows.add(r.account_id); return { error: null };
      },
      select: () => ({ eq: (_c: string, id: string) => ({ eq: () => ({ is: () => ({ limit: async () => ({ data: rows.has(id) ? [{ id: "p" }] : [], error: null }) }) }) }) }),
    }));
    return { rows, attempts: () => attempts };
  }
  it("같은 계정에 대해 동시에 복구해도 대표 프로필은 1개이고 둘 다 ok", async () => {
    const db = sharedDb();
    const [a, b] = await Promise.all([createPrimaryProfileWithRecovery("acc", "n"), createPrimaryProfileWithRecovery("acc", "n")]);
    expect(a).toEqual({ ok: true }); expect(b).toEqual({ ok: true });
    expect(db.rows.size).toBe(1);
  });
  it("중복 응답(이미 존재하는 계정에 재가입 복구) → 추가 insert 재시도 없이 ok", async () => {
    const db = sharedDb(); await createPrimaryProfileWithRecovery("acc", "n");
    expect(await createPrimaryProfileWithRecovery("acc", "n")).toEqual({ ok: true }); expect(db.rows.size).toBe(1); expect(db.attempts()).toBe(2);
  });
});

describe("accounts 실패 분기 계약(소스)", () => {
  const login = readFileSync("app/login/page.tsx", "utf8");
  const accBranch = login.slice(login.indexOf("if (accErr || !account)"), login.indexOf("// 2) 본인 대표 프로필 생성"));
  it("임시 세션 정리 결과를 확인하고, 실패를 숨기지 않으며, 성공 시 로그인 모드로 안내한다", () => {
    expect(accBranch).toMatch(/if \(!\(await signOutVerified\(\)\)\)/); expect(accBranch).toMatch(/SIGNUP_SIGNOUT_FAILED_MESSAGE/);
    expect(accBranch).toMatch(/setMode\("login"\)/); expect(accBranch).not.toMatch(/SIGNUP_SUCCESS_MESSAGE/);
  });
  it("계정 생성 단계 예외(응답 유실 포함)에서도 임시 세션을 정리하고 결과를 구분해 안내한다", () => {
    const c = login.slice(login.indexOf("if (tempSession) {"), login.indexOf("setBootstrapSuppressed(false);", login.indexOf("if (tempSession) {")));
    expect(c).toMatch(/signOutVerified\(\)/); expect(c).toMatch(/SIGNUP_SIGNOUT_FAILED_MESSAGE/);
  });
});
