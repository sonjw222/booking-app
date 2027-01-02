// 격리 PostgreSQL(PGlite) — 실제 예약·취소 RPC 의 KST 날짜 경계 결정론적 테스트 (Issue #292 후속, 2026-12-23). 운영 접근·변경 없음.
// 대상: reserve_class / cancel_reservation (운영 본문 스냅샷, md5 대조) + calc_deadline(운영 md5 일치 저장소 SQL).
// 시계 주입: public.now() 가 세션 설정 app.now 를 돌려주고, 함수의 search_path 를 'public' → 'public','pg_catalog' 로 "SET 절만" 바꿔 설치한다(본문은 한 글자도 바꾸지 않음).
//   → 치환 범위: ① SET search_path 절 1곳 ② is_membership_eligible_for_class 는 날짜와 무관한 자격(요일·상품 규칙)이라 true 스텁. 그 외 로직은 운영 그대로.
//   → 동일성 검증: 설치된 함수의 prosrc md5 == 운영 prosrc md5 (아래 PROD_MD5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE + '/dist/index.js').href : '@electric-sql/pglite');
const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const PROD_MD5 = { reserve_class: '4659d564158b2f8dd3395c14e2a6f3b3', cancel_reservation: '7f92d21c98f7cbf0927311f240b5d63d', calc_deadline: '1ad88721c4302fe8770fb8912aa1d467' };
const RESERVE = read('tests/sql/fixtures/prod-rpc-20261223/reserve_class.sql');
const CANCEL = read('tests/sql/fixtures/prod-rpc-20261223/cancel_reservation.sql');
const CALC_FILE = read('fix_calc_deadline_open_kind_draft_proposed.sql');
const CALC = CALC_FILE.slice(CALC_FILE.indexOf('create or replace function calc_deadline('), CALC_FILE.indexOf('$$;', CALC_FILE.indexOf('as $$')) + 3);
const SP = "SET search_path TO 'public'\n";
const body = (sql, tag) => { const a = sql.indexOf(`$${tag}$`) + tag.length + 2; return sql.slice(a, sql.indexOf(`$${tag}$`, a)); };
const md5 = s => createHash('md5').update(s).digest('hex');
const shadow = sql => { assert.equal(sql.split(SP).length, 2, 'SET search_path 절은 정확히 1곳'); return sql.replace(SP, "SET search_path TO 'public', 'pg_catalog'\n"); };

const C = '00000000-0000-4000-8000-0000000000c1';
const A1 = '00000000-0000-4000-8000-0000000000a1', A2 = '00000000-0000-4000-8000-0000000000a2';
const P1 = '00000000-0000-4000-8000-0000000000b1', P2 = '00000000-0000-4000-8000-0000000000b2';
let seq = 0; const uid = () => `00000000-0000-4000-9000-${String(++seq).padStart(12, '0')}`;
const KST = s => new Date(new Date(s.replace(' ', 'T') + '+09:00').getTime()).toISOString();   // 'YYYY-MM-DD HH:MM:SS' (KST) → ISO UTC

