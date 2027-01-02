import { describe, expect, it, vi } from 'vitest';

// 예약 대상 회원·수강권이 서버 행 상한(max-rows)보다 많아도 누락·중복 없이 모두 돌아와야 한다.
let maxRows = 1000;
let total = 0;
const members = () => Array.from({ length: total }, (_, i) => ({ id: `cm${i}`, profile_id: `p${i}`, status: 'active', profiles: { name: `회원${i}`, accounts: { phone: null } } }));
const passes = () => members().flatMap((m, i) => (i % 5 === 0 ? [0, 1] : [0]).map((n) => ({ id: `m${i}-${n}`, profile_id: m.profile_id, product_name: '권', remaining_count: 1 })));

vi.mock('../../lib/supabaseClient', () => ({
  supabase: {
    from: (table: string) => {
      let ids: string[] | null = null;
      const chain = {
        select: () => chain, eq: () => chain, order: () => chain,
        in: (_: string, v: string[]) => { ids = v; return chain; },
        range: async (from: number, to: number) => {
          const rows: { profile_id: string }[] = table === 'center_members' ? members() : passes().filter((p) => ids!.includes(p.profile_id));
          return { data: rows.slice(from, Math.min(to + 1, from + maxRows)), error: null, count: rows.length };
        },
      };
      return chain;
    },
  },
}));

describe('fetchBookableMembers 전량 조회', () => {
  for (const [n, cap] of [[300, 1000], [301, 1000], [500, 1000], [1000, 1000], [1001, 1000], [2500, 1000], [500, 100]] as const) {
    it(`회원 ${n}명, 서버 상한 ${cap}`, async () => {
      total = n; maxRows = cap;
      const { fetchBookableMembers } = await import('../../lib/classes');
      const list = await fetchBookableMembers('c');
      expect(list.length).toBe(n);
      expect(new Set(list.map((x) => x.profileId)).size).toBe(n);
      expect(list.reduce((a, x) => a + x.memberships.length, 0)).toBe(n + Math.ceil(n / 5));
    });
  }
});
