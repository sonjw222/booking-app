import { describe, expect, it } from "vitest";
import { runBulk } from "../../lib/memberBulk";

describe("회원 일괄 변경", () => {
  it("순서대로 실행하고, 실패해도 계속하며 실패 사유를 모은다", async () => {
    const seen: number[] = [];
    const r = await runBulk([1, 2, 3], async (n) => { seen.push(n); if (n === 2) throw new Error("권한이 없어요"); });
    expect(seen).toEqual([1, 2, 3]);
    expect(r.done).toEqual([1, 3]);
    expect(r.failed).toEqual([{ item: 2, message: "권한이 없어요" }]);
  });
});
