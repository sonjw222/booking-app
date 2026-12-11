/*
  PR-2 설계용 실험(읽기 전용 분석) — 실제 설치된 @supabase/supabase-js(auth-js) 와 lib/supabaseClient.ts 의 어댑터(pickAuthStorage, 88e696aa 시점 그대로 복사)를
  Node 에서 구동하고, window.localStorage/sessionStorage 를 결함 주입 가능한 가짜로 바꿔 세션 저장·갱신·로그아웃·잔존·remember 전환을 관찰한다.
  네트워크는 가짜 fetch(모의 인증 응답), 토큰은 모두 고정 가짜 문자열 — 실제 계정·토큰 없음. 출력에는 존재 여부(boolean)·가짜 토큰 라벨만 기록.
  사용: node docs/qa/auth-storage-adapter-design-20261211/experiments/adapterNode.mjs
*/
import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/package.json"); const { createClient } = require("@supabase/supabase-js");
const REMEMBER_ME_KEY = "sb-remember-me"; const KEY = "sb-dummy-auth-token";
const label = (s) => (s === "A0" ? "tok-A0" : s === "A1" ? "tok-A1(갱신)" : s);
// "복구"는 faults 객체를 변경해 모사한다.
function mkStoreLive(name, faultsRef) { const m = new Map(); const boom = (op) => { throw new DOMException(`${name}.${op} blocked`, faultsRef.err === "Quota" ? "QuotaExceededError" : "SecurityError"); };
  return { m, getItem: (k) => { if (faultsRef[name]?.get) boom("get"); return m.has(k) ? m.get(k) : null; }, setItem: (k, v) => { if (faultsRef[name]?.set) boom("set"); m.set(k, String(v)); }, removeItem: (k) => { if (faultsRef[name]?.rm) boom("rm"); m.delete(k); } }; }
