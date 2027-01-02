/* HTTP 캐시가 "실제로 켜진" 재방문 측정. Playwright 는 page.route 가 하나라도 있으면 해당 페이지의 HTTP 캐시를 끄기 때문에
   (그래서 기존 "warm" 숫자는 HTTP 캐시 재방문이 아니다) page.route 를 쓰지 않고, mock Supabase 를 로컬 HTTPS 서버로 띄워
   Chromium 의 --host-resolver-rules 로 가짜 호스트(abcdefghij0123456789.supabase.co)를 127.0.0.1:<MOCK_PORT> 로 보낸다(자체 서명 인증서, ignoreHTTPSErrors).
   mockSupabase/setup/installScale 은 page.route 핸들러를 그대로 재사용하기 위해 얇은 Page 셈(shim)으로 감싼다. 실제 Supabase/운영에는 접속하지 않는다.
   앱 서버는 PERF_PORT(기본 3440 = 일반 production 빌드). 결과: logs/raw/httpcache-<ts>.json — 응답 헤더/전송 바이트는 로컬(mock) 값이며 실서버 CDN 헤더는 NOT MEASURED. */
import { test, chromium, type BrowserContext, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import { INIT_SCRIPT, MOCK_API_DELAY_MS, PROFILE, REF, median, setup, type Role } from "./support";
import { installScale } from "./support_profiler";

const APP_PORT = process.env.PERF_PORT ?? "3440";
const MOCK_PORT = Number(process.env.MOCK_PORT ?? 3449);
const RUNS = Number(process.env.PERF_RUNS ?? 5);
const HOST = `${REF}.supabase.co`;

type FakeRoute = { request: () => { method: () => string; url: () => string; headers: () => Record<string, string>; postDataJSON: () => unknown; postData: () => string | null }; fulfill: (o: { status?: number; contentType?: string; headers?: Record<string, string>; body?: string }) => Promise<void>; fallback: () => Promise<void>; continue: () => Promise<void> };
type Handler = (route: FakeRoute) => unknown;

class ShimPage {
  handlers: Handler[] = []; patterns: RegExp[] = []; inits: { fn: unknown; arg: unknown }[] = [];
  // glob(`**`=아무 문자열, `*`=`/` 제외) → 정규식. 패턴이 다른 핸들러(예: rpc/manager_dashboard_summary 전용)가 모든 요청에 응답하지 않게 한다.
  async route(pattern: unknown, h: Handler) {
    const src = String(pattern).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\u0000/g, ".*");
    this.handlers.unshift(h); this.patterns.unshift(new RegExp(`^${src}$`));   // 나중 등록이 먼저 실행(Playwright 와 동일)
  }
  async addInitScript(fn: unknown, arg?: unknown) { this.inits.push({ fn, arg }); }
  on() { /* 사용 안 함 */ }
}

function startMockServer(shim: ShimPage, certDir: string): Promise<https.Server> {
  const key = path.join(certDir, "key.pem"), cert = path.join(certDir, "cert.pem");
  if (!fs.existsSync(cert)) execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", cert, "-days", "2", "-subj", `/CN=${HOST}`, "-addext", `subjectAltName=DNS:${HOST}`], { stdio: "ignore" });
  const server = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf8");
      const headers: Record<string, string> = {}; for (const [k, v] of Object.entries(req.headers)) headers[k.toLowerCase()] = Array.isArray(v) ? v.join(",") : String(v ?? "");
      const url = `https://${HOST}${req.url}`;
      // CORS preflight 는 Playwright 가 route 사용 시 자동 처리하던 부분이라 서버에서 직접 응답한다(핸들러 패턴과 무관하게 허용).
      if (req.method === "OPTIONS") { res.writeHead(204, { "access-control-allow-origin": "*", "access-control-allow-headers": headers["access-control-request-headers"] ?? "*", "access-control-allow-methods": "*", "access-control-max-age": "86400" }); res.end(); return; }
      const call = async (i: number): Promise<void> => {
        while (i < shim.handlers.length && !shim.patterns[i].test(url)) i++;
        if (i >= shim.handlers.length) { res.writeHead(404, { "access-control-allow-origin": "*" }); res.end("{}"); return; }
        const route: FakeRoute = {
          request: () => ({ method: () => req.method ?? "GET", url: () => url, headers: () => headers, postDataJSON: () => { try { return JSON.parse(body); } catch { return null; } }, postData: () => body || null }),
          fulfill: async (o) => { res.writeHead(o.status ?? 200, { ...(o.contentType ? { "content-type": o.contentType } : {}), ...(o.headers ?? {}) }); res.end(o.body ?? ""); },
          fallback: () => call(i + 1), continue: () => call(i + 1),
        };
        await shim.handlers[i](route);
      };
      call(0).catch((e) => { res.writeHead(500); res.end(String(e)); });
    });
  });
  return new Promise((resolve) => server.listen(MOCK_PORT, "127.0.0.1", () => resolve(server)));
}

const SCREENS: { id: string; route: string; role: Role }[] = [
  { id: "home", route: "/", role: "member" }, { id: "search", route: "/search", role: "member" }, { id: "center", route: "/center/c-near", role: "member" },
  { id: "reservation", route: "/reservation", role: "member" }, { id: "mypage", route: "/mypage", role: "member" },
  { id: "mgr-home", route: "/manager", role: "manager" }, { id: "mgr-members", route: "/manager/members", role: "manager" }, { id: "mgr-classes", route: "/manager/classes", role: "manager" },
];