async function world(settings = {}) {
  const db = new PGlite();
  await db.exec(`
    create function public.now() returns timestamptz language sql stable as $$ select current_setting('app.now')::timestamptz $$;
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
      cancel_source text, created_at timestamptz);
    create function is_membership_eligible_for_class(uuid, uuid) returns boolean language sql as $$ select true $$;
    insert into centers values ('${C}','approved');
    insert into profiles values ('${P1}','${A1}',true), ('${P2}','${A2}',true);
    set search_path = public, pg_catalog;`);
  await db.exec(CALC); await db.exec(shadow(RESERVE)); await db.exec(shadow(CANCEL));
  const s = { group_book_days_before: 1, group_book_time: '22:00', group_open_days_before: 30, group_open_time: '00:00', group_cancel_days_before: 1, group_cancel_time: '18:00', ...settings };
  const cols = Object.keys(s);
  await db.query(`insert into center_settings(center_id, ${cols.join(',')}) values ($1, ${cols.map((_, i) => '$' + (i + 2)).join(',')})`, [C, ...cols.map(k => s[k])]);
  return db;
}
const setNow = (db, kst) => db.query(`select set_config('app.now', $1, false)`, [KST(kst)]);
const as = (db, acc) => db.query(`select set_config('app.account_id', $1, false)`, [acc]);
const addClass = async (db, startKst, o = {}) => { const id = uid(); await db.query(`insert into classes(id, center_id, start_time, end_time, capacity, class_format, status, booking_deadline_min, cancel_deadline_min, allow_cancel) values ($1,$2,$3,$4,$5,$6,'open',$7,$8,$9)`, [id, C, KST(startKst), new Date(new Date(KST(startKst)).getTime() + 3600e3).toISOString(), o.capacity ?? 10, o.format ?? 'group', o.bookMin ?? null, o.cancelMin ?? null, o.allowCancel ?? null]); return id; };
const addMem = async (db, profile, o = {}) => { const id = uid(); await db.query(`insert into memberships(id, profile_id, center_id, remaining_count, expires_at, starts_at) values ($1,$2,$3,$4,$5,$6)`, [id, profile, C, o.remaining ?? 10, o.expires ?? null, o.starts ?? null]); return id; };
const reserve = async (db, cls, profile = P1) => { try { const r = await db.query(`select reserve_class($1,$2) r`, [cls, profile]); return { ok: true, status: r.rows[0].r.status, id: r.rows[0].r.reservation_id }; } catch (e) { return { ok: false, msg: e.message }; } };
const cancel = async (db, rid) => { try { const r = await db.query(`select cancel_reservation($1) r`, [rid]); return { ok: true, ...r.rows[0].r }; } catch (e) { return { ok: false, msg: e.message }; } };
const addRes = async (db, cls, profile, mem, status, createdKst, o = {}) => { const id = uid(); await db.query(`insert into reservations(id, class_id, profile_id, membership_id, status, waitlist_order, membership_consumed, created_at) values ($1,$2,$3,$4,$5,$6,$7,$8)`, [id, cls, profile, mem, status, o.order ?? null, status === 'confirmed', KST(createdKst)]); return id; };

test('동일성: 설치된 함수 본문 md5 == 운영 본문 md5, 치환은 SET search_path 절뿐', async () => {
  assert.equal(md5(body(RESERVE, 'function')), PROD_MD5.reserve_class);
  assert.equal(md5(body(CANCEL, 'function')), PROD_MD5.cancel_reservation);
  assert.equal(md5(CALC.slice(CALC.indexOf('$$') + 2, CALC.lastIndexOf('$$'))), PROD_MD5.calc_deadline);
  const db = await world();
  const r = await db.query(`select proname, md5(prosrc) m from pg_proc where proname in ('reserve_class','cancel_reservation','calc_deadline')`);
  for (const x of r.rows) assert.equal(x.m, PROD_MD5[x.proname], x.proname);
  assert.equal(shadow(RESERVE).replace("'public', 'pg_catalog'", "'public'"), RESERVE);   // 치환은 그 한 곳뿐
  assert.equal(shadow(CANCEL).replace("'public', 'pg_catalog'", "'public'"), CANCEL);
});

test('예약 마감(전날 22:00) 경계: 21:59:59 허용 / 22:00:00 정각 허용(> 비교) / 22:00:01 차단', async () => {
  const db = await world(); await as(db, A1); await addMem(db, P1);
  const c1 = await addClass(db, '2026-12-07 10:00:00'), c2 = await addClass(db, '2026-12-07 11:00:00'), c3 = await addClass(db, '2026-12-07 12:00:00');
  await setNow(db, '2026-12-06 21:59:59'); assert.equal((await reserve(db, c1)).status, 'confirmed');
  await setNow(db, '2026-12-06 22:00:00'); assert.equal((await reserve(db, c2)).status, 'confirmed');
  await setNow(db, '2026-12-06 22:00:01'); const r = await reserve(db, c3); assert.equal(r.ok, false); assert.match(r.msg, /예약 마감시간이 지났어요/);
});

