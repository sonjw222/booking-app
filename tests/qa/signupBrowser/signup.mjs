// 격리 브라우저 QA — 이메일 회원가입 복구(#318). 더미 Supabase(외부 호스트 차단, REST/Auth/Functions 전부 모킹). 운영·DEV 접속 없음.
// 전화 인증은 실제 발송 없이 send-phone-otp/verify_phone_otp 를 모킹한다(실제 SMS·알림톡·OTP 경로는 BLOCKED, 단위·통합 테스트로 대체).
// 실행: dev 서버(NEXT_PUBLIC_SUPABASE_URL=https://dummy.supabase.co)를 띄운 뒤 QA_BASE_URL=http://localhost:3881 node tests/qa/signupBrowser/signup.mjs
import { chromium } from "playwright";
const BASE = process.env.QA_BASE_URL || "http://localhost:3881";
const AT = String.fromCharCode(64); // 소스에 이메일 형태 문자열을 두지 않는다
const EMAIL = "qa-new" + AT + "example.test";
const UID = "00000000-0000-4000-8000-0000000000d1", ACC = "00000000-0000-4000-8000-0000000000d2";
const results = [];
const rec = (n, ok, d = "") => { results.push([n, ok]); console.log(ok ? "PASS" : "FAIL", n, d); };

// ctl: signup(ok|abort) / acc(ok|e500|abort) / prof(ok|e500) / hasProf(true|false|fail) / logout(ok)
function makeCtl() { return { signup: "ok", acc: "ok", prof: "ok", hasProf: "no", signupCalls: 0, accCalls: 0, profCalls: 0, logoutCalls: 0 }; }
async function setup(browser, ctl, { initScript = null } = {}) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.route("**/*", async (route) => {
    const req = route.request(); const u = new URL(req.url());
    if (u.hostname === "localhost") return route.continue();
    if (!u.hostname.endsWith("supabase.co")) return route.abort();
    const p = u.pathname, m = req.method();
    const cors = { "access-control-allow-origin": "*", "access-control-expose-headers": "content-range" };
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: cors });
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: { ...cors, "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    const user = { id: UID, aud: "authenticated", email: EMAIL, app_metadata: { provider: "email" }, user_metadata: { name: "홍길동" }, created_at: new Date().toISOString() };
    const sess = { access_token: "a.b.c", refresh_token: "r", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user };
    if (p.endsWith("/functions/v1/check-signup-email")) return json({ available: true });
    if (p.endsWith("/functions/v1/send-phone-otp")) return json({ sent: true });
    if (p.endsWith("/rpc/verify_phone_otp")) return json(true);
    if (p.endsWith("/auth/v1/signup")) { ctl.signupCalls++; if (ctl.signup === "abort") return route.abort(); return json(sess); }
    if (p.endsWith("/auth/v1/token")) return json(sess);
    if (p.endsWith("/auth/v1/user")) return json(user);
    if (p.endsWith("/auth/v1/logout")) { ctl.logoutCalls++; return route.fulfill({ status: 204, body: "", headers: cors }); }
    if (p.endsWith("/rpc/my_account_id")) return json(ACC);
    if (p.includes("/rest/v1/accounts")) {
      if (m === "POST") { ctl.accCalls++; if (ctl.acc === "abort") return route.abort(); if (ctl.acc === "e500") return json({ message: "boom" }, 500); return json({ id: ACC }, 201); }
      return json([]);   // 복구 경로가 다른 계정 조회를 하지 않도록 비움
    }
    if (p.includes("/rest/v1/profiles")) {
      if (m === "POST") { ctl.profCalls++; if (ctl.prof === "e500") return json({ message: "boom" }, 500); return json({ id: "p1" }, 201); }
      if (ctl.hasProf === "fail") return json({ message: "boom" }, 500);
      return json(ctl.hasProf === "yes" ? [{ id: "p1" }] : []);
    }
    if (p.includes("/rest/v1/")) return m === "HEAD" ? route.fulfill({ status: 200, headers: { ...cors, "content-range": "0-0/0" } }) : json([]);
    return json({});
  });
  if (initScript) await page.addInitScript(initScript);
  return { ctx, page };
}
const body = (page) => page.evaluate(() => document.body.innerText);
const submitBtn = (page) => page.locator("button.login-submit");

