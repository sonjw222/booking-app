// 격리된 PostgreSQL(PGlite) 테스트 — 네트워크/Supabase 자격 증명/Production 접근 없음.
// Production 라이브 함수(is_membership_eligible_for_class / usable_memberships_for_classes, 2026-10-03 스냅샷)를 그대로 올려
// "예약조건 whitelist 원칙"을 대량 조합으로 검증한다. 시간은 Asia/Seoul 기준(함수가 같은 기준을 쓴다).
// 실행: PGLITE_MODULE=/private/tmp/refund-sql-test/node_modules/@electric-sql/pglite node --test tests/sql/reservation-rules-live-defs.test.mjs
// 한계: PGlite는 단일 연결이라 진짜 동시성은 재현하지 못한다(동시성은 Production QA에서 검증). reserve_with_membership 본문은 여기서 올리지 않는다.
// FINDING 표시 테스트는 "원칙을 단언"하지만 라이브가 어긋나므로 todo로 둔다(현재 라이브 동작의 증거 — 고쳐지면 todo가 통과로 바뀐다).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE + '/dist/index.js').href : '@electric-sql/pglite');
const liveDefs = readFileSync(new URL('./live-eligibility-defs-20261003.sql', import.meta.url), 'utf8');

const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const CENTER = uid(1), OTHER_CENTER = uid(2), ME = uid(3), ACCOUNT = uid(4);
let seq = 100;
const next = () => uid(seq++);

