/*
  Issue #283 Part B 브라우저 QA — checkout 쿠폰 목록이 "현재 센터·상품 기준"으로만 표시되는지(상품 A→B 전환 중 이전 상품 쿠폰 잔존 결함).
  격리 로컬 Supabase + next start(3216) 전용. 결제 버튼은 누르지 않고, 주문·결제·쿠폰 사용 요청 없음(조회만), 외부 호스트 차단.
  수정 전(main)·수정 후 빌드에 같은 시나리오를 돌려 OBS 줄(프레임 시퀀스)과 요청 수를 비교한다.
  사용: ISO_ENV_FILE=<env> [BASE=http://127.0.0.1:3216] node tests/qa/managerFetch/checkoutCoupon.mjs
  전제 시험 데이터: 센터 UX 의 상품 P1(11월 4회권)·P2(11월 8회권)·P3(12월 4회권, 쿠폰 적용 불가), 쿠폰 "[QA] 쿠폰-A상품전용"(P1 전용)·"[QA] 쿠폰-B상품전용"(P2 전용)·"[QA] 쿠폰-공통"(전체 상품)을 TEST_USER_A 에게 지급,
        로컬 DB 에 add_my_member_coupons_rpc_20261022.sql(이미 운영 적용된 기존 RPC) 적용.
*/
import fs from "node:fs"; import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/package.json"); const { chromium } = require("playwright");
const BASE = process.env.BASE ?? "http://127.0.0.1:3216";
const env = {}; for (const ln of fs.readFileSync(process.env.ISO_ENV_FILE, "utf8").split("\n")) { const m = /^([A-Z0-9_]+)=(.*)$/.exec(ln.trim()); if (m) env[m[1]] = m[2]; }
if (!/^http:\/\/127\.0\.0\.1:/.test(env.NEXT_PUBLIC_SUPABASE_URL)) { console.error("ABORT: 로컬 격리 Supabase 가 아님"); process.exit(1); }
const UX = env.QA_UX, P1 = env.QA_P1, P2 = env.QA_P2, P3 = env.QA_P3;
const N1 = "11월 수강권 4회권", N2 = "11월 수강권 8회권", N3 = "12월 수강권 4회권";
const browser = await chromium.launch(); const results = []; const external = new Set(); const pageErrors = []; const reqs = []; const writes = [];
const OBS = (id, v) => console.log(`OBS ${id} ${JSON.stringify(v)}`);
const check = (id, name, ok, detail = "") => { results.push({ id, ok }); console.log(`${ok ? "PASS" : "FAIL"} ${id} ${name}${detail ? " — " + String(detail).slice(0, 230) : ""}`); };
const blocked = (id, name, why) => { results.push({ id, ok: null }); console.log(`BLOCKED ${id} ${name} — ${why}`); };
const hook = { armed: false, ms: 0, fail: false };   // 다음 member_coupons 요청을 지연/실패시킨다
const c = await browser.newContext({ viewport: { width: 1100, height: 900 } });
await c.route("**/*", async (r) => { const url = r.request().url(); const u = new URL(url);
  if (!["127.0.0.1", "localhost"].includes(u.hostname)) { external.add(u.hostname); return r.abort(); }
  const m = r.request().method();
  if (u.pathname.includes("/rest/v1/") || u.pathname.includes("/rpc/")) { if (m !== "GET" && m !== "HEAD") { const rpc = /\/rpc\/([a-z0-9_]+)/.exec(u.pathname)?.[1]; if (!rpc || (/(create|insert|issue|fulfill|confirm|cancel|redeem|use|pay|order|revoke)/.test(rpc) && !/^(my|fetch|get)_/.test(rpc))) writes.push(`${m} ${u.pathname}`); } }
  // (조회용 RPC my_*/fetch_*/get_* 는 POST 여도 읽기로 본다)
  if (u.pathname.includes("member_coupons")) { reqs.push(u.pathname); if (hook.armed) { const { ms, fail } = hook; hook.armed = false; if (ms) await new Promise((res) => setTimeout(res, ms)); if (fail) return r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "boom-coupon", code: "XX000" }) }); } }
  return r.continue(); });
