// 격리 브라우저 QA — 매니저 수업매출 화면의 센터·날짜 전환 stale 방지(#274 Batch 2). 더미 Supabase(외부 호스트 차단, REST/RPC 전부 모킹). 운영·DEV 접속 없음.
// 실행: dev 서버(NEXT_PUBLIC_SUPABASE_URL=https://dummy.supabase.co)를 띄운 뒤 QA_BASE_URL=http://localhost:3882 node tests/qa/classRevenueCenterSwitch/classRevenue.mjs
import { chromium } from "playwright";
const BASE = process.env.QA_BASE_URL || "http://localhost:3882";
const KEY = "sb-dummy-auth-token";
const AT = String.fromCharCode(64); // 소스에 이메일 형태 문자열을 두지 않는다
const UID = "00000000-0000-4000-8000-000000000001", ACC = "00000000-0000-4000-8000-0000000000a0";
const CA = "00000000-0000-4000-8000-00000000000a", CB = "00000000-0000-4000-8000-00000000000b";
const NAME = { [CA]: "센터에이", [CB]: "센터비" };
const TOTAL = { [CA]: 10000, [CB]: 99000 };            // 센터별 2일 요약 금액(3일은 공통 5,000)
const PTOT = { [CA]: 15000, [CB]: 104000 };            // 기간 합계(2일+3일)
const TITLE = { [CA]: "에이수업", [CB]: "비수업" };     // 센터별 상세 수업명
const now = new Date(); const pad = (n) => String(n).padStart(2, "0");
const ym = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
const D2 = `${ym}-02`, D3 = `${ym}-03`;
const results = [];
const rec = (n, ok, d = "") => { results.push([n, ok]); console.log(ok ? "PASS" : "FAIL", n, d); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const session = () => JSON.stringify({ access_token: "a.b.c", refresh_token: "r", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user: { id: UID, aud: "authenticated", email: "qa" + AT + "example.test", app_metadata: { provider: "email" }, user_metadata: {} } });

// ctl.delay["daily:<center>"|"detail:<center>:<date>"], ctl.fail["daily:<center>"]
function makeCtl() { return { delay: {}, fail: {}, daily: [], detail: [] }; }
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
    if (p.endsWith("/auth/v1/user")) return json({ id: UID, aud: "authenticated", email: "qa" + AT + "example.test", app_metadata: { provider: "email" }, user_metadata: {} });
    if (p.endsWith("/rpc/my_account_id")) return json(ACC);
    if (p.endsWith("/rpc/class_revenue_daily_summary")) {
      const c = body.p_center_id; ctl.daily.push(c);
      const d = ctl.delay["daily:" + c]; if (d) await sleep(d);
      if (ctl.fail["daily:" + c]) return json({ message: "boom" }, 500);
      return json([{ date: D2, classRevenue: TOTAL[c], periodPassRevenue: 0, goodsRevenue: 0, refundAmount: 0, total: TOTAL[c] }, { date: D3, classRevenue: 5000, periodPassRevenue: 0, goodsRevenue: 0, refundAmount: 0, total: 5000 }]);
    }
    if (p.endsWith("/rpc/class_revenue_for_date")) {
      const c = body.p_center_id, dt = body.p_date; ctl.detail.push(c + ":" + dt);
      const d = ctl.delay["detail:" + c + ":" + dt]; if (d) await sleep(d);
      return json([{ type: "class", classId: "cl-" + c + dt, classTitle: TITLE[c] + (dt === D3 ? "-3일" : "-2일"), time: dt + "T10:00:00+09:00", place: null, productName: null, profileName: "회원", amount: 1000, membershipId: null, sessionIndex: null, totalSessions: null }]);
    }
    if (p.includes("/rest/v1/accounts")) return m === "GET" ? json({ id: ACC, phone: "01000000000", name: "관리자", is_platform_admin: false }) : json([{ id: ACC }]);
    if (p.includes("/rest/v1/manager_centers") && m === "HEAD") return route.fulfill({ status: 200, headers: { ...cors, "content-range": "0-1/2" } });
    if (p.includes("/rest/v1/manager_centers")) return json([CA, CB].map((id, i) => ({ id: "mc" + i, role_id: "r1", status: "active", centers: { id, name: NAME[id], status: "approved" }, center_roles: { is_owner: true, name: "오너" } })));
    if (p.includes("/rest/v1/")) return json(m === "GET" && /pgrst\.object/.test(req.headers()["accept"] || "") ? {} : []);
    return json({});
  });
  await page.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch {} }, [KEY, session()]);
  return { ctx, page };
}
const body = (page) => page.evaluate(() => document.body.innerText);
const chip = (page, name) => page.getByText(name, { exact: true }).first();
const cell = (page, day) => page.locator(".mypage-cal-cell", { has: page.locator(".mypage-cal-day", { hasText: new RegExp(`^${day}$`) }) }).first();
const fmt = (n) => n.toLocaleString("ko-KR") + "원";
const openPage = async (page) => { await page.goto(BASE + "/manager/class-revenue", { waitUntil: "domcontentloaded" }); await page.waitForSelector(".sales-big-value", { timeout: 20000 }); await page.waitForTimeout(800); };

