/* PERF-010 시각 QA: 종목 8/9개, 모바일·데스크톱, 라이트·다크 홈 스크린샷 (PERF_TAG=before|after) */
import { test } from "@playwright/test";
import fs from "node:fs"; import path from "node:path";
import { setup } from "./support";
const TAG = process.env.PERF_TAG ?? "after";
const mk = (n: number) => ["피겨스케이팅", "필라테스", "발레", "리듬체조", "요가", "복싱", "수영", "골프", "테니스", "스키"].slice(0, n).map((label, i) => ({ id: `s${i}`, label, emoji: null, sort_order: i }));
test("shots", async ({ browser }) => {
  const dir = path.resolve(__dirname, "../screenshots"); fs.mkdirSync(dir, { recursive: true });
  for (const [vp, w, h] of [["m", 412, 823], ["d", 1280, 800]] as const) for (const n of [8, 9]) for (const dark of [false, true]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: dark ? "dark" : "light", isMobile: w < 768, locale: "ko-KR" });
    const page = await ctx.newPage(); await setup(page, "member");
    await page.route("**/*.supabase.co/rest/v1/service_categories*", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(mk(n)) }));
    await page.goto("/", { waitUntil: "load" }); await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(dir, `home-${TAG}-${vp}-n${n}${dark ? "-dark" : ""}.png`) });
    await ctx.close();
  }
});
