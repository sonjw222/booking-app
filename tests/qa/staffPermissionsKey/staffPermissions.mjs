// 격리 브라우저 QA — 직원 개인 권한 화면(/manager/staff/permissions)의 직원(mc) 전환 stale·저장 대상 혼선 방지(#274 Batch 4). 더미 Supabase(외부 호스트 차단, 전부 모킹). 운영·DEV 접속 없음.
// 실행: dev 서버(NEXT_PUBLIC_SUPABASE_URL=https://dummy.supabase.co)를 띄운 뒤 QA_BASE_URL=http://localhost:3886 node tests/qa/staffPermissionsKey/staffPermissions.mjs
import { chromium } from "playwright";
const BASE = process.env.QA_BASE_URL || "http://localhost:3886";
const KEY = "sb-dummy-auth-token";
const AT = String.fromCharCode(64);
const UID = "00000000-0000-4000-8000-000000000001", ACC = "00000000-0000-4000-8000-0000000000a0";
const CA = "00000000-0000-4000-8000-00000000000a";
const MC1 = "00000000-0000-4000-8000-0000000000c1", MC2 = "00000000-0000-4000-8000-0000000000c2", R1 = "00000000-0000-4000-8000-0000000000d1";
const PERMS = [
  { key: "facility.view", category: "facility", parent_key: null, label: "시설 보기", description: null, sort_order: 0 },
  { key: "facility.edit", category: "facility", parent_key: null, label: "시설 수정", description: null, sort_order: 1 },
];
const OV = { [MC1]: [{ permission_key: "facility.edit", grant_type: "allow" }], [MC2]: [] };
const results = [];
const rec = (n, ok, d = "") => { results.push([n, ok]); console.log(ok ? "PASS" : "FAIL", n, d); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const session = () => JSON.stringify({ access_token: "a.b.c", refresh_token: "r", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user: { id: UID, aud: "authenticated", email: "qa" + AT + "example.test", app_metadata: { provider: "email" }, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });

// ctl.delay["ov:<mc>"|"up"], ctl.owner(false=비오너), ctl.failRole, ctl.failCenters, ctl.writes = account_center_permissions 쓰기 기록
function makeCtl() { return { delay: {}, owner: true, failRole: false, failCenters: false, writes: [] }; }
async function setup(browser, ctl) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.route("**/*", async (route) => {
    const req = route.request(); const u = new URL(req.url());
    if (u.hostname === "localhost") return route.continue();
    if (!u.hostname.endsWith("supabase.co")) return route.abort();
    const p = u.pathname, m = req.method(); const q = u.searchParams;
    const cors = { "access-control-allow-origin": "*", "access-control-expose-headers": "content-range" };
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: cors });
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: { ...cors, "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    let body = {}; try { body = JSON.parse(req.postData() || "{}"); } catch {}
    const eq = (k) => (q.get(k) || "").replace(/^eq\./, "");
    if (p.endsWith("/auth/v1/user")) return json({ id: UID, aud: "authenticated", email: "qa" + AT + "example.test", app_metadata: { provider: "email" }, user_metadata: {} });
    if (p.endsWith("/rpc/my_account_id")) return json(ACC);
    if (p.includes("/rest/v1/accounts")) return m === "GET" ? json({ id: ACC, phone: "01000000000", name: "관리자", is_platform_admin: false }) : json([{ id: ACC }]);
    if (p.includes("/rest/v1/manager_centers") && m === "HEAD") return route.fulfill({ status: 200, headers: { ...cors, "content-range": "0-1/1" } });
    if (p.includes("/rest/v1/manager_centers")) { if (ctl.failCenters) return json({ message: "boom" }, 500); return json([{ id: "mc0", role_id: "r0", status: "active", centers: { id: CA, name: "센터에이", status: "approved" }, center_roles: { name: "역할", is_owner: ctl.owner } }]); }
    if (p.includes("/rest/v1/permissions")) return json(PERMS);
    if (p.includes("/rest/v1/role_permissions")) { if (ctl.failRole && eq("role_id") === R1) return json({ message: "boom" }, 500); return json(eq("role_id") === R1 ? [{ permission_key: "facility.view" }] : []); }
    if (p.includes("/rest/v1/account_center_permissions")) {
      if (m === "GET") { const mc = eq("manager_center_id"); const d = ctl.delay["ov:" + mc]; if (d) await sleep(d); return json(OV[mc] || []); }
      const d = ctl.delay["up"]; if (d) await sleep(d);
      ctl.writes.push({ m, mc: body.manager_center_id ?? eq("manager_center_id"), key: body.permission_key ?? eq("permission_key"), grant: body.grant_type ?? null });
      return json([], m === "POST" ? 201 : 200);
    }
    if (p.includes("/rest/v1/")) return json(m === "GET" && /pgrst\.object/.test(req.headers()["accept"] || "") ? {} : []);
    return json({});
  });
  await page.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch {} }, [KEY, session()]);
  return { ctx, page };
}
const url = (mc, name) => `${BASE}/manager/staff/permissions?center=${CA}&mc=${mc}&role=${R1}&name=${encodeURIComponent(name)}`;
const body = (page) => page.evaluate(() => document.body.innerText);
const nav = (page, mc, name) => page.evaluate(([u]) => { window.history.pushState(null, "", u); }, [url(mc, name).replace(BASE, "")]);
const open = async (page, mc, name) => { await page.goto(url(mc, name), { waitUntil: "domcontentloaded" }); await page.waitForSelector(".ov-item, .auth-msg, h1, .title", { timeout: 20000 }); await page.waitForTimeout(600); };
const badgeOf = async (page, label) => (await page.locator(".ov-item", { hasText: label }).first().locator(".ov-badge").innerText().catch(() => null));

