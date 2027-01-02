/* G-3: DOMPurify 지연 로딩 before/after 측정. 목 Supabase(+고정 지연), 모바일 에뮬레이션, 4x CPU, Fast4G, cold(새 컨텍스트).
   before/after 서버를 같은 run 안에서 번갈아 측정해 환경 드리프트를 줄인다. 결과는 PERF_OUT(json)로 저장. */
import { test } from "@playwright/test";
import fs from "node:fs";
import { INIT_SCRIPT, newContext, setup, throttle } from "../../performance-patch-20261223/experiments/support";

const RUNS = Number(process.env.PERF_RUNS ?? 7);
const SERVERS = { before: `http://localhost:${process.env.PORT_BEFORE ?? 3602}`, after: `http://localhost:${process.env.PORT_AFTER ?? 3601}` } as const;
const ROUTES = [
  { key: "home", path: "/", role: "member" as const, firstUse: false },
  { key: "search", path: "/search", role: "member" as const, firstUse: false },
  { key: "center-reviews", path: "/center/c-near", role: "member" as const, firstUse: true },
  { key: "center-noreviews", path: "/center/c-near", role: "member" as const, firstUse: false, noReviews: true },
];
const CONTENT = (i: number) => `<p><b>정말 좋아요 ${i}</b> 선생님이 <span style="color:#7B2D3B;font-size:16px">친절</span>해요<br>또 올게요</p><script>alert(1)</script>`;
const REVIEW_ROWS = Array.from({ length: 12 }, (_, i) => ({
  id: `rv-${i}`, profile_id: `pf-${i}`, rating: 5 - (i % 3), content: CONTENT(i), photos: null, reply: null,
  created_at: new Date(Date.now() - i * 86400_000).toISOString(), profiles: { name: `회원${i}`, nickname: null },
}));

const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };

test("dompurify lazy before/after", async ({ browser }) => {
  const out: Record<string, unknown>[] = [];
  for (const r of ROUTES) for (let run = 1; run <= RUNS; run++) for (const variant of ["before", "after"] as const) {
    const ctx = await newContext(browser);
    await ctx.addInitScript(INIT_SCRIPT);
    // 첫 .review-content가 DOM에 생긴 시각(navigationStart 기준)
    await ctx.addInitScript(`(() => { const mo = new MutationObserver(() => { const e = document.querySelector('.review-content'); if (e && e.textContent) { window.__reviewAt = performance.now(); mo.disconnect(); } }); document.addEventListener('DOMContentLoaded', () => mo.observe(document.documentElement, { childList: true, subtree: true })); })();`);
    const page = await ctx.newPage();
    await setup(page, r.role, { noReviews: (r as { noReviews?: boolean }).noReviews });
    if (r.firstUse) {
      await page.route("**/*.supabase.co/rest/v1/center_reviews**", async (route) => {
        if (route.request().method() === "HEAD") return route.fallback();
        const wantsObject = (route.request().headers()["accept"] ?? "").includes("vnd.pgrst.object");
        if (wantsObject) return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "null" });
        const sel = new URL(route.request().url()).searchParams.get("select") ?? "";
        if (!sel.includes("content")) return route.fallback(); // 통계용 select는 기존 목 유지
        await new Promise((x) => setTimeout(x, 100));
        return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-expose-headers": "*" }, body: JSON.stringify(REVIEW_ROWS) });
      });
    }
    const cdp = await throttle(page);
    await page.goto(SERVERS[variant] + r.path, { waitUntil: "load" });
    let clickToReviewMs: number | null = null;
    if (r.firstUse) {
      // 후기 탭은 클릭해야 렌더된다. load 직후 바로 클릭해 "처음 여는 시점"의 지연을 측정한다.
      const t0 = await page.evaluate(() => performance.now());
      await page.getByRole("button", { name: "후기" }).first().click();
      await page.waitForSelector(".review-content", { timeout: 10000 }).catch(() => {});
      const t1 = await page.evaluate(() => performance.now());
      clickToReviewMs = t1 - t0;
    }
    await page.waitForTimeout(r.firstUse ? 1500 : 2000);
    const m = await page.evaluate(() => {
      const w = window as unknown as { __perf: { lcp: number; fcp: number; cls: number }; __reviewAt?: number };
      const res = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      const js = res.filter((e) => /\.js(\?|$)/.test(e.name));
      const purifyChunk = js.filter((e) => /dompurify/i.test(e.name)).length;
      return {
        fcp: w.__perf.fcp, lcp: w.__perf.lcp, cls: w.__perf.cls, reviewAt: w.__reviewAt ?? null,
        jsKB: js.reduce((a, e) => a + e.transferSize, 0) / 1024, jsEncKB: js.reduce((a, e) => a + e.encodedBodySize, 0) / 1024, jsN: js.length,
        reviewNodes: document.querySelectorAll(".review-content").length,
        unsafe: document.querySelectorAll(".review-content script,.review-content img").length,
        purifyChunk,
      };
    });
    out.push({ route: r.key, variant, run, clickToReviewMs, ...m });
    await cdp.detach().catch(() => {});
    await ctx.close();
  }
  fs.writeFileSync(process.env.PERF_OUT ?? "dompurify-lazy-raw.json", JSON.stringify(out, null, 1));
  for (const r of ROUTES) for (const v of ["before", "after"]) {
    const rows = out.filter((o) => o.route === r.key && o.variant === v) as Record<string, number>[];
    const f = (k: string) => med(rows.map((x) => x[k]).filter((x) => x != null)).toFixed(1);
    console.log(r.key, v, "jsKB", f("jsKB"), "fcp", f("fcp"), "lcp", f("lcp"), "reviewAt", rows[0]?.reviewAt == null ? "n/a" : f("reviewAt"), "click->review", f("clickToReviewMs"));
  }
});
