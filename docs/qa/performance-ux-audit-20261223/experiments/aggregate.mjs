// logs/raw/pages-*.json → BASELINE.csv (+ journeys.csv, memory.csv). 사용: node aggregate.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const raw = path.join(here, "../logs/raw");
const latest = (prefix) => fs.readdirSync(raw).filter((f) => f.startsWith(prefix)).sort().pop();
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };
const rng = (a) => `${Math.min(...a)}-${Math.max(...a)}`;
const f = (n) => (Number.isFinite(n) ? Math.round(n * 10) / 10 : "NOT MEASURED");
const q = (s) => `"${String(s).replaceAll('"', '""')}"`;

// 여러 pages-*.json 을 병합한다. 같은 role:route 는 나중 파일이 앞 파일을 대체(목 수정 후 재측정분).
const pagesFiles = fs.readdirSync(raw).filter((f) => f.startsWith("pages-")).sort();
const pagesFile = pagesFiles.join("+");
const byKey = new Map(); let meta = null;
for (const pf of pagesFiles) { const j = JSON.parse(fs.readFileSync(path.join(raw, pf), "utf8")); meta = { ...(meta ?? j.meta), labels: { ...(meta?.labels ?? {}), ...j.meta.labels } }; const keys = new Set(j.results.map((r) => `${r.role}:${r.route}`)); for (const k of keys) byKey.set(k, j.results.filter((r) => `${r.role}:${r.route}` === k)); }
const results = [...byKey.values()].flat();
const groups = new Map();
for (const r of results) { const k = `${r.role}|${r.route}|${r.cache === "warm" ? "repeat" : r.cache}`; (groups.get(k) ?? groups.set(k, []).get(k)).push(r); }
const cols = ["screen", "role", "route", "entry", "runs", "ttfb_ms_med", "fcp_ms_med", "fcp_ms_range", "lcp_ms_med", "lcp_ms_range", "cls_med", "dcl_ms_med", "load_ms_med", "settled_ms_med(마지막 요청 종료)", "long_task_blocking_ms_med", "long_task_count_med", "inp", "api_requests_med", "dup_api_requests_med", "failed_requests_max", "page_transfer_KB_med", "js_transfer_KB_med", "js_requests_med", "css_transfer_KB_med", "img_requests_med", "img_transfer_KB_med", "dom_nodes_med", "js_heap_MB_med", "data_fidelity","console_errors_total", "console_warnings_total", "page_errors_total"];
const lines = [cols.join(",")];
for (const [k, rs] of groups) {
  const [role, route, entry] = k.split("|");
  const m = (key) => med(rs.map((r) => r[key]));
  lines.push([q(meta.labels[`${role}:${route}`] ?? route), role, q(route), entry, rs.length, f(m("ttfbMs")), f(m("fcpMs")), rng(rs.map((r) => r.fcpMs)), f(m("lcpMs")), rng(rs.map((r) => r.lcpMs)), f(m("cls")), f(m("dclMs")), f(m("loadMs")), f(m("settledMs")), f(m("longTaskBlockingMs")), f(m("longTaskCount")), "NOT MEASURED", f(m("apiRequests")), f(m("dupApiRequests")), Math.max(...rs.map((r) => r.failedRequests)), f(m("transferKB")), f(m("jsTransferKB")), f(m("jsRequests")), f(m("cssTransferKB")), f(m("imgRequests")), f(m("imgTransferKB")), f(m("domNodes")), f(m("heapMB")), q(role === "manager" || role === "admin" ? "LIMITED(mock이 빈 데이터 응답: 셸·번들·요청 패턴만 유효, 콘솔 오류는 목 부족으로 발생 가능)" : "mock-member(고정 데이터)"), rs.reduce((a, r) => a + r.consoleErrors.length, 0), rs.reduce((a, r) => a + r.consoleWarnings.length, 0), rs.reduce((a, r) => a + r.pageErrors.length, 0)].join(","));
}
fs.writeFileSync(path.join(here, "../BASELINE.csv"), "\uFEFF" + lines.join("\n") + "\n");
console.log("BASELINE.csv rows", lines.length - 1, "from", pagesFile, "meta", JSON.stringify({ runs: meta.runs, delay: meta.mockApiDelayMs }));

const jf = latest("journeys-");
if (jf) {
  const { steps } = JSON.parse(fs.readFileSync(path.join(raw, jf), "utf8"));
  const g = new Map();
  for (const s of steps) { const k = `${s.journey}|${s.step.replace(/ \(검색어 (유지|유실)\)/, "")}`; (g.get(k) ?? g.set(k, []).get(k)).push(s); }
  const jl = ["journey,step,runs,click_to_ready_ms_med,click_to_ready_ms_range,api_requests_med,document_requests_med,full_reload_runs,console_errors_total,note"];
  for (const [k, rs] of g) { const [j, s] = k.split("|"); jl.push([q(j), q(s), rs.length, f(med(rs.map((r) => r.clickToReadyMs))), rng(rs.map((r) => r.clickToReadyMs)), f(med(rs.map((r) => r.apiRequests))), f(med(rs.map((r) => r.docRequests))), rs.filter((r) => r.fullReload).length, rs.reduce((a, r) => a + r.consoleErrors, 0), q([...new Set(rs.map((r) => r.step))].filter((x) => /검색어/.test(x)).join(";"))].join(",")); }
  fs.writeFileSync(path.join(here, "../journeys.csv"), "\uFEFF" + jl.join("\n") + "\n");
  console.log("journeys.csv rows", jl.length - 1, "from", jf);
}
const mf = latest("memory-");
if (mf) {
  const { res, meta: mm } = JSON.parse(fs.readFileSync(path.join(raw, mf), "utf8"));
  const ml = ["scenario,iterations,heap_MB_start,heap_MB_mid,heap_MB_end,dom_nodes_start,dom_nodes_end,js_listeners_start,js_listeners_end,documents_end"];
  for (const [name, rows] of Object.entries(res)) { const a = rows[0], b = rows[Math.floor(rows.length / 2)], z = rows[rows.length - 1]; ml.push([q(name), z.iter, a.heapMB, b.heapMB, z.heapMB, a.nodes, z.nodes, a.listeners, z.listeners, z.documents].join(",")); }
  fs.writeFileSync(path.join(here, "../memory.csv"), "\uFEFF" + ml.join("\n") + "\n");
  console.log("memory.csv", mm?.note);
}
