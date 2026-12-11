/*
  1차 출시 노출 정책 브라우저 QA — 일반 센터 오너 vs 플랫폼 관리자: 유료 알림톡·카드 구독 진입점/직접 URL, 유지돼야 하는 관리 화면.
  placeholder Supabase URL 로 빌드한 서버 + 모의 응답(가짜 세션), 외부 호스트 차단. 실제 계정·카드·알림톡 발송 없음.
  수정 전(main)·수정 후 빌드에 같은 시나리오를 돌려 OBS 줄을 비교한다. 사용: BASE=http://127.0.0.1:3850 node tests/qa/managerFetch/launchVisibility.mjs
*/
import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/package.json"); const { chromium } = require("playwright");
const BASE = process.env.BASE ?? "http://127.0.0.1:3850", KEY = "sb-dummy-auth-token", ACC = "00000000-0000-4000-8000-0000000000b1";
const b = await chromium.launch(); const OBS = (id, v) => console.log(`OBS ${id} ${JSON.stringify(v)}`);
const SESSION = { access_token: "a.b.c", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r", user: { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } };
const CENTERS = [{ id: "00000000-0000-4000-8000-0000000000c1", role_id: "00000000-0000-4000-8000-0000000000d1", status: "active", centers: { id: "00000000-0000-4000-8000-0000000000e1", name: "QA 센터", status: "approved" }, center_roles: { name: "오너", is_owner: true } }];
async function open(admin, width = 430) {
  const c = await b.newContext({ viewport: { width, height: 900 } }); await c.addInitScript(([k, s]) => { localStorage.setItem(k, JSON.stringify(s)); }, [KEY, SESSION]);
  const hit = { alimtalkSend: 0, billing: 0, confirm: 0, subReads: 0, subWrites: 0 };
  await c.route("**/*", (r) => { const u = new URL(r.request().url()); if (u.origin === new URL(BASE).origin && u.pathname === "/api/billing/confirm") { hit.confirm++; return r.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: "QA 모의 응답", code: "billing_disabled" }) }); } if (u.origin === new URL(BASE).origin) return r.continue();
    if (u.hostname === "dummy.supabase.co") { if (/center_subscriptions|subscription_plans|center_(change|cancel)_own_subscription/.test(u.pathname)) { if (r.request().method() === "GET") hit.subReads++; else hit.subWrites++; } const obj = (r.request().headers()["accept"] ?? "").includes("vnd.pgrst.object"); const path = u.pathname; let body = path.includes("/rest/") ? (obj ? "{}" : "[]") : "{}";
      if (path.endsWith("/rpc/my_account_id")) body = JSON.stringify(ACC); else if (path.endsWith("/rpc/manager_dashboard_summary")) body = JSON.stringify({ todayRevenue: 0, monthRevenue: 0, periodRevenue: 0, periodPaymentCount: 0, periodMembershipRevenue: 0, periodGoodsRevenue: 0, unpaidTotal: 0, byMethod: { card: 0, cash: 0, transfer: 0, point: 0 }, daily: [] }); else if (path.endsWith("/rest/v1/manager_centers")) body = JSON.stringify(CENTERS); else if (path.endsWith("/rest/v1/accounts")) body = obj ? JSON.stringify({ id: ACC, is_platform_admin: admin, name: "QA", is_member: true, is_manager: true }) : JSON.stringify([{ id: ACC, is_platform_admin: admin, name: "QA" }]);
      else if (path.endsWith("/rest/v1/profiles")) body = JSON.stringify([{ id: "00000000-0000-4000-8000-0000000000a1", account_id: ACC, name: "QA", is_primary: true }]);
      if (path.includes("send-alimtalk")) hit.alimtalkSend++; if (path.includes("/billing")) hit.billing++;
      return r.fulfill({ status: 200, contentType: "application/json", headers: path.endsWith("/rest/v1/manager_centers") ? { "content-range": `0-0/${CENTERS.length}`, "access-control-allow-origin": "*", "access-control-expose-headers": "content-range" } : {}, body }); }
    return r.abort(); });
  const p = await c.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e.message).slice(0, 40))); return { c, p, hit, errs }; }
