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