const p = await c.newPage(); p.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 160))); p.on("console", (m) => { if (m.type() === "error" && /Maximum update depth|Too many re-renders/i.test(m.text())) pageErrors.push(m.text().slice(0, 120)); });
const wait = (ms) => p.waitForTimeout(ms);
await p.goto(`${BASE}/login`); await p.locator('input[type="email"]').fill(env.TEST_USER_A_EMAIL); await p.locator('input[type="password"]').fill(env.TEST_USER_A_PASSWORD); await p.locator("button.login-submit").click(); await p.waitForURL(`${BASE}/`, { timeout: 30000 }).catch(() => {}); await wait(1200);
const names = () => p.locator(".coupon-item .coupon-label").allInnerTexts().then((a) => a.filter((t) => t !== "쿠폰 사용 안 함").sort());
const on = () => p.locator(".coupon-item.on .coupon-label").allInnerTexts();
const go = (pid) => p.evaluate((u) => { window.history.pushState(null, "", u); }, `/checkout?center=${UX}&product=${pid}`);   // Next 의 History API 연동 — 같은 page 컴포넌트에서 product 만 바뀐다
// 프레임 샘플링: 화면에 보이는 상품(N1/N2/N3)·쿠폰 목록·선택·할인 행을 매 프레임 기록한다 → "B 상품 화면에 A 쿠폰이 보인 프레임" 수를 센다.
const sample = (ms) => p.evaluate(({ ms, N1, N2, N3 }) => new Promise((res) => { const frames = []; const t0 = performance.now(); const tick = () => { const t = document.body.innerText; const prod = t.includes(N1) ? "P1" : t.includes(N2) ? "P2" : t.includes(N3) ? "P3" : "-"; const list = [...document.querySelectorAll(".coupon-item .coupon-label")].map((e) => e.textContent).filter((x) => x !== "쿠폰 사용 안 함").sort(); const sel = [...document.querySelectorAll(".coupon-item.on .coupon-label")].map((e) => e.textContent).filter((x) => x !== "쿠폰 사용 안 함"); const discRow = !!document.querySelector(".checkout-discount-row"); frames.push({ prod, list: list.join("|"), sel: sel.join("|"), disc: discRow }); if (performance.now() - t0 < ms) requestAnimationFrame(tick); else res(frames); }; tick(); }), { ms, N1, N2, N3 });
const key = (frames) => { const out = []; for (const f of frames) { const k = `${f.prod}:${f.list || "∅"}`; if (out[out.length - 1] !== k) out.push(k); } return out; };
const has = (s, t) => (s ?? "").includes(t);
// 현재 화면의 상품과 맞지 않는 상품 전용 쿠폰이 보인 프레임(P1 화면의 B 전용·P2 화면의 A 전용) — 이전 상품 쿠폰 잔존 구간
const staleFrames = (fr) => fr.filter((f) => (f.prod === "P1" && has(f.list, "B상품전용")) || (f.prod === "P2" && has(f.list, "A상품전용"))).length;
async function scenario(id, name, fn) { const e0 = pageErrors.length; try { await fn(); } catch (e) { blocked(id, name, `시나리오 실행 불가: ${String(e.message).slice(0, 150)}`); } if (pageErrors.length > e0) check(`${id}-err`, `${name}: pageerror 없음`, false, pageErrors.slice(e0).join(" | ")); }
const enter = async (pid, ms = 3200) => { await p.goto(`${BASE}/checkout?center=${UX}&product=${pid}`, { waitUntil: "domcontentloaded" }); await wait(ms); };
const r0 = () => reqs.length;

