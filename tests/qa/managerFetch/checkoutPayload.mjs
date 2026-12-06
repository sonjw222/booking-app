/*
  Issue #283 Part B 추가 QA — 상품 전환 직후(새 쿠폰 응답 도착 전) 결제 버튼을 눌렀을 때 주문 payload 의 쿠폰 id·할인 금액 검증.
  격리 로컬 Supabase + next start(3216) 전용. 주문 생성(POST /rest/v1/orders)은 payload 를 캡처한 뒤 오류로 응답해 **실제 주문·결제 0건**,
  외부 호스트 차단. 결제수단은 직접결제(direct) 기본 경로(PG 결제 OFF 빌드)로, handlePay → createOrder 의 실제 요청 본문을 그대로 검사한다.
  사용: ISO_ENV_FILE=<env> [BASE=http://127.0.0.1:3216] node tests/qa/managerFetch/checkoutPayload.mjs
  전제 시험 데이터: checkoutCoupon.mjs 와 동일(상품 P1/P2, 쿠폰 A상품전용·B상품전용·공통 → TEST_USER_A).
*/
import fs from "node:fs"; import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/package.json"); const { chromium } = require("playwright"); const { createClient } = require("@supabase/supabase-js");
const BASE = process.env.BASE ?? "http://127.0.0.1:3216";
const env = {}; for (const ln of fs.readFileSync(process.env.ISO_ENV_FILE, "utf8").split("\n")) { const m = /^([A-Z0-9_]+)=(.*)$/.exec(ln.trim()); if (m) env[m[1]] = m[2]; }
if (!/^http:\/\/127\.0\.0\.1:/.test(env.NEXT_PUBLIC_SUPABASE_URL)) { console.error("ABORT: 로컬 격리 Supabase 가 아님"); process.exit(1); }
const UX = env.QA_UX, P1 = env.QA_P1, P2 = env.QA_P2;
const svc = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const price = async (id) => (await svc.from("products").select("price").eq("id", id).single()).data.price;
const couponIds = async () => { const r = await svc.from("member_coupons").select("id, coupons(name)"); const m = {}; for (const x of r.data ?? []) m[x.coupons?.name ?? ""] = x.id; return m; };
const orderCountBefore = (await svc.from("orders").select("id", { count: "exact", head: true })).count ?? 0;
const browser = await chromium.launch(); const results = []; const external = new Set(); const pageErrors = []; let orderBodies = [];
const OBS = (id, v) => console.log(`OBS ${id} ${JSON.stringify(v)}`);
const check = (id, name, ok, detail = "") => { results.push({ id, ok }); console.log(`${ok ? "PASS" : "FAIL"} ${id} ${name}${detail ? " — " + String(detail).slice(0, 260) : ""}`); };
const blocked = (id, name, why) => { results.push({ id, ok: null }); console.log(`BLOCKED ${id} ${name} — ${why}`); };
const hook = { armed: false, ms: 0, started: false };   // 다음 member_coupons 요청을 지연(started: 지연 요청이 실제로 나가 응답 대기 중임)
const c = await browser.newContext({ viewport: { width: 1100, height: 900 } });
await c.route("**/*", async (r) => { const url = r.request().url(); const u = new URL(url);
  if (!["127.0.0.1", "localhost"].includes(u.hostname)) { external.add(u.hostname); return r.abort(); }
  if (u.pathname.endsWith("/rest/v1/orders") && r.request().method() === "POST") { try { orderBodies.push(JSON.parse(r.request().postData() ?? "{}")); } catch { orderBodies.push({ parseError: true }); } return r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "blocked-by-qa", code: "XX000" }) }); }   // 주문 생성 차단(캡처만)
  if (u.pathname.includes("/rpc/") && /(fulfill|confirm|pay|use_points|create_order)/.test(u.pathname)) return r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "blocked-by-qa", code: "XX000" }) });
  if (u.pathname.includes("member_coupons") && hook.armed) { const ms = hook.ms; hook.armed = false; hook.started = true; await new Promise((res) => setTimeout(res, ms)); hook.started = false; }
  return r.continue(); });
