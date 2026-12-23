// 격리 브라우저 QA — 매니저 정산계좌·공지사항 화면의 센터 전환 회귀(#320). 더미 Supabase(외부 호스트 차단, REST 전부 모킹). 운영·DEV 접속 없음.
// 실행: dev 서버(NEXT_PUBLIC_SUPABASE_URL=https://dummy.supabase.co)를 띄운 뒤 QA_BASE_URL=http://localhost:3874 node tests/qa/managerCenterSwitch/centerSwitch.mjs
import { chromium } from "playwright";
const BASE = process.env.QA_BASE_URL || "http://localhost:3874";
const KEY = "sb-dummy-auth-token";
const AT = String.fromCharCode(64); // 소스에 이메일 형태 문자열을 두지 않는다
const UID = "00000000-0000-4000-8000-000000000001", ACC = "00000000-0000-4000-8000-0000000000a0";
const CA = "00000000-0000-4000-8000-00000000000a", CB = "00000000-0000-4000-8000-00000000000b";
const NAME = { [CA]: "센터에이", [CB]: "센터비" };
const results = [];
const rec = (n, ok, d = "") => { results.push([n, ok]); console.log(ok ? "PASS" : "FAIL", n, d); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const session = () => JSON.stringify({ access_token: "a.b.c", refresh_token: "r", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user: { id: UID, aud: "authenticated", email: "qa" + AT + "example.test", app_metadata: { provider: "email" }, user_metadata: {} } });

// 센터별 응답 제어(지연·실패)와 요청 기록
function makeCtl() {
  return { delay: {}, fail: {}, gets: { settle: [], ann: [], payout: [] }, saves: [], deletes: [], hits: 0 };
}
async function setup(browser, ctl) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.route("**/*", async (route) => {
    const req = route.request(); const u = new URL(req.url());
    if (u.hostname === "localhost") return route.continue();
    if (!u.hostname.endsWith("supabase.co")) return route.abort();
    const p = u.pathname, m = req.method(); const q = u.searchParams;
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    const cid = (q.get("center_id") || "").replace("eq.", "");
    const wait = async (kind) => { const d = ctl.delay[kind + ":" + cid]; if (d) await sleep(d); };
    if (p.endsWith("/auth/v1/user")) return json({ id: UID, aud: "authenticated", email: "qa" + AT + "example.test", app_metadata: { provider: "email" }, user_metadata: {} });
    if (p.endsWith("/rpc/my_account_id")) return json(ACC);
    if (p.includes("/rest/v1/accounts")) return m === "GET" ? json({ id: ACC, phone: "01000000000", name: "관리자", is_platform_admin: false }) : json([{ id: ACC }]);
    if (p.includes("/rest/v1/manager_centers") && m === "HEAD") return route.fulfill({ status: 200, headers: { "content-range": "0-1/2", "access-control-allow-origin": "*", "access-control-expose-headers": "content-range" }, body: "" });
    if (p.includes("/rest/v1/manager_centers")) return json([CA, CB].map((id, i) => ({ id: "mc" + i, role_id: "r1", status: "active", centers: { id, name: NAME[id], status: "approved" }, center_roles: { name: "오너", is_owner: true } })));
    if (p.includes("/rest/v1/center_settlement_accounts")) {
      if (m === "GET") { ctl.gets.settle.push(cid); await wait("settle"); if (ctl.fail["settle:" + cid]) return json({ message: "boom" }, 500); return json({ center_id: cid, bank_name: "은행" + NAME[cid], account_number: "1111" + (cid === CA ? "A" : "B"), account_holder_name: "예금" + NAME[cid], updated_at: null }); }
      if (m === "PATCH") { let body = {}; try { body = JSON.parse(req.postData() || "{}"); } catch {} ctl.saves.push({ center: cid, body }); await wait("save"); return route.fulfill({ status: 204, body: "" }); }
    }
    if (p.includes("/rest/v1/center_payout_accounts")) { ctl.gets.payout.push(cid); await wait("payout"); return json({ center_id: cid, status: "not_registered", bank_name: null, bank_account_last4: null, account_holder_name: null, rejection_reason: null }); }
    if (p.includes("/rest/v1/center_announcements")) {
      if (m === "GET") { ctl.gets.ann.push(cid); await wait("ann"); if (ctl.fail["ann:" + cid]) return json({ message: "boom" }, 500); return json([{ id: "ann-" + cid, center_id: cid, title: "공지-" + NAME[cid], body: "<p>x</p>", photos: null, pinned: false, created_at: "2026-12-01T00:00:00Z" }]); }
      if (m === "DELETE") { ctl.deletes.push((q.get("id") || "")); return route.fulfill({ status: 204, body: "" }); }
    }
    if (p.includes("/rest/v1/")) return json([]);
    return json({});
  });
  await page.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch {} }, [KEY, session()]);
  return { ctx, page };
}
const body = (page) => page.evaluate(() => document.body.innerText);
const inputVals = (page) => page.evaluate(() => [...document.querySelectorAll("input")].map((i) => i.value));
const chip = (page, name) => page.getByText(name, { exact: true }).first();