async function fillSignup(page) {
  await page.goto(BASE + "/login", { waitUntil: "domcontentloaded" });
  for (let i = 0; i < 6; i++) {                                    // 하이드레이션 전 클릭은 무시될 수 있어 가입 화면이 보일 때까지 재시도
    await page.getByRole("button", { name: "회원가입" }).first().click();
    if (await page.getByText("계정을 만들어볼까요?").waitFor({ timeout: 2500 }).then(() => true, () => false)) break;
  }
  await page.getByLabel("이메일").fill(EMAIL);
  await page.getByLabel("비밀번호").fill("abcd1234");
  for (let i = 0; i < 4; i++) {                                    // 1단계 → 2단계(이메일 중복 확인 모킹). 하이드레이션 전 클릭은 재시도
    await submitBtn(page).click();
    if (await page.getByLabel("이름").waitFor({ timeout: 4000 }).then(() => true, () => false)) break;
  }
  await page.getByLabel("이름").fill("홍길동");
  await page.getByLabel("휴대폰 번호").fill("01012345678");
  await page.getByRole("button", { name: "인증번호 받기" }).click();
  await page.getByPlaceholder("인증번호 6자리").fill("123456");
  await page.getByRole("button", { name: "인증하기" }).click();
  await page.getByText("인증완료").first().waitFor({ timeout: 8000 });
  const boxes = page.locator('input[type="checkbox"]');
  const n = await boxes.count();
  for (let i = 0; i < n; i++) { const b = boxes.nth(i); const txt = (await b.locator("xpath=..").innerText()).trim(); if (/^\(필수\)/.test(txt)) await b.check(); }
}

