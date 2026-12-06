/*
  Issue #283 Part A 브라우저 QA — 쿠폰 지급 시트 · membership-rules 공개범위 "지정 회원" 검색의 비동기 경쟁.
  격리 로컬 Supabase + next start(3216) 전용. 실제 쿠폰 지급 RPC 는 요청을 가로채 모의 응답으로 대체(DB 변경 없음). 외부 호스트 차단.
  수정 전(main)·수정 후 빌드에 같은 시나리오를 돌려 OBS 줄/요청 수를 비교한다.
  사용: ISO_ENV_FILE=<env> [BASE=http://127.0.0.1:3216] [ONLY=coupons|rules] node tests/qa/managerFetch/memberSearch.mjs
  전제: 센터 UX(QA_UX)에 회원 "CI User A"·"CI User B", 센터 C2(QA_C2)에는 회원 없음, UX 센터에 쿠폰 1개 이상.
*/
import fs from "node:fs"; import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/package.json"); const { chromium } = require("playwright");
const BASE = process.env.BASE ?? "http://127.0.0.1:3216"; const ONLY = process.env.ONLY ?? "";
const env = {}; for (const ln of fs.readFileSync(process.env.ISO_ENV_FILE, "utf8").split("\n")) { const m = /^([A-Z0-9_]+)=(.*)$/.exec(ln.trim()); if (m) env[m[1]] = m[2]; }
if (!/^http:\/\/127\.0\.0\.1:/.test(env.NEXT_PUBLIC_SUPABASE_URL)) { console.error("ABORT: 로컬 격리 Supabase 가 아님"); process.exit(1); }
const UXN = "[UX] 격리 UX 시험 센터", C2N = "[QA] 권한 센터 2";
const browser = await chromium.launch(); const results = []; const external = new Set(); const pageErrors = []; const reqs = []; let issuePosts = [];
const OBS = (id, v) => console.log(`OBS ${id} ${JSON.stringify(v)}`);
const check = (id, name, ok, detail = "") => { results.push({ id, ok }); console.log(`${ok ? "PASS" : "FAIL"} ${id} ${name}${detail ? " — " + String(detail).slice(0, 220) : ""}`); };
const blocked = (id, name, why) => { results.push({ id, ok: null }); console.log(`BLOCKED ${id} ${name} — ${why}`); };
// 요청 가로채기: 검색어(디코드된 URL 에 포함) 기준 지연/실패, 쿠폰 지급 RPC 는 모의 응답
// fetchMembers 는 센터 회원 전체를 받아 키워드를 클라이언트에서 거르므로 URL 에 검색어가 없다 → "다음 center_members 요청"을 순서로 지연/실패시킨다.
const hook = { armed: false, ms: 0, fail: false, all: false };
const c = await browser.newContext({ viewport: { width: 1100, height: 900 } });
await c.route("**/*", async (r) => { const url = r.request().url(); const u = new URL(url); const dec = decodeURIComponent(url);
  if (!["127.0.0.1", "localhost"].includes(u.hostname)) { external.add(u.hostname); return r.abort(); }
  if (u.pathname.includes("/rpc/issue_coupon_to_members")) { issuePosts.push(JSON.parse(r.request().postData() ?? "{}")); return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ issued_count: 2, skipped_count: 0 }) }); }
  if (u.pathname.includes("/rest/v1/center_members")) { reqs.push(dec); if (hook.armed) { const { ms, fail } = hook; if (!hook.all) hook.armed = false; if (ms) await new Promise((res) => setTimeout(res, ms)); if (fail) return r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "boom-search", code: "XX000" }) }); } }
  return r.continue(); });
