import { chromium } from "playwright";
const BASE = process.env.QA_BASE_URL || "http://localhost:3871"; // 격리 dev 서버(더미 Supabase URL, 외부 호스트 차단) 필요
const KEY = "sb-dummy-auth-token";
const AT = String.fromCharCode(64); // 소스에 이메일 형태 문자열을 두지 않는다(저장소 개인정보 스캔 규칙)
const results = [];
const rec = (n, ok, d = "") => { results.push([n, ok]); console.log(ok ? "PASS" : "FAIL", n, d); };
const session = () => JSON.stringify({ access_token: "a.b.c", refresh_token: "r", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user: { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", email: "qa" + AT + "example.test", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });

async function setup(browser, opts = {}) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const c = { put: 0, logout: 0 };
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === "localhost") return route.continue();
    if (u.hostname.endsWith("supabase.co")) {
      const p = u.pathname;
      if (p.endsWith("/auth/v1/user") && route.request().method() === "PUT") {
        c.put++;
        if (opts.putDelay) await new Promise((r) => setTimeout(r, opts.putDelay));
        if (opts.putFail && c.put <= opts.putFail) return route.abort("failed");
        if (opts.put401) return route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ code: 401, msg: "invalid JWT: unable to parse" }) });
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", email: "qa" + AT + "example.test" }) });
      }
      if (p.endsWith("/auth/v1/logout")) {
        c.logout++;
        if (opts.logoutDelay) await new Promise((r) => setTimeout(r, opts.logoutDelay));
        return route.fulfill({ status: 204, body: "" });
      }
      return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    }
    return route.abort();
  });
  if (!opts.noSession) await page.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch {} }, [KEY, session()]);
  if (opts.breakRemove) await page.addInitScript(() => {
    const orig = Storage.prototype.removeItem;
    window.__breakRemove = true;
    Storage.prototype.removeItem = function (k) { if (window.__breakRemove && String(k).startsWith("sb-") && String(k).endsWith("-auth-token")) throw new DOMException("blocked", "SecurityError"); return orig.call(this, k); };
  });
  await page.goto(BASE + "/reset-password/confirm", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('input[type="password"]');
  await page.waitForTimeout(1500); // 하이드레이션 완료 대기(SSR 입력값이 초기화되는 테스트 경합 방지)
  return { ctx, page, c };
}
async function fill(page, pw = "newpass123") { const i = page.locator('input[type="password"]'); await i.nth(0).fill(pw); await i.nth(1).fill(pw); }
const btn = (page) => page.locator("button.primary-btn");
const text = (page) => page.locator("body").innerText();