let calls; let unhandled = 0; process.on("unhandledRejection", () => { unhandled++; });
const sess = (a, r, expIn = 3600) => ({ access_token: a, token_type: "bearer", expires_in: expIn, expires_at: Math.floor(Date.now() / 1000) + expIn, refresh_token: r, user: { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });
const fakeFetch = (mode = {}) => async (url) => { const u = String(url); calls.push(u.replace(/^https:\/\/dummy.supabase.co/, "").split("?")[0] + (u.includes("grant_type=refresh_token") ? "[refresh]" : u.includes("grant_type=password") ? "[password]" : ""));
  const J = (status, o) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
  if (u.includes("grant_type=password")) return J(200, sess("tok-A0", "ref-A0")); if (u.includes("grant_type=refresh_token")) return mode.refreshFail ? J(400, { error: "invalid_grant", error_description: "Invalid Refresh Token" }) : J(200, sess("tok-A1", "ref-A1")); if (u.includes("/logout")) return new Response(null, { status: 204 }); if (u.includes("/user")) return J(200, sess("x", "y").user); return J(200, {}); };
function client(env, mode) { // lib/supabaseClient.ts 의 pickAuthStorage 와 동일 로직(복사)
  globalThis.window = { localStorage: env.ls, sessionStorage: env.ss };
  const pick = () => (env.ls.getItem(REMEMBER_ME_KEY) === "0" ? env.ss : env.ls);
  return createClient("https://dummy.supabase.co", "dummy", { global: { fetch: fakeFetch(mode) }, auth: { autoRefreshToken: false, storage: { getItem: (k) => pick().getItem(k), setItem: (k, v) => pick().setItem(k, v), removeItem: (k) => pick().removeItem(k) } } }); }
const where = (env) => { const f = (s) => { try { const v = s.m.get(KEY); return v ? (JSON.parse(v).access_token) : null; } catch { return "ERR"; } }; return { ls: label(f(env.ls)) ?? "-", ss: label(f(env.ss)) ?? "-" }; };
const OBS = (id, o) => console.log(`OBS ${id} ${JSON.stringify({ ...o, ...(typeof unhandled === "number" && unhandled ? { 처리안된Promise거부: unhandled } : {}) })}`);
const run = async (id, fn) => { calls = []; unhandled = 0; try { await fn(); } catch (e) { OBS(id, { 실행오류: String(e?.message ?? e).slice(0, 80) }); } };
const tryv = async (fn) => { try { const r = await fn(); return r; } catch (e) { return { thrown: `${e?.name}:${String(e?.message).slice(0, 40)}` }; } };

// ── X1 로그인 성공 직후: signInWithPassword 가 반환/throw 하는가, 세션이 어느 저장소에 남는가, getSession 이 세션을 돌려주는가
const CASES = [["정상 ON", {}, "1"], ["정상 OFF", {}, "0"], ["ls.set 차단 ON", { ls: { set: 1 } }, "1"], ["ls+ss.set 차단(Quota) ON", { ls: { set: 1 }, ss: { set: 1 }, err: "Quota" }, "1"], ["ls+ss.set 차단 OFF(저장 실패 시 remember 값 없음)", { ls: { set: 1 }, ss: { set: 1 } }, null], ["ss.set 만 차단 OFF", { ss: { set: 1 } }, "0"], ["ss.set 만 차단 ON", { ss: { set: 1 } }, "1"], ["ls.rm 만 차단 ON", { ls: { rm: 1 } }, "1"], ["ls.get 만 차단", { ls: { get: 1 } }, "1"], ["ls+ss get·set 차단", { ls: { get: 1, set: 1 }, ss: { get: 1, set: 1 } }, null]];
for (const [name, faults, rm] of CASES) await run("X1:" + name, async () => {
  const f = { ...faults }; const env = { ls: mkStoreLive("ls", f), ss: mkStoreLive("ss", f) };
  if (rm !== null) env.ls.m.set(REMEMBER_ME_KEY, rm); const sb = client(env);
  const r = await tryv(() => sb.auth.signInWithPassword({ email: "m", password: "p" })); const g = await tryv(() => sb.auth.getSession());
  OBS("X1:" + name, { signIn결과: r.thrown ? `THROW ${r.thrown}` : r.error ? `error:${r.error.message}` : "success(반환)", 세션저장위치: where(env), getSession: g.thrown ? `THROW ${g.thrown}` : g.data?.session ? "세션 있음" : "세션 없음", 요청: calls.length }); });

// ── X2 토큰 갱신: (a) 만료 임박 세션이 저장된 채 앱이 시작(초기화 복구 갱신), (b) 정상 세션 보유 중 갱신 시점에 저장소 오류
for (const [name, faults, refreshFail] of [["a) 시작 시 갱신 · 정상", {}, false], ["a) 시작 시 갱신 · 쓰기(set) 차단", { ls: { set: 1 } }, false], ["a) 시작 시 갱신 · 서버가 갱신 거부", {}, true]]) await run("X2:" + name, async () => {
  const f = {}; const env = { ls: mkStoreLive("ls", f), ss: mkStoreLive("ss", f) }; env.ls.m.set(KEY, JSON.stringify(sess("tok-A0", "ref-A0", 30))); Object.assign(f, faults); const sb = client(env, { refreshFail }); await new Promise((r) => setTimeout(r, 60));
  Object.keys(f).forEach((k) => delete f[k]); const g = await tryv(() => sb.auth.getSession()); OBS("X2:" + name, { 복구후getSession: g.thrown ? `THROW ${g.thrown}` : g.data?.session ? `세션(${label(g.data.session.access_token)})` : `없음 err=${g.error?.message ?? "-"}`, 저장소: where(env), refresh요청: calls.filter((c) => c.includes("refresh")).length }); });
for (const [name, faults] of [["b) 갱신 · 정상", {}], ["b) 갱신 · 쓰기(set) 차단", { ls: { set: 1 } }], ["b) 갱신 · 읽기(get) 차단", { ls: { get: 1 } }]]) await run("X2:" + name, async () => {
  const f = {}; const env = { ls: mkStoreLive("ls", f), ss: mkStoreLive("ss", f) }; env.ls.m.set(KEY, JSON.stringify(sess("tok-A0", "ref-A0"))); const sb = client(env); await sb.auth.getSession(); Object.assign(f, faults);
  const r = await tryv(() => sb.auth.refreshSession()); Object.keys(f).forEach((k) => delete f[k]); const g = await tryv(() => sb.auth.getSession());
  OBS("X2:" + name, { refreshSession결과: r.thrown ? `THROW ${r.thrown}` : r.error ? `error:${r.error.message}` : "반환(성공)", 서버갱신요청: calls.filter((c) => c.includes("refresh")).length, 복구후저장소: where(env), 복구후getSession: g.data?.session ? `세션(${label(g.data.session.access_token)})` : "없음", 비고: "서버는 refresh token 을 회전(rotate) — 저장 실패 시 클라이언트는 폐기된 구 refresh token 만 보유" }); });

// ── X3 로그아웃: removeItem 실패 시 서버·클라이언트 상태, 이후 세션 복원 여부
for (const [name, faults] of [["정상", {}], ["ls.rm 차단", { ls: { rm: 1 } }], ["ls.get·rm 차단(로그아웃 시)", { ls: { rm: 1 } }]]) await run("X3:" + name, async () => {
  const f = {}; const env = { ls: mkStoreLive("ls", f), ss: mkStoreLive("ss", f) }; env.ls.m.set(KEY, JSON.stringify(sess("tok-A0", "ref-A0"))); const sb = client(env); await sb.auth.getSession(); Object.assign(f, faults);
  const o = await tryv(() => sb.auth.signOut()); const stored = where(env); Object.keys(f).forEach((k) => delete f[k]); const g = await tryv(() => sb.auth.getSession());
  OBS("X3:" + name, { signOut: o.thrown ? `THROW ${o.thrown}` : o.error ? `error:${o.error.message}` : "반환(성공)", 로그아웃직후저장소: stored, 저장소복구후getSession: g.data?.session ? "세션 복원됨(!)" : "세션 없음", 요청: calls.filter((c) => c.includes("logout")).length + "회 logout" }); });

// ── X4 remember 전환·과거 세션 잔존·분산
await run("X4:잔존 ls 세션 + OFF 로 새 로그인", async () => { const f = {}; const env = { ls: mkStoreLive("ls", f), ss: mkStoreLive("ss", f) }; env.ls.m.set(KEY, JSON.stringify(sess("tok-OLD", "ref-OLD"))); env.ls.m.set(REMEMBER_ME_KEY, "0"); const sb = client(env); await sb.auth.signInWithPassword({ email: "m", password: "p" }); const g = await sb.auth.getSession(); OBS("X4:잔존 ls 세션 + OFF 새 로그인", { 저장소: where(env), getSession토큰: label(g.data.session?.access_token) }); await sb.auth.signOut(); OBS("X4:  └ 로그아웃 후", { 저장소: where(env), 복원: (await sb.auth.getSession()).data.session ? "있음" : "없음" }); });
await run("X4:ON 로그인 후 remember 를 OFF 로 변경(세션 저장 후)", async () => { const f = {}; const env = { ls: mkStoreLive("ls", f), ss: mkStoreLive("ss", f) }; env.ls.m.set(REMEMBER_ME_KEY, "1"); const sb = client(env); await sb.auth.signInWithPassword({ email: "m", password: "p" }); env.ls.m.set(REMEMBER_ME_KEY, "0"); const g = await sb.auth.getSession(); OBS("X4:ON 로그인 후 OFF 로 변경", { 저장소: where(env), getSession: g.data.session ? "세션 있음" : "세션 없음(앞서 저장된 ls 세션이 보이지 않음)" }); await sb.auth.signOut(); OBS("X4:  └ OFF 상태에서 로그아웃 후", { 저장소: where(env) }); });
await run("X4:로그인 도중 remember ON→OFF(저장 직전)", async () => { const f = {}; const env = { ls: mkStoreLive("ls", f), ss: mkStoreLive("ss", f) }; env.ls.m.set(REMEMBER_ME_KEY, "1"); const sb = client(env); const p = sb.auth.signInWithPassword({ email: "m", password: "p" }); env.ls.m.set(REMEMBER_ME_KEY, "0"); await p; OBS("X4:로그인 도중 ON→OFF", { 저장소: where(env) }); });
await run("X4:저장소 복구(set 차단 → 복구 → 재로그인)", async () => { const f = { ls: { set: 1 } }; const env = { ls: mkStoreLive("ls", f), ss: mkStoreLive("ss", f) }; const sb = client(env); const a = await tryv(() => sb.auth.signInWithPassword({ email: "m", password: "p" })); delete f.ls; const b = await tryv(() => sb.auth.signInWithPassword({ email: "m", password: "p" })); OBS("X4:set 차단→복구", { 첫시도: a.thrown ? "THROW" : "반환", 재시도: b.thrown ? "THROW" : "반환", 저장소: where(env), 서버가발급한토큰요청: calls.filter((c) => c.includes("password")).length }); });
await run("X4:서버 세션 고아화(저장 실패한 로그인의 서버 refresh token)", async () => { const f = { ls: { set: 1 } }; const env = { ls: mkStoreLive("ls", f), ss: mkStoreLive("ss", f) }; const sb = client(env); await tryv(() => sb.auth.signInWithPassword({ email: "m", password: "p" })); OBS("X4:고아 세션", { 서버요청: calls, 클라이언트세션: (await tryv(() => sb.auth.getSession())).data?.session ? "있음" : "없음", 서버측세션종료요청: calls.some((c) => c.includes("logout")) }); });
await new Promise((r) => setTimeout(r, 50)); process.exit(0);
