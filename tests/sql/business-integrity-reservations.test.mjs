// 격리 PostgreSQL(PGlite) — 예약·수강권 정합성(Production Reliability Sprint B-1/B-2, 2026-12-24). 운영 접근·변경 없음. 신규 테스트만 추가(기존 fixture 는 읽기 전용 재사용).
// 대상: 운영 본문 스냅샷 reserve_class / cancel_reservation (tests/sql/fixtures/prod-rpc-20261223, 운영 md5 는 kst-rpc-boundaries.test.mjs 가 대조) + schema.sql 의 unique_active_reservation.
// 한계(중요): PGlite 는 단일 연결이라 "진짜 병렬 경쟁"은 재현하지 못한다. 여기서는 (1) 직렬화된 모든 호출 순서에서 불변식이 유지되는지(모델 기반 시퀀스),
//   (2) 병렬 안전성의 구조적 전제(수업 행 FOR UPDATE, 수강권 FOR UPDATE, DB 유니크 인덱스)가 본문에 존재하는지를 검증한다. 진짜 병렬 검증은 CONCURRENCY_TEST_REPORT.md 의 NOT_MEASURED 항목.
// 실행: PGLITE_MODULE=<pglite 디렉터리> node --test tests/sql/business-integrity-reservations.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE + '/dist/index.js').href : '@electric-sql/pglite');
const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const RESERVE = read('tests/sql/fixtures/prod-rpc-20261223/reserve_class.sql');
const CANCEL = read('tests/sql/fixtures/prod-rpc-20261223/cancel_reservation.sql');
const CALC_FILE = read('fix_calc_deadline_open_kind_draft_proposed.sql');
const CALC = CALC_FILE.slice(CALC_FILE.indexOf('create or replace function calc_deadline('), CALC_FILE.indexOf('$$;', CALC_FILE.indexOf('as $$')) + 3);
const SCHEMA = read('schema.sql');
const UNIQ = SCHEMA.slice(SCHEMA.indexOf('create unique index unique_active_reservation'), SCHEMA.indexOf(';', SCHEMA.indexOf('create unique index unique_active_reservation')) + 1);
const body = (sql, tag) => { const a = sql.indexOf(`$${tag}$`) + tag.length + 2; return sql.slice(a, sql.indexOf(`$${tag}$`, a)); };

const C = '00000000-0000-4000-8000-0000000000c1';
const ACC = n => `00000000-0000-4000-8000-00000000a${String(n).padStart(3, '0')}`;
const PROF = n => `00000000-0000-4000-8000-00000000b${String(n).padStart(3, '0')}`;
let seq = 0; const uid = () => `00000000-0000-4000-9000-${String(++seq).padStart(12, '0')}`;