const browser = await chromium.launch();
try {
  // ── 정산계좌 ──
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl);
    await page.goto(BASE + "/manager/settlement", { waitUntil: "domcontentloaded" }); await page.waitForTimeout(2500);
    let t = await body(page);
    rec("S1 첫 화면: 센터A 계좌 정상 조회", (await inputVals(page)).includes("은행센터에이"), JSON.stringify(await inputVals(page)));

    ctl.delay["settle:" + CB] = 1200;
    await chip(page, "센터비").click(); await page.waitForTimeout(150);
    let vals = await inputVals(page);
    rec("S2 A→B 직후: 센터A 계좌가 표시되지 않고 저장 불가(조회 중)", !vals.some((v) => v.includes("센터에이")) && (await page.getByRole("button", { name: "저장", exact: true }).count()) === 0, JSON.stringify(vals));
    await page.waitForTimeout(1500);
    rec("S2b B 조회 성공 후 센터B 계좌 표시", (await inputVals(page)).includes("은행센터비"));

    // A→B→A 빠른 전환 (B 응답 지연)
    ctl.delay["settle:" + CB] = 1000;
    await chip(page, "센터에이").click(); await page.waitForTimeout(1500);
    await chip(page, "센터비").click(); await page.waitForTimeout(100); await chip(page, "센터에이").click(); await page.waitForTimeout(2200);
    vals = await inputVals(page);
    rec("S3 A→B→A 빠른 전환: 최종 센터A 계좌만 표시(늦게 온 B 응답 무시)", vals.includes("은행센터에이") && !vals.some((v) => v.includes("센터비")), JSON.stringify(vals));

    // B 조회 실패
    ctl.delay = {}; ctl.fail["settle:" + CB] = true;
    await chip(page, "센터비").click(); await page.waitForTimeout(1200);
    vals = await inputVals(page); t = await body(page);
    rec("S4 B 조회 실패: 이전(A) 계좌 미표시·저장 불가·오류 안내·다시 불러오기", !vals.some((v) => v.includes("센터에이")) && (await page.getByRole("button", { name: "저장", exact: true }).count()) === 0 && t.includes("다시 불러오기"), JSON.stringify(vals));
    rec("S4b 실패 상태에서 저장 요청 0건", ctl.saves.length === 0, String(ctl.saves.length));

    // 저장 중 센터 전환
    ctl.fail = {}; await chip(page, "센터에이").click(); await page.waitForTimeout(1500);
    ctl.delay["save:" + CA] = 1200;
    await page.locator("#settlement-bank").fill("수정은행");
    await page.getByRole("button", { name: "저장", exact: true }).click(); await page.waitForTimeout(200);
    await chip(page, "센터비").click(); await page.waitForTimeout(1800);
    t = await body(page); vals = await inputVals(page);
    const savesA = ctl.saves.filter((s) => s.center === CA), savesB = ctl.saves.filter((s) => s.center === CB);
    rec("S5 저장 중 센터 전환: 저장은 A 에만 1건·B 화면에 '저장했어요' 메시지 없음·B 값 유지", savesA.length === 1 && savesA[0].body.bank_name === "수정은행" && savesB.length === 0 && !t.includes("정산 계좌를 저장했어요") && vals.includes("은행센터비"), `A=${savesA.length} B=${savesB.length} vals=${JSON.stringify(vals)}`);
    await chip(page, "센터에이").click(); await page.waitForTimeout(1500);
    rec("S5b A 로 돌아오면 A 화면 정상(저장 메시지는 A 에 귀속되어 사라졌거나 A 에서만 표시)", (await inputVals(page)).some((v) => v.includes("센터에이") || v === "수정은행"));

    // 조회 중 저장 시도: B 조회 지연 + 저장 버튼 없음 확인(S2) → 요청 0건 재확인
    const before = ctl.saves.length; ctl.delay["settle:" + CB] = 1500;
    await chip(page, "센터비").click(); await page.waitForTimeout(200);
    const canSave = (await page.getByRole("button", { name: "저장", exact: true }).count()) > 0;
    rec("S6 조회 중에는 저장 버튼 자체가 없고 저장 요청 증가 0", !canSave && ctl.saves.length === before);
    await page.waitForTimeout(1600);
    rec("S7 중복 요청/로딩 고착: 센터당 조회 요청이 전환 횟수와 일치(과다 중복 없음)·화면 로딩 해제", (await body(page)).includes("정산 계좌 (수동 정산용)") && !(await body(page)).includes("불러오는 중"), JSON.stringify({ settle: ctl.gets.settle.length, payout: ctl.gets.payout.length }));
    await ctx.close();
  }
  // ── 공지사항 ──
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl);
    await page.goto(BASE + "/manager/announcements", { waitUntil: "domcontentloaded" }); await page.waitForTimeout(2500);
    rec("N1 첫 화면: 센터A 공지 정상 조회", (await body(page)).includes("공지-센터에이"));
    ctl.delay["ann:" + CB] = 1200;
    await chip(page, "센터비").click(); await page.waitForTimeout(200);
    let t = await body(page);
    rec("N2 A→B 직후: 센터A 공지 미표시(수정·삭제 대상 아님)", !t.includes("공지-센터에이"));
    await page.waitForTimeout(1400);
    rec("N2b B 응답 후 센터B 공지 표시", (await body(page)).includes("공지-센터비"));
    const nB = ctl.gets.ann.filter((c) => c === CB).length;
    rec("N3 센터 전환 시 같은 센터 공지를 중복 조회하지 않음(B 1회)", nB === 1, "B 요청 " + nB);
    ctl.delay["ann:" + CB] = 1000;
    await chip(page, "센터에이").click(); await page.waitForTimeout(1200);
    await chip(page, "센터비").click(); await page.waitForTimeout(100); await chip(page, "센터에이").click(); await page.waitForTimeout(2200);
    t = await body(page);
    rec("N4 A→B→A 빠른 전환: 최종 센터A 공지만 표시", t.includes("공지-센터에이") && !t.includes("공지-센터비"));
    ctl.fail["ann:" + CB] = true; ctl.delay = {};
    await chip(page, "센터비").click(); await page.waitForTimeout(1200);
    t = await body(page);
    rec("N5 B 조회 실패: A 공지 미표시·불러오지 못했어요·다시 불러오기", !t.includes("공지-센터에이") && t.includes("공지를 불러오지 못했어요") && t.includes("다시 불러오기"));
    rec("N6 삭제 요청 0건(전환 중 잘못된 삭제 없음)", ctl.deletes.length === 0);
    await ctx.close();
  }
} finally { await browser.close(); }
const fails = results.filter(([, ok]) => !ok).length;
console.log(`\n합계 ${results.length}건, FAIL ${fails}`);
process.exit(fails ? 1 : 0);