async function db0() {
  const db = new PGlite();
  await db.exec(`
    create table profiles(id uuid primary key, account_id uuid, name text);
    create table classes(id uuid primary key, center_id uuid, title text, pass_selection_mode text default 'all', start_time timestamptz);
    create table products(id uuid primary key, product_kind text default 'pass');
    create table memberships(id uuid primary key, profile_id uuid, center_id uuid, product_id uuid, product_name text, status text default 'active',
      remaining_count int, expires_at date, starts_at date, bound_day_of_week int, bound_start_time time, issued_at date);
    create table membership_schedule_rules(id uuid default gen_random_uuid(), product_id uuid, day_of_week int, start_time time, class_title text);
    create table class_allowed_products(class_id uuid, product_id uuid);
    create function my_account_id() returns uuid language sql as $$ select '${ACCOUNT}'::uuid $$;
    insert into profiles values ('${ME}','${ACCOUNT}','QA');
  `);
  await db.exec(liveDefs);
  return db;
}
const kst = (ymd, hhmm) => `${ymd}T${hhmm}:00+09:00`;
const dowOf = ymd => { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
// 2026-11-02 = 월요일(KST/달력 동일). 요일별 날짜
const DATE = { 1: '2026-11-02', 2: '2026-11-03', 3: '2026-11-04', 4: '2026-11-05', 5: '2026-11-06', 6: '2026-11-07', 0: '2026-11-08' };

async function addClass(db, { dow, time, title, mode = 'all', center = CENTER, ymd }) {
  const id = next();
  await db.query('insert into classes values ($1,$2,$3,$4,$5)', [id, center, title, mode, kst(ymd ?? DATE[dow], time)]);
  return { id, dow, time, title };
}
async function addProduct(db, rules, kind = 'pass') {
  const id = next();
  await db.query('insert into products values ($1,$2)', [id, kind]);
  for (const r of rules) await db.query('insert into membership_schedule_rules(product_id,day_of_week,start_time,class_title) values ($1,$2,$3,$4)', [id, r.dow, r.time, r.title]);
  return id;
}
async function addMembership(db, productId, o = {}) {
  const id = next();
  await db.query(`insert into memberships(id,profile_id,center_id,product_id,product_name,status,remaining_count,expires_at,starts_at,bound_day_of_week,bound_start_time)
    values ($1,$2,$3,$4,'m',$5,$6,'2099-01-01','2000-01-01',$7,$8)`, [id, ME, o.center ?? CENTER, productId, o.status ?? 'active', o.remaining === undefined ? 50 : o.remaining, o.boundDow ?? null, o.boundTime ?? null]);
  return id;
}
const eligible = async (db, m, c) => (await db.query('select is_membership_eligible_for_class($1,$2) as ok', [m, c])).rows[0].ok;
const usable = async (db, classIds) => {
  const r = await db.query('select class_id, membership_id from usable_memberships_for_classes($1::uuid[], $2::uuid)', [classIds, ME]);
  return new Set(r.rows.map(x => `${x.class_id}|${x.membership_id}`));
};

// 원칙 oracle(서버 구현 복사 아님): 규칙 OR, 필드는 null=와일드/아니면 정확 일치, bound는 AND, 규칙 0개=자유
const principle = (rules, bound, c) => {
  if (bound.dow != null && bound.dow !== c.dow) return false;
  if (bound.time != null && bound.time !== c.time) return false;
  if (rules.length === 0) return true;
  return rules.some(r => (r.dow == null || r.dow === c.dow) && (r.time == null || r.time === c.time) && (r.title == null || r.title === c.title));
};

const SCHEDULE = [
  [1, '09:00', '기초반'], [1, '10:00', '기초반'], [1, '19:00', '정규반'], [1, '19:00', '고급반'], [1, '20:00', '정규반'],
  [2, '09:00', '기초반'], [2, '19:00', '정규반'], [2, '20:00', '고급반'],
  [3, '07:00', '새벽반'], [3, '19:00', '정규반'], [3, '20:30', '정규반'],
  [4, '19:00', '정규반'], [5, '19:40', '개인안무반'], [5, '19:40', '정규반'],
  [6, '10:00', '정규반'], [6, '16:30', '정규반'],
  [0, '07:10', '정규반'], [0, '11:30', '정규반'], [0, '19:30', '정규반'],
  [1, '00:10', '경계반'], [0, '23:50', '경계반'],
];
const R = (dow, time, title) => ({ dow, time, title });
const PRODUCTS = {
  P0_free: [], P1_single: [R(1, '19:00', '정규반')],
  P2_sameDayMany: [R(1, '09:00', '기초반'), R(1, '19:00', '정규반'), R(1, '20:00', '정규반')],
  P3_multiDay: [R(1, '19:00', '정규반'), R(3, '20:30', '정규반'), R(5, '19:40', '개인안무반')],
  P4_sameTimeOtherTitle: [R(5, '19:40', '개인안무반')],
  P7_dayOnly: [R(1, null, null)], P8_anyDayTime1900: [R(null, '19:00', null)], P9_timeAnyTitle: [R(5, '19:40', null)],
  P10_anyDayTimeTitle: [R(null, null, '정규반')], P11_mixed: [R(null, null, '기초반'), R(3, '19:00', '정규반')],
  P_kstMon: [R(1, '00:10', '경계반')], P_kstSun: [R(0, '23:50', '경계반')],
  P_utcMisread: [R(0, '15:10', '경계반'), R(0, '14:50', '경계반'), R(1, '23:50', '경계반')],
};
const BOUNDS = [{ dow: null, time: null }, { dow: 1, time: null }, { dow: 1, time: '20:00' }, { dow: 3, time: '19:00' }, { dow: 6, time: null }];

test('원칙 matrix: 라이브 판정 함수가 모든 (상품 × 수업 × bound) 조합에서 whitelist 원칙과 일치하고, UI 후보 함수(usable_memberships_for_classes)와도 일치한다', async () => {
  const db = await db0();
  try {
    const classes = [];
    for (const [dow, time, title] of SCHEDULE) classes.push(await addClass(db, { dow, time, title }));
    const ids = classes.map(c => c.id);
    let checks = 0; const bad = [];
    for (const [pname, rules] of Object.entries(PRODUCTS)) {
      const pid = await addProduct(db, rules);
      for (const b of BOUNDS) {
        const m = await addMembership(db, pid, { boundDow: b.dow, boundTime: b.time });
        const ui = await usable(db, ids);
        for (const c of classes) {
          const exp = principle(rules, b, c);
          const srv = await eligible(db, m, c.id);
          const u = ui.has(`${c.id}|${m}`);
          checks += 2;
          if (exp !== srv) bad.push({ pname, b, c: `${c.dow} ${c.time} ${c.title}`, check: 'principle==server', exp, srv });
          if (u !== srv) bad.push({ pname, b, c: `${c.dow} ${c.time} ${c.title}`, check: 'ui==server', u, srv });
        }
      }
    }
    assert.ok(checks >= 1000, `검증 수 ${checks}`);
    assert.deepEqual(bad, []);
  } finally { await db.close(); }
});

test('KST 요일 매핑: DB dow 0=일…6=토, 월 00:10 KST는 UTC로는 일요일이지만 월요일로 판정, 일 23:50 KST도 일요일', async () => {
  const db = await db0();
  try {
    const mon = await addClass(db, { dow: 1, time: '00:10', title: 'T' });
    const sun = await addClass(db, { dow: 0, time: '23:50', title: 'T' });
    const utc = (await db.query(`select extract(dow from start_time at time zone 'UTC')::int as d from classes where id=$1`, [mon.id])).rows[0].d;
    assert.equal(utc, 0, 'UTC로 읽으면 일요일(이 경계가 위험한 이유)');
    const pMon = await addMembership(db, await addProduct(db, [R(1, '00:10', 'T')]));
    const pSunWrong = await addMembership(db, await addProduct(db, [R(0, '15:10', 'T')]));   // UTC 해석 값
    assert.equal(await eligible(db, pMon, mon.id), true);
    assert.equal(await eligible(db, pMon, sun.id), false);
    assert.equal(await eligible(db, pSunWrong, mon.id), false);
    const pSun = await addMembership(db, await addProduct(db, [R(0, '23:50', 'T')]));
    assert.equal(await eligible(db, pSun, sun.id), true);
    assert.equal(await eligible(db, pSun, mon.id), false);
    for (const d of [0, 1, 2, 3, 4, 5, 6]) assert.equal(dowOf(DATE[d]), d);
  } finally { await db.close(); }
});

test('같은 제목이 여러 요일/시간에 있어도 title만으로는 허용되지 않는다(규칙: 월 19:00 정규반)', async () => {
  const db = await db0();
  try {
    const m = await addMembership(db, await addProduct(db, [R(1, '19:00', '정규반')]));
    const cs = [await addClass(db, { dow: 1, time: '19:00', title: '정규반' }), await addClass(db, { dow: 2, time: '19:00', title: '정규반' }),
      await addClass(db, { dow: 3, time: '20:30', title: '정규반' }), await addClass(db, { dow: 1, time: '20:00', title: '정규반' }), await addClass(db, { dow: 1, time: '19:00', title: '고급반' })];
    assert.deepEqual(await Promise.all(cs.map(c => eligible(db, m, c.id))), [true, false, false, false, false]);
    // 별도 날짜의 같은 요일/시간/제목은 허용(주간 반복 규칙)
    const next = await addClass(db, { dow: 1, time: '19:00', title: '정규반', ymd: '2026-11-09' });
    assert.equal(await eligible(db, m, next.id), true);
  } finally { await db.close(); }
});

test('다른 센터: 판정 함수는 센터를 보지 않지만 UI 후보 함수는 센터 일치를 요구한다(예약 RPC가 센터를 강제하는지는 Production QA에서 확인)', async () => {
  const db = await db0();
  try {
    const m = await addMembership(db, await addProduct(db, [R(1, '19:00', '정규반')]), { center: CENTER });
    const other = await addClass(db, { dow: 1, time: '19:00', title: '정규반', center: OTHER_CENTER });
    const ui = await usable(db, [other.id]);
    assert.equal(ui.has(`${other.id}|${m}`), false);
  } finally { await db.close(); }
});

test('UI 후보 함수는 만료/기간/횟수/상태가 무효인 수강권을 제외한다', async () => {
  const db = await db0();
  try {
    const c = await addClass(db, { dow: 4, time: '19:00', title: '정규반' });
    const pid = await addProduct(db, []);
    const ok = await addMembership(db, pid);
    const bads = [await addMembership(db, pid, { status: 'expired' }), await addMembership(db, pid, { status: 'paused' }), await addMembership(db, pid, { status: 'refunded' }),
      await addMembership(db, pid, { status: 'transferred' }), await addMembership(db, pid, { remaining: 0 })];
    await db.query(`update memberships set expires_at = '2000-01-02' where id = $1`, [await addMembership(db, pid)]);
    const ui = await usable(db, [c.id]);
    assert.equal(ui.has(`${c.id}|${ok}`), true);
    for (const b of bads) assert.equal(ui.has(`${c.id}|${b}`), false);
    const fut = await addMembership(db, pid); await db.query(`update memberships set starts_at = '2099-01-01' where id=$1`, [fut]);
    assert.equal((await usable(db, [c.id])).has(`${c.id}|${fut}`), false);
  } finally { await db.close(); }
});

// ───── FINDING 증거(todo): 원칙을 단언하지만 라이브 정의가 어긋남. 라이브가 수정되면 todo가 통과로 바뀐다. ─────
test('FINDING-F1 수업명 매칭: 판정 함수가 부분 일치(LIKE %…%)를 쓴다 — 규칙 "정규반"이 "정규반 심화"를 허용하지만 UI 후보 함수는 정확 일치로 거부(UI 숨김 ≠ 서버 허용)', { todo: 'F1: 서버는 LIKE 부분 일치, UI 후보/클라이언트는 정확 일치' }, async () => {
  const db = await db0();
  try {
    const m = await addMembership(db, await addProduct(db, [R(1, '19:00', '정규반')]));
    const c = await addClass(db, { dow: 1, time: '19:00', title: '정규반 심화' });
    const srv = await eligible(db, m, c.id);
    const ui = (await usable(db, [c.id])).has(`${c.id}|${m}`);
    assert.equal(ui, false, 'UI 후보는 정확 일치라 거부');
    assert.equal(srv, false, '원칙: 정확 일치가 아니면 거부(서버)');
  } finally { await db.close(); }
});

test('FINDING-F1b 수업명 LIKE 와일드카드: 규칙 class_title "%" 또는 "_"가 모든 수업명을 허용한다', { todo: 'F1b: class_title이 LIKE 패턴으로 해석됨' }, async () => {
  const db = await db0();
  try {
    const c = await addClass(db, { dow: 1, time: '19:00', title: '고급반' });
    for (const pat of ['%', '_']) {
      const m = await addMembership(db, await addProduct(db, [R(1, '19:00', pat)]));
      assert.equal(await eligible(db, m, c.id), false, `규칙 "${pat}"는 리터럴 제목이어야 함`);
    }
  } finally { await db.close(); }
});

test('FINDING-F2 selected 수업에서 허용 목록에 있는 상품은 예약조건(요일/시간/수업명)을 무시한다(override) — "양쪽 모두 허용할 때만" 원칙과 다름', { todo: 'F2: P1-17 override로 selected 지정 시 schedule_rules 우회(제품 정책 결정 필요)' }, async () => {
  const db = await db0();
  try {
    const pid = await addProduct(db, [R(1, '19:00', '정규반')]);
    const m = await addMembership(db, pid);
    const c = await addClass(db, { dow: 2, time: '07:00', title: '새벽반', mode: 'selected' });
    await db.query('insert into class_allowed_products values ($1,$2)', [c.id, pid]);
    assert.equal(await eligible(db, m, c.id), false, '규칙(월 19 정규)과 맞지 않는 수업은 selected 목록에 있어도 거부돼야 함');
  } finally { await db.close(); }
});

test('FINDING-F3 상품 종류: 판정 함수는 product_kind(goods 대여권)를 보지 않는다 — UI 후보 함수는 pass만 허용', { todo: 'F3: is_membership_eligible_for_class에 product_kind 검사 없음' }, async () => {
  const db = await db0();
  try {
    const gid = await addProduct(db, [], 'goods');
    const m = await addMembership(db, gid);
    const c = await addClass(db, { dow: 4, time: '19:00', title: '정규반' });
    assert.equal((await usable(db, [c.id])).has(`${c.id}|${m}`), false, 'UI 후보는 pass만');
    assert.equal(await eligible(db, m, c.id), false, '원칙: 대여권은 수업 예약에 쓸 수 없음');
  } finally { await db.close(); }
});
