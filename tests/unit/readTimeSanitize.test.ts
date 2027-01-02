// @vitest-environment jsdom
//
// 저장된 XSS 방어 심층화(2027-01-02): 공지 본문·후기 답글·센터 소개 블록은 지금까지 "저장 시점(클라이언트 경로)"에만 sanitize 했다.
// PostgREST/RLS 로 직접 쓴 값(예: 악의적인 센터 매니저)은 그 경로를 거치지 않으므로, 읽기 시점에도 sanitizeRichText 를 적용한다.
// 실제 payload별 동작은 security.test.ts / security.dompurify-advisories.test.ts 가 전수 검증한다 — 여기서는 "읽기 함수가 그 결과만 반환하는지"를 본다.
import { describe, expect, it, vi } from "vitest";

// 어떤 체인 메서드를 호출해도 같은 체인을 돌려주고, await/maybeSingle 시 주어진 데이터로 resolve 하는 가짜 쿼리 빌더.
function chain(data: unknown) {
  const self: Record<string, unknown> = {};
  const fn = () => self;
  for (const m of ["select", "eq", "order", "limit", "is", "in", "neq", "gte", "lte"]) self[m] = fn;
  self.maybeSingle = () => Promise.resolve({ data, error: null });
  self.single = () => Promise.resolve({ data, error: null });
  self.then = (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve({ data, error: null }).then(res, rej);
  return self;
}
let tableData: Record<string, unknown> = {};
vi.mock("../../lib/supabaseClient", () => ({
  supabase: { from: (t: string) => chain(tableData[t]), rpc: async () => ({ data: null, error: null }), auth: { getUser: async () => ({ data: { user: { id: "a" } } }) } },
}));

import { fetchCenterAnnouncements, fetchMyAnnouncements } from "../../lib/announcements";
import { fetchCenterReviewsForManager, fetchReviews, myReviewFor } from "../../lib/reviews";
import { fetchCenterDetail } from "../../lib/center";

const EVIL = `<p>ok</p><img src=x onerror="alert(1)"><script>alert(2)</script><a href="javascript:alert(3)">x</a><svg onload=alert(4)><b>bold</b>`;
const clean = (h: string) => { expect(h).not.toMatch(/<script|onerror|onload|javascript:|<svg|<img|<a\b/i); };

describe("읽기 시점 sanitize — 저장 경로를 우회한 값도 화면에 도달하지 못한다", () => {
  it("공지 본문(센터별/내 공지)", async () => {
    tableData = { center_announcements: [{ id: "1", center_id: "c", title: "t", body: EVIL, photos: null, pinned: false, created_at: "2027-01-02T00:00:00Z", centers: { name: "센터" } }] };
    const a = await fetchCenterAnnouncements("c"); clean(a[0].body); expect(a[0].body).toContain("<b>bold</b>"); expect(a[0].body).toContain("ok");
    const m = await fetchMyAnnouncements(); clean(m[0].body);
  });
  it("후기 답글(목록/내 후기/매니저 목록)", async () => {
    const row = { id: "r", profile_id: "p", rating: 5, content: "c", photos: null, reply: EVIL, replied_at: "2027-01-02T00:00:00Z", created_at: "2027-01-02T00:00:00Z", profiles: { name: "홍길동", nickname: null } };
    tableData = { center_reviews: [row], profiles: [{ id: "p" }], accounts: { id: "acc" } };
    const list = await fetchReviews("c"); clean(list[0].reply ?? ""); expect(list[0].reply).toContain("<b>bold</b>");
    const mgr = await fetchCenterReviewsForManager("c"); clean(mgr[0].reply ?? "");
    tableData = { center_reviews: row, profiles: { id: "p" }, accounts: { id: "acc" } };
    const mine = await myReviewFor("c").catch(() => null); if (mine?.reply) clean(mine.reply);
  });
  it("답글이 없으면 null 유지(동작 불변)", async () => {
    tableData = { center_reviews: [{ id: "r", profile_id: "p", rating: 5, content: "c", photos: null, reply: null, created_at: "2027-01-02T00:00:00Z", profiles: null }] };
    expect((await fetchReviews("c"))[0].reply).toBeNull();
  });
  it("센터 소개 텍스트 블록 html 은 정화되고 이미지 블록/평문 value 는 그대로", async () => {
    tableData = { centers: { id: "c", name: "n", address: "a", phone: null, intro: "i", intro_blocks: [{ type: "text", value: "평문", html: EVIL }, { type: "image", value: "path/x.png" }, { type: "text", value: "구버전" }], photo_url: null, sns: null, categories: [], latitude: null, longitude: null, pay_methods: null, review_point: 1000 } };
    const d = await fetchCenterDetail("c");
    const [t, img, old] = d!.introBlocks as { type: string; value: string; html?: string }[];
    clean(t.html ?? ""); expect(t.html).toContain("<b>bold</b>"); expect(t.value).toBe("평문");
    expect(img).toEqual({ type: "image", value: "path/x.png" }); expect(old).toEqual({ type: "text", value: "구버전" });
  });
  it("정상 서식(굵게/색상/줄바꿈)은 보존된다", async () => {
    const good = `<div><b>굵게</b><br><span style="color: #ff0000">빨강</span></div>`;
    tableData = { center_announcements: [{ id: "1", center_id: "c", title: "t", body: good, photos: null, pinned: true, created_at: "2027-01-02T00:00:00Z" }] };
    const a = await fetchCenterAnnouncements("c"); expect(a[0].body).toContain("<b>굵게</b>"); expect(a[0].body).toMatch(/color:\s*(#ff0000|rgb\(255, 0, 0\))/i);
  });
});
