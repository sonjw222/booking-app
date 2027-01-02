/*
  Batch A 측정(mock, 실제 DB 아님): 회원 30~2,000명에서 목록 1회 조회의 요청 수, 그리고 요청당 고정 지연을 둔 상세 조회 시간.
  실행: npx vitest run --config tests/perf/vitest.config.ts   (수정 전 비교는 lib/ 를 기준 커밋으로 바꿔 같은 파일을 실행)
*/
import { it, vi } from "vitest";

const LATENCY_MS = 40;
const state = { members: 0, requests: 0 };
const sleep = () => new Promise((r) => setTimeout(r, LATENCY_MS));

vi.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from(table: string) {
      let range: [number, number] = [0, 999];
      let ids: string[] | null = null;
      let count = false;
      const chain: Record<string, unknown> = {};
      for (const m of ["order", "limit", "eq"]) chain[m] = () => chain;
      chain.select = (_s: string, o?: { count?: string }) => { count = !!o?.count; return chain; };
      chain.in = (_c: string, v: string[]) => { ids = v; return chain; };
      chain.range = (a: number, b: number) => { range = [a, b]; return chain; };
      const run = async () => {
        state.requests++; await sleep();
        let rows: unknown[] = [];
        if (table === "center_members") rows = Array.from({ length: state.members }, (_, i) => ({
          id: `m${i}`, profile_id: `p${i}`, grade_id: null, registered_at: "2027-01-01", last_attended_at: null,
          app_linked: true, memo: null, status: "active", profiles: { name: "회원", account_id: "a", accounts: null }, member_grades: null,
        }));
        if (table === "memberships" && ids) rows = (ids as string[]).map((p) => ({ id: `s${p}`, profile_id: p, product_name: "10회", remaining_count: 5, expires_at: "2099-01-01", pass_type: "count", status: "active" }));
        const total = rows.length;
        return { data: table === "profiles" ? null : rows.slice(range[0], range[1] + 1), error: null, count: count ? total : null };
      };
      chain.maybeSingle = run; chain.single = run;
      chain.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => run().then(res, rej);
      return chain;
    },
    rpc: async () => { state.requests++; await sleep(); return { data: [], error: null }; },
  },
}));

import { fetchMemberBase, fetchMemberDetail } from "../../lib/members";

it("measure", { timeout: 60_000 }, async () => {
  for (const n of [30, 100, 300, 500, 1000, 2000]) {
    state.members = n; state.requests = 0;
    const t = performance.now();
    await fetchMemberBase("c1");
    console.log(`list members=${n} requests=${state.requests} ms=${Math.round(performance.now() - t)}`);
  }
  const times: number[] = [];
  for (let i = 0; i < 5; i++) { state.requests = 0; const t = performance.now(); await fetchMemberDetail("p1", "c1"); times.push(performance.now() - t); }
  times.sort((a, b) => a - b);
  console.log(`detail requests=${state.requests} medianMs=${Math.round(times[2])} latencyPerRequest=${LATENCY_MS}`);
});
