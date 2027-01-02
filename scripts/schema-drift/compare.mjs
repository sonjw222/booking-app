// 두 스냅샷(JSON {rows:[{k,key,val}]}) 을 비교해 차이 보고서를 출력한다. 운영 접속 불필요(저장된 메타데이터끼리 비교).
// 사용: node scripts/schema-drift/compare.mjs <prod.json> <base.json> [--known known.json] [--json out.json] [--fail-on-new]
// 의미: prodOnly = 운영에만 있음, baseOnly = baseline 에만 있음, changed = 둘 다 있으나 정의 상이.
//       known.json 에 적힌 (kind,key) 는 "알려진 차이"로 분리한다(새 차이만 실패 처리 가능).
import { readFileSync, writeFileSync } from "node:fs";

export function load(path) {
  const t = readFileSync(path, "utf8");
  const d = JSON.parse(t.slice(t.indexOf("{")));
  return d.rows ?? d;
}
const norm = (k, v) => {
  let s = String(v ?? "");
  s = s.replace(/"public"\./g, "").replace(/\bpublic\./g, "").replace(/\s+/g, " ").trim();
  // aclitem 배열의 나열 순서는 의미 없음 → 정렬해서 비교
  s = s.replace(/acl=\{([^}]*)\}/g, (_, body) => `acl={${body.split(",").sort().join(",")}}`);
  // 함수 ACL 이 NULL(기본) 이면 "소유자 + PUBLIC 실행" 과 같은 뜻 → 같은 표기로
  if (k === "function") s = s.replace(/\|acl=\|src=/, "|acl={=X/postgres,postgres=X/postgres}|src=").replace(/acl=\{=X\/postgres,postgres=X\/postgres\}/, "acl={=X/postgres,postgres=X/postgres}");
  if (k === "extension") s = ""; // 버전 차이는 무시(존재 여부만 비교)
  return s;
};
export function compare(prodRows, baseRows, known = {}) {
  const idx = (rows) => new Map(rows.map((r) => [`${r.k}\u0000${r.key}`, norm(r.k, r.val)]));
  const P = idx(prodRows), B = idx(baseRows);
  const out = { prodOnly: [], baseOnly: [], changed: [] };
  for (const [id, v] of P) {
    if (!B.has(id)) out.prodOnly.push(id); else if (B.get(id) !== v) out.changed.push(id);
  }
  for (const id of B.keys()) if (!P.has(id)) out.baseOnly.push(id);
  const isKnown = (id) => { const [k, key] = id.split("\u0000"); return (known[k] ?? []).includes(key); };
  const split = (arr) => ({ known: arr.filter(isKnown), fresh: arr.filter((x) => !isKnown(x)) });
  const kinds = {};
  for (const [name, arr] of Object.entries(out)) {
    for (const id of arr) { const k = id.split("\u0000")[0]; (kinds[k] ??= { prodOnly: 0, baseOnly: 0, changed: 0 })[name]++; }
  }
  return { ...Object.fromEntries(Object.entries(out).map(([n, a]) => [n, split(a)])), kinds, totals: { prod: P.size, base: B.size } };
}
export function render(r, limit = 15) {
  const L = [];
  L.push(`# 스키마 드리프트 보고서 (운영 ${r.totals.prod}행 vs baseline ${r.totals.base}행)`);
  L.push("\n| 종류 | 운영에만 | baseline에만 | 정의 상이 |\n|---|---|---|---|");
  for (const [k, c] of Object.entries(r.kinds).sort()) L.push(`| ${k} | ${c.prodOnly} | ${c.baseOnly} | ${c.changed} |`);
  for (const [name, label] of [["prodOnly", "운영에만 있음"], ["baseOnly", "baseline에만 있음"], ["changed", "정의 상이"]]) {
    const { known, fresh } = r[name];
    L.push(`\n## ${label}: 새 차이 ${fresh.length}, 알려진 차이 ${known.length}`);
    for (const id of fresh.slice(0, limit)) L.push(`- ${id.replace("\u0000", " ")}`);
    if (fresh.length > limit) L.push(`- … 외 ${fresh.length - limit}건`);
  }
  return L.join("\n");
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const a = process.argv.slice(2);
  const opt = (f) => (a.includes(f) ? a[a.indexOf(f) + 1] : null);
  const [p, b] = a.filter((x) => !x.startsWith("--") && ![opt("--known"), opt("--json")].includes(x));
  const known = opt("--known") ? JSON.parse(readFileSync(opt("--known"), "utf8")) : {};
  const r = compare(load(p), load(b), known);
  console.log(render(r));
  if (opt("--json")) writeFileSync(opt("--json"), JSON.stringify(r));
  if (a.includes("--fail-on-new") && ["prodOnly", "baseOnly", "changed"].some((n) => r[n].fresh.length)) process.exit(1);
}
