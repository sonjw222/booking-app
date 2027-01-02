// 토큰 갱신 ↔ 로그아웃 경합 브라우저 QA — 더미 Supabase + 외부 호스트 차단. 운영 접근 없음.
// 방법: 만료 임박 세션을 localStorage 에 심어 앱 시작 시 자동 갱신이 일어나게 하고, 갱신 응답을 지연시킨 사이 로그아웃한다.
//       지연 응답이 도착한 뒤에도 영속 저장소에 세션이 되살아나면 FAIL(로그아웃 후 세션 부활 = 결함).
import { chromium } from "playwright";
const BASE = process.env.QA_BASE_URL || "http://localhost:3872";
const KEY = "sb-dummy-auth-token";
const AT = String.fromCharCode(64);
const DELAY = 4000;
const user = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", email: `u1${AT}example.test`, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const sess = (exp, rt) => ({ access_token: "a.b.c", refresh_token: rt, expires_in: 3600, expires_at: exp, token_type: "bearer", user });
const now = () => Math.floor(Date.now() / 1000);
const results = []; const rec = (n, ok, d = "") => { results.push(ok); console.log(ok ? "PASS" : "FAIL", n, d); };
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext(); const counts = { refresh: 0, logout: 0 };
  await ctx.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === "localhost") return route.continue();
    if (u.hostname.endsWith("supabase.co")) {
      if (u.pathname.endsWith("/auth/v1/token")) { counts.refresh++; await new Promise((r) => setTimeout(r, DELAY)); return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(sess(now() + 3600, "rt-new")) }); }
      if (u.pathname.endsWith("/auth/v1/logout")) { counts.logout++; return route.fulfill({ status: 204, body: "" }); }
      if (u.pathname.endsWith("/auth/v1/user")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(user) });
      const ACC = "00000000-0000-4000-8000-0000000000a1";
      const j = (b) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(b) });
      if (u.pathname.includes("/rpc/my_account_id")) return j(ACC);
      if (u.pathname.endsWith("/rest/v1/accounts")) return j({ id: ACC, auth_id: user.id, name: "QA", phone: "01000000000", is_member: true, is_manager: false, is_platform_admin: false });
      if (u.pathname.endsWith("/rest/v1/profiles")) return j(route.request().headers()["accept"]?.includes("vnd.pgrst.object") ? { id: "p1", account_id: ACC, name: "QA", is_primary: true } : [{ id: "p1", account_id: ACC, name: "QA", is_primary: true, label: "본인" }]);
      if (u.pathname.startsWith("/rest/v1/") || u.pathname.includes("/rest/v1/")) return j(route.request().headers()["accept"]?.includes("vnd.pgrst.object") ? {} : []);
      return j({});
    }
    return route.abort();
  });
  const P = await ctx.newPage();
  await P.addInitScript(([k, v]) => { if (!localStorage.getItem("seeded")) { localStorage.setItem("seeded", "1"); localStorage.setItem("sb-remember-me", "1"); localStorage.setItem(k, v); } }, [KEY, JSON.stringify(sess(now() + 20, "rt-old"))]);   // 20초 후 만료(자동 갱신 구간)
  await P.goto(BASE + "/mypage", { waitUntil: "domcontentloaded" });
  const t0 = Date.now();
  while (counts.refresh === 0 && Date.now() - t0 < 10000) await P.waitForTimeout(100);
  rec("R0 시작 시 자동 갱신 요청이 발생(지연 응답 대기 중)", counts.refresh > 0, `refresh=${counts.refresh}`);
  // 관찰: 갱신(락 보유) 중에는 앱이 "화면을 준비하고 있어요" 에 머물러 로그아웃 UI 에 도달할 수 없다 — 갱신↔로그아웃이 SDK 락으로 직렬화되는 구조.
  await P.waitForTimeout(800);
  const gate = await P.locator("body").innerText();
  const btn = P.locator("button.logout-row");
  rec("R1 갱신 응답 대기 중에는 로그아웃 UI 에 도달하지 않음(락으로 직렬화) — 경합 창이 UI 로는 열리지 않음", gate.includes("화면을 준비하고 있어요") && (await btn.count()) === 0);
  // 갱신 완료 후 로그아웃 → 세션이 되살아나지 않고, 추가 갱신 요청이 없어야 한다
  await btn.first().waitFor({ timeout: DELAY + 8000 }).catch(() => {});
  rec("R2 갱신 완료 후 마이페이지 렌더·로그아웃 버튼 도달", (await btn.count()) > 0);
  if (await btn.count()) {
    const before = counts.refresh;
    await btn.first().click(); await P.getByRole("button", { name: "확인", exact: true }).click({ timeout: 5000 }).catch(() => {});
    await P.waitForTimeout(3000);
    const s = await P.evaluate((k) => ({ l: localStorage.getItem(k), s: sessionStorage.getItem(k) }), KEY);
    rec("R3 로그아웃 후 영속·세션 저장소에 세션 없음", !s.l && !s.s, JSON.stringify({ l: !!s.l, s: !!s.s }));
    rec("R4 로그아웃 요청 발생·로그아웃 뒤 추가 갱신 요청 없음", counts.logout >= 1 && counts.refresh === before, `logout=${counts.logout} refreshAfter=${counts.refresh - before}`);
  }
  await ctx.close();
} finally { await browser.close(); }
const fails = results.filter((x) => !x).length; console.log(`\n합계 ${results.length}건, FAIL ${fails}`); process.exit(fails ? 1 : 0);
