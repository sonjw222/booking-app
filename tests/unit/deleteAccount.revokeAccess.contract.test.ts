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
  it("SQL 미적용(함수 없음: PGRST202/42883)일 때만 기존 동작으로 계속하고, 다른 오류는 탈퇴를 막는다(500)", () => {
    const i = at("revoke.error");
    const block = src.slice(i, i + 700);
    expect(block).toContain('"PGRST202"'); expect(block).toContain('"42883"');
    expect(block).toMatch(/return json\(\{ error: `권한 정리 중 문제가 발생했어요/);
    expect(block).toContain("500");
  });
  it("호출자는 service-role 클라이언트(admin)이며 클라이언트가 계정 id 를 정하지 않는다(서버가 auth.uid 로 찾은 account.id)", () => {
    expect(src).toContain("{ p_account_id: account.id }");
  });
});
