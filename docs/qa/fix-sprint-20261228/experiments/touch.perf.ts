/* 터치 영역(hit area) 측정(읽기 전용). 목 Supabase. env: PERF_PORT, TOUCH_OUT(출력 디렉터리), TOUCH_SCHEME(light|dark).
   유효 hit area = elementFromPoint 샘플링(의사요소 확장 포함). own coverage = 요소 자신의 시각 박스 중 자신이 히트되는 비율(이웃 가로채기 검출). */
import { test } from "@playwright/test";
import fs from "node:fs"; import path from "node:path";
import { setup, type Role } from "./support";
const OUT = process.env.TOUCH_OUT ?? "/tmp/touch-out"; const SCHEME = (process.env.TOUCH_SCHEME ?? "light") as "light" | "dark";
const ROUTES: [string, Role][] = [["/", "member"], ["/search", "member"], ["/reservation", "member"], ["/mypage", "member"], ["/mypage/calendar", "member"], ["/center/c-near", "member"], ["/category/" + encodeURIComponent("요가"), "member"], ["/my-reservations", "member"], ["/notifications", "member"], ["/cart", "member"], ["/checkout", "member"], ["/mypage/info", "member"], ["/settings/notifications", "member"], ["/settings/theme", "member"], ["/login", "guest"], ["/purchases", "member"], ["/legal", "guest"], ["/manager/classes", "manager"], ["/manager/class-revenue", "manager"], ["/manager", "manager"], ["/admin", "admin"]];
test("touch scan", async ({ browser }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const all: unknown[] = [];
  for (const [r, role] of ROUTES) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "ko-KR", colorScheme: SCHEME, deviceScaleFactor: 1 });
    const page = await ctx.newPage(); await setup(page, role);
    try { await page.goto(r, { waitUntil: "load", timeout: 30000 }); await page.waitForTimeout(2000); } catch {}
    const res = await page.evaluate(() => {
      const SEL = "button, a[href], [role=button], [role=tab], [role=switch], input:not([type=hidden]), select, textarea, label, summary";
      const vis = (e: Element) => { const b = e.getBoundingClientRect(); const s = getComputedStyle(e); return b.width > 0 && b.height > 0 && s.visibility !== "hidden" && s.display !== "none" && b.bottom > 0 && b.top < innerHeight + 4000; };
      const desc = (e: Element) => `${e.tagName.toLowerCase()}${typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(/\s+/).slice(0, 3).join(".") : ""}`;
      const els = [...document.querySelectorAll(SEL)].filter((e) => {
        if (!vis(e)) return false;
        if (e.tagName === "LABEL" && !(e as HTMLLabelElement).control) return false;
        if (e.tagName === "LABEL" && e.querySelector("button,a,input,select")) return false;
        return true;
      });
      const rows = els.map((e, i) => {
        const b = e.getBoundingClientRect(); const x0 = b.left, y0 = b.top;
        let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9, own = 0, tot = 0;
        const pad = 30; const step = 2;
        for (let y = Math.floor(y0 - pad); y <= y0 + b.height + pad; y += step) for (let x = Math.floor(x0 - pad); x <= x0 + b.width + pad; x += step) {
          if (x < 0 || y < 0 || x >= innerWidth) continue;
          const inside = x >= x0 && x <= x0 + b.width && y >= y0 && y <= y0 + b.height;
          // 스크롤 영역 밖 y는 elementFromPoint가 null
          if (y >= innerHeight) { continue; }
          const h = document.elementFromPoint(x, y); const hit = !!h && (e === h || e.contains(h));
          if (inside) { tot++; if (hit) own++; }
          if (hit) { minx = Math.min(minx, x); miny = Math.min(miny, y); maxx = Math.max(maxx, x); maxy = Math.max(maxy, y); }
        }
        const measurable = b.top >= 0 && b.bottom <= innerHeight;
        const hw = maxx > minx ? maxx - minx + step : 0, hh = maxy > miny ? maxy - miny + step : 0;
        return { i, d: desc(e), txt: (e.textContent ?? "").trim().slice(0, 12), x: Math.round(b.left), y: Math.round(b.top + scrollY), w: Math.round(b.width), h: Math.round(b.height), hitW: measurable ? Math.max(Math.round(hw), 0) : null, hitH: measurable ? Math.max(Math.round(hh), 0) : null, cov: tot ? +(own / tot).toFixed(2) : null, measurable };
      });
      return { rows, docH: document.documentElement.scrollHeight, docW: document.documentElement.scrollWidth };
    });
    all.push({ route: r, ...res });
    const slug = r === "/" ? "home" : r.slice(1).replace(/[^a-z0-9]+/gi, "_").slice(0, 30);
    await page.screenshot({ path: path.join(OUT, `${SCHEME}_${slug}.png`), fullPage: true });
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, `scan_${SCHEME}.json`), JSON.stringify(all, null, 1));
});