const text = async (p) => (await p.locator("body").innerText()).replace(/\s+/g, " ");
const has = (t, re) => re.test(t);
for (const [who, admin] of [["일반 센터 오너", false], ["플랫폼 관리자", true]]) {
  { const { c, p, errs } = await open(admin); await p.goto(`${BASE}/manager`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(3500); const t = await text(p);
    OBS(`${who}|관리자 홈`, { 알림톡메뉴: has(t, /알림톡/), 플랫폼구독메뉴: has(t, /플랫폼 구독/), 주문유지: has(t, /주문/), 회원유지: has(t, /회원/), 예외: errs }); await c.close(); }
  { const { c, p } = await open(admin, 1280); await p.goto(`${BASE}/manager`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(3500); const nav = (await p.locator(".desktop-nav-item").evaluateAll((els) => els.map((e) => e.textContent).join(" "))).replace(/\s+/g, " ");
    OBS(`${who}|데스크톱 사이드바`, { 알림톡: has(nav, /알림톡/), 플랫폼구독: has(nav, /플랫폼 구독/), 주문: has(nav, /주문/), 회원: has(nav, /회원/) }); await c.close(); }
  for (const [name, path, re] of [["알림톡 홈 직접 URL", "/manager/alimtalk", /알림톡/], ["알림톡 보내기 직접 URL", "/manager/alimtalk/send", /보내기|발송/], ["알림톡 템플릿 직접 URL", "/manager/alimtalk/templates", /템플릿/], ["알림톡 자동발송 규칙 직접 URL", "/manager/alimtalk/rules", /규칙|자동/], ["플랫폼 구독 직접 URL", "/manager/subscription", /카드 등록|구독 시작|플랜|카드/]]) {
    const { c, p, errs } = await open(admin); await p.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(4000); const t = await text(p);
    OBS(`${who}|${name}`, { 안내문구_이용할수없음: has(t, /이용할 수 없는 화면/), 기능화면_문구: has(t, re), 예외: errs }); await c.close(); }
  { const { c, p } = await open(admin); await p.goto(`${BASE}/manager/members`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(4000); const t = await text(p); OBS(`${who}|회원 목록`, { 알림톡발송버튼: has(t, /알림톡 발송|알림톡 보내기/), 회원목록화면: has(t, /회원/) }); await c.close(); }
  for (const [name, path] of [["주문 관리", "/manager/orders"], ["매출·결제", "/manager/sales"], ["예약 관리/수업", "/manager/classes"]]) { const { c, p, errs } = await open(admin); await p.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(3500); const t = await text(p); OBS(`${who}|${name} 유지`, { 이용할수없음안내: has(t, /이용할 수 없는 화면/), 화면렌더: t.length > 40, 예외: errs }); await c.close(); }
}

// ── 스태프·계정 전환·지연·실패 (월드 상태를 바꿔가며 같은 문서 안에서 계정 전환을 모사: 다른 탭 로그인 알림 = BroadcastChannel)
const STAFF_PERMS = ["message.alimtalk.view", "customer.member.view", "pass.order.view"].map((k) => ({ permission_key: k }));
async function openWorld(world, width = 430) {
  const c = await b.newContext({ viewport: { width, height: 900 } }); await c.addInitScript(([k, s]) => { localStorage.setItem(k, JSON.stringify(s)); }, [KEY, SESSION]);
  await c.route("**/*", async (r) => { const u = new URL(r.request().url()); if (u.origin === new URL(BASE).origin) return r.continue();
    if (u.hostname === "dummy.supabase.co") { const obj = (r.request().headers()["accept"] ?? "").includes("vnd.pgrst.object"); const path = u.pathname; let body = path.includes("/rest/") ? (obj ? "{}" : "[]") : "{}"; let status = 200;
      if (path.endsWith("/rpc/my_account_id")) body = JSON.stringify(world.accountId);
      else if (path.endsWith("/rpc/manager_dashboard_summary")) body = JSON.stringify({ todayRevenue: 0, monthRevenue: 0, periodRevenue: 0, periodPaymentCount: 0, periodMembershipRevenue: 0, periodGoodsRevenue: 0, unpaidTotal: 0, byMethod: { card: 0, cash: 0, transfer: 0, point: 0 }, daily: [] });
      else if (path.endsWith("/rest/v1/manager_centers")) body = JSON.stringify([{ ...CENTERS[0], center_roles: { name: world.owner ? "오너" : "스태프", is_owner: world.owner } }]);
      else if (path.endsWith("/rest/v1/role_permissions")) body = JSON.stringify(world.owner ? [] : STAFF_PERMS);
      else if (path.endsWith("/rest/v1/accounts") && (r.request().url().includes("is_platform_admin"))) { if (world.delay) await new Promise((res) => setTimeout(res, world.delay[world.accountId] ?? 0)); if (world.fail) { status = 500; body = JSON.stringify({ message: "boom" }); } else body = JSON.stringify({ is_platform_admin: world.admins[world.accountId] === true }); }
      else if (path.endsWith("/rest/v1/accounts")) body = obj ? JSON.stringify({ id: world.accountId, name: "QA", is_member: true, is_manager: true }) : JSON.stringify([{ id: world.accountId, name: "QA" }]);
      else if (path.endsWith("/rest/v1/profiles")) body = JSON.stringify([{ id: "00000000-0000-4000-8000-0000000000a1", account_id: world.accountId, name: "QA", is_primary: true }]);
      return r.fulfill({ status, contentType: "application/json", headers: path.endsWith("/rest/v1/manager_centers") ? { "content-range": `0-0/1`, "access-control-allow-origin": "*", "access-control-expose-headers": "content-range" } : {}, body }); }
    return r.abort(); });
  const p = await c.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e.message).slice(0, 40))); return { c, p, errs }; }
