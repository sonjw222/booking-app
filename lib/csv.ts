/*
  CSV 내보내기 공용 헬퍼(회원·매출·정산·운영 장부).
  - UTF-8 BOM(엑셀 한글), RFC 4180 따옴표 처리.
  - 수식 삽입 방어: 엑셀/시트는 따옴표 안이라도 = + - @ 탭 CR 로 시작하는 셀을 수식으로 해석할 수 있어 앞에 ' 를 붙인다.
    순수한 숫자(-5000 같은 환불 금액)는 숫자로 남긴다.
  - 전화번호는 하이픈 표기로 내보내 스프레드시트가 숫자로 바꾸며 앞자리 0을 없애지 않게 한다.
*/
import { krPhoneDigits } from "./krPhone";

const FORMULA_START = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

export function csvCell(value: string | number | null | undefined): string {
  let v = value == null ? "" : String(value);
  if (FORMULA_START.test(v) && !PLAIN_NUMBER.test(v)) v = "'" + v;
  return `"${v.replace(/"/g, '""')}"`;
}

export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  return "\uFEFF" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
}

export function csvPhone(phone: string | null | undefined): string {
  if (!phone) return "";
  const d = krPhoneDigits(phone);
  if (d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  return phone;
}

/** 파일 이름에 쓸 수 없는 문자(센터 이름의 / : 등)를 바꾼다. */
export function safeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").trim() || "export";
}

/** 파일 이름용 오늘 날짜(KST). */
export function csvDateStamp(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export type CsvExportResult = "shared" | "downloaded" | "cancelled";

/*
  파일 저장 — lib/mypage.ts exportIcsString 과 같은 순서. iOS WKWebView는 blob + <a download>를 조용히 무시하므로
  파일 공유(Web Share)를 먼저 쓰고, 네이티브 앱에서 둘 다 불가하면 "내보냈어요"라고 하지 않고 오류를 던진다.
*/
export async function exportCsvFile(csv: string, filename: string): Promise<CsvExportResult> {
  const isNativeApp = typeof window !== "undefined"
    && !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
  if (isNativeApp) {
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    const file = new File([csv], filename, { type: "text/csv" });
    if (typeof nav.share === "function" && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: filename.replace(/\.csv$/i, "") });
        return "shared";
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
      }
    }
    throw new Error("이 앱에서는 파일 저장이 안 돼요. PC나 모바일 브라우저에서 내보내 주세요");
  }
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);   // 바로 해제하면 일부 브라우저가 다운로드를 취소한다
  return "downloaded";
}
