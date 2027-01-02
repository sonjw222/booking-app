// baseline(+선택 델타) 를 PGlite 에 적재한 뒤 snapshot.sql 을 실행해 JSON 으로 저장한다.
// 사용: node scripts/schema-drift/snapshotPglite.mjs <out.json> [추가 SQL 파일...]
import { readFileSync, writeFileSync } from "node:fs";
import { loadBaseline } from "./loadBaselinePglite.mjs";

const [out, ...extra] = process.argv.slice(2);
if (!out) { console.error("usage: snapshotPglite.mjs <out.json> [extra.sql...]"); process.exit(2); }
const { db, report } = await loadBaseline({ extra });
const bad = report.filter((r) => !r.ok);
if (bad.length) { console.error("적재 실패:", JSON.stringify(bad, null, 1)); process.exit(1); }
const sql = readFileSync(new URL("./snapshot.sql", import.meta.url), "utf8");
const r = await db.query(sql);
writeFileSync(out, JSON.stringify({ rows: r.rows }, null, 0));
console.log(`snapshot rows=${r.rows.length} → ${out}`);