const p = await c.newPage(); p.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 160)));
const wait = (ms) => p.waitForTimeout(ms);
await p.goto(`${BASE}/login`); await p.locator('input[type="email"]').fill(env.TEST_USER_A_EMAIL); await p.locator('input[type="password"]').fill(env.TEST_USER_A_PASSWORD); await p.locator("button.login-submit").click(); await p.waitForURL(`${BASE}/`, { timeout: 30000 }).catch(() => {}); await wait(1200);
const ids = await couponIds(); const price1 = await price(P1), price2 = await price(P2);
const enter = async (pid) => { await p.goto(`${BASE}/checkout?center=${UX}&product=${pid}`, { waitUntil: "domcontentloaded" }); await wait(3200); };
const go = (pid) => p.evaluate((u) => { window.history.pushState(null, "", u); }, `/checkout?center=${UX}&product=${pid}`);
const pay = () => p.locator("button.checkout-pay-btn").click();
// B 상품 화면이 떠 있고(결제 버튼 노출) B 쿠폰 응답은 아직인 구간 — 지연 요청이 실제로 나갈 때까지 기다린다(타이밍 우연에 기대지 않음)
const untilInflight = async () => { for (let i = 0; i < 50 && !hook.started; i++) await wait(50); await p.locator("button.checkout-pay-btn").waitFor({ state: "visible", timeout: 5000 }); return hook.started; };
const onLabels = () => p.locator(".coupon-item.on .coupon-label").allInnerTexts();
const discount = async () => ((await p.locator(".checkout-discount-row").count()) ? p.locator(".checkout-discount-row").first().innerText() : "");   // innerText() 는 요소가 없으면 30초 대기하므로 count 로 먼저 확인
const lastOrder = () => orderBodies[orderBodies.length - 1];
async function scenario(id, name, fn) { const e0 = pageErrors.length; try { await fn(); } catch (e) { blocked(id, name, `시나리오 실행 불가: ${String(e.message).slice(0, 160)}`); } if (pageErrors.length > e0) check(`${id}-err`, `${name}: pageerror 없음`, false, pageErrors.slice(e0).join(" | ")); }
const idA = ids["[QA] 쿠폰-A상품전용"], idB = ids["[QA] 쿠폰-B상품전용"], idC = ids["[QA] 쿠폰-공통"];
OBS("setup", { price1, price2, hasIds: !!(idA && idB && idC) });

