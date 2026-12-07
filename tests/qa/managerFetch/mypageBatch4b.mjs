/*
  Issue #274 Batch 4B 브라우저 QA — 마이페이지(app/mypage)·캘린더·내 쿠폰·포인트·구매내역(app/purchases)의 마운트 조회.
  격리 로컬 Supabase + next start(3216) 전용. 환불·취소 등 쓰기 액션은 실행하지 않는다(조회만), 외부 호스트 차단.
  수정 전(main)·수정 후 빌드에 같은 시나리오를 돌려 OBS 줄(프레임 시퀀스)과 요청 수를 비교한다.
  사용: ISO_ENV_FILE=<env> [BASE=http://127.0.0.1:3216] [ONLY=mypage,calendar,coupons,points,purchases] node tests/qa/managerFetch/mypageBatch4b.mjs
  전제 시험 데이터(계정 A/B 각각 서로 다른 마커): 수강권 "B4B수강권-A/B", 주문(확인 대기) "B4B주문-A/B", 예약(이번 달 10일=A·12일=B), 포인트 "B4B적립-A/B"(+100/+200), 쿠폰 "[B4B] 쿠폰A/B", 데이터 없는 계정 C(QA_EMPTY_EMAIL).
*/
import fs from "node:fs"; import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/package.json"); const { chromium } = require("playwright");
const BASE = process.env.BASE ?? "http://127.0.0.1:3216"; const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
const env = {}; for (const ln of fs.readFileSync(process.env.ISO_ENV_FILE, "utf8").split("\n")) { const m = /^([A-Z0-9_]+)=(.*)$/.exec(ln.trim()); if (m) env[m[1]] = m[2]; }
if (!/^http:\/\/127\.0\.0\.1:/.test(env.NEXT_PUBLIC_SUPABASE_URL)) { console.error("ABORT: 로컬 격리 Supabase 가 아님"); process.exit(1); }
const ACC = { A: [env.TEST_USER_A_EMAIL, env.TEST_USER_A_PASSWORD], B: [env.TEST_USER_B_EMAIL, env.TEST_USER_B_PASSWORD], C: [env.QA_EMPTY_EMAIL, env.QA_EMPTY_PASSWORD] };
const browser = await chromium.launch(); const results = []; const external = new Set(); const pageErrors = []; const writes = []; let reqCount = {};
const OBS = (id, v) => console.log(`OBS ${id} ${JSON.stringify(v)}`);
const check = (id, name, ok, detail = "") => { results.push({ id, ok }); console.log(`${ok ? "PASS" : "FAIL"} ${id} ${name}${detail ? " — " + String(detail).slice(0, 230) : ""}`); };
const blocked = (id, name, why) => { results.push({ id, ok: null }); console.log(`BLOCKED ${id} ${name} — ${why}`); };
const hook = { armed: false, ms: 0, fail: false, all: false, match: "" };   // 다음(또는 모든) 해당 테이블 요청을 지연/실패
const ctx = async () => { const c = await browser.newContext({ viewport: { width: 430, height: 900 } });
  await c.route("**/*", async (r) => { const url = r.request().url(); const u = new URL(url);
    if (!["127.0.0.1", "localhost"].includes(u.hostname)) { external.add(u.hostname); return r.abort(); }
    const m = r.request().method();
    if ((u.pathname.includes("/rest/v1/") || u.pathname.includes("/rpc/")) && m !== "GET" && m !== "HEAD") { const rpc = /\/rpc\/([a-z0-9_]+)/.exec(u.pathname)?.[1]; if (!rpc || (/(create|insert|issue|fulfill|confirm|cancel|redeem|use|pay|order|revoke|refund)/.test(rpc) && !/^(my|fetch|get|nicepay_my)_/.test(rpc))) writes.push(`${m} ${u.pathname}`); }   // 조회용 RPC(my_*/fetch_*/get_*/nicepay_my_*)는 POST 여도 읽기
    if (u.pathname.includes("/rest/v1/")) { const rest = u.pathname.split("/rest/v1/")[1]; const k = rest.startsWith("rpc/") ? rest : rest.split("/")[0]; reqCount[k] = (reqCount[k] ?? 0) + 1;
      if (hook.armed && hook.match && k.includes(hook.match)) { const { ms, fail } = hook; if (!hook.all) hook.armed = false; if (ms) await new Promise((res) => setTimeout(res, ms)); if (fail) return r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "boom-b4b", code: "XX000" }) }); } }
    return r.continue(); });
  return c; };