async function world({ settings = {}, withUnique = true } = {}) {
  const db = new PGlite();
  await db.exec(`
    create function my_account_id() returns uuid language sql stable as $$ select nullif(current_setting('app.account_id', true), '')::uuid $$;
    create table centers(id uuid primary key, status text);
    create table profiles(id uuid primary key, account_id uuid, is_primary boolean default true);
    create table classes(id uuid primary key, center_id uuid, start_time timestamptz, end_time timestamptz, capacity int default 10, class_format text default 'group', status text default 'open',
      booking_deadline_min int, cancel_deadline_min int, allow_cancel boolean);
    create table center_settings(center_id uuid primary key, allow_same_day_booking boolean default true, daily_book_limit_enabled boolean default false, daily_book_limit int,
      private_max_concurrent_enabled boolean default false, private_max_concurrent int, waitlist_weekly_limit int default 0, same_day_change_hours int, same_day_change_minutes int,
      deduct_on_late_cancel boolean default false, waitlist_auto_hours int, waitlist_auto_minutes int,
      group_book_days_before int, group_book_time time, group_open_days_before int, group_open_time time, group_cancel_days_before int, group_cancel_time time,
      private_book_days_before int, private_book_time time, private_open_days_before int, private_open_time time, private_cancel_days_before int, private_cancel_time time);
    create table center_holidays(center_id uuid, holiday_date date);
    create table memberships(id uuid primary key, profile_id uuid, center_id uuid, status text default 'active', remaining_count int, expires_at date, starts_at date);
    create table reservations(id uuid primary key default gen_random_uuid(), class_id uuid, profile_id uuid, membership_id uuid, status text, waitlist_order int, membership_consumed boolean,
      cancel_source text, created_at timestamptz default now());
    create function is_membership_eligible_for_class(uuid, uuid) returns boolean language sql as $$ select true $$;
    insert into centers values ('${C}','approved');
    set search_path = public, pg_catalog;`);
  if (withUnique) await db.exec(UNIQ);
  for (let n = 1; n <= 6; n++) await db.query(`insert into profiles values ($1,$2,true)`, [PROF(n), ACC(n)]);
  await db.exec(CALC); await db.exec(RESERVE); await db.exec(CANCEL);
  const s = { group_book_days_before: 1, group_book_time: '22:00', group_open_days_before: 30, group_open_time: '00:00', group_cancel_days_before: 1, group_cancel_time: '18:00', waitlist_weekly_limit: 5, ...settings };
  const cols = Object.keys(s);
  await db.query(`insert into center_settings(center_id, ${cols.join(',')}) values ($1, ${cols.map((_, i) => '$' + (i + 2)).join(',')})`, [C, ...cols.map(k => s[k])]);
  return db;
}
const as = (db, n) => db.query(`select set_config('app.account_id', $1, false)`, [ACC(n)]);
// 수업: 현재(실시계)로부터 5일 뒤 — 예약 마감(전날 22:00)·취소 마감(전날 18:00) 모두 충분히 남음
const addClass = async (db, o = {}) => { const id = uid(); await db.query(`insert into classes(id, center_id, start_time, end_time, capacity, class_format, status) values ($1,$2, now() + interval '5 days', now() + interval '5 days 1 hour', $3, $4, 'open')`, [id, C, o.capacity ?? 10, o.format ?? 'group']); return id; };
const addMem = async (db, n, remaining = 10, o = {}) => { const id = uid(); await db.query(`insert into memberships(id, profile_id, center_id, remaining_count, expires_at, status) values ($1,$2,$3,$4,null,$5)`, [id, PROF(n), C, remaining, o.status ?? 'active']); return id; };
const reserve = async (db, n, cls) => { await as(db, n); try { const r = await db.query(`select reserve_class($1,$2) r`, [cls, PROF(n)]); return { ok: true, status: r.rows[0].r.status, id: r.rows[0].r.reservation_id }; } catch (e) { return { ok: false, msg: e.message }; } };
const cancel = async (db, n, rid) => { await as(db, n); try { const r = await db.query(`select cancel_reservation($1) r`, [rid]); return { ok: true, ...r.rows[0].r }; } catch (e) { return { ok: false, msg: e.message }; } };
const q1 = async (db, sql, args = []) => (await db.query(sql, args)).rows[0];
const remaining = async (db, m) => (await q1(db, `select remaining_count c from memberships where id=$1`, [m])).c;
const nConfirmed = async (db, cls) => (await q1(db, `select count(*)::int c from reservations where class_id=$1 and status='confirmed'`, [cls])).c;

// 불변식: (a) 정원 초과 없음 (b) 같은 (수업,회원) 활성 예약 1건 (c) 수강권 잔여 = 초기값 − (그 수강권의 confirmed & consumed 예약 수)
async function assertInvariants(db, initial, label) {
  const over = await db.query(`select c.id from classes c where (select count(*) from reservations r where r.class_id=c.id and r.status='confirmed') > c.capacity`);
  assert.equal(over.rows.length, 0, `${label}: 정원 초과`);
  const dup = await db.query(`select class_id, profile_id from reservations where status in ('confirmed','waitlisted') group by 1,2 having count(*) > 1`);
  assert.equal(dup.rows.length, 0, `${label}: 활성 예약 중복`);
  for (const [m, init] of Object.entries(initial)) {
    if (init === null) continue;
    const used = (await q1(db, `select count(*)::int c from reservations where membership_id=$1 and status='confirmed' and membership_consumed`, [m])).c;
    assert.equal(await remaining(db, m), init - used, `${label}: 수강권 ${m.slice(-4)} 잔여 불일치`);
    assert.ok((await remaining(db, m)) >= 0, `${label}: 잔여 음수`);
  }
  const wl = await db.query(`select 1 from reservations where status='waitlisted' and membership_consumed`);
  assert.equal(wl.rows.length, 0, `${label}: 대기 예약이 차감 표시됨`);
}

