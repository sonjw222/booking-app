/* Phase 2A — React 커밋/렌더 시간 + long task + 요청 수. 대상 서버는 PERF_PORT(기본 3441 = 프로파일링 빌드).
   모든 데이터는 mock(고정 지연 PERF_API_DELAY ms)이고 모바일 스로틀(390x844, CPU 4x, 9Mbps/70ms)은 기존 하네스와 같다.
   PERF_MODE=base|scale|nav|parse, PERF_RUNS, PERF_SCALES(쉼표), PERF_ONLY(화면 id 부분일치).
   결과: logs/raw/profiler-<mode>-<ts>.json */
import { test, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { MOCK_API_DELAY_MS, PROFILE, newContext, setup, throttle, type Role } from "./support";
import { PROFILER_HOOK_SCRIPT, installScale, median } from "./support_profiler";

const MODE = process.env.PERF_MODE ?? "base";
const RUNS = Number(process.env.PERF_RUNS ?? 5);
const SCALES = (process.env.PERF_SCALES ?? "10,100,500,1000").split(",").map(Number);
const ONLY = (process.env.PERF_ONLY ?? "").split(",").filter(Boolean);
const PORT = process.env.PERF_PORT ?? "3441";

type Step = { name: string; run: (p: Page) => Promise<void> };
type Screen = { id: string; label: string; route: string; role: Role; scaleSensitive?: boolean; steps: Step[] };

const click = (sel: string, nth = 0) => async (p: Page) => { await p.locator(sel).nth(nth).click({ timeout: 4000 }); };
const clickText = (text: string | RegExp, nth = 0) => async (p: Page) => { await p.getByText(text).nth(nth).click({ timeout: 4000 }); };
const typeSlow = (sel: string, text: string) => async (p: Page) => { const l = p.locator(sel).first(); await l.click({ timeout: 4000 }); await l.pressSequentially(text, { delay: 120 }); };
const clearInput = (sel: string) => async (p: Page) => { await p.locator(sel).first().fill("", { timeout: 4000 }); };

const SCREENS: Screen[] = [
  { id: "home", label: "홈(회원)", route: "/", role: "member", steps: [
    { name: "카테고리 칩 클릭(이동 전 hover/press)", run: async (p) => { await p.locator("a[href^='/category']").first().hover({ timeout: 4000 }); } },
  ] },
  { id: "search", label: "검색", route: "/search", role: "member", steps: [
    { name: "키워드 입력 '요가'(글자당 120ms)", run: typeSlow("#discovery-search", "요가") },
    { name: "결과 종류(scope) 전환", run: async (p) => { await p.locator(".discovery-scopes button").nth(1).click({ timeout: 4000 }); } },
    { name: "키워드 지움", run: clearInput("#discovery-search") },
  ] },
  { id: "center", label: "센터 상세", route: "/center/c-near", role: "member", steps: [
    { name: "지도 시트 열기", run: click(".center-map-link") },
    { name: "지도 시트 닫기(오버레이)", run: async (p) => { await p.locator(".sheet-overlay").first().click({ position: { x: 5, y: 5 }, timeout: 4000 }); } },
  ] },
  { id: "pass", label: "수강권(상품) 상세", route: "/center/c-near", role: "member", steps: [
    { name: "구매 시트 열기(상품 12개)", run: click(".center-bar-btn.buy") },
    { name: "상품 검색 입력 '하타 3'", run: typeSlow(".sheet input[type=search], .sheet input[type=text], .sheet input:not([type])", "하타 3") },
    { name: "상품 설명(ⓘ) 시트 열기", run: async (p) => { await p.locator(".center-product-info").first().click({ timeout: 4000 }); } },
    { name: "상품 설명 시트 닫기", run: async (p) => { await p.getByRole("button", { name: "닫기" }).last().click({ timeout: 4000 }); } },
    { name: "구매 시트 닫기", run: async (p) => { await p.locator(".sheet-close-btn").first().click({ timeout: 4000 }); } },
  ] },
  { id: "reservation", label: "예약(수업 목록)", route: "/reservation", role: "member", scaleSensitive: true, steps: [
    { name: "필터 '오후'", run: clickText("오후", 0) },
    { name: "필터 '잔여석만' 토글", run: clickText("잔여석만") },
    { name: "필터 해제('전체')", run: async (p) => { await p.getByText("전체", { exact: true }).first().click({ timeout: 4000 }); } },
    { name: "날짜 변경(다음 날 선택)", run: async (p) => { await p.locator(".cal-day, .daynum-wrap").nth(25).click({ timeout: 4000 }); } },
    { name: "다음 달 이동", run: click("button[aria-label='다음 달']") },
    { name: "이전 달 이동", run: click("button[aria-label='이전 달']") },
    { name: "센터 선택 시트 열기", run: click("button.cal-center-pick") },
    { name: "센터 선택 시트 닫기(오버레이)", run: async (p) => { await p.locator(".sheet-overlay").first().click({ position: { x: 5, y: 5 }, timeout: 4000 }); } },
  ] },
  { id: "cart", label: "장바구니", route: "/cart", role: "member", steps: [
    { name: "항목 수량 +", run: click(".cart-qty-btn", 1) },
  ] },
  { id: "mypage", label: "마이페이지", route: "/mypage", role: "member", steps: [
    { name: "(단계 없음 — 진입 비용만)", run: async () => {} },
  ] },
  { id: "mgr-home", label: "관리자 홈", route: "/manager", role: "manager", steps: [
    { name: "기간 7일", run: clickText("7일", 0) },
    { name: "기간 30일", run: clickText("30일", 0) },
    { name: "오늘 수업 예약인원 클릭(출석부 시트)", run: async (p) => { await p.locator(".class-count.clickable").first().click({ timeout: 4000 }); } },
  ] },
  { id: "mgr-members", label: "관리자 회원 목록", route: "/manager/members", role: "manager", scaleSensitive: true, steps: [
    { name: "이름 검색 '회원00'(글자당 120ms)", run: typeSlow("input[placeholder='이름 검색']", "회원00") },
    { name: "검색 지움", run: clearInput("input[placeholder='이름 검색']") },
    { name: "상태 필터 '이용중'", run: async (p) => { await p.getByText("이용중", { exact: true }).first().click({ timeout: 4000 }); } },
    { name: "회원 상세 시트 열기(첫 행)", run: async (p) => { await p.locator(".mem-row").first().click({ timeout: 4000 }); } },
    { name: "회원 상세 시트 닫기(오버레이)", run: async (p) => { await p.locator(".sheet-overlay").first().click({ position: { x: 5, y: 5 }, timeout: 4000 }); } },
    { name: "+회원 추가 시트 열기", run: async (p) => { await p.locator(".header-action", { hasText: "+회원" }).first().click({ timeout: 4000 }); } },
  ] },
  { id: "mgr-classes", label: "관리자 수업 관리", route: "/manager/classes", role: "manager", scaleSensitive: true, steps: [
    { name: "예약 인원 클릭(명단 시트)", run: async (p) => { await p.locator(".class-row-roster-btn").first().click({ timeout: 4000 }); } },
    { name: "명단 시트 닫기(오버레이)", run: async (p) => { await p.locator(".sheet-overlay").first().click({ position: { x: 5, y: 5 }, timeout: 4000 }); } },
    { name: "날짜 변경(다른 날 선택)", run: async (p) => { await p.getByLabel(/^12월 2[0-9]일$/).first().click({ timeout: 4000 }); } },
    { name: "날짜 복귀(오늘)", run: async (p) => { await p.getByLabel(/^12월 24일$/).first().click({ timeout: 4000 }); } },
    { name: "다음 달 이동", run: click("button[aria-label='다음 달']") },
    { name: "이전 달 이동", run: click("button[aria-label='이전 달']") },
    { name: "수업 등록 시트 열기", run: click(".fab-btn") },
    { name: "수업 등록 시트 닫기", run: async (p) => { await p.locator(".sheet-overlay").first().click({ position: { x: 5, y: 5 }, timeout: 4000 }); } },
  ] },
];

type StepRes = { name: string; ok: boolean; err?: string; commits: number; renderMs: number; maxCommitMs: number; longTasks: number; longBlockingMs: number; requests: number; wallMs: number };
type RunRes = { screen: string; scale: number; run: number; load: StepRes & { script: number; task: number; layout: number; recalc: number; heapMB: number; domNodes: number; bytesJs: number }; steps: StepRes[]; unhandled: string[]; consoleErrors: string[] };

async function mark(page: Page) {
  return page.evaluate(() => { const P = (window as unknown as { __prof: { commits: unknown[]; long: unknown[] } }).__prof; return { c: P.commits.length, l: P.long.length, t: performance.now() }; });
}
async function diff(page: Page, m: { c: number; l: number; t: number }, requests: number, name: string, ok: boolean, err?: string): Promise<StepRes> {
  const r = await page.evaluate((mm) => {
    const P = (window as unknown as { __prof: { commits: { t: number; d: number }[]; long: { t: number; d: number }[] } }).__prof;
    const cs = P.commits.slice(mm.c), ls = P.long.slice(mm.l);
    const lastT = Math.max(mm.t, ...cs.map((x) => x.t));
    return { commits: cs.length, renderMs: cs.reduce((a, x) => a + Math.max(0, x.d), 0), maxCommitMs: Math.max(0, ...cs.map((x) => x.d)), longTasks: ls.length, longBlockingMs: ls.reduce((a, x) => a + Math.max(0, x.d - 50), 0), wall: lastT - mm.t };
  }, m);
  return { name, ok, err, commits: r.commits, renderMs: +r.renderMs.toFixed(1), maxCommitMs: +r.maxCommitMs.toFixed(1), longTasks: r.longTasks, longBlockingMs: Math.round(r.longBlockingMs), requests, wallMs: Math.round(r.wall) };
}
/** 마지막 커밋/요청 후 500ms 동안 변화가 없을 때까지 대기(최대 6초). */
async function settle(page: Page, counter: { n: number }) {
  let lastC = -1, lastN = -1, quiet = 0;
  for (let i = 0; i < 60 && quiet < 5; i++) {
    await page.waitForTimeout(100);
    const c = await page.evaluate(() => (window as unknown as { __prof: { commits: unknown[] } }).__prof.commits.length);
    if (c === lastC && counter.n === lastN) quiet++; else { quiet = 0; lastC = c; lastN = counter.n; }
  }
}

async function runOnce(browser: import("@playwright/test").Browser, s: Screen, scale: number, run: number, withSteps: boolean): Promise<RunRes> {
  const ctx = await newContext(browser); await ctx.addInitScript(PROFILER_HOOK_SCRIPT);
  const page = await ctx.newPage(); await setup(page, s.role, {}); const sc = await installScale(page, { n: scale });
  const counter = { n: 0 }; let jsBytes = 0;
  page.on("request", (r) => { if (/supabase\.co/.test(r.url()) && r.method() !== "OPTIONS") counter.n++; });
  page.on("response", async (r) => { if (/\.js(\?|$)/.test(r.url())) { try { jsBytes += (await r.body()).length; } catch { /* ignore */ } } });
  const errs: string[] = []; page.on("console", (m) => { if (m.type() === "error" && !/websocket/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  const cdp = await throttle(page); await cdp.send("Performance.enable");
  const m0 = { c: 0, l: 0, t: 0 };
  await page.goto(s.route, { waitUntil: "load" }); await settle(page, counter);
  const metrics = await cdp.send("Performance.getMetrics"); const gm = (n: string) => metrics.metrics.find((x) => x.name === n)?.value ?? 0;
  const loadStep = await diff(page, m0, counter.n, "load", true);
  const domNodes = await page.evaluate(() => document.getElementsByTagName("*").length);
  const load = { ...loadStep, script: Math.round(gm("ScriptDuration") * 1000), task: Math.round(gm("TaskDuration") * 1000), layout: Math.round(gm("LayoutDuration") * 1000), recalc: Math.round(gm("RecalcStyleDuration") * 1000), heapMB: +(gm("JSHeapUsedSize") / 1048576).toFixed(1), domNodes, bytesJs: Math.round(jsBytes / 1024) };
  const steps: StepRes[] = [];
  if (withSteps) for (const st of s.steps) {
    const m = await mark(page); const n0 = counter.n; const w0 = Date.now();
    try { await st.run(page); await settle(page, counter); steps.push(await diff(page, m, counter.n - n0, st.name, true)); }
    catch (e) { await settle(page, counter); steps.push({ ...(await diff(page, m, counter.n - n0, st.name, false, String(e).split("\n")[0].slice(0, 120))), wallMs: Date.now() - w0 }); }
  }
  const res: RunRes = { screen: s.id, scale, run, load, steps, unhandled: [...sc.unhandled], consoleErrors: errs.slice(0, 5) };
  await ctx.close(); return res;
}

function save(kind: string, data: unknown) {
  const dir = path.resolve(__dirname, "../logs/raw"); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, `profiler-${kind}-${Date.now()}.json`);
  fs.writeFileSync(f, JSON.stringify({ meta: { at: new Date().toISOString(), port: PORT, runs: RUNS, profile: PROFILE, mockApiDelayMs: MOCK_API_DELAY_MS, mode: MODE, note: "mock Supabase, fake URL. renderMs 는 프로파일링 빌드(PORT=3441)에서만 의미 있음(일반 빌드는 0)." }, results: data }, null, 1));
  console.log("saved", f);
}

test.setTimeout(60 * 60_000);
const pick = (xs: Screen[]) => xs.filter((x) => !ONLY.length || ONLY.some((o) => x.id.includes(o)));

if (MODE === "base") test("base: 10 target screens + interactions (N=10)", async ({ browser }) => {
  const out: RunRes[] = [];
  for (const s of pick(SCREENS)) { for (let r = 1; r <= RUNS; r++) out.push(await runOnce(browser, s, 10, r, true)); const last = out[out.length - 1]; console.log("done", s.id, "load commits", last.load.commits, "render", last.load.renderMs, "steps ok", last.steps.filter((x) => x.ok).length + "/" + last.steps.length, last.steps.filter((x) => !x.ok).map((x) => x.name + " :: " + x.err).join(" | ")); }
  save("base", out);
});

if (MODE === "scale") test("scale: reservation / members / classes × N", async ({ browser }) => {
  const out: RunRes[] = [];
  for (const s of pick(SCREENS.filter((x) => x.scaleSensitive))) for (const n of SCALES) { for (let r = 1; r <= RUNS; r++) out.push(await runOnce(browser, s, n, r, true)); const l = out[out.length - 1]; console.log("done", s.id, n, "load commits", l.load.commits, "render", l.load.renderMs, "dom", l.load.domNodes); }
  save("scale", out);
});

/* 뒤로가기 / 탭 복귀 재조회: 화면 이동은 하단 탭(SPA) → page.goBack(). 탭 복귀는 visibilitychange 로 재현(숨김 시간은 Date.now 이동으로 가장). */
if (MODE === "nav") test("nav: back-navigation & tab-return refetch counts", async ({ browser }) => {
  const out: { scenario: string; run: number; requests: number; commits: number; detail: string[] }[] = [];
  const cases: { id: string; role: Role; start: string; via: (p: Page) => Promise<void>; back: string }[] = [
    { id: "홈 → 검색(링크, push) → 뒤로", role: "member", start: "/", via: async (p) => { await p.locator("a[href='/search']:visible").first().click({ timeout: 4000 }); }, back: "/" },
    { id: "홈 → 센터 카드 → 뒤로", role: "member", start: "/", via: async (p) => { await p.locator("a[href^='/center/']:visible").first().click({ timeout: 4000 }); }, back: "/" },
    { id: "센터 상세 → 구매 시트 → 장바구니 → 뒤로", role: "member", start: "/center/c-near", via: async (p) => { await p.locator(".center-bar-btn.buy").click({ timeout: 4000 }); await p.locator(".cart-link-btn").click({ timeout: 4000 }); }, back: "/center/c-near" },
    { id: "마이페이지 → 예약 내역 → 뒤로", role: "member", start: "/mypage", via: async (p) => { await p.locator("a[href='/my-reservations']:visible").first().click({ timeout: 4000 }); }, back: "/mypage" },
    { id: "예약 → 마이 탭(replace) → (뒤로 없음, 이동 자체의 요청 수)", role: "member", start: "/reservation", via: async (p) => { await p.locator("a[href='/mypage']:visible").first().click({ timeout: 4000 }); }, back: "" },
    { id: "관리자 홈 → 회원 목록 → 뒤로", role: "manager", start: "/manager", via: async (p) => { await p.locator("a[href='/manager/members']:visible").first().click({ timeout: 4000 }); }, back: "/manager" },
  ];
  for (const c of cases) for (let run = 1; run <= RUNS; run++) {
    const ctx = await newContext(browser); await ctx.addInitScript(PROFILER_HOOK_SCRIPT);
    const page = await ctx.newPage(); await setup(page, c.role, {}); await installScale(page, { n: 10 });
    const counter = { n: 0 }; const keys: string[] = [];
    page.on("request", (r) => { if (/supabase\.co/.test(r.url()) && r.method() !== "OPTIONS") { counter.n++; keys.push(`${r.method()} ${new URL(r.url()).pathname.replace("/rest/v1/", "")}`); } });
    await throttle(page); await page.goto(c.start, { waitUntil: "load" }); await settle(page, counter);
    const mf = await mark(page); const nf = counter.n; keys.length = 0;
    try { await c.via(page); } catch (e) { out.push({ scenario: c.id + " (이동 실패)", run, requests: -1, commits: -1, detail: [String(e).slice(0, 100)] }); await ctx.close(); continue; }
    await settle(page, counter);
    const df = await diff(page, mf, counter.n - nf, "forward", true);
    out.push({ scenario: c.id + " [이동 시]", run, requests: df.requests, commits: df.commits, detail: [...keys] });
    if (c.back) {
      const m = await mark(page); const n0 = counter.n; keys.length = 0;
      await page.goBack(); await settle(page, counter);
      const d = await diff(page, m, counter.n - n0, "back", true);
      out.push({ scenario: c.id + " [뒤로 시]", run, requests: d.requests, commits: d.commits, detail: [...keys] });
    }
    await ctx.close();
  }
  const tabs: { id: string; role: Role; route: string }[] = [{ id: "예약", role: "member", route: "/reservation" }, { id: "마이페이지", role: "member", route: "/mypage" }, { id: "홈(회원)", role: "member", route: "/" }, { id: "관리자 홈", role: "manager", route: "/manager" }, { id: "관리자 수업", role: "manager", route: "/manager/classes" }];
  for (const t of tabs) for (const hiddenMs of [10_000, 6 * 60_000]) for (let run = 1; run <= RUNS; run++) {
    const ctx = await newContext(browser); await ctx.addInitScript(PROFILER_HOOK_SCRIPT);
    const page = await ctx.newPage(); await setup(page, t.role, {}); await installScale(page, { n: 10 });
    const counter = { n: 0 }; const keys: string[] = [];
    page.on("request", (r) => { if (/supabase\.co/.test(r.url()) && r.method() !== "OPTIONS") { counter.n++; keys.push(`${r.method()} ${new URL(r.url()).pathname.replace("/rest/v1/", "")}`); } });
    await throttle(page); await page.goto(t.route, { waitUntil: "load" }); await settle(page, counter);
    const m = await mark(page); const n0 = counter.n; keys.length = 0;
    await page.evaluate((shift) => {
      const setVis = (v: string) => { Object.defineProperty(document, "visibilityState", { value: v, configurable: true }); Object.defineProperty(document, "hidden", { value: v === "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); window.dispatchEvent(new Event(v === "hidden" ? "blur" : "focus")); };
      setVis("hidden"); const orig = Date.now; Date.now = () => orig() + shift; setVis("visible");
    }, hiddenMs);
    await settle(page, counter);
    const d = await diff(page, m, counter.n - n0, "return", true);
    out.push({ scenario: `탭 복귀 ${t.id} (숨김 ${hiddenMs / 1000}s 가장)`, run, requests: d.requests, commits: d.commits, detail: [...keys] });
    await ctx.close();
  }
  save("nav", out);
});

/* JS 파싱/실행 비용: Chrome 트레이스(v8.compile / EvaluateScript / FunctionCall)의 메인 스레드 합계. 트레이싱 자체가 시간을 늘리므로 상대 비교용. */
if (MODE === "parse") test("parse: JS compile/evaluate cost via trace", async ({ browser }) => {
  const out: { screen: string; run: number; compileMs: number; evalMs: number; scriptMs: number; parseBgMs: number }[] = [];
  for (const s of pick(SCREENS.filter((x) => ["home", "search", "center", "reservation", "cart", "mypage", "mgr-home", "mgr-members", "mgr-classes"].includes(x.id)))) for (let run = 1; run <= Math.min(RUNS, 3); run++) {
    const ctx = await newContext(browser); await ctx.addInitScript(PROFILER_HOOK_SCRIPT);
    const page = await ctx.newPage(); await setup(page, s.role, {}); await installScale(page, { n: 10 });
    const counter = { n: 0 }; page.on("request", (r) => { if (/supabase\.co/.test(r.url())) counter.n++; });
    await throttle(page);
    await browser.startTracing(page, { categories: ["devtools.timeline", "v8", "disabled-by-default-v8.compile"] });
    await page.goto(s.route, { waitUntil: "load" }); await settle(page, counter);
    const buf = await browser.stopTracing();
    const ev = (JSON.parse(buf.toString()) as { traceEvents: { name: string; ph: string; dur?: number; tid: number; pid: number }[] }).traceEvents;
    const sum = (name: string) => ev.filter((e) => e.name === name && e.ph === "X").reduce((a, e) => a + (e.dur ?? 0), 0) / 1000;
    out.push({ screen: s.id, run, compileMs: +sum("v8.compile").toFixed(1), evalMs: +sum("EvaluateScript").toFixed(1), scriptMs: +sum("FunctionCall").toFixed(1), parseBgMs: +sum("v8.parseOnBackground").toFixed(1) });
    await ctx.close(); console.log("parse", s.id, run, out[out.length - 1]);
  }
  save("parse", out);
});

export { median };