test('KST 자정: 수업 00:30 — 23:59:59 는 전날 마감 지남, 00:00:00 은 당일 예약(마감=수업 시작) 허용, 00:30:00 은 시작됨', async () => {
  const db = await world(); await as(db, A1); await addMem(db, P1);
  const c = await addClass(db, '2026-12-07 00:30:00');
  await setNow(db, '2026-12-06 23:59:59'); assert.match((await reserve(db, c)).msg, /예약 마감시간이 지났어요/);
  await setNow(db, '2026-12-07 00:00:00'); assert.equal((await reserve(db, c)).status, 'confirmed');
  const c2 = await addClass(db, '2026-12-07 00:30:00'); await setNow(db, '2026-12-07 00:30:00'); assert.match((await reserve(db, c2)).msg, /수업이 시작되었습니다/);
});

// 월말·연말·윤년: 당일 예약 불허 센터 — 전날 23:59:58(KST) 예약 가능(예약 마감 23:59:59), 날짜가 바뀐 00:00:00 에는 "당일 예약 불가"
for (const [name, dayBefore, day] of [['11월→12월', '2026-11-30', '2026-12-01'], ['연말→연초', '2026-12-31', '2027-01-01'], ['윤년 2/28→2/29', '2028-02-28', '2028-02-29'], ['윤년 2/29→3/1', '2028-02-29', '2028-03-01'], ['평년 2/28→3/1', '2027-02-28', '2027-03-01']]) {
  test(`날짜 경계(${name}): 당일 예약 불허 센터`, async () => {
    const db = await world({ allow_same_day_booking: false, group_book_days_before: 1, group_book_time: '23:59:59', group_open_days_before: 60 }); await as(db, A1); await addMem(db, P1);
    const a = await addClass(db, `${day} 10:00:00`), b = await addClass(db, `${day} 11:00:00`);
    await setNow(db, `${dayBefore} 23:59:58`); assert.equal((await reserve(db, a)).status, 'confirmed', '전날 23:59:58');
    await setNow(db, `${day} 00:00:00`); assert.match((await reserve(db, b)).msg, /당일 예약은 허용되지 않아요/, '날짜가 바뀐 정각');
  });
}

test('UTC 와 KST 날짜가 다른 구간(UTC 12-06 16:00 = KST 12-07 01:00): 당일 판정은 KST', async () => {
  const db = await world({ allow_same_day_booking: false }); await as(db, A1); await addMem(db, P1);
  const c = await addClass(db, '2026-12-07 10:00:00');
  await db.query(`select set_config('app.now', '2026-12-06T16:00:00Z', false)`);
  assert.match((await reserve(db, c)).msg, /당일 예약은 허용되지 않아요/);   // UTC 날짜(12-06)로 판정하면 전날로 보여 통과했을 것
});

test('수강권 기간 경계(KST 날짜): 만료일 전날 23:59:59 유효 / 만료 다음날 00:00:00 무효, 시작일 전날 무효 / 시작일 00:00:00 유효', async () => {
  const exp = await world({ group_book_days_before: 0, group_book_time: '23:59:59' }); await as(exp, A1);
  await addMem(exp, P1, { expires: '2026-12-06' });
  const c1 = await addClass(exp, '2026-12-07 03:00:00'), c2 = await addClass(exp, '2026-12-07 04:00:00');
  await setNow(exp, '2026-12-06 23:59:59'); assert.equal((await reserve(exp, c1)).status, 'confirmed');
  await setNow(exp, '2026-12-07 00:00:00'); assert.match((await reserve(exp, c2)).msg, /사용할 수 있는 수강권이 없어요/);
  const st = await world({ group_book_days_before: 0, group_book_time: '23:59:59' }); await as(st, A1);
  await addMem(st, P1, { starts: '2026-12-07' });
  const d1 = await addClass(st, '2026-12-07 03:00:00'), d2 = await addClass(st, '2026-12-07 04:00:00');
  await setNow(st, '2026-12-06 23:59:59'); assert.match((await reserve(st, d1)).msg, /사용할 수 있는 수강권이 없어요/);
  await setNow(st, '2026-12-07 00:00:00'); assert.equal((await reserve(st, d2)).status, 'confirmed');
});

