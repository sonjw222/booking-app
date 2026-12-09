/*
  Issue #274 Batch 5B 브라우저 QA — 알림 설정(app/settings/notifications)·테마 설정(app/settings/theme)·운영자 후기 신고(app/admin/reviews).
  격리 로컬 Supabase + next start 전용(BASE 로 포트 지정). 신고 처리 등 쓰기 액션은 실행하지 않는다(조회·화면 상호작용만), 외부 호스트 차단.
  수정 전(main)·수정 후 빌드에 같은 시나리오를 돌려 OBS 줄을 비교한다.
  사용: ISO_ENV_FILE=<env> BASE=http://127.0.0.1:3510 [ONLY=noti,theme,admin] node tests/qa/managerFetch/settingsAdminBatch5b.mjs
  전제: 운영자 계정=TEST_MANAGER_B(격리 DB 한정 is_platform_admin), 비운영자=TEST_USER_A, review_reports 4건(대기 2·확인 1·기각 1: "B5B신고-대기1/2·확인·기각").
*/
import fs from "node:fs"; import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/package.json"); const { chromium } = require("playwright");
const BASE = process.env.BASE ?? "http://127.0.0.1:3510"; const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null; const want = (k) => !ONLY || ONLY.includes(k);
const env = {}; for (const ln of fs.readFileSync(process.env.ISO_ENV_FILE, "utf8").split("\n")) { const m = /^([A-Z0-9_]+)=(.*)$/.exec(ln.trim()); if (m) env[m[1]] = m[2]; }
if (!/^http:\/\/127\.0\.0\.1:/.test(env.NEXT_PUBLIC_SUPABASE_URL)) { console.error("ABORT: 로컬 격리 Supabase 가 아님"); process.exit(1); }
const browser = await chromium.launch(); const results = []; const external = new Set(); const pageErrors = []; const hydration = []; const writes = []; let reqCount = {}; let rules = [];
const OBS = (id, v) => console.log(`OBS ${id} ${JSON.stringify(v)}`);
const check = (id, name, ok, detail = "") => { results.push({ id, ok }); console.log(`${ok ? "PASS" : "FAIL"} ${id} ${name}${detail ? " — " + String(detail).slice(0, 240) : ""}`); };
const blocked = (id, name, why) => { results.push({ id, ok: null }); console.log(`BLOCKED ${id} ${name} — ${why}`); };
const addRule = (r) => rules.push({ once: true, ms: 0, fail: false, ...r });
async function ctx(initScripts = []) {
  const c = await browser.newContext({ viewport: { width: 430, height: 900 } });
  for (const [fn, arg] of initScripts) await c.addInitScript(fn, arg);
  await c.route("**/*", async (r) => { const url = r.request().url(); const u = new URL(url); const dec = decodeURIComponent(url);
    if (!["127.0.0.1", "localhost"].includes(u.hostname)) { external.add(u.hostname); return r.abort(); }
    if (u.pathname.includes("/rest/v1/") || u.pathname.includes("/rpc/")) { const rest = u.pathname.split("/rest/v1/")[1] ?? ""; const k = rest.startsWith("rpc/") ? rest : rest.split("/")[0]; reqCount[k] = (reqCount[k] ?? 0) + 1;
      if (r.request().method() !== "GET" && r.request().method() !== "HEAD") { const rpc = /\/rpc\/([a-z0-9_]+)/.exec(u.pathname)?.[1]; if (!rpc || !/^(my|fetch|get|nicepay_my|search)_/.test(rpc)) writes.push(`${r.request().method()} ${u.pathname}`); }
      const idx = rules.findIndex((x) => x.match(dec)); if (idx >= 0) { const rule = rules[idx]; if (rule.once) rules.splice(idx, 1); if (rule.ms) await new Promise((res) => setTimeout(res, rule.ms)); if (rule.fail) return r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "boom-b5b", code: "XX000" }) }); } }
    return r.continue(); });
  return c; }
