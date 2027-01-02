/* CSV 내보내기(Batch B): 수식 삽입 방어, 따옴표·줄바꿈, 전화번호 앞자리 0, 회원·매출·정산 출력, 네이티브 앱 저장 경로. 합성 데이터만 쓴다. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { csvCell, csvDateStamp, csvPhone, exportCsvFile, safeFileName, toCsv } from "../../lib/csv";
import { membersToCsv, type CenterMember } from "../../lib/members";
import { paymentsToCsv, SALE_TYPE_LABEL, type PaymentRow } from "../../lib/sales";
import { toSettlementCsv } from "../../lib/settlementAccounts";

afterEach(() => vi.unstubAllGlobals());

describe("csvCell", () => {
  it.each(["=1+1", "+821012345678", "-2+3", "@SUM(A1)", "\t=1", "\r=1"])("수식으로 해석될 수 있는 %j 앞에 작은따옴표를 붙인다", (v) => {
    expect(csvCell(v)).toBe(`"'${v}"`);
  });
  it("음수·소수 금액은 숫자로 남긴다", () => {
    expect(csvCell("-5000")).toBe('"-5000"');
    expect(csvCell(-12.5)).toBe('"-12.5"');
  });
  it("따옴표·쉼표·줄바꿈을 한 셀에 담고, 빈 값은 빈 셀", () => {
    expect(csvCell('가,나 "다"\n라')).toBe('"가,나 ""다""\n라"');
    expect(csvCell(null)).toBe('""');
  });
  it("BOM 으로 시작한다", () => { expect(toCsv(["이름"], [["가"]])).toBe('\uFEFF"이름"\n"가"'); });
});

describe("csvPhone / safeFileName / csvDateStamp", () => {
  it("숫자만 있거나 +82 표기여도 0으로 시작하는 하이픈 형식", () => {
    expect(csvPhone("01012345678")).toBe("010-1234-5678");
    expect(csvPhone("+82 10-1234-5678")).toBe("010-1234-5678");
    expect(csvPhone("0111234567")).toBe("011-123-4567");
    expect(csvPhone(null)).toBe("");
    expect(csvPhone("내선 12")).toBe("내선 12");
  });
  it("파일 이름에 못 쓰는 문자를 바꾼다", () => { expect(safeFileName('A/B:센터*?')).toBe("A_B_센터_"); });
  it("날짜는 KST 기준", () => { expect(csvDateStamp(new Date("2027-01-02T15:30:00Z"))).toBe("2027-01-03"); });
});

const member = (over: Partial<CenterMember>): CenterMember => ({
  id: "m", profileId: "p", name: "회원", phone: "01000000000", address: null, gradeId: null, gradeName: null, gradeColor: null,
  registeredAt: "2027-01-01", lastAttendedAt: null, appLinked: true, phoneRegistered: true, memo: "=HYPERLINK(\"x\")",
  status: "expired", hasPass: false, passName: null, remainingCount: null, expiresAt: null, ...over,
});

describe("membersToCsv", () => {
  it("수강권이 없는 회원의 만료일은 '무제한'이 아니라 빈 칸, 만료일 없는 수강권은 '무제한'", () => {
    const lines = membersToCsv([member({}), member({ hasPass: true })], ["expiresAt", "phone", "memo"]).split("\n");
    expect(lines[1]).toBe('"","010-0000-0000","\'=HYPERLINK(""x"")"');
    expect(lines[2].startsWith('"무제한"')).toBe(true);
  });
});

describe("paymentsToCsv", () => {
  const row = (saleType: string): PaymentRow => ({
    id: "1", profileName: "@회원", saleType, productName: null, cardAmount: 0, cashAmount: 0, transferAmount: 0, pointAmount: 0,
    directAmount: 7000, totalAmount: 7000, unpaidAmount: 0, trainerName: null, paidAt: "2027-01-01", paidAtFull: "2027-01-01 10:00", memo: null,
  } as PaymentRow);
  it("화면과 같은 구분 이름을 쓰고 직접결제 금액 열을 낼 수 있다", () => {
    for (const [key, label] of Object.entries(SALE_TYPE_LABEL)) {
      expect(paymentsToCsv([row(key)], ["saleType"])).toContain(`"${label}"`);
    }
    expect(paymentsToCsv([row("new")], ["profileName", "directAmount"]).split("\n")[1]).toBe('"\'@회원","7000"');
  });
});

describe("toSettlementCsv", () => {
  it("예금주·센터명의 수식 시작 문자도 막는다", () => {
    const csv = toSettlementCsv([{ bankName: "은행", accountNumber: "1-2", accountHolderName: "=A1", totalAmount: 100, centerName: "+센터" } as never]);
    expect(csv).toContain('"\'=A1"');
    expect(csv).toContain('"\'+센터"');
  });
});

describe("exportCsvFile (네이티브 앱)", () => {
  const native = () => vi.stubGlobal("window", { Capacitor: { isNativePlatform: () => true } });
  it("파일 공유를 지원하면 공유한다", async () => {
    native();
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { share, canShare: () => true });
    await expect(exportCsvFile("a", "x.csv")).resolves.toBe("shared");
    expect(share.mock.calls[0][0].files[0].name).toBe("x.csv");
  });
  it("지원하지 않으면 성공한 척하지 않고 오류", async () => {
    native();
    vi.stubGlobal("navigator", {});
    await expect(exportCsvFile("a", "x.csv")).rejects.toThrow("브라우저에서 내보내");
  });
});