test('일일 예약 한도: KST 날짜 기준(UTC 날짜가 같아도 KST 날짜가 다르면 별개)', async () => {
  const db = await world({ daily_book_limit_enabled: true, daily_book_limit: 1, group_book_days_before: 0, group_book_time: '23:59:59', group_open_days_before: 30 }); await as(db, A1); await addMem(db, P1);
  await setNow(db, '2026-12-05 09:00:00');
  const first = await addClass(db, '2026-12-07 00:30:00');       // UTC 12-06 15:30, KST 12-07
  const sameKst = await addClass(db, '2026-12-07 23:30:00');     // UTC 12-07 14:30, KST 12-07 → 한도 초과
  const prevKst = await addClass(db, '2026-12-06 23:30:00');     // UTC 12-06 14:30(첫 수업과 UTC 날짜 같음), KST 12-06 → 별개
  const f1 = await reserve(db, first); assert.equal(f1.status, 'confirmed', JSON.stringify(f1));
  assert.match((await reserve(db, sameKst)).msg, /하루 예약 가능 횟수/);
  assert.equal((await reserve(db, prevKst)).status, 'confirmed');
});

test('취소 마감(전날 18:00) 경계: 17:59:59 / 18:00:00 정각 허용 / 18:00:01 차단', async () => {
  for (const [now, ok] of [['2026-12-06 17:59:59', true], ['2026-12-06 18:00:00', true], ['2026-12-06 18:00:01', false]]) {
    const db = await world(); await as(db, A1); const m = await addMem(db, P1); const c = await addClass(db, '2026-12-07 10:00:00');
    const r = await addRes(db, c, P1, m, 'confirmed', '2026-12-01 09:00:00'); await setNow(db, now);
    const out = await cancel(db, r); assert.equal(out.ok, ok, now); if (!ok) assert.match(out.msg, /취소 마감시간이 지났어요/);
  }
});

test('수업 개별 취소 마감(cancel_deadline_min=60): 시작 60분 전 정각 허용 / 1초 후 차단 / 시작 후 차단', async () => {
  for (const [now, expect] of [['2026-12-07 08:59:59', true], ['2026-12-07 09:00:00', true], ['2026-12-07 09:00:01', false], ['2026-12-07 10:00:00', false]]) {
    const db = await world(); await as(db, A1); const m = await addMem(db, P1); const c = await addClass(db, '2026-12-07 10:00:00', { cancelMin: 60 });
    const r = await addRes(db, c, P1, m, 'confirmed', '2026-12-01 09:00:00'); await setNow(db, now);
    assert.equal((await cancel(db, r)).ok, expect, now);
  }
});

test('취소 마감이 KST 자정을 넘는 수업(00:30 수업, 마감 당일 00:10): 12-06 23:59:59 허용, 12-07 00:10:00 허용, 00:10:01 차단', async () => {
  for (const [now, ok] of [['2026-12-06 23:59:59', true], ['2026-12-07 00:10:00', true], ['2026-12-07 00:10:01', false]]) {
    const db = await world({ group_cancel_days_before: 0, group_cancel_time: '00:10' }); await as(db, A1); const m = await addMem(db, P1); const c = await addClass(db, '2026-12-07 00:30:00');
    const r = await addRes(db, c, P1, m, 'confirmed', '2026-12-01 09:00:00'); await setNow(db, now);
    assert.equal((await cancel(db, r)).ok, ok, now);
  }
});

