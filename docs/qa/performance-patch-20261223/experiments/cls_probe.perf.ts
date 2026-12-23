/* 어느 요소의 크기 변화가 cat-grid 를 18px 밀었는지 샘플링(요소별 높이 변화 시점 기록). 진단 전용. */
import { test } from "@playwright/test";
import { PROFILE, setup } from "./support";
const CATS10 = ["피겨스케이팅", "필라테스", "발레", "리듬체조", "요가", "복싱", "수영", "골프", "테니스", "스키"].map((label, i) => ({ id: `s${i}`, label, emoji: null, sort_order: i }));
test("probe", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true, locale: "ko-KR", timezoneId: "Asia/Seoul" });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    const log: string[] = []; (window as unknown as { __probe: string[] }).__probe = log; const last = new Map<Element, string>();
    const tick = () => { for (const el of document.querySelectorAll(".member-home .header, .member-home .header *, .member-home .cat-grid")) { const r = el.getBoundingClientRect(); const k = `${Math.round(r.y)}/${Math.round(r.height)}`; if (last.get(el) !== k && el.children.length < 6) { log.push(`${Math.round(performance.now())}ms ${el.tagName.toLowerCase()}.${String((el as HTMLElement).className).slice(0, 30)} ${last.get(el) ?? "new"} -> ${k}`); last.set(el, k); } } requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await setup(page, "member");
  await page.route("**/*.supabase.co/rest/v1/service_categories*", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(CATS10) }));
  const cdp = await ctx.newCDPSession(page); await cdp.send("Network.enable"); await cdp.send("Network.emulateNetworkConditions", PROFILE.net); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.goto("/", { waitUntil: "load" }); await page.waitForTimeout(3000);
  const log = await page.evaluate(() => (window as unknown as { __probe: string[] }).__probe);
  console.log("PROBE\n" + log.filter((l) => /cat-grid|div.header /.test(l)).join("\n"));
});
