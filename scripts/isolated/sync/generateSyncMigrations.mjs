// 운영 카탈로그(읽기 전용 추출 JSON) → 격리 baseline 델타 마이그레이션 생성기.
// 입력(모두 세션 임시 폴더, 저장소에 넣지 않음): prod snapshot / baseline snapshot / prod_detail / prod_function_defs
// 출력: isolated-supabase/supabase/migrations/2027010200000N_sync_*.sql (5개, 의존성 순서)
// 사용: node scripts/isolated/sync/generateSyncMigrations.mjs <dir-with-json> <outDir>
// 원칙: 전체 파일 일괄 실행 금지 — 운영 정의를 "차이 나는 객체만" 멱등 DDL 로 옮긴다. 데이터(행) 는 다루지 않는다.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { load, compare } from "../../schema-drift/compare.mjs";

const [dir, outDir] = process.argv.slice(2);
const prod = load(join(dir, "prod_snapshot.json")), base = load(join(dir, "base_snapshot.json"));
const detail = load(join(dir, "prod_detail.json")), fdefs = load(join(dir, "fn_defs.json"));
const diff = compare(prod, base);
const ids = (a) => a.fresh.map((x) => x.split("\u0000"));
const sel = (name, kind) => ids(diff[name]).filter(([k]) => k === kind).map(([, key]) => key);
const by = (k) => detail.filter((r) => r.k === k).map((r) => r.v);
const q = (s) => `"${s}"`;
const HDR = (t, extra = "") => `-- ${t}\n-- 생성: scripts/isolated/sync/generateSyncMigrations.mjs (운영 카탈로그 읽기 전용 추출 기준, 멱등). 운영 DB 에는 실행하지 않는다 — 격리 스택 전용.\n-- 데이터 변경 없음. ${extra}\nset check_function_bodies = false;\nset search_path = public, extensions;\n\n`;
const PRIV = { r: "SELECT", a: "INSERT", w: "UPDATE", d: "DELETE", D: "TRUNCATE", x: "REFERENCES", t: "TRIGGER", m: "MAINTAIN" };
const parseAcl = (acl) => {
  if (!acl) return [];
  return acl.replace(/^\{|\}$/g, "").split(",").filter(Boolean).map((e) => {
    e = e.replace(/"/g, ""); const [who, rest] = e.split("="); const [privs] = rest.split("/");
    return { who: who || "PUBLIC", privs: [...privs].map((c) => PRIV[c]).filter(Boolean) };
  }).filter((x) => x.who !== "postgres");
};
const out = {};

// ---- 1) 테이블·컬럼 ----
{
  let s = HDR("sync 01: 운영에만 있는 테이블·컬럼", "테이블 = 운영에만 있는 것, 컬럼 = 기존 테이블에 없는 것만 추가.");
  const newT = sel("prodOnly", "table");
  const colsOf = (t) => by("col").filter((c) => c.t === t).sort((a, b) => a.n - b.n);
  const seqNames = new Set(by("seq").map((x) => x.n));
  const usedSeq = new Map(); // seq → "table.col"
  for (const c of by("col")) { const m = /nextval\('(?:public\.)?"?([\w]+)"?'::regclass\)/.exec(c.def ?? ""); if (m && seqNames.has(m[1])) usedSeq.set(m[1], `${c.t}.${c.col}`); }
  const baseSeq = new Set(base.filter((r) => r.k === "column").map((r) => r.key));
  for (const [sq, tc] of usedSeq) if (!baseSeq.has(tc)) s += `create sequence if not exists public.${q(sq)};\n`;
  s += "\n";
  for (const t of newT) {
    const cols = colsOf(t).map((c) => `  ${q(c.col)} ${c.typ}${c.idn ? ` GENERATED ${c.idn === "a" ? "ALWAYS" : "BY DEFAULT"} AS IDENTITY` : ""}${c.gen ? ` GENERATED ALWAYS AS (${c.def}) STORED` : c.def ? ` DEFAULT ${c.def}` : ""}${c.nn ? " NOT NULL" : ""}`);
    s += `create table if not exists public.${q(t)} (\n${cols.join(",\n")}\n);\n`;
    const tacl = by("tacl").find((x) => x.t === t);
    for (const [sq, tc] of usedSeq) if (tc.startsWith(t + ".")) s += `alter sequence public.${q(sq)} owned by public.${q(t)}.${q(tc.split(".")[1])};\n`;
    if (tacl?.rls) s += `alter table public.${q(t)} enable row level security;\n`;
    s += "\n";
  }
  const newCols = sel("prodOnly", "column").filter((k) => !newT.includes(k.split(".")[0]));
  for (const key of newCols) {
    const [t, col] = key.split("."); const c = colsOf(t).find((x) => x.col === col);
    s += `alter table public.${q(t)} add column if not exists ${q(col)} ${c.typ}${c.gen ? ` GENERATED ALWAYS AS (${c.def}) STORED` : c.def ? ` DEFAULT ${c.def}` : ""}${c.nn && c.def ? " NOT NULL" : ""};\n`;
  }
  out["01_tables_columns"] = s;
}
// ---- 2) 함수 ----
{
  const want = new Set([...sel("prodOnly", "function"), ...sel("changed", "function")]);
  const baseRet = new Map(base.filter((r) => r.k === "function").map((r) => [r.key, /\|ret=(.*?)\|acl=/.exec(r.val)?.[1]]));
  const prodRet = new Map(prod.filter((r) => r.k === "function").map((r) => [r.key, /\|ret=(.*?)\|acl=/.exec(r.val)?.[1]]));
  let s = HDR("sync 02: 운영 함수 정의·권한 동기화", `대상 ${want.size}개(운영에만 있음 ${sel("prodOnly", "function").length} + 정의/권한 상이 ${sel("changed", "function").length}).`);
  const groups = [
    ["하드닝 6건(F1/B1/F3/B2/B3/F2) 및 권한 관련", /dashboard_summary|can_write|has_permission|is_platform|_is_owner|my_account|ensure_|assert_/],
    ["예약·취소", /^(reserve|cancel|filter_eligible|fetch_purchasable|create_class|auto_book|promote|waitlist)/],
    ["주문·결제·수강권", /order|payment|fulfill|membership|refund|nicepay|bank_transfer|expir/],
  ];
  const fnRows = fdefs.filter((r) => want.has(r.sig));
  const rank = (r) => { const i = groups.findIndex(([, re]) => re.test(r.proname)); return i < 0 ? 9 : i; };
  fnRows.sort((a, b) => rank(a) - rank(b) || a.sig.localeCompare(b.sig));
  let lastRank = -1;
  for (const r of fnRows) {
    const rk = rank(r);
    if (rk !== lastRank) { s += `-- === ${rk < 9 ? groups[rk][0] : "기타 차이 함수"} ===\n`; lastRank = rk; }
    if (baseRet.has(r.sig) && baseRet.get(r.sig) !== prodRet.get(r.sig)) s += `drop function if exists ${r.sig};\n`;
    s += `${r.def.trim()};\n`;
    const acl = parseAcl(r.acl);
    s += `revoke all on function ${r.sig} from public, anon, authenticated, service_role;\n`;
    if (!r.acl) s += `grant execute on function ${r.sig} to public; -- 운영 ACL=NULL(기본: 소유자+PUBLIC 실행)과 같은 뜻\n`;
    for (const a of acl) s += `grant execute on function ${r.sig} to ${a.who === "PUBLIC" ? "public" : q(a.who)};\n`;
    s += "\n";
  }
  out["02_functions"] = s;
}
// ---- 3) 제약조건·인덱스·트리거 ----
{
  let s = HDR("sync 03: 제약조건·인덱스·트리거");
  const conWant = new Set([...sel("prodOnly", "constraint"), ...sel("changed", "constraint")]);
  const conChanged = new Set(sel("changed", "constraint"));
  const order = { p: 0, u: 1, c: 2, f: 3, x: 4 };
  const cons = by("con").filter((c) => conWant.has(`${c.t}.${c.n}`)).sort((a, b) => (order[a.ty] ?? 5) - (order[b.ty] ?? 5));
  for (const c of cons) {
    const drop = conChanged.has(`${c.t}.${c.n}`) ? `alter table ${c.t} drop constraint if exists ${q(c.n)};\n` : "";
    s += `${drop}do $$ begin if not exists (select 1 from pg_constraint where conname = '${c.n.replace(/'/g, "''")}' and conrelid = '${c.t}'::regclass) then\n  alter table ${c.t} add constraint ${q(c.n)} ${c.def};\nend if; end $$;\n`;
  }
  const conNames = new Set(by("con").map((c) => c.n));
  for (const key of sel("prodOnly", "index")) {
    if (conNames.has(key)) continue; // 제약이 만드는 인덱스
    const i = by("idx").find((x) => x.n === key);
    s += `${i.def.replace(/^CREATE (UNIQUE )?INDEX /, (m, u) => `CREATE ${u ?? ""}INDEX IF NOT EXISTS `)};\n`;
  }
  for (const key of sel("prodOnly", "trigger")) {
    const i0 = key.indexOf("."); const t = key.slice(0, i0), n = key.slice(i0 + 1); const tg = by("trg").find((x) => x.t === t && x.n === n);
    if (!tg) throw new Error("trigger not in detail: " + key);
    s += `drop trigger if exists ${q(n)} on public.${q(t)};\n${tg.def};\n`;
  }
  out["03_constraints_indexes_triggers"] = s;
}
// ---- 4) 정책·RLS ----
{
  let s = HDR("sync 04: RLS 정책 (storage 정책 포함)");
  const P = (k) => k.split("."); // schema.table.policy (정책명에 '.' 가능 → 앞 두 토막만 분리)
  const split = (key) => { const a = key.split("."); return [a[0], a[1], a.slice(2).join(".")]; };
  for (const key of sel("baseOnly", "policy")) { const [sc, t, n] = split(key); s += `drop policy if exists ${q(n)} on ${sc}.${q(t)};\n`; }
  const want = [...sel("prodOnly", "policy"), ...sel("changed", "policy")];
  for (const key of want) {
    const [sc, t, n] = split(key); const p = by("pol").find((x) => x.s === sc && x.t === t && x.n === n);
    s += `drop policy if exists ${q(n)} on ${sc}.${q(t)};\ncreate policy ${q(n)} on ${sc}.${q(t)} as ${p.perm.toLowerCase()} for ${p.cmd.toLowerCase()} to ${p.roles.map((r) => (r === "public" ? "public" : q(r))).join(", ")}${p.qual ? ` using (${p.qual})` : ""}${p.wc ? ` with check (${p.wc})` : ""};\n`;
  }
  void P;
  out["04_policies"] = s;
}
// ---- 5) 권한(GRANT) ----
{
  let s = HDR("sync 05: 테이블·컬럼 GRANT (운영 ACL 과 동일하게 재설정)", "anon 쓰기 GRANT 제거(B3) 등 운영 상태로 맞춘다. REVOKE 후 운영 ACL 대로 GRANT.");
  for (const t of by("tacl")) {
    const kw = t.rk === "r" || t.rk === "p" ? "table" : "table";
    s += `revoke all on ${kw} public.${q(t.t)} from public, anon, authenticated, service_role;\n`;
    for (const a of parseAcl(t.acl)) if (a.privs.length) s += `grant ${a.privs.join(", ")} on ${kw} public.${q(t.t)} to ${a.who === "PUBLIC" ? "public" : q(a.who)};\n`;
  }
  s += "\n-- 컬럼 단위 GRANT\n";
  for (const c of by("cacl")) {
    s += `revoke all (${q(c.col)}) on public.${q(c.t)} from public, anon, authenticated, service_role;\n`;
    for (const a of parseAcl(c.acl)) if (a.privs.length) s += `grant ${a.privs.join(", ")} (${q(c.col)}) on public.${q(c.t)} to ${a.who === "PUBLIC" ? "public" : q(a.who)};\n`;
  }
  out["05_grants"] = s;
}
for (const [k, v] of Object.entries(out)) {
  const n = k.slice(0, 2);
  writeFileSync(join(outDir, `202701020000${n}_sync_${k.slice(3)}.sql`), v);
  console.log(`${k}: ${v.split("\n").length} lines`);
}
