/*
  Issue #294 브라우저 QA — 테마 설정(app/settings/theme)에서 localStorage 쓰기가 막혔을 때 choose() 의 uncaught 예외.
  DB 가 필요 없는 화면이라 next start(플레이스홀더 Supabase env 로 빌드한 서버)에 대해 실행한다. 외부 호스트는 차단.
  수정 전(main)·수정 후 빌드에 같은 시나리오를 돌려 OBS 줄을 비교한다.
  사용: TAG=<base|after> BASE=http://127.0.0.1:3620 node tests/qa/managerFetch/themeStorage294.mjs
*/
import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/package.json"); const { chromium } = require("playwright");
const BASE = process.env.BASE ?? "http://127.0.0.1:3620";
const b = await chromium.launch(); const results = []; const hydration = []; const external = new Set();
const OBS = (id, v) => console.log(`OBS ${id} ${JSON.stringify(v)}`);
const check = (id, name, ok, detail = "") => { results.push({ id, ok }); console.log(`${ok ? "PASS" : "FAIL"} ${id} ${name}${detail ? " — " + String(detail).slice(0, 220) : ""}`); };
// 저장소 차단 변형: set/get 이 던지는 예외 종류(QuotaExceededError | SecurityError)와 대상(setItem 만 | 둘 다)
const blockScript = ({ seed, set, get, err }) => { try { if (seed) localStorage.setItem("app_theme", seed); } catch { /* 무시 */ } const mk = (n) => () => { throw new DOMException(n === "Quota" ? "quota exceeded" : "denied", n === "Quota" ? "QuotaExceededError" : "SecurityError"); }; if (set) Object.defineProperty(Storage.prototype, "setItem", { value: mk(err), configurable: true }); if (get) Object.defineProperty(Storage.prototype, "getItem", { value: mk(err), configurable: true }); };
async function open(opts = {}) {
  const c = await b.newContext({ viewport: { width: 430, height: 900 } }); await c.addInitScript(blockScript, { seed: opts.seed ?? null, set: !!opts.set, get: !!opts.get, err: opts.err ?? "Security" });
  await c.route("**/*", (r) => { const u = new URL(r.request().url()); if (["127.0.0.1", "localhost"].includes(u.hostname)) return r.continue(); external.add(u.hostname); return r.abort(); });
  const p = await c.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e.message).slice(0, 80))); p.on("console", (m) => { if (/hydrat|did not match|Minified React error #(418|423|425)/i.test(m.text())) hydration.push(m.text().slice(0, 120)); });
  return { c, p, errs };
}
const state = (p) => p.evaluate(() => ({ sel: [...document.querySelectorAll("[role=radio]")].filter((e) => e.getAttribute("aria-checked") === "true").map((e) => e.innerText.split("\n")[0]).join(), attr: document.documentElement.getAttribute("data-theme"), stored: (() => { try { return localStorage.getItem("app_theme"); } catch { return "ERR"; } })() }));
const go = async (p) => { await p.goto(`${BASE}/settings/theme`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(2200); };
const pick = async (p, re) => { await p.getByRole("radio", { name: re }).click(); await p.waitForTimeout(350); };
const EXP = { dark: "charcoal", light: "burgundy" };

// 1) 정상 저장 + 10) 새로고침 복원 + 11) 재진입 + 6~8) 라이트/다크/시스템
{ const { c, p, errs } = await open(); await p.emulateMedia({ colorScheme: "light" }); await go(p); const e0 = errs.length;
  await pick(p, /다크 모드/); const d = await state(p); await pick(p, /기본 \(라이트\)/); const l = await state(p); await pick(p, /다크 모드/); await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(2200); const r = await state(p);
  await p.goto(`${BASE}/mypage`, { waitUntil: "domcontentloaded" }).catch(() => {}); await p.waitForTimeout(800); await go(p); const rv = await state(p);
  OBS("1", { dark: d, light: l, reload: r, revisit: rv, clickErrors: errs.slice(e0) });
  check("1", "정상 저장: 다크/라이트 선택 → 저장값·data-theme 적용, 새로고침·재진입에도 유지, 클릭 예외 0", d.stored === "charcoal" && d.attr === "charcoal" && l.stored === "burgundy" && l.attr === "burgundy" && r.sel.includes("다크") && r.attr === "charcoal" && rv.sel.includes("다크") && errs.slice(e0).length === 0);
  await pick(p, /시스템 설정 따르기/); const s = await state(p); await p.emulateMedia({ colorScheme: "dark" }); await p.waitForTimeout(500); const sd = await state(p); await p.emulateMedia({ colorScheme: "light" }); await p.waitForTimeout(500); const sl = await state(p);
  OBS("8-9", { system: s, osDark: sd.attr, osLight: sl.attr }); check("8-9", "시스템 선택·OS 다크/라이트 변경: stored=system, data-theme 이 OS 설정을 따라감", s.stored === "system" && sd.attr === "charcoal" && sl.attr === "burgundy", `os dark=${sd.attr} light=${sl.attr}`);
  await c.close(); }

// 2·4·5·3) 저장소 쓰기 차단 변형 — 클릭 예외·크래시·세션 내 적용
const VARIANTS = [["V2", "setItem 만 차단 · QuotaExceededError", { set: true, err: "Quota" }], ["V5", "setItem 만 차단 · SecurityError", { set: true, err: "Security" }], ["V3", "getItem·setItem 모두 차단 · SecurityError", { set: true, get: true, err: "Security" }], ["V3q", "getItem·setItem 모두 차단 · QuotaExceededError", { set: true, get: true, err: "Quota" }]];
for (const [id, name, o] of VARIANTS) {
  const { c, p, errs } = await open(o); await p.emulateMedia({ colorScheme: "light" }); await go(p); const radios = await p.locator("[role=radio]").count(); const e0 = errs.length;
  const out = {}; if (radios) { await pick(p, /다크 모드/); out.dark = await state(p); await pick(p, /기본 \(라이트\)/); out.light = await state(p); await pick(p, /시스템 설정 따르기/); out.system = await state(p); }
  const crashed = radios === 0 || /Application error/.test(await p.locator("body").innerText());
  OBS(id, { radios, crashed, clickErrors: errs.slice(e0), dark: out.dark && `${out.dark.sel}/${out.dark.attr}`, light: out.light && `${out.light.sel}/${out.light.attr}`, system: out.system && `${out.system.sel}/${out.system.attr}` });
  check(id, `${name}: 크래시 0·클릭 시 uncaught 예외 0·선택이 세션 내 적용(다크=charcoal, 라이트=burgundy)`, !crashed && errs.slice(e0).length === 0 && out.dark?.attr === EXP.dark && out.dark?.sel.includes("다크") && out.light?.attr === EXP.light && out.light?.sel.includes("기본"), `crashed=${crashed} clickErrors=${errs.slice(e0).length}`);
  await c.close(); }

// 저장 실패 후 새로고침: 기존 저장값(있으면) 또는 기본값으로 복원
{ const { c, p, errs } = await open({ seed: "burgundy", set: true, err: "Quota" }); await go(p); const e0 = errs.length; await pick(p, /다크 모드/); const during = await state(p); await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(2200); const after = await state(p);
  OBS("10b", { duringSession: `${during.sel}/${during.attr}`, afterReload: `${after.sel}/${after.attr}`, stored: after.stored, clickErrors: errs.slice(e0) });
  check("10b", "저장 실패(기존 저장값=라이트) 후 새로고침: 세션 내 다크 적용 → 새로고침하면 기존 저장값(라이트)으로 복원", during.attr === "charcoal" && after.sel.includes("기본") && after.attr === "burgundy" && errs.slice(e0).length === 0);
  await c.close(); }
{ const { c, p } = await open({ set: true, err: "Security" }); await go(p); await pick(p, /다크 모드/); await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(2200); const after = await state(p); OBS("10c", { afterReload: `${after.sel}/${after.attr}` });
  check("10c", "저장 실패(저장값 없음) 후 새로고침: 기본(시스템 설정 따르기)으로 복원", after.sel.includes("시스템")); await c.close(); }

// 12) SSR/하이드레이션 + 라이트 모드 디자인 지문
{ const { c, p } = await open(); await p.emulateMedia({ colorScheme: "light" }); const h0 = hydration.length; await go(p); const fp = await p.evaluate(() => [...document.querySelectorAll(".theme-option")].map((e) => { const cs = getComputedStyle(e); const sw = e.querySelector(".theme-swatch"); return [cs.backgroundColor, cs.color, cs.borderColor, sw ? getComputedStyle(sw).backgroundColor : null].join("|"); }));
  OBS("12", { designFingerprint: fp, hydrationErrors: hydration.length - h0 }); check("12", "라이트 모드 디자인 지문 3개 옵션 렌더·하이드레이션 오류 0", fp.length === 3 && hydration.length === h0); await c.close(); }
check("X-hydration", "하이드레이션 오류 전 과정 0건", hydration.length === 0, hydration.slice(0, 2).join(" | "));
check("X-external", "외부 호스트 요청은 모두 차단", true, [...external].join(",") || "없음");
await b.close(); const f = results.filter((r) => !r.ok).length; console.log(`SUMMARY pass=${results.filter((r) => r.ok).length} fail=${f}`); process.exit(f ? 1 : 0);
