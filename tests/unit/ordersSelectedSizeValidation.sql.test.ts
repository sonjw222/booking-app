import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// 실제 동작은 격리 PostgreSQL 에서 시나리오로 확인했다(docs/qa/production-readiness-20270102/SELECTED_SIZE_VALIDATION.md).
// 이 정적 테스트는 옛 제안의 우회 결함(NULL 원소의 3값 논리)이 다시 들어오지 않게 파일 내용을 고정한다.
const sql = readFileSync("add_orders_selected_size_validation_20270102.sql", "utf8").split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
describe("add_orders_selected_size_validation_20270102.sql", () => {
  it("배열 비교에 `= any(` 를 쓰지 않는다(NULL 원소 우회) — unnest + exists 를 쓴다", () => {
    expect(sql).not.toMatch(/=\s*any\s*\(/i);
    expect(sql).toMatch(/exists\s*\(\s*select 1 from unnest\(v_valid\)/i);
  });
  it("NULL/공백 원소를 제거하고 trim 하며, 저장값을 정규화한다", () => {
    expect(sql).toMatch(/nullif\(btrim\(coalesce\(s, ''\)\), ''\) is not null/i);
    expect(sql).toMatch(/new\.selected_size := v_size/i);
  });
  it("상품 행 FOR SHARE, search_path=public, pg_temp, SECURITY DEFINER, anon/authenticated 실행 권한 회수", () => {
    expect(sql).toMatch(/for share/i);
    expect(sql).toMatch(/set search_path = public, pg_temp/i);
    expect(sql).toMatch(/security definer/i);
    expect(sql).toMatch(/revoke all on function public\.orders_validate_selected_size\(\) from public, anon, authenticated/i);
  });
  it("auth.uid() 게이트가 없다(service_role/cron 경로도 검증)", () => { expect(sql).not.toMatch(/auth\.uid\(\)/i); });
  it("기존 데이터를 수정/삭제하는 문장이 없다", () => { expect(sql).not.toMatch(/\b(update|delete)\s+(from\s+)?public\.(orders|products)\b/i); });
});
