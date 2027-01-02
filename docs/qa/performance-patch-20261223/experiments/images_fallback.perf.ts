/* 로드 실패(404) 사진에서 플레이스홀더로 대체되는지 확인(목). PERF_VARIANT=before|after. 결과: logs/images-fallback-<variant>.json */
import { test } from "@playwright/test"; import fs from "node:fs"; import path from "node:path"; import { setup } from "./support";
const VARIANT = process.env.PERF_VARIANT ?? "before";
test(`fallback ${VARIANT}`, async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, locale: "ko-KR" }); const out: Record<string, unknown> = { variant: VARIANT };
  for (const [name, url, sel] of [["category", "/category/%EC%9A%94%EA%B0%80", ".cat-center-photo"], ["search", "/search", ".search-center-photo"]] as const) {
    const page = await ctx.newPage(); await setup(page, "guest");
    await page.route("**/storage/v1/object/public/avatars/**", (r) => r.fulfill({ status: 404, body: "" }));
    await page.route("**/*.supabase.co/rest/v1/centers*", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-expose-headers": "*" }, body: JSON.stringify([{ id: "c-near", name: "하늘 요가", categories: ["요가"], intro: "소개", address: "서울", photo_url: "gone.jpg", latitude: 37.5, longitude: 126.9, created_at: "2026-10-05T00:00:00Z" }]) }));
    await page.goto(url, { waitUntil: "load" }); if (name === "search") await page.fill("#discovery-search", "요가"); await page.waitForTimeout(2500);
    out[name] = { brokenImgElements: await page.locator(sel).count(), placeholders: await page.locator(".cat-center-photo-empty, .search-center-badge").count() };
    await page.close();
  }
  fs.writeFileSync(path.resolve(__dirname, `../logs/images-fallback-${VARIANT}.json`), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out));
});
