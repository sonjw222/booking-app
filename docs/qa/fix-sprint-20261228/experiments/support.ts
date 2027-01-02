/* 감사 측정 공통: 목(mock) Supabase(+고정 지연) + 모바일 스로틀링 + 지표 수집.
   실제 Supabase/운영 서버에 접속하지 않는다. 백엔드 지연은 MOCK_API_DELAY_MS 로 고정된 값이다(실측 아님). */
import type { Browser, BrowserContext, CDPSession, Page } from "@playwright/test";
import { mockSupabase, REF, type MockOpts } from "../../../../tests/ui-mock/support/mockSupabase";

export const MOCK_API_DELAY_MS = Number(process.env.PERF_API_DELAY ?? 100);
export const PROFILE = {
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  cpuThrottle: Number(process.env.PERF_CPU ?? 4),
  // Chrome DevTools "Fast 4G"에 가까운 값: 9Mbps↓ / 1.5Mbps↑ / RTT 70ms
  net: { offline: false, latency: Number(process.env.PERF_RTT ?? 70), downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8 },
};

export type Role = "guest" | "member" | "manager" | "admin";

export async function newContext(browser: Browser): Promise<BrowserContext> {
  return browser.newContext({
    viewport: PROFILE.viewport, deviceScaleFactor: PROFILE.deviceScaleFactor, isMobile: PROFILE.isMobile, hasTouch: PROFILE.hasTouch,
    userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36",
    locale: "ko-KR", timezoneId: "Asia/Seoul",
  });
}

export async function throttle(page: Page): Promise<CDPSession> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", PROFILE.net);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: PROFILE.cpuThrottle });
  return cdp;
}

/** 목 데이터 + 역할. manager/admin 은 목 서버에 manager_centers / accounts 를 덧씌운다. 라우트는 나중 등록이 먼저 실행된다. */
export async function setup(page: Page, role: Role, opts: MockOpts = {}) {
  await mockSupabase(page, { loggedIn: role !== "guest", hasPass: role === "member", ...opts });
  if (role === "manager" || role === "admin") {
    await page.route("**/*.supabase.co/rest/v1/**", async (route) => {
      const url = new URL(route.request().url());
      const t = url.pathname.replace(/^\/rest\/v1\//, "").split("/")[0];
      const headers = { "access-control-allow-origin": "*", "access-control-expose-headers": "*" };
      const wantsObject = (route.request().headers()["accept"] ?? "").includes("vnd.pgrst.object");
      if (t === "manager_centers") {
        if (url.searchParams.get("select")?.startsWith("id") && route.request().method() === "HEAD") return route.fulfill({ status: 200, headers: { ...headers, "content-range": "0-0/1" }, body: "" });
        return route.fulfill({ status: 200, contentType: "application/json", headers, body: JSON.stringify([{ id: "mc-1", role_id: "r-1", status: "active", centers: { id: "c-near", name: "하늘 요가 스튜디오", status: "approved" }, center_roles: { name: "오너", is_owner: true } }]) });
      }
      if (t === "accounts") {
        const row = { id: "acc-1", name: "관리자A", phone: null, is_member: true, is_manager: true, is_platform_admin: role === "admin", marketing_consent: false };
        return route.fulfill({ status: 200, contentType: "application/json", headers, body: JSON.stringify(wantsObject ? row : [row]) });
      }
      return route.fallback();
    });
  }
  if (role === "manager") {
    await page.route("**/*.supabase.co/rest/v1/rpc/manager_dashboard_summary", (route) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ todayRevenue: 0, monthRevenue: 0, periodRevenue: 0, periodPaymentCount: 0, periodMembershipRevenue: 0, periodGoodsRevenue: 0, unpaidTotal: 0, byMethod: { card: 0, cash: 0, transfer: 0, point: 0 }, daily: [] }) }));
  }
  // 모든 Supabase 요청에 고정 지연을 더한다(가장 먼저 실행되도록 마지막에 등록).
  if (MOCK_API_DELAY_MS > 0) {
    await page.route("**/*.supabase.co/**", async (route) => { await new Promise((r) => setTimeout(r, MOCK_API_DELAY_MS)); await route.fallback(); });
  }
}

/** 페이지 로드 전에 주입: LCP/CLS/FCP/long task/ 최초 DOM 마커 수집. */
export const INIT_SCRIPT = `(() => {
  const w = window; w.__perf = { lcp: 0, cls: 0, longTasks: 0, longTaskCount: 0, fcp: 0, errors: [] };
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__perf.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); } catch {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) w.__perf.cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); } catch {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { w.__perf.longTasks += Math.max(0, e.duration - 50); w.__perf.longTaskCount++; } }).observe({ type: 'longtask', buffered: true }); } catch {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') w.__perf.fcp = e.startTime; }).observe({ type: 'paint', buffered: true }); } catch {}
})();`;

export type NavResult = {
  route: string; role: Role; cache: "cold" | "warm"; run: number;
  ttfbMs: number; fcpMs: number; lcpMs: number; cls: number; dclMs: number; loadMs: number; settledMs: number;
  longTaskBlockingMs: number; longTaskCount: number;
  requests: number; apiRequests: number; dupApiRequests: number; sameKeyDupes: string[]; failedRequests: number;
  transferKB: number; jsTransferKB: number; jsEncodedKB: number; jsRequests: number; mockWsErrors: number; imgRequests: number; imgTransferKB: number; cssTransferKB: number;
  consoleErrors: string[]; consoleWarnings: string[]; pageErrors: string[];
  domNodes: number; heapMB: number;
};

