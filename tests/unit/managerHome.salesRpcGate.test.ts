// F1(2026-12-22) — 관리자 홈은 매출 조회 권한이 확인된 경우에만 manager_dashboard_summary RPC 를 호출한다(소스 계약).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const src = readFileSync(new URL("../../app/manager/page.tsx", import.meta.url), "utf8");

describe("관리자 홈 매출 RPC 게이트", () => {
  it("권한(canSeeMenu pass.sales.view) 확인 전·실패·없음이면 호출하지 않는다", () => {
    expect(src).toMatch(/const canSeeSales = !!activeCenterId && canSeeMenu\("pass\.sales\.view"\)/);
    const eff = src.slice(src.indexOf("useEffect(() => {\n    if (!canSeeSales"));
    expect(eff.slice(0, 200)).toMatch(/if \(!canSeeSales \|\| !activeCenterId\) return;/);
    // fetchDashboardSummary 는 이 게이트 뒤 한 곳에서만 호출
    expect(src.match(/fetchDashboardSummary\(/g)?.length).toBe(1);
    expect(src.indexOf("fetchDashboardSummary(activeCenterId")).toBeGreaterThan(src.indexOf("if (!canSeeSales || !activeCenterId) return;"));
  });
  it("결과는 센터·기간 키와 함께 저장하고 현재 키와 같을 때만 표시한다(센터·계정 전환 시 이전 매출 비표시)", () => {
    expect(src).toMatch(/const dashKey = `\$\{activeCenterId \?\? ""\}\|\$\{dashPeriod\}`/);
    expect(src).toMatch(/dashCur = canSeeSales && dashRes\?\.key === dashKey \? dashRes : null/);
    expect(src).not.toMatch(/setDash\(|setDashLoading\(|setDashError\(/);
  });
  it("매출 카드 렌더도 같은 권한으로 게이트된다", () => {
    expect(src).toMatch(/\{canSeeMenu\("pass\.sales\.view"\) && \(\s*<section className="manager-dashboard-block"/);
  });
});
