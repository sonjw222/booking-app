/* 사용자 이동 경로(단계별 전환 시간·요청 수·전체 리로드 여부) + 메모리/리스너 반복 시나리오.
   결과: logs/raw/journeys-<ts>.json, logs/raw/memory-<ts>.json. 실제 서버 접속 없음(목 Supabase). */
import { test, type Page, type CDPSession } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { INIT_SCRIPT, MOCK_API_DELAY_MS, PROFILE, median, newContext, setup, throttle, type Role } from "./support";

const RUNS = Number(process.env.PERF_RUNS ?? 5);
const RAW = path.resolve(__dirname, "../logs/raw");

type Step = { journey: string; step: string; run: number; clickToReadyMs: number; apiRequests: number; docRequests: number; fullReload: boolean; urlAfter: string; consoleErrors: number };

async function quiet(page: Page, counter: { n: number }, ms = 500, max = 8000) {
  let last = counter.n, q = 0; const t = Date.now();
  while (q * 100 < ms && Date.now() - t < max) { await page.waitForTimeout(100); if (counter.n === last) q++; else { q = 0; last = counter.n; } }
}

async function step(page: Page, counter: { n: number; api: number; docs: number; errs: number }, journey: string, name: string, run: number, action: () => Promise<void>, ready: () => Promise<unknown>): Promise<Step> {
  await page.evaluate(() => { (window as unknown as { __marker: number }).__marker = 1; });
  const a0 = counter.api, d0 = counter.docs, e0 = counter.errs;
  const t0 = Date.now();
  await action();
  await ready();
  const ms = Date.now() - t0;
  await quiet(page, counter);
  const marker = await page.evaluate(() => (window as unknown as { __marker?: number }).__marker === 1).catch(() => false);
  return { journey, step: name, run, clickToReadyMs: ms, apiRequests: counter.api - a0, docRequests: counter.docs - d0, fullReload: !marker, urlAfter: page.url().replace(/^https?:\/\/[^/]+/, ""), consoleErrors: counter.errs - e0 };
}

function track(page: Page) {
  const c = { n: 0, api: 0, docs: 0, errs: 0 };
  page.on("request", (r) => { if (/supabase\.co/.test(r.url()) && r.method() !== "OPTIONS") { c.n++; c.api++; } else if (r.resourceType() === "document") { c.n++; c.docs++; } });
  page.on("console", (m) => { if (m.type() === "error" && !/realtime\/v1\/websocket/.test(m.text())) c.errs++; });
  return c;
}

test("이동 경로", async ({ browser }) => {
  const out: Step[] = [];
  for (let run = 1; run <= RUNS; run++) {
    // 회원 경로
    {
      const ctx = await newContext(browser); await ctx.addInitScript(INIT_SCRIPT);
      const page = await ctx.newPage(); await setup(page, "member"); await throttle(page);
      const c = track(page);
      await page.goto("/", { waitUntil: "load" }); await quiet(page, c);
      // J1 홈 → 검색(탭) → 검색어 입력 → 센터 상세
      out.push(await step(page, c, "J1 홈→검색→센터 상세", "홈→찾기 탭", run, () => page.locator('nav.bottom-nav a[href="/search"]').click(), () => page.locator("#discovery-search").waitFor()));
      out.push(await step(page, c, "J1 홈→검색→센터 상세", "검색어 입력(요가)", run, () => page.locator("#discovery-search").fill("요가"), () => page.locator('a[href^="/center/"]').first().waitFor()));
      out.push(await step(page, c, "J1 홈→검색→센터 상세", "결과 → 센터 상세", run, () => page.locator('a[href^="/center/c-near"]').first().click(), () => page.waitForURL(/\/center\/c-near/).then(() => page.getByRole("heading", { level: 1 }).first().waitFor())));
      out.push(await step(page, c, "J4 센터 상세→뒤로가기→검색", "뒤로가기", run, () => page.goBack().then(() => undefined), () => page.waitForURL(/\/search/).then(() => page.locator("#discovery-search").waitFor())));
      const kept = await page.locator("#discovery-search").inputValue();
      out[out.length - 1].step += kept === "요가" ? " (검색어 유지)" : " (검색어 유실)";
      // J2 홈 → 예약 탭 → (내 예약)
      out.push(await step(page, c, "J2 홈→예약→내 예약", "검색→예약 탭", run, () => page.locator('nav.bottom-nav a[href="/reservation"]').click(), () => page.waitForURL(/\/reservation/).then(() => page.waitForFunction(() => document.body.innerText.trim().length > 20))));
      out.push(await step(page, c, "J2 홈→예약→내 예약", "예약→마이 탭", run, () => page.locator('nav.bottom-nav a[href="/mypage"]').click(), () => page.waitForURL(/\/mypage/).then(() => page.waitForFunction(() => document.body.innerText.trim().length > 20))));
      // J5 하단 탭 반복 전환 10회
      const tabs = ["/", "/search", "/reservation", "/mypage"];
      for (let i = 0; i < 10; i++) {
        const t = tabs[i % 4];
        out.push(await step(page, c, "J5 하단 탭 반복 전환", `탭 ${t}`, run, () => page.locator(`nav.bottom-nav a[href="${t}"]`).click(), () => page.waitForURL(new RegExp(`${t === "/" ? "/$" : t}`)).then(() => undefined)));
      }
      await ctx.close();
    }
    // 센터 관리자 경로
    {
      const ctx = await newContext(browser); await ctx.addInitScript(INIT_SCRIPT);
      const page = await ctx.newPage(); await setup(page, "manager"); await throttle(page);
      const c = track(page);
      await page.goto("/manager", { waitUntil: "load" }); await quiet(page, c);
      const links = await page.locator('a[href^="/manager/"]').evaluateAll((els) => els.map((e) => e.getAttribute("href")));
      const has = (h: string) => links.includes(h);
      if (has("/manager/members")) out.push(await step(page, c, "J6 관리자 홈→회원 목록", "관리자 홈→회원 목록", run, () => page.locator('a[href="/manager/members"]:visible').first().click(), () => page.waitForURL(/\/manager\/members/).then(() => undefined)));
      if (has("/manager/classes")) out.push(await step(page, c, "J7 관리자 홈→수업 관리", "회원→수업 관리", run, () => page.locator('a[href="/manager/classes"]:visible').first().click(), () => page.waitForURL(/\/manager\/classes/).then(() => undefined)));
      await ctx.close();
    }
  }
  fs.mkdirSync(RAW, { recursive: true });
  fs.writeFileSync(path.join(RAW, `journeys-${Date.now()}.json`), JSON.stringify({ meta: { at: new Date().toISOString(), runs: RUNS, profile: PROFILE, mockApiDelayMs: MOCK_API_DELAY_MS }, steps: out }, null, 1));
  const g: Record<string, number[]> = {}; for (const s of out) (g[`${s.journey} | ${s.step}`] ??= []).push(s.clickToReadyMs);
  for (const [k, v] of Object.entries(g)) console.log(k, "median", median(v));
});

