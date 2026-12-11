/*
  Issue #296 PR-2a 브라우저 QA — 로그인 예외 처리(저장소 오류 + 인증 성공 응답) · 로그아웃 실패 처리.
  placeholder Supabase URL 로 빌드한 서버 + 모의 인증/REST 응답(가짜 고정 토큰), 외부 호스트 차단. 실제 계정·푸시 토큰 미사용.
  수정 전(main)·수정 후 빌드에 같은 시나리오를 돌려 OBS 줄을 비교한다.
  사용: BASE=http://127.0.0.1:3840 node tests/qa/managerFetch/authLoginLogout296b.mjs
*/
import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/package.json"); const { chromium } = require("playwright");
const BASE = process.env.BASE ?? "http://127.0.0.1:3840", SB = "https://dummy.supabase.co", FAKE = "a.b.c", KEY = "sb-dummy-auth-token";
const MOCK_EMAIL = ["mock", "isolated.test"].join("@");
const b = await chromium.launch(); const OBS = (id, v) => console.log(`OBS ${id} ${JSON.stringify(v)}`);
const user = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: MOCK_EMAIL, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const SESSION = { access_token: FAKE, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r", user };
// window.name(JSON) 로 결함·시드를 제어: {lsSet,lsGet,lsRm,ssSet,ssGet,ssRm,err,seed}
const initScript = ([key, sess]) => { let f = {}; try { f = JSON.parse(window.name || "{}"); } catch { /* 무시 */ }
  try { if (f.seed && !sessionStorage.getItem("__seeded") && !localStorage.getItem(key)) { localStorage.setItem(key, JSON.stringify(sess)); sessionStorage.setItem("__seeded", "1"); } } catch { /* 무시 */ }
  const mk = (o) => new DOMException(o + " blocked", f.err === "Quota" ? "QuotaExceededError" : "SecurityError"); const P = Storage.prototype, os = P.setItem, og = P.getItem, orm = P.removeItem; const hit = (t, op) => (t === window.localStorage ? f["ls" + op] : f["ss" + op]);
  P.setItem = function (k, v) { if (hit(this, "Set")) throw mk("set"); return os.call(this, k, v); }; P.getItem = function (k) { if (hit(this, "Get")) throw mk("get"); if (this === window.localStorage && /auth-token$/.test(k)) { if (window.__blockGetAuth) throw mk("get"); if (window.__expireAuth) { const raw = og.call(this, k); if (raw) { const o = JSON.parse(raw); o.expires_at = Math.floor(Date.now() / 1000) + 10; return JSON.stringify(o); } } } return og.call(this, k); }; P.removeItem = function (k) { if (hit(this, "Rm")) throw mk("rm"); return orm.call(this, k); }; };
async function open(faults, { token = "ok", logout = "ok", refresh = "ok", short = false, onToken = null } = {}) {
  const c = await b.newContext({ viewport: { width: 430, height: 900 } }); await c.addInitScript(initScript, [KEY, SESSION]); const st = { token: 0, logout: 0, bearer: 0, order: [], refresh: 0 }; const holder = {};
  await c.route("**/*", async (r) => { const u = new URL(r.request().url()); if (u.origin === new URL(BASE).origin) return r.continue();
    if (r.request().url().startsWith(SB)) {
      if (u.pathname.includes("/auth/v1/token") && u.search.includes("grant_type=refresh_token")) { st.refresh++; return refresh === "500" ? r.fulfill({ status: 500, contentType: "application/json", body: '{"msg":"boom"}' }) : r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(SESSION) }); }
      if (u.pathname.includes("/auth/v1/token")) { st.token++; if (onToken) await onToken(holder.p); if (token === "net") return r.abort(); return token === "500" ? r.fulfill({ status: 500, contentType: "application/json", body: '{"msg":"boom"}' }) : token === "bad" ? r.fulfill({ status: 400, contentType: "application/json", body: '{"error":"invalid_grant","error_description":"Invalid login credentials"}' }) : r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(short ? { ...SESSION, expires_in: 1, expires_at: Math.floor(Date.now() / 1000) - 100 } : SESSION) }); }
      if (u.pathname.includes("/auth/v1/logout")) { st.logout++; st.order.push("signOut"); if (logout === "net") return r.abort(); return logout === "500" ? r.fulfill({ status: 500, contentType: "application/json", body: '{"msg":"boom"}' }) : r.fulfill({ status: 204, body: "" }); }
      if (u.pathname.includes("/native_push_tokens")) st.order.push("pushTokenRelease");
      if ((r.request().headers()["authorization"] ?? "").includes(FAKE)) st.bearer++;
      const obj = (r.request().headers()["accept"] ?? "").includes("vnd.pgrst.object"); const prof = [{ id: "00000000-0000-4000-8000-0000000000a1", account_id: "00000000-0000-4000-8000-0000000000b1", name: "QA", is_primary: true }]; return r.fulfill({ status: 200, contentType: "application/json", body: u.pathname.endsWith("/rest/v1/profiles") ? JSON.stringify(prof) : u.pathname.includes("/rest/") ? (obj ? "{}" : "[]") : "{}" }); }
    return r.abort(); });
  const p = await c.newPage(); holder.p = p; const errs = []; p.on("pageerror", (e) => errs.push(String(e.message).slice(0, 40))); await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" }); return { c, p, st, errs }; }
