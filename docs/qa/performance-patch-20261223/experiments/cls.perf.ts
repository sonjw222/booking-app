/* PERF-010 CLS 재현: 홈에서 API 지연/실패/배너/카테고리 개수 조건별 layout-shift 원인 요소 기록.
   Lighthouse 모바일과 같은 412×823 viewport. 결과: logs/raw/cls-<variant>-<ts>.json (PERF_VARIANT: before|after) */
import { test, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { PROFILE, setup, type Role } from "./support";

const RUNS = Number(process.env.PERF_RUNS ?? 5);
const VP = (process.env.PERF_VP ?? "412x823").split("x").map(Number); const DARK = process.env.PERF_DARK === "1";
const VARIANT = process.env.PERF_VARIANT ?? "before";
const json = (route: import("@playwright/test").Route, body: unknown) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-expose-headers": "*" }, body: JSON.stringify(body) });
const BANNER = [{ id: "b1", title: "연말 새 수강권 이벤트", subtitle: "12월 한정 안내", emoji: null, link_url: null, is_active: true, sort_order: 1 }];
const mk = (n: number) => ["피겨스케이팅", "필라테스", "발레", "리듬체조", "요가", "복싱", "수영", "골프", "테니스", "스키", "클라이밍", "댄스"].slice(0, n).map((label, i) => ({ id: `s${i}`, label, emoji: null, sort_order: i }));
const CATS10 = ["피겨스케이팅", "필라테스", "발레", "리듬체조", "요가", "복싱", "수영", "골프", "테니스", "스키"].map((label, i) => ({ id: `s${i}`, label, emoji: null, sort_order: i }));
type Sc = { name: string; delay: number; fail?: boolean; banners?: boolean; cats?: boolean; free?: boolean; n?: number; empty?: boolean };
const ONLY = (process.env.PERF_SC ?? "").split(",").filter(Boolean);
const COUNTS: Sc[] = [0, 1, 7, 8, 9, 10, 12].flatMap((n) => [{ name: `n${n}-100ms`, delay: 100, n }, { name: `n${n}-1500ms`, delay: 1500, n }]);
const ALL: Sc[] = [...COUNTS,
  { name: "base-100ms", delay: 100 }, { name: "slow-1500ms", delay: 1500 }, { name: "api-fail", delay: 0, fail: true },
  { name: "banner-100ms", delay: 100, banners: true }, { name: "banner-1500ms", delay: 1500, banners: true },
  { name: "lighthouse-like-unthrottled-fail", delay: 0, fail: true, free: true }, { name: "lighthouse-like-unthrottled-base", delay: 0, free: true },
  { name: "cats10-100ms", delay: 100, cats: true }, { name: "cats10-1500ms", delay: 1500, cats: true },
];
const SCENARIOS = ALL.filter((x) => !ONLY.length || ONLY.includes(x.name));
async function observe(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __shifts: unknown[]; __cls: number };
    w.__shifts = []; w.__cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean; startTime: number; sources?: { node?: Element; previousRect: DOMRect; currentRect: DOMRect }[] }[]) {
      if (e.hadRecentInput) continue; w.__cls += e.value;
      w.__shifts.push({ value: +e.value.toFixed(4), t: Math.round(e.startTime), sources: (e.sources ?? []).map((s) => ({ el: s.node ? `${(s.node as Element).tagName.toLowerCase()}.${String((s.node as Element).className).slice(0, 40)}` : "?", from: [Math.round(s.previousRect.y), Math.round(s.previousRect.height)], to: [Math.round(s.currentRect.y), Math.round(s.currentRect.height)] })) });
    } }).observe({ type: "layout-shift", buffered: true });
  });
}
test(`cls ${VARIANT}`, async ({ browser }) => {
  const rows: Record<string, unknown>[] = [];
  for (const role of ["guest", "member"] as Role[]) for (const sc of SCENARIOS) for (let run = 1; run <= RUNS; run++) {
    const ctx = await browser.newContext({ viewport: { width: VP[0], height: VP[1] }, deviceScaleFactor: 1.75, isMobile: VP[0] < 768, hasTouch: VP[0] < 768, colorScheme: DARK ? "dark" : "light", locale: "ko-KR", timezoneId: "Asia/Seoul" });
    const page = await ctx.newPage(); await observe(page);
    await setup(page, role);
    if (sc.banners) await page.route("**/*.supabase.co/rest/v1/home_banners*", (r) => json(r, BANNER));
    if (sc.n !== undefined) await page.route("**/*.supabase.co/rest/v1/service_categories*", (r) => json(r, mk(sc.n!)));
    if (sc.cats) await page.route("**/*.supabase.co/rest/v1/service_categories*", (r) => json(r, CATS10));
    if (sc.delay > 100 && !sc.fail) await page.route("**/*.supabase.co/**", async (r) => { await new Promise((x) => setTimeout(x, sc.delay - 100)); await r.fallback(); });
    if (sc.fail) await page.route("**/*.supabase.co/**", (r) => r.request().method() === "OPTIONS" ? r.fallback() : r.abort("failed"));
    const cdp = await ctx.newCDPSession(page); await cdp.send("Network.enable");
    if (!sc.free) { await cdp.send("Network.emulateNetworkConditions", PROFILE.net); await cdp.send("Emulation.setCPUThrottlingRate", { rate: PROFILE.cpuThrottle }); }
    await page.goto("/", { waitUntil: "load" }); await page.waitForTimeout(sc.delay + 2500);
    const r = await page.evaluate(() => { const w = window as unknown as { __shifts: unknown[]; __cls: number }; return { cls: w.__cls, shifts: w.__shifts }; });
    rows.push({ variant: VARIANT, vp: VP.join("x"), dark: DARK, role, scenario: sc.name, run, cls: +r.cls.toFixed(4), shifts: r.shifts });
    await ctx.close();
  }
  const dir = path.resolve(__dirname, "../logs/raw"); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `cls-${VARIANT}${VP[0] !== 412 ? "-" + VP[0] : ""}${DARK ? "-dark" : ""}-${Date.now()}.json`), JSON.stringify({ meta: { at: new Date().toISOString(), runs: RUNS, viewport: "412x823@1.75", cpu: PROFILE.cpuThrottle }, rows }, null, 1));
});
