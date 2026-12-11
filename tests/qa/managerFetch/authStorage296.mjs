/*
  Issue #296 PR-1 브라우저 QA — 일반 로그인 remember-me 저장 실패 · 로그인 복귀 경로(next) 저장 실패 · OAuth(state) 안전성 회귀.
  DB 불필요: placeholder Supabase URL 로 빌드한 서버에서 Supabase 응답은 전부 모의(route)로 처리, 외부 호스트 차단. 실제 계정·토큰 미사용.
  사용: BASE=http://127.0.0.1:3820 SB=https://dummy.supabase.co node tests/qa/managerFetch/authStorage296.mjs   (수정 전 main·수정 후 빌드에 같은 시나리오)
*/
import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/package.json"); const { chromium } = require("playwright");
const MOCK_EMAIL = ["mock", "isolated.test"].join("@");
const BASE = process.env.BASE ?? "http://127.0.0.1:3820"; const SB = process.env.SB ?? "https://dummy.supabase.co";
const b = await chromium.launch(); const OBS = (id, v) => console.log(`OBS ${id} ${JSON.stringify(v)}`); process.on("unhandledRejection", () => {});
const blockScript = (s) => `(()=>{const mk=()=>new DOMException(${JSON.stringify(s.e === "Quota" ? "quota exceeded" : "denied")},${JSON.stringify(s.e === "Quota" ? "QuotaExceededError" : "SecurityError")});const P=Storage.prototype;const os=P.setItem,og=P.getItem,orm=P.removeItem;
P.setItem=function(k,v){if((this===window.localStorage&&${!!s.lsSet})||(this===window.sessionStorage&&${!!s.ssSet}))throw mk();return os.call(this,k,v)};
P.getItem=function(k){if((this===window.localStorage&&${!!s.lsGet})||(this===window.sessionStorage&&${!!s.ssGet}))throw mk();return og.call(this,k)};})()`;
const SESSION = { access_token: "a.b.c", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r", user: { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: MOCK_EMAIL, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } };
async function open({ s = null, token = "invalid" } = {}) {
  const c = await b.newContext({ viewport: { width: 430, height: 900 } }); if (s) await c.addInitScript(blockScript(s));
  const st = { token: 0, fn: [], nav: [], ext: new Set() };
  await c.route("**/*", (r) => { const u = new URL(r.request().url()); const o = u.origin;
    if (o === new URL(BASE).origin) return r.continue();
    if (r.request().url().startsWith(SB)) {
      if (u.pathname.includes("/auth/v1/token")) { st.token++; return token === "500" ? r.fulfill({ status: 500, contentType: "application/json", body: '{"msg":"boom"}' }) : token === "ok" ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(SESSION) }) : r.fulfill({ status: 400, contentType: "application/json", body: '{"error":"invalid_grant","error_description":"Invalid login credentials"}' }); }
      if (u.pathname.includes("/functions/v1/")) { st.fn.push(u.pathname); return r.fulfill({ status: 400, contentType: "application/json", body: '{"error":"mock"}' }); }
      return r.fulfill({ status: 200, contentType: "application/json", body: u.pathname.includes("/rest/") ? "[]" : "{}" }); }
    if (/kauth\.kakao\.com|nid\.naver\.com/.test(u.hostname)) { st.nav.push(r.request().url()); return r.abort(); }
    st.ext.add(u.hostname); return r.abort(); });
  const p = await c.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e.message).slice(0, 50))); return { c, p, st, errs };
}
const fillLogin = async (p) => { if (!(await p.locator('input[type="email"]').count())) throw new Error("NOFORM"); await p.locator('input[type="email"]').fill(MOCK_EMAIL); await p.locator('input[type="password"]').fill("x"); };
const btn = (p) => p.locator("button.login-submit").first();
const snap = async (p) => ({ txt: (await btn(p).innerText().catch(() => "?")).trim(), disabled: await btn(p).isDisabled().catch(() => null), msg: (await p.locator(".auth-msg").first().innerText().catch(() => "")).slice(0, 40) });
const STOR = [["정상", null], ["setItem차단(Quota)", { e: "Quota", lsSet: 1, ssSet: 1 }], ["setItem차단(Security)", { e: "Security", lsSet: 1, ssSet: 1 }], ["getItem차단", { e: "Security", lsGet: 1, ssGet: 1 }], ["get·set차단", { e: "Security", lsSet: 1, ssSet: 1, lsGet: 1, ssGet: 1 }]];

// ── 이메일 로그인: 저장소 상태 × 응답(잘못된 자격 / 500) — 요청 횟수·버튼·메시지·예외
for (const [name, s] of STOR) for (const tk of ["invalid", "500"]) {
  const { c, p, st, errs } = await open({ s, token: tk }); await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(1800); const e0 = errs.length;
  const form = await fillLogin(p).then(() => true, () => false); if (form) await btn(p).click(); await p.waitForTimeout(1800); const a = form ? await snap(p) : { txt: "화면크래시(이메일폼 없음)", disabled: null, msg: (await p.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 40) };
  OBS(`E:${name}/${tk}`, { 로드시예외: errs.slice(0, e0), token호출: st.token, 버튼: a.txt, 비활성: a.disabled, 메시지: a.msg, 로드예외: e0, 클릭예외: errs.slice(e0) }); await c.close(); }