const rows = async (p) => { const t = await text(p); const nav = await p.locator(".desktop-nav-item").evaluateAll((els) => els.map((e) => e.textContent).join(" ")).catch(() => ""); return { 홈_알림톡: has(t, /알림톡/), 홈_구독: has(t, /플랫폼 구독/), 사이드_알림톡: has(nav, /알림톡/), 사이드_구독: has(nav, /플랫폼 구독/) }; };
const broadcast = (p, event) => p.evaluate(([k, ev, sess]) => { const bc = new BroadcastChannel(k); bc.postMessage({ event: ev, session: ev === "SIGNED_OUT" ? null : sess }); bc.close(); }, [KEY, event, SESSION]);
const A = "00000000-0000-4000-8000-0000000000b1", B2 = "00000000-0000-4000-8000-0000000000b2";
{ const w = { accountId: A, owner: false, admins: {} }; const { c, p } = await openWorld(w, 1280); await p.goto(`${BASE}/manager`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(3500); OBS("스태프(알림톡 권한 보유)|홈·사이드바", await rows(p)); await c.close(); }
{ const w = { accountId: A, owner: true, admins: { [A]: false, [B2]: true } }; const { c, p, errs } = await openWorld(w, 1280); await p.goto(`${BASE}/manager`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(3500);
  const r1 = await rows(p); w.accountId = B2; await broadcast(p, "SIGNED_IN"); await p.waitForTimeout(2500); const r2 = await rows(p);
  w.accountId = A; await broadcast(p, "SIGNED_IN"); await p.waitForTimeout(2500); const r3 = await rows(p);
  w.accountId = B2; await broadcast(p, "SIGNED_IN"); await p.waitForTimeout(2500); const r4 = await rows(p); w.accountId = null; await broadcast(p, "SIGNED_OUT"); await p.waitForTimeout(2500); const r5 = await rows(p);
  OBS("계정 전환|A(일반)→B(플랫폼)→A(일반)→B→로그아웃", { "A 일반": r1, "B 플랫폼 관리자": r2, "A 일반으로 복귀": r3, "B 다시": r4, 로그아웃: r5, 예외: errs }); await c.close(); }
{ const w = { accountId: A, owner: true, admins: { [A]: true, [B2]: false }, delay: { [A]: 3000, [B2]: 0 } }; const { c, p } = await openWorld(w, 1280); await p.goto(`${BASE}/manager`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(800);
  const early = await rows(p); w.accountId = B2; await broadcast(p, "SIGNED_IN"); await p.waitForTimeout(5500); OBS("지연 응답|A(플랫폼, 3초 지연) 확인 중 B(일반)로 전환 → A 의 늦은 true 무시", { 확인중: early, 최종: await rows(p) }); await c.close(); }
{ const w = { accountId: A, owner: true, admins: { [A]: true }, fail: true }; const { c, p } = await openWorld(w, 1280); await p.goto(`${BASE}/manager`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(3500); const f = await rows(p); w.fail = false; await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(3500); OBS("판정 API 실패(플랫폼 관리자 계정)→새로고침 후 성공", { 실패시: f, 새로고침후: await rows(p) }); await c.close(); }

// ── B-1: billing=success 후속 처리(결제 확정 호출) — 일반 관리자·권한 확인 중에는 시작되지 않는다
for (const [who, admin] of [["일반 센터 오너", false], ["플랫폼 관리자", true]]) {
  for (const [name, qs] of [["billing=success", "billing=success&center=00000000-0000-4000-8000-0000000000e1&authKey=QA_AUTH&customerKey=center-00000000-0000-4000-8000-0000000000e1"], ["billing=fail", "billing=fail"]]) {
    const { c, p, hit, errs } = await open(admin); await p.goto(`${BASE}/manager/subscription?${qs}`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(4500); const t = await text(p);
    OBS(`${who}|구독 화면 ?${name}`, { 결제확정API호출: hit.confirm, 구독정보_읽기요청: hit.subReads, 구독_쓰기요청: hit.subWrites, 쿼리소비됨: !new URL(p.url()).search, 카드관련문구: has(t, /카드 등록|카드 등록을 확인|카드 등록이 취소/), 이용할수없음안내: has(t, /이용할 수 없는 화면/), 예외: errs }); await c.close(); }
}
await b.close(); console.log("DONE");
