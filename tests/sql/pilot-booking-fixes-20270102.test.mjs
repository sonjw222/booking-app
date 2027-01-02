// 파일럿 QA SQL 후보 4종(2027-01-02, 운영 미적용) 회귀 테스트 — 격리 PostgreSQL(PGlite), 운영 접근 없음.
// "수정 전" 은 rollback 파일에 담긴 운영 원본 본문(md5 = precheck 기준)을 그대로 올려 결함이 실제로 재현되는지 확인(음성 대조)하고,
// "수정 후" 는 fix 파일을 통째로 실행(가드·사후 검증 포함)해 같은 시나리오를 확인한다. 테이블·권한 함수 fixture: tests/sql/fixtures/pilot-20270102/schema.sql.
// 한계: PGlite 는 단일 연결이라 병렬 경쟁은 여기서 다루지 않는다(scripts/pilot-qa/concurrency.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE + '/dist/index.js').href : '@electric-sql/pglite');
const read = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');

const SLUGS = ['class_cancel_deadline_regression', 'manager_attendance_cancel_integrity', 'manager_book_member_permission', 'admin_assign_membership_guard'];
const FIX = Object.fromEntries(SLUGS.map((s) => [s, read(`fix_${s}_20270102.sql`)]));
const ROLLBACK = Object.fromEntries(SLUGS.map((s) => [s, read(`rollback_fix_${s}_20270102.sql`)]));
const SCHEMA = read('tests/sql/fixtures/pilot-20270102/schema.sql');
const FUNCS = ['create_class_safe', 'create_recurring_classes_safe', 'update_class_safe', 'manager_set_attendance', 'cancel_reservation', 'manager_book_member', 'admin_assign_reservation'];
const originals = SLUGS.flatMap((s) => [...ROLLBACK[s].matchAll(/CREATE OR REPLACE FUNCTION public\.\w+\([\s\S]*?AS (\$\w*\$)[\s\S]*?\1/g)].map((m) => m[0] + ';'));

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C = id(1), OTHER = id(2), ROOM = null;
const ACC = { owner: id(10), staff: id(11), noperm: id(12), denied: id(13), inactive: id(14), otherOwner: id(15), platform: id(16), m1: id(20), m2: id(21), m3: id(22), dormant: id(23), outsider: id(24) };
const PROF = Object.fromEntries(Object.entries(ACC).map(([k, v]) => [k, v.replace('4000', '4001')]));

async function world(phase) {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create function public.my_account_id() returns uuid language sql stable as $$ select nullif(current_setting('app.account_id', true), '')::uuid $$;
    create function public.is_platform_admin() returns boolean language sql stable as $$ select current_setting('app.account_id', true) = '${ACC.platform}' $$;
    create function public.is_membership_eligible_for_class(uuid, uuid) returns boolean language sql stable as $$ select true $$;
    set check_function_bodies = off;`);
  await db.exec(SCHEMA);
  for (const f of originals) await db.exec(f);
  for (const f of FUNCS) await db.exec(`do $$ declare r regprocedure; begin select oid::regprocedure into r from pg_proc where proname='${f}' and pronamespace='public'::regnamespace; execute format('revoke all on function %s from public', r); execute format('grant execute on function %s to authenticated', r); end $$;`);
  if (phase === 'after') for (const s of SLUGS) await db.exec(FIX[s]);

  await db.exec(`insert into centers (id, name, status) values ('${C}','A','approved'), ('${OTHER}','B','approved');`);
  for (const [k, a] of Object.entries(ACC)) {
    await db.exec(`insert into accounts (id, auth_id, name, phone) values ('${a}','${a}','${k}','010${a.slice(-8)}'); insert into profiles (id, account_id, name, is_primary) values ('${PROF[k]}','${a}','${k}', true);`);
  }
  const role = async (n, center, owner, perms) => {
    await db.exec(`insert into center_roles (id, center_id, name, is_owner) values ('${id(n)}','${center}','r${n}',${owner});`);
    for (const p of perms) await db.exec(`insert into role_permissions (role_id, permission_key) values ('${id(n)}','${p}')`);
    return id(n);
  };
  const staffKeys = ['schedule.makeup', 'schedule.attendance', 'schedule.own.group.cancel', 'schedule.own.group.booking'];
  const ownerRole = await role(30, C, true, []), staffRole = await role(31, C, false, staffKeys), noRole = await role(32, C, false, []), otherRole = await role(33, OTHER, true, []);
  const link = (n, k, center, r, status = 'active') => db.exec(`insert into manager_centers (id, account_id, center_id, role_id, status) values ('${id(n)}','${ACC[k]}','${center}','${r}','${status}')`);
  await link(40, 'owner', C, ownerRole); await link(41, 'staff', C, staffRole); await link(42, 'noperm', C, noRole); await link(43, 'denied', C, staffRole);
  await link(44, 'inactive', C, staffRole, 'pending'); await link(45, 'otherOwner', OTHER, otherRole);
  await db.exec(`insert into account_center_permissions (manager_center_id, permission_key, grant_type) values ('${id(43)}','schedule.makeup','deny')`);
  for (const [k, st] of [['m1', 'active'], ['m2', 'active'], ['m3', 'active'], ['dormant', 'dormant']]) await db.exec(`insert into center_members (center_id, profile_id, status) values ('${C}','${PROF[k]}','${st}')`);
  await db.exec(`insert into center_members (center_id, profile_id, status) values ('${OTHER}','${PROF.outsider}','active'), ('${OTHER}','${PROF.m1}','active')`);

  let seq = 100;
  const w = {
    db,
    as: (k) => db.query(`select set_config('app.account_id', $1, false)`, [ACC[k]]),
    one: async (q, p) => Object.values((await db.query(q, p)).rows[0] ?? {})[0],
    async cls({ center = C, start = "now() + interval '3 days'", cap = 5, deadline = 'null' } = {}) {
      const c = id(++seq);
      await db.exec(`insert into classes (id, center_id, title, start_time, end_time, capacity, class_format, cancel_deadline_min) values ('${c}','${center}','t',${start},${start} + interval '1 hour',${cap},'group',${deadline})`);
      return c;
    },
    async pass(k, { center = C, status = 'active', remaining = 10 } = {}) {
      const m = id(++seq);
      await db.exec(`insert into memberships (id, profile_id, center_id, product_name, pass_type, total_count, remaining_count, status) values ('${m}','${PROF[k]}','${center}','p','count',10,${remaining},'${status}')`);
      return m;
    },
    async res(c, k, m, { status = 'confirmed', consumed = true, order = 'null' } = {}) {
      const r = id(++seq);
      await db.exec(`insert into reservations (id, class_id, profile_id, membership_id, status, membership_consumed, waitlist_order, created_at) values ('${r}','${c}','${PROF[k]}',${m ? `'${m}'` : 'null'},'${status}',${consumed},${order}, now() - interval '1 hour')`);
      return r;
    },
    remaining: (m) => w.one(`select remaining_count from memberships where id=$1`, [m]),
    status: (r) => w.one(`select status from reservations where id=$1`, [r]),
    /** 성공하면 'ok', 실패하면 오류 문구 */
    try: async (q, p) => { try { await db.query(q, p); return 'ok'; } catch (e) { return e.message; } },
    attend: (r, s) => w.try(`select manager_set_attendance($1,$2)`, [r, s]),
    cancel: (r) => w.try(`select cancel_reservation($1)`, [r]),
    book: (c, k, m, deduct = true) => w.try(`select manager_book_member($1,$2,$3,$4)`, [c, PROF[k], m, deduct]),
    assign: (c, k, m) => w.try(`select admin_assign_reservation($1,$2,'ADMIN_ASSIGNMENT',$3,'OTHER','x',false)`, [c, PROF[k], m]),
  };
  return w;
}

test('수정 전 본문은 precheck 에 적힌 운영 해시와 같다(음성 대조의 전제)', async () => {
  const w = await world('before');
  for (const s of SLUGS) {
    const pre = read(`docs/qa/real-center-pilot-20270102/sql/precheck_${s}_20270102.sql`);
    for (const [, fn, hash] of pre.matchAll(/(\w+)=([0-9a-f]{32})/g)) assert.equal(await w.one(`select md5(prosrc) from pg_proc where proname=$1`, [fn]), hash, fn);
  }
});

test('적용·rollback 은 시그니처·반환형·SECURITY DEFINER·search_path·소유자·실행 권한을 유지하고, rollback 은 원본 해시로 돌아간다', async () => {
  const w = await world('before');
  const snap = () => w.db.query(`select proname, pg_get_function_identity_arguments(oid) args, prorettype::regtype::text ret, prosecdef, array_to_string(proconfig, ',') cfg, proowner::regrole::text owner, proacl::text acl, md5(prosrc) body from pg_proc where proname = any($1) order by proname`, [FUNCS]).then((r) => r.rows);
  const meta = (rows) => rows.map(({ body: _body, ...x }) => x);
  const before = await snap();
  for (const s of SLUGS) await w.db.exec(FIX[s]);
  const after = await snap();
  assert.deepEqual(meta(after), meta(before));
  assert.ok(after.every((x, i) => x.body !== before[i].body), '7개 함수가 모두 바뀌어야 한다');
  await assert.rejects(w.db.exec(FIX[SLUGS[0]]), /작성 기준과 다른 정의/);   // 재실행 차단
  await w.db.exec('rollback');
  for (const s of SLUGS) await w.db.exec(ROLLBACK[s]);
  assert.deepEqual(await snap(), before);
});

for (const phase of ['before', 'after']) {
  const fixed = phase === 'after';
  const label = fixed ? '수정 후' : '수정 전(결함 재현)';

  test(`${label}: 수업 생성·수정의 취소 마감 — 미지정은 센터 기본(NULL), 0 과 양수는 그대로`, async () => {
    const w = await world(phase); await w.as('owner');
    const make = (v) => w.one(`select create_class_safe($1,'c',null,now()+interval '5 days',now()+interval '5 days 1 hour',5,true,$2,$3,null,'group','all',true)`, [C, ROOM, v]);
    const stored = () => w.db.query(`select cancel_deadline_min d from classes order by created_at, id`).then((r) => r.rows.map((x) => x.d));
    await make(null); await make(0); await make(90);
    assert.deepEqual((await stored()).sort(), (fixed ? [null, 0, 90] : [0, 0, 90]).sort());
    const c = await w.cls({ deadline: '30' });
    assert.equal(await w.try(`select update_class_safe($1,'c',null,now()+interval '6 days',now()+interval '6 days 1 hour',5,true,null,null,null,'group','all',true)`, [c]), 'ok');
    assert.equal(await w.one(`select cancel_deadline_min from classes where id=$1`, [c]), fixed ? null : 0);
  });

  test(`${label}: 반복 수업의 취소 마감`, async () => {
    const w = await world(phase); await w.as('owner');
    const row = (d, extra) => ({ title: 'r', start_time: new Date(Date.now() + d * 86400000).toISOString(), end_time: new Date(Date.now() + d * 86400000 + 3600000).toISOString(), capacity: 5, class_format: 'group', ...extra });
    assert.equal(await w.try(`select create_recurring_classes_safe($1,$2,false)`, [C, JSON.stringify([row(7, {}), row(14, { cancel_deadline_min: 120 })])]), 'ok');
    const got = (await w.db.query(`select cancel_deadline_min d from classes order by start_time`)).rows.map((x) => x.d);
    assert.deepEqual(got, fixed ? [null, 120] : [0, 120]);
  });

  test(`${label}: 예약 취소·출결의 횟수 정합성`, async () => {
    const w = await world(phase);
    // 차감된 예약: 정확히 1회 복구, 재취소 거부
    const c1 = await w.cls(), p1 = await w.pass('m1', { remaining: 9 }), r1 = await w.res(c1, 'm1', p1);
    await w.as('m1');
    assert.equal(await w.cancel(r1), 'ok'); assert.equal(await w.remaining(p1), 10);
    assert.match(await w.cancel(r1), /이미 취소/); assert.equal(await w.remaining(p1), 10);
    // 차감되지 않은 관리자 예약: 회원 취소·직원 취소 모두 횟수 불변
    const c2 = await w.cls(), p2 = await w.pass('m2', { remaining: 5 }), r2 = await w.res(c2, 'm2', p2, { consumed: false });
    await w.as('m2'); assert.equal(await w.cancel(r2), 'ok'); assert.equal(await w.remaining(p2), fixed ? 5 : 6);
    const c3 = await w.cls(), p3 = await w.pass('m3', { remaining: 5 }), r3 = await w.res(c3, 'm3', p3, { consumed: false });
    await w.as('owner'); assert.equal(await w.attend(r3, 'cancelled'), 'ok'); assert.equal(await w.remaining(p3), fixed ? 5 : 6);
    // 환불된 수강권은 취소해도 되살리지 않는다
    const c4 = await w.cls(), p4 = await w.pass('m1', { status: 'refunded', remaining: 0 }), r4 = await w.res(c4, 'm1', p4);
    assert.equal(await w.attend(r4, 'cancelled'), 'ok'); assert.equal(await w.remaining(p4), fixed ? 0 : 1);
    // 출석 → 노쇼 정정 → 예약 확정 → 재출석: 횟수 불변
    const c5 = await w.cls(), p5 = await w.pass('m2', { remaining: 9 }), r5 = await w.res(c5, 'm2', p5);
    for (const s of ['attended', 'no_show', 'confirmed', 'attended']) assert.equal(await w.attend(r5, s), 'ok', s);
    assert.equal(await w.remaining(p5), 9);
    // 출결 처리된 예약을 회원이 취소
    await w.as('m2');
    const res = await w.cancel(r5);
    if (fixed) { assert.match(res, /출결 처리된 예약/); assert.equal(await w.status(r5), 'attended'); } else assert.equal(res, 'ok');
  });

  test(`${label}: 직원이 취소한 자리의 대기 승급(자격 없는 1순위는 건너뜀)`, async () => {
    const w = await world(phase);
    const c = await w.cls({ cap: 1 }), p1 = await w.pass('m1', { remaining: 9 }), p2 = await w.pass('m2', { remaining: 0 }), p3 = await w.pass('m3');
    const r1 = await w.res(c, 'm1', p1), r2 = await w.res(c, 'm2', p2, { status: 'waitlisted', consumed: false, order: 1 }), r3 = await w.res(c, 'm3', p3, { status: 'waitlisted', consumed: false, order: 2 });
    await w.as('owner'); assert.equal(await w.attend(r1, 'cancelled'), 'ok');
    assert.equal(await w.status(r2), 'waitlisted');
    assert.equal(await w.status(r3), fixed ? 'confirmed' : 'waitlisted');
    assert.equal(await w.remaining(p3), fixed ? 9 : 10);
    assert.equal(await w.remaining(p2), 0);
  });

  test(`${label}: 대리 예약 권한·센터 격리`, async () => {
    const w = await world(phase);
    const tryAs = async (who, k = 'm1', m = undefined) => { const c = await w.cls(); const p = m === undefined ? await w.pass(k) : m; await w.as(who); return [await w.book(c, k, p), p]; };
    for (const who of ['owner', 'staff', 'platform']) assert.equal((await tryAs(who))[0], 'ok', who);
    for (const who of ['noperm', 'denied']) { const [r] = await tryAs(who); if (fixed) assert.match(r, /권한이 없어요/, who); else assert.equal(r, 'ok', who); }
    for (const who of ['inactive', 'otherOwner', 'm2']) assert.match((await tryAs(who))[0], /권한이 없어요/, who);
    // 타 센터 회원
    const [outsider] = await tryAs('owner', 'outsider', null);
    if (fixed) assert.match(outsider, /이 센터의 회원이 아니에요/); else assert.equal(outsider, 'ok');
    // 두 센터에 수강권이 있는 회원의 타 센터 수강권
    const foreign = await w.pass('m1', { center: OTHER });
    const [cross] = await tryAs('owner', 'm1', foreign);
    if (fixed) { assert.match(cross, /센터가 일치하지 않아요/); assert.equal(await w.remaining(foreign), 10); } else assert.equal(await w.remaining(foreign), 9);
    // 환불된 무제한권
    const [refunded] = await tryAs('owner', 'm1', await w.pass('m1', { status: 'refunded', remaining: null }));
    if (fixed) assert.match(refunded, /환불·양도/); else assert.equal(refunded, 'ok');
    // 휴면 회원: assign_any_status 가 있는 오너는 가능, 없는 직원은 불가
    assert.equal((await tryAs('owner', 'dormant'))[0], 'ok');
    const [d] = await tryAs('staff', 'dormant');
    if (fixed) assert.match(d, /휴면 회원/); else assert.equal(d, 'ok');
    // 관리자 예외(정원 초과)는 유지
    const full = await w.cls({ cap: 1 }); await w.res(full, 'm2', await w.pass('m2')); await w.as('owner');
    assert.equal(await w.book(full, 'm3', await w.pass('m3')), 'ok');
  });

  test(`${label}: 직접배치의 수강권 센터·환불 상태`, async () => {
    const w = await world(phase); await w.as('owner');
    assert.equal(await w.assign(await w.cls(), 'm1', await w.pass('m1')), 'ok');
    const foreign = await w.pass('m1', { center: OTHER });
    const cross = await w.assign(await w.cls(), 'm1', foreign);
    const refunded = await w.assign(await w.cls(), 'm2', await w.pass('m2', { status: 'refunded', remaining: null }));
    if (fixed) { assert.match(cross, /센터가 일치하지 않아요/); assert.match(refunded, /환불·양도/); assert.equal(await w.remaining(foreign), 10); }
    else { assert.equal(cross, 'ok'); assert.equal(refunded, 'ok'); }
  });
}

test('취소 마감 경계: 정각까지 허용, 1분이라도 지나면 거절(설정 행 없는 센터 포함)', async () => {
  const w = await world('after'); await w.as('m1');
  for (const [minutesToStart, ok] of [[61, true], [60, true], [59, false]]) {
    await w.db.exec('begin');   // 트랜잭션 안에서는 now() 가 고정되어 "정각"을 만들 수 있다
    const c = await w.cls({ start: `now() + interval '${minutesToStart} minutes'`, deadline: '60' });
    const r = await w.res(c, 'm1', await w.pass('m1', { remaining: 9 }));
    const got = await w.cancel(r);
    if (ok) assert.equal(got, 'ok', `${minutesToStart}분 전`); else assert.match(got, /마감시간이 지났어요/);
    await w.db.exec('rollback');
  }
});

test('센터 기본 취소 마감은 KST 자정·월말·연말을 넘겨 계산된다', async () => {
  const w = await world('after');
  await w.db.exec(`insert into center_settings (center_id, group_cancel_days_before, group_cancel_time) values ('${C}', 1, '22:00')`);
  const calc = (start) => w.one(`select to_char(calc_deadline($1,'group',$2::timestamptz,'cancel') at time zone 'Asia/Seoul','YYYY-MM-DD HH24:MI')`, [C, start]);
  assert.equal(await calc('2027-01-01 00:30+09'), '2026-12-31 22:00');
  assert.equal(await calc('2027-03-01 09:00+09'), '2027-02-28 22:00');
  assert.equal(await calc('2027-05-10 23:59+09'), '2027-05-09 22:00');
});
