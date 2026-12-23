/* 대표 화면 스크린샷(목 데이터 — 개인정보/운영 데이터 없음). 라이트/다크. 출력: ../screenshots */
import { test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { newContext, setup, type Role } from "./support";
const OUT = path.resolve(__dirname, "../screenshots"); 
const R: [string, Role, string][] = [["/", "member", "home"], ["/search", "member", "search"], ["/center/c-near", "member", "center"], ["/center/c-near/class/cls-1", "member", "class"], ["/reservation", "member", "reservation"], ["/my-reservations", "member", "my-reservations"], ["/products", "member", "products"], ["/cart", "member", "cart"], ["/mypage", "member", "mypage"], ["/notifications", "member", "notifications"], ["/settings/theme", "member", "settings-theme"], ["/manager", "manager", "manager-home"], ["/manager/classes", "manager", "manager-classes"], ["/manager/members", "manager", "manager-members"], ["/admin", "admin", "admin-home"]];
test("shots", async ({ browser }) => {
  fs.mkdirSync(OUT, { recursive: true }); const states: string[] = [];
  for (const theme of ["light", "dark"]) for (const [route, role, name] of R) {
    const ctx = await newContext(browser);
    await ctx.addInitScript((t) => localStorage.setItem("app_theme", t === "dark" ? "charcoal" : "light"), theme);
    const page = await ctx.newPage(); await setup(page, role, { manyCenters: false });
    await page.goto(route, { waitUntil: "load" }); await page.waitForTimeout(1800);
    await page.screenshot({ path: path.join(OUT, `${name}-${theme}.png`) });
    if (theme === "light") states.push(`${name}\t${page.url().replace(/^https?:\/\/[^/]+/, "")}\t${(await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 140)}`);
    await ctx.close();
  }
  fs.writeFileSync(path.resolve(__dirname, "../logs/screen-states.tsv"), states.join("\n"));
});