// 정상(성공 응답): remember ON/OFF
for (const [name, s] of STOR.slice(0, 3)) for (const on of [true, false]) {
  const { c, p, st, errs } = await open({ s, token: "ok" }); await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(1800);
  const cb = p.locator('input[type="checkbox"]').first(); if (!on) await cb.uncheck().catch(() => {}); const form2 = await fillLogin(p).then(() => true, () => false); if (form2) await btn(p).click(); await p.waitForTimeout(3000);
  const where = await p.evaluate(() => ({ url: location.pathname, rm: (() => { try { return localStorage.getItem("sb-remember-me"); } catch { return "ERR"; } })(), ls: (() => { try { return Object.keys(localStorage).filter((k) => k.startsWith("sb-") && k !== "sb-remember-me").length; } catch { return -1; } })(), ss: (() => { try { return Object.keys(sessionStorage).filter((k) => k.startsWith("sb-")).length; } catch { return -1; } })() }));
  OBS(`S:${name}/remember=${on}`, { token호출: st.token, ...where, 예외: errs }); await c.close(); }
// 연속 클릭 · 실패 뒤 재시도 · 로그인 중 이동
{ const { c, p, st, errs } = await open({ s: { e: "Quota", lsSet: 1, ssSet: 1 }, token: "invalid" }); await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(1800); await fillLogin(p).catch(() => {});
  await btn(p).dblclick().catch(() => {}); await p.waitForTimeout(1500); const a1 = await snap(p); const t1 = st.token; await btn(p).click().catch(() => {}); await p.waitForTimeout(1500); const a2 = await snap(p);
  OBS("R:연속클릭·재시도(setItem차단)", { dbl후token: t1, 재시도후token: st.token, 첫상태: a1, 재시도상태: a2, 예외: errs }); await c.close(); }
{ const { c, p, errs } = await open({ s: { e: "Quota", lsSet: 1, ssSet: 1 }, token: "invalid" }); await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(1800); await fillLogin(p).catch(() => {}); await btn(p).click({ timeout: 2000 }).catch(() => {}); await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" }).catch(() => {}); await p.waitForTimeout(1500);
  OBS("R:로그인중이동", { 예외: errs, 재진입렌더: await p.locator('input[type="email"]').count() }); await c.close(); }

// ── 로그인 복귀(next) — 화면 렌더·저장값
const NEXTS = [["정상 /mypage", "/mypage", null], ["정상 /reservation", "/reservation", null], ["쓰기차단", "/mypage", { e: "Quota", ssSet: 1, lsSet: 1 }], ["읽기차단", "/mypage", { e: "Security", ssGet: 1, lsGet: 1 }], ["잘못된 next", "mypage", null], ["외부 URL", "https://evil.com", null], ["인코딩 외부 URL", "%2F%2Fevil.com", null], ["백슬래시", "/\\evil.com", null]];
for (const [name, next, s] of NEXTS) {
  const { c, p, errs } = await open({ s }); const raw = next.startsWith("%") ? next : encodeURIComponent(next); await p.goto(`${BASE}/login?next=${raw}`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(2200);
  const o = await p.evaluate(() => ({ form: document.querySelectorAll('input[type="email"]').length, stored: (() => { try { return sessionStorage.getItem("post_login_next"); } catch { return "ERR"; } })(), url: location.pathname + location.search.slice(0, 0) }));
  OBS(`N:${name}`, { 이메일폼: o.form, 저장된next: o.stored, 예외: errs }); await c.close(); }
{ // 저장소 복구 뒤 재진입: 차단 상태에서 진입(미저장) → 정상 컨텍스트로 재진입하면 저장
  const { c, p } = await open({}); await p.goto(`${BASE}/login?next=%2Fmypage`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(1800); OBS("N:저장소 복구 후 재진입", await p.evaluate(() => sessionStorage.getItem("post_login_next"))); await c.close(); }

// ── OAuth 안전성(모의): 카카오·네이버 시작 · callback state 검증
for (const prov of ["카카오", "네이버"]) for (const [name, s] of [["정상", null], ["state(sessionStorage) 저장 실패", { e: "Quota", ssSet: 1 }], ["remember-me(localStorage)만 저장 실패", { e: "Quota", lsSet: 1 }]]) {
  const { c, p, st, errs } = await open({ s }); await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(1800);
  await p.getByText(`${prov}로`, { exact: false }).first().click().catch(() => {}); await p.waitForTimeout(1500);
  const stateKey = prov === "카카오" ? "kakao-oauth-state" : "naver-oauth-state"; const saved = await p.evaluate((k) => { try { return sessionStorage.getItem(k) ? "저장됨" : "없음"; } catch { return "ERR"; } }, stateKey);
  OBS(`O:${prov}/${name}`, { 외부리다이렉트요청: st.nav.length, state: saved, stateURL일치: st.nav[0] ? new URL(st.nav[0]).searchParams.get("state") !== null : null, 예외: errs }); await c.close(); }
for (const [prov, path, key] of [["카카오", "kakao-callback", "kakao-oauth-state"], ["네이버", "naver-callback", "naver-oauth-state"]]) for (const [name, saved, q] of [["state 누락", "abc", "code=x"], ["state 불일치", "abc", "code=x&state=zzz"], ["저장 state 없음", null, "code=x&state=abc"], ["일치", "abc", "code=x&state=abc"]]) {
  const { c, p, st } = await open({}); await p.addInitScript(([k, v]) => { if (v && !sessionStorage.getItem(k)) sessionStorage.setItem(k, v); }, [key, saved]); await p.goto(`${BASE}/login/${path}?${q}`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(2500);
  OBS(`C:${prov}/${name}`, { edge함수호출: st.fn.length }); await c.close(); }
await b.close(); console.log("DONE");