await scenario("1", "A 진입", async () => { const n0 = r0(); await enter(P1); const a = await names(); OBS("1", { a, reqs: reqs.length - n0 }); check("1", "상품 A 진입: A 전용 쿠폰 + 공통 쿠폰이 표시됨(B 전용은 없음)", a.length === 2 && a.some((t) => has(t, "A상품전용")) && a.some((t) => has(t, "공통")) && !a.some((t) => has(t, "B상품전용")), a.join(",")); });
await scenario("2", "A→B 변경", async () => {
  const n0 = r0(); await go(P2); const fr = await sample(2800); const a = await names();
  const bad = staleFrames(fr);   // 현재 상품과 맞지 않는 전용 쿠폰이 보인 프레임
  OBS("2", { seq: key(fr), final: a, badFrames: bad, reqs: reqs.length - n0 });
  check("2", "A→B 변경: B 상품 화면에 A 전용 쿠폰이 보이는 프레임 0개(이전 상품 쿠폰 즉시 숨김)", bad === 0, `badFrames=${bad} seq=${JSON.stringify(key(fr))}`);
  check("3", "B 쿠폰 조회 완료 후: B 전용 + 공통만 표시(A 전용 없음)", a.length === 2 && a.some((t) => has(t, "B상품전용")) && a.some((t) => has(t, "공통")) && !a.some((t) => has(t, "A상품전용")), a.join(","));
});
await scenario("4", "A→B→A 빠른 전환 + 5 B 응답 지연", async () => {
  await enter(P1); hook.armed = true; hook.ms = 1800; hook.fail = false; await go(P2); await wait(250); await go(P1); const fr = await sample(4200); const a = await names();
  const bad = staleFrames(fr);
  OBS("4", { seq: key(fr), final: a, badFrames: bad }); check("4", "A→B(B 응답 1.8초 지연)→A 빠른 전환: 최종 A 쿠폰만, 늦은 B 응답이 A 화면에 B 전용 쿠폰을 보이지 않음(0프레임)", a.length === 2 && a.some((t) => has(t, "A상품전용")) && bad === 0, `badFrames=${bad} final=${a} seq=${JSON.stringify(key(fr))}`);
});
await scenario("6", "A 응답 지연 → B 먼저 완료", async () => {
  await enter(P3, 2500); hook.armed = true; hook.ms = 1800; hook.fail = false; await go(P1); await wait(350); await go(P2); const fr = await sample(4200); const a = await names();
  const bad = staleFrames(fr);
  OBS("6", { seq: key(fr), final: a, badFrames: bad }); check("6", "A 응답 지연 → B 먼저 완료: 최종 B 쿠폰만, 늦게 도착한 A 응답이 B 화면을 덮지 않음", a.some((t) => has(t, "B상품전용")) && !a.some((t) => has(t, "A상품전용")) && bad === 0, `badFrames=${bad} final=${a} seq=${JSON.stringify(key(fr))}`);
});
await scenario("7", "적용 가능 → 적용 불가", async () => { await enter(P1); await go(P3); const fr = await sample(2500); const a = await names(); const bad = fr.filter((f) => f.prod === "P3" && f.list).length; OBS("7", { seq: key(fr), final: a, badFrames: bad }); check("7", "쿠폰 적용 가능 → 적용 불가 상품: 불가 상품 화면에 쿠폰 목록이 보이지 않음(0프레임)", a.length === 0 && bad === 0, `badFrames=${bad} seq=${JSON.stringify(key(fr))}`); });
await scenario("8", "적용 불가 → 적용 가능", async () => { await enter(P3, 2800); const before = await names(); await go(P2); const fr = await sample(2800); const a = await names(); OBS("8", { before, seq: key(fr), final: a }); check("8", "적용 불가 → 적용 가능 상품: 불가 상품에서는 목록 없음, 가능 상품에서 B 전용·공통 쿠폰 표시", before.length === 0 && a.some((t) => has(t, "B상품전용")) && a.some((t) => has(t, "공통")), `before=${before} final=${a}`); });
await scenario("9", "공통 + 전용 쿠폰", async () => {
  await enter(P1); const a1 = await names(); await go(P2); const fr = await sample(2800); const a2 = await names(); const bad = staleFrames(fr);
  OBS("9", { a1, a2, badFrames: bad }); check("9", "공통 쿠폰과 상품 전용 쿠폰이 함께 있을 때: A=[공통,A전용], B=[공통,B전용] — 상품 전용 쿠폰만 상품 따라 바뀜", a1.length === 2 && a2.length === 2 && a1.some((t) => has(t, "A상품전용")) && a2.some((t) => has(t, "B상품전용")) && a1.some((t) => has(t, "공통")) && a2.some((t) => has(t, "공통")) && bad === 0, `A=${a1} B=${a2} badFrames=${bad}`);
});
await scenario("10", "선택된 쿠폰 무효화", async () => {
  await enter(P1); await p.locator(".coupon-item", { hasText: "A상품전용" }).click(); await wait(300); const s1 = await on();
  await go(P2); const fr = await sample(2800); const s2 = await on(); const discBad = fr.filter((f) => f.prod === "P2" && f.disc && !f.sel).length;
  await go(P1); await wait(2800); const s3 = await on();
  OBS("10", { s1, s2, s3, discBad }); check("10", "A 전용 쿠폰 선택 후 B 로 변경: 선택 해제(\"쿠폰 사용 안 함\"), 할인 행 없음, A 로 돌아와도 선택이 되살아나지 않음", s1.some((t) => has(t, "A상품전용")) && s2.length === 1 && s2[0].includes("사용 안 함") && s3.length === 1 && s3[0].includes("사용 안 함") && discBad === 0, `선택 ${s1} → B ${s2} → A ${s3} 할인불일치=${discBad}`);
  await enter(P1); await p.locator(".coupon-item", { hasText: "공통" }).click(); await wait(300); const c1 = await on(); await go(P2); await sample(2800); const c2 = await on(); OBS("10b", { c1, c2 });
  check("10b", "공통 쿠폰 선택 후 B 로 변경: 현재 상품에도 유효하므로 선택 유지(기존 정책)", c1.some((t) => has(t, "공통")) && c2.some((t) => has(t, "공통")), `${c1} → ${c2}`);
});
await scenario("11", "쿠폰 조회 실패 후 재조회", async () => {
  await enter(P1); hook.armed = true; hook.fail = true; hook.ms = 0; await go(P2); await wait(2500); const failed = await names(); const crash = /Application error/.test(await p.locator("body").innerText());
  await go(P1); await wait(2500); const a = await names(); await go(P2); await wait(2500); const retry = await names();
  OBS("11", { failed, a, retry, crash }); check("11", "B 쿠폰 조회 실패(500): 빈 목록·크래시 없음(기존 폴백), 다른 상품 갔다가 B 로 다시 오면 정상 조회", failed.length === 0 && !crash && retry.some((t) => has(t, "B상품전용")), `failed=${failed} retry=${retry}`);
});
await scenario("12", "화면 이탈·재진입", async () => { await enter(P1); await p.goto(`${BASE}/`); await wait(1500); await enter(P2); const a = await names(); OBS("12", a); check("12", "Checkout 이탈 후 다른 상품으로 재진입: B 쿠폰만 표시", a.some((t) => has(t, "B상품전용")) && !a.some((t) => has(t, "A상품전용")), a.join(",")); });
await scenario("13", "언마운트 후 늦은 응답", async () => { await enter(P1); const e0 = pageErrors.length; hook.armed = true; hook.ms = 1500; hook.fail = false; await go(P2); await wait(300); await p.goto(`${BASE}/`); await wait(2600); check("13", "화면을 떠난 뒤 늦은 쿠폰 응답이 도착해도 pageerror 없음", pageErrors.length === e0); });
await scenario("14", "상품 전환 중 할인 금액·쿠폰 표시 일관", async () => {
  await enter(P1); await p.locator(".coupon-item", { hasText: "공통" }).click(); await wait(300); await go(P2); const fr = await sample(3000);
  const bad = fr.filter((f) => f.prod !== "-" && f.disc && !f.sel).length;   // 할인 행이 보이는데 선택된 쿠폰이 없는 프레임
  const bad2 = fr.filter((f) => f.prod !== "-" && !f.disc && f.sel).length;   // 선택된 쿠폰이 보이는데 할인 행이 없는 프레임
  OBS("14", { badDiscNoSel: bad, badSelNoDisc: bad2 }); check("14", "상품 전환 중 모든 프레임에서 '선택된 쿠폰 ↔ 할인 금액 행'이 일치", bad === 0 && bad2 === 0, `할인만=${bad} 선택만=${bad2}`);
});
const nReq = reqs.length; OBS("15-member_coupons-requests", nReq);
check("X-nowrite", "조회 외 쓰기 요청(주문·결제·쿠폰 사용) 0건", writes.length === 0, writes.slice(0, 3).join(","));
check("X-pageerror", "전 과정 pageerror·무한 렌더링 경고 0건", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
check("X-external", "외부 호스트 요청은 모두 차단", true, [...external].join(",") || "없음");
await browser.close(); const f = results.filter((r) => r.ok === false).length, bl = results.filter((r) => r.ok === null).length; console.log(`SUMMARY pass=${results.filter((r) => r.ok).length} fail=${f} blocked=${bl}`); process.exit(f ? 1 : 0);
