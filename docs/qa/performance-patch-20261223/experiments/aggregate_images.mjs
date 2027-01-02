// logs/raw/images-<variant>-<photos>-*.json (최신) → 라우트별 중앙값 표(마크다운/CSV). 사용: node aggregate_images.mjs before after
import fs from "node:fs"; import path from "node:path";
const raw = path.resolve(import.meta.dirname, "../logs/raw"); const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };
const variants = process.argv.slice(2); const csv = ["variant,photos,route,imgRequests,imgKB,storageKB,iconKB,lcpMs_median,cls_median,runs"];
for (const v of variants) for (const ph of ["origin", "typical"]) {
  const f = fs.readdirSync(raw).filter((x) => x.startsWith(`images-${v}-${ph}-`)).sort().pop(); if (!f) continue;
  const rows = JSON.parse(fs.readFileSync(path.join(raw, f))).rows;
  for (const r of [...new Set(rows.map((x) => x.route))]) { const g = rows.filter((x) => x.route === r);
    csv.push([v, ph, r, med(g.map((x) => x.imgRequests)), med(g.map((x) => x.imgKB)).toFixed(1), med(g.map((x) => x.storageKB)).toFixed(1), med(g.map((x) => x.iconKB)).toFixed(1), med(g.map((x) => x.lcpMs)), med(g.map((x) => x.cls)).toFixed(4), g.length].join(",")); }
}
console.log(csv.join("\n"));
