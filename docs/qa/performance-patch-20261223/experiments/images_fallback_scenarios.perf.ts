/* FallbackImg 브라우저 시나리오(목 Supabase + 목 Storage). 결과: logs/images-fallback-scenarios.json
   시나리오: ok / 404 / slow / transient(첫 요청 abort → online 이벤트 후 1회 재시도 성공) / persistent-fail(재시도 후에도 실패 → 재요청 횟수 상한)
   각 시나리오에서 카드(.cat-center-card, .search-center-row) 박스 크기, img loading/alt, fallback 노출, 이미지 요청 횟수를 기록한다. */
import { test } from "@playwright/test"; import fs from "node:fs"; import path from "node:path"; import { setup } from "./support";
const FIX = path.resolve(__dirname, "../image-fixtures");
const JPG = fs.readFileSync(path.join(FIX, "small-photo-800x600.jpg"));
const hdr = { "access-control-allow-origin": "*", "access-control-expose-headers": "*" };
const CENTER = { id: "c-near", name: "하늘 요가", categories: ["요가"], intro: "소개", address: "서울 강남구", photo_url: "center-0-small-photo-800x600.jpg", latitude: 37.57, longitude: 126.978, created_at: "2026-10-05T00:00:00Z" };
type Mode = "ok" | "404" | "slow" | "transient" | "persistent";
const PAGES = [["category", "/category/%EC%9A%94%EA%B0%80", ".cat-center-card", ".cat-center-photo", ".cat-center-photo-empty"], ["search", "/search", ".search-center-row", ".search-center-photo", ".search-center-badge"]] as const;
test("fallback scenarios", async ({ browser }) => {
  const out: Record<string, unknown>[] = [];
  for (const [pname, url, card, photo, ph] of PAGES) for (const mode of ["ok", "404", "slow", "transient", "persistent"] as Mode[]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, locale: "ko-KR" });
    const page = await ctx.newPage(); await setup(page, "guest");
    page.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE", pname, mode, m.text().slice(0, 300)); }); page.on("pageerror", (e) => console.log("PAGEERR", pname, mode, e.message.slice(0, 300)));
    let hits = 0;
    await page.route("**/storage/v1/object/public/avatars/**", async (r) => {
      hits++;
      if (mode === "ok") return r.fulfill({ status: 200, contentType: "image/jpeg", headers: hdr, body: JPG });
      if (mode === "404" || mode === "persistent") return r.fulfill({ status: 404, body: "" });
      if (mode === "slow") { await new Promise((x) => setTimeout(x, 3000)); return r.fulfill({ status: 200, contentType: "image/jpeg", headers: hdr, body: JPG }); }
      if (hits === 1) return r.abort("internetdisconnected"); // transient: 첫 요청만 네트워크 오류
      return r.fulfill({ status: 200, contentType: "image/jpeg", headers: hdr, body: JPG });
    });
    await page.route("**/*.supabase.co/rest/v1/centers*", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: hdr, body: JSON.stringify([CENTER]) }));
    await page.goto(url, { waitUntil: "load" }); if (pname === "search") await page.fill("#discovery-search", "요가");
    await page.waitForSelector(card, { timeout: 8000 });
    const snap = async () => page.evaluate(([c, p, h]) => { const card = document.querySelector(c)!.getBoundingClientRect(); const im = document.querySelector(p) as HTMLImageElement | null;
      return { cardW: Math.round(card.width), cardH: Math.round(card.height), img: im ? { loading: im.loading, alt: im.getAttribute("alt"), complete: im.complete, nat: im.naturalWidth } : null, placeholder: !!document.querySelector(h), brokenImgs: Array.from(document.images).filter((i) => i.complete && i.naturalWidth === 0 && /storage/.test(i.src)).length }; }, [card, photo, ph] as const);
    const row: Record<string, unknown> = { page: pname, mode };
    await page.waitForTimeout(mode === "slow" ? 500 : 1500); row.t1 = await snap();
    if (mode === "slow") { row.slowPlaceholderShownWhileLoading = (row.t1 as { placeholder: boolean }).placeholder; await page.waitForTimeout(3500); row.t2 = await snap(); }
    if (mode === "transient" || mode === "persistent") {
      await page.evaluate(() => window.dispatchEvent(new Event("online"))); await page.waitForTimeout(1500); row.afterOnline = await snap();
      await page.evaluate(() => window.dispatchEvent(new Event("online"))); await page.evaluate(() => window.dispatchEvent(new Event("online"))); await page.waitForTimeout(1500); row.afterMoreOnline = await snap();
    }
    row.imageRequests = hits; out.push(row); await ctx.close();
  }
  fs.writeFileSync(path.resolve(__dirname, "../logs/images-fallback-scenarios.json"), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out));
});