test('늦은 취소 차감 센터: 마감 후 취소는 허용되지만 환불 없음(deducted)', async () => {
  const db = await world({ deduct_on_late_cancel: true }); await as(db, A1); const m = await addMem(db, P1, { remaining: 4 }); const c = await addClass(db, '2026-12-07 10:00:00');
  const r = await addRes(db, c, P1, m, 'confirmed', '2026-12-01 09:00:00'); await setNow(db, '2026-12-06 19:00:00');
  const out = await cancel(db, r); assert.equal(out.ok, true); assert.equal(out.deducted, true);
  assert.equal((await db.query(`select remaining_count c from memberships where id=$1`, [m])).rows[0].c, 4);
});

test('대기 승급 시 수강권 기간(KST 날짜): 만료일 전날 23:59:59 승급 / 다음날 00:00:01 승급 안 됨', async () => {
  for (const [now, promoted] of [['2026-12-05 23:59:59', true], ['2026-12-06 00:00:01', false]]) {
    const db = await world({ group_cancel_days_before: 1, group_cancel_time: '23:59:59' });
    const m1 = await addMem(db, P1), m2 = await addMem(db, P2, { expires: '2026-12-05' });
    const c = await addClass(db, '2026-12-07 10:00:00', { capacity: 1 });
    const r1 = await addRes(db, c, P1, m1, 'confirmed', '2026-12-01 09:00:00'); await addRes(db, c, P2, m2, 'waitlisted', '2026-12-01 09:05:00', { order: 1 });
    await as(db, A1); await setNow(db, now);
    const out = await cancel(db, r1); assert.equal(out.ok, true, now); assert.equal(out.waitlist_promoted, promoted, now);
  }
});

test('재현성: 같은 시나리오를 새 DB 에서 두 번 실행해도 결과 동일', async () => {
  const run = async () => {
    const db = await world(); await as(db, A1); await addMem(db, P1); const c = await addClass(db, '2026-12-07 10:00:00');
    const out = []; for (const now of ['2026-12-06 21:59:59', '2026-12-06 22:00:01']) { await setNow(db, now); const r = await reserve(db, c); out.push(r.ok ? r.status : r.msg); }
    return out;
  };
  assert.deepEqual(await run(), await run());
});

// ───────── 2027-01-02 (#292 재조사): 월말·연말·윤년 경계 확장 + "fixture 생성 시점 ≠ 실행 시점" 메커니즘 ─────────
const CAL = [['11월→12월', '2026-11-30', '2026-12-01'], ['연말→연초', '2026-12-31', '2027-01-01'], ['윤년 2/28→2/29', '2028-02-28', '2028-02-29'], ['윤년 2/29→3/1', '2028-02-29', '2028-03-01'], ['평년 2/28→3/1', '2027-02-28', '2027-03-01']];
for (const [name, dayBefore, day] of CAL) {
  test(`취소 마감(전날 18:00) 달력 경계(${name}): 전날 18:00:00 허용 / 18:00:01 차단`, async () => {
    for (const [hhmmss, ok] of [['18:00:00', true], ['18:00:01', false]]) {
      const db = await world(); await as(db, A1); const m = await addMem(db, P1); const c = await addClass(db, `${day} 10:00:00`);
      const r = await addRes(db, c, P1, m, 'confirmed', `${dayBefore} 00:00:00`); await setNow(db, `${dayBefore} ${hhmmss}`);
      const out = await cancel(db, r); assert.equal(out.ok, ok, `${dayBefore} ${hhmmss}`); if (!ok) assert.match(out.msg, /취소 마감시간이 지났어요/);
    }
  });
  test(`수강권 만료일(KST 날짜) 달력 경계(${name}): 만료일 23:59:59 유효 / 다음날 00:00:00 무효`, async () => {
    const db = await world({ group_book_days_before: 0, group_book_time: '23:59:59' }); await as(db, A1);
    await addMem(db, P1, { expires: dayBefore });
    const c1 = await addClass(db, `${day} 03:00:00`), c2 = await addClass(db, `${day} 04:00:00`);
    await setNow(db, `${dayBefore} 23:59:59`); assert.equal((await reserve(db, c1)).status, 'confirmed');
    await setNow(db, `${day} 00:00:00`); assert.match((await reserve(db, c2)).msg, /사용할 수 있는 수강권이 없어요/);
  });
  test(`일일 예약 한도(KST 날짜) 달력 경계(${name}): 전날·당일은 별개 날짜로 센다`, async () => {
    const db = await world({ daily_book_limit_enabled: true, daily_book_limit: 1, group_book_days_before: 0, group_book_time: '23:59:59', group_open_days_before: 60 }); await as(db, A1); await addMem(db, P1);
    await setNow(db, `${dayBefore} 08:00:00`);
    const a = await addClass(db, `${dayBefore} 23:30:00`), b = await addClass(db, `${day} 00:30:00`), b2 = await addClass(db, `${day} 12:00:00`);
    assert.equal((await reserve(db, a)).status, 'confirmed');
    assert.equal((await reserve(db, b)).status, 'confirmed', '자정 넘어 1시간 차이여도 다른 KST 날짜');
    assert.match((await reserve(db, b2)).msg, /하루 예약 가능 횟수/, '같은 KST 날짜의 두 번째');
  });
}

