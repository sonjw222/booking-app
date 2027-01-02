/* 회원 상세 조회의 센터 한정·병렬·오류 전파와 중복 등록 안내(Batch A). 메모리 fixture만 사용한다(네트워크 없음). */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Q = { table: string; eqs: [string, unknown][] };
const state = { queries: [] as Q[], failTable: null as string | null, inFlight: 0, maxInFlight: 0, insertError: null as { code: string; message: string } | null };

async function respond(table: string) {
  state.inFlight++; state.maxInFlight = Math.max(state.maxInFlight, state.inFlight);
  await new Promise((r) => setTimeout(r, 0));
  state.inFlight--;
  if (state.failTable === table) return { data: null, error: { message: "boom", code: "XX000" } };
  return { data: table === "profiles" ? null : [], error: null };
}

vi.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from(table: string) {
      const q: Q = { table, eqs: [] };
      state.queries.push(q);
      const chain: Record<string, unknown> = {};
      for (const m of ["select", "order", "limit", "in", "range"]) chain[m] = () => chain;
      chain.eq = (c: string, v: unknown) => { q.eqs.push([c, v]); return chain; };
      chain.maybeSingle = () => (table === "center_members" ? Promise.resolve({ data: null, error: null }) : respond(table));
      chain.insert = () => Promise.resolve({ error: state.insertError });
      chain.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => respond(table).then(res, rej);
      return chain;
    },
    rpc: (fn: string) => respond(fn),
  },
}));

import { addMemberToCenter, fetchMemberDetail } from "../../lib/members";

beforeEach(() => { state.queries = []; state.failTable = null; state.maxInFlight = 0; state.insertError = null; });

describe("fetchMemberDetail", () => {
  it("예약·진도·결제·수강권 조회를 모두 보고 있는 센터로 한정한다", async () => {
    await fetchMemberDetail("p1", "c1");
    const column: Record<string, string> = {
      reservations: "classes.center_id", progress_records: "progress_categories.center_id", payments: "center_id", memberships: "center_id",
    };
    for (const [table, col] of Object.entries(column)) {
      expect(state.queries.find((q) => q.table === table)?.eqs).toContainEqual([col, "c1"]);
    }
  });

  it("서로 독립인 조회 6건을 동시에 보낸다", async () => {
    await fetchMemberDetail("p1", "c1");
    expect(state.maxInFlight).toBe(6);
  });

  it.each(["reservations", "progress_records", "payments", "memberships", "profiles", "fetch_member_phones_safe"])(
    "%s 조회가 실패하면 빈 내역으로 보이지 않게 던진다", async (table) => {
      state.failTable = table;
      await expect(fetchMemberDetail("p1", "c1")).rejects.toThrow("회원 상세를 불러오지 못했어요");
    });
});

describe("addMemberToCenter", () => {
  it("동시 등록으로 UNIQUE에 걸려도 '이미 등록된 회원'으로 안내한다", async () => {
    state.insertError = { code: "23505", message: "duplicate key value violates unique constraint" };
    await expect(addMemberToCenter("c1", "p1")).rejects.toThrow("이미 등록된 회원이에요");
  });
});
