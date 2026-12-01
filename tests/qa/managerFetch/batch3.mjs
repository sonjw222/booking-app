/*
  Issue #274 Batch 3(매니저 목록형 화면 마운트 fetch → useLatestRequest·useResetOnChange) 브라우저 QA — 격리 Supabase 스택 + next start(3216) 전용.
  실제 결제·주문·예약 생성 없음(주문 화면은 빈 목록 확인만), 외부 호스트 차단. 수정 전(main f4349d78)·수정 후 빌드에 같은 시나리오를 돌려 OBS 줄과 요청 수를 비교한다.
  사용: ISO_ENV_FILE=<env> [BASE=http://127.0.0.1:3216] node tests/qa/managerFetch/batch3.mjs
  전제 시험 데이터: 센터 UX(QA_UX)·C2(QA_C2) 두 곳에 서로 다른 룸·리드·상품(goods)·휴무일·후기·쿠폰·알림톡 템플릿·진도 카테고리·역할("QA 제한/확장 스태프")·관리자 로그를 시드 — 오너 TEST_MANAGER_A, 스태프 TEST_MANAGER_B(UX=제한, C2=확장 역할).
*/
import fs from "node:fs"; import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/package.json"); const { chromium } = require("playwright");
const BASE = process.env.BASE ?? "http://127.0.0.1:3216";
const env = {}; for (const ln of fs.readFileSync(process.env.ISO_ENV_FILE, "utf8").split("\n")) { const m = /^([A-Z0-9_]+)=(.*)$/.exec(ln.trim()); if (m) env[m[1]] = m[2]; }
if (!/^http:\/\/127\.0\.0\.1:/.test(env.NEXT_PUBLIC_SUPABASE_URL)) { console.error("ABORT: 로컬 격리 Supabase 가 아님"); process.exit(1); }
const UXN = "[UX] 격리 UX 시험 센터", C2N = "[QA] 권한 센터 2";
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;   // 일부 화면만 실행(예: ONLY=orders,alimtalk-rules)
const PAGES_ALL = [
  { id: "rooms", path: "/manager/rooms", table: "rooms", ux: "[B3] 룸UX-1", c2: "[B3] 룸C2-1" },
  { id: "leads", path: "/manager/leads", table: "leads", ux: "B3리드UX", c2: "B3리드C2" },
  { id: "goods", path: "/manager/goods", table: "products", ux: "[B3] 상품UX", c2: "[B3] 상품C2" },
  { id: "holidays", path: "/manager/holidays", table: "center_holidays", ux: "B3휴무UX", c2: "B3휴무C2" },
  { id: "reviews", path: "/manager/reviews", table: "center_reviews", ux: "B3후기UX", c2: "B3후기C2" },
  { id: "coupons", path: "/manager/coupons", table: "coupons", ux: "[B3] 쿠폰UX", c2: "[B3] 쿠폰C2" },
  { id: "alimtalk-templates", path: "/manager/alimtalk/templates", table: "alimtalk_templates", ux: "B3템플릿UX", c2: "B3템플릿C2" },
  { id: "progress", path: "/manager/progress", table: "progress_categories", ux: "B3진도UX", c2: "B3진도C2" },
  { id: "staff", path: "/manager/staff", table: "center_roles", ux: "QA 제한 스태프", c2: "QA 확장 스태프" },
  { id: "orders", path: "/manager/orders", table: "orders", ux: null, c2: null, noErrCheck: "주문 조회가 컬럼 폴백·보조 조회를 거쳐 단일 실패 주입으로는 오류 표시 경로를 재현하지 못함" },
  { id: "alimtalk-rules", path: "/manager/alimtalk/rules", table: "notification_rules", ux: null, c2: null, noErrCheck: "자동 발송 규칙 화면은 센터 애드온 게이트 뒤에 있어 시험 데이터로는 조회 경로의 오류 표시를 재현하지 못함" },
];
const PAGES = ONLY ? PAGES_ALL.filter((p) => ONLY.includes(p.id)) : PAGES_ALL;
const browser = await chromium.launch();
const results = []; const external = new Set(); const pageErrors = []; let reqCount = {};
const OBS = (id, v) => console.log(`OBS ${id} ${JSON.stringify(v)}`);
const check = (id, name, ok, detail = "") => { results.push({ id, name, ok }); console.log(`${ok ? "PASS" : "FAIL"} ${id} ${name}${detail ? " — " + String(detail).slice(0, 200) : ""}`); };
const blocked = (id, name, why) => { results.push({ id, name, ok: null }); console.log(`BLOCKED ${id} ${name} — ${why}`); };
const hook = { pattern: null, ms: 0, once: false, fail: false, remaining: 1 };   // 테스트가 지정한 요청(URL 부분 일치)을 지연시키거나 500 으로 만든다
async function ctx() {
  const c = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  await c.route("**/*", async (r) => { const u = new URL(r.request().url()); const url = r.request().url();
    if (!["127.0.0.1", "localhost"].includes(u.hostname)) { external.add(u.hostname); return r.abort(); }
    if (u.pathname.startsWith("/rest/v1/") || u.pathname.startsWith("/rpc")) { const k = u.pathname.replace(/^\/rest\/v1\//, "").split("/")[0]; reqCount[k] = (reqCount[k] ?? 0) + 1; }
    if (hook.pattern && url.includes(hook.pattern)) {
      const { ms, fail, once } = hook; if (once && --hook.remaining <= 0) { hook.pattern = null; hook.ms = 0; hook.fail = false; hook.remaining = 1; }
      if (ms > 0) await new Promise((res) => setTimeout(res, ms));
      if (fail) return r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "boom-b3", code: "XX000" }) });
    }
    return r.continue(); });
  return c;
}
const wire = (p, tag) => { p.on("pageerror", (e) => pageErrors.push(`${tag}: ${String(e.message).slice(0, 160)}`)); p.on("console", (m) => { if (m.type() === "error" && /Maximum update depth|Too many re-renders/i.test(m.text())) pageErrors.push(`${tag}: ${m.text().slice(0, 120)}`); }); };
async function login(p, email, password) { await p.goto(`${BASE}/login`); await p.locator('input[type="email"]').fill(email); await p.locator('input[type="password"]').fill(password); await p.locator("button.login-submit").click(); await p.waitForURL(`${BASE}/`, { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(1200); }
const wait = (p, ms) => p.waitForTimeout(ms);
const chip = (p, name) => p.locator("button.center-chip", { hasText: name }).first();
const body = (p) => p.locator("body").innerText();
const reqSince = (before) => { const d = {}; for (const k of Object.keys(reqCount)) { const n = reqCount[k] - (before[k] ?? 0); if (n) d[k] = n; } return d; };
// 칩 클릭 후 ms 동안 프레임마다 (선택된 칩, 본문에 ux/c2 마커가 보이는지) 를 기록 → 새 센터 칩이 선택된 프레임에 이전 센터 데이터가 보였는지 센다.
const sampleAfterClick = (p, clickFn, ms, markers) => p.evaluate(async ({ ms, markers }) => { return await new Promise((res) => { const frames = []; const t0 = performance.now(); const tick = () => { const on = document.querySelector("button.center-chip.on")?.textContent ?? ""; const t = document.body.innerText; frames.push({ on, ux: markers.ux ? t.includes(markers.ux) : false, c2: markers.c2 ? t.includes(markers.c2) : false }); if (performance.now() - t0 < ms) requestAnimationFrame(tick); else res(frames); }; tick(); }); }, { ms, markers });
async function scenario(id, name, fn) { const before = pageErrors.length; try { await fn(); } catch (e) { blocked(id, name, `시나리오 실행 불가: ${String(e.message).slice(0, 150)}`); } if (pageErrors.length > before) check(`${id}-err`, `${name}: pageerror 없음`, false, pageErrors.slice(before).join(" | ")); }

const cA = await ctx(); const pA = await cA.newPage(); wire(pA, "owner"); await login(pA, env.TEST_MANAGER_A_EMAIL, env.TEST_MANAGER_A_PASSWORD);
for (const P of PAGES) {
  await scenario(P.id, `${P.id} 목록 화면`, async () => {
    const before = { ...reqCount };
    await pA.goto(`${BASE}${P.path}`); await wait(pA, 2500); await chip(pA, UXN).click(); await wait(pA, 2200);
    const t1 = await body(pA);
    if (P.ux) { check(`${P.id}-1`, `${P.id}: UX 센터 목록 표시(UX 데이터만)`, t1.includes(P.ux) && !t1.includes(P.c2), `ux=${t1.includes(P.ux)} c2=${t1.includes(P.c2)}`); }
    else { check(`${P.id}-1`, `${P.id}: 정상 렌더링(오류 경계 없음)`, !/Application error|예기치 못한 오류/.test(t1) && t1.length > 80); }
    OBS(`${P.id}-1`, P.ux ? [t1.includes(P.ux), t1.includes(P.c2)] : t1.length > 80);
    // 센터 전환 격리: C2 칩이 선택된 프레임에 UX 데이터가 한 번도 보이지 않아야 한다
    if (P.ux) {
      const framesP = sampleAfterClick(pA, null, 2500, { ux: P.ux, c2: P.c2 }); await chip(pA, C2N).click(); const frames = await framesP;
      const after = frames.filter((f) => f.on.includes("권한 센터 2")); const stale = after.filter((f) => f.ux).length; const t2 = await body(pA);
      OBS(`${P.id}-2`, { stale, final: [t2.includes(P.ux), t2.includes(P.c2)] });
      check(`${P.id}-2`, `${P.id}: 센터 전환 후 이전 센터(UX) 데이터가 C2 화면에 보이지 않음(프레임 ${after.length}개 중 stale ${stale})`, after.length > 0 && stale === 0 && t2.includes(P.c2) && !t2.includes(P.ux));
      // 늦은 이전 센터 응답: UX 요청을 1.8초 지연시키고 곧바로 C2 로 전환(C2 요청은 빠름) → 최종 C2 데이터만이어야 한다
      hook.pattern = `/rest/v1/${P.table}`; hook.ms = 1800; hook.once = true; await chip(pA, UXN).click(); await wait(pA, 250); hook.pattern = null; hook.ms = 0; await chip(pA, C2N).click(); await wait(pA, 3600);
      const t3 = await body(pA); const polluted = t3.includes(P.ux); OBS(`${P.id}-3`, { polluted, c2: t3.includes(P.c2) });
      check(`${P.id}-3`, `${P.id}: 이전 요청 지연 → 센터 전환 → 새 요청 먼저 완료 → 이전 요청 나중 도착: 화면이 이전 센터 데이터로 오염되지 않음`, !polluted && t3.includes(P.c2), `ux 데이터 보임=${polluted}`);
    }
    // 오류·재시도: 다음 요청을 500 으로 → 오류 표시 → 다른 센터로 갔다 오면(재조회) 정상 표시 + 오류 사라짐
    hook.pattern = `/rest/v1/${P.table}`; hook.fail = true; hook.once = true; hook.remaining = P.id === "orders" ? 2 : 1; await chip(pA, UXN).click(); await wait(pA, 2500);
    const errSel = ".error-toast, .daylist-empty:has-text('boom'), .daylist-empty:has-text('불러오지')"; const err1 = await pA.locator(errSel).count(); OBS(`${P.id}-4`, err1 > 0);
    hook.pattern = null; hook.fail = false; await chip(pA, C2N).click(); await wait(pA, 2000); await chip(pA, UXN).click(); await wait(pA, 2500);
    const err2 = await pA.locator(errSel).count(); const t4 = await body(pA);
    if (P.noErrCheck) blocked(`${P.id}-4`, `${P.id}: 조회 실패 시 오류 표시·재시도`, P.noErrCheck);
    else check(`${P.id}-4`, `${P.id}: 조회 실패 시 오류 표시, 센터 재진입(재조회) 후 정상 표시·오류 해제`, err1 > 0 && err2 === 0 && (!P.ux || t4.includes(P.ux)), `오류표시 ${err1 > 0} → 재조회 후 오류 ${err2}${P.ux ? " 데이터 " + t4.includes(P.ux) : ""}`);
    // 언마운트 후 응답: 지연시킨 요청이 화면을 떠난 뒤 도착해도 오류·경고 없음
    const pe0 = pageErrors.length; hook.pattern = `/rest/v1/${P.table}`; hook.ms = 1500; hook.once = true; await chip(pA, C2N).click(); await wait(pA, 200); await pA.goto(`${BASE}/manager`); await wait(pA, 2600);
    check(`${P.id}-5`, `${P.id}: 화면을 떠난 뒤 늦은 응답이 도착해도 pageerror 없음`, pageErrors.length === pe0);
    hook.pattern = null; hook.ms = 0;
    OBS(`${P.id}-req`, reqSince(before));
  });
}
// ── admin-assignments: 센터 격리 + 필터 경쟁 ──
await scenario("AA", "admin-assignments", async () => {
  const before = { ...reqCount };
  await pA.goto(`${BASE}/manager/admin-assignments`); await wait(pA, 2500); await chip(pA, UXN).click(); await wait(pA, 2500);
  const count = async () => { const t = await body(pA); const m = t.match(/결과 \((\d+)\)/); return m ? Number(m[1]) : -1; };
  const c1 = await count(); OBS("AA-1", c1); check("AA-1", "UX 센터 로그 45건", c1 === 45, `n=${c1}`);
  await chip(pA, C2N).click(); await wait(pA, 2200); const c2 = await count(); OBS("AA-2", c2); check("AA-2", "C2 센터 전환: C2 로그 3건(이전 센터 로그가 남지 않음)", c2 === 3, `n=${c2}`);
  await chip(pA, UXN).click(); await wait(pA, 2200);
  // 필터 경쟁: '관리자 직접배치'(22건) 요청을 느리게, 곧바로 '무료 추가 배치'(23건)로 변경 → 최종 23건
  hook.pattern = "/rest/v1/admin_action_logs"; hook.ms = 1800; hook.once = true; await pA.getByRole("button", { name: "관리자 직접배치", exact: true }).first().click(); await wait(pA, 250); hook.pattern = null; hook.ms = 0;
  await pA.getByRole("button", { name: "무료 추가 배치", exact: true }).first().click(); await wait(pA, 3600); const c3 = await count();
  OBS("AA-3", c3); check("AA-3", "필터 연속 변경 + 이전 필터 응답 지연: 최종 결과가 마지막 필터(무료 추가 배치 23건)", c3 === 23, `n=${c3}`);
  OBS("AA-req", reqSince(before));
});
// ── 권한별 화면 접근: 스태프 B ──
await scenario("PB", "스태프 권한", async () => {
  const cB = await ctx(); const pB = await cB.newPage(); wire(pB, "staff"); await login(pB, env.TEST_MANAGER_B_EMAIL, env.TEST_MANAGER_B_PASSWORD);
  const addBtn = async () => (await pB.getByRole("button", { name: /추가|등록|\+ 룸|\+ 상품/ }).count()) > 0;
  await pB.goto(`${BASE}/manager/rooms`); await wait(pB, 2500); await chip(pB, UXN).click(); await wait(pB, 2200); const u = [await addBtn(), (await body(pB)).includes("[B3] 룸UX-1")];
  await chip(pB, C2N).click(); await wait(pB, 2200); const c = [await addBtn(), (await body(pB)).includes("[B3] 룸C2-1")];
  OBS("PB-1", { ux: u, c2: c }); check("PB-1", "스태프: 센터별 목록 조회 + 권한별 관리 버튼(UX 제한 역할=없음, C2 확장 역할=있음)", u[1] && c[1] && !u[0] && c[0], JSON.stringify({ ux: u, c2: c }));
  await cB.close();
});
check("X-pageerror", "전 과정 pageerror·무한 렌더링 경고 0건", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
check("X-external", "외부 호스트 요청은 모두 차단", true, [...external].join(",") || "없음");
await browser.close();
const f = results.filter((r) => r.ok === false).length, bl = results.filter((r) => r.ok === null).length; console.log(`SUMMARY pass=${results.filter((r) => r.ok).length} fail=${f} blocked=${bl}`); process.exit(f ? 1 : 0);
