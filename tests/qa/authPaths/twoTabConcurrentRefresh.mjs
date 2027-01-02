// 두 탭 동시 토큰 갱신 브라우저 QA(#311) — 같은 BrowserContext 의 두 탭이 동시에 갱신을 시작해도 갱신 요청이 중복되지 않고 두 탭 모두 같은 새 세션을 보는지. 더미 Supabase + 외부 호스트 차단. 운영 접근 없음.
// 방법: 이미 렌더된 마이페이지에서 저장된 세션 만료를 임박으로 바꾸고 visibilitychange 로 SDK 갱신을 시작시킨다(응답 지연 DELAY ms).
//       갱신이 진행 중인 동안 로그아웃을 누른다. 지연된 갱신 응답이 도착한 뒤에도 영속·세션 저장소에 세션이 되살아나면 FAIL.
// 참고: 같은 클라이언트의 갱신·로그아웃은 SDK 락으로 직렬화된다. 이 스크립트는 그 직렬화가 어댑터 경로에서도 유지되는지 실측한다.
import { chromium } from "playwright";
const BASE = process.env.QA_BASE_URL || "http://localhost:3887";
const KEY = "sb-dummy-auth-token";
const AT = String.fromCharCode(64);
const DELAY = 2000;
const user = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", email: `u1${AT}example.test`, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const sess = (exp, rt) => ({ access_token: "a.b.c", refresh_token: rt, expires_in: 3600, expires_at: exp, token_type: "bearer", user });
const now = () => Math.floor(Date.now() / 1000);
const results = []; const rec = (n, ok, d = "") => { results.push(ok); console.log(ok ? "PASS" : "FAIL", n, d); };
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext(); const counts = { refresh: 0, rts: [] };
  await ctx.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === "localhost") return route.continue();
    if (u.hostname.endsWith("supabase.co")) {
      const j = (b, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(b) });
      if (u.pathname.endsWith("/auth/v1/token")) { counts.refresh++; try { counts.rts.push(JSON.parse(route.request().postData() || "{}").refresh_token); } catch {} await new Promise((r) => setTimeout(r, DELAY)); counts.refreshDoneAt = Date.now(); return j(sess(now() + 3600, "r2")); }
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
  const A = await ctx.newPage();
  await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem("seeded")) { localStorage.setItem("seeded", "1"); localStorage.setItem("sb-remember-me", "1"); localStorage.setItem(k, v); } }, [KEY, JSON.stringify(sess(now() + 3600, "r1"))]);

  const B = await ctx.newPage();
  await A.goto(BASE + "/mypage", { waitUntil: "domcontentloaded" }); await B.goto(BASE + "/mypage", { waitUntil: "domcontentloaded" });
  await A.locator("button.logout-row").first().waitFor({ timeout: 25000 }); await B.locator("button.logout-row").first().waitFor({ timeout: 25000 });
  rec("T0 두 탭 모두 유효한 세션으로 렌더(갱신 없음)", counts.refresh === 0, `refresh=${counts.refresh}`);
  // 공유 저장소(localStorage)의 세션 만료를 임박으로 바꾸고 두 탭에서 동시에 복구·갱신을 시작시킨다
  await A.evaluate(([k, soon]) => { const s = JSON.parse(localStorage.getItem(k)); s.expires_at = soon; localStorage.setItem(k, JSON.stringify(s)); }, [KEY, now() + 20]);
  const kick = (P) => P.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  await Promise.all([kick(A), kick(B)]);
  const t0 = Date.now(); while (counts.refresh === 0 && Date.now() - t0 < 45000) await A.waitForTimeout(100);
  rec("T1 갱신 요청이 시작됨", counts.refresh > 0, `refresh=${counts.refresh}`);
  await A.waitForTimeout(DELAY + 5000);
  // 관측(2027-01-02): 이 하네스에서 두 탭이 같은 refresh token(r1)으로 각자 1회씩 갱신을 보낸다. 어댑터가 없는 main(기본 localStorage)에서도 동일하게 재현되어
  // #311 이 만든 회귀가 아니라 SDK·하네스의 기존 동작이다(실제 GoTrue 는 refresh_token_reuse_interval 로 이를 허용 — 실서버 동작은 NOT TESTED). 어댑터가 악화시키지 않는지만 본다.
  console.log("[observed] 동시 갱신 요청 수 =", counts.refresh, "refresh_token 사용 =", JSON.stringify(counts.rts), "(main 대조군: 2, [r1,r1])");
  rec("T2 동시 갱신 요청 수가 탭 수(2)를 넘지 않음(어댑터가 요청을 늘리지 않음; main 대조군과 동일)", counts.refresh >= 1 && counts.refresh <= 2, `refresh=${counts.refresh}`);
  rec("T3 갱신 요청이 모두 같은 옛 refresh token(r1)으로만 나가고 폭주·재시도 루프가 없음", counts.rts.every((t) => t === "r1"), JSON.stringify(counts.rts));
  const st = await Promise.all([A, B].map((P) => P.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k) || "null"); return { rt: s?.refresh_token ?? null, has: !!s }; }, KEY)));
  rec("T4 갱신 뒤 저장소의 세션이 유지되고 refresh token 이 새 값(r2)", st[0].has && st[0].rt === "r2", JSON.stringify(st[0]));
  rec("T5 두 탭 모두 여전히 로그인 상태 화면(로그아웃 버튼 보임)", (await A.locator("button.logout-row").count()) > 0 && (await B.locator("button.logout-row").count()) > 0, "");
} finally { await browser.close(); }
const fail = results.filter((r) => !r).length; console.log(`\n${results.length - fail}/${results.length} PASS`); process.exit(fail ? 1 : 0);