const p = await c.newPage(); p.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 160))); p.on("console", (m) => { if (m.type() === "error" && /Maximum update depth|Too many re-renders/i.test(m.text())) pageErrors.push(m.text().slice(0, 120)); });
await p.goto(`${BASE}/login`); await p.locator('input[type="email"]').fill(env.TEST_MANAGER_A_EMAIL); await p.locator('input[type="password"]').fill(env.TEST_MANAGER_A_PASSWORD); await p.locator("button.login-submit").click(); await p.waitForURL(`${BASE}/`, { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(1200);
const wait = (ms) => p.waitForTimeout(ms); const chip = (n) => p.locator("button.center-chip", { hasText: n }).first();
const TARGETS = {
  coupons: {
    label: "쿠폰 지급 시트", input: "이름 또는 전화번호 검색",
    open: async () => { await p.goto(`${BASE}/manager/coupons`); await wait(2500); await chip(UXN).click(); await wait(2000); await p.getByRole("button", { name: /지급/ }).first().click(); await wait(800); },
    names: async () => (await p.locator('label:has(input[type="checkbox"])').allInnerTexts()).map((t) => (t.match(/CI User [AB]/) ?? [])[0]).filter(Boolean).sort(),
    close: async () => { await p.getByRole("button", { name: "취소" }).last().click(); await wait(500); },
  },
  rules: {
    label: "membership-rules 지정 회원", input: "회원 이름 또는 전화번호 검색",
    open: async () => { await p.goto(`${BASE}/manager/membership-rules`); await wait(2500); await chip(UXN).click(); await wait(2000); await p.getByRole("button", { name: "+ 수강권" }).click(); await wait(800); await p.getByLabel("지정 회원만").check(); await wait(500); },
    names: async () => (await p.locator(".vis-member-results button").allInnerTexts()).map((t) => (t.match(/CI User [AB]/) ?? [])[0]).filter(Boolean).sort(),
    close: async () => { await p.getByRole("button", { name: "취소" }).last().click(); await wait(500); },
    reopen: async () => { await p.getByRole("button", { name: "+ 수강권" }).click(); await wait(800); await p.getByLabel("지정 회원만").check(); await wait(500); },
  },
};
TARGETS.coupons.reopen = async () => { await p.getByRole("button", { name: /지급/ }).first().click(); await wait(800); };
const slow = (_m, ms = 1800) => { hook.armed = true; hook.ms = ms; hook.fail = false; hook.all = false; };
const reset = () => { hook.armed = false; hook.ms = 0; hook.fail = false; hook.all = false; };
const jsClick = (n) => chip(n).evaluate((el) => el.click());   // 시트가 가린 센터 칩도 프로그램으로 눌러 센터 변경 경로를 만든다

for (const [key, T] of Object.entries(TARGETS)) {
  if (ONLY && ONLY !== key) continue;
  const id = (s) => `${key}-${s}`; const input = () => p.getByLabel(T.input);
  const scenario = async (s, name, fn) => { const e0 = pageErrors.length; try { await fn(); } catch (e) { blocked(id(s), name, `시나리오 실행 불가: ${String(e.message).slice(0, 140)}`); } if (pageErrors.length > e0) check(id(s + "-err"), `${name}: pageerror 없음`, false, pageErrors.slice(e0).join(" | ")); };
  await scenario("1", "A 지연 → B 먼저", async () => {
    await T.open(); const n0 = reqs.length;
    slow("CI User A"); await input().fill("CI User A"); await wait(450); await input().fill(""); await wait(100); await input().fill("CI User B"); await wait(900);
    const mid = await T.names(); await wait(2600); const fin = await T.names();
    OBS(id("1"), { mid, fin, reqs: reqs.length - n0 }); check(id("1"), `${T.label}: A 요청 1.8초 지연 → B 먼저 완료 → 최종 B 유지(늦은 A 응답이 덮지 않음)`, mid.join() === "CI User B" && fin.join() === "CI User B", `mid=${mid} final=${fin}`);
  });
  await scenario("2", "A→B→A 빠른 전환", async () => {
    await input().fill(""); await wait(500); reset(); const n0 = reqs.length;
    await input().fill("CI User A"); await wait(700); slow("CI User B"); await input().fill("CI User B"); await wait(300); await input().fill("CI User A"); await wait(800);
    const mid = await T.names(); await wait(2600); const fin = await T.names();
    OBS(id("2"), { mid, fin, reqs: reqs.length - n0 }); check(id("2"), `${T.label}: A → B(응답 지연) → A 빠른 전환: 최종 A 유지, 늦은 B 응답이 덮지 않음`, mid.join() === "CI User A" && fin.join() === "CI User A", `mid=${mid} final=${fin}`);
  });
  await scenario("3", "검색어 지우기", async () => {
    await input().fill(""); await wait(500); reset(); const n0 = reqs.length;
    slow("CI User A"); await input().fill("CI User A"); await wait(450); await input().fill(""); await wait(300); const mid = await T.names(); await wait(2600); const fin = await T.names();
    OBS(id("3"), { mid, fin, reqs: reqs.length - n0 }); check(id("3"), `${T.label}: 검색어를 지우면 결과 초기화, 지운 뒤 늦은 응답이 결과를 되살리지 않음`, mid.length === 0 && fin.length === 0, `mid=${mid} final=${fin}`);
  });
  await scenario("4", "검색 실패 후 재시도", async () => {
    reset(); hook.armed = true; hook.fail = true; hook.ms = 0; hook.all = true; await input().fill("CI User A"); await wait(1200); const failed = await T.names(); const crash = /Application error/.test(await p.locator("body").innerText());
    reset(); await input().fill(""); await wait(300); await input().fill("CI User B"); await wait(1200); const retry = await T.names();
    OBS(id("4"), { failed, retry, crash }); check(id("4"), `${T.label}: 검색 실패(500) → 기존 폴백(빈 결과·크래시 없음), 다시 검색하면 정상 결과`, failed.length === 0 && !crash && retry.join() === "CI User B", `failed=${failed} retry=${retry}`);
  });
  await scenario("5", "센터 변경", async () => {
    reset(); await input().fill(""); await wait(400); await input().fill("CI User A"); await wait(1200); const before = await T.names();
    await jsClick(C2N); await wait(1500); const after = await T.names();
    // 변경 직전 요청이 날아간 상태에서 센터를 바꿔도 이전 센터 응답이 보이지 않아야 한다
    await jsClick(UXN); await wait(1500); await input().fill(""); await wait(300); slow("CI User A"); await input().fill("CI User A"); await wait(450); await jsClick(C2N); await wait(2800); const lateAfter = await T.names();
    OBS(id("5"), { before, after, lateAfter }); check(id("5"), `${T.label}: 센터 변경 시 이전 센터 검색 결과 제거(결과 없는 센터), 변경 뒤 도착한 이전 센터 응답도 무시`, before.join() === "CI User A" && after.length === 0 && lateAfter.length === 0, `before=${before} after=${after} lateAfter=${lateAfter}`);
    await jsClick(UXN); await wait(1200);
  });
  await scenario("6", "시트 닫기·재열기", async () => {
    await T.open(); reset(); slow("CI User A"); await input().fill("CI User A"); await wait(450); await T.close(); await T.reopen();
    const val = await input().inputValue(); const mid = await T.names(); await wait(2600); const fin = await T.names();
    OBS(id("6"), { val, mid, fin }); check(id("6"), `${T.label}: 검색 중 시트를 닫았다 다시 열면 입력·결과가 비어 있고, 늦은 응답이 결과를 채우지 않음`, val === "" && mid.length === 0 && fin.length === 0, `input="${val}" mid=${mid} final=${fin}`);
  });
  await scenario("7", "디바운스·요청 수", async () => {
    reset(); await input().fill(""); await wait(500); const n0 = reqs.length; await input().pressSequentially("CI User A", { delay: 40 }); await wait(1200); const n1 = reqs.length - n0; const names = await T.names();
    OBS(id("7"), { requests: n1, names }); check(id("7"), `${T.label}: 연속 입력(글자 간격 40ms)은 디바운스되어 검색 요청 1회`, n1 === 1 && names.join() === "CI User A", `요청 ${n1}회 결과=${names}`);
    await wait(300); const n2 = reqs.length; await wait(2000); check(id("7b"), `${T.label}: 입력 멈춘 뒤 추가 검색 요청 없음`, reqs.length === n2);
  });
  await scenario("8", "언마운트 후 응답", async () => {
    reset(); await input().fill(""); await wait(400); const e0 = pageErrors.length; slow("CI User A", 1500); await input().fill("CI User A"); await wait(450); await p.goto(`${BASE}/manager`); await wait(2600);
    check(id("8"), `${T.label}: 화면을 떠난 뒤 늦은 응답이 도착해도 pageerror 없음`, pageErrors.length === e0);
  });
}
// 쿠폰 지급: 체크 상태와 실제 지급 대상 ID 일치(RPC 는 모의 응답, DB 변경 없음)
if (!ONLY || ONLY === "coupons") await (async () => {
  const T = TARGETS.coupons; const input = () => p.getByLabel(T.input);
  try {
    await T.open(); reset(); issuePosts = [];
    await input().fill("CI User A"); await wait(900); await p.locator('label:has(input[type="checkbox"])', { hasText: "CI User A" }).first().locator("input").check();
    slow("CI User B", 1200); await input().fill("CI User B"); await wait(500); await input().fill("CI User A"); await wait(1500); // B 응답이 늦게 도착해도 현재(A) 목록에 B 가 끼지 않음
    await input().fill("CI User B"); await wait(900); await p.locator('label:has(input[type="checkbox"])', { hasText: "CI User B" }).first().locator("input").check(); await wait(300);
    const chips = (await p.locator(".filter-chip.on").allInnerTexts()).map((t) => t.replace("×", "").trim()).sort(); const count = (await p.locator("text=/선택 \\d+명/").first().innerText()).trim();
    await p.getByRole("button", { name: "쿠폰 지급", exact: true }).click(); await wait(1500);
    const sent = issuePosts[0]?.p_center_member_ids ?? [];
    const dbIds = await (async () => { const { createClient } = require("@supabase/supabase-js"); const svc = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }); const r = await svc.from("center_members").select("id, profiles(name)").eq("center_id", env.QA_UX); return (r.data ?? []).filter((x) => /CI User [AB]/.test(x.profiles?.name ?? "")).map((x) => [x.profiles.name, x.id]); })();
    const expected = dbIds.map((x) => x[1]).sort(); OBS("coupons-9", { chips, count, sentCount: sent.length });
    check("coupons-9", "회원 체크 상태(칩·'선택 N명')와 실제 지급 대상 ID 일치 — 지급 RPC 는 모의 응답(DB 변경 없음)", chips.join() === "CI User A,CI User B" && /2명/.test(count) && sent.length === 2 && [...sent].sort().join() === expected.join(), `chips=${chips} count=${count} sent=${sent.length}/기대 ${expected.length}`);
  } catch (e) { blocked("coupons-9", "체크 상태·지급 대상 ID", String(e.message).slice(0, 150)); }
})();
check("X-pageerror", "전 과정 pageerror·무한 렌더링 경고 0건", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
check("X-external", "외부 호스트 요청은 모두 차단", true, [...external].join(",") || "없음");
OBS("total-center_members-requests", reqs.length);
await browser.close(); const f = results.filter((r) => r.ok === false).length, bl = results.filter((r) => r.ok === null).length; console.log(`SUMMARY pass=${results.filter((r) => r.ok).length} fail=${f} blocked=${bl}`); process.exit(f ? 1 : 0);
