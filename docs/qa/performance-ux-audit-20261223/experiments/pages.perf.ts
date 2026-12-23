/* 화면별 진입 시간 측정(cold/warm × N회). 결과는 logs/raw/pages-<timestamp>.json 으로 저장된다.
   PERF_RUNS(기본 5), PERF_ONLY(쉼표 구분 route 부분일치 필터)로 조정. */
import { test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { INIT_SCRIPT, MOCK_API_DELAY_MS, PROFILE, measureNav, newContext, setup, throttle, type NavResult, type Role } from "./support";

const RUNS = Number(process.env.PERF_RUNS ?? 5);
const ONLY = (process.env.PERF_ONLY ?? "").split(",").filter(Boolean);
const CLS = "/center/c-near/class/cls-1";

export const ROUTES: { route: string; role: Role; label: string }[] = [
  // A. 일반 회원 (게스트 = 로그인 전 공개 화면, member = 로그인 + 수강권 보유 목)
  { route: "/", role: "guest", label: "홈(비로그인)" },
  { route: "/", role: "member", label: "홈(회원)" },
  { route: "/category/%EC%9A%94%EA%B0%80", role: "member", label: "종목 카테고리(요가)" },
  { route: "/search", role: "member", label: "검색(초기)" },
  { route: "/center/c-near", role: "member", label: "센터 상세" },
  { route: CLS, role: "member", label: "수업 상세" },
  { route: "/reservation", role: "member", label: "예약 달력" },
  { route: "/my-reservations", role: "member", label: "내 예약" },
  { route: "/products", role: "member", label: "수강권 구매(상품 목록)" },
  { route: "/cart", role: "member", label: "장바구니" },
  { route: "/checkout", role: "member", label: "직접결제 주문(파라미터 없음: 빈 상태)" },
  { route: "/purchases", role: "member", label: "구매 내역" },
  { route: "/mypage", role: "member", label: "마이페이지" },
  { route: "/notifications", role: "member", label: "알림" },
  { route: "/settings/notifications", role: "member", label: "설정(알림)" },
  { route: "/settings/theme", role: "member", label: "설정(테마)" },
  // B. 센터 관리자 (manager 목: 센터 1개·오너, 나머지 데이터는 빈 응답 → 셸/번들/요청 패턴 측정, 실데이터 렌더 비용은 아님)
  { route: "/manager", role: "manager", label: "관리자 홈" },
  { route: "/manager/classes", role: "manager", label: "수업 관리" },
  { route: "/manager/members", role: "manager", label: "회원 목록" },
  { route: "/manager/orders", role: "manager", label: "주문 관리" },
  { route: "/manager/membership-rules", role: "manager", label: "수강권 관리(규칙)" },
  { route: "/manager/goods", role: "manager", label: "상품 관리" },
  { route: "/manager/sales", role: "manager", label: "매출 관리" },
  { route: "/manager/staff", role: "manager", label: "직원 관리" },
  { route: "/manager/settings", role: "manager", label: "센터 설정" },
  // C. 플랫폼 관리자
  { route: "/admin", role: "admin", label: "관리자 대시보드" },
  { route: "/admin/centers", role: "admin", label: "센터 목록(플랫폼)" },
  { route: "/admin/subscriptions", role: "admin", label: "구독 관리" },
];

test("화면별 진입 측정", async ({ browser }) => {
  const out: NavResult[] = [];
  for (const r of ROUTES.filter((x) => !ONLY.length || ONLY.some((o) => x.route.includes(o)))) {
    for (let run = 1; run <= RUNS; run++) {
      const ctx = await newContext(browser);
      await ctx.addInitScript(INIT_SCRIPT);
      const page = await ctx.newPage();
      await setup(page, r.role);
      const cdp = await throttle(page);
      await cdp.send("Performance.enable");
      try {
        out.push({ ...(await measureNav(page, cdp, r.route, r.role, "cold", run)) });
        out.push({ ...(await measureNav(page, cdp, r.route, r.role, "warm", run)) });
      } catch (e) {
        console.log("FAIL", r.route, String(e).slice(0, 200));
      }
      await ctx.close();
    }
    console.log("done", r.role, r.route);
  }
  const dir = path.resolve(__dirname, "../logs/raw"); fs.mkdirSync(dir, { recursive: true });
  const meta = { at: new Date().toISOString(), runs: RUNS, profile: PROFILE, mockApiDelayMs: MOCK_API_DELAY_MS, labels: Object.fromEntries(ROUTES.map((x) => [`${x.role}:${x.route}`, x.label])) };
  fs.writeFileSync(path.join(dir, `pages-${Date.now()}.json`), JSON.stringify({ meta, results: out }, null, 1));
});