test('구조 전제: reserve_class 는 수업 행 FOR UPDATE 후 정원 계산, 수강권 FOR UPDATE, DB 유니크 인덱스(활성 예약 중복)가 존재한다', () => {
  const src = body(RESERVE, 'function');
  const iClassLock = src.search(/from classes\s+where id = p_class_id\s+for update/);
  const iCount = src.search(/select count\(\*\)\s+into v_confirmed/);
  const iMemLock = src.search(/limit 1\s+for update;/);
  assert.ok(iClassLock > -1 && iCount > iClassLock, '정원 count 이전에 수업 행 잠금');
  assert.ok(iMemLock > -1 && iMemLock < iCount, '수강권 행 잠금(차감 이전)');
  assert.match(UNIQ, /unique index unique_active_reservation[\s\S]*\(class_id, profile_id\)[\s\S]*status in \('confirmed', 'waitlisted'\)/);
  const csrc = body(CANCEL, 'function');
  assert.match(csrc, /where id = p_reservation_id[\s\S]*?for update;/, '취소는 예약 행 잠금');
  assert.match(csrc, /status not in \('refunded', 'transferred'\)/, '환불/양도 수강권은 취소 환급 제외');
});

test('마지막 1자리: 첫 회원 확정(1회 차감), 둘째는 대기(차감 없음), 정원 초과 없음', async () => {
  const db = await world(); const c = await addClass(db, { capacity: 1 });
  const m1 = await addMem(db, 1, 3), m2 = await addMem(db, 2, 3);
  const a = await reserve(db, 1, c), b = await reserve(db, 2, c);
  assert.equal(a.status, 'confirmed'); assert.equal(b.status, 'waitlisted');
  assert.equal(await nConfirmed(db, c), 1); assert.equal(await remaining(db, m1), 2); assert.equal(await remaining(db, m2), 3);
  await assertInvariants(db, { [m1]: 3, [m2]: 3 }, 'last-seat');
});

test('대기 미사용 센터: 정원이 찬 수업은 거절되고 예약 행·차감 없음', async () => {
  const db = await world({ settings: { waitlist_weekly_limit: 0 } }); const c = await addClass(db, { capacity: 1 });
  const m1 = await addMem(db, 1), m2 = await addMem(db, 2);
  assert.equal((await reserve(db, 1, c)).status, 'confirmed');
  const b = await reserve(db, 2, c); assert.equal(b.ok, false); assert.match(b.msg, /대기예약을 사용하지 않아요/);
  assert.equal((await q1(db, `select count(*)::int c from reservations where profile_id=$1`, [PROF(2)])).c, 0);
  assert.equal(await remaining(db, m2), 10);
  await assertInvariants(db, { [m1]: 10, [m2]: 10 }, 'no-waitlist');
});

test('동일 회원 중복 예약 / 버튼 연타 / 응답 유실 후 재시도: 2번째부터 거절되고 예약 1건·차감 1회', async () => {
  const db = await world(); const c = await addClass(db); const m = await addMem(db, 1, 5);
  const first = await reserve(db, 1, c); assert.equal(first.ok, true);
  for (let i = 0; i < 4; i++) { const r = await reserve(db, 1, c); assert.equal(r.ok, false); assert.match(r.msg, /이미 예약\(또는 대기\)한 수업/); }
  assert.equal((await q1(db, `select count(*)::int c from reservations`)).c, 1); assert.equal(await remaining(db, m), 4);
  await assertInvariants(db, { [m]: 5 }, 'retry');
});

test('DB 유니크 인덱스가 함수 검사를 우회한 직접 INSERT 의 활성 중복도 막는다(병렬 경쟁의 최종 방어선). 취소 후 재예약은 허용', async () => {
  const db = await world(); const c = await addClass(db); const m = await addMem(db, 1);
  const ins = (st) => db.query(`insert into reservations(class_id, profile_id, membership_id, status) values ($1,$2,$3,$4)`, [c, PROF(1), m, st]);
  await ins('confirmed');
  await assert.rejects(ins('confirmed'), /unique_active_reservation|duplicate key/);
  await assert.rejects(ins('waitlisted'), /unique_active_reservation|duplicate key/);
  await db.query(`update reservations set status='cancelled'`);
  await ins('confirmed');                       // 취소 이력 + 새 예약은 허용(합법)
  assert.equal((await q1(db, `select count(*)::int c from reservations where class_id=$1`, [c])).c, 2);
});

