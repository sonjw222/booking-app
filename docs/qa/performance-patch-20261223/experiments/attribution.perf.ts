/* 중복 요청 호출자 귀속(개발 서버 전용 — 함수 이름이 보존되어 CDP initiator 스택으로 호출자 식별).
   PERF_DEV=1 로 3419 포트 `next dev`를 띄운 뒤 실행. 임시 계측(console.log)은 실험 중에만 적용하고 제품 코드에는 남기지 않는다. */
import { test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { INIT_SCRIPT, newContext, setup, type Role } from "./support";

const TARGETS = [/rpc\/my_account_id/, /nicepay_review_access/, /is_platform_admin/, /auth\/v1\/user/];
const SCREENS: { route: string; role: Role }[] = [{ route: "/", role: "guest" }, { route: "/", role: "member" }, { route: "/search", role: "member" }, { route: "/reservation", role: "member" }, { route: "/manager/members", role: "manager" }];
test("attribution", async ({ browser }) => {
  const out: unknown[] = [];
  for (const s of SCREENS) {
    const ctx = await newContext(browser); await ctx.addInitScript(INIT_SCRIPT);
    const page = await ctx.newPage(); await setup(page, s.role);
    await page.addInitScript(() => { const f = window.fetch; window.fetch = function (this: Window, ...a: Parameters<typeof fetch>) { const u = String(a[0] instanceof Request ? a[0].url : a[0]); if (/my_account_id|auth\/v1\/user/.test(u)) console.log("[AUTHEVT] fetch " + u.split("/").slice(-1)[0] + " " + Math.round(performance.now())); return f.apply(this, a); } as typeof fetch; });
    const cdp = await ctx.newCDPSession(page); await cdp.send("Network.enable"); await cdp.send("Debugger.enable"); await cdp.send("Debugger.setAsyncCallStackDepth", { maxDepth: 32 });
    const rows: { target: string; t: number; frames: string[] }[] = []; const logs: string[] = [];
    cdp.on("Network.requestWillBeSent", (e) => {
      const url = e.request.url; if (!/supabase\.co/.test(url) || e.request.method === "OPTIONS") return;
      const t = TARGETS.find((x) => x.test(url)); if (!t) return;
      type St = { callFrames: { functionName: string; url: string; lineNumber: number }[]; parent?: St };
      const all: St["callFrames"] = []; for (let st = e.initiator.stack as St | undefined; st; st = st.parent) all.push(...st.callFrames);
      const frames = all.filter((f) => !/node_modules_%40supabase|node_modules_1r2c296/.test(f.url) || f.functionName).map((f) => `${f.functionName || "(anon)"}@${f.url.split("/").slice(-1)[0].slice(0, 30)}:${f.lineNumber}`).slice(0, 7);
      rows.push({ target: String(t).slice(1, 30), t: Math.round(e.timestamp * 1000 % 100000), frames });
    });
    page.on("console", (m) => { const x = m.text(); if (x.includes("[AUTHEVT]")) logs.push(x); });
    await page.goto(s.route, { waitUntil: "load" }); await page.waitForTimeout(3500);
    out.push({ ...s, requests: rows, authEvents: logs }); await ctx.close();
  }
  fs.writeFileSync(path.resolve(__dirname, "../logs/attribution-dev.json"), JSON.stringify(out, null, 1));
});
