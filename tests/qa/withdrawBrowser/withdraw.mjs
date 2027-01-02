// 격리 브라우저 QA — 회원탈퇴(#317) 상태 머신. 더미 Supabase(외부 호스트 차단, REST/Auth/Functions 전부 모킹). 운영·DEV 접속 없음.
// 실행: dev 서버(NEXT_PUBLIC_SUPABASE_URL=https://dummy.supabase.co)를 띄운 뒤 QA_BASE_URL=http://localhost:3881 node tests/qa/withdrawBrowser/withdraw.mjs
import { chromium } from "playwright";
const BASE = process.env.QA_BASE_URL || "http://localhost:3881";
const KEY = "sb-dummy-auth-token";
const AT = String.fromCharCode(64); // 소스에 이메일 형태 문자열을 두지 않는다
const UID1 = "00000000-0000-4000-8000-000000000001", UID2 = "00000000-0000-4000-8000-000000000002";
const ACC = "00000000-0000-4000-8000-0000000000a0";
const PHRASE = "탈퇴합니다";
const results = [];
const rec = (n, ok, d = "") => { results.push([n, ok]); console.log(ok ? "PASS" : "FAIL", n, d); };
const session = (uid) => JSON.stringify({ access_token: "a.b.c", refresh_token: "r", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user: { id: uid, aud: "authenticated", email: "qa" + AT + "example.test", app_metadata: { provider: "kakao" }, user_metadata: {} } });

// ctl.user: ok(존재)|gone(403 user_not_found)|net(네트워크 실패)|err500 / ctl.del: ok|e500|abort
function makeCtl() { return { user: "ok", uid: UID1, del: "ok", delCalls: 0, userCalls: 0, logoutCalls: 0 }; }
async function setup(browser, ctl, { uid = UID1, initScript = null, marker = null } = {}) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.route("**/*", async (route) => {
    const req = route.request(); const u = new URL(req.url());
    if (u.hostname === "localhost") return route.continue();
    if (!u.hostname.endsWith("supabase.co")) return route.abort();
    const p = u.pathname, m = req.method();
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*" } });
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    if (p.endsWith("/auth/v1/user")) {
      ctl.userCalls++;
      if (ctl.user === "gone") return json({ code: "user_not_found", error_code: "user_not_found", msg: "User from sub claim in JWT does not exist" }, 403);
      if (ctl.user === "net") return route.abort();
      if (ctl.user === "err500") return json({ msg: "boom" }, 500);
      return json({ id: ctl.uid, aud: "authenticated", email: "qa" + AT + "example.test", app_metadata: { provider: "kakao" }, user_metadata: {} });
    }
    if (p.endsWith("/auth/v1/logout")) { ctl.logoutCalls++; return route.fulfill({ status: 204, body: "", headers: { "access-control-allow-origin": "*" } }); }
    if (p.endsWith("/functions/v1/delete-account")) {
      ctl.delCalls++;
      if (ctl.del === "abort") return route.abort();
      if (ctl.del === "e500") return json({ error: "server" }, 500);
      return json({ ok: true });
    }
    if (p.endsWith("/rpc/my_account_id")) return json(ACC);
    const single = /pgrst\.object/.test(req.headers()["accept"] || "");
    const ACCROW = { id: ACC, auth_id: ctl.uid, phone: "01000000000", name: "홍길동", is_platform_admin: false, merged_into: null, deactivated_at: null };
    const PROFROW = { id: "00000000-0000-4000-8000-0000000000c0", account_id: ACC, name: "홍길동", is_primary: true, deleted_at: null };
    if (p.includes("/rest/v1/accounts")) return m === "GET" ? json(single ? ACCROW : [ACCROW]) : json([{ id: ACC }]);
    if (p.includes("/rest/v1/profiles") && m === "GET") return json(single ? PROFROW : [PROFROW]);
    if (p.includes("/rest/v1/")) return m === "HEAD" ? route.fulfill({ status: 200, headers: { "content-range": "0-0/0", "access-control-allow-origin": "*", "access-control-expose-headers": "content-range" } }) : json([]);
    return json({});
  });
  await page.addInitScript(([k, v, mk, ex]) => {
    try { if (!sessionStorage.getItem("__qa_init")) { localStorage.setItem(k, v); if (mk) localStorage.setItem("mwhabit.pendingWithdrawal", mk); sessionStorage.setItem("__qa_init", "1"); } } catch {}
    if (ex) { try { new Function(ex)(); } catch {} }
  }, [KEY, session(uid), marker, initScript]);
  return { ctx, page };
}
const body = (page) => page.evaluate(() => document.body.innerText);
const danger = (page) => page.locator("button.danger-btn");
const fillPhrase = async (page) => { await page.getByPlaceholder(`확인을 위해 "${PHRASE}" 입력`).fill(PHRASE); };
const open = async (page) => { await page.goto(BASE + "/mypage/info", { waitUntil: "domcontentloaded" }); await page.waitForSelector("button.danger-btn", { timeout: 15000 }); };
const marker = (page) => page.evaluate(() => localStorage.getItem("mwhabit.pendingWithdrawal"));