type Visit = { fcp: number; lcp: number; load: number; settled: number; jsRequests: number; jsFromCache: number; jsTransferKB: number; jsEncodedKB: number; cssTransferKB: number; supabaseRequests: number; longBlock: number };
async function visit(ctx: BrowserContext, route: string): Promise<Visit> {
  const page: Page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable"); await cdp.send("Network.emulateNetworkConditions", PROFILE.net);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: PROFILE.cpuThrottle });
  let sb = 0, last = Date.now(); const t0 = Date.now();
  if (process.env.PERF_DEBUG) { page.on("requestfailed", (r) => console.log("FAILED", r.method(), r.url().slice(0, 120), r.failure()?.errorText)); page.on("pageerror", (e) => console.log("PAGEERR", String(e).slice(0, 160))); page.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE", m.text().slice(0, 160)); }); }
  page.on("request", () => { last = Date.now(); });
  page.on("requestfinished", () => { last = Date.now(); });
  page.on("request", (r) => { if (r.url().includes(HOST) && r.method() !== "OPTIONS") sb++; });
  await page.goto(`http://localhost:${APP_PORT}${route}`, { waitUntil: "load" });
  for (let i = 0; i < 100 && Date.now() - last < 600; i++) await page.waitForTimeout(100);
  const m = await page.evaluate(() => {
    const p = (window as unknown as { __perf: { lcp: number; fcp: number; longTasks: number } }).__perf;
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
    const res = (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).filter((r) => /\/_next\/static\/.*\.js(\?|$)/.test(r.name));
    const css = (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).filter((r) => /\.css(\?|$)/.test(r.name));
    return { fcp: p.fcp, lcp: p.lcp, load: nav.loadEventEnd, jsN: res.length, jsCache: res.filter((r) => r.transferSize === 0 && r.decodedBodySize > 0).length, jsT: res.reduce((a, r) => a + r.transferSize, 0), jsE: res.reduce((a, r) => a + r.encodedBodySize, 0), cssT: css.reduce((a, r) => a + r.transferSize, 0), lb: p.longTasks };
  });
  const out: Visit = { fcp: Math.round(m.fcp), lcp: Math.round(m.lcp), load: Math.round(m.load), settled: Date.now() - t0, jsRequests: m.jsN, jsFromCache: m.jsCache, jsTransferKB: +(m.jsT / 1024).toFixed(1), jsEncodedKB: +(m.jsE / 1024).toFixed(1), cssTransferKB: +(m.cssT / 1024).toFixed(1), supabaseRequests: sb, longBlock: Math.round(m.lb) };
  await page.close(); return out;
}

test.setTimeout(60 * 60_000);
test("http cache revisit (isolated local HTTPS mock, no page.route)", async () => {
  const certDir = fs.mkdtempSync(path.join(os.tmpdir(), "perf-cert-"));
  const results: { screen: string; run: number; visit: "cold(empty cache)" | "revisit(HTTP cache on)"; v: Visit }[] = [];
  const diag: { cacheDisabledProbe: string }[] = [];
  for (const s of SCREENS.filter((x) => !process.env.PERF_ONLY || x.id === process.env.PERF_ONLY)) for (let run = 1; run <= RUNS; run++) {
    const shim = new ShimPage();
    await setup(shim as unknown as Page, s.role, {}); await installScale(shim as unknown as Page, { n: 10 });
    const server = await startMockServer(shim, certDir);
    const browser = await chromium.launch({ args: [`--host-resolver-rules=MAP ${HOST} 127.0.0.1:${MOCK_PORT}`] });
    const ctx = await browser.newContext({ viewport: PROFILE.viewport, deviceScaleFactor: PROFILE.deviceScaleFactor, isMobile: PROFILE.isMobile, hasTouch: PROFILE.hasTouch, ignoreHTTPSErrors: true, locale: "ko-KR", timezoneId: "Asia/Seoul",
      userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36" });
    await ctx.addInitScript(INIT_SCRIPT);
    for (const i of shim.inits) await ctx.addInitScript(i.fn as () => void, i.arg);   // 로그인 토큰 주입(캐시에 영향 없음)
    results.push({ screen: s.id, run, visit: "cold(empty cache)", v: await visit(ctx, s.route) });
    results.push({ screen: s.id, run, visit: "revisit(HTTP cache on)", v: await visit(ctx, s.route) });
    await ctx.close(); await browser.close(); await new Promise((r) => server.close(r));
    console.log("done", s.id, run, JSON.stringify(results.slice(-2).map((r) => [r.v.fcp, r.v.jsFromCache + "/" + r.v.jsRequests, r.v.jsTransferKB])));
  }
  const dir = path.resolve(__dirname, "../logs/raw"); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `httpcache-${Date.now()}.json`), JSON.stringify({ meta: { at: new Date().toISOString(), appPort: APP_PORT, runs: RUNS, profile: PROFILE, mockApiDelayMs: MOCK_API_DELAY_MS, note: "HTTP 캐시 켜짐(page.route 미사용). mock Supabase=로컬 HTTPS. 첫 방문은 빈 캐시." }, results, diag }, null, 1));
  const med = (a: number[]) => median(a);
  for (const s of SCREENS) for (const v of ["cold(empty cache)", "revisit(HTTP cache on)"] as const) {
    const xs = results.filter((r) => r.screen === s.id && r.visit === v).map((r) => r.v);
    console.log(s.id.padEnd(12), v.padEnd(24), "FCP", med(xs.map((x) => x.fcp)), "LCP", med(xs.map((x) => x.lcp)), "jsXfer", med(xs.map((x) => x.jsTransferKB)), "jsCache", med(xs.map((x) => x.jsFromCache)) + "/" + med(xs.map((x) => x.jsRequests)));
  }
});
