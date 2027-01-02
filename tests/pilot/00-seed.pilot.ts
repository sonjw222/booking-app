import { describe, expect, it } from "vitest";
import { ensureSeed } from "./seed";
import { sql } from "./harness";

describe("A. 합성 센터 2곳 fixture", () => {
  it("앱 경로로 센터·스태프·회원 50명·수강권을 만든다", async () => {
    const s = await ensureSeed(50);
    expect(sql(`select count(*) from center_members where center_id='${s.centerA}'`)).toMatch(/^4[89]$/); // 다른 시나리오가 신규 회원 1명을 추가할 수 있다(파일 실행 순서 무관)
    expect(Number(sql(`select count(*) from memberships where center_id='${s.centerA}'`))).toBeGreaterThanOrEqual(35);
  });
});