await scenario("P1", "A 전용 쿠폰 선택 → B 변경(B 쿠폰 응답 2초 지연) → 응답 도착 전 결제", async () => {
  await enter(P1); await p.locator(".coupon-item", { hasText: "A상품전용" }).click(); await wait(300);
  orderBodies = []; hook.armed = true; hook.ms = 2000; await go(P2); const inflight1 = await untilInflight();   // B 상품은 떴고 쿠폰 응답은 아직 — 이전 상품 쿠폰 id 가 원본 상태에 남아 있는 구간
  const shownBefore = await onLabels(); const discBefore = await discount(); await pay(); await wait(1500); const o = lastOrder();
  OBS("P1", { inflight: inflight1, shown: shownBefore, discountRow: discBefore, order: o && { product: o.product_id === P2 ? "P2" : o.product_id === P1 ? "P1" : o.product_id, amount: o.amount, discount_amount: o.discount_amount, member_coupon_id: o.member_coupon_id } });
  check("P1", "응답 도착 전 결제(쿠폰 응답 대기 중 확인): A 전용 쿠폰 id 가 B 주문에 실리지 않음, 할인 0, 금액 = B 정가(화면 선택·할인과 payload 일치)", inflight1 && !!o && o.product_id === P2 && o.member_coupon_id !== idA && o.member_coupon_id == null && o.discount_amount === 0 && o.amount === price2, o ? `coupon=${o.member_coupon_id} discount=${o.discount_amount} amount=${o.amount}(정가 ${price2})` : "orders POST 없음");
  await wait(2200);
});
await scenario("P2", "공통 쿠폰 선택 → B 변경(응답 2초 지연) → 응답 도착 전 결제", async () => {
  await enter(P1); await p.locator(".coupon-item", { hasText: "공통" }).click(); await wait(300);
  orderBodies = []; hook.armed = true; hook.ms = 2000; await go(P2); const inflight2 = await untilInflight(); const discBefore = await discount(); await pay(); await wait(1500); const o = lastOrder();
  const consistent = !!o && o.product_id === P2 && (o.member_coupon_id == null ? o.discount_amount === 0 && o.amount === price2 : o.member_coupon_id === idC && o.discount_amount === 500 && o.amount === price2 - 500);
  OBS("P2", { discountRow: discBefore, order: o && { amount: o.amount, discount_amount: o.discount_amount, member_coupon_id: o.member_coupon_id } });
  check("P2", "공통 쿠폰 선택 후 B 로 변경, 응답 전 결제(응답 대기 중 확인): A 전용 id 없음, payload 의 쿠폰·할인·금액이 서로 일치(쿠폰 없음+정가 또는 공통 쿠폰+할인)", inflight2 && consistent && o.member_coupon_id !== idA, o ? `coupon=${o.member_coupon_id} discount=${o.discount_amount} amount=${o.amount}` : "orders POST 없음");
  await wait(2200);
});
await scenario("P3", "공통 쿠폰 선택 → B 변경 → 응답 도착 후 결제", async () => {
  await enter(P1); await p.locator(".coupon-item", { hasText: "공통" }).click(); await wait(300);
  orderBodies = []; await go(P2); await wait(3000); const sel = await onLabels(); const disc = await discount(); await pay(); await wait(1500); const o = lastOrder();
  OBS("P3", { shown: sel, discountRow: disc, order: o && { amount: o.amount, discount_amount: o.discount_amount, member_coupon_id: o.member_coupon_id } });
  check("P3", "응답 도착 후 결제: 현재 상품(B)에도 유효한 공통 쿠폰 선택 유지 — payload 의 공통 쿠폰 id·할인 500·금액 일치, 화면 선택과 동일", !!o && sel.some((t) => t.includes("공통")) && o.member_coupon_id === idC && o.discount_amount === 500 && o.amount === price2 - 500, o ? `coupon=${o.member_coupon_id === idC ? "공통" : o.member_coupon_id} discount=${o.discount_amount} amount=${o.amount}` : "orders POST 없음");
});
await scenario("P4", "A 전용 선택 → B 변경 → 응답 도착 후 결제", async () => {
  await enter(P1); await p.locator(".coupon-item", { hasText: "A상품전용" }).click(); await wait(300);
  orderBodies = []; await go(P2); await wait(3000); const sel = await onLabels(); await pay(); await wait(1500); const o = lastOrder();
  OBS("P4", { shown: sel, order: o && { amount: o.amount, discount_amount: o.discount_amount, member_coupon_id: o.member_coupon_id } });
  check("P4", "응답 도착 후 결제: 무효화된 A 전용 선택은 해제되어 payload 에 쿠폰 id 없음(\"쿠폰 사용 안 함\" 표시와 일치)", !!o && sel.length === 1 && sel[0].includes("사용 안 함") && o.member_coupon_id == null && o.discount_amount === 0 && o.amount === price2, o ? `coupon=${o.member_coupon_id} discount=${o.discount_amount} amount=${o.amount}` : "orders POST 없음");
});
await scenario("P5", "같은 상품에서 쿠폰 선택 후 결제(정상 경로 불변)", async () => {
  await enter(P1); await p.locator(".coupon-item", { hasText: "A상품전용" }).click(); await wait(300); orderBodies = []; await pay(); await wait(1500); const o = lastOrder();
  OBS("P5", { order: o && { amount: o.amount, discount_amount: o.discount_amount, member_coupon_id: o.member_coupon_id } });
  check("P5", "상품 전환 없이 A 전용 쿠폰 선택 후 결제: payload 에 A 쿠폰 id·할인 1000·금액 = 정가-1000 (정상 경로 그대로)", !!o && o.member_coupon_id === idA && o.discount_amount === 1000 && o.amount === price1 - 1000, o ? `coupon=${o.member_coupon_id === idA ? "A전용" : o.member_coupon_id} discount=${o.discount_amount} amount=${o.amount}(정가 ${price1})` : "orders POST 없음");
});
const orderCountAfter = (await svc.from("orders").select("id", { count: "exact", head: true })).count ?? 0;
check("X-noorder", "실제 주문 생성 0건(주문 insert 는 차단 응답, DB orders 행 수 불변)", orderCountAfter === orderCountBefore, `전 ${orderCountBefore} 후 ${orderCountAfter}`);
check("X-pageerror", "pageerror 0건", pageErrors.length === 0, pageErrors.slice(0, 2).join(" | "));
check("X-external", "외부 호스트 요청은 모두 차단", true, [...external].join(",") || "없음");
await browser.close(); const f = results.filter((r) => r.ok === false).length, bl = results.filter((r) => r.ok === null).length; console.log(`SUMMARY pass=${results.filter((r) => r.ok).length} fail=${f} blocked=${bl}`); process.exit(f ? 1 : 0);
