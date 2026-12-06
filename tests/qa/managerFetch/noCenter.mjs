/*
  Issue #274 Batch 4A 보강 QA — 센터가 없는 매니저 계정의 manager/page(센터 목록) 동작. 격리 로컬 Supabase 전용.
  스태프 계정(TEST_MANAGER_B)의 manager_centers 소속을 일시 suspended 로 바꿔 "센터 없음"을 만들고(격리 DB 한정), 끝나면 active 로 되돌린다.
  확인: 빈 상태 표시 · 무한 로딩 없음 · 오류 토스트 반복 없음 · 센터 목록 요청 수(반복 호출 없음) · 센터가 생긴 뒤(소속 복구) 새로고침으로 정상 진입.
  사용: ISO_ENV_FILE=<env> [BASE=http://127.0.0.1:3216] node tests/qa/managerFetch/noCenter.mjs
*/
import fs from "node:fs"; import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/package.json"); const { chromium } = require("playwright"); const { createClient } = require("@supabase/supabase-js");
const BASE = process.env.BASE ?? "http://127.0.0.1:3216";
const env = {}; for (const ln of fs.readFileSync(process.env.ISO_ENV_FILE, "utf8").split("\n")) { const m = /^([A-Z0-9_]+)=(.*)$/.exec(ln.trim()); if (m) env[m[1]] = m[2]; }
if (!/^http:\/\/127\.0\.0\.1:/.test(env.NEXT_PUBLIC_SUPABASE_URL)) { console.error("ABORT: 로컬 격리 Supabase 가 아님"); process.exit(1); }
const svc = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const user = (await svc.auth.admin.listUsers({ perPage: 200 })).data.users.find((x) => x.email === env.TEST_MANAGER_B_EMAIL);
const accId = (await svc.from("accounts").select("id").eq("auth_id", user.id).single()).data.id;
const setStatus = async (s) => { const r = await svc.from("manager_centers").update({ status: s }).eq("account_id", accId); if (r.error) throw r.error; };
const results = []; const pageErrors = []; const counts = { manager_centers: 0, other: 0 };
const OBS = (id, v) => console.log(`OBS ${id} ${JSON.stringify(v)}`);
const check = (id, name, ok, detail = "") => { results.push({ id, ok }); console.log(`${ok ? "PASS" : "FAIL"} ${id} ${name}${detail ? " — " + String(detail).slice(0, 200) : ""}`); };
const browser = await chromium.launch(); const c = await browser.newContext({ viewport: { width: 1100, height: 900 } });
await c.route("**/*", (r) => { const u = new URL(r.request().url()); if (!["127.0.0.1", "localhost"].includes(u.hostname)) return r.abort(); if (u.pathname.startsWith("/rest/v1/")) { if (u.pathname.includes("manager_centers")) counts.manager_centers++; else counts.other++; } return r.continue(); });
const p = await c.newPage(); p.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 160))); p.on("console", (m) => { if (m.type() === "error" && /Maximum update depth|Too many re-renders/i.test(m.text())) pageErrors.push(m.text().slice(0, 120)); });
await p.goto(`${BASE}/login`); await p.locator('input[type="email"]').fill(env.TEST_MANAGER_B_EMAIL); await p.locator('input[type="password"]').fill(env.TEST_MANAGER_B_PASSWORD); await p.locator("button.login-submit").click(); await p.waitForURL(`${BASE}/`, { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(1200);
try {
  await setStatus("suspended");
  counts.manager_centers = 0; counts.other = 0;
  await p.goto(`${BASE}/manager`); await p.waitForTimeout(3500);
  // 이 앱의 "센터 없는 매니저"는 lib/manager.ts(ACL-005)가 active 소속 0건이면 "매니저 권한이 없는 계정이에요" 오류로 막는다 → 오류 화면 + "다시 시도".
  // ("관리할 센터가 없어요" 빈 상태는 소속은 있지만 센터 행을 읽을 수 없는 경우에만 나온다.) 두 화면 모두 정상으로 본다.
  const t = await p.locator("body").innerText(); const errScreen = t.includes("관리 화면을 불러오지 못했어요") && t.includes("매니저 권한이 없는 계정이에요"); const emptyScreen = t.includes("관리할 센터가 없어요");
  const retryBtn = await p.getByRole("button", { name: "다시 시도" }).count(); const toasts = await p.locator(".error-toast").count();
  OBS("NC-1", { errScreen, emptyScreen, retryBtn, toasts, loading: /불러오는 중/.test(t) });
  check("NC-1", "센터 없는 계정: 안내 화면(오류 안내+다시 시도 또는 빈 상태) 표시, 무한 로딩·오류 토스트 없음", (errScreen && retryBtn === 1 || emptyScreen) && toasts === 0 && !/불러오는 중/.test(t), `err=${errScreen} empty=${emptyScreen} retry=${retryBtn} toasts=${toasts}`);
  const n0 = { ...counts }; await p.waitForTimeout(6000);
  OBS("NC-2", { before: n0, after: { ...counts } }); check("NC-2", "6초 유휴: 요청 반복 없음(추가 REST 요청 0)", counts.manager_centers === n0.manager_centers && counts.other === n0.other, `센터목록 요청 총 ${counts.manager_centers}회, 기타 ${counts.other}회`);
  OBS("NC-reqs", { manager_centers: n0.manager_centers, other: n0.other });
  await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(3000); const t2 = await p.locator("body").innerText();
  check("NC-3", "새로고침 후에도 같은 안내 화면 유지(크래시·오류 경계 없음)", (t2.includes("매니저 권한이 없는 계정이에요") || t2.includes("관리할 센터가 없어요")) && !/Application error/.test(t2));
  // 센터가 생긴 뒤: "다시 시도" 버튼으로(새로고침 없이) 정상 진입
  await setStatus("active"); const before2 = { ...counts }; await p.getByRole("button", { name: "다시 시도" }).first().click(); await p.waitForTimeout(3500); const t3 = await p.locator("body").innerText();
  OBS("NC-4", { ux: t3.includes("[UX] 격리 UX 시험 센터"), c2: t3.includes("[QA] 권한 센터 2"), still: t3.includes("매니저 권한이 없는 계정이에요"), reqs: { manager_centers: counts.manager_centers - before2.manager_centers } });
  check("NC-4", "센터 소속이 생긴 뒤 '다시 시도'(새로고침 없이): 센터 칩 표시·정상 진입, 오류 해제", (t3.includes("[UX] 격리 UX 시험 센터") || t3.includes("[QA] 권한 센터 2")) && !t3.includes("매니저 권한이 없는 계정이에요"));
} finally { await setStatus("active"); }
check("NC-err", "pageerror·무한 렌더링 경고 0건", pageErrors.length === 0, pageErrors.slice(0, 2).join(" | "));
await browser.close(); const f = results.filter((r) => !r.ok).length; console.log(`SUMMARY pass=${results.filter((r) => r.ok).length} fail=${f}`); process.exit(f ? 1 : 0);
