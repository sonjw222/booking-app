// S2: 격리 baseline + 운영 동기화 마이그레이션(2027010200000N_sync_*.sql) 이 운영 카탈로그와 같은 상태가 되는지(PGlite, Docker 불필요).
// 한계: Supabase 전체 스택이 아닌 PGlite + 최소 auth/storage 스텁. 최종 확인은 CI 격리 스택(Integration/E2E).
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { loadBaseline } from "../../scripts/schema-drift/loadBaselinePglite.mjs";

const DIR = "isolated-supabase/supabase/migrations";
const syncFiles = readdirSync(DIR).filter((f) => /^2027010200000\d_sync_/.test(f)).sort().map((f) => `${DIR}/${f}`);
let db, report;
before(async () => { ({ db, report } = await loadBaseline()); });

test("baseline 4개 + 동기화 5개 마이그레이션이 모두 오류 없이 적용된다", () => {
  assert.equal(syncFiles.length, 5);
  const bad = report.filter((r) => !r.ok);
  assert.deepEqual(bad, []);
});

test("멱등: 동기화 마이그레이션을 한 번 더 적용해도 오류가 없고 카탈로그가 같다", async () => {
  const snap = async () => (await db.query(`select
    (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public') fn,
    (select count(*) from pg_policies where schemaname in ('public','storage')) pol,
    (select count(*) from pg_indexes where schemaname='public') idx,
    (select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and not t.tgisinternal) trg`)).rows[0];
  const before1 = await snap();
  const { readFileSync } = await import("node:fs");
  for (const f of syncFiles) { await db.exec("reset search_path; set search_path to public, extensions, auth;"); await db.exec(readFileSync(f, "utf8")); }
  assert.deepEqual(await snap(), before1);
});

test("운영 카탈로그 개수와 일치: 테이블 103 · 함수 224(오버로드 포함) · 정책 212(public+storage) · 인덱스 210 · 트리거 64", async () => {
  const r = (await db.query(`select
    (select count(*) from pg_tables where schemaname='public')::int tb,
    (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind='f')::int fn,
    (select count(*) from pg_policies where schemaname in ('public','storage'))::int pol,
    (select count(*) from pg_indexes where schemaname='public')::int idx,
    (select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and not t.tgisinternal)::int trg`)).rows[0];
  assert.deepEqual(r, { tb: 103, fn: 224, pol: 212, idx: 210, trg: 64 });
});

test("하드닝 불변식: search_path 미고정 SECURITY DEFINER 0개 (B1)", async () => {
  const r = await db.query(`select p.oid::regprocedure::text sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig,'{}')) c where c like 'search_path=%')`);
  assert.deepEqual(r.rows, []);
});

test("하드닝 불변식: anon 에게 public 테이블 쓰기류 GRANT 없음 (B3)", async () => {
  const r = await db.query(`select c.relname, x.privilege_type from pg_class c join pg_namespace n on n.oid=c.relnamespace, lateral aclexplode(c.relacl) x
    where n.nspname='public' and c.relkind in ('r','p') and pg_get_userbyid(x.grantee)='anon' and x.privilege_type in ('INSERT','UPDATE','DELETE','TRUNCATE')`);
  assert.deepEqual(r.rows, []);
});

// 운영 pg_proc.prosrc md5 (2027-01-02 읽기 전용 조회). 함수 본문 자체가 아닌 해시만 기록.
const PROD_SRC_MD5 = {
  "reserve_class(uuid,uuid)": "4659d564158b2f8dd3395c14e2a6f3b3",
  "cancel_reservation(uuid)": "7f92d21c98f7cbf0927311f240b5d63d",
  "reserve_with_membership(uuid,uuid,uuid)": "ce8f661d0a6b973a0dd322d4689a699b",
  "filter_eligible_class_ids(uuid[],uuid[])": "f01bc5da7052820c0cba0dee1405d6f9",
  "manager_dashboard_summary(uuid,date,date)": "9cd57c0618ead66778f63c2f2c75754a",
  "my_account_id()": "e10c7cecc10035e4308b94f0899bb534",
};
for (const [sig, md5] of Object.entries(PROD_SRC_MD5)) {
  test(`운영 함수 본문 일치: ${sig}`, async () => {
    const r = await db.query(`select md5(p.prosrc) m from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.oid::regprocedure::text = $1`, [sig]);
    assert.equal(r.rows[0]?.m, md5);
  });
}
