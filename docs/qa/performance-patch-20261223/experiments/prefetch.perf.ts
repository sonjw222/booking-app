/* PERF-006 prefetch A/B. 검색 → 센터 상세 클릭. PERF_VARIANT 이름은 결과 파일에만 쓰인다(서버는 variant별 빌드를 PERF_PORT에서 띄움).
   수집: 클릭→제목/CTA 표시 시간, 클릭 전(검색 결과 표시 후 안정화 구간) 사전 요청의 종류·수·전송량, 클릭 이후 추가 요청, 검색어 변경 후 낭비. */
import { test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { INIT_SCRIPT, MOCK_API_DELAY_MS, newContext, setup, PROFILE } from "./support";

const RUNS = Number(process.env.PERF_RUNS ?? 7);
const VARIANT = process.env.PERF_VARIANT ?? "off";
const SLOW = process.env.PERF_SLOW === "1";
const CLICK_IDX = Number(process.env.PERF_CLICK ?? 0);   // 클릭할 결과 순서(0=첫 결과). prefetch 대상이 아닌 항목 클릭 효과 확인용
type Rec = { url: string; type: string; t: number; bytes: number; rsc: boolean };

test(`prefetch ${VARIANT}`, async ({ browser }) => {
  const rows: Record<string, unknown>[] = [];
  for (let run = 1; run <= RUNS; run++) {
    const ctx = await newContext(browser); await ctx.addInitScript(INIT_SCRIPT);
    const page = await ctx.newPage(); await setup(page, "member");
    const cdp = await ctx.newCDPSession(page); await cdp.send("Network.enable");
    const net = SLOW ? { ...PROFILE.net, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8 } : PROFILE.net;
    await cdp.send("Network.emulateNetworkConditions", net); await cdp.send("Emulation.setCPUThrottlingRate", { rate: PROFILE.cpuThrottle });
    const recs: Rec[] = []; const inflight = new Map<string, Rec>();
    cdp.on("Network.requestWillBeSent", (e) => { if (/supabase\.co/.test(e.request.url)) return; inflight.set(e.requestId, { url: e.request.url.replace(/^https?:\/\/[^/]+/, ""), type: String(e.type), t: Date.now(), bytes: 0, rsc: /_rsc=|\brsc\b/i.test(e.request.url) || e.request.headers["RSC"] === "1" || e.request.headers["rsc"] === "1" }); });
    cdp.on("Network.loadingFinished", (e) => { const r = inflight.get(e.requestId); if (r) { r.bytes = e.encodedDataLength; recs.push(r); } });
    let apiCount = 0; page.on("request", (r) => { if (/supabase\.co/.test(r.url()) && r.method() !== "OPTIONS") apiCount++; });

    await page.goto("/search", { waitUntil: "load" });
    await page.locator("#discovery-search").fill("요가");
    await page.locator('a.search-center-row[href^="/center/"]').first().waitFor();
    await page.waitForTimeout(2500);                                   // 안정화: viewport 진입 prefetch 완료 대기
    const preRecs = recs.length, preBytes = recs.reduce((a, r) => a + r.bytes, 0), preApi = apiCount;
    const preRsc = recs.filter((r) => r.rsc).length, preJs = recs.filter((r) => /\.js/.test(r.url)).length;
    // 검색어 변경 낭비 측정(클릭 전): 다른 검색어로 바꿔 새 결과가 생길 때 추가되는 사전 요청
    await page.locator("#discovery-search").fill("필라테스"); await page.waitForTimeout(1800);
    const afterChangeRecs = recs.length - preRecs;
    await page.locator("#discovery-search").fill("요가"); await page.locator('a.search-center-row[href^="/center/c-near"]').first().waitFor(); await page.waitForTimeout(1500);
    const before = recs.length, apiBefore = apiCount; const bytesBefore = recs.reduce((a, r) => a + r.bytes, 0);
    const t0 = Date.now();
    const target = page.locator("a.search-center-row").nth(CLICK_IDX); const href = await target.getAttribute("href");
    await target.click();
    await page.waitForURL((u) => u.pathname === href); const tUrl = Date.now() - t0;
    await page.getByRole("button", { name: "센터 정보" }).waitFor();                  // 센터 상세 본문(탭 UI) 표시 = 핵심 콘텐츠
    const tHeading = Date.now() - t0;
    await page.getByRole("button", { name: "수강권 구매하기" }).waitFor().catch(() => {});   // 주요 CTA 표시(= 조작 가능 상태의 근사치, 실제 TTI/INP 아님)
    const tCta = Date.now() - t0;
    await page.waitForTimeout(1500);
    rows.push({ variant: VARIANT, clickIdx: CLICK_IDX, slow: SLOW, run, clickToUrlMs: tUrl, clickToContentMs: tHeading, clickToCtaMs: tCta, preClickRequests: preRecs, preClickKB: +(preBytes / 1024).toFixed(1), preClickRsc: preRsc, preClickJs: preJs, preClickApi: preApi, extraRequestsAfterQueryChange: afterChangeRecs, requestsAfterClick: recs.length - before, kbAfterClick: +((recs.reduce((a, r) => a + r.bytes, 0) - bytesBefore) / 1024).toFixed(1), apiAfterClick: apiCount - apiBefore, preclickUrls: recs.slice(0, 40).map((r) => r.url.slice(0, 90)) });
    await ctx.close();
  }
  const dir = path.resolve(__dirname, "../logs/raw"); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `prefetch-${VARIANT}${SLOW ? "-slow" : ""}${CLICK_IDX ? "-click" + CLICK_IDX : ""}-${Date.now()}.json`), JSON.stringify({ meta: { at: new Date().toISOString(), runs: RUNS, mockApiDelayMs: MOCK_API_DELAY_MS, net: SLOW ? "slow-4g-like 1.6Mbps/150ms" : "fast-4g-like 9Mbps/70ms" }, rows }, null, 1));
});
