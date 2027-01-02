// delete-account Edge Function 계약(2027-01-02): 권한 회수/마지막 오너 차단이 개인정보 익명화·auth 삭제보다 먼저 실행된다.
// 배포와 SQL-3 적용은 별도 승인 — 이 테스트는 코드 순서·오류 처리만 고정한다.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
const src = readFileSync("supabase/functions/delete-account/index.ts", "utf8");
const at = (needle: string) => { const i = src.indexOf(needle); expect(i, needle).toBeGreaterThan(-1); return i; };

describe("delete-account — 권한 회수 계약", () => {
  it("권한 회수 RPC 는 푸시 정리·익명화·deleteUser 보다 먼저 호출된다", () => {
    const rpc = at('admin.rpc("withdraw_account_revoke_access"');
    expect(rpc).toBeLessThan(at('deleteAllTokensFor(admin, "native_push_tokens"'));
    expect(rpc).toBeLessThan(at("deactivated_at: new Date().toISOString()"));
    expect(rpc).toBeLessThan(at("admin.auth.admin.deleteUser"));
  });
  it("마지막 오너면 409(code=last_owner)로 중단하고 이후 단계를 실행하지 않는다", () => {
    const i = at('code: "last_owner"');
    expect(src.slice(i - 260, i + 40)).toMatch(/return json\(/);
    expect(src.slice(i, i + 60)).toContain("409");
  });
  it("fail-closed: 명시적 ok:true 가 아니면 어떤 응답도 다음 단계로 넘어가지 않는다(미설치 503·형식불명 500·DB오류 500)", () => {
    const i = at("const revokeOutcome");
    const block = src.slice(i, i + 1400);
    expect(block).toContain('kind === "last_owner"');
    expect(block).toContain('kind === "not_installed"');
    expect(block).toContain("503");
    expect(block).toMatch(/if \(revokeOutcome\.kind !== "ok"\)[\s\S]*500/);
    expect(src).not.toMatch(/SQL-3 미적용"\);\s*\n\s*\} else/); // 예전의 '경고만 남기고 계속' 경로 제거
  });
});

// classifyRevokeResult 는 순수 함수라 소스에서 잘라 실제로 실행해 분기를 검증한다(Deno 런타임 불필요).
import ts from "typescript";
function loadClassifier(): (r: { data: unknown; error: { code?: string } | null }) => { kind: string } {
  const start = src.indexOf("function classifyRevokeResult");
  const end = src.indexOf("Deno.serve");
  const js = ts.transpileModule(src.slice(start, end), { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  return new Function(`${js}; return classifyRevokeResult;`)();
}
describe("classifyRevokeResult — 응답 분류(성공으로 보는 경로는 ok:true 하나뿐)", () => {
  const c = loadClassifier();
  const cases: Array<[string, { data: unknown; error: { code?: string } | null }, string]> = [
    ["정상 회수", { data: { ok: true, suspended_centers: 2, admin_removed: false }, error: null }, "ok"],
    ["마지막 오너", { data: { ok: false, reason: "last_owner", center_ids: ["x"] }, error: null }, "last_owner"],
    ["마지막 플랫폼 관리자", { data: { ok: false, reason: "last_platform_admin" }, error: null }, "last_platform_admin"],
    ["RPC 미설치 PGRST202", { data: null, error: { code: "PGRST202" } }, "not_installed"],
    ["RPC 미설치 42883", { data: null, error: { code: "42883" } }, "not_installed"],
    ["서버 오류", { data: null, error: { code: "XX000" } }, "db_error"],
    ["권한 오류", { data: null, error: { code: "42501" } }, "db_error"],
    ["null 응답", { data: null, error: null }, "unexpected"],
    ["undefined 응답", { data: undefined, error: null }, "unexpected"],
    ["문자열 응답", { data: "ok", error: null }, "unexpected"],
    ["배열 응답", { data: [{ ok: true }], error: null }, "unexpected"],
    ["ok 없음", { data: { suspended_centers: 1 }, error: null }, "unexpected"],
    ["ok 가 문자열 'true'", { data: { ok: "true" }, error: null }, "unexpected"],
    ["ok:false 인데 이유 불명", { data: { ok: false }, error: null }, "unexpected"],
    ["ok:false 다른 이유", { data: { ok: false, reason: "other" }, error: null }, "unexpected"],
  ];
  for (const [name, input, kind] of cases) it(`${name} → ${kind}`, () => expect(c(input).kind).toBe(kind));
});

describe("delete-account — 호출 계약", () => {
  it("호출자는 service-role 클라이언트(admin)이며 클라이언트가 계정 id 를 정하지 않는다(서버가 auth.uid 로 찾은 account.id)", () => {
    expect(src).toContain("{ p_account_id: account.id }");
  });
});
