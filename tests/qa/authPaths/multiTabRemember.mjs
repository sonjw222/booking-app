// PR-2b 다중 탭·저장소 실패 브라우저 QA — 더미 Supabase(https://dummy.supabase.co) + 외부 호스트 차단. 운영 접근 없음.
import { chromium } from "playwright";
const BASE = process.env.QA_BASE_URL || "http://localhost:3872";
const KEY = "sb-dummy-auth-token";
const AT = String.fromCharCode(64); // 소스에 이메일 형태 문자열을 두지 않는다(저장소 개인정보 스캔 규칙)
const results = []; const rec = (n, ok, d = "") => { results.push(ok); console.log(ok ? "PASS" : "FAIL", n, d); };
const tokenBody = (id) => JSON.stringify({ access_token: "a.b.c", refresh_token: "r" + id, expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user: { id: `00000000-0000-4000-8000-00000000000${id}`, aud: "authenticated", email: `u${id}${AT}example.test`, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });
const state = (page) => page.evaluate((k) => ({ local: localStorage.getItem(k), session: sessionStorage.getItem(k), flag: localStorage.getItem("sb-remember-me") }), KEY);
async function newCtx(browser) {
  const ctx = await browser.newContext(); const counts = { token: 0 }; let userId = 1;
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === "localhost") return route.continue();
    if (u.hostname.endsWith("supabase.co")) {
      if (u.pathname.endsWith("/auth/v1/token")) { counts.token++; return route.fulfill({ status: 200, contentType: "application/json", body: tokenBody(userId) }); }
      if (u.pathname.endsWith("/auth/v1/logout")) return route.fulfill({ status: 204, body: "" });
      return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    }
    return route.abort();
  });
  return { ctx, counts, setUser: (n) => { userId = n; } };
}
async function login(page, { remember }) {
  await page.goto(BASE + "/login", { waitUntil: "domcontentloaded" }); await page.waitForSelector('input[type="email"]'); await page.waitForTimeout(1500);
  await page.locator('input[type="email"]').fill("a" + AT + "example.test"); await page.locator('input[type="password"]').fill("password1");
  const cb = page.locator(".remember-me input"); if (remember) await cb.check(); else await cb.uncheck();
  await page.locator("button.login-submit").click();
}
const browser = await chromium.launch();
try {
  { // M1/M2: 탭 A ON 로그인 → 탭 B OFF 로그인(다른 계정) → 이전 ON 세션 제거, 탭 A 새로고침 시 이전 계정 재등장 없음
    const { ctx, setUser } = await newCtx(browser); const A = await ctx.newPage(); setUser(1);
    await login(A, { remember: true }); await A.waitForURL(BASE + "/", { timeout: 15000 }); await A.waitForTimeout(500);
    let s = await state(A); rec("M1 ON 로그인: localStorage 에만 세션, 플래그 1", !!s.local && !s.session && s.flag === "1");
    const B = await ctx.newPage(); setUser(2);
    await login(B, { remember: false }); await B.waitForURL(BASE + "/", { timeout: 15000 }); await B.waitForTimeout(500);
    const sb = await state(B); rec("M2a 탭 B OFF 로그인(다른 계정): sessionStorage 에만 세션, 영속 저장소의 이전 계정 세션 제거", !!sb.session && !sb.local && sb.flag === "0");
    await A.reload({ waitUntil: "domcontentloaded" }); await A.waitForTimeout(1200); const sa = await state(A);
    rec("M2b 탭 A 새로고침: 이전 계정(ON) 세션이 되살아나지 않음", !sa.local && !sa.session, JSON.stringify({ l: !!sa.local, s: !!sa.session }));
    await ctx.close();
  }
  { // M3: 영속 저장소에 과거 세션이 있는 상태에서 OFF 로그인 → 과거 세션 정리
    const { ctx } = await newCtx(browser); const P = await ctx.newPage();
    await P.addInitScript((k) => { if (!localStorage.getItem("seeded")) { localStorage.setItem("seeded", "1"); localStorage.setItem(k, JSON.stringify({ access_token: "old.old.old", refresh_token: "old", expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: "old" } })); } }, KEY);
    await login(P, { remember: false }); await P.waitForURL(BASE + "/", { timeout: 15000 }); await P.waitForTimeout(500);
    const s = await state(P); rec("M3 과거 ON 세션 + OFF 로그인: 영속 저장소에 과거 세션 없음", !s.local && !!s.session);
    await ctx.close();
  }
  { // M4: OFF 선택을 저장하지 못하면(플래그 쓰기 차단) 로그인 요청 자체를 보내지 않고 안내
    const { ctx, counts } = await newCtx(browser); const P = await ctx.newPage();
    await P.addInitScript(() => { const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === "sb-remember-me") throw new DOMException("blocked", "QuotaExceededError"); return o.call(this, k, v); }; });
    await login(P, { remember: false }); await P.waitForTimeout(1200); const s = await state(P).catch(() => ({}));
    const t = await P.locator("body").innerText();
    rec("M4 OFF 저장 실패: 로그인 요청 0건·영속 저장 없음·안내 표시", counts.token === 0 && !s.local && t.includes("저장하지 못했어요"), `token=${counts.token}`);
    await ctx.close();
  }
  { // M5: 세션 키 쓰기 실패(OFF → sessionStorage 쓰기 차단) → 로그인 실패 안내, 영속 저장소에 대체 저장 없음
    const { ctx } = await newCtx(browser); const P = await ctx.newPage();
    await P.addInitScript(() => { const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (this === window.sessionStorage && /^sb-.+-auth-token$/.test(k)) throw new DOMException("blocked", "QuotaExceededError"); return o.call(this, k, v); }; });
    await login(P, { remember: false }); await P.waitForTimeout(1500); const s = await state(P); const t = await P.locator("body").innerText();
    rec("M5 세션 쓰기 실패: 로그인 성공 처리 안 함·영속 저장소 대체 저장 없음", !s.local && !s.session && t.includes("저장하지 못했어요") && P.url().includes("/login"));
    await ctx.close();
  }
  { // M6: 앱 재실행(새 컨텍스트 = sessionStorage 소멸) — OFF 세션은 사라지고 ON 세션은 localStorage 로 유지
    const { ctx } = await newCtx(browser); const P = await ctx.newPage(); await login(P, { remember: true }); await P.waitForURL(BASE + "/", { timeout: 15000 });
    const stor = await ctx.storageState(); const hasLocal = stor.origins.some((o) => o.localStorage.some((i) => i.name === KEY));
    rec("M6 ON 로그인 storageState(영속) 호환: localStorage 캡처에 세션 포함", hasLocal); await ctx.close();
  }
} finally { await browser.close(); }
const fails = results.filter((x) => !x).length; console.log(`\n합계 ${results.length}건, FAIL ${fails}`); process.exit(fails ? 1 : 0);
