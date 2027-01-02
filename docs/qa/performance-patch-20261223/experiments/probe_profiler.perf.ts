/* 화면이 정상 데이터로 그려지는지(오류 화면이 아닌지) 확인하는 프로브. 결과: 콘솔 출력. PERF_N 규모. */
import { test } from "@playwright/test";
import { newContext, setup, throttle, type Role } from "./support";
import { PROFILER_HOOK_SCRIPT, installScale } from "./support_profiler";

const N = Number(process.env.PERF_N ?? 10);
const SCREENS: { name: string; route: string; role: Role }[] = [
  { name: "home", route: "/", role: "member" }, { name: "search", route: "/search", role: "member" },
  { name: "center", route: "/center/c-near", role: "member" }, { name: "reservation", route: "/reservation", role: "member" },
  { name: "cart", route: "/cart", role: "member" }, { name: "mypage", route: "/mypage", role: "member" },
  { name: "mgr-home", route: "/manager", role: "manager" }, { name: "mgr-members", route: "/manager/members", role: "manager" }, { name: "mgr-classes", route: "/manager/classes", role: "manager" },
];
test("probe", async ({ browser }) => {
  for (const s of SCREENS.filter((x) => !process.env.PERF_ONLY || x.name === process.env.PERF_ONLY)) {
    const ctx = await newContext(browser); await ctx.addInitScript(PROFILER_HOOK_SCRIPT);
    const page = await ctx.newPage(); await setup(page, s.role, { twoProfiles: false }); const sc = await installScale(page, { n: N });
    const errs: string[] = []; page.on("console", (m) => { if (m.type() === "error" && !/websocket/.test(m.text())) errs.push(m.text().slice(0, 140)); });
    await throttle(page); await page.goto(s.route, { waitUntil: "load" }); await page.waitForTimeout(3500);
    const info = await page.evaluate(() => ({ commits: (window as unknown as { __prof: { commits: unknown[] } }).__prof.commits.length, text: document.body.innerText.replace(/\s+/g, " ").slice(0, 260), items: document.querySelectorAll("button, a").length }));
    console.log(`## ${s.name} commits=${info.commits} btns=${info.items}\n  text: ${info.text}\n  unhandled: ${[...sc.unhandled].join(", ")}\n  errs: ${errs.slice(0, 3).join(" | ")}`);
    await ctx.close();
  }
});