const browser = await chromium.launch();
try {
  // R1 첫 화면
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await openPage(page);
    const t = await body(page);
    rec("R1 첫 로드: 센터A 기간 합계 표시", t.includes(fmt(PTOT[CA])), t.slice(0, 120).replace(/\n/g, " "));
    await ctx.close();
  }
  // R2 A→B (B 지연): 직후 A 금액이 보이지 않고 로딩 표시, 이후 B 금액
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await openPage(page);
    ctl.delay["daily:" + CB] = 1500;
    await chip(page, "센터비").click(); await page.waitForTimeout(250);
    let t = await body(page);
    rec("R2 A→B 직후: 센터A 금액(15,000원)이 남아 있지 않고 로딩(…)", !t.includes(fmt(PTOT[CA])) && t.includes("…"), t.includes("…") ? "loading" : "no-loading");
    await page.waitForTimeout(1800); t = await body(page);
    rec("R2b B 응답 후 센터B 금액 표시", t.includes(fmt(PTOT[CB])) && !t.includes(fmt(PTOT[CA])));
    await ctx.close();
  }
  // R3 A→B→A 빠른 전환(B 지연): 최종 A, 늦은 B 응답이 덮어쓰지 않음
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await openPage(page);
    ctl.delay["daily:" + CB] = 1200;
    await chip(page, "센터비").click(); await page.waitForTimeout(100); await chip(page, "센터에이").click(); await page.waitForTimeout(2000);
    const t = await body(page);
    rec("R3 A→B→A: 최종 A 금액만 표시(늦게 온 B 응답 무시)", t.includes(fmt(PTOT[CA])) && !t.includes(fmt(PTOT[CB])), "");
    await ctx.close();
  }
  // R4 A 응답이 느린 상태에서 B 로 전환 → B 유지
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await openPage(page);
    ctl.delay["daily:" + CA] = 1500;
    await chip(page, "센터비").click(); await page.waitForTimeout(150);
    await chip(page, "센터에이").click(); await page.waitForTimeout(100); await chip(page, "센터비").click(); await page.waitForTimeout(2200);
    const t = await body(page);
    rec("R4 A(지연)→B: 늦게 도착한 A 응답이 B 화면을 덮지 않음", t.includes(fmt(PTOT[CB])) && !t.includes(fmt(PTOT[CA])));
    await ctx.close();
  }
  // R5 날짜 선택 후 센터 전환 → 상세 패널·이전 센터 수업명이 남지 않음
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await openPage(page);
    await cell(page, 2).click(); await page.waitForTimeout(800);
    let t = await body(page);
    rec("R5 A 센터 2일 선택: 상세에 에이수업 표시", t.includes("에이수업-2일"), "");
    ctl.delay["daily:" + CB] = 800;
    await chip(page, "센터비").click(); await page.waitForTimeout(300);
    t = await body(page);
    rec("R5b 센터 전환 직후: 이전 센터 상세(에이수업) 미표시·선택 해제", !t.includes("에이수업"), "");
    await page.waitForTimeout(1200);
    rec("R5c 전환 후에도 이전 센터 상세가 다시 나타나지 않음", !(await body(page)).includes("에이수업"));
    await ctx.close();
  }
  // R6 날짜 빠른 전환(2일 느림 → 3일 빠름): 3일 상세 유지
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await openPage(page);
    ctl.delay["detail:" + CA + ":" + D2] = 1500;
    await cell(page, 2).click(); await page.waitForTimeout(100); await cell(page, 3).click(); await page.waitForTimeout(2200);
    const t = await body(page);
    rec("R6 2일(느림)→3일(빠름): 3일 상세만 표시, 늦은 2일 응답 무시", t.includes("에이수업-3일") && !t.includes("에이수업-2일"), "");
    await ctx.close();
  }
  // R7 B 조회 실패: 오류 안내, 센터A 금액 미표시
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await openPage(page);
    ctl.fail["daily:" + CB] = true;
    await chip(page, "센터비").click(); await page.waitForTimeout(1500);
    const t = await body(page);
    rec("R7 B 조회 실패: 오류 안내 + 이전(A) 금액 미표시", t.includes("불러오지 못했어요") && !t.includes(fmt(PTOT[CA])), "");
    await ctx.close();
  }
  // R8 같은 센터에서 같은 날짜를 두 번 누르면 상세가 닫힘(토글 유지)
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await openPage(page);
    await cell(page, 2).click(); await page.waitForTimeout(700); await cell(page, 2).click(); await page.waitForTimeout(400);
    rec("R8 같은 날짜 재클릭: 상세 닫힘(토글 동작 유지)", !(await body(page)).includes("에이수업-2일"), "");
    await ctx.close();
  }
} finally { await browser.close(); }
const fail = results.filter(([, ok]) => !ok);
console.log(`\n${results.length - fail.length}/${results.length} PASS`);
process.exit(fail.length ? 1 : 0);
