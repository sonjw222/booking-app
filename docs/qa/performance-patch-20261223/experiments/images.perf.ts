/* PERF-009 이미지 측정(목, 모바일 스로틀: Fast4G/CPU4x). 목 Storage 가 PII 없는 합성 픽스처를 Supabase public URL 형태로 응답한다.
   실제 Supabase/운영 Storage 접속 없음. 결과: logs/raw/images-<variant>-<ts>.json (PERF_VARIANT: before|after).
   (HTTP 캐시 재방문은 Playwright route 사용 시 비활성이라 측정 불가 → NOT_MEASURED, 헤더로 분석)
   PERF_PHOTOS: origin(휴대폰 원본급 4~5MB) | typical(800x600 124KB) — 목록/상세 사진 크기 시나리오. */
import { test } from "@playwright/test";
import fs from "node:fs"; import path from "node:path";
import { PROFILE, setup, INIT_SCRIPT } from "./support";

const VARIANT = process.env.PERF_VARIANT ?? "before"; const RUNS = Number(process.env.PERF_RUNS ?? 3);
const FIX = path.resolve(__dirname, "../image-fixtures");
const PHOTOS = process.env.PERF_PHOTOS ?? "origin";
const POOL = PHOTOS === "typical" ? ["small-photo-800x600.jpg"] : ["phone-landscape-4032x3024.jpg", "hires-landscape-4000x3000.jpg", "portrait-3024x4032.jpg", "exif-rotated-6-4032x3024.jpg"];
const json = (route: import("@playwright/test").Route, body: unknown) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-expose-headers": "*" }, body: JSON.stringify(body) });
const CENTERS = ["c-near", "c-mid", "c-far", "c-nocoord"].map((id, i) => ({ id, name: `센터 ${id}`, categories: ["요가"], intro: "소개", address: "서울", photo_url: `center-${i}-${POOL[i % POOL.length]}`, latitude: 37.57 + i * 0.01, longitude: 126.978, created_at: "2026-10-05T00:00:00Z" }));
const ROUTES: { name: string; url: string }[] = [
  { name: "home", url: "/" }, { name: "search", url: "/search" }, { name: "category-yoga", url: "/category/%EC%9A%94%EA%B0%80" }, { name: "center-detail", url: "/center/c-near" },
];
test(`images ${VARIANT}`, async ({ browser }) => {
  const rows: Record<string, unknown>[] = [];
  for (const rt of ROUTES) for (const pass of ["cold"] as const) for (let run = 1; run <= RUNS; run++) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: "ko-KR", timezoneId: "Asia/Seoul" });
    const page = await ctx.newPage(); await page.addInitScript(INIT_SCRIPT);
    await setup(page, "guest");
    // 목 Storage: 실제 Supabase public 객체와 같은 Cache-Control(max-age=3600)을 흉내낸다.
    const hits: Record<string, number> = {};
    await page.route("**/storage/v1/object/public/avatars/**", async (r) => {
      const key = decodeURIComponent(new URL(r.request().url()).pathname.split("/").pop()!); hits[key] = (hits[key] ?? 0) + 1;
      const f = key.replace(/^center-\d-/, "").replace(/^intro-\d-/, ""); const p = path.join(FIX, f);
      if (!fs.existsSync(p)) return r.fulfill({ status: 404, body: "" });
      const ct = f.endsWith(".png") ? "image/png" : f.endsWith(".webp") ? "image/webp" : f.endsWith(".gif") ? "image/gif" : "image/jpeg";
      await r.fulfill({ status: 200, contentType: ct, headers: { "cache-control": "public, max-age=3600", "access-control-allow-origin": "*" }, body: fs.readFileSync(p) });
    });
    await page.route("**/*.supabase.co/rest/v1/centers*", (r) => {
      const q = new URL(r.request().url()).searchParams; const idEq = q.get("id")?.replace("eq.", "");
      const wantsObject = (r.request().headers()["accept"] ?? "").includes("vnd.pgrst.object");
      if (idEq) { const c = CENTERS.find((x) => x.id === idEq); const row = c ? { ...c, phone: null, sns: null, intro_blocks: [{ type: "text", value: "소개 문단", html: "<p>소개 문단</p>" }, { type: "image", value: `intro-1-${POOL[0]}` }, { type: "image", value: `intro-2-${POOL[1 % POOL.length]}` }], pay_methods: null, review_point: 1000, status: "approved" } : null; return json(r, wantsObject ? row : row ? [row] : []); }
      return json(r, CENTERS);
    });
    const cdp = await ctx.newCDPSession(page); await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", PROFILE.net); await cdp.send("Emulation.setCPUThrottlingRate", { rate: PROFILE.cpuThrottle });
    const reqs: { url: string; bytes: number; status: number; fromCache: boolean }[] = [];
    page.on("requestfinished", async (rq) => { if (rq.resourceType() !== "image") return; let b = 0; try { const s = await rq.sizes(); b = s.responseBodySize + s.responseHeadersSize; } catch {} const resp = await rq.response(); reqs.push({ url: rq.url().replace(/^https?:\/\/[^/]+/, ""), bytes: b, status: resp?.status() ?? 0, fromCache: false }); });
    await page.goto(rt.url, { waitUntil: "load" });
    if (rt.name === "search") await page.fill("#discovery-search", "요가");
    await page.waitForTimeout(3500);
    const m = await page.evaluate(() => {
      const p = (window as unknown as { __perf: { lcp: number; cls: number } }).__perf;
      const imgs = Array.from(document.images).map((i) => ({ cls: String(i.className), src: i.currentSrc.replace(/^https?:\/\/[^/]+/, "").slice(0, 90), nat: `${i.naturalWidth}x${i.naturalHeight}`, shown: `${Math.round(i.getBoundingClientRect().width)}x${Math.round(i.getBoundingClientRect().height)}`, loading: i.loading, prio: i.getAttribute("fetchpriority") }));
      return { lcp: Math.round(p.lcp), cls: +p.cls.toFixed(4), imgs };
    });
    const total = reqs.reduce((a, b) => a + b.bytes, 0);
    rows.push({ variant: VARIANT, photos: PHOTOS, route: rt.name, pass, run, imgRequests: reqs.length, imgKB: +(total / 1024).toFixed(1), storageKB: +(reqs.filter((q) => /storage\/v1/.test(q.url)).reduce((a, b) => a + b.bytes, 0) / 1024).toFixed(1), iconKB: +(reqs.filter((q) => /\/icons\//.test(q.url)).reduce((a, b) => a + b.bytes, 0) / 1024).toFixed(1), status304: reqs.filter((q) => q.status === 304).length, lcpMs: m.lcp, cls: m.cls, reqs, imgs: m.imgs });
    await ctx.close();
  }
  const dir = path.resolve(__dirname, "../logs/raw"); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `images-${VARIANT}-${PHOTOS}-${Date.now()}.json`), JSON.stringify({ meta: { at: new Date().toISOString(), runs: RUNS, note: "MOCK Storage, synthetic fixtures; throttle Fast4G/CPU4x" }, rows }, null, 1));
});
