// 지급 멱등성 SQL 후보(2027-01-02, 운영 미적용) — 격리 PostgreSQL(PGlite). manager_grant_product 는 대역이다(실제 함수와의 병렬 검증은 scripts/pilot-qa).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE + '/dist/index.js').href : '@electric-sql/pglite');
const read = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C = id(1), A = id(10), B = id(11), NOPERM = id(12), PROF = id(99), PRODUCT = id(500);

async function world() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create function public.my_account_id() returns uuid language sql stable as $$ select nullif(current_setting('app.account_id', true), '')::uuid $$;
    create function public.is_platform_admin() returns boolean language sql stable as $$ select false $$;
    set check_function_bodies = off;`);
  await db.exec(read('tests/sql/fixtures/grant-20270102/schema.sql'));
  await db.exec(`
    create function public.manager_grant_product(p_center_id uuid, p_profile_id uuid, p_product_id uuid, p_price integer, p_pay_method text,
      p_memo text, p_paid_at timestamptz, p_trainer uuid, p_dow integer, p_time time, p_size text, p_count integer)
    returns json language plpgsql security definer set search_path = public as $$
    declare v uuid;
    begin
      if not has_permission(p_center_id, 'pass.payment.create') then raise exception '수강권/상품을 지급할 권한이 없어요'; end if;
      insert into memberships (profile_id, center_id, product_id, product_name, pass_type, total_count, remaining_count, status) values (p_profile_id, p_center_id, p_product_id, 'p', 'count', 10, 10, 'active') returning id into v;
      insert into payments (center_id, profile_id, membership_id, sale_type, revenue_category, cash_amount, total_amount, status) values (p_center_id, p_profile_id, v, 'new', 'membership', p_price, p_price, 'paid');
      return json_build_object('membership_id', v);
    end $$;
    grant usage on schema public to authenticated;
    grant select, insert on memberships, payments to authenticated;
    alter table memberships enable row level security; alter table payments enable row level security;
    create policy m_ins on memberships for insert to authenticated with check (has_permission(center_id, 'customer.member.issue_pass'));
    create policy m_sel on memberships for select to authenticated using (has_permission(center_id, 'customer.member.issue_pass'));
    create policy p_ins on payments for insert to authenticated with check (has_permission(center_id, 'pass.payment.create'));
    create policy p_sel on payments for select to authenticated using (has_permission(center_id, 'pass.payment.create'));`);
  await db.exec(read('add_grant_request_idempotency_20270102.sql'));
  await db.exec(`insert into centers (id, name, status) values ('${C}','A','approved'); insert into profiles (id, account_id, name, is_primary) values ('${PROF}','${A}','m', true);`);
  let n = 30;
  for (const [acc, owner] of [[A, true], [B, true], [NOPERM, false]]) {
    await db.exec(`insert into accounts (id, auth_id, name, phone) values ('${acc}','${acc}','x','010${acc.slice(-8)}'); insert into center_roles (id, center_id, name, is_owner) values ('${id(n)}','${C}','r${n}',${owner}); insert into manager_centers (id, account_id, center_id, role_id, status) values ('${id(n + 20)}','${acc}','${C}','${id(n)}','active');`);
    n++;
  }
  const as = async (acc) => { await db.exec('reset role'); await db.query(`select set_config('app.account_id', $1, false)`, [acc]); await db.exec('set role authenticated'); };
  const run = async (q, p) => { try { return (await db.query(q, p)).rows[0].r; } catch (e) { return e.message; } };
  const count = async (t) => { await db.exec('reset role'); const c = (await db.query(`select count(*)::int c from ${t}`)).rows[0].c; return c; };
  const grant = (req, price = 100000) => run(`select manager_grant_product_once($1,$2,$3,$4,$5,'cash') r`, [req, C, PROF, PRODUCT, price]);
  const payment = { membership_id: null, sale_type: 'new', card_amount: 0, cash_amount: 100000, transfer_amount: 0, point_amount: 0, total_amount: 100000, unpaid_amount: 0, trainer_account_id: null, paid_at: '2027-01-02', memo: null };
  const pay = (req, over = {}, expires = '2027-03-01') => run(`select register_payment_once($1,$2,$3,$4,$5) r`, [req, C, PROF, { ...payment, ...over }, JSON.stringify([{ main: true, product_id: PRODUCT, product_name: 'p', total_count: 10, expires_at: expires }])]);
  return { db, as, grant, pay, count, run };
}

test('지급: 같은 id 재시도는 한 번만, 다른 id 는 정상 추가 지급, 다른 내용·다른 관리자는 거절', async () => {
  const w = await world(); await w.as(A);
  const first = await w.grant(id(700));
  assert.equal(first.replayed, false);
  assert.deepEqual(await w.grant(id(700)), { membership_id: first.membership_id, replayed: true });
  assert.match(await w.grant(id(700), 90000), /다른 내용/);
  await w.as(B); assert.match(await w.grant(id(700)), /다른 내용/);
  assert.equal((await w.grant(id(701))).replayed, false);     // 다른 관리자의 독립 지급
  await w.as(A); assert.equal((await w.grant(id(702))).replayed, false);   // 같은 회원·상품을 또 지급
  assert.equal(await w.count('memberships'), 3);
  assert.equal(await w.count('payments'), 3);
});

test('지급: 권한 없으면 거절되고 요청 기록도 남지 않아 같은 id 로 다시 시도할 수 있다', async () => {
  const w = await world(); await w.as(NOPERM);
  assert.match(await w.grant(id(710)), /권한이 없어요/);
  assert.equal(await w.count('grant_requests'), 0);
});

test('결제 등록: 발급+매출 원자, 자정을 넘긴 재시도(만료일만 다름)도 한 번, 내용이 다르면 거절', async () => {
  const w = await world(); await w.as(A);
  const first = await w.pay(id(800));
  assert.equal(first.replayed, false);
  assert.equal((await w.pay(id(800), {}, '2027-03-02')).replayed, true);
  assert.match(await w.pay(id(800), { total_amount: 1 }), /다른 내용/);
  assert.equal(await w.count('memberships'), 1);
  assert.equal(await w.count('payments'), 1);
  assert.equal((await w.db.query(`select membership_id from payments`)).rows[0].membership_id, first.membership_id);
});

test('결제 등록: 매출 기록이 실패하면 수강권도 남지 않는다', async () => {
  const w = await world(); await w.as(A);
  await w.db.exec(`reset role; create function public.boom() returns trigger language plpgsql as $$ begin raise exception 'boom'; end $$; create trigger boom before insert on payments for each row execute function boom(); set role authenticated;`);
  assert.match(await w.pay(id(810)), /boom/);
  assert.equal(await w.count('memberships'), 0);
  assert.equal(await w.count('grant_requests'), 0);
});

test('결제 등록은 호출자의 RLS 를 그대로 받는다(SECURITY INVOKER)', async () => {
  const w = await world(); await w.as(NOPERM);
  assert.match(await w.pay(id(820)), /row-level security/);
  assert.equal(await w.count('memberships'), 0);
});

test('권한과 rollback', async () => {
  const w = await world(); await w.db.exec('reset role');
  assert.deepEqual((await w.db.query(`select has_function_privilege('anon', oid, 'execute') a from pg_proc where proname in ('manager_grant_product_once','register_payment_once','_grant_request_claim')`)).rows.map((r) => r.a), [false, false, false]);
  await w.db.exec(read('rollback_add_grant_request_idempotency_20270102.sql'));
  assert.equal((await w.db.query(`select count(*)::int c from pg_proc where proname in ('manager_grant_product_once','register_payment_once','_grant_request_claim')`)).rows[0].c, 0);
  assert.equal(await w.count('grant_requests'), 0);
});
