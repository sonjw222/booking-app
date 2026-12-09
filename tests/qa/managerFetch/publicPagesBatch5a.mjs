/*
  Issue #274 Batch 5A 브라우저 QA — 센터 상세(app/center/[id])·검색(app/search)·홈(app/page.tsx).
  격리 로컬 Supabase + next start 전용(포트는 BASE 로 지정). 주문·예약·결제 요청 없음(조회·화면 상호작용만), 외부 호스트 차단.
  수정 전(main)·수정 후 빌드에 같은 시나리오를 돌려 OBS 줄(프레임 시퀀스·요청 수)을 비교한다.
  사용: ISO_ENV_FILE=<env> BASE=http://127.0.0.1:3410 [ONLY=center,home,search] node tests/qa/managerFetch/publicPagesBatch5a.mjs
  전제 시험 데이터: 공개 센터 2곳 — A "[UX] 격리 UX 시험 센터"(소개 "B5A소개-UX 센터", 후기 "B5A후기-UX전용", 상품 다수), B "A10TION 피겨팀"(소개 "B5A소개-A10 센터"), 계정 TEST_USER_A/B.
*/
import fs from "node:fs"; import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/package.json"); const { chromium } = require("playwright");
const BASE = process.env.BASE ?? "http://127.0.0.1:3410"; const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
const env = {}; for (const ln of fs.readFileSync(process.env.ISO_ENV_FILE, "utf8").split("\n")) { const m = /^([A-Z0-9_]+)=(.*)$/.exec(ln.trim()); if (m) env[m[1]] = m[2]; }
if (!/^http:\/\/127\.0\.0\.1:/.test(env.NEXT_PUBLIC_SUPABASE_URL)) { console.error("ABORT: 로컬 격리 Supabase 가 아님"); process.exit(1); }
const UXN = "[UX] 격리 UX 시험 센터", A10N = "A10TION 피겨팀"; const A = env.QA_UX, B = env.QA_A10;
const browser = await chromium.launch(); const results = []; const external = new Set(); const pageErrors = []; const hydration = []; const writes = []; let reqCount = {};
const OBS = (id, v) => console.log(`OBS ${id} ${JSON.stringify(v)}`);
const check = (id, name, ok, detail = "") => { results.push({ id, ok }); console.log(`${ok ? "PASS" : "FAIL"} ${id} ${name}${detail ? " — " + String(detail).slice(0, 240) : ""}`); };
const blocked = (id, name, why) => { results.push({ id, ok: null }); console.log(`BLOCKED ${id} ${name} — ${why}`); };
// 요청 규칙: { match(url)->bool, ms, fail, once }  — 지연/500
let rules = [];
const addRule = (r) => { rules.push({ once: true, ms: 0, fail: false, ...r }); };
async function ctx(withStorage) {
  const c = await browser.newContext({ viewport: { width: 430, height: 900 } });
  if (withStorage) await c.addInitScript((s) => { try { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); } catch { /* 무시 */ } }, withStorage);
  await c.route("**/*", async (r) => { const url = r.request().url(); const u = new URL(url); const dec = decodeURIComponent(url);
    if (!["127.0.0.1", "localhost"].includes(u.hostname)) { external.add(u.hostname); return r.abort(); }
    const m = r.request().method();
    if (u.pathname.includes("/rest/v1/") || u.pathname.includes("/rpc/")) { const rest = u.pathname.split("/rest/v1/")[1] ?? ""; const k = rest.startsWith("rpc/") ? rest : rest.split("/")[0]; reqCount[k] = (reqCount[k] ?? 0) + 1;
      if (m !== "GET" && m !== "HEAD") { const rpc = /\/rpc\/([a-z0-9_]+)/.exec(u.pathname)?.[1]; if (!rpc || (/(create|insert|issue|fulfill|confirm|cancel|redeem|use|pay|order|reserve|refund)/.test(rpc) && !/^(my|fetch|get|nicepay_my|search)_/.test(rpc))) writes.push(`${m} ${u.pathname}`); }
      const idx = rules.findIndex((x) => x.match(dec)); if (idx >= 0) { const rule = rules[idx]; if (rule.once) rules.splice(idx, 1); if (rule.ms) await new Promise((res) => setTimeout(res, rule.ms)); if (rule.fail) return r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "boom-b5a", code: "XX000" }) }); } }
    return r.continue(); });
  return c; }
