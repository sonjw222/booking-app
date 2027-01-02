import { describe, expect, it, vi } from "vitest";

const calls: string[] = [];
const rows = Array.from({ length: 2500 }, (_, i) => ({ id: `r${i}`, status: "attended", classes: { title: "요가", start_time: "2027-01-01T01:00:00Z" }, profiles: { name: `=회원${i}` }, memberships: null }));
vi.mock("../../lib/supabaseClient", () => {
  const query = () => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "order"]) q[m] = () => q;
    for (const m of ["eq", "gte", "lt"]) q[m] = (col: string, v: string) => { calls.push(`${m}:${col}:${v}`); return q; };
    q.range = (a: number, b: number) => Promise.resolve({ data: rows.slice(a, b + 1), count: rows.length, error: null });
    return q;
  };
  return { supabase: { from: query } };
});

import { buildReservationsLedger, kstRange, passesLedger } from "../../lib/ledgerExport";

describe("운영 장부 CSV", () => {
  it("KST 하루 전체를 포함하고 잘못된 기간은 거부한다", () => {
    expect(kstRange("2027-01-01", "2027-01-01")).toEqual({ start: "2026-12-31T15:00:00.000Z", end: "2027-01-01T15:00:00.000Z" });
    expect(() => kstRange("2027-01-02", "2027-01-01")).toThrow("빨라요");
    expect(() => kstRange("2025-01-01", "2027-01-01")).toThrow("1년");
  });
  it("1000건을 넘어도 전부 받고, 센터로 한정하며, 수식 이름을 무력화한다", async () => {
    const l = await buildReservationsLedger("c1", "2027-01-01", "2027-01-31");
    expect(l.count).toBe(2500);
    expect(l.summary).toBe("출석 2500");
    expect(calls).toContain("eq:classes.center_id:c1");
    expect(l.csv).toContain("\"'=회원0\"");
    expect(l.csv).toContain("\"2027-01-01 10:00\"");
  });
  it("만료까지 남은 일수와 상태를 적는다", () => {
    const l = passesLedger([{ id: "m", product_name: "10회권", total_count: 10, remaining_count: 2, starts_at: "2027-01-01", expires_at: "2027-01-13", status: "active", profiles: { name: "가" } }], "2027-01-03");
    expect(l.csv.split("\n")[1]).toBe('"가","10회권","10","2","2027-01-01","2027-01-13","10","사용 중"');
  });
});
