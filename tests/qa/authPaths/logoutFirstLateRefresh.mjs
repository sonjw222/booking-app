// 로그아웃 먼저 → 늦게 도착하는 토큰 갱신 응답 브라우저 QA(#311) — 더미 Supabase + 외부 호스트 차단. 운영 접근 없음.
// 방법: 이미 렌더된 마이페이지에서 저장된 세션 만료를 임박으로 바꾸고 visibilitychange 로 SDK 갱신을 시작시킨다(응답 지연 DELAY ms).
//       갱신이 진행 중인 동안 로그아웃을 누른다. 지연된 갱신 응답이 도착한 뒤에도 영속·세션 저장소에 세션이 되살아나면 FAIL.
// 참고: 같은 클라이언트의 갱신·로그아웃은 SDK 락으로 직렬화된다. 이 스크립트는 그 직렬화가 어댑터 경로에서도 유지되는지 실측한다.
import { chromium } from "playwright";
const BASE = process.env.QA_BASE_URL || "http://localhost:3883";
const KEY = "sb-dummy-auth-token";
const AT = String.fromCharCode(64);
const DELAY = 3500;
const user = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", email: `u1${AT}example.test`, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const sess = (exp, rt) => ({ access_token: "a.b.c", refresh_token: rt, expires_in: 3600, expires_at: exp, token_type: "bearer", user });
const now = () => Math.floor(Date.now() / 1000);
const results = []; const rec = (n, ok, d = "") => { results.push(ok); console.log(ok ? "PASS" : "FAIL", n, d); };
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext(); const counts = { refresh: 0, logout: 0, refreshDoneAt: 0, logoutAt: 0 };
  await ctx.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === "localhost") return route.continue();
    if (u.hostname.endsWith("supabase.co")) {
      const j = (b, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(b) });
      if (u.pathname.endsWith("/auth/v1/token")) { counts.refresh++; await new Promise((r) => setTimeout(r, DELAY)); counts.refreshDoneAt = Date.now(); return j(sess(now() + 3600, "r2")); }
      if (u.pathname.endsWith("/auth/v1/logout")) { counts.logout++; counts.logoutAt = Date.now(); return route.fulfill({ status: 204, body: "", headers: { "access-control-allow-origin": "*" } }); }
      if (u.pathname.endsWith("/auth/v1/user")) return j(user);
      const ACC = "00000000-0000-4000-8000-0000000000a1";
      if (u.pathname.includes("/rpc/my_account_id")) return j(ACC);
      if (u.pathname.endsWith("/rest/v1/accounts")) return j({ id: ACC, auth_id: user.id, name: "QA", phone: "01000000000", is_member: true, is_manager: false, is_platform_admin: false });
      if (u.pathname.endsWith("/rest/v1/profiles")) return j(route.request().headers()["accept"]?.includes("vnd.pgrst.object") ? { id: "p1", account_id: ACC, name: "QA", is_primary: true } : [{ id: "p1", account_id: ACC, name: "QA", is_primary: true }]);
      if (u.pathname.includes("/rest/v1/")) return j(route.request().headers()["accept"]?.includes("vnd.pgrst.object") ? {} : []);
      return j({});
    }
    return route.abort();
  });
  const P = await ctx.newPage();
  await P.addInitScript(([k, v]) => { if (!localStorage.getItem("seeded")) { localStorage.setItem("seeded", "1"); localStorage.setItem("sb-remember-me", "1"); localStorage.setItem(k, v); } }, [KEY, JSON.stringify(sess(now() + 3600, "r1"))]);
  await P.goto(BASE + "/mypage", { waitUntil: "domcontentloaded" });
  const btn = P.locator("button.logout-row");
  await btn.first().waitFor({ timeout: 20000 });
  rec("L0 유효한 세션으로 마이페이지 렌더·로그아웃 버튼 도달(갱신 없음)", counts.refresh === 0, `refresh=${counts.refresh}`);

  // 세션 만료를 임박으로 바꾸고 visibilitychange 로 SDK 의 복구·갱신을 시작시킨다
  await P.evaluate(([k, soon]) => {
    const s = JSON.parse(localStorage.getItem(k)); s.expires_at = soon; localStorage.setItem(k, JSON.stringify(s));
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, [KEY, now() + 20]);
  const t0 = Date.now();
  while (counts.refresh === 0 && Date.now() - t0 < 45000) await P.waitForTimeout(100);
  rec("L1 갱신 요청이 시작됨(응답 지연 중)", counts.refresh > 0, `refresh=${counts.refresh}`);

  // 갱신 진행 중 로그아웃 클릭(로그아웃이 갱신 응답보다 먼저 시작)
  const clickAt = Date.now();
  if (await btn.count()) { await btn.first().click({ timeout: 3000 }).catch(() => {}); await P.getByRole("button", { name: "확인", exact: true }).click({ timeout: 3000 }).catch(() => {}); }
  await P.waitForTimeout(DELAY + 4500);   // 늦은 갱신 응답이 도착하고 로그아웃이 마무리될 때까지
  const s = await P.evaluate((k) => ({ l: localStorage.getItem(k), s: sessionStorage.getItem(k) }), KEY);
  rec("L2 늦은 갱신 응답 도착 뒤에도 영속·세션 저장소에 세션이 되살아나지 않음", !s.l && !s.s, JSON.stringify({ l: !!s.l, s: !!s.s }));
  rec("L3 로그아웃 요청이 정확히 1회 발생", counts.logout === 1, `logout=${counts.logout}`);
  rec("L4 갱신은 1회뿐이고 로그아웃 이후 추가 갱신 없음", counts.refresh === 1, `refresh=${counts.refresh}`);
  const url = P.url();
  rec("L5 로그아웃 후 로그인 화면으로 이동(또는 비로그인 화면)", /\/login|\/$|\/mypage/.test(url) && !(await P.locator("button.logout-row").count()), url);
  rec("L6 로그아웃 클릭 이후에 갱신 응답이 도착함(경합 창이 실제로 열렸음)", counts.refreshDoneAt > clickAt, `응답-클릭=${counts.refreshDoneAt - clickAt}ms`);
  await ctx.close();
} finally { await browser.close(); }
const fails = results.filter((x) => !x).length; console.log(`\n합계 ${results.length}건, FAIL ${fails}`); process.exit(fails ? 1 : 0);
