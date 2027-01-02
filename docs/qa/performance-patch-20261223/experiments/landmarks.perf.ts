/* A11Y 감사: 전체 라우트의 landmark 개수 + 스크린샷 (PERF_TAG=before|after, PERF_PORT). 목 Supabase, 운영 접속 없음. */
import { test } from "@playwright/test";
import fs from "node:fs"; import path from "node:path"; import { execSync } from "node:child_process";
import { setup, type Role } from "./support";
const TAG = process.env.PERF_TAG ?? "after";
const root = path.resolve(__dirname, "../../../..");
const routes = execSync("find app -name page.tsx", { cwd: root }).toString().trim().split("\n").map((f) => "/" + f.replace(/^app\//, "").replace(/\/?page\.tsx$/, "")).sort()
  .map((r) => r.replace("[id]", "c-near").replace("[classId]", "cls-1").replace("[label]", encodeURIComponent("요가")));
const SHOT = new Set(["/", "/search", "/cart", "/my-reservations", "/mypage", "/notifications", "/purchases", "/about", "/reservation", "/center/c-near", "/settings/theme", "/inquiries"]);
test("landmarks", async ({ browser }) => {
  const outDir = path.resolve(__dirname, ".."); const shotDir = path.join(outDir, "screenshots", "a11y"); fs.mkdirSync(shotDir, { recursive: true });
  const rows = ["route,role,main,role_main,banner,navigation,h1,url_after"];
  for (const r of routes) {
    const role: Role = r.startsWith("/admin") ? "admin" : r.startsWith("/manager") ? "manager" : (r.startsWith("/login") || r.startsWith("/reset-password")) ? "guest" : "member";
    const ctx = await browser.newContext({ viewport: { width: 412, height: 823 }, isMobile: true, locale: "ko-KR" });
    const page = await ctx.newPage(); await setup(page, role);
    try { await page.goto(r, { waitUntil: "load", timeout: 30000 }); await page.waitForTimeout(1800); } catch { /* record anyway */ }
    const c = await page.evaluate(() => ({ main: document.querySelectorAll("main").length, rm: document.querySelectorAll('[role="main"]').length, banner: document.querySelectorAll('header, [role="banner"]').length, nav: document.querySelectorAll('nav, [role="navigation"]').length, h1: document.querySelectorAll("h1").length }));
    rows.push([r, role, c.main, c.rm, c.banner, c.nav, c.h1, new URL(page.url()).pathname].join(","));
    await ctx.close();
    if (SHOT.has(r) && process.env.PERF_SHOTS !== "0") for (const [vp, w, h] of [["m", 412, 823], ["d", 1280, 800]] as const) for (const dark of [false, true]) {
      const c2 = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: dark ? "dark" : "light", isMobile: w < 768, locale: "ko-KR" });
      const p2 = await c2.newPage(); await setup(p2, role); await p2.goto(r, { waitUntil: "load" }); await p2.waitForTimeout(1800);
      await p2.screenshot({ path: path.join(shotDir, `${r.replace(/\W+/g, "_")}-${TAG}-${vp}${dark ? "-dark" : ""}.png`) }); await c2.close();
    }
  }
  fs.writeFileSync(path.join(outDir, `A11Y_LANDMARK_AUDIT_${TAG}.csv`), rows.join("\n") + "\n");
});