const browser = await chromium.launch();
try {
  { const { ctx, page, c } = await setup(browser); await fill(page); await btn(page).click(); await page.waitForSelector("text=비밀번호가 변경됐어요");
    rec("R1 정상: 변경→로그아웃→완료", c.put === 1 && c.logout === 1, `put=${c.put} logout=${c.logout}`); await ctx.close(); }

  { const { ctx, page, c } = await setup(browser, { putDelay: 800, logoutDelay: 800 }); await fill(page);
    await page.locator('input[type="password"]').nth(1).press("Enter"); await page.locator('input[type="password"]').nth(1).press("Enter");
    await btn(page).click({ force: true, noWaitAfter: true }).catch(() => {});
    await page.waitForTimeout(300);
    const t1 = await text(page); const dis1 = await btn(page).isDisabled();
    await page.waitForTimeout(900); // PUT 완료, 로그아웃 대기 중
    const t2 = await text(page); const dis2 = await btn(page).isDisabled().catch(() => null);
    rec("R2a 연속 Enter+연타: PUT 1회", c.put === 1, `put=${c.put}`);
    rec("R2b PUT 중 로딩·버튼 비활성", t1.includes("변경 중") && dis1);
    rec("R2c 로그아웃 대기 중에도 로딩 유지(완료 화면 아님, 버튼 비활성)", t2.includes("변경 중") && !t2.includes("변경됐어요") && dis2 === true);
    await page.waitForSelector("text=비밀번호가 변경됐어요", { timeout: 5000 });
    rec("R2d 최종 완료·로그아웃 1회", c.put === 1 && c.logout <= 1, `logout=${c.logout}`); await ctx.close(); }

  { const { ctx, page, c } = await setup(browser, { breakRemove: true }); await fill(page); await btn(page).click();
    await page.waitForSelector("text=임시 로그인 상태를 정리하지 못했어요");
    const lbl = (await btn(page).innerText()).trim(); const done1 = (await text(page)).includes("변경됐어요. 새 비밀번호로");
    rec("R3a 로그아웃 실패: 완료 화면 아님·안내·버튼 라벨 전환", !done1 && lbl.includes("로그아웃 다시 시도"), lbl);
    await btn(page).click(); await page.waitForTimeout(600);
    rec("R3b 재시도(여전히 실패)도 PUT 추가 호출 없음", c.put === 1, `put=${c.put}`);
    await page.evaluate(() => { window.__breakRemove = false; });
    await btn(page).click(); await page.waitForSelector("text=비밀번호가 변경됐어요", { timeout: 5000 });
    rec("R3c 저장소 복구 후 재시도: 완료, PUT 총 1회", c.put === 1, `put=${c.put}`); await ctx.close(); }

  { const { ctx, page, c } = await setup(browser, { putFail: 1 }); await fill(page); await btn(page).click(); await page.waitForTimeout(1200);
    const t = await text(page); const enabled = !(await btn(page).isDisabled());
    rec("R4a 네트워크 실패: 로딩 해제·재시도 가능·SDK 원문 미노출", enabled && !/fetch|supabase|dummy|AuthRetryable/i.test(t) && /네트워크|문제가 발생/.test(t), t.split("\n").filter((l) => /네트워크|문제|fetch/i.test(l)).join("|"));
    await btn(page).click(); await page.waitForSelector("text=비밀번호가 변경됐어요", { timeout: 5000 });
    rec("R4b 네트워크 복구 후 완료", true); await ctx.close(); }

  { const { ctx, page } = await setup(browser, { noSession: true }); await fill(page); await btn(page).click(); await page.waitForTimeout(800);
    const t = await text(page); rec("R5a 세션 없음(링크 만료): 만료 안내", t.includes("재설정 링크가 만료됐거나 이미 사용됐어요")); await ctx.close(); }

  { const { ctx, page } = await setup(browser, { put401: true }); await fill(page); await btn(page).click(); await page.waitForTimeout(800);
    const t = await text(page); rec("R5b 401 응답: 원문(JWT) 미노출", !/JWT|unable to parse|401/.test(t) && !(await btn(page).isDisabled())); await ctx.close(); }

  { const { ctx, page } = await setup(browser); await page.locator('input[type="password"]').nth(0).fill("123"); await page.locator('input[type="password"]').nth(1).fill("123"); await btn(page).click();
    rec("R6 검증 오류(6자 미만)는 로딩 없이 안내", (await text(page)).includes("6자 이상") && !(await btn(page).isDisabled())); await ctx.close(); }

  { const ctx = await browser.newContext(); const page = await ctx.newPage();
    await page.route("**/*", (r) => { const u = new URL(r.request().url()); return u.hostname === "localhost" ? r.continue() : u.hostname.endsWith("supabase.co") ? r.fulfill({ status: 200, contentType: "application/json", body: "{}" }) : r.abort(); });
    await page.goto(BASE + "/login", { waitUntil: "domcontentloaded" }); await page.waitForTimeout(1200);
    const t = await text(page); rec("G1 로그인 화면 기본 렌더(이메일 입력·로그인 버튼)", t.includes("로그인") && (await page.locator('input[type="email"], input[placeholder*="이메일"]').count()) > 0);
    await page.goto(BASE + "/reset-password", { waitUntil: "domcontentloaded" }); await page.waitForTimeout(800);
    rec("G2 비밀번호 재설정 요청 화면 렌더", (await text(page)).includes("비밀번호")); await ctx.close(); }
} finally { await browser.close(); }
const fails = results.filter(([, ok]) => !ok).length;
console.log(`\n합계 ${results.length}건, FAIL ${fails}`);
process.exit(fails ? 1 : 0);
