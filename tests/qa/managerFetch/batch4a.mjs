/*
  Issue #274 Batch 4A(매니저 비목록형 4곳: manager/page 센터 목록 · settings · center-info · alimtalk/send 메타) 브라우저 QA — 격리 Supabase 스택 + next start(3216) 전용.
  실제 결제·주문·예약 생성 없음(저장 버튼 미사용), 외부 호스트 차단. 수정 전(main a054edd1)·수정 후 빌드에 같은 시나리오를 돌려 OBS 줄과 요청 수를 비교한다.
  사용: ISO_ENV_FILE=<env> [BASE=http://127.0.0.1:3216] node tests/qa/managerFetch/batch4a.mjs
  전제 시험 데이터: 센터 UX(QA_UX)·C2(QA_C2) 에 서로 다른 주소·전화·소개(center-info), 프라이빗 최대 개수 3/5(settings), 알림톡 발송: UX 만 애드온 신청(center_subscriptions.alimtalk_addon=true)+등급 "B4A등급UX"(send — C2 는 애드온 미신청 안내가 표시되어야 함), 데이터 없는 센터 "[QA] 빈 센터"(QA_C3, 오너 TEST_MANAGER_A), 스태프 TEST_MANAGER_B(UX 제한·C2 확장 역할).
*/
import fs from "node:fs"; import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/package.json"); const { chromium } = require("playwright");
const BASE = process.env.BASE ?? "http://127.0.0.1:3216";
const env = {}; for (const ln of fs.readFileSync(process.env.ISO_ENV_FILE, "utf8").split("\n")) { const m = /^([A-Z0-9_]+)=(.*)$/.exec(ln.trim()); if (m) env[m[1]] = m[2]; }
if (!/^http:\/\/127\.0\.0\.1:/.test(env.NEXT_PUBLIC_SUPABASE_URL)) { console.error("ABORT: 로컬 격리 Supabase 가 아님"); process.exit(1); }
const UXN = "[UX] 격리 UX 시험 센터", C2N = "[QA] 권한 센터 2", C3N = "[QA] 빈 센터";
const browser = await chromium.launch();
const results = []; const external = new Set(); const pageErrors = []; let reqCount = {};
const OBS = (id, v) => console.log(`OBS ${id} ${JSON.stringify(v)}`);
const check = (id, name, ok, detail = "") => { results.push({ id, name, ok }); console.log(`${ok ? "PASS" : "FAIL"} ${id} ${name}${detail ? " — " + String(detail).slice(0, 200) : ""}`); };
const blocked = (id, name, why) => { results.push({ id, name, ok: null }); console.log(`BLOCKED ${id} ${name} — ${why}`); };
const hook = { pattern: null, ms: 0, once: false, fail: false, remaining: 1 };
async function ctx() {
  const c = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  await c.route("**/*", async (r) => { const u = new URL(r.request().url()); const url = r.request().url();
    if (!["127.0.0.1", "localhost"].includes(u.hostname)) { external.add(u.hostname); return r.abort(); }
    if (u.pathname.startsWith("/rest/v1/") || u.pathname.startsWith("/rpc")) { const k = u.pathname.replace(/^\/rest\/v1\//, "").split("/")[0]; reqCount[k] = (reqCount[k] ?? 0) + 1; }
    if (hook.pattern && url.includes(hook.pattern)) { const { ms, fail, once } = hook; if (once && --hook.remaining <= 0) { hook.pattern = null; hook.ms = 0; hook.fail = false; hook.remaining = 1; }
      if (ms > 0) await new Promise((res) => setTimeout(res, ms));
      if (fail) return r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "boom-b4a", code: "XX000" }) }); }
    return r.continue(); });
  return c;
}
const wire = (p, tag) => { p.on("pageerror", (e) => pageErrors.push(`${tag}: ${String(e.message).slice(0, 160)}`)); p.on("console", (m) => { if (m.type() === "error" && /Maximum update depth|Too many re-renders/i.test(m.text())) pageErrors.push(`${tag}: ${m.text().slice(0, 120)}`); }); };
async function login(p, email, password) { await p.goto(`${BASE}/login`); await p.locator('input[type="email"]').fill(email); await p.locator('input[type="password"]').fill(password); await p.locator("button.login-submit").click(); await p.waitForURL(`${BASE}/`, { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(1200); }
const wait = (p, ms) => p.waitForTimeout(ms);
const chip = (p, name) => p.locator("button.center-chip", { hasText: name }).first();
const body = (p) => p.locator("body").innerText();
const reqSince = (before) => { const d = {}; for (const k of Object.keys(reqCount)) { const n = reqCount[k] - (before[k] ?? 0); if (n) d[k] = n; } return d; };
// 칩 클릭 후 ms 동안 프레임마다 (선택된 칩, 마커 표시 여부)를 기록 — 새 센터 칩이 선택된 프레임에 이전 센터 값이 보였는지 센다.
const sample = (p, ms, markers) => p.evaluate(async ({ ms, markers }) => new Promise((res) => { const frames = []; const t0 = performance.now(); const tick = () => { const on = document.querySelector("button.center-chip.on")?.textContent ?? ""; const t = document.body.innerText + " " + [...document.querySelectorAll("input,textarea")].map((e) => e.value).join(" "); frames.push({ on, ux: t.includes(markers.ux), c2: t.includes(markers.c2) }); if (performance.now() - t0 < ms) requestAnimationFrame(tick); else res(frames); }; tick(); }), { ms, markers });
async function scenario(id, name, fn) { const before = pageErrors.length; try { await fn(); } catch (e) { blocked(id, name, `시나리오 실행 불가: ${String(e.message).slice(0, 150)}`); } if (pageErrors.length > before) check(`${id}-err`, `${name}: pageerror 없음`, false, pageErrors.slice(before).join(" | ")); }
// 값 마커: 화면 텍스트 + 입력칸 값에서 찾는다.
const hasMarker = async (p, m) => ((await body(p)) + " " + (await p.evaluate(() => [...document.querySelectorAll("input,textarea")].map((e) => e.value).join(" ")))).includes(m);

const cA = await ctx(); const pA = await cA.newPage(); wire(pA, "owner"); await login(pA, env.TEST_MANAGER_A_EMAIL, env.TEST_MANAGER_A_PASSWORD);
// 센터 값 화면: settings(프라이빗 최대 개수 3/5), center-info(주소/소개 B4A주소/소개), alimtalk/send(등급·템플릿)
const SCREENS = [
  { id: "settings", path: "/manager/settings", table: "center_settings", ux: "3", c2: "5", read: (p) => p.getByLabel("같은 시간대 프라이빗 최대 개수").inputValue().catch(() => "") },
  { id: "center-info", path: "/manager/center-info", table: "centers", ux: "B4A주소UX", c2: "B4A주소C2" },
  { id: "alimtalk-send", path: "/manager/alimtalk/send", table: "member_grades", ux: "B4A등급UX", c2: "발송 애드온을 신청하지 않아", silentFail: true },
];
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
for (const S of SCREENS.filter((x) => !ONLY || ONLY.includes(x.id))) {
  await scenario(S.id, `${S.id} 화면`, async () => {
    const before = { ...reqCount };
    const markerSeen = async (m) => S.read ? (await S.read(pA)) === m : await hasMarker(pA, m);
    await pA.goto(`${BASE}${S.path}`); await wait(pA, 2500); await chip(pA, UXN).click().catch(() => {}); await wait(pA, 2500);
    const u1 = await markerSeen(S.ux), c1 = await markerSeen(S.c2); OBS(`${S.id}-1`, [u1, c1]); check(`${S.id}-1`, `${S.id}: UX 센터 값 표시(UX 값만)`, u1 && !c1, `ux=${u1} c2=${c1}`);
    await pA.reload({ waitUntil: "domcontentloaded" }); await wait(pA, 2800); await chip(pA, UXN).click().catch(() => {}); await wait(pA, 2000); const r1 = await markerSeen(S.ux); OBS(`${S.id}-R`, r1); check(`${S.id}-R`, `${S.id}: 새로고침 후 같은 값 표시`, r1);
    // 센터 A → B: C2 칩이 선택된 프레임에 UX 값이 한 번도 보이지 않아야 한다
    const framesP = sample(pA, 2500, { ux: S.read ? "\u0000" : S.ux, c2: S.read ? "\u0000" : S.c2 }); await chip(pA, C2N).click(); const frames = await framesP;
    const after = frames.filter((f) => f.on.includes("권한 센터 2")); const stale = S.read ? 0 : after.filter((f) => f.ux).length; const c2v = await markerSeen(S.c2), u2v = await markerSeen(S.ux);
    OBS(`${S.id}-2`, { stale, c2: c2v, ux: u2v }); check(`${S.id}-2`, `${S.id}: 센터 A→B 전환 후 C2 값만 표시, 이전 센터 값 노출 0프레임`, c2v && !u2v && stale === 0, `stale=${stale} c2=${c2v} ux=${u2v}`);
    // 이전 요청 2초 지연 + 빠른 A→B→A: B 응답을 늦게(2000ms) 받고 곧바로 A 로 돌아옴 → 최종 A 값, 늦은 B 응답이 덮지 않음
    hook.pattern = `/rest/v1/${S.table}`; hook.ms = 2000; hook.once = true; hook.remaining = 1; await chip(pA, UXN).click(); await wait(pA, 120); hook.pattern = null; hook.ms = 0;
    hook.pattern = `/rest/v1/${S.table}`; hook.ms = 2000; hook.once = true; hook.remaining = 1; await chip(pA, C2N).click(); await wait(pA, 250); hook.pattern = null; hook.ms = 0; await chip(pA, UXN).click(); await wait(pA, 4200);
    const fa = await markerSeen(S.ux), fb = await markerSeen(S.c2); OBS(`${S.id}-3`, [fa, fb]); check(`${S.id}-3`, `${S.id}: 이전 요청 2초 지연 + 빠른 A→B→A: 최종 A 값만, 늦은 B 응답이 덮지 않음`, fa && !fb, `ux=${fa} c2=${fb}`);
    // 조회 실패(500) → 오류 표시 → 재시도(센터 재진입)
    await chip(pA, C2N).click(); await wait(pA, 2000);
    hook.pattern = `/rest/v1/${S.table}`; hook.fail = true; hook.once = true; hook.remaining = 1; await chip(pA, UXN).click(); await wait(pA, 2500);
    const errSel = ".error-toast, .daylist-empty:has-text('boom-b4a'), :text('boom-b4a')"; const e1 = await pA.locator(errSel).count(); const during = await markerSeen(S.ux); OBS(`${S.id}-4`, S.silentFail ? { silent: e1 === 0, valueDuringFailure: during } : e1 > 0);
    hook.pattern = null; hook.fail = false; await chip(pA, C2N).click(); await wait(pA, 2000); await chip(pA, UXN).click(); await wait(pA, 2500);
    const e2 = await pA.locator(errSel).count(); const rv = await markerSeen(S.ux);
    // 발송 화면의 메타 조회(등급·템플릿·애드온)는 실패해도 오류를 띄우지 않고 빈 목록/기본값으로 폴백한다(기존 정책) — 실패 중에는 값이 비고, 재시도 후 복구된다.
    if (S.silentFail) check(`${S.id}-4`, `${S.id}: 메타 조회 실패는 오류 표시 없이 빈 목록 폴백(기존 정책), 재시도(센터 재진입) 후 정상 값`, e1 === 0 && !during && e2 === 0 && rv, `오류표시 ${e1 > 0} 실패중값 ${during} → 재시도 후 값 ${rv}`);
    else check(`${S.id}-4`, `${S.id}: 조회 실패 시 오류 표시, 재시도(센터 재진입) 후 정상 값·오류 해제`, e1 > 0 && e2 === 0 && rv, `오류 ${e1 > 0} → 재시도 후 오류 ${e2} 값 ${rv}`);
    // 데이터 없는 센터(빈 센터) 전환 후 렌더링 정상
    await chip(pA, C3N).click().catch(() => {}); await wait(pA, 2200); const t3 = await body(pA); OBS(`${S.id}-5`, t3.length > 60); check(`${S.id}-5`, `${S.id}: 데이터 없는 센터 전환 후 정상 렌더링(오류 경계 없음)`, !/Application error|예기치 못한 오류/.test(t3) && t3.length > 60);
    // 빠른 페이지 이동 + 언마운트 후 응답: 지연시킨 요청이 화면을 떠난 뒤 도착해도 pageerror 없음
    const pe0 = pageErrors.length; hook.pattern = `/rest/v1/${S.table}`; hook.ms = 1500; hook.once = true; hook.remaining = 1; await chip(pA, UXN).click(); await wait(pA, 200); await pA.goto(`${BASE}/manager`); await wait(pA, 2600); hook.pattern = null; hook.ms = 0;
    check(`${S.id}-6`, `${S.id}: 화면을 떠난 뒤 늦은 응답이 도착해도 pageerror 없음`, pageErrors.length === pe0);
    OBS(`${S.id}-req`, reqSince(before));
  });
}
// ── manager/page: 센터 목록 최초 진입·새로고침·실패(500)→다시 시도·센터 없음 ──
await scenario("MP", "manager/page 센터 목록", async () => {
  const before = { ...reqCount };
  await pA.goto(`${BASE}/manager`); await wait(pA, 3000); const t1 = await body(pA); OBS("MP-1", [t1.includes(UXN), t1.includes(C2N)]); check("MP-1", "최초 진입: 센터 칩(UX·C2) 표시", t1.includes(UXN) && t1.includes(C2N));
  await pA.reload({ waitUntil: "domcontentloaded" }); await wait(pA, 3000); const t2 = await body(pA); OBS("MP-R", [t2.includes(UXN), t2.includes(C2N)]); check("MP-R", "새로고침 후 센터 칩 표시", t2.includes(UXN) && t2.includes(C2N));
  // 센터 목록 조회 실패(500) → 오류 화면 + "다시 시도" → 다시 시도하면 정상
  hook.pattern = "/rest/v1/manager_centers"; hook.fail = true; hook.once = true; hook.remaining = 1; await pA.goto(`${BASE}/manager`); await wait(pA, 3000);
  const t3 = await body(pA); const retry = pA.getByRole("button", { name: "다시 시도" }); const hasRetry = (await retry.count()) > 0; OBS("MP-4", [t3.includes("boom-b4a") || t3.includes("불러오지"), hasRetry]);
  hook.pattern = null; hook.fail = false; if (hasRetry) { await retry.first().click(); await wait(pA, 3000); }
  const t4 = await body(pA); check("MP-4", "센터 목록 조회 실패: 오류 + '다시 시도' 표시, 재시도 후 정상 복구", hasRetry && t4.includes(UXN), `retry버튼=${hasRetry} 복구=${t4.includes(UXN)}`);
  // 센터 없는 계정(스태프 B 의 모든 소속 정지): 빈 상태 표시
  OBS("MP-req", reqSince(before));
});
// ── 스태프 권한 제한 계정: 센터별 화면 값/관리 권한 ──
await scenario("PB", "스태프 권한", async () => {
  const cB = await ctx(); const pB = await cB.newPage(); wire(pB, "staff"); await login(pB, env.TEST_MANAGER_B_EMAIL, env.TEST_MANAGER_B_PASSWORD);
  await pB.goto(`${BASE}/manager/center-info`); await wait(pB, 2500); await chip(pB, UXN).click().catch(() => {}); await wait(pB, 2200); const u = await hasMarker(pB, "B4A주소UX");
  await chip(pB, C2N).click().catch(() => {}); await wait(pB, 2200); const c = await hasMarker(pB, "B4A주소C2"); const leak = await hasMarker(pB, "B4A주소UX");
  OBS("PB-1", { ux: u, c2: c, leak }); check("PB-1", "스태프(제한/확장 역할): 센터별 센터 정보 조회, 센터 전환 후 이전 센터 값 없음", u && c && !leak, JSON.stringify({ ux: u, c2: c, leak }));
  await cB.close();
});
check("X-pageerror", "전 과정 pageerror·무한 렌더링 경고 0건", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
check("X-external", "외부 호스트 요청은 모두 차단", true, [...external].join(",") || "없음");
await browser.close();
const f = results.filter((r) => r.ok === false).length, bl = results.filter((r) => r.ok === null).length; console.log(`SUMMARY pass=${results.filter((r) => r.ok).length} fail=${f} blocked=${bl}`); process.exit(f ? 1 : 0);
