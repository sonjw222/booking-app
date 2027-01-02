/* 요청 waterfall(시작/종료/직렬 깊이) 기록. 목 Supabase(고정 지연) 사용. 결과: logs/raw/waterfall-<ts>.json
   직렬 깊이 = 어떤 요청이 끝난 직후(<=40ms) 시작한 요청 체인의 최장 길이(데이터 의존성의 *후보* — 코드로 분류 필요). */
import { test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { INIT_SCRIPT, MOCK_API_DELAY_MS, PROFILE, newContext, setup, throttle, type Role } from "./support";

const RUNS = Number(process.env.PERF_RUNS ?? 3);
const SCREENS: { name: string; route: string; role: Role }[] = [
  { name: "홈(비로그인)", route: "/", role: "guest" },
  { name: "홈(회원)", route: "/", role: "member" },
  { name: "검색", route: "/search", role: "member" },
  { name: "센터 상세", route: "/center/c-near", role: "member" },
  { name: "예약 달력", route: "/reservation", role: "member" },
  { name: "마이페이지", route: "/mypage", role: "member" },
  { name: "관리자 홈", route: "/manager", role: "manager" },
  { name: "관리자 수업 관리", route: "/manager/classes", role: "manager" },
  { name: "관리자 회원 목록", route: "/manager/members", role: "manager" },
];

type Req = { key: string; start: number; end: number; status: number };
test("waterfall", async ({ browser }) => {
  const out: { name: string; route: string; role: Role; run: number; reqs: (Req & { level: number })[]; depth: number }[] = [];
  for (const s of SCREENS) for (let run = 1; run <= RUNS; run++) {
    const ctx = await newContext(browser); await ctx.addInitScript(INIT_SCRIPT);
    const page = await ctx.newPage(); await setup(page, s.role); await throttle(page);
    const reqs: Req[] = []; let t0 = 0;
    page.on("requestfinished", async (r) => {
      if (!/supabase\.co/.test(r.url()) || r.method() === "OPTIONS") return;
      const t = r.timing(); const u = new URL(r.url());
      reqs.push({ key: `${r.method()} ${u.pathname.replace("/rest/v1/", "")}${u.search ? "?" + u.search.slice(1, 70) : ""}`, start: t.startTime, end: t.startTime + t.responseEnd, status: (await r.response())?.status() ?? 0 });
    });
    t0 = Date.now();
    await page.goto(s.route, { waitUntil: "load" }); await page.waitForTimeout(2500);
    const base = Math.min(...reqs.map((r) => r.start), t0);
    const rel = reqs.map((r) => ({ ...r, start: Math.round(r.start - base), end: Math.round(r.end - base) })).sort((a, b) => a.start - b.start);
    const withLevel = rel.map((r, i) => {
      let lvl = 0;
      for (let j = 0; j < i; j++) { const p = rel[j]; if (r.start >= p.end - 5 && r.start - p.end <= 40) lvl = Math.max(lvl, (rel[j] as unknown as { level: number }).level + 1); }
      (r as unknown as { level: number }).level = lvl; return { ...r, level: lvl };
    });
    out.push({ ...s, run, reqs: withLevel, depth: withLevel.length ? Math.max(...withLevel.map((r) => r.level)) + 1 : 0 });
    await ctx.close();
  }
  const dir = path.resolve(__dirname, "../logs/raw"); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `waterfall-${Date.now()}.json`), JSON.stringify({ meta: { at: new Date().toISOString(), runs: RUNS, profile: PROFILE, mockApiDelayMs: MOCK_API_DELAY_MS }, screens: out }, null, 1));
});
