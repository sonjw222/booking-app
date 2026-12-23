import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
const src = readFileSync("app/login/page.tsx", "utf8");
describe("login — remember OFF 저장 실패 시 로그인 시작 차단(PR-2b)", () => {
  it("이메일·소셜 모두 rememberChoiceUnsafe 로 막는다", () => {
    expect(src).toMatch(/function rememberChoiceUnsafe/);
    expect((src.match(/rememberChoiceUnsafe\(rememberMe\)/g) || []).length).toBe(2);
  });
  it("ON 은 기본 정책과 같아 차단하지 않는다", () => {
    expect(src).toMatch(/return !saveRememberMe\(on\) && !on;/);
  });
});