// 저장소 접근 실패 시나리오가 일부러 던지는 SecurityError("denied")는 별도로 센다 — 앱 전체(다른 모듈 포함)의 저장소 읽기에서 나오며, 두 빌드에서 동일한지만 OBS 로 비교한다.
const injected = [];
const wire = (p, tag) => { p.on("pageerror", (e) => { const m = String(e.message); (m.includes("denied") ? injected : pageErrors).push(`${tag}: ${m.slice(0, 160)}`); }); p.on("console", (m) => { const t = m.text(); if (/hydrat|did not match|Minified React error #(418|423|425)|text content does not match/i.test(t)) hydration.push(`${tag}: ${t.slice(0, 140)}`); }); };
const wait = (p, ms) => p.waitForTimeout(ms);
const reqSince = (before) => { const d = {}; let t = 0; for (const k of Object.keys(reqCount)) { const n = reqCount[k] - (before[k] ?? 0); if (n) { d[k] = n; t += n; } } return { total: t, ...d }; };
const login = async (p, email, password) => { await p.goto(`${BASE}/login`); await p.locator('input[type="email"]').fill(email); await p.locator('input[type="password"]').fill(password); await p.locator("button.login-submit").click(); await p.waitForURL(`${BASE}/`, { timeout: 30000 }).catch(() => {}); await wait(p, 1200); };
const scen = async (id, name, fn) => { const e0 = pageErrors.length; try { await fn(); } catch (e) { blocked(id, name, `시나리오 실행 불가: ${String(e.message).slice(0, 150)}`); } if (pageErrors.length > e0) check(`${id}-err`, `${name}: pageerror 없음`, false, pageErrors.slice(e0).join(" | ")); };
const switches = (p) => p.evaluate(() => Object.fromEntries([...document.querySelectorAll("[role=switch]")].map((e) => [e.getAttribute("aria-label"), e.getAttribute("aria-checked")])));
const theme = (p) => p.evaluate(() => ({ attr: document.documentElement.getAttribute("data-theme"), cs: document.documentElement.style.colorScheme, stored: (() => { try { return localStorage.getItem("app_theme"); } catch { return "ERR"; } })(), checked: [...document.querySelectorAll("[role=radio]")].filter((e) => e.getAttribute("aria-checked") === "true").map((e) => e.innerText.split("\n")[0]) }));
const frames = (p, ms, fn) => p.evaluate(async ({ ms, fnSrc }) => new Promise((res) => { const f = new Function("return (" + fnSrc + ")")(); const out = []; const t0 = performance.now(); const tick = () => { out.push(f()); if (performance.now() - t0 < ms) requestAnimationFrame(tick); else res(out); }; tick(); }), { ms, fnSrc: fn.toString() });
const uniq = (arr) => { const o = []; for (const x of arr.map((v) => JSON.stringify(v))) if (o[o.length - 1] !== x) o.push(x); return o; };

// ── 알림 설정 ──
if (want("noti")) {
  const KEY = "noti_prefs"; const saved = { reservation: false, waitlist: true, reminder: false, marketing: true };
  { const c = await ctx(); const p = await c.newPage(); wire(p, "noti0");
    await scen("N1", "저장된 설정 없음", async () => { const h0 = hydration.length; await p.goto(`${BASE}/settings/notifications`, { waitUntil: "domcontentloaded" }); await wait(p, 2500); const sw = await switches(p); OBS("N1", sw); check("N1", "저장된 설정 없음: 기본값(예약·대기 승격·리마인더 켜짐, 혜택 꺼짐), 하이드레이션 오류 0", sw["예약 확정·취소 알림"] === "true" && sw["대기 승격 알림"] === "true" && sw["수업 리마인더"] === "true" && sw["혜택·이벤트 알림"] === "false" && hydration.length === h0, JSON.stringify(sw)); });
    await scen("N3", "토글 저장·새로고침·재진입", async () => { await p.getByRole("switch", { name: "혜택·이벤트 알림" }).click(); await wait(p, 500); const stored = await p.evaluate((k) => localStorage.getItem(k), KEY); await p.reload({ waitUntil: "domcontentloaded" }); await wait(p, 2200); const sw = await switches(p); await p.goto(`${BASE}/mypage`, { waitUntil: "domcontentloaded" }); await wait(p, 1500); await p.goto(`${BASE}/settings/notifications`, { waitUntil: "domcontentloaded" }); await wait(p, 2200); const sw2 = await switches(p); OBS("N3", { stored: JSON.parse(stored ?? "{}"), afterReload: sw["혜택·이벤트 알림"], afterRevisit: sw2["혜택·이벤트 알림"] }); check("N3", "토글한 설정이 저장되고 새로고침·다른 화면 이동 후 재진입에도 유지", sw["혜택·이벤트 알림"] === "true" && sw2["혜택·이벤트 알림"] === "true"); });
    await c.close(); }
  { const c = await ctx([[(a) => { try { localStorage.setItem(a.k, JSON.stringify(a.v)); } catch { /* 무시 */ } }, { k: KEY, v: saved }]]); const p = await c.newPage(); wire(p, "noti1");
    await scen("N2", "저장된 설정 있음(SSR·하이드레이션)", async () => { const h0 = hydration.length; const raw = await c.request.get(`${BASE}/settings/notifications`); const html = await raw.text(); await p.goto(`${BASE}/settings/notifications`, { waitUntil: "commit" }); const fr = await frames(p, 2500, () => { const e = document.querySelector("[role=switch][aria-label='예약 확정·취소 알림']"); return e ? e.getAttribute("aria-checked") : "none"; }); const sw = await switches(p);
      OBS("N2", { seq: uniq(fr), final: { 예약: sw["예약 확정·취소 알림"], 대기: sw["대기 승격 알림"], 리마인더: sw["수업 리마인더"], 혜택: sw["혜택·이벤트 알림"] }, ssrDefaultOn: /aria-label="예약 확정·취소 알림"[^>]*aria-checked="true"|aria-checked="true"[^>]*aria-label="예약 확정·취소 알림"/.test(html) });
      check("N2", "저장된 설정(예약 꺼짐·혜택 켜짐 등): 마운트 뒤 저장값으로 표시, 하이드레이션 오류 0", sw["예약 확정·취소 알림"] === "false" && sw["대기 승격 알림"] === "true" && sw["수업 리마인더"] === "false" && sw["혜택·이벤트 알림"] === "true" && hydration.length === h0, JSON.stringify(sw)); });
    await scen("N5", "로그아웃·재로그인(기기 저장 정책)", async () => { await login(p, env.TEST_USER_A_EMAIL, env.TEST_USER_A_PASSWORD); await p.goto(`${BASE}/settings/notifications`, { waitUntil: "domcontentloaded" }); await wait(p, 2200); const a = await switches(p); await c.clearCookies(); await login(p, env.TEST_USER_B_EMAIL, env.TEST_USER_B_PASSWORD); await p.goto(`${BASE}/settings/notifications`, { waitUntil: "domcontentloaded" }); await wait(p, 2200); const b = await switches(p); OBS("N5", { A: a["혜택·이벤트 알림"], B: b["혜택·이벤트 알림"] }); check("N5", "계정이 바뀌어도 이 기기에 저장된 알림 설정 정책 동일(A·B 같은 값)", a["혜택·이벤트 알림"] === "true" && b["혜택·이벤트 알림"] === "true"); });
    await c.close(); }
  { const c = await ctx([[() => { const bad = () => { throw new DOMException("denied", "SecurityError"); }; try { Object.defineProperty(Storage.prototype, "getItem", { value: bad, configurable: true }); Object.defineProperty(Storage.prototype, "setItem", { value: bad, configurable: true }); } catch { /* 무시 */ } }, null]]); const p = await c.newPage(); wire(p, "noti2");
    await scen("N6", "클라이언트 저장소 접근 실패", async () => { await p.goto(`${BASE}/settings/notifications`, { waitUntil: "domcontentloaded" }); await wait(p, 2500); const t = await p.locator("body").innerText(); const sw = await switches(p); await p.getByRole("switch", { name: "수업 리마인더" }).click().catch(() => {}); await wait(p, 400); const sw2 = await switches(p); OBS("N6", { crashed: /Application error/.test(t), defaults: sw["예약 확정·취소 알림"], afterToggle: sw2["수업 리마인더"] }); check("N6", "저장소 접근 실패: 크래시 없이 기본값 표시, 토글은 세션 안에서 반영", !/Application error/.test(t) && sw["예약 확정·취소 알림"] === "true" && sw2["수업 리마인더"] === "false"); });
    await c.close(); }
}

// ── 테마 설정 ──
if (want("theme")) {
  { const c = await ctx(); const p = await c.newPage(); wire(p, "theme0");
    await scen("T1", "저장된 테마 없음", async () => { const h0 = hydration.length; await p.goto(`${BASE}/settings/theme`, { waitUntil: "domcontentloaded" }); await wait(p, 2500); const t = await theme(p); OBS("T1", t); check("T1", "저장된 테마 없음: '시스템 설정 따르기' 선택, 하이드레이션 오류 0", t.checked[0]?.includes("시스템") && hydration.length === h0, JSON.stringify(t)); });
    await scen("T4", "라이트 선택 → 저장·새로고침·적용", async () => { await p.getByRole("radio", { name: /기본 \(라이트\)/ }).click(); await wait(p, 500); const t1 = await theme(p); await p.reload({ waitUntil: "domcontentloaded" }); await wait(p, 2500); const t2 = await theme(p); OBS("T4", { afterChoose: t1, afterReload: t2 }); check("T4", "라이트를 고르면 저장(app_theme=burgundy)·<html data-theme=burgundy> 적용, 새로고침 후에도 선택·적용 유지", t1.stored === "burgundy" && t1.attr === "burgundy" && t2.checked[0]?.includes("기본") && t2.attr === "burgundy"); });
    await scen("T5", "시스템 테마 변경(system 선택 상태)", async () => { await p.getByRole("radio", { name: /시스템 설정 따르기/ }).click(); await wait(p, 400); await p.emulateMedia({ colorScheme: "dark" }); await wait(p, 600); const d = await theme(p); await p.emulateMedia({ colorScheme: "light" }); await wait(p, 600); const l = await theme(p); OBS("T5", { dark: d.attr, light: l.attr }); check("T5", "'시스템 설정 따르기' 상태에서 OS 다크/라이트 변경 시 <html data-theme> 이 charcoal/burgundy 로 따라감", d.attr === "charcoal" && l.attr === "burgundy", `dark=${d.attr} light=${l.attr}`); });
    await scen("T8", "라이트 모드 디자인(스타일 지문)", async () => { await p.emulateMedia({ colorScheme: "light" }); await p.goto(`${BASE}/settings/theme`, { waitUntil: "domcontentloaded" }); await wait(p, 2500); const fp = await p.evaluate(() => [...document.querySelectorAll(".theme-option")].map((e) => { const cs = getComputedStyle(e); const sw = e.querySelector(".theme-swatch"); return { bg: cs.backgroundColor, color: cs.color, border: cs.borderColor, swatch: sw ? getComputedStyle(sw).backgroundColor : null }; })); OBS("T8", fp); check("T8", "라이트 모드 테마 설정 카드 스타일(배경·글자·테두리·스와치) 3개 옵션이 정상 렌더", fp.length === 3 && fp.every((x) => x.bg)); });
    await c.close(); }
  { const c = await ctx([[() => { try { localStorage.setItem("app_theme", "charcoal"); } catch { /* 무시 */ } }, null]]); const p = await c.newPage(); wire(p, "theme1");
    await scen("T2", "저장된 테마(다크) 있음 — SSR·하이드레이션", async () => { const h0 = hydration.length; await p.goto(`${BASE}/settings/theme`, { waitUntil: "commit" }); const fr = await frames(p, 2500, () => ({ attr: document.documentElement.getAttribute("data-theme"), sel: [...document.querySelectorAll("[role=radio]")].filter((e) => e.getAttribute("aria-checked") === "true").map((e) => e.innerText.split("\n")[0]).join() })); const t = await theme(p); OBS("T2", { seq: uniq(fr).slice(0, 6), final: t }); check("T2", "저장된 테마(다크 모드): 마운트 뒤 '다크 모드' 선택·data-theme=charcoal, 하이드레이션 오류 0", t.checked[0]?.includes("다크") && t.attr === "charcoal" && hydration.length === h0, JSON.stringify(t)); });
    await c.close(); }
  { const c = await ctx([[() => { const bad = () => { throw new DOMException("denied", "SecurityError"); }; try { Object.defineProperty(Storage.prototype, "getItem", { value: bad, configurable: true }); Object.defineProperty(Storage.prototype, "setItem", { value: bad, configurable: true }); } catch { /* 무시 */ } }, null]]); const p = await c.newPage(); wire(p, "theme2");
    await scen("T6", "클라이언트 저장소 접근 실패", async () => { const e0 = pageErrors.length; await p.goto(`${BASE}/settings/theme`, { waitUntil: "domcontentloaded" }); await wait(p, 2500); const t = await p.locator("body").innerText(); const crashed = /Application error|Something went wrong/.test(t) || (await p.locator("[role=radio]").count()) === 0; OBS("T6", { crashed, errors: pageErrors.slice(e0).map((x) => x.slice(0, 60)) }); check("T6", "저장소 접근 실패: 화면이 크래시 없이 열림(옵션 3개 표시)", !crashed, `crashed=${crashed}`); });
    await c.close(); }
}

// ── 운영자 후기 신고 ──
if (want("admin")) {
  const loginAs = async (who) => { const c = await ctx(); const p = await c.newPage(); wire(p, `admin-${who}`); await login(p, who === "admin" ? env.TEST_MANAGER_B_EMAIL : env.TEST_USER_A_EMAIL, who === "admin" ? env.TEST_MANAGER_B_PASSWORD : env.TEST_USER_A_PASSWORD); return { c, p }; };
  const body = (p) => p.locator("body").innerText();
  const tab = (p, label) => p.getByRole("button", { name: label, exact: true }).first();
  { const { c, p } = await loginAs("user");
    await scen("R4", "비운영자 접근", async () => { const before = { ...reqCount }; await p.goto(`${BASE}/admin/reviews`, { waitUntil: "domcontentloaded" }); await wait(p, 2500); const t = await body(p); const d = reqSince(before); OBS("R4", { denied: t.includes("플랫폼 운영자만"), reportsRequests: d["review_reports"] ?? 0 }); check("R4", "비운영자: 접근 불가 안내 표시, 신고 목록 조회 요청 0건", t.includes("플랫폼 운영자만") && (d["review_reports"] ?? 0) === 0, JSON.stringify(d)); });
    await c.close(); }
  { const { c, p } = await loginAs("admin");
    await scen("R1", "운영자 최초 조회", async () => { const before = { ...reqCount }; await p.goto(`${BASE}/admin/reviews`, { waitUntil: "commit" }); const fr = await frames(p, 3500, () => { const t = document.body?.innerText ?? ""; return { d1: t.includes("B5B신고-대기1"), d2: t.includes("B5B신고-대기2"), rev: t.includes("B5B신고-확인"), dis: t.includes("B5B신고-기각") }; }); const last = fr[fr.length - 1]; const d = reqSince(before); OBS("R1", { seq: uniq(fr), reqs: d }); check("R1", "운영자 최초 조회: '대기' 탭에 대기 신고 2건만 표시", last.d1 && last.d2 && !last.rev && !last.dis, JSON.stringify(last)); });
    await scen("R2", "필터(탭) 변경", async () => { const before = { ...reqCount }; await tab(p, "확인 완료").click(); await wait(p, 1500); const a = await body(p); await tab(p, "기각").click(); await wait(p, 1500); const b = await body(p); await tab(p, "대기").click(); await wait(p, 1500); const c3 = await body(p); const d = reqSince(before); OBS("R2", { reviewed: a.includes("B5B신고-확인") && !a.includes("B5B신고-대기1"), dismissed: b.includes("B5B신고-기각") && !b.includes("B5B신고-확인"), pending: c3.includes("B5B신고-대기1"), reqs: d["review_reports"] }); check("R2", "탭 전환(확인 완료·기각·대기)마다 해당 상태만 표시, 탭마다 목록 조회 1회", a.includes("B5B신고-확인") && !a.includes("B5B신고-대기1") && b.includes("B5B신고-기각") && !b.includes("B5B신고-확인") && c3.includes("B5B신고-대기1") && d["review_reports"] === 3, JSON.stringify(d)); });
    await scen("R5", "500 실패 후 복구", async () => { rules = []; addRule({ match: (u) => u.includes("/rest/v1/review_reports"), fail: true }); await tab(p, "확인 완료").click(); await wait(p, 1500); const f = await body(p); const err = /불러오지|boom|오류|실패/.test(f); rules = []; await tab(p, "기각").click(); await wait(p, 1500); const ok = await body(p); OBS("R5", { errorShown: err, recovered: ok.includes("B5B신고-기각") }); check("R5", "신고 목록 조회 실패(500): 오류 표시, 다른 탭으로 이동하면 정상 조회·오류 해제", err && ok.includes("B5B신고-기각") && !/boom/.test(ok), `err=${err}`); });
    await scen("R6", "이전 응답 2초 지연 → 빠른 탭 전환", async () => { rules = []; await tab(p, "확인 완료").click(); await wait(p, 1500); addRule({ match: (u) => u.includes("/rest/v1/review_reports") && u.includes("status=eq.pending"), ms: 1800 }); await tab(p, "대기").click(); await wait(p, 200); await tab(p, "기각").click(); const fr = await frames(p, 4200, () => { const t = document.body?.innerText ?? ""; return { pending: t.includes("B5B신고-대기1"), dismissed: t.includes("B5B신고-기각") }; }); const last = fr[fr.length - 1]; rules = []; OBS("R6", { seq: uniq(fr), final: last }); check("R6", "대기 탭 응답이 늦게 도착해도 최종 화면은 마지막 선택(기각) 목록만 — 늦은 이전 응답이 덮지 않음", last.dismissed && !last.pending, JSON.stringify(last)); });
    await scen("R7", "빠른 화면 이동·언마운트 후 응답", async () => { rules = []; const e0 = pageErrors.length; addRule({ match: (u) => u.includes("/rest/v1/review_reports"), ms: 1500 }); await p.goto(`${BASE}/admin/reviews`, { waitUntil: "commit" }); await wait(p, 600); await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" }); await wait(p, 2600); rules = []; check("R7", "화면을 떠난 뒤 늦은 응답이 도착해도 pageerror 없음", pageErrors.length === e0); });
    await scen("R9", "요청 수(운영자 최초 진입)", async () => { const before = { ...reqCount }; await p.goto(`${BASE}/admin/reviews`, { waitUntil: "domcontentloaded" }); await wait(p, 3000); const d = reqSince(before); OBS("R9", { review_reports: d["review_reports"] ?? 0, accounts: d["accounts"] ?? 0 }); check("R9", "운영자 최초 진입: 신고 목록 조회 1회(중복 없음)", (d["review_reports"] ?? 0) === 1, JSON.stringify(d)); });
    await c.close(); }
}
OBS("injected-storage-errors", injected.length);
check("X-nowrite", "조회 외 쓰기 요청(신고 처리·삭제) 0건", writes.length === 0, writes.slice(0, 3).join(","));
check("X-pageerror", "전 과정 pageerror 0건", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
check("X-hydration", "하이드레이션 오류 전 과정 0건", hydration.length === 0, hydration.slice(0, 2).join(" | "));
check("X-external", "외부 호스트 요청은 모두 차단", true, [...external].join(",") || "없음");
await browser.close(); const f = results.filter((r) => r.ok === false).length, bl = results.filter((r) => r.ok === null).length; console.log(`SUMMARY pass=${results.filter((r) => r.ok).length} fail=${f} blocked=${bl}`); process.exit(f ? 1 : 0);
