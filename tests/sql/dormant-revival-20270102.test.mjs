// 휴면 복귀가 만료 수강권을 되살리는 결함 — SQL 후보(2027-01-02, 운영 미적용). 격리 PostgreSQL(PGlite).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE + '/dist/index.js').href : '@electric-sql/pglite');
const read = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const FIX = read('fix_dormant_expired_pass_revival_20270102.sql');
const ROLLBACK = read('rollback_fix_dormant_expired_pass_revival_20270102.sql');
const ORIGINALS = ROLLBACK.match(/CREATE OR REPLACE FUNCTION[\s\S]*?AS (\$\w*\$)[\s\S]*?\1/g).map((s) => s + ';');
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C = id(1), PROF = id(2), CM = id(3);

async function world(fixed) {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create function public.my_account_id() returns uuid language sql stable as $$ select null::uuid $$;
    create function public.is_platform_admin() returns boolean language sql stable as $$ select true $$;
    set check_function_bodies = off;`);
  await db.exec(read('tests/sql/fixtures/dormant-20270102/schema.sql'));
  for (const f of ORIGINALS) await db.exec(f);
  if (fixed) await db.exec(FIX);
  await db.exec(`insert into centers (id, name, status) values ('${C}','A','approved');
    insert into center_members (id, center_id, profile_id, status, dormant_since) values ('${CM}','${C}','${PROF}','dormant', now() - interval '30 days 1 hour');`);
  const today = `(now() at time zone 'Asia/Seoul')::date`;
  // 만료일: 휴면 시작일 하루 전 / 휴면 시작일 / 휴면 중 만료 / 미래
  for (const [n, offset] of [[11, -31], [12, -30], [13, -5], [14, 20]]) {
    await db.exec(`insert into memberships (id, profile_id, center_id, product_name, pass_type, total_count, remaining_count, status, expires_at) values ('${id(n)}','${PROF}','${C}','p','count',10,5,'active', ${today} + ${offset})`);
  }
  const offsets = async () => (await db.query(`select (expires_at - ${today})::int d from memberships order by id`)).rows.map((r) => r.d);
  return { db, offsets };
}
const calls = {
  set_center_member_status: `select set_center_member_status('${CM}','active')`,
  extend_passes_after_dormant: `select extend_passes_after_dormant('${CM}')`,
};

for (const [name, call] of Object.entries(calls)) {
  test(`${name}: 수정 전에는 이미 만료된 수강권까지 늘어난다(재현), 수정 후에는 휴면 시작 때 유효했던 것만`, async () => {
    const before = await world(false);
    await before.db.query(call);
    assert.deepEqual(await before.offsets(), [-1, 0, 25, 50]);
    const after = await world(true);
    await after.db.query(call);
    assert.deepEqual(await after.offsets(), [-31, 0, 25, 50]);
    await after.db.query(call);   // 같은 복귀를 다시 눌러도 한 번만
    assert.deepEqual(await after.offsets(), [-31, 0, 25, 50]);
  });
}

test('드리프트 가드와 rollback', async () => {
  const w = await world(true);
  await assert.rejects(w.db.exec(FIX), /작성 기준과 다른 정의/);
  await w.db.exec('rollback');
  await w.db.exec(ROLLBACK);
  await w.db.query(calls.set_center_member_status);
  assert.deepEqual(await w.offsets(), [-1, 0, 25, 50]);
});