test('같은 수강권(잔여 1)으로 여러 수업 예약: 첫 수업만 성공, 나머지는 수강권 없음으로 거절, 잔여 0 이하로 내려가지 않음', async () => {
  const db = await world(); const m = await addMem(db, 1, 1);
  const cs = [await addClass(db), await addClass(db), await addClass(db)];
  const res = []; for (const c of cs) res.push(await reserve(db, 1, c));
  assert.deepEqual(res.map(r => r.ok), [true, false, false]); assert.match(res[1].msg, /사용할 수 있는 수강권이 없어요/);
  assert.equal(await remaining(db, m), 0);
  await assertInvariants(db, { [m]: 1 }, 'same-membership');
});

test('무제한 수강권(remaining_count NULL): 예약/취소해도 NULL 유지, 반복 취소 거절', async () => {
  const db = await world(); const m = await addMem(db, 1, null); const c = await addClass(db);
  const r = await reserve(db, 1, c); assert.equal(r.status, 'confirmed'); assert.equal(await remaining(db, m), null);
  assert.equal((await cancel(db, 1, r.id)).ok, true); assert.equal(await remaining(db, m), null);
  const again = await cancel(db, 1, r.id); assert.equal(again.ok, false); assert.match(again.msg, /이미 취소된 예약/);
});

test('취소: 1회 환급, 반복 취소(더블클릭)는 거절되어 이중 환급 없음, 다른 회원은 남의 예약을 취소할 수 없음', async () => {
  const db = await world(); const m = await addMem(db, 1, 4); const c = await addClass(db);
  const r = await reserve(db, 1, c); assert.equal(await remaining(db, m), 3);
  const other = await cancel(db, 2, r.id); assert.equal(other.ok, false); assert.match(other.msg, /예약을 찾을 수 없어요/);
  assert.equal(await remaining(db, m), 3);
  assert.equal((await cancel(db, 1, r.id)).ok, true); assert.equal(await remaining(db, m), 4);
  for (let i = 0; i < 3; i++) assert.equal((await cancel(db, 1, r.id)).ok, false);
  assert.equal(await remaining(db, m), 4);
  await assertInvariants(db, { [m]: 4 }, 'repeat-cancel');
});

test('환불/양도 처리된 수강권에 걸린 예약 취소: 잔여횟수 되살아나지 않음(ghost count 방지)', async () => {
  for (const st of ['refunded', 'transferred']) {
    const db = await world(); const m = await addMem(db, 1, 3); const c = await addClass(db);
    const r = await reserve(db, 1, c); assert.equal(await remaining(db, m), 2);
    await db.query(`update memberships set status=$2 where id=$1`, [m, st]);
    assert.equal((await cancel(db, 1, r.id)).ok, true);
    assert.equal(await remaining(db, m), 2, st);
  }
});

test('대기 자동 승급: 확정자 취소 → 대기 1순위만 승급(차감 1회, 순번 해제), 나머지 대기 유지, 정원 유지', async () => {
  const db = await world(); const c = await addClass(db, { capacity: 1 });
  const m = []; for (let n = 1; n <= 4; n++) m[n] = await addMem(db, n, 2);
  const r1 = await reserve(db, 1, c), r2 = await reserve(db, 2, c), r3 = await reserve(db, 3, c);
  assert.deepEqual([r1.status, r2.status, r3.status], ['confirmed', 'waitlisted', 'waitlisted']);
  const out = await cancel(db, 1, r1.id); assert.equal(out.waitlist_promoted, true);
  const st = (await db.query(`select profile_id, status, waitlist_order, membership_consumed from reservations where status in ('confirmed','waitlisted') order by created_at, id`)).rows;
  assert.equal(st.filter(x => x.status === 'confirmed').length, 1);
  const promoted = st.find(x => x.status === 'confirmed'); assert.equal(promoted.profile_id, PROF(2)); assert.equal(promoted.waitlist_order, null); assert.equal(promoted.membership_consumed, true);
  assert.equal(await remaining(db, m[2]), 1); assert.equal(await remaining(db, m[3]), 2); assert.equal(await remaining(db, m[1]), 2);
  await assertInvariants(db, Object.fromEntries([1, 2, 3, 4].map(n => [m[n], 2])), 'promotion');
});