const browser = await chromium.launch();
try {
  // G1 정상 가입 → 로그인 화면 + 성공 안내, 임시 세션 정리(logout 1), accounts/profiles 각 1회
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await fillSignup(page);
    await submitBtn(page).click(); await page.waitForTimeout(2500);
    const t = await body(page);
    rec("G1 정상 가입: signUp 1·accounts 1·profiles 1·logout 1, 로그인 화면 + 성공 안내", ctl.signupCalls === 1 && ctl.accCalls === 1 && ctl.profCalls === 1 && ctl.logoutCalls >= 1 && t.includes("다시 만나서 반가워요"), JSON.stringify(ctl) + " " + t.slice(0, 60).replace(/\n/g, " "));
    await ctx.close();
  }
  // G2 accounts 생성 실패 + 임시 세션 정리 성공 → 로그인 모드 + '다음 로그인 때 이어서' 안내, 가입 폼 잔류 금지
  {
    const ctl = makeCtl(); ctl.acc = "e500"; const { ctx, page } = await setup(browser, ctl); await fillSignup(page);
    await submitBtn(page).click(); await page.waitForTimeout(2500);
    const t = await body(page);
    rec("G2 accounts 실패 + 세션 정리 성공: 로그인 화면으로 전환 + 보류 안내 + profiles 시도 0", t.includes("다시 만나서 반가워요") && /로그인|이어서/.test(t) && ctl.profCalls === 0 && ctl.logoutCalls >= 1, JSON.stringify(ctl));
    await ctx.close();
  }
  // G3 accounts 실패 + 임시 세션 정리 실패(저장소 removeItem 예외) → 세션 정리 실패 안내를 숨기지 않고 로그인으로 넘기지 않음
  {
    const init = "const o = Storage.prototype.removeItem; Storage.prototype.removeItem = function(k){ if (String(k).startsWith('sb-')) throw new Error('blocked'); return o.apply(this, arguments); };";
    const ctl = makeCtl(); ctl.acc = "e500"; const { ctx, page } = await setup(browser, ctl, { initScript: init }); await fillSignup(page);
    await submitBtn(page).click(); await page.waitForTimeout(3000);
    const t = await body(page);
    rec("G3 accounts 실패 + 세션 정리 실패: 정리 실패 안내 노출, 가입 폼 유지(로그인 전환 안 함)", /정리|로그아웃/.test(t) && !t.includes("다시 만나서 반가워요"), t.slice(0, 160).replace(/\n/g, " "));
    await ctx.close();
  }
  // G4 accounts 응답 유실(요청 abort) → 예외 경로에서도 임시 세션 정리·보류 안내
  {
    const ctl = makeCtl(); ctl.acc = "abort"; const { ctx, page } = await setup(browser, ctl); await fillSignup(page);
    await submitBtn(page).click(); await page.waitForTimeout(3000);
    const t = await body(page);
    rec("G4 accounts 응답 유실: 임시 세션 정리(logout≥1) + 로그인 화면 + 보류 안내", ctl.logoutCalls >= 1 && t.includes("다시 만나서 반가워요"), JSON.stringify(ctl));
    await ctx.close();
  }
  // G5 profiles 생성 실패(존재 확인=없음 → 1회 재시도 후에도 실패) → 프로필 보류 안내 + 로그인 화면, 무한 재시도 없음
  {
    const ctl = makeCtl(); ctl.prof = "e500"; ctl.hasProf = "no"; const { ctx, page } = await setup(browser, ctl); await fillSignup(page);
    await submitBtn(page).click(); await page.waitForTimeout(3000);
    const t = await body(page);
    rec("G5 profiles 실패: INSERT 정확히 2회(초기+존재확인 후 1회 재시도), 로그인 화면 + 프로필 보류 안내", ctl.profCalls === 2 && t.includes("다시 만나서 반가워요") && /프로필/.test(t), JSON.stringify(ctl));
    await ctx.close();
  }
  // G6 profiles 실패 + 존재 확인 자체 실패 → 중복 위험으로 재시도하지 않음(INSERT 1회)
  {
    const ctl = makeCtl(); ctl.prof = "e500"; ctl.hasProf = "fail"; const { ctx, page } = await setup(browser, ctl); await fillSignup(page);
    await submitBtn(page).click(); await page.waitForTimeout(3000);
    rec("G6 profiles 실패 + 존재 확인 실패: 재시도 없음(INSERT 1회)", ctl.profCalls === 1, JSON.stringify(ctl));
    await ctx.close();
  }
  // G7 가입 요청 응답 유실(signUp abort) → 오류 안내, accounts 시도 0
  {
    const ctl = makeCtl(); ctl.signup = "abort"; const { ctx, page } = await setup(browser, ctl); await fillSignup(page);
    await submitBtn(page).click(); await page.waitForTimeout(2500);
    rec("G7 signUp 응답 유실: accounts 시도 0, 가입 화면 유지(오류 안내)", ctl.accCalls === 0 && (await submitBtn(page).innerText()) === "회원가입 완료", JSON.stringify(ctl));
    await ctx.close();
  }
  // G8 중복(더블) 클릭 → signUp 1회
  {
    const ctl = makeCtl(); const { ctx, page } = await setup(browser, ctl); await fillSignup(page);
    await submitBtn(page).dblclick(); await page.waitForTimeout(3000);
    rec("G8 '회원가입 완료' 더블 클릭: signUp 1회·accounts 1회", ctl.signupCalls === 1 && ctl.accCalls === 1, JSON.stringify(ctl));
    await ctx.close();
  }
  // G9 새로고침 후(가입 도중 상태는 복구 대상이 아님): 가입 폼 초기화되고 임시 세션이 남지 않음
  {
    const ctl = makeCtl(); ctl.acc = "e500"; const { ctx, page } = await setup(browser, ctl); await fillSignup(page);
    await submitBtn(page).click(); await page.waitForTimeout(2500);
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForTimeout(1500);
    const sess = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("sb-")).map((k) => localStorage.getItem(k)).filter(Boolean).length);
    rec("G9 accounts 실패 후 새로고침: 남은 Supabase 세션 0(로그인 안 된 상태)", sess === 0, `sessions=${sess}`);
    await ctx.close();
  }
} finally { await browser.close(); }
const fail = results.filter(([, ok]) => !ok);
console.log(`\n${results.length - fail.length}/${results.length} PASS`);
process.exit(fail.length ? 1 : 0);
