// 파일럿 브라우저 QA 공용 — 앱은 격리 게이트웨이를 바라보게 빌드한 next start(127.0.0.1:3217). 로컬 밖 요청은 모두 차단한다.
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { CFG } from "./env.mjs";

const require = createRequire(process.cwd() + "/package.json");
export const { chromium } = require("playwright");
export const BASE = process.env.BASE ?? "http://127.0.0.1:3217";
export const OUT = process.env.OUT ?? "test-results/pilot/browser";
mkdirSync(OUT, { recursive: true });
export const world = JSON.parse(readFileSync("test-results/pilot/world.json", "utf8"));
export const psql = (q) => execFileSync("docker", ["exec", "-i", CFG.dbContainer, "psql", "-U", "postgres", "-h", "127.0.0.1", "-At", "-v", "ON_ERROR_STOP=1"], { input: q }).toString().trim();
export const pageErrors = [];
export const external = new Set();

export async function session(browser, email, { viewport = { width: 390, height: 844 }, colorScheme = "light" } = {}) {
  const ctx = await browser.newContext({ viewport, colorScheme });
  await ctx.route("**/*", (r) => { const u = new URL(r.request().url()); if (["127.0.0.1", "localhost"].includes(u.hostname)) return r.continue(); external.add(u.hostname); return r.abort(); });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => pageErrors.push(`${email} ${page.url()}: ${String(e.message).slice(0, 160)}`));
  await page.goto(`${BASE}/login`);
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(CFG.password);
  await page.locator("button.login-submit").click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  await page.waitForTimeout(1000);
  return { ctx, page };
}
export const visit = async (page, path, ms = 2200) => { await page.goto(BASE + path, { waitUntil: "domcontentloaded" }); await page.waitForTimeout(ms); };
export const text = async (page) => (await page.locator("body").innerText()).replace(/\n{2,}/g, "\n");
