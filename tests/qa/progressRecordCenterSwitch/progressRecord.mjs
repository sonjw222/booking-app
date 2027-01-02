// 격리 브라우저 QA — 매니저 진도 기록 화면의 센터·회원 전환 stale / 잘못된 대상 기록 방지(#274 Batch 3). 더미 Supabase(외부 호스트 차단, REST/RPC 전부 모킹). 운영·DEV 접속 없음.
// 실행: dev 서버(NEXT_PUBLIC_SUPABASE_URL=https://dummy.supabase.co)를 띄운 뒤 QA_BASE_URL=http://localhost:3884 node tests/qa/progressRecordCenterSwitch/progressRecord.mjs
import { chromium } from "playwright";
const BASE = process.env.QA_BASE_URL || "http://localhost:3884";
const KEY = "sb-dummy-auth-token";
const AT = String.fromCharCode(64); // 소스에 이메일 형태 문자열을 두지 않는다
const UID = "00000000-0000-4000-8000-000000000001", ACC = "00000000-0000-4000-8000-0000000000a0";
const CA = "00000000-0000-4000-8000-00000000000a", CB = "00000000-0000-4000-8000-00000000000b";
const NAME = { [CA]: "센터에이", [CB]: "센터비" };
const PA1 = "00000000-0000-4000-8000-0000000000a1", PA2 = "00000000-0000-4000-8000-0000000000a2", PB1 = "00000000-0000-4000-8000-0000000000b1";
const MEMBERS = { [CA]: [{ profile_id: PA1, profiles: { name: "에이회원1" } }, { profile_id: PA2, profiles: { name: "에이회원2" } }], [CB]: [{ profile_id: PB1, profiles: { name: "비회원1" } }] };
const CATS = {
  [CA]: [{ id: "catA", parent_id: null, name: "분류A", sort_order: 0, node_type: "category" }, { id: "skA", parent_id: "catA", name: "기술에이", sort_order: 0, node_type: "skill" }],
  [CB]: [{ id: "catB", parent_id: null, name: "분류B", sort_order: 0, node_type: "category" }, { id: "skB", parent_id: "catB", name: "기술비", sort_order: 0, node_type: "skill" }],
};
const HIST = { [PA1]: ["히스토리에이1", "catA"], [PA2]: ["히스토리에이2", "catA"], [PB1]: ["히스토리비1", "catB"] };
const results = [];
const rec = (n, ok, d = "") => { results.push([n, ok]); console.log(ok ? "PASS" : "FAIL", n, d); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const session = () => JSON.stringify({ access_token: "a.b.c", refresh_token: "r", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user: { id: UID, aud: "authenticated", email: "qa" + AT + "example.test", app_metadata: { provider: "email" }, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });

// ctl.delay["members:<center>"|"cats:<center>"|"hist:<profile>"], ctl.posts = progress_records 쓰기 기록
function makeCtl() { return { delay: {}, posts: [], dels: [], gets: [] }; }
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
    if (p.includes("/rest/v1/manager_centers") && m === "HEAD") return route.fulfill({ status: 200, headers: { ...cors, "content-range": "0-1/2" } });
    if (p.includes("/rest/v1/manager_centers")) return json([CA, CB].map((id, i) => ({ id: "mc" + i, role_id: "r1", status: "active", centers: { id, name: NAME[id], status: "approved" }, center_roles: { is_owner: true, name: "오너" } })));
    if (p.includes("/rest/v1/center_members")) { const c = eq("center_id"); const d = ctl.delay["members:" + c]; if (d) await sleep(d); return json(MEMBERS[c] || []); }
    if (p.includes("/rest/v1/progress_categories") && m === "GET") {
      if (q.get("center_id")) { const c = eq("center_id"); const d = ctl.delay["cats:" + c]; if (d) await sleep(d); return json(CATS[c] || []); }
      return json([]);   // 조상 이름 조회(id=in.…)
    }
    if (p.includes("/rest/v1/progress_records")) {
      if (m === "GET") {
        const pr = eq("profile_id"); ctl.gets.push(pr); const d = ctl.delay["hist:" + pr]; if (d) await sleep(d);
        const h = HIST[pr]; if (!h) return json([]);
        return json([{ id: "rec-" + pr, category_id: "sk", lesson_date: "2026-12-30", note: null, progress_categories: { name: h[0], parent_id: h[1] }, accounts: { name: "코치" } }]);
      }
      if (m === "POST") { ctl.posts.push(body); return json([], 201); }
      if (m === "DELETE") { ctl.dels.push(u.search); return json([]); }
    }
    if (p.includes("/rest/v1/")) return json(m === "GET" && /pgrst\.object/.test(req.headers()["accept"] || "") ? {} : []);
    return json({});
  });
  await page.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch {} }, [KEY, session()]);
  return { ctx, page };
}
const body = (page) => page.evaluate(() => document.body.innerText);
const chip = (page, name) => page.getByText(name, { exact: true }).first();
const selVal = (page) => page.locator("select.input-field").first().inputValue().catch(() => null);
const openPage = async (page) => { await page.goto(BASE + "/manager/progress/record", { waitUntil: "domcontentloaded" }); await page.waitForSelector("select.input-field", { timeout: 20000 }); await page.waitForTimeout(800); };

