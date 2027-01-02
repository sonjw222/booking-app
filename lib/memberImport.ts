/*
  회원·보유 수강권 CSV 가져오기 — 파일 해석은 클라이언트, 검증·저장은 서버(manager_import_members).
  원본 파일은 어디에도 저장하지 않는다. 서버 기능 스위치가 꺼져 있거나 함수가 없으면 화면을 열지 않는다.
*/
import { supabase } from "./supabaseClient";
import { krPhoneDigits } from "./krPhone";
import { toCsv } from "./csv";

export const IMPORT_HEADERS = ["이름", "전화번호", "등급", "메모", "수강권명", "전체횟수", "남은횟수", "시작일", "만료일"] as const;
export const MAX_IMPORT_MEMBERS = 500;
export const MAX_IMPORT_FILE_BYTES = 1_000_000;

export function importTemplateCsv(): string {
  return toCsv([...IMPORT_HEADERS], [["홍길동(예시)", "010-0000-0000", "", "", "10회권", "10", "7", "2027-01-01", "2027-06-30"]]);
}

/** 엑셀 한글 저장은 CP949 인 경우가 많다. UTF-8 이 아니면 EUC-KR(CP949)로 읽는다. */
export function decodeCsv(bytes: ArrayBuffer): string {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { return new TextDecoder("euc-kr").decode(bytes); }
}

export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (quoted) throw new Error("따옴표가 닫히지 않은 칸이 있어요");
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim() !== ""));
}

export type ImportPass = { productId: string; total: number | null; remaining: number | null; starts: string | null; expires: string | null };
export type ImportMember = { row: string; name: string; phone: string | null; grade: string | null; memo: string | null; passes: ImportPass[]; profileId?: string };
export type RowError = { line: number; message: string };

/** 2027-01-31, 2027.1.31, 2027/01/31 → 2027-01-31. 없는 날짜는 null. */
export function normalizeDate(v: string): string | null {
  const m = v.trim().match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})\.?$/);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
  return t.toISOString().slice(0, 10);
}

/** 스프레드시트가 앞자리 0을 지운 휴대폰(10xxxxxxxx)은 되돌린다. */
export function normalizePhone(v: string): string | null | undefined {
  const raw = v.trim().replace(/^'/, "");
  if (!raw) return null;
  let d = krPhoneDigits(raw);
  if (/^1[0-9]{8,9}$/.test(d)) d = "0" + d;
  return /^01[0-9]{8,9}$/.test(d) ? d : undefined;
}

/** 헤더 이름으로 열을 찾는다. 이름+전화번호가 같은 줄은 한 회원의 수강권 여러 개로 묶는다. */
export function buildImport(table: string[][], products: { id: string; name: string }[]): { members: ImportMember[]; errors: RowError[] } {
  if (table.length < 2) throw new Error("가져올 내용이 없어요. 첫 줄은 항목 이름이어야 해요");
  const header = table[0].map((h) => h.trim());
  const col = (name: string) => header.indexOf(name);
  if (col("이름") < 0) throw new Error("'이름' 열이 필요해요. 양식을 내려받아 확인해주세요");

  const members: ImportMember[] = [];
  const byKey = new Map<string, ImportMember>();
  const errors: RowError[] = [];
  const bad = new Set<string>();

  table.slice(1).forEach((cells, i) => {
    const line = i + 2;
    const get = (name: string) => (col(name) < 0 ? "" : (cells[col(name)] ?? "").trim());
    const name = get("이름");
    const phone = normalizePhone(get("전화번호"));
    const key = `${name}\u0000${phone ?? ""}`;
    const fail = (message: string) => { errors.push({ line, message }); if (name) bad.add(key); };
    if (!name) return fail("이름이 비어 있어요");
    if (phone === undefined) return fail("전화번호 형식이 올바르지 않아요");

    let pass: ImportPass | null = null;
    const productName = get("수강권명");
    if (productName) {
      const found = products.filter((p) => p.name.trim() === productName);
      if (found.length !== 1) return fail(found.length ? "같은 이름의 수강권 상품이 여러 개예요" : "없는 수강권 상품이에요");
      const num = (label: string) => { const v = get(label); return v === "" ? null : /^\d+$/.test(v) ? Number(v) : NaN; };
      const total = num("전체횟수"), remaining = num("남은횟수");
      if (Number.isNaN(total) || Number.isNaN(remaining)) return fail("횟수는 0 이상의 숫자로 입력해주세요");
      const date = (label: string) => { const v = get(label); return v === "" ? null : normalizeDate(v) ?? undefined; };
      const starts = date("시작일"), expires = date("만료일");
      if (starts === undefined || expires === undefined) return fail("날짜 형식이 올바르지 않아요 (예: 2027-01-31)");
      pass = { productId: found[0].id, total, remaining, starts, expires };
    } else if (get("전체횟수") || get("남은횟수") || get("만료일")) {
      return fail("수강권 정보를 옮기려면 '수강권명'이 필요해요");
    }

    let member = byKey.get(key);
    if (!member) {
      member = { row: String(line), name, phone, grade: get("등급") || null, memo: get("메모") || null, passes: [] };
      byKey.set(key, member); members.push(member);
    }
    if (pass) member.passes.push(pass);
  });

  // 한 회원의 줄 중 하나라도 잘못되면 그 회원 전체를 보류한다(일부 수강권만 옮겨지지 않게).
  const ok = members.filter((m) => !bad.has(`${m.name}\u0000${m.phone ?? ""}`));
  if (ok.length > MAX_IMPORT_MEMBERS) throw new Error(`한 번에 ${MAX_IMPORT_MEMBERS}명까지 가져올 수 있어요. 파일을 나눠주세요`);
  return { members: ok, errors };
}

export type ImportRowResult = { row: string; status: "created" | "matched" | "duplicate" | "error"; message: string | null; passes: ("created" | "duplicate")[] };
export type ImportResult = { dryRun: boolean; replayed: boolean; rows: ImportRowResult[] };
export const IMPORT_STATUS_LABEL: Record<ImportRowResult["status"], string> = {
  created: "새 회원", matched: "기존 회원", duplicate: "중복 후보(제외)", error: "오류",
};

export function importResultCsv(members: ImportMember[], result: ImportResult, errors: RowError[]): string {
  const names = new Map(members.map((m) => [m.row, m.name]));
  return toCsv(["줄", "이름", "결과", "안내"], [
    ...result.rows.map((r) => [r.row, names.get(r.row) ?? "", IMPORT_STATUS_LABEL[r.status], r.message ?? ""]),
    ...errors.map((e) => [e.line, "", "오류(전송 안 함)", e.message]),
  ]);
}

export async function isImportEnabled(): Promise<boolean> {
  const results = await Promise.all(["member_import", "offline_members"].map((p_key) => supabase.rpc("center_ops_enabled", { p_key })));
  return results.every((r) => !r.error && r.data === true);
}

export async function fetchImportProducts(centerId: string): Promise<{ id: string; name: string }[]> {
  const { data, error } = await supabase.from("products").select("id, name").eq("center_id", centerId).eq("product_kind", "pass");
  if (error) throw new Error("수강권 상품을 불러오지 못했어요: " + error.message);
  return data ?? [];
}

export async function runImport(centerId: string, members: ImportMember[], reason: string, requestKey: string, dryRun: boolean): Promise<ImportResult> {
  const { data, error } = await supabase.rpc("manager_import_members", {
    p_center_id: centerId, p_rows: members, p_reason: reason, p_request_key: requestKey, p_dry_run: dryRun,
  });
  if (error) throw new Error(error.message);
  return data as ImportResult;
}
