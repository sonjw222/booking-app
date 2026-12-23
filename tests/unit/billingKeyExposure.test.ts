// F3(2026-12-22) — 청구키(billing_key·billing_customer_key)는 서버 전용 파일에서만 참조한다. 브라우저 코드가 center_subscriptions 를 select("*") 로 읽지도 않는다
// (서버 SQL 이 authenticated 의 청구키 컬럼 SELECT 를 회수해도 화면이 깨지지 않게 하는 계약).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..", "..");
function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === "node_modules" || n === ".next" || n.startsWith(".")) continue;
    const p = join(dir, n); const s = statSync(p);
    if (s.isDirectory()) walk(p, out); else if (/\.(ts|tsx)$/.test(n)) out.push(p);
  }
  return out;
}
const files = [...walk(join(ROOT, "app")), ...walk(join(ROOT, "lib"))].filter((f) => !/\.test\.tsx?$/.test(f));
const rel = (f: string) => relative(ROOT, f).replaceAll("\\", "/");
// 서버(service_role) 전용 경로 — 청구키를 읽고 쓰는 곳
const SERVER_ONLY = [/^app\/api\/billing\//, /^lib\/payments\/server\//];
const isServerOnly = (r: string) => SERVER_ONLY.some((re) => re.test(r));

describe("청구키 컬럼 노출 계약", () => {
  it("billing_key·billing_customer_key 문자열은 서버 전용 경로에만 있다", () => {
    const offenders = files.map(rel).filter((r) => !isServerOnly(r) && /billing_key|billing_customer_key|\.billingKey\b/.test(readFileSync(join(ROOT, r), "utf8")));
    // 주석만 언급하는 파일(lib/centerSubscription.ts 의 설명)은 허용 목록으로 명시 — 코드 사용이 아님
    const commentOnly = new Set(["lib/centerSubscription.ts"]);
    for (const r of offenders) {
      if (commentOnly.has(r)) {
        const code = readFileSync(join(ROOT, r), "utf8").split("\n").filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l)).join("\n");
        expect(code, `${r} 코드에 청구키 컬럼 사용`).not.toMatch(/billing_key|billing_customer_key/);
      } else {
        expect.soft(r, "서버 전용 경로 밖에서 청구키 컬럼 참조").toBe("(none)");
      }
    }
  });
  it("브라우저 코드는 center_subscriptions 를 select(\"*\")/인자 없는 select() 로 읽지 않는다", () => {
    for (const r of files.map(rel).filter((x) => !isServerOnly(x))) {
      const src = readFileSync(join(ROOT, r), "utf8");
      for (const m of src.matchAll(/from\(\s*["']center_subscriptions["']\s*\)\s*\.\s*select\(([^)]*)\)/g)) {
        expect(m[1].trim(), `${r}: center_subscriptions select 인자`).not.toMatch(/^(["']\*["'])?$/);
      }
    }
  });
  it("화면용 조회 컬럼 목록에 청구키가 없다(lib/centerSubscription.ts SELECT_COLUMNS)", () => {
    const src = readFileSync(join(ROOT, "lib/centerSubscription.ts"), "utf8");
    const m = src.match(/const SELECT_COLUMNS =([\s\S]*?);\n/);
    expect(m).not.toBeNull();
    expect(m![1]).not.toMatch(/billing_key|billing_customer_key/);
  });
  it("청구키를 읽는 서버 코드는 service_role 클라이언트만 쓴다(charge-due·confirm)", () => {
    for (const f of ["app/api/billing/charge-due/route.ts", "app/api/billing/confirm/route.ts"]) {
      expect(readFileSync(join(ROOT, f), "utf8")).toMatch(/SUPABASE_SERVICE_ROLE_KEY/);
    }
  });
});