const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };
export { median };

/** 한 번 이동하면서 지표를 수집한다. settled = 마지막 네트워크 요청 종료 시각(500ms 무요청 후). */
export async function measureNav(page: Page, cdp: CDPSession, route: string, role: Role, cache: "cold" | "warm", run: number): Promise<NavResult> {
  const reqs: { url: string; method: string; type: string; end: number; failed: boolean; size: number }[] = [];
  const consoleErrors: string[] = [], consoleWarnings: string[] = [], pageErrors: string[] = [];
  const onReq = (r: import("@playwright/test").Request) => { (r as unknown as { _t0?: number })._t0 = Date.now(); };
  const onDone = async (r: import("@playwright/test").Request) => {
    let size = 0; try { const s = await r.sizes(); size = s.responseBodySize + s.responseHeadersSize; } catch {}
    reqs.push({ url: r.url(), method: r.method(), type: r.resourceType(), end: Date.now(), failed: false, size });
  };
  const onFail = (r: import("@playwright/test").Request) => { if (/OPTIONS/.test(r.method())) return; reqs.push({ url: r.url(), method: r.method(), type: r.resourceType(), end: Date.now(), failed: true, size: 0 }); };
  const onConsole = (m: import("@playwright/test").ConsoleMessage) => {
    const t = m.type(); const text = m.text().slice(0, 240);
    if (t === "error") consoleErrors.push(text); else if (t === "warning") consoleWarnings.push(text);
  };
  page.on("request", onReq); page.on("requestfinished", onDone); page.on("requestfailed", onFail); page.on("console", onConsole);
  page.on("pageerror", (e) => pageErrors.push(String(e).slice(0, 240)));
  const t0 = Date.now();
  await page.goto(route, { waitUntil: "load" });
  // 500ms 동안 새 요청이 없을 때까지 대기(최대 10초)
  let last = reqs.length, quiet = 0;
  for (let i = 0; i < 100 && quiet < 5; i++) { await page.waitForTimeout(100); if (reqs.length === last) quiet++; else { quiet = 0; last = reqs.length; } }
  const m = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
    const p = (window as unknown as { __perf: { lcp: number; cls: number; longTasks: number; longTaskCount: number; fcp: number } }).__perf;
    const res = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
    const agg = (f: (r: PerformanceResourceTiming) => boolean) => { let t = 0, e = 0, n = 0; for (const r of res) if (f(r)) { t += r.transferSize; e += r.encodedBodySize; n++; } return { t, e, n }; };
    const js = agg((r) => /\.js(\?|$)/.test(r.name)), css = agg((r) => /\.css(\?|$)/.test(r.name)), img = agg((r) => r.initiatorType === "img" || /\.(png|jpe?g|webp|svg|gif|avif)(\?|$)/.test(r.name));
    return { ttfb: nav.responseStart, dcl: nav.domContentLoadedEventEnd, load: nav.loadEventEnd, navTransfer: nav.transferSize, ...p, nodes: document.getElementsByTagName("*").length, js, css, img, resCount: res.length };
  });
  const heap = await cdp.send("Performance.getMetrics").then((r) => r.metrics.find((x) => x.name === "JSHeapUsedSize")?.value ?? 0).catch(() => 0);
  page.off("request", onReq); page.off("requestfinished", onDone); page.off("requestfailed", onFail); page.off("console", onConsole);
  const api = reqs.filter((r) => /supabase\.co/.test(r.url) && r.method !== "OPTIONS");
  const keys = new Map<string, number>();
  for (const r of api) { const k = `${r.method} ${r.url.replace(/^https?:\/\/[^/]+/, "")}`; keys.set(k, (keys.get(k) ?? 0) + 1); }
  const dup = [...keys.entries()].filter(([, n]) => n > 1);
  const lastEnd = reqs.length ? Math.max(...reqs.map((r) => r.end)) - t0 : 0;
    return {
    route, role, cache, run,
    ttfbMs: Math.round(m.ttfb), fcpMs: Math.round(m.fcp), lcpMs: Math.round(m.lcp), cls: +m.cls.toFixed(4), dclMs: Math.round(m.dcl), loadMs: Math.round(m.load), settledMs: Math.round(lastEnd),
    longTaskBlockingMs: Math.round(m.longTasks), longTaskCount: m.longTaskCount,
    requests: reqs.length, apiRequests: api.length, dupApiRequests: dup.reduce((a, [, n]) => a + n - 1, 0), sameKeyDupes: dup.map(([k, n]) => `${n}x ${k.slice(0, 120)}`),
    failedRequests: reqs.filter((r) => r.failed).length,
    transferKB: +((m.navTransfer + m.js.t + m.css.t + m.img.t) / 1024).toFixed(1), jsTransferKB: +(m.js.t / 1024).toFixed(1), jsEncodedKB: +(m.js.e / 1024).toFixed(1), jsRequests: m.js.n,
    imgRequests: m.img.n, imgTransferKB: +(m.img.t / 1024).toFixed(1), cssTransferKB: +(m.css.t / 1024).toFixed(1),
    // mock 서버에는 realtime WebSocket 호스트가 없어 항상 나는 오류는 환경 아티팩트이므로 분리 집계한다.
    consoleErrors: consoleErrors.filter((x) => !/realtime\/v1\/websocket/.test(x)), consoleWarnings, pageErrors, mockWsErrors: consoleErrors.filter((x) => /realtime\/v1\/websocket/.test(x)).length, domNodes: m.nodes, heapMB: +(heap / 1048576).toFixed(1),
  };
}

export { REF };
