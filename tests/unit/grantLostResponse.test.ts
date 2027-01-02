// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";

const rpc = vi.fn();
const from = vi.fn();
vi.mock("../../lib/supabaseClient", () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a), from: (...a: unknown[]) => from(...a) } }));

import { grantProductToMember, registerPayment, GRANT_RESULT_UNKNOWN, GRANT_RETRY_SAFE } from "../../lib/sales";
import { pendingRequest } from "../../lib/grantRequest";

const input = { centerId: "c", profileId: "p", productId: "pr", productName: "10회권", price: 100000, payMethod: "cash" as const, paidAt: "2027-01-02T00:00:00Z" };
const lost = { data: null, error: { code: "", message: "TypeError: Failed to fetch" } };
const missing = { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
const ok = (replayed: boolean) => ({ data: { replayed }, error: null });
const ids = () => rpc.mock.calls.map((c) => (c[1] as { p_request_id: string }).p_request_id);

beforeEach(() => { rpc.mockReset(); from.mockReset(); localStorage.clear(); });

describe("수강권 지급 — 요청 식별값", () => {
  it("응답 유실 후 같은 내용 재시도는 같은 id, 성공 뒤의 새 지급은 새 id", async () => {
    rpc.mockResolvedValueOnce(lost).mockResolvedValueOnce(ok(true)).mockResolvedValueOnce(ok(false));
    await expect(grantProductToMember(input)).rejects.toThrow(GRANT_RETRY_SAFE);
    expect(await grantProductToMember({ ...input, paidAt: "2027-01-02T00:05:00Z" })).toEqual({ replayed: true });
    expect(await grantProductToMember(input)).toEqual({ replayed: false });
    const [a, b, c] = ids();
    expect(b).toBe(a);
    expect(c).not.toBe(a);
  });
  it("내용이 다른 지급·다른 회원은 다른 id", async () => {
    rpc.mockResolvedValue(lost);
    for (const v of [input, { ...input, price: 90000 }, { ...input, profileId: "q" }]) await expect(grantProductToMember(v)).rejects.toThrow();
    expect(new Set(ids()).size).toBe(3);
  });
  it("앱을 다시 켜도(메모리 초기화) 저장된 id 를 쓴다. 24시간이 지나면 새 id", () => {
    const first = pendingRequest(["x"], 1000);
    expect(pendingRequest(["x"], 2000).id).toBe(first.id);
    expect(localStorage.length).toBe(1);
    expect(pendingRequest(["x"], 1000 + 25 * 3600 * 1000).id).not.toBe(first.id);
  });
  it("서버가 거절하면 사유를 보여주고 id 를 버린다", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "수강권을 지급할 권한이 없어요" } });
    await expect(grantProductToMember(input)).rejects.toThrow("권한이 없어요");
    expect(localStorage.length).toBe(0);
  });
  it("SQL 적용 전: 기존 RPC 로 지급하고, 거기서 응답을 잃으면 확인 안내(레거시 재지급 없음)", async () => {
    rpc.mockResolvedValueOnce(missing).mockResolvedValueOnce(lost);
    await expect(grantProductToMember(input)).rejects.toThrow(GRANT_RESULT_UNKNOWN);
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(["manager_grant_product_once", "manager_grant_product"]);
    expect(from).not.toHaveBeenCalled();
  });
});

describe("결제 등록 — 요청 식별값", () => {
  const pay = { centerId: "c", profileId: "p", saleType: "new", productId: "pr", productName: "10회권", productCount: 10, cardAmount: 0, cashAmount: 100000, transferAmount: 0, pointAmount: 0, unpaidAmount: 0, paidAt: "2027-01-02" };
  it("발급과 매출을 한 RPC 로 보내고 재시도는 같은 id", async () => {
    rpc.mockResolvedValueOnce(lost).mockResolvedValueOnce(ok(true));
    await expect(registerPayment(pay)).rejects.toThrow(GRANT_RETRY_SAFE);
    expect(await registerPayment(pay)).toEqual({ replayed: true });
    expect(ids()[1]).toBe(ids()[0]);
    expect(from).not.toHaveBeenCalled();
    const args = rpc.mock.calls[0][1] as { p_payment: { total_amount: number }; p_memberships: { main: boolean }[] };
    expect(args.p_payment.total_amount).toBe(100000);
    expect(args.p_memberships.map((m) => m.main)).toEqual([true]);
  });
  it("환불 등록은 음수 금액이고 수강권을 만들지 않는다", async () => {
    rpc.mockResolvedValue(ok(false));
    await registerPayment({ ...pay, saleType: "refund" });
    const args = rpc.mock.calls[0][1] as { p_payment: { total_amount: number; cash_amount: number }; p_memberships: unknown[] };
    expect([args.p_payment.total_amount, args.p_payment.cash_amount, args.p_memberships.length]).toEqual([-100000, -100000, 0]);
  });
});