const browser = await chromium.launch();
try {
  // A1 첫 화면: 직원1 — 역할 있음(보기)·허용 추가(수정)
  { const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await open(page, MC1, "직원일");
    await page.waitForSelector(".ov-item", { timeout: 15000 });
    rec("A1 첫 로드: 직원1 상태(보기=역할 있음·수정=허용 추가)", (await badgeOf(page, "시설 보기")) === "역할 있음" && (await badgeOf(page, "시설 수정")) === "허용 추가", `${await badgeOf(page, "시설 보기")}/${await badgeOf(page, "시설 수정")}`);
    await ctx.close(); }
  // A2 직원1(느린 응답) 로딩 중 직원2 로 전환 → 늦게 온 직원1 응답이 직원2 화면을 덮지 않음
  { const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); ctl.delay["ov:" + MC1] = 3500;
    await page.goto(url(MC1, "직원일"), { waitUntil: "domcontentloaded" }); await page.waitForTimeout(1200);
    await nav(page, MC2, "직원이"); await page.waitForSelector(".ov-item", { timeout: 15000 }); await page.waitForTimeout(300);
    const before = await badgeOf(page, "시설 수정");
    await page.waitForTimeout(4200);   // 늦은 직원1 응답 도착 이후
    const after = await badgeOf(page, "시설 수정");
    rec("A2 직원 전환: 직원2 화면이 직원1 의 늦은 응답(허용 추가)으로 덮이지 않음", before === "역할 없음" && after === "역할 없음", `before=${before} after=${after}`);
    await ctx.close(); }
  // A3 직원1 에서 권한 변경 요청(느림) 중 직원2 로 전환 → 변경 결과가 직원2 화면에 반영되지 않음, 쓰기 대상은 직원1
  { const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await open(page, MC1, "직원일"); await page.waitForSelector(".ov-item", { timeout: 15000 });
    ctl.delay["up"] = 2000;
    await page.locator(".ov-item", { hasText: "시설 보기" }).first().click();    // 역할있음 → 허용 추가 (요청 2초)
    await page.waitForTimeout(300); await nav(page, MC2, "직원이"); await page.waitForSelector(".ov-item", { timeout: 15000 });
    await page.waitForTimeout(2600);
    const st = await badgeOf(page, "시설 보기"); const w = ctl.writes;
    rec("A3a 전환 중 끝난 저장이 직원2 화면 상태를 바꾸지 않음(보기=역할 있음 유지)", st === "역할 있음", `badge=${st}`);
    rec("A3b 저장 요청은 클릭 당시 직원1 대상으로만 1회", w.length === 1 && w[0].mc === MC1 && w[0].key === "facility.view" && w[0].grant === "allow", JSON.stringify(w));
    await ctx.close(); }
  // A4 정상 저장: 순환(역할따름→허용→차단→역할따름) 상태 표시
  { const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await open(page, MC1, "직원일"); await page.waitForSelector(".ov-item", { timeout: 15000 });
    const it = page.locator(".ov-item", { hasText: "시설 보기" }).first();
    await it.click(); await page.waitForTimeout(500); const b1 = await badgeOf(page, "시설 보기");
    await it.click(); await page.waitForTimeout(500); const b2 = await badgeOf(page, "시설 보기");
    await it.click(); await page.waitForTimeout(500); const b3 = await badgeOf(page, "시설 보기");
    rec("A4 순환 저장: 허용 추가 → 차단 → 역할 있음, 쓰기 3회", b1 === "허용 추가" && b2 === "차단" && b3 === "역할 있음" && ctl.writes.length === 3, `${b1}/${b2}/${b3} writes=${ctl.writes.length}`);
    await ctx.close(); }
  // A5 권한 없는 매니저(비오너·facility.role_permission 없음): 접근 불가 안내, 권한 목록 미표시
  { const ctl = makeCtl(); ctl.owner = false; const { ctx, page } = await setup(browser, ctl); await page.goto(url(MC1, "직원일"), { waitUntil: "domcontentloaded" }); await page.waitForTimeout(2500);
    const t = await body(page); rec("A5 권한 없음: 안내 표시·권한 목록 없음", t.includes("권한이 없어요") && !t.includes("시설 수정"), t.slice(0, 80).replace(/\n/g, " "));
    await ctx.close(); }
  // A6 내 센터 조회 실패(접근 확인 중 오류): 예전엔 로딩이 영원히 유지 → 이제 오류 안내
  { const ctl = makeCtl(); ctl.failCenters = true; const { ctx, page } = await setup(browser, ctl); await page.goto(url(MC1, "직원일"), { waitUntil: "domcontentloaded" }); await page.waitForTimeout(3500);
    const t = await body(page); rec("A6 접근 확인 실패: 무한 로딩 대신 오류 안내", t.includes("불러오지 못했어요"), t.slice(0, 100).replace(/\n/g, " "));
    await ctx.close(); }
  // A7 권한 목록 조회 실패: 오류 배너 표시(화면 유지)
  { const ctl = makeCtl(); ctl.failRole = true; const { ctx, page } = await setup(browser, ctl); await page.goto(url(MC1, "직원일"), { waitUntil: "domcontentloaded" }); await page.waitForTimeout(3500);
    const t = await body(page); rec("A7 역할 권한 조회 실패: 오류 배너 표시", t.includes("권한을 불러오지 못했어요"), t.slice(0, 100).replace(/\n/g, " "));
    await ctx.close(); }
  // A8 잘못된 URL(mc 없음): 잘못된 접근 안내
  { const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await page.goto(`${BASE}/manager/staff/permissions?center=${CA}`, { waitUntil: "domcontentloaded" }); await page.waitForTimeout(2500);
    const t = await body(page); rec("A8 mc 없는 URL: 잘못된 접근 안내", t.includes("잘못된 접근이에요"), "");
    await ctx.close(); }
} finally { await browser.close(); }
const fail = results.filter((r) => !r[1]).length;
console.log(`\n${results.length - fail}/${results.length} PASS`);
process.exit(fail ? 1 : 0);
