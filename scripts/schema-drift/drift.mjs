// 운영 스냅샷 vs baseline 스냅샷 드리프트 보고 (저장된 JSON 끼리 비교 — 운영 접속 없음).
// 사용: node scripts/schema-drift/drift.mjs <prod.json> <base.json> [--known known.json] [--out report.md] [--fail-on-new]
import { readFileSync, writeFileSync } from "node:fs";
import { load, compare, render } from "./compare.mjs";
import { securityChecks, renderChecks } from "./checks.mjs";

const a = process.argv.slice(2);
const opt = (f) => (a.includes(f) ? a[a.indexOf(f) + 1] : null);
const files = a.filter((x, i) => !x.startsWith("--") && !["--known", "--out"].includes(a[i - 1]));
if (files.length < 2) { console.error("usage: drift.mjs <prod.json> <base.json> [--known f] [--out f] [--fail-on-new]"); process.exit(2); }
const known = JSON.parse(readFileSync(opt("--known") ?? new URL("./known-differences.json", import.meta.url), "utf8"));
const prod = load(files[0]), base = load(files[1]);
const r = compare(prod, base, known);
const md = [render(r), "", "### 운영 스냅샷", renderChecks(securityChecks(prod)), "", "### baseline 스냅샷", renderChecks(securityChecks(base))].join("\n");
console.log(md);
if (opt("--out")) writeFileSync(opt("--out"), md);
const fresh = ["prodOnly", "baseOnly", "changed"].reduce((n, k) => n + r[k].fresh.length, 0);
if (a.includes("--fail-on-new") && fresh) { console.error(`\n새 차이 ${fresh}건`); process.exit(1); }
