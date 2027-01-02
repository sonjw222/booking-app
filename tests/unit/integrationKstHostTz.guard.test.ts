// Issue #292(2027-01-02 재조사): Integration 테스트가 러너(UTC) 호스트 시간대로 "오늘의 요일·날짜"를 계산하면 KST 00:00~09:00 에 하루 어긋난다.
// 코드 줄에서 호스트 시간대 요일/날짜 API 를 쓰지 못하게 고정한다(주석은 제외). KST 계산은 setup.ts / 각 파일의 kstDow·kstDateStr 헬퍼를 쓴다.
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : p.endsWith(".ts") ? [p] : []; });
}
const files = walk("tests/integration");
const FORBIDDEN = /new Date\(\)\.(getDay|getDate|getHours|getMonth|getFullYear)\(\)/;

describe("tests/integration — 호스트 시간대 요일/날짜 금지", () => {
  it("대상 파일이 존재한다", () => { expect(files.length).toBeGreaterThan(20); });
  it("코드 줄에 new Date().getDay()/getDate()/… 가 없다(KST 헬퍼 사용)", () => {
    const hits: string[] = [];
    for (const f of files) readFileSync(f, "utf8").split("\n").forEach((l, i) => {
      const code = l.replace(/\/\/.*$/, "");
      if (FORBIDDEN.test(code)) hits.push(`${f}:${i + 1}`);
    });
    expect(hits).toEqual([]);
  });
});