const browser = await chromium.launch();
try {
  // P1 첫 화면: 센터A 첫 회원 + 그 회원 이력
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await openPage(page);
    const t = await body(page);
    rec("P1 첫 로드: 센터A 첫 회원 선택·그 회원 이력 표시", (await selVal(page)) === PA1 && t.includes("히스토리에이1"), `sel=${await selVal(page)}`);
    await ctx.close();
  }
  // P2 A→B (B 지연): 로딩 중 A 이력이 보이지 않고, 로드 뒤 B 회원이 선택되며 B 회원 이력만 보인다(이전 센터 회원 잔류 금지)
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await openPage(page);
    ctl.delay["members:" + CB] = 1200;
    await chip(page, "센터비").click(); await page.waitForTimeout(300);
    let t = await body(page);
    rec("P2 A→B 직후(로딩 중): 센터A 회원 이력이 보이지 않음", !t.includes("히스토리에이1"), "");
    await page.waitForTimeout(1600); t = await body(page);
    rec("P2b B 로드 후: 선택 회원이 B 회원(비회원1)", (await selVal(page)) === PB1, `sel=${await selVal(page)}`);
    rec("P2c B 로드 후: B 회원 이력만 표시(센터A 회원 이력 없음)", t.includes("히스토리비1") && !t.includes("히스토리에이1"), "");
    await ctx.close();
  }
  // P3 A→B→A 빠른 전환(B 지연): 늦은 B 응답이 최종 A 화면을 덮지 않음
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await openPage(page);
    ctl.delay["members:" + CB] = 1500; ctl.delay["cats:" + CB] = 1500;
    await chip(page, "센터비").click(); await page.waitForTimeout(100); await chip(page, "센터에이").click(); await page.waitForTimeout(2200);
    const t = await body(page); const opts = await page.locator("select.input-field option").allInnerTexts();
    rec("P3 A→B→A: 최종 A 회원 목록만(늦게 온 B 응답 무시)", opts.includes("에이회원1") && !opts.includes("비회원1"), JSON.stringify(opts));
    rec("P3b 최종 화면에 B 이력 없음", !t.includes("히스토리비1"), "");
    await ctx.close();
  }
  // P4 회원 빠른 전환: 느린 이전 회원 응답이 최신 회원 이력을 덮지 않음
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await openPage(page);
    ctl.delay["hist:" + PA2] = 1500;
    const sel = page.locator("select.input-field").first();
    await sel.selectOption(PA2); await page.waitForTimeout(100); await sel.selectOption(PA1); await page.waitForTimeout(2200);
    const t = await body(page);
    rec("P4 회원 A2(느림)→A1 빠른 전환: 최종 A1 이력만 표시", (await selVal(page)) === PA1 && t.includes("히스토리에이1") && !t.includes("히스토리에이2"), `sel=${await selVal(page)}`);
    await ctx.close();
  }
  // P5 센터 전환 뒤 저장: 기록 대상은 새 센터의 회원이어야 한다(이전 센터 회원에게 새 센터 기술이 기록되면 안 됨)
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await openPage(page);
    await chip(page, "센터비").click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "진도 기록 추가" }).click({ timeout: 5000 }).catch(() => {});
    await page.getByRole("button", { name: "기술비", exact: true }).click({ timeout: 5000 }).catch(() => {});
    await page.getByRole("button", { name: /1개 기록/ }).click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(800);
    const rows = ctl.posts.flat();
    rec("P5 센터B 전환 후 저장: 기록 대상이 센터B 회원(비회원1)", rows.length === 1 && rows[0].profile_id === PB1 && rows[0].category_id === "skB", JSON.stringify(rows).slice(0, 160));
    await ctx.close();
  }
  // P6 센터 전환 중 실패: 한쪽 센터 조회 실패가 다른 센터 화면에 이전 센터 데이터를 남기지 않는다
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await openPage(page);
    await chip(page, "센터비").click(); await page.waitForTimeout(1200);
    await chip(page, "센터에이").click(); await page.waitForTimeout(1200);
    const t = await body(page); const opts = await page.locator("select.input-field option").allInnerTexts();
    rec("P6 B→A 왕복 후 A 상태 복원(A 회원 목록·A 회원 이력)", opts.includes("에이회원1") && !opts.includes("비회원1") && t.includes("히스토리에이1"), JSON.stringify(opts));
    await ctx.close();
  }
  // P7 저장 뒤 같은 회원 이력을 다시 조회하고(중복 호출 없이 1회), 삭제 뒤에도 다시 조회한다
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await openPage(page);
    const g0 = ctl.gets.filter((x) => x === PA1).length;
    await page.getByRole("button", { name: "진도 기록 추가" }).click({ timeout: 5000 }).catch(() => {});
    await page.getByRole("button", { name: "기술에이", exact: true }).click({ timeout: 5000 }).catch(() => {});
    await page.getByRole("button", { name: /1개 기록/ }).click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(900);
    const g1 = ctl.gets.filter((x) => x === PA1).length;
    rec("P7 저장: 대상 회원 A1 로 1건 기록 + 이력 정확히 1회 재조회", ctl.posts.flat().length === 1 && ctl.posts.flat()[0].profile_id === PA1 && g1 - g0 === 1, `posts=${ctl.posts.flat().length} refetch=${g1 - g0}`);
    page.once("dialog", (d) => d.accept());
    await page.evaluate(() => { globalThis.appConfirm = async () => true; });
    await page.getByRole("button", { name: "삭제", exact: true }).first().click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(900);
    const g2 = ctl.gets.filter((x) => x === PA1).length;
    rec("P7b 삭제: 삭제 요청 1건 + 이력 1회 재조회", ctl.dels.length >= 1 && g2 - g1 === 1, `dels=${ctl.dels.length} refetch=${g2 - g1}`);
    await ctx.close();
  }
} finally { await browser.close(); }
const fails = results.filter((r) => !r[1]).length;
console.log(`\n합계 ${results.length}건, FAIL ${fails}`); process.exit(fails ? 1 : 0);