const setName = (p, o) => p.evaluate((n) => { window.name = n; }, JSON.stringify(o));
const keys = (p) => p.evaluate((k) => { const f = (s) => { try { return s.getItem(k) !== null; } catch { return "ERR"; } }; return { ls: f(localStorage), ss: f(sessionStorage) }; }, KEY).catch(() => null);
const fill = async (p, on = true) => { if (!on) await p.locator('input[type="checkbox"]').first().uncheck().catch(() => {}); await p.locator('input[type="email"]').fill(MOCK_EMAIL); await p.locator('input[type="password"]').fill("x"); };
const snap = async (p) => ({ 버튼: (await p.locator("button.login-submit").first().innerText().catch(() => "(이동함)")).trim(), 비활성: await p.locator("button.login-submit").first().isDisabled().catch(() => null), 메시지: (await p.locator(".auth-msg").first().innerText().catch(() => "")).slice(0, 48) });

// ── 로그인
const LOGIN = [["정상·ON", {}, "ok", true], ["정상·OFF", {}, "ok", false], ["잘못된 비밀번호", {}, "bad", true], ["인증 API 500", {}, "500", true], ["네트워크 실패", {}, "net", true],
  ["ls.set 차단(Quota)+성공응답", { lsSet: 1, err: "Quota" }, "ok", true], ["ls.set 차단(Security)+성공응답", { lsSet: 1 }, "ok", true], ["ls+ss.set 차단+성공응답", { lsSet: 1, ssSet: 1 }, "ok", true], ["ss.set 차단·OFF+성공응답", { ssSet: 1 }, "ok", false],
  ["ls.set 차단+잘못된 비밀번호", { lsSet: 1 }, "bad", true], ["ls.get 차단(모듈 크래시 — PR-2b/업스트림 범위)", { lsGet: 1 }, "ok", true]];
for (const [name, faults, token, on] of (process.env.ONLY_NEW ? [] : LOGIN)) {
  const { c, p, st, errs } = await open({}, { token }); await setName(p, faults); await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(1500); const e0 = errs.length;
  const form = await p.locator('input[type="email"]').count(); if (!form) { OBS("L:" + name, { 화면: "크래시(에러 바운더리, 이메일 폼 없음)", 로드예외: errs.slice(0, 2) }); await c.close(); continue; }
  await fill(p, on); await p.locator("button.login-submit").first().click(); await p.waitForTimeout(2800); const s = await snap(p); const path = new URL(p.url()).pathname; const k = await keys(p);
  OBS("L:" + name, { 서버인증요청: st.token, ...s, 이동: path, 세션저장: k, 클릭예외: errs.slice(e0) }); await c.close(); }
if (!process.env.ONLY_NEW) { const { c, p, st, errs } = await open({}, { token: "ok" }); await setName(p, { lsSet: 1, err: "Quota" }); await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(1500); await fill(p); await p.locator("button.login-submit").first().click(); await p.waitForTimeout(2500); const s1 = await snap(p);
  await setName(p, {}); await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(1500); await fill(p); await p.locator("button.login-submit").first().click(); await p.waitForTimeout(3000);
  OBS("L:저장 실패 후 저장소 복구 → 재시도", { 첫시도: s1, 재시도_이동: new URL(p.url()).pathname, 서버인증요청합계: st.token, 세션저장: await keys(p), 예외: errs }); await c.close(); }
