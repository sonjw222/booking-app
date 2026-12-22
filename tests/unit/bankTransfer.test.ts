/*
  계좌이체(무통장입금, bank_transfer) — 노출 정책·fail-closed·문구·소스 계약.
  서버 강제(DB 직접 INSERT 차단 등)는 tests/sql/bank-transfer.test.mjs(PGlite)에서 검증한다.
*/
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const rpcMock = vi.fn();
vi.mock("../../lib/supabaseClient", () => ({ supabase: { rpc: (...a: unknown[]) => rpcMock(...a), from: () => { throw new Error("from() 호출 없음"); } } }));

import { centerAllowsBankTransfer, cleanDepositorName, depositConfirmMessage, fetchBankTransferAvailable, mapDepositGuide, BANK_TRANSFER_UI_ENABLED } from "../../lib/bankTransfer";
import { resolveSelectedPayMethod, visiblePayMethodIds } from "../../lib/payMethods";
import { checkoutCopy } from "../../lib/checkoutCopy";

const ALL = ["card", "kakao", "toss", "transfer", "bank_transfer", "direct"];
const read = (p: string) => readFileSync(p, "utf8");
beforeEach(() => rpcMock.mockReset());

describe("결제수단 노출 — 계좌이체는 확인된 경우에만", () => {
  it("기본(bankTransferAvailable 없음/false): PG OFF 면 직접결제만, 어떤 allowed 에도 bank_transfer 는 안 보인다", () => {
    expect(BANK_TRANSFER_UI_ENABLED).toBe(false);   // 테스트 환경 기본 OFF
    for (const allowed of [null, [], ["bank_transfer"], ["card", "bank_transfer", "direct"]]) {
      expect(visiblePayMethodIds({ pgEnabled: false, allowed, all: ALL })).toEqual(["direct"]);
      expect(visiblePayMethodIds({ pgEnabled: false, allowed, all: ALL, bankTransferAvailable: false })).toEqual(["direct"]);
    }
    expect(visiblePayMethodIds({ pgEnabled: true, allowed: null, all: ALL })).not.toContain("bank_transfer");
    expect(resolveSelectedPayMethod("bank_transfer", ["direct"])).toBe("direct");   // 숨겨진 선택값 보정
  });
  it("확인됨(true): 계좌이체 + 직접결제(센터 pay_methods 가 허용하거나 전체 허용일 때)", () => {
    expect(visiblePayMethodIds({ pgEnabled: false, allowed: null, all: ALL, bankTransferAvailable: true })).toEqual(["bank_transfer", "direct"]);
    expect(visiblePayMethodIds({ pgEnabled: false, allowed: ["bank_transfer", "direct"], all: ALL, bankTransferAvailable: true })).toEqual(["bank_transfer", "direct"]);
    expect(visiblePayMethodIds({ pgEnabled: false, allowed: ["card", "direct"], all: ALL, bankTransferAvailable: true })).toEqual(["direct"]);   // 센터가 허용 안 함
    expect(visiblePayMethodIds({ pgEnabled: true, allowed: null, all: ALL, bankTransferAvailable: true })).toEqual(["card", "kakao", "toss", "transfer", "bank_transfer", "direct"]);
  });
  it("PG 'transfer'(온라인 계좌이체)와 'bank_transfer'(무통장입금)는 서로 대체되지 않는다", () => {
    expect(visiblePayMethodIds({ pgEnabled: false, allowed: ["transfer"], all: ALL, bankTransferAvailable: true })).toEqual(["direct"]);   // transfer 허용 ≠ bank_transfer 허용
    expect(visiblePayMethodIds({ pgEnabled: true, allowed: ["bank_transfer"], all: ALL, bankTransferAvailable: true })).toEqual(["bank_transfer", "direct"]);
    expect(centerAllowsBankTransfer(["transfer"])).toBe(false);
    expect(centerAllowsBankTransfer(null)).toBe(true); expect(centerAllowsBankTransfer([])).toBe(true); expect(centerAllowsBankTransfer(["bank_transfer"])).toBe(true);
  });
});

describe("fetchBankTransferAvailable — fail-closed", () => {
  it("화면 스위치 OFF 면 서버를 호출하지 않고 false", async () => {
    expect(await fetchBankTransferAvailable("c1", false)).toBe(false);
    expect(rpcMock).not.toHaveBeenCalled();
  });
  it("화면 ON 이어도 서버 응답이 true 가 아니면(false·null·오류·예외) false", async () => {
    rpcMock.mockResolvedValueOnce({ data: false, error: null }); expect(await fetchBankTransferAvailable("c1", true)).toBe(false);
    rpcMock.mockResolvedValueOnce({ data: null, error: null }); expect(await fetchBankTransferAvailable("c1", true)).toBe(false);
    rpcMock.mockResolvedValueOnce({ data: true, error: { message: "x" } }); expect(await fetchBankTransferAvailable("c1", true)).toBe(false);
    rpcMock.mockRejectedValueOnce(new Error("network")); expect(await fetchBankTransferAvailable("c1", true)).toBe(false);
    expect(await fetchBankTransferAvailable("", true)).toBe(false);
  });
  it("화면 ON + 서버 true 일 때만 true (센터 id 로 한 번 호출)", async () => {
    rpcMock.mockResolvedValueOnce({ data: true, error: null });
    expect(await fetchBankTransferAvailable("c1", true)).toBe(true);
    expect(rpcMock).toHaveBeenCalledWith("bank_transfer_checkout_available", { p_center_id: "c1" });
  });
});

