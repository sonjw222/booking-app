/* A11Y 런타임 스캔(읽기 전용): 이름 없는 버튼/링크, 라벨 없는 입력, 44px 미만 터치 타겟, 가로 넘침. 목 Supabase. PERF_PORT. */
import { test } from "@playwright/test";
import fs from "node:fs"; import path from "node:path"; import { execSync } from "node:child_process";
import { setup, type Role } from "./support";
const root = path.resolve(__dirname, "../../../..");
const routes = execSync("find app -name page.tsx", { cwd: root }).toString().trim().split("\n").map((f) => "/" + f.replace(/^app\//, "").replace(/\/?page\.tsx$/, "")).sort()
  .map((r) => r.replace("[id]", "c-near").replace("[classId]", "cls-1").replace("[label]", encodeURIComponent("요가")));
test("a11y scan", async ({ browser }) => {
  const out: unknown[] = [];
  for (const r of routes) {
    const role: Role = r.startsWith("/admin") ? "admin" : r.startsWith("/manager") ? "manager" : (r.startsWith("/login") || r.startsWith("/reset-password")) ? "guest" : "member";
    const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, locale: "ko-KR" });
    const page = await ctx.newPage(); await setup(page, role);
    try { await page.goto(r, { waitUntil: "load", timeout: 30000 }); await page.waitForTimeout(1800); } catch {}
    const res = await page.evaluate(() => {
      const vis = (e: Element) => { const b = e.getBoundingClientRect(); const s = getComputedStyle(e); return b.width > 0 && b.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
      const name = (e: Element): string => {
        const al = e.getAttribute("aria-label"); if (al?.trim()) return al;
        const lb = e.getAttribute("aria-labelledby"); if (lb && document.getElementById(lb)?.textContent?.trim()) return "x";
        if ((e.textContent ?? "").trim()) return "x"; if (e.getAttribute("title")?.trim()) return "x";
        if (e.querySelector("img[alt]:not([alt=''])")) return "x"; if ((e as HTMLInputElement).value && e.tagName === "INPUT") return "x";
        return "";
      };
      const desc = (e: Element) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\s+/).slice(0, 3).join(".") : ""}`;
      const unnamed = [...document.querySelectorAll("button, a[href], [role=button]")].filter((e) => vis(e) && !name(e)).map(desc);
      const unlabeled = [...document.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea")].filter((e) => {
        if (!vis(e)) return false; const el = e as HTMLInputElement;
        return !(el.labels && el.labels.length) && !e.getAttribute("aria-label") && !e.getAttribute("aria-labelledby") && !e.getAttribute("title");
      }).map((e) => desc(e) + ((e as HTMLInputElement).placeholder ? `[ph=${(e as HTMLInputElement).placeholder.slice(0, 12)}]` : ""));
      const small = [...document.querySelectorAll("button, a[href], [role=button], input:not([type=hidden]), select")].filter((e) => { if (!vis(e)) return false; const b = e.getBoundingClientRect(); return b.height < 44 && b.width < 44 || b.height < 32; }).map((e) => { const b = e.getBoundingClientRect(); return `${desc(e)} ${Math.round(b.width)}x${Math.round(b.height)}`; });
      return { unnamed, unlabeled, small, overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    out.push({ route: r, role, ...res }); await ctx.close();
  }
  fs.writeFileSync(path.join(__dirname, "../a11y_scan_raw.json"), JSON.stringify(out, null, 1));
});
