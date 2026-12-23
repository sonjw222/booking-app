/* 전역 CSS(약 271KB raw / 45KB gzip) 중 화면 진입 직후 실제로 매칭된 규칙 비율(Chromium CSS coverage). 스로틀 없음. 결과: logs/raw/csscov-<ts>.json
   주의: 상호작용(시트/모달) 전 상태 기준이라 "미사용"이 실제로는 시트에서 쓰일 수 있다 — 삭제 근거가 아니라 규모 추정용. */
import { test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { newContext, setup, type Role } from "./support";
import { installScale } from "./support_profiler";

const SCREENS: { id: string; route: string; role: Role }[] = [
  { id: "home", route: "/", role: "member" }, { id: "search", route: "/search", role: "member" }, { id: "center", route: "/center/c-near", role: "member" },
  { id: "products", route: "/products", role: "member" }, { id: "reservation", route: "/reservation", role: "member" }, { id: "cart", route: "/cart", role: "member" },
  { id: "mypage", route: "/mypage", role: "member" }, { id: "mgr-home", route: "/manager", role: "manager" }, { id: "mgr-members", route: "/manager/members", role: "manager" }, { id: "mgr-classes", route: "/manager/classes", role: "manager" },
];
test("css coverage", async ({ browser }) => {
  const out: { screen: string; totalKB: number; usedKB: number; usedPct: number }[] = [];
  const unionUsed = new Map<string, Set<number>>();
  for (const s of SCREENS) {
    const ctx = await newContext(browser); const page = await ctx.newPage();
    await setup(page, s.role, {}); await installScale(page, { n: 10 });
    await page.coverage.startCSSCoverage();
    await page.goto(s.route, { waitUntil: "load" }); await page.waitForTimeout(2500);
    const cov = await page.coverage.stopCSSCoverage();
    let total = 0, used = 0;
    for (const e of cov) {
      if (!e.url.includes("/_next/static/")) continue;
      total += e.text?.length ?? 0;
      const set = unionUsed.get(e.url) ?? new Set<number>(); unionUsed.set(e.url, set);
      for (const r of e.ranges) { used += r.end - r.start; for (let i = r.start; i < r.end; i += 1) set.add(i); }
    }
    out.push({ screen: s.id, totalKB: +(total / 1024).toFixed(1), usedKB: +(used / 1024).toFixed(1), usedPct: +((100 * used) / Math.max(total, 1)).toFixed(1) });
    await ctx.close();
  }
  let ut = 0; for (const set of unionUsed.values()) ut += set.size;
  const dir = path.resolve(__dirname, "../logs/raw"); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `csscov-${Date.now()}.json`), JSON.stringify({ meta: { at: new Date().toISOString(), note: "mock, no throttling, after load + 2.5s, no interactions" }, perScreen: out, unionUsedKBAcrossScreens: +(ut / 1024).toFixed(1) }, null, 1));
  console.log(JSON.stringify(out), "union", (ut / 1024).toFixed(1));
});