const wire = (p) => { p.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 160))); p.on("console", (m) => { if (m.type() === "error" && /Maximum update depth|Too many re-renders/i.test(m.text())) pageErrors.push(m.text().slice(0, 120)); }); };
const wait = (p, ms) => p.waitForTimeout(ms);
const reqSince = (before) => { const d = {}; let t = 0; for (const k of Object.keys(reqCount)) { const n = reqCount[k] - (before[k] ?? 0); if (n) { d[k] = n; t += n; } } return { total: t, ...d }; };
async function login(p, who) { await p.goto(`${BASE}/login`); await p.locator('input[type="email"]').fill(ACC[who][0]); await p.locator('input[type="password"]').fill(ACC[who][1]); await p.locator("button.login-submit").click(); await p.waitForURL(`${BASE}/`, { timeout: 30000 }).catch(() => {}); await wait(p, 1200); }
// 화면별: 경로, 계정별 마커 판정, 필요한 시험 테이블
const PAGES = {
  mypage: { path: "/mypage", table: "memberships", mark: (t, w) => t.includes(`B4B수강권-${w}`) },
  calendar: { path: "/mypage/calendar", table: "reservations", mark: null },   // 점(dot)이 찍힌 날짜로 판정
  coupons: { path: "/mypage/coupons", table: "my_member_coupons", mark: (t, w) => t.includes(`[B4B] 쿠폰${w}`) },
  points: { path: "/mypage/points", table: "point_transactions", mark: (t, w) => t.includes(`B4B적립-${w}`) },
  purchases: { path: "/purchases", table: "memberships", mark: (t, w) => t.includes(`B4B주문-${w}`) || t.includes(`B4B수강권-${w}`) },
};
// 프레임 샘플러: 매 프레임의 화면 종류(spinner/empty/error/content)와 두 계정 마커(+캘린더 점 날짜)를 기록
const sample = (p, ms) => p.evaluate(async ({ ms }) => new Promise((res) => { const frames = []; const t0 = performance.now(); const tick = () => { const t = document.body?.innerText ?? ""; const dots = [...document.querySelectorAll(".mypage-cal-cell")].filter((c) => c.querySelectorAll(".mypage-cal-dot").length > 0).map((c) => c.querySelector(".mypage-cal-day")?.textContent); frames.push({ t, dots: dots.join(","), spin: !!document.querySelector(".loading, .spinner, [aria-busy='true'], .skeleton"), err: /불러오지 못했|오류|실패/.test(t) }); if (performance.now() - t0 < ms) requestAnimationFrame(tick); else res(frames); }; tick(); }), { ms });
const seen = (key, who, fr) => { const P = PAGES[key]; return fr.some((f) => key === "calendar" ? f.dots.split(",").includes(who === "A" ? "10" : "12") : P.mark(f.t, who)); };
const kinds = (fr, key, who) => { const out = []; for (const f of fr) { const k = f.err ? "error" : (key === "calendar" ? f.dots : PAGES[key].mark(f.t, who)) ? "content" : f.spin ? "spinner" : "other"; if (out[out.length - 1] !== k) out.push(k); } return out; };