test('대기 승급 건너뛰기: 1순위 대기자의 수강권 잔여가 이미 0이면 다음 순번이 승급(1순위는 대기 유지), 정원 초과 없음', async () => {
  const db = await world(); const c = await addClass(db, { capacity: 1 });
  const m1 = await addMem(db, 1, 3), m2 = await addMem(db, 2, 1), m3 = await addMem(db, 3, 3);
  const r1 = await reserve(db, 1, c); await reserve(db, 2, c); await reserve(db, 3, c);   // 2,3 대기
  const c2 = await addClass(db); await reserve(db, 2, c2);                                 // 대기자 2 의 유일한 횟수를 다른 수업에서 소진
  assert.equal(await remaining(db, m2), 0);
  const out = await cancel(db, 1, r1.id); assert.equal(out.waitlist_promoted, true);
  const w2 = await q1(db, `select status from reservations where profile_id=$1 and class_id=$2`, [PROF(2), c]);
  const w3 = await q1(db, `select status from reservations where profile_id=$1 and class_id=$2`, [PROF(3), c]);
  assert.equal(w2.status, 'waitlisted'); assert.equal(w3.status, 'confirmed');
  await assertInvariants(db, { [m1]: 3, [m2]: 1, [m3]: 3 }, 'skip');
});

test('대기 승급 불가(대기자 전원 수강권 소진): 취소는 성공하고 승급 없음, 정원은 비워둠', async () => {
  const db = await world(); const c = await addClass(db, { capacity: 1 });
  const m1 = await addMem(db, 1, 2), m2 = await addMem(db, 2, 1);
  const r1 = await reserve(db, 1, c); await reserve(db, 2, c); await reserve(db, 2, await addClass(db));
  const out = await cancel(db, 1, r1.id); assert.equal(out.ok, true); assert.equal(out.waitlist_promoted, false);
  assert.equal(await nConfirmed(db, c), 0);
  await assertInvariants(db, { [m1]: 2, [m2]: 1 }, 'no-promotion');
});

test('대기자 자가취소: 환급·승급 없이 취소, 다른 대기자 순번 영향 없음', async () => {
  const db = await world(); const c = await addClass(db, { capacity: 1 });
  const m = []; for (let n = 1; n <= 3; n++) m[n] = await addMem(db, n, 2);
  await reserve(db, 1, c); const w = await reserve(db, 2, c); await reserve(db, 3, c);
  const out = await cancel(db, 2, w.id); assert.equal(out.ok, true); assert.equal(out.waitlist_promoted, false);
  assert.equal(await remaining(db, m[2]), 2);
  assert.equal((await q1(db, `select status from reservations where profile_id=$1`, [PROF(3)])).status, 'waitlisted');
  await assertInvariants(db, Object.fromEntries([1, 2, 3].map(n => [m[n], 2])), 'waitlist-self-cancel');
});

// 결정론적 의사난수 — 같은 시퀀스를 항상 재현
const rng = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
test('모델 기반 시퀀스(재현 가능, 시드 3개 × 60연산): 임의의 예약/취소/반복취소 순서에서도 정원·중복·수강권 불변식이 매 단계 유지된다', async () => {
  for (const seed of [11, 2026, 1224]) {
    const rand = rng(seed); const db = await world();
    const classes = [await addClass(db, { capacity: 2 }), await addClass(db, { capacity: 1 }), await addClass(db, { capacity: 3 })];
    const initial = {}; const mem = [];
    for (let n = 1; n <= 5; n++) { mem[n] = await addMem(db, n, n === 5 ? 1 : 3); initial[mem[n]] = n === 5 ? 1 : 3; }
    const made = [];   // {n, id}
    for (let step = 0; step < 60; step++) {
      const n = 1 + Math.floor(rand() * 5);
      if (rand() < 0.6 || made.length === 0) {
        const r = await reserve(db, n, classes[Math.floor(rand() * classes.length)]);
        if (r.ok) made.push({ n, id: r.id });
      } else {
        const t = made[Math.floor(rand() * made.length)];
        await cancel(db, rand() < 0.15 ? (t.n % 5) + 1 : t.n, t.id);   // 일부는 타인이 시도(거절돼야 함)/이미 취소된 예약 반복
      }
      await assertInvariants(db, initial, `seed ${seed} step ${step}`);
    }
    await db.close();
  }
});