const browser = await chromium.launch();
try {
  // W1 정상 탈퇴 → /login?withdrawn=1, 로컬 세션 제거
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await open(page);
    await fillPhrase(page); await danger(page).click();
    await page.waitForURL(/\/login/, { timeout: 15000 }).catch(() => {}); await page.waitForLoadState("load").catch(() => {}); await page.waitForTimeout(800);
    const sess = await page.evaluate((k) => localStorage.getItem(k), KEY);
    rec("W1 정상 탈퇴: delete-account 1회, /login?withdrawn=1 이동, 로컬 세션 제거", ctl.delCalls === 1 && /withdrawn=1/.test(page.url()) && !sess, `calls=${ctl.delCalls} url=${page.url()} sess=${!!sess}`);
    await ctx.close();
  }
  // W2 서버 500 + 사용자 존재 확인 → 재시도 안내, 마커 없음, 버튼 재사용 가능
  {
    const ctl = makeCtl(); ctl.del = "e500"; const { ctx, page } = await setup(browser, ctl); await open(page);
    await fillPhrase(page); await danger(page).click(); await page.waitForTimeout(1500);
    const t = await body(page);
    rec("W2 서버 500 + 사용자 존재 확인: '같은 버튼으로 다시 시도' 안내, 잠금 아님, 마커 없음", t.includes("다시 시도하면 이어서 처리돼요") && (await danger(page).innerText()) === "탈퇴하기" && !(await marker(page)), t.slice(-120).replace(/\n/g, " "));
    ctl.del = "ok"; await danger(page).click(); await page.waitForURL(/\/login/, { timeout: 15000 }).catch(() => {}); await page.waitForLoadState("load").catch(() => {}); await page.waitForTimeout(800);
    rec("W2b 재시도 성공 시 정상 종료", /\/login/.test(page.url()) && ctl.delCalls === 2, `calls=${ctl.delCalls}`);
    await ctx.close();
  }
  // W3 서버 500 + 상태 확인 실패(네트워크) → unknown 잠금, 재요청 차단, 마커 기록
  {
    const ctl = makeCtl(); ctl.del = "e500"; const { ctx, page } = await setup(browser, ctl); await open(page); ctl.user = "net";
    await fillPhrase(page); await danger(page).click(); await page.waitForTimeout(2500);
    const t = await body(page); const btn = await danger(page).innerText();
    rec("W3 500 + 상태 확인 실패: 결과 불명 잠금('상태 확인' 버튼), 안내 문구", btn === "상태 확인" && t.includes("확인하지 못했어요"), `btn=${btn}`);
    rec("W3b 잠금 표식(uid·시각) 기록", !!(await marker(page)) && (await marker(page)).includes(UID1));
    const before = ctl.delCalls; await danger(page).click(); await page.waitForTimeout(1500);
    rec("W3c 잠금 중 버튼은 상태 확인만 수행 — delete-account 재호출 0회", ctl.delCalls === before, `calls ${before}→${ctl.delCalls}`);
    await ctx.close();
  }
  // W4 응답 유실(요청 abort) + 서버 확인이 user_not_found → 탈퇴 완료로 처리
  {
    const ctl = makeCtl(); ctl.del = "abort"; const { ctx, page } = await setup(browser, ctl); await open(page); ctl.user = "gone";
    await fillPhrase(page); await danger(page).click(); await page.waitForURL(/\/login/, { timeout: 15000 }).catch(() => {}); await page.waitForLoadState("load").catch(() => {}); await page.waitForTimeout(800);
    rec("W4 응답 유실 + GoTrue 403 user_not_found: 탈퇴 완료로 확인하고 로컬 정리 후 /login 이동", /\/login/.test(page.url()) && !(await page.evaluate((k) => localStorage.getItem(k), KEY)), `url=${page.url()}`);
    await ctx.close();
  }
  // W5 결과 불명 상태에서 새로고침 → 마커로 잠금 복원, 탈퇴 재요청 없음. 이후 상태 확인이 gone 이면 종료
  {
    const ctl = makeCtl(); ctl.del = "e500"; const { ctx, page } = await setup(browser, ctl); await open(page); ctl.user = "net";
    await fillPhrase(page); await danger(page).click(); await page.waitForTimeout(2500);
    const calls0 = ctl.delCalls; ctl.user = "ok";
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector("button.danger-btn"); await page.waitForTimeout(1500);
    rec("W5 새로고침 후에도 잠금 복원('상태 확인' 버튼)", (await danger(page).innerText()) === "상태 확인", await danger(page).innerText());
    await danger(page).click(); await page.waitForTimeout(1500);
    const t = await body(page);
    rec("W5b 상태 확인: 사용자 존재 → '아직 탈퇴가 완료되지 않았어요' + 잠금 해제(탈퇴하기), delete-account 호출 증가 없음", t.includes("아직 탈퇴가 완료되지 않았어요") && (await danger(page).innerText()) === "탈퇴하기" && ctl.delCalls === calls0, `calls ${calls0}→${ctl.delCalls}`);
    await ctx.close();
  }
  // W6 잠금 중 다른 계정으로 전환된 세션 → changed 안내, 그 계정은 로그아웃하지 않음
  {
    const ctl = makeCtl(); ctl.del = "e500"; const { ctx, page } = await setup(browser, ctl); await open(page); ctl.user = "net";
    await fillPhrase(page); await danger(page).click(); await page.waitForTimeout(2500);
    // 다른 계정 세션으로 교체(같은 탭) 후 상태 확인
    ctl.user = "ok"; ctl.uid = UID2;
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, session(UID2)]);
    const lo = ctl.logoutCalls; await danger(page).click(); await page.waitForTimeout(2000);
    const t = await body(page); const sess = await page.evaluate((k) => localStorage.getItem(k), KEY);
    rec("W6 다른 계정으로 전환: '탈퇴를 요청한 계정과 지금 로그인된 계정이 달라' 안내, 현재 세션 유지·로그아웃 요청 0", t.includes("계정이 달라") && !!sess && ctl.logoutCalls === lo, `logout ${lo}→${ctl.logoutCalls} sess=${!!sess}`);
    await ctx.close();
  }
  // W7 동일 요청 중복 클릭 → delete-account 1회
  {
    const ctl = makeCtl(); ctl.del = "e500"; const { ctx, page } = await setup(browser, ctl); await open(page);
    await fillPhrase(page); await danger(page).dblclick(); await page.waitForTimeout(2000);
    rec("W7 중복(더블) 클릭: delete-account 1회만", ctl.delCalls === 1, `calls=${ctl.delCalls}`);
    await ctx.close();
  }
  // W8 24시간 잠금 만료 전후 — 마커 주입 후 진입
  for (const [label, ageH, expectLock] of [["23시간 전(만료 전)", 23, true], ["25시간 전(만료 후)", 25, false]]) {
    const ctl = makeCtl(); const mk = JSON.stringify({ uid: UID1, at: Date.now() - ageH * 3600 * 1000 });
    const { ctx, page } = await setup(browser, ctl, { marker: mk }); await open(page); await page.waitForTimeout(1500);
    const btn = await danger(page).innerText();
    rec(`W8 잠금 표식 ${label}: ${expectLock ? "잠금 유지" : "잠금 없음"}`, expectLock ? btn === "상태 확인" : btn === "탈퇴하기", `btn=${btn}`);
    await ctx.close();
  }
  // W9 탈퇴 완료 후 로컬 정리 실패(저장소 removeItem 예외) → '로그아웃 다시 시도' + 탈퇴 API 재호출 금지
  {
    const ctl = makeCtl();
    const init = "const o = Storage.prototype.removeItem; Storage.prototype.removeItem = function(k){ if (String(k).startsWith('sb-')) throw new Error('blocked'); return o.apply(this, arguments); };";
    const { ctx, page } = await setup(browser, ctl, { initScript: init }); await open(page);
    await fillPhrase(page); await danger(page).click(); await page.waitForTimeout(3000);
    const t = await body(page); const btn = await danger(page).innerText();
    rec("W9 탈퇴 완료 + 로컬 정리 실패: 완료 안내(탈퇴 재요청 불필요) + '로그아웃 다시 시도' 버튼", t.includes("탈퇴는 완료됐지만") && btn === "로그아웃 다시 시도", `btn=${btn} url=${page.url()}`);
    const c0 = ctl.delCalls; await danger(page).click(); await page.waitForTimeout(1500);
    rec("W9b 다시 시도 시 delete-account 재호출 0회", ctl.delCalls === c0, `calls ${c0}→${ctl.delCalls}`);
    await ctx.close();
  }
} finally { await browser.close(); }
const fail = results.filter(([, ok]) => !ok);
console.log(`\n${results.length - fail.length}/${results.length} PASS`);
process.exit(fail.length ? 1 : 0);
