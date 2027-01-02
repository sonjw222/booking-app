import { describe, expect, it, vi } from "vitest";

vi.mock("../../lib/supabaseClient", () => ({ supabase: {} }));

import { IMPORT_HEADERS, buildImport, decodeCsv, importTemplateCsv, normalizeDate, normalizePhone, parseCsv } from "../../lib/memberImport";

const products = [{ id: "p1", name: "10회권" }];
const table = (...rows: string[][]) => [[...IMPORT_HEADERS], ...rows];
const row = (name: string, phone = "", product = "", total = "", remaining = "", expires = "") => [name, phone, "", "", product, total, remaining, "", expires];

describe("회원 가져오기 CSV", () => {
  it("따옴표·쉼표·줄바꿈·BOM·CRLF 를 해석한다", () => {
    expect(parseCsv('\uFEFF이름,메모\r\n"a,b","줄1\n""줄2"""\r\n\r\n')).toEqual([["이름", "메모"], ["a,b", '줄1\n"줄2"']]);
    expect(() => parseCsv('a\n"b')).toThrow("따옴표");
  });
  it("CP949 파일도 읽는다", () => {
    expect(decodeCsv(new Uint8Array([0xc0, 0xcc, 0xb8, 0xa7]).buffer)).toBe("이름");
  });
  it("전화번호의 사라진 0을 복원하고 잘못된 값·없는 날짜는 거부한다", () => {
    expect(normalizePhone("1000001111")).toBe("01000001111");
    expect(normalizePhone("010-0000-1111")).toBe("01000001111");
    expect(normalizePhone("")).toBeNull();
    expect(normalizePhone("02-123-4567")).toBeUndefined();
    expect(normalizeDate("2027.1.5")).toBe("2027-01-05");
    expect(normalizeDate("2027-02-30")).toBeNull();
  });
  it("같은 사람의 줄은 수강권 여러 개로 묶고, 한 줄이라도 틀리면 그 사람 전체를 보류한다", () => {
    const r = buildImport(table(
      row("가", "01000000001", "10회권", "10", "3", "2027-12-31"),
      row("가", "010-0000-0001", "10회권", "10", "10", "2028-12-31"),
      row("나", "01000000001"),
      row("다", "01000000002", "10회권", "10", "1"),
      row("다", "01000000002", "없는권"),
      row(""),
    ), products);
    expect(r.members.map((m) => [m.name, m.passes.length])).toEqual([["가", 2], ["나", 0]]);
    expect(r.errors.map((e) => e.line)).toEqual([6, 7]);
  });
  it("500명을 넘기면 거부하고, 양식은 그대로 다시 읽힌다", () => {
    expect(() => buildImport(table(...Array.from({ length: 501 }, (_, i) => row(`회원${i}`))), products)).toThrow("500명");
    expect(buildImport(parseCsv(importTemplateCsv()), products).members).toHaveLength(1);
  });
});
