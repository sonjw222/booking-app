import { describe, it, expect } from "vitest";
import { centerRefundErrorMessage, REFUND_RECORD_NOT_READY } from "../../lib/centerRefund";

describe("센터 환불 기록 오류 문구", () => {
  it("SQL 적용 전(함수 없음)에는 준비 중 안내", () => {
    expect(centerRefundErrorMessage({ code: "PGRST202", message: "Could not find the function" })).toBe(REFUND_RECORD_NOT_READY);
  });
  it("서버의 거절 사유는 그대로 보여준다", () => {
    expect(centerRefundErrorMessage({ code: "P0001", message: "환불을 기록할 권한이 없거나 수강권을 찾을 수 없어요" })).toMatch(/권한/);
  });
});