describe("문구·입력 정리", () => {
  it("계좌이체는 주문 접수형 문구(결제 완료가 아님)", () => {
    const c = checkoutCopy("bank_transfer", "50,000원");
    expect(c.mode).toBe("order_request"); expect(c.button).toContain("주문 접수"); expect(c.button).not.toContain("결제하기"); expect(c.totalLabel).toBe("입금하실 금액");
    expect(checkoutCopy("direct", "1원").button).toBe("주문 접수하기 · 1원");   // 직접결제 불변
    expect(checkoutCopy("card", "1원").mode).toBe("online_pay");
  });
  it("입금자명은 공백 제거·30자 제한", () => {
    expect(cleanDepositorName("  홍길동  ")).toBe("홍길동"); expect(cleanDepositorName("가".repeat(40))).toHaveLength(30);
  });
  it("관리자 입금 확인 문구에 주문번호·회원·상품·금액·입금자명과 되돌릴 수 없다는 경고가 있다", () => {
    const m = depositConfirmMessage({ id: "abcd1234-0000", amount: 50000, productName: "10회권", depositorName: null, memberName: "김회원" });
    for (const t of ["abcd1234", "김회원", "10회권", "50,000원", "(미입력)", "실제 은행 입금 내역", "되돌릴 수 없어요"]) expect(m).toContain(t);
  });
  it("스냅샷이 없는 주문은 입금 안내를 만들지 않는다", () => {
    const base = { id: "o", amount: 1, product_name: "p", status: "pending", depositor_name: null, deposit_guided_at: null };
    expect(mapDepositGuide({ ...base, deposit_bank_name: null, deposit_account_number: null, deposit_account_holder: null })).toBeNull();
    expect(mapDepositGuide({ ...base, deposit_bank_name: "국민", deposit_account_number: "1-2", deposit_account_holder: "홍" })?.accountNumber).toBe("1-2");
  });
});

describe("소스 계약(정적) — OFF 정책·직접결제·PG 보호", () => {
  const checkout = read("app/checkout/page.tsx"), cart = read("app/cart/page.tsx"), orders = read("lib/orders.ts"), mgr = read("app/manager/orders/page.tsx"), home = read("app/manager/page.tsx");
  it("Checkout·장바구니는 서버 확인 결과(bankTransferAvailable)가 있어야만 계좌이체를 목록에 넣고, 기본값은 false", () => {
    for (const s of [checkout, cart]) { expect(s).toContain("useState(false)"); expect(s).toContain("fetchBankTransferAvailable("); expect(s).toContain("bankTransferAvailable"); }
  });
  it("계좌이체 접수는 직접결제와 같은 pending 접수 경로(PG provider 없음)이며 PG 승인·billing 호출이 없다", () => {
    const branch = checkout.slice(checkout.indexOf('if (effectivePayMethod === "direct" || effectivePayMethod === BANK_TRANSFER_METHOD_ID) {'), checkout.indexOf("// 나머지(카드/카카오페이/토스페이/계좌이체)"));
    expect(branch).toContain("await createOrder({"); expect(branch).not.toContain("provider:"); expect(branch).not.toMatch(/requestReturnToken|prepare|confirm/);
  });
  it("주문 생성은 입금계좌 스냅샷·확인자 필드를 클라이언트가 보내지 않는다(입금자명만)", () => {
    const create = orders.slice(orders.indexOf("export async function createOrder"), orders.indexOf("// 계좌이체 컬럼(SQL 2)"));
    expect(create).toContain("depositor_name"); expect(create).not.toMatch(/deposit_(bank_name|account_number|account_holder|guided_at|confirmed)/);
  });
  it("관리자 화면은 입금 확인 대화상자(depositConfirmMessage) 뒤에만 발급하고 버튼 문구가 다르다", () => {
    expect(mgr).toContain("depositConfirmMessage("); expect(mgr).toContain("입금 확인 후 수강권 발급");
    expect(mgr.indexOf("globalThis.appConfirm(message)")).toBeLessThan(mgr.indexOf('updateOrderStatus(o.id, "done")'));
  });
  it("매니저 홈의 입금계좌 메뉴는 화면 스위치가 꺼져 있으면 렌더되지 않는다", () => {
    expect(home).toMatch(/BANK_TRANSFER_UI_ENABLED && activeCenter && \(activeCenter\.isOwner/);
    expect(read("app/manager/deposit-account/page.tsx")).toContain("if (!BANK_TRANSFER_UI_ENABLED)");
  });
  it("PG 보호: NICEPAY 준비·승인 서버 코드와 카드 결제 OFF 정책 파일은 이 기능에서 수정하지 않았다(계좌이체 문자열 없음)", () => {
    for (const f of ["lib/launchPolicy.ts", "app/api/payments/nicepay/prepare/route.ts"]) { let src = ""; try { src = read(f); } catch { continue; } expect(src).not.toContain("bank_transfer"); }
  });
});
