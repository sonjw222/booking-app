// 격리 브라우저 QA — 수업매출 화면의 "회차별 금액 수정" 모달(#356 후속): 저장 후 재조회, 느린 응답 경합, 실패·재시도, 권한 없는 스태프. 더미 Supabase. 운영·DEV 접속 없음.
// 실행: dev 서버(NEXT_PUBLIC_SUPABASE_URL=https://dummy.supabase.co)를 띄운 뒤 QA_BASE_URL=http://localhost:3885 node tests/qa/classRevenueCenterSwitch/classRevenueEdit.mjs
import { chromium } from "playwright";
const BASE = process.env.QA_BASE_URL || "http://localhost:3885";
const KEY = "sb-dummy-auth-token";
const AT = String.fromCharCode(64); // 소스에 이메일 형태 문자열을 두지 않는다
const UID = "00000000-0000-4000-8000-000000000001", ACC = "00000000-0000-4000-8000-0000000000a0";
const CA = "00000000-0000-4000-8000-00000000000a";
const M1 = "00000000-0000-4000-8000-0000000000e1", M2 = "00000000-0000-4000-8000-0000000000e2";
const PAID = { [M1]: 30000, [M2]: 60000 };                 // 수강권별 총 결제액(총 3회)
const now = new Date(); const pad = (n) => String(n).padStart(2, "0");
const D2 = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-02`;
const results = [];
const rec = (n, ok, d = "") => { results.push([n, ok]); console.log(ok ? "PASS" : "FAIL", n, d); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const session = () => JSON.stringify({ access_token: "a.b.c", refresh_token: "r", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user: { id: UID, aud: "authenticated", email: "qa" + AT + "example.test", app_metadata: { provider: "email" }, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });

// ctl.delay["edit:<membership>"], ctl.failEdit[<membership>], ctl.failSave(횟수), ctl.saves, ctl.detail
function makeCtl() { return { delay: {}, failEdit: {}, failSave: 0, saves: [], detail: 0, editLog: [] }; }
async function setup(browser, ctl, { owner = true } = {}) {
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
    if (p.endsWith("/rpc/class_revenue_daily_summary")) return json([{ date: D2, classRevenue: 90000, periodPassRevenue: 0, goodsRevenue: 0, refundAmount: 0, total: 90000 }]);
    if (p.endsWith("/rpc/class_revenue_for_date")) {
      ctl.detail++;
      return json([
        { type: "class", classId: "cl1", classTitle: "수업원", time: D2 + "T10:00:00+09:00", place: null, productName: null, profileName: "회원1", amount: 10000, membershipId: M1, sessionIndex: 1, totalSessions: 3 },
        { type: "class", classId: "cl2", classTitle: "수업투", time: D2 + "T11:00:00+09:00", place: null, productName: null, profileName: "회원2", amount: 20000, membershipId: M2, sessionIndex: 1, totalSessions: 3 },
      ]);
    }
    if (p.endsWith("/rpc/set_membership_session_amounts")) {
      ctl.saves.push(body);
      if (ctl.failSave > 0) { ctl.failSave--; return json({ message: "boom" }, 500); }
      return json(null, 204);
    }
    if (p.includes("/rest/v1/memberships")) { const id = eq("id"); ctl.editLog.push(["start", id, Date.now()]); const d = ctl.delay["edit:" + id]; if (d) await sleep(d); ctl.editLog.push(["end", id, Date.now()]); if (ctl.failEdit[id]) return json({ message: "boom" }, 500); return json({ total_count: 3 }); }
    if (p.includes("/rest/v1/payments")) { const id = eq("membership_id"); return json([{ total_amount: PAID[id] }]); }
    if (p.includes("/rest/v1/membership_session_amounts")) return json([]);
    if (p.includes("/rest/v1/accounts")) return m === "GET" ? json({ id: ACC, phone: "01000000000", name: "관리자", is_platform_admin: false }) : json([{ id: ACC }]);
    if (p.includes("/rest/v1/manager_centers") && m === "HEAD") return route.fulfill({ status: 200, headers: { ...cors, "content-range": "0-1/1" } });
    if (p.includes("/rest/v1/manager_centers")) return json([{ id: "mc0", role_id: "r1", status: "active", centers: { id: CA, name: "센터에이", status: "approved" }, center_roles: { is_owner: owner, name: owner ? "오너" : "스태프" } }]);
    if (p.includes("/rest/v1/")) return json(m === "GET" && /pgrst\.object/.test(req.headers()["accept"] || "") ? {} : []);
    return json({});
  });
  await page.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch {} }, [KEY, session()]);
  return { ctx, page };
}
const body = (page) => page.evaluate(() => document.body.innerText);
const cell = (page, day) => page.locator(".mypage-cal-cell", { has: page.locator(".mypage-cal-day", { hasText: new RegExp(`^${day}$`) }) }).first();
const openDay = async (page) => {
  await page.goto(BASE + "/manager/class-revenue", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".sales-big-value", { timeout: 20000 }); await page.waitForTimeout(800);
  await cell(page, 2).click(); await page.waitForTimeout(800);
};
const expand = async (page, title) => { await page.locator(".cal-detail-top", { hasText: title }).first().click(); await page.waitForTimeout(200); };
const editBtn = (page) => page.getByRole("button", { name: "이 수강권 회차별 금액 수정" });
const nums = (page) => page.locator(".sheet input.set-num").evaluateAll((els) => els.map((e) => Number(e.value)));

const browser = await chromium.launch();
try {
  // E1 저장: 유효 분배 저장 → RPC 본문, 모달 닫힘, 같은 날짜 상세 재조회(패널 유지)
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await openDay(page);
    await expand(page, "수업원"); await editBtn(page).first().click(); await page.waitForTimeout(700);
    const init = await nums(page);
    rec("E1a 모달 초기 분배(30,000원 ÷ 3회 = 10,000씩)", JSON.stringify(init) === "[10000,10000,10000]", JSON.stringify(init));
    const inputs = page.locator(".sheet input.set-num"); await inputs.nth(0).fill("15000"); await inputs.nth(1).fill("5000"); await page.waitForTimeout(150);
    const d0 = ctl.detail;
    await page.getByRole("button", { name: "저장", exact: true }).click(); await page.waitForTimeout(1000);
    const t = await body(page);
    rec("E1b 저장 RPC: 대상 수강권·금액 배열", ctl.saves.length === 1 && ctl.saves[0].p_membership_id === M1 && JSON.stringify(ctl.saves[0].p_amounts) === "[15000,5000,10000]", JSON.stringify(ctl.saves[0] || null));
    rec("E1c 저장 뒤 모달이 닫히고 같은 날짜 상세를 다시 조회하며 패널이 유지됨", !t.includes("회차별 금액 수정 —") && ctl.detail === d0 + 1 && t.includes("수업원"), `detail+${ctl.detail - d0}`);
    await ctx.close();
  }
  // E2 경합: 수강권1(느림) 열기 → 취소 → 수강권2(빠름) 열기. 늦게 온 수강권1 응답이 수강권2 모달을 덮어쓰면 안 된다(잘못된 수강권에 저장될 위험).
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await openDay(page);
    ctl.delay["edit:" + M1] = 1500;
    await expand(page, "수업원"); await editBtn(page).first().click(); await page.waitForTimeout(250);
    await page.mouse.click(8, 8); await page.waitForTimeout(250);                 // 로딩 중에는 취소 버튼이 없으므로 배경을 눌러 닫는다
    const closedWhileLoading = !(await body(page)).includes("회차별 금액 수정 —");
    await expand(page, "수업투"); await editBtn(page).first().click(); await page.waitForTimeout(2200);
    const m1End = ctl.editLog.find((x) => x[0] === "end" && x[1] === M1)?.[2], m2Start = ctl.editLog.find((x) => x[0] === "start" && x[1] === M2)?.[2];
    rec("E2pre 경합 성립: 수강권1 응답이 오기 전에 모달을 닫고 수강권2 를 열었다", closedWhileLoading && m2Start && m1End && m2Start < m1End, `closed=${closedWhileLoading} m2Start<m1End=${m2Start < m1End}`);
    const t = await body(page); const n = await nums(page);
    rec("E2a 수강권2 모달에 수강권2 데이터(60,000원·20,000씩)만 표시", t.includes("수업투") && t.includes("60,000원") && !t.includes("30,000원") && JSON.stringify(n) === "[20000,20000,20000]", JSON.stringify(n));
    await page.getByRole("button", { name: "저장", exact: true }).click().catch(() => {}); await page.waitForTimeout(800);
    rec("E2b 저장 대상은 수강권2", ctl.saves.length === 1 && ctl.saves[0].p_membership_id === M2, JSON.stringify(ctl.saves.map((s) => s.p_membership_id)));
    await ctx.close();
  }
  // E3 조회 실패 → 모달 닫힘·오류 안내 → 재시도 성공
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await openDay(page);
    ctl.failEdit[M1] = true;
    await expand(page, "수업원"); await editBtn(page).first().click(); await page.waitForTimeout(900);
    let t = await body(page);
    rec("E3a 수강권 조회 실패: 모달이 닫히고 오류가 보임", !t.includes("회차별 금액 수정 —") && /불러오지 못했어요|수강권 정보/.test(t), t.slice(0, 80).replace(/\n/g, " "));
    ctl.failEdit[M1] = false;
    await editBtn(page).first().click().catch(() => {}); await page.waitForTimeout(900);
    t = await body(page);
    rec("E3b 재시도: 모달이 정상 표시", t.includes("회차별 금액 수정 —") && t.includes("30,000원"), "");
    await ctx.close();
  }
  // E4 저장 실패 → 모달 유지·입력 보존·오류 안내 → 재시도 성공
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await openDay(page);
    await expand(page, "수업원"); await editBtn(page).first().click(); await page.waitForTimeout(700);
    const inputs = page.locator(".sheet input.set-num"); await inputs.nth(0).fill("12000"); await inputs.nth(1).fill("8000");
    ctl.failSave = 1;
    await page.getByRole("button", { name: "저장", exact: true }).click(); await page.waitForTimeout(900);
    let n = await nums(page).catch(() => null); let t = await body(page);
    rec("E4a 저장 실패: 모달 유지·입력값 보존·오류 안내", JSON.stringify(n) === "[12000,8000,10000]" && /저장에 실패/.test(t), JSON.stringify(n));
    await page.getByRole("button", { name: "저장", exact: true }).click(); await page.waitForTimeout(900);
    t = await body(page);
    rec("E4b 재시도 저장 성공: 모달 닫힘·RPC 2회(실패 1 + 성공 1)", !t.includes("회차별 금액 수정 —") && ctl.saves.length === 2, `saves=${ctl.saves.length}`);
    await ctx.close();
  }
  // E5 권한: 오너는 수정 버튼 노출, 권한 없는 스태프는 노출되지 않음
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl, { owner: true }); await openDay(page);
    await expand(page, "수업원");
    rec("E5a 오너: 회차별 금액 수정 버튼 노출", (await editBtn(page).count()) > 0);
    await ctx.close();
    const c2 = makeCtl(); const s = await setup(browser, c2, { owner: false }); await openDay(s.page);
    await expand(s.page, "수업원");
    const tt = await body(s.page);
    rec("E5b 권한 없는 스태프: 상세는 보이되 수정 버튼 없음", tt.includes("수업원") && (await editBtn(s.page).count()) === 0, "");
    await s.ctx.close();
  }
} finally { await browser.close(); }
const fails = results.filter((r) => !r[1]).length;
console.log(`\n합계 ${results.length}건, FAIL ${fails}`); process.exit(fails ? 1 : 0);
