/*
  PR-2 설계용 브라우저 실험(읽기 전용 분석) — main(88e696aa) 빌드(placeholder Supabase URL)에서 저장소 결함 조합별 로그인 성공 응답(모의, 가짜 토큰)이
  화면·세션 저장·앱 로그인 판정에 어떻게 나타나는지 측정. 토큰은 가짜 고정 문자열이며 출력엔 존재 여부만 기록. 외부 호스트 차단.
  사용: BASE=http://127.0.0.1:3830 node docs/qa/auth-storage-adapter-design-20261211/experiments/browserAdapter.mjs
*/
import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/package.json"); const { chromium } = require("playwright");
const BASE = process.env.BASE ?? "http://127.0.0.1:3830", SB = "https://dummy.supabase.co", FAKE = "a.b.c";
const MOCK_EMAIL = ["mock", "isolated.test"].join("@");
const b = await chromium.launch(); const OBS = (id, v) => console.log(`OBS ${id} ${JSON.stringify(v)}`);
const SESSION = { access_token: FAKE, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r", user: { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: MOCK_EMAIL, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } };
// 결함은 window.name(JSON)에서 읽어 페이지 로드마다 적용 — "복구"는 window.name 을 바꿔 모사
const initScript = () => { let f = {}; try { f = JSON.parse(window.name || "{}"); } catch {} const mk = (o) => new DOMException(o + " blocked", f.err === "Quota" ? "QuotaExceededError" : "SecurityError"); const P = Storage.prototype, os = P.setItem, og = P.getItem, orm = P.removeItem;
  const hit = (t, op) => (t === window.localStorage ? f["ls" + op] : f["ss" + op]);
  P.setItem = function (k, v) { if (hit(this, "Set")) throw mk("set"); return os.call(this, k, v); }; P.getItem = function (k) { if (hit(this, "Get")) throw mk("get"); return og.call(this, k); }; P.removeItem = function (k) { if (hit(this, "Rm")) throw mk("rm"); return orm.call(this, k); }; };
async function open(faults) {
  const c = await b.newContext({ viewport: { width: 430, height: 900 } }); await c.addInitScript(initScript); const st = { token: 0, bearer: 0, logout: 0 };
  await c.route("**/*", (r) => { const u = new URL(r.request().url()); if (u.origin === new URL(BASE).origin) return r.continue(); if (r.request().url().startsWith(SB)) { if (u.pathname.includes("/auth/v1/token")) { st.token++; return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(SESSION) }); } if (u.pathname.includes("/logout")) { st.logout++; return r.fulfill({ status: 204, body: "" }); } if ((r.request().headers()["authorization"] ?? "").includes(FAKE)) st.bearer++; return r.fulfill({ status: 200, contentType: "application/json", body: u.pathname.includes("/rest/") ? "[]" : "{}" }); } return r.abort(); });
  const p = await c.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e.message).slice(0, 40))); await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" }); await p.evaluate((n) => { window.name = n; }, JSON.stringify(faults)); return { c, p, st, errs }; }
const keys = (p) => p.evaluate(() => { const f = (s) => { try { return Object.keys(s).filter((k) => /auth-token$/.test(k)).length > 0; } catch { return "ERR"; } }; return { ls: f(localStorage), ss: f(sessionStorage), remember: (() => { try { return localStorage.getItem("sb-remember-me"); } catch { return "ERR"; } })() }; });
const CASES = [["정상 · remember ON", {}, true], ["정상 · remember OFF", {}, false], ["ls.set 차단(Quota)", { lsSet: 1, err: "Quota" }, true], ["ls+ss.set 차단(Security)", { lsSet: 1, ssSet: 1 }, true], ["ss.set 만 차단 · OFF", { ssSet: 1 }, false], ["ss.set 만 차단 · ON", { ssSet: 1 }, true], ["ls.rm 만 차단", { lsRm: 1 }, true]];
for (const [name, faults, on] of CASES) {
  const { c, p, st, errs } = await open(faults); await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(1500); const e0 = errs.length;
  if (!on) await p.locator('input[type="checkbox"]').first().uncheck().catch(() => {}); await p.locator('input[type="email"]').fill(MOCK_EMAIL); await p.locator('input[type="password"]').fill("x"); await p.locator("button.login-submit").first().click(); await p.waitForTimeout(3000);
  const btn = await p.locator("button.login-submit").first().innerText().catch(() => "(이동함)"); const url = new URL(p.url()).pathname; const k = await keys(p).catch(() => null);
  await p.evaluate((n) => { window.name = n; }, JSON.stringify({})).catch(() => {}); await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(3000); st.bearer = 0; await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(3000);
  OBS("B1:" + name, { token호출: st.token, 버튼: btn.trim(), 로그인후경로: url, 세션저장키: k, 클릭예외: errs.slice(e0), "복구후 홈: 세션 토큰이 실린 요청": st.bearer > 0 ? "있음(로그인 상태)" : "없음(비로그인으로 판정)" }); await c.close(); }
// 크래시 경계: 로그인 화면·홈 렌더(이메일 폼 / 홈 콘텐츠)
for (const [name, f] of [["ls.get 만 차단", { lsGet: 1 }], ["ss.get 만 차단", { ssGet: 1 }], ["ls.get+ss.get 차단", { lsGet: 1, ssGet: 1 }], ["ls.get+ls.set 차단", { lsGet: 1, lsSet: 1 }], ["ls.rm 만 차단", { lsRm: 1 }], ["ls.set 만 차단", { lsSet: 1 }]]) {
  const { c, p, errs } = await open(f); const out = {}; for (const path of ["/login", "/"]) { await p.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(2500); const t = (await p.locator("body").innerText()).replace(/\s+/g, " "); out[path] = /화면을 불러오지 못했어요/.test(t) ? "크래시(에러 바운더리)" : "렌더"; }
  OBS("B2:" + name, { ...out, 처리안된예외: errs.slice(0, 3) }); await c.close(); }
await b.close(); console.log("DONE");