async function metrics(cdp: CDPSession, page: Page) {
  await cdp.send("HeapProfiler.collectGarbage"); await cdp.send("HeapProfiler.collectGarbage");
  const m = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
  const counts = await cdp.send("Memory.getDOMCounters");
  return { heapMB: +(m.JSHeapUsedSize / 1048576).toFixed(2), nodes: counts.nodes, listeners: counts.jsEventListeners, documents: counts.documents };
}

test("메모리·리스너 반복", async ({ browser }) => {
  const ITER = Number(process.env.PERF_MEM_ITER ?? 40);
  const res: Record<string, { iter: number; heapMB: number; nodes: number; listeners: number; documents: number }[]> = {};
  const scenarios: { name: string; role: Role; start: string; loop: (p: Page, i: number) => Promise<void> }[] = [
    { name: "홈↔검색(하단 탭)", role: "member", start: "/", loop: async (p, i) => { await p.locator(`nav.bottom-nav a[href="${i % 2 ? "/" : "/search"}"]`).click(); await p.waitForTimeout(350); } },
    { name: "검색↔센터 상세(앱 내 이동/뒤로)", role: "member", start: "/search", loop: async (p, i) => { if (i % 2 === 0) { await p.locator("#discovery-search").fill("요가"); await p.locator('a[href^="/center/c-near"]').first().click(); await p.waitForURL(/\/center\//); } else { await p.goBack(); await p.waitForURL(/\/search/); } await p.waitForTimeout(350); } },
    { name: "하단 탭 4개 순환", role: "member", start: "/", loop: async (p, i) => { await p.locator(`nav.bottom-nav a[href="${["/search", "/reservation", "/mypage", "/"][i % 4]}"]`).click(); await p.waitForTimeout(350); } },
    { name: "관리자 홈↔회원 목록(링크 이동)", role: "manager", start: "/manager", loop: async (p, i) => { if (i % 2 === 0) await p.locator('a[href="/manager/members"]:visible').first().click(); else await p.goBack(); await p.waitForTimeout(500); } },
  ];
  for (const sc of scenarios) {
    const ctx = await newContext(browser); await ctx.addInitScript(INIT_SCRIPT);
    const page = await ctx.newPage(); await setup(page, sc.role);
    const cdp = await ctx.newCDPSession(page); await cdp.send("Performance.enable"); await cdp.send("Memory.getDOMCounters");
    await page.goto(sc.start, { waitUntil: "load" }); await page.waitForTimeout(1500);
    const rows: (typeof res)[string] = [];
    rows.push({ iter: 0, ...(await metrics(cdp, page)) });
    for (let i = 0; i < ITER; i++) {
      try { await sc.loop(page, i); } catch (e) { console.log("loop err", sc.name, i, String(e).slice(0, 120)); break; }
      if ((i + 1) % 10 === 0) rows.push({ iter: i + 1, ...(await metrics(cdp, page)) });
    }
    res[sc.name] = rows; await ctx.close();
    console.log(sc.name, JSON.stringify(rows));
  }
  fs.mkdirSync(RAW, { recursive: true });
  fs.writeFileSync(path.join(RAW, `memory-${Date.now()}.json`), JSON.stringify({ meta: { at: new Date().toISOString(), iterations: ITER, note: "CPU/네트워크 스로틀 없음, 목 지연 " + MOCK_API_DELAY_MS + "ms, GC 2회 후 측정" }, res }, null, 1));
});