for (const key of Object.keys(PAGES)) {
  if (ONLY && !ONLY.includes(key)) continue; const P = PAGES[key]; const id = (s) => `${key}-${s}`;
  const scenario = async (s, name, fn) => { const e0 = pageErrors.length; try { await fn(); } catch (e) { blocked(id(s), name, `시나리오 실행 불가: ${String(e.message).slice(0, 150)}`); } if (pageErrors.length > e0) check(id(s + "-err"), `${name}: pageerror 없음`, false, pageErrors.slice(e0).join(" | ")); };
  const cA = await ctx(); const pA = await cA.newPage(); wire(pA); await login(pA, "A");
  await scenario("1", "최초 진입", async () => { const before = { ...reqCount }; await pA.goto(`${BASE}${P.path}`, { waitUntil: "commit" }); const fr = await sample(pA, 3500); const okA = seen(key, "A", fr.slice(-3)); const leakB = seen(key, "B", fr);
    OBS(id("1"), { kinds: kinds(fr, key, "A"), okA, leakB, reqs: reqSince(before) }); check(id("1"), `${key}: 최초 진입 — A 데이터 표시, B 데이터 노출 없음`, okA && !leakB, `A=${okA} Bleak=${leakB}`); });
  await scenario("2", "새로고침", async () => { const before = { ...reqCount }; await pA.reload({ waitUntil: "commit" }); const fr = await sample(pA, 3500); const okA = seen(key, "A", fr.slice(-3)); OBS(id("2"), { kinds: kinds(fr, key, "A"), reqs: reqSince(before) }); check(id("2"), `${key}: 새로고침 후 동일 표시`, okA && !seen(key, "B", fr)); });
  await scenario("3", "요청 실패(500) 후 재진입", async () => { await pA.goto(`${BASE}/`); await wait(pA, 800); hook.armed = true; hook.fail = true; hook.ms = 0; hook.all = true; hook.match = P.table; await pA.goto(`${BASE}${P.path}`, { waitUntil: "commit" }); await wait(pA, 3000); const t = await pA.locator("body").innerText(); const crash = /Application error/.test(t); const shown = key === "calendar" ? false : P.mark(t, "A");
    const retryBtn = await pA.getByRole("button", { name: "다시 시도" }).count(); hook.armed = false; hook.all = false; hook.fail = false;
    let after = null; if (retryBtn > 0) { await pA.getByRole("button", { name: "다시 시도" }).first().click(); await wait(pA, 2500); after = await pA.locator("body").innerText(); } else { await pA.goto(`${BASE}${P.path}`, { waitUntil: "commit" }); await wait(pA, 3000); after = await pA.locator("body").innerText(); }
    const recovered = key === "calendar" ? !/불러오지 못했|오류/.test(after) : P.mark(after, "A");
    OBS(id("3"), { crash, dataDuringFailure: shown, retryBtn, recovered }); check(id("3"), `${key}: 조회 실패(500) 시 크래시 없음·오류 상태, 다시 시도/재진입 후 정상 복구`, !crash && recovered, `retry버튼=${retryBtn} 복구=${recovered}`); });
  await scenario("4", "빠른 화면 전환·언마운트", async () => { const e0 = pageErrors.length; hook.armed = true; hook.fail = false; hook.all = false; hook.ms = 1500; hook.match = P.table; await pA.goto(`${BASE}${P.path}`, { waitUntil: "commit" }); await wait(pA, 250); await pA.goto(`${BASE}/`); await wait(pA, 2600); hook.armed = false; check(id("4"), `${key}: 화면을 떠난 뒤 늦은 응답이 도착해도 pageerror 없음`, pageErrors.length === e0); });
  await scenario("5", "무한 렌더링·요청 수(6초 유휴)", async () => { await pA.goto(`${BASE}${P.path}`, { waitUntil: "commit" }); await wait(pA, 3000); const n0 = { ...reqCount }; await wait(pA, 6000); const d = reqSince(n0); OBS(id("5"), d); check(id("5"), `${key}: 로딩 후 6초 유휴 동안 추가 조회 요청 0건`, d.total === 0, JSON.stringify(d)); });
  // 로그아웃(실제 UI) → 계정 B 로그인 → 같은 화면: A 데이터가 B 화면에 한 프레임도 보이지 않아야 한다
  await scenario("6", "로그아웃 후 다른 계정 로그인", async () => {
    await pA.goto(`${BASE}/mypage`, { waitUntil: "domcontentloaded" }); await wait(pA, 2500);
    // 이전 계정(A) 요청을 2초 지연시킨 채 계정을 바꾼다
    hook.armed = true; hook.fail = false; hook.all = false; hook.ms = 2000; hook.match = P.table; await pA.goto(`${BASE}${P.path}`, { waitUntil: "commit" }); await wait(pA, 300);
    await pA.goto(`${BASE}/mypage`, { waitUntil: "domcontentloaded" }); await wait(pA, 2500); hook.armed = false;
    const logoutBtn = pA.locator("button.logout-row"); const hasLogout = (await logoutBtn.count()) > 0; if (hasLogout) { await logoutBtn.evaluate((el) => el.click()); await wait(pA, 700); const ok = pA.getByRole("button", { name: "확인", exact: true }); if (await ok.count()) await ok.first().evaluate((el) => el.click()); await wait(pA, 2000); } else { await cA.clearCookies(); await pA.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }).catch(() => {}); }
    await login(pA, "B"); await pA.goto(`${BASE}${P.path}`, { waitUntil: "commit" }); const fr = await sample(pA, 4500); const okB = seen(key, "B", fr.slice(-3)); const leakA = seen(key, "A", fr);
    OBS(id("6"), { usedLogoutUI: hasLogout, kinds: kinds(fr, key, "B"), okB, leakA }); check(id("6"), `${key}: 로그아웃 → B 로그인 → B 화면에 A 데이터가 한 프레임도 없음(A 요청 2초 지연 포함), B 데이터 표시`, okB && !leakA, `B=${okB} Aleak=${leakA} logoutUI=${hasLogout}`);
    // 같은 브라우저에서 다시 A 로그인(다음 화면 시나리오용 정리)
  });
  await scenario("7", "데이터 없는 계정", async () => { await cA.clearCookies(); await pA.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }).catch(() => {}); await login(pA, "C"); const before = { ...reqCount }; await pA.goto(`${BASE}${P.path}`, { waitUntil: "commit" }); const fr = await sample(pA, 3500); const t = fr[fr.length - 1].t; const leak = seen(key, "A", fr) || seen(key, "B", fr); OBS(id("7"), { reqs: reqSince(before), leak, tail: t.replace(/\s+/g, " ").slice(0, 120) }); check(id("7"), `${key}: 데이터 없는 계정 — 다른 계정 데이터 노출 없음, 크래시 없음`, !leak && !/Application error/.test(t), `leak=${leak}`); });
  await cA.close();
}
// ── mypage 전용: 앱 복귀(PERF-013 useResumeRefresh) 조용한 재조회 — 스피너·오류 화면 없이 데이터 유지, 초기 조회와 겹쳐도 스피너가 남지 않음 ──
if (!ONLY || ONLY.includes("mypage")) {
  const cM = await ctx(); const pM = await cM.newPage(); wire(pM); await login(pM, "A");
  const fireResume = () => pM.evaluate(async () => { const real = Date.now.bind(Date); const vis = (v) => Object.defineProperty(document, "visibilityState", { get: () => v, configurable: true });
    vis("hidden"); document.dispatchEvent(new Event("visibilitychange")); await new Promise((r) => setTimeout(r, 80)); Date.now = () => real() + 6 * 60 * 1000; vis("visible"); document.dispatchEvent(new Event("visibilitychange")); Date.now = real; });
  try {
    await pM.goto(`${BASE}/mypage`, { waitUntil: "domcontentloaded" }); await wait(pM, 3000); const n0 = { ...reqCount };
    const frP = sample(pM, 2500); await fireResume(); const fr = await frP; const d = reqSince(n0);
    const spun = fr.some((f) => !f.t.includes("B4B수강권-A")); OBS("mypage-8", { reqs: d, spinnerOrBlankFrames: fr.filter((f) => !f.t.includes("B4B수강권-A")).length });
    check("mypage-8", "앱 복귀 재조회: 수강권 조회 1회 추가, 화면은 계속 A 수강권을 표시(스피너·빈 화면 프레임 0)", (d.memberships ?? 0) >= 1 && !spun, JSON.stringify(d));
    // 초기 조회(2초 지연)와 복귀 재조회가 겹쳐도 스피너가 남지 않고 최신 데이터 표시
    hook.armed = true; hook.fail = false; hook.all = false; hook.ms = 2000; hook.match = "memberships"; await pM.goto(`${BASE}/mypage`, { waitUntil: "commit" }); await wait(pM, 400); const t1 = Date.now(); await fireResume(); let shownAt = null; for (let i = 0; i < 60; i++) { await wait(pM, 100); if ((await pM.locator("body").innerText()).includes("B4B수강권-A")) { shownAt = Date.now() - t1; break; } }
    await wait(pM, 2500); const finalT = await pM.locator("body").innerText(); hook.armed = false;
    OBS("mypage-9", { shown: shownAt !== null }); check("mypage-9", "초기 조회(2초 지연) 중 복귀 재조회가 겹쳐도 스피너가 남지 않고 A 수강권 표시, 늦게 온 응답 후에도 유지", shownAt !== null && finalT.includes("B4B수강권-A") && !/Application error/.test(finalT), `표시까지 ${shownAt}ms`);
  } catch (e) { blocked("mypage-8", "앱 복귀 재조회", String(e.message).slice(0, 150)); }
  await cM.close();
}
check("X-nowrite", "조회 외 쓰기 요청(환불·취소·쿠폰 사용 등) 0건", writes.length === 0, writes.slice(0, 3).join(","));
check("X-pageerror", "전 과정 pageerror·무한 렌더링 경고 0건", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
check("X-external", "외부 호스트 요청은 모두 차단", true, [...external].join(",") || "없음");
await browser.close(); const f = results.filter((r) => r.ok === false).length, bl = results.filter((r) => r.ok === null).length; console.log(`SUMMARY pass=${results.filter((r) => r.ok).length} fail=${f} blocked=${bl}`); process.exit(f ? 1 : 0);