if (!process.env.ONLY_NEW) { const { c, p, st } = await open({}, { token: "bad" }); await p.waitForTimeout(1500); await fill(p); await p.locator("button.login-submit").first().dblclick().catch(() => {}); await p.waitForTimeout(2000); OBS("L:빠른 연속 클릭(잘못된 비밀번호)", { 서버인증요청: st.token, ...(await snap(p)) }); await c.close(); }
if (!process.env.ONLY_NEW) { const { c, p, st } = await open({}, { token: "ok" }); await p.goto(`${BASE}/login?next=%2Fmypage`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(1500); await fill(p); await p.locator("button.login-submit").first().click(); await p.waitForTimeout(4500); OBS("L:/login?next=/mypage 성공 후 복귀", { 서버인증요청: st.token, 최종경로: new URL(p.url()).pathname }); await c.close(); }

// ── 로그아웃(/mypage, 시드 세션)
const LOGOUT = [["정상", {}, "ok"], ["signOut 오류 반환(서버 500)", {}, "500"], ["네트워크 장애", {}, "net"], ["ls.removeItem 차단(Security)", { lsRm: 1 }, "ok"], ["ls.removeItem 차단(Quota)", { lsRm: 1, err: "Quota" }, "ok"], ["ss.removeItem 차단(세션은 ls)", { ssRm: 1 }, "ok"]];
let lastToast = "";
async function logoutOnce(p) { await p.evaluate(() => { globalThis.appConfirm = async () => true; }); const btn = p.locator(".logout-row"); if (!(await btn.count())) return "버튼 없음"; await btn.click(); await p.waitForTimeout(900); lastToast = (await p.locator(".toast").first().innerText().catch(() => "")).slice(0, 50); await p.waitForTimeout(1600); return "클릭"; }
for (const [name, faults, lo] of (process.env.ONLY_NEW ? [] : LOGOUT)) {
  const { c, p, st, errs } = await open({}, { logout: lo }); await setName(p, { ...faults, seed: true }); await p.goto(`${BASE}/mypage`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(3500); const e0 = errs.length;
  const clicked = await logoutOnce(p); const path = new URL(p.url()).pathname; const toast = lastToast; const k = await keys(p);
  OBS("O:" + name, { 클릭: clicked, 서버로그아웃요청: st.logout, 이동: path, 안내토스트: toast, 로컬세션: k, 예외: errs.slice(e0) });
  if (clicked === "클릭" && path === "/mypage") { await setName(p, {}); await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(3500); const afterReload = await keys(p); await logoutOnce(p); OBS("O:" + name + " └ 저장소 복구 후 새로고침→재시도", { 새로고침후세션: afterReload, 재시도후이동: new URL(p.url()).pathname, 로컬세션: await keys(p) }); }
  await c.close(); }
if (!process.env.ONLY_NEW) { const { c, p, st } = await open({}, { logout: "ok" }); await setName(p, { seed: true }); await p.goto(`${BASE}/mypage`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(3500); await p.evaluate(() => { globalThis.appConfirm = async () => true; document.querySelector(".logout-row")?.click(); document.querySelector(".logout-row")?.click(); }); await p.waitForTimeout(2500); OBS("O:로그아웃 중복 클릭", { 서버로그아웃요청: st.logout, 이동: new URL(p.url()).pathname }); await c.close(); }

// ── PR-2a 보완(getSession 오류 반환·예외) — 최종 HEAD 재검증
{ // G1: 로그인 성공 응답인데 세션이 만료 임박(60초) + 갱신 실패 → getSession 이 { session:null, error } 반환
  const { c, p, st } = await open({}, { token: "ok", short: true, refresh: "500" }); await p.waitForTimeout(1200); await fill(p); await p.locator("button.login-submit").first().click(); await p.waitForTimeout(3500);
  OBS("G1:로그인 성공 + 만료된 세션 + 갱신 실패 → getSession { session:null, error }", { 서버인증요청: st.token, 갱신요청: st.refresh, ...(await snap(p)), 이동: new URL(p.url()).pathname }); await c.close(); }
{ // G2: 로그인 성공 + getSession 예외(저장소 읽기 차단) → 안내 → 차단 해제 후 재시도 성공
  let firstToken = true; const { c, p, st } = await open({}, { token: "ok", onToken: async (pg) => { if (!firstToken) return; firstToken = false; await pg.evaluate(() => { window.__blockGetAuth = true; }); } }); await p.waitForTimeout(1200); await fill(p); await p.locator("button.login-submit").first().click(); await p.waitForTimeout(3000);
  const a = await snap(p); const path1 = new URL(p.url()).pathname; await p.evaluate(() => { window.__blockGetAuth = false; }); await p.locator("button.login-submit").first().click(); await p.waitForTimeout(3500);
  OBS("G2:로그인 성공 + getSession 예외 → 해제 후 재시도", { 첫시도: a, 첫시도이동: path1, 재시도이동: new URL(p.url()).pathname, 서버인증요청합계: st.token }); await c.close(); }
for (const [name, flag] of [["signOut 예외 + getSession 예외(저장소 읽기 차단)", "__blockGetAuth"], ["signOut 오류 반환 + getSession { session:null, error }(만료 임박 세션 + 갱신 실패)", "__expireAuth"]]) {
  const { c, p, st } = await open({}, { logout: "ok", refresh: "500" }); await setName(p, { seed: true }); await p.goto(`${BASE}/mypage`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(3500);
  await p.evaluate((f) => { window[f] = true; }, flag); await logoutOnce(p); const failToast = lastToast; const path1 = new URL(p.url()).pathname; const k1 = await keys(p);
  await p.evaluate((f) => { window[f] = false; }, flag); await logoutOnce(p);
  OBS("H:" + name, { 첫시도_이동: path1, 첫시도_토스트: failToast, 첫시도_로컬세션: k1, 서버로그아웃요청: st.logout, 복구후재시도_이동: new URL(p.url()).pathname, 재시도후로컬세션: await keys(p) }); await c.close(); }
await b.close(); console.log("DONE");