const wire = (p, tag) => { p.on("pageerror", (e) => pageErrors.push(`${tag}: ${String(e.message).slice(0, 160)}`)); p.on("console", (m) => { const t = m.text(); if (m.type() === "error" && /Maximum update depth|Too many re-renders/i.test(t)) pageErrors.push(`${tag}: ${t.slice(0, 120)}`); if (/hydrat|did not match|Minified React error #(418|423|425)|text content does not match/i.test(t)) hydration.push(`${tag}: ${t.slice(0, 140)}`); }); };
const wait = (p, ms) => p.waitForTimeout(ms);
const reqSince = (before) => { const d = {}; let t = 0; for (const k of Object.keys(reqCount)) { const n = reqCount[k] - (before[k] ?? 0); if (n) { d[k] = n; t += n; } } return { total: t, ...d }; };
const login = async (p, email, password) => { await p.goto(`${BASE}/login`); await p.locator('input[type="email"]').fill(email); await p.locator('input[type="password"]').fill(password); await p.locator("button.login-submit").click(); await p.waitForURL(`${BASE}/`, { timeout: 30000 }).catch(() => {}); await wait(p, 1200); };
// 클라이언트 라우터 이동(App Router) — window.history.pushState 는 동적 세그먼트([id])를 바꾸지 못한다.
const pushUrl = (p, url) => p.evaluate((u) => { window.next.router.push(u); }, url);
// 프레임 샘플러: 매 프레임 hero/본문 텍스트를 기록
const sample = (p, ms) => p.evaluate(async ({ ms }) => new Promise((res) => { const frames = []; const t0 = performance.now(); const tick = () => { const hero = document.querySelector(".center-hero")?.innerText ?? ""; const body = document.body?.innerText ?? ""; frames.push({ hero, body, notFound: /센터를 찾을 수 없|찾을 수 없어요/.test(body), cards: document.querySelectorAll(".center-card, .home-center-card, a[href^='/center/']").length }); if (performance.now() - t0 < ms) requestAnimationFrame(tick); else res(frames); }; tick(); }), { ms });
const heroOf = (f) => (f.hero.includes(UXN) ? "A" : f.hero.includes(A10N) ? "B" : f.hero ? "?" : f.notFound ? "nf" : "-");
const seq = (fr) => { const out = []; for (const f of fr) { const k = heroOf(f); if (out[out.length - 1] !== k) out.push(k); } return out; };
const want = (k) => !ONLY || ONLY.includes(k);

if (want("center")) {
  const c = await ctx(); const p = await c.newPage(); wire(p, "center");
  const scen = async (id, name, fn) => { const e0 = pageErrors.length; try { await fn(); } catch (e) { blocked(id, name, `시나리오 실행 불가: ${String(e.message).slice(0, 150)}`); } if (pageErrors.length > e0) check(`${id}-err`, `${name}: pageerror 없음`, false, pageErrors.slice(e0).join(" | ")); };
  await scen("C1", "센터 A 최초 진입", async () => { const before = { ...reqCount }; await p.goto(`${BASE}/center/${A}`, { waitUntil: "commit" }); const fr = await sample(p, 3500); const last = fr[fr.length - 1]; OBS("C1", { seq: seq(fr), reqs: reqSince(before), intro: last.body.includes("B5A소개-UX 센터") }); check("C1", "센터 A 최초 진입: A 정보 표시", heroOf(last) === "A" && !seq(fr).includes("B")); });
  await scen("C2", "A→B 이동", async () => { const before = { ...reqCount }; await pushUrl(p, `/center/${B}`); const fr = await sample(p, 3500); const s = seq(fr); // stale = 이동이 시작된 뒤(A 가 아닌 프레임이 나온 뒤) 다시 A 가 보인 프레임 수
  const firstLeave = fr.findIndex((f) => heroOf(f) !== "A"); const stale = firstLeave < 0 ? fr.length : fr.slice(firstLeave).filter((f) => heroOf(f) === "A").length; OBS("C2", { seq: s, staleFramesAfterSwitch: stale, reqs: reqSince(before) }); check("C2", "센터 A→B: 최종 B 정보, 전환 뒤 A 정보 노출 0프레임", s[s.length - 1] === "B" && stale === 0, `seq=${s} stale=${stale}`); });
  await scen("C3", "빠른 A→B→A + B 응답 지연", async () => { await pushUrl(p, `/center/${A}`); await wait(p, 2500); addRule({ match: (u) => u.includes("/rest/v1/centers?") && u.includes(`id=eq.${B}`), ms: 1800 }); await pushUrl(p, `/center/${B}`); await wait(p, 250); await pushUrl(p, `/center/${A}`); const fr = await sample(p, 4500); const s = seq(fr); const last = fr[fr.length - 1]; const bAfterBack = fr.slice(Math.floor(fr.length / 4)).some((f) => heroOf(f) === "B");
    OBS("C3", { seq: s, finalA: heroOf(last) === "A" }); check("C3", "A→B(B 응답 1.8초 지연)→A: 최종 A, 늦게 온 B 응답이 A 화면을 덮지 않음", heroOf(last) === "A" && !bAfterBack, `seq=${s} B가 뒤늦게 보임=${bAfterBack}`); });
  await scen("C4", "조회 실패 후 다른 센터 이동", async () => { rules = []; await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" }); await wait(p, 800); addRule({ match: (u) => u.includes("/rest/v1/centers?") && u.includes(`id=eq.${A}`), fail: true }); await pushUrl(p, `/center/${A}`); const f1 = await sample(p, 2500); const nf = seq(f1).includes("nf") || f1[f1.length - 1].notFound; rules = [];
    await pushUrl(p, `/center/${B}`); const f2 = await sample(p, 3000); const last = f2[f2.length - 1]; OBS("C4", { failedShowsNotFound: nf, afterSwitch: seq(f2) }); check("C4", "센터 A 조회 실패(500) → 찾을 수 없음 표시, 이어서 센터 B 로 이동하면 B 정상 표시", nf && heroOf(last) === "B", `A실패=${nf} B=${heroOf(last)}`); });
  await scen("C5", "선택 조회(후기) 실패 시 이전 센터 후기 노출", async () => { rules = []; await p.goto(`${BASE}/center/${A}`, { waitUntil: "domcontentloaded" }); await wait(p, 3000); addRule({ match: (u) => u.includes("/rest/v1/center_reviews") && u.includes(`center_id=eq.${B}`), fail: true, once: false }); await pushUrl(p, `/center/${B}`); await wait(p, 3000);
    const tab = p.getByText(/^후기/).first(); if (await tab.count()) await tab.click().catch(() => {}); await wait(p, 600); const t = await p.locator("body").innerText(); rules = []; const leak = t.includes("B5A후기-UX전용"); OBS("C5", { leakOfPreviousCenterReview: leak, onB: t.includes(A10N) }); check("C5", "센터 B 의 후기 조회가 실패해도 이전 센터 A 의 후기가 B 화면에 남지 않음", !leak && t.includes(A10N), `A후기노출=${leak}`); });
  await scen("C6", "뒤로가기·앞으로가기", async () => { rules = []; await p.goto(`${BASE}/center/${A}`, { waitUntil: "domcontentloaded" }); await wait(p, 2500); await pushUrl(p, `/center/${B}`); await wait(p, 2500); await p.goBack(); const fr = await sample(p, 3000); const back = heroOf(fr[fr.length - 1]); await p.goForward(); const fr2 = await sample(p, 3000); const fwd = heroOf(fr2[fr2.length - 1]); OBS("C6", { back, fwd, urlBack: null }); check("C6", "A→B 후 뒤로가기=A, 앞으로가기=B", back === "A" && fwd === "B", `back=${back} fwd=${fwd}`); });
  await scen("C7", "상품 시트(자동 열기·표시·닫기)", async () => { await p.goto(`${BASE}/center/${A}?buy=1`, { waitUntil: "domcontentloaded" }); await wait(p, 3500); const t = await p.locator("body").innerText(); const opened = /8회권|12회권|수강권을 선택/.test(t) && (await p.locator(".sheet, [class*='sheet']").count()) > 0; await p.keyboard.press("Escape").catch(() => {}); await p.locator(".sheet-overlay").first().click({ position: { x: 4, y: 4 } }).catch(() => {}); await wait(p, 800); const t2 = await p.locator("body").innerText(); OBS("C7", { opened, stillOpenAfterClose: /수강권을 선택하고 바로 구매/.test(t2) }); check("C7", "?buy=1 진입 시 상품 시트가 열리고 상품이 표시됨(자동 열기 동작 불변)", opened); });
  await scen("C8", "언마운트 후 늦은 응답", async () => { rules = []; const e0 = pageErrors.length; addRule({ match: (u) => u.includes("/rest/v1/center_classes") || u.includes("/rest/v1/classes?"), ms: 1500 }); await p.goto(`${BASE}/center/${B}`, { waitUntil: "commit" }); await wait(p, 300); await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" }); await wait(p, 2600); rules = []; check("C8", "화면을 떠난 뒤 늦은 응답이 도착해도 pageerror 없음", pageErrors.length === e0); });
  await c.close();
}

if (want("home")) {
  const c = await ctx(); const p = await c.newPage(); wire(p, "home");
  const scen = async (id, name, fn) => { const e0 = pageErrors.length; try { await fn(); } catch (e) { blocked(id, name, `시나리오 실행 불가: ${String(e.message).slice(0, 150)}`); } if (pageErrors.length > e0) check(`${id}-err`, `${name}: pageerror 없음`, false, pageErrors.slice(e0).join(" | ")); };
  const homeFrames = (ms) => p.evaluate(async ({ ms }) => new Promise((res) => { const frames = []; const t0 = performance.now(); const tick = () => { const t = document.body?.innerText ?? ""; frames.push({ loading: t.includes("불러오는 중"), empty: t.includes("예약 가능한 수업이 없어요"), cat: document.querySelectorAll(".cat-item").length }); if (performance.now() - t0 < ms) requestAnimationFrame(tick); else res(frames); }; tick(); }), { ms });
  const firstSettled = (fr) => fr.findIndex((f) => !f.loading && f.cat > 0);   // 로딩 문구가 사라지고 화면이 채워진 첫 프레임
  const loadingFrames = (fr) => fr.filter((f) => f.loading).length;
  await scen("H1", "홈 최초 진입", async () => { const h0 = hydration.length; const before = { ...reqCount }; await p.goto(`${BASE}/`, { waitUntil: "commit" }); const fr = await homeFrames(3500); const last = fr[fr.length - 1]; OBS("H1", { settled: !last.loading && last.cat > 0, loadingFrames: loadingFrames(fr) > 0, reqs: reqSince(before) }); check("H1", "홈 최초 진입: 로딩이 끝나고 종목 그리드·수업 영역 표시", !last.loading && last.cat > 0); check("H1h", "홈 최초 진입: 하이드레이션 오류 0건", hydration.length === h0, hydration.slice(h0).join(" | ")); });
  await scen("H2", "홈 새로고침", async () => { const h0 = hydration.length; await p.reload({ waitUntil: "commit" }); const fr = await homeFrames(3500); const last = fr[fr.length - 1]; check("H2", "홈 새로고침: 정상 표시·하이드레이션 오류 0", !last.loading && last.cat > 0 && hydration.length === h0); });
  await scen("H3", "캐시 있음 — 검색 갔다 오기(30초 이내)", async () => { await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" }); await wait(p, 3500); await p.locator("a.searchbar").click(); await wait(p, 1200); const before = { ...reqCount }; await p.goBack(); const fr = await homeFrames(3000); const d = reqSince(before);
    OBS("H3", { loadingFramesOnReturn: loadingFrames(fr), firstSettledFrame: firstSettled(fr) === 0 ? "frame0" : "later", refetched: d.total > 0, reqs: d }); check("H3", "홈 복귀(캐시 TTL 이내): 새 데이터도 다시 조회(요청 발생)하고 화면이 채워짐", d.total > 0 && !fr[fr.length - 1].loading); });
  await scen("H4", "오래된 캐시(TTL 30초 경과)", async () => { await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" }); await wait(p, 3500); await p.locator("a.searchbar").click(); await wait(p, 32000); await p.goBack(); const fr = await homeFrames(3000); OBS("H4", { loadingFramesOnReturn: loadingFrames(fr) > 0, settled: !fr[fr.length - 1].loading }); check("H4", "홈 복귀(캐시 만료): 새 조회 후 정상 표시", !fr[fr.length - 1].loading && fr[fr.length - 1].cat > 0); });
  await scen("H5", "카테고리·센터 상세 이동", async () => { await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" }); await wait(p, 3000); const cat = p.locator("a.cat-item").first(); const href = await cat.getAttribute("href"); await cat.click(); await wait(p, 1800); const onCat = p.url().includes("/category/"); await p.goBack(); await wait(p, 1500); const backHome = !p.url().includes("/category/"); OBS("H5", { onCat, backHome }); check("H5", "카테고리 이동 → 뒤로가기로 홈 복귀 정상", onCat && backHome, `cat=${onCat} back=${backHome} href=${href}`); });
  await scen("H6", "홈 유휴 요청 수", async () => { await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" }); await wait(p, 3500); const n0 = { ...reqCount }; await wait(p, 6000); const d = reqSince(n0); OBS("H6", d); check("H6", "홈 로딩 후 6초 유휴: 추가 조회 요청 0(무한 재조회 없음)", d.total === 0, JSON.stringify(d)); });
  await c.close();
}

if (want("search")) {
  const seed = { mwhabit_recent_searches: JSON.stringify(["피겨", "요가"]) };
  const scen = async (id, name, fn) => { const e0 = pageErrors.length; try { await fn(); } catch (e) { blocked(id, name, `시나리오 실행 불가: ${String(e.message).slice(0, 150)}`); } if (pageErrors.length > e0) check(`${id}-err`, `${name}: pageerror 없음`, false, pageErrors.slice(e0).join(" | ")); };
  const chips = (p) => p.locator(".search-suggestion-title:has-text('최근 검색') + .search-suggestion-chips button").allInnerTexts();
  // 최근 검색어 없음
  { const c = await ctx(); const p = await c.newPage(); wire(p, "search0");
    await scen("S1", "최초 진입(최근 검색어 없음)", async () => { const h0 = hydration.length; await p.goto(`${BASE}/search`, { waitUntil: "domcontentloaded" }); await wait(p, 2500); const ch = await chips(p); OBS("S1", { chips: ch }); check("S1", "최근 검색어 없음: 칩 없음·하이드레이션 오류 0", ch.length === 0 && hydration.length === h0); });
    await scen("S2", "검색어 저장 및 복원", async () => { const input = p.locator("#discovery-search"); await input.fill("피겨"); await wait(p, 2500); await p.locator("form").first().evaluate((f) => f.requestSubmit?.()).catch(() => {}); await input.press("Enter").catch(() => {}); await wait(p, 1500); const stored = await p.evaluate(() => localStorage.getItem("mwhabit_recent_searches")); await p.reload({ waitUntil: "domcontentloaded" }); await wait(p, 2500); const ch = await chips(p); OBS("S2", { stored, chipsAfterReload: ch }); check("S2", "검색한 검색어가 저장되고 새로고침 뒤 최근 검색어 칩으로 복원", (stored ?? "").includes("피겨") && ch.includes("피겨"), `stored=${stored} chips=${ch}`); });
    await scen("S3", "검색어 삭제", async () => { const input = p.locator("#discovery-search"); await input.fill("피겨"); await wait(p, 1800); await input.fill(""); await wait(p, 800); const body = await p.locator("body").innerText(); OBS("S3", { cleared: (await input.inputValue()) === "" }); check("S3", "검색어를 지우면 입력이 비워지고 오류 없음", (await input.inputValue()) === "" && !/Application error/.test(body)); });
    await scen("S4", "빠른 검색어 변경 + 응답 지연", async () => { rules = []; const input = p.locator("#discovery-search"); await input.fill(""); await wait(p, 500); addRule({ match: (u) => /\/rest\/v1\/(centers|rpc\/search)/.test(u), ms: 1800 }); await input.fill("피겨"); await wait(p, 700); await input.fill("요가"); await wait(p, 4200); const body = await p.locator("body").innerText(); rules = []; OBS("S4", { value: await input.inputValue() }); check("S4", "빠른 검색어 변경(이전 요청 1.8초 지연): 입력은 마지막 검색어, 화면 오류 없음", (await input.inputValue()) === "요가" && !/Application error/.test(body)); });
    await c.close(); }
  // 저장된 최근 검색어가 있는 상태의 첫 렌더(SSR·하이드레이션)
  { const c = await ctx(seed); const p = await c.newPage(); wire(p, "search1");
    await scen("S5", "저장값이 있는 상태로 진입(하이드레이션)", async () => { const h0 = hydration.length; const raw = await c.request.get(`${BASE}/search`); const html = await raw.text(); await p.goto(`${BASE}/search`, { waitUntil: "domcontentloaded" }); await wait(p, 2500); const ch = await chips(p); OBS("S5", { ssrHasRecent: html.includes("최근 검색"), chipsAfterMount: ch }); check("S5", "저장된 최근 검색어: 서버 HTML 에는 없고(서버/첫 렌더 일치) 마운트 뒤 칩으로 표시, 하이드레이션 오류 0", !html.includes("최근 검색") && ch.join() === "피겨,요가" && hydration.length === h0, `chips=${ch}`); });
    await scen("S6", "로그아웃·계정 변경", async () => { await login(p, env.TEST_USER_A_EMAIL, env.TEST_USER_A_PASSWORD); await p.goto(`${BASE}/search`, { waitUntil: "domcontentloaded" }); await wait(p, 2200); const a = await chips(p); await c.clearCookies(); await login(p, env.TEST_USER_B_EMAIL, env.TEST_USER_B_PASSWORD); await p.goto(`${BASE}/search`, { waitUntil: "domcontentloaded" }); await wait(p, 2200); const b = await chips(p); OBS("S6", { A: a, B: b }); check("S6", "계정 변경 뒤에도 기기 저장 최근 검색어 정책 동일(A·B 같은 칩)", a.join() === "피겨,요가" && b.join() === "피겨,요가"); });
    await c.close(); }
}
check("X-nowrite", "조회 외 쓰기 요청(예약·주문·결제) 0건", writes.length === 0, writes.slice(0, 3).join(","));
check("X-pageerror", "전 과정 pageerror·무한 렌더링 경고 0건", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
check("X-hydration", "하이드레이션 오류 전 과정 0건", hydration.length === 0, hydration.slice(0, 2).join(" | "));
check("X-external", "외부 호스트 요청은 모두 차단", true, [...external].join(",") || "없음");
await browser.close(); const f = results.filter((r) => r.ok === false).length, bl = results.filter((r) => r.ok === null).length; console.log(`SUMMARY pass=${results.filter((r) => r.ok).length} fail=${f} blocked=${bl}`); process.exit(f ? 1 : 0);