// 시계 주입으로 본 "hoursFromNow(+3h) 로 만든 수업"의 결과 — 같은 코드가 실행 시각(KST)에 따라 결과가 달라지는 것을 결정론적으로 재현한다.
// (통합 테스트의 createFutureTestClass(+3h) 는 KST 21:00 이후 실행되면 수업이 '내일' 수업이 된다 — Issue #292 의 [OPS-BOUNDARY] 가설의 메커니즘)
test('fixture +3h 수업: 당일 예약 불허 센터에서 KST 20:59 실행은 "당일"로 차단, 21:00 실행은 "내일" 수업이라 허용 — 같은 픽스처 코드가 실행 시각으로 결과가 갈린다', async () => {
  const run = async (nowKst, classKst) => {
    const db = await world({ allow_same_day_booking: false, group_book_days_before: 0, group_book_time: '23:59:59', group_open_days_before: 30 }); await as(db, A1); await addMem(db, P1);
    const c = await addClass(db, classKst); await setNow(db, nowKst); const r = await reserve(db, c); return r.ok ? r.status : r.msg;
  };
  assert.match(await run('2026-12-06 20:59:00', '2026-12-06 23:59:00'), /당일 예약은 허용되지 않아요/);   // +3h = 같은 날 23:59
  assert.equal(await run('2026-12-06 21:00:00', '2026-12-07 00:00:00'), 'confirmed');                  // +3h = 다음 날 00:00
  // 분 단위 위치: 20:59:59 → 23:59:59(당일) / 21:00:01 → 00:00:01(익일)
  assert.match(await run('2026-12-06 20:59:59', '2026-12-06 23:59:59'), /당일 예약은 허용되지 않아요/);
  assert.equal(await run('2026-12-06 21:00:01', '2026-12-07 00:00:01'), 'confirmed');
});

test('클라이언트 시각 무관: reserve_class/cancel_reservation 은 시각 인자를 받지 않고 DB 시각(now)만 쓴다(브라우저 시계 차이의 영향 없음)', async () => {
  const db = await world();
  const r = await db.query(`select p.proname, pg_get_function_identity_arguments(p.oid) args from pg_proc p where p.proname in ('reserve_class','cancel_reservation') order by 1`);
  assert.deepEqual(r.rows.map(x => [x.proname, x.args.replace(/\s+/g, ' ')]), [['cancel_reservation', 'p_reservation_id uuid'], ['reserve_class', 'p_class_id uuid, p_profile_id uuid']]);
  assert.doesNotMatch(body(RESERVE, 'function'), /current_setting\('request\./);
});
