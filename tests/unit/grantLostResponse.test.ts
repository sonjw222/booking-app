import { describe, it, expect, vi, beforeEach } from "vitest";

const rpc = vi.fn();
const from = vi.fn();
vi.mock("../../lib/supabaseClient", () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a), from: (...a: unknown[]) => from(...a) } }));

import { grantProductToMember, GRANT_RESULT_UNKNOWN } from "../../lib/sales";

const input = { centerId: "c", profileId: "p", productId: "pr", productName: "10회권", price: 100000, payMethod: "cash" as const, paidAt: "2027-01-02T00:00:00Z" };

describe("수강권 지급 — 응답 유실", () => {
  beforeEach(() => { rpc.mockReset(); from.mockReset(); });
  it("응답을 못 받으면(오류 코드 없음) 다시 누르기 전에 확인하라고 안내하고, 레거시 경로로 재지급하지 않는다", async () => {
    rpc.mockResolvedValue({ error: { code: "", message: "TypeError: Failed to fetch" } });
    await expect(grantProductToMember(input)).rejects.toThrow(GRANT_RESULT_UNKNOWN);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(from).not.toHaveBeenCalled();
  });
  it("서버가 거절한 오류는 그 사유를 그대로 보여준다", async () => {
    rpc.mockResolvedValue({ error: { code: "P0001", message: "수강권을 지급할 권한이 없어요" } });
    await expect(grantProductToMember(input)).rejects.toThrow("권한이 없어요");
  });
});
