// 격리 PostgreSQL(PGlite) — KST 날짜 경계 결정론적 재현 PoC (Issue #292, 2026-12-23). 운영 접근 없음.
// 방법: 함수 본문의 `now()` 를 `public.now()` 로 가로채 시각을 고정한다(search_path 를 public, pg_catalog 순으로 둔 세션/함수에서만 유효).
//       실제 함수 정의는 저장소 SQL 파일에서 그대로 읽어 설치한다(재작성 금지) — 여기서는 시각 의존이 없는 calc_deadline 으로 메커니즘과 경계 산술을 검증한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE + '/dist/index.js').href : '@electric-sql/pglite');
const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const wire = read('wire_settings.sql');
const CALC = wire.slice(wire.indexOf('create or replace function calc_deadline('), wire.indexOf('create or replace function reserve_class('));

async function world(frozenIso) {
  const db = new PGlite();
  await db.exec(`
    create table center_settings(center_id uuid primary key, group_book_days_before int, group_book_time time, group_cancel_days_before int, group_cancel_time time,
      private_book_days_before int, private_book_time time, private_cancel_days_before int, private_cancel_time time);
    insert into center_settings values ('00000000-0000-4000-8000-000000000001', 1, '22:00', 0, '12:00', 1, '22:00', 1, '18:00');
    create function public.now() returns timestamptz language sql as $$ select '${frozenIso}'::timestamptz $$;
    set search_path = public, pg_catalog;`);
  await db.exec(CALC);
  return db;
}
const C = '00000000-0000-4000-8000-000000000001';
const kstDate = async (db) => (await db.query(`select (now() at time zone 'Asia/Seoul')::date::text d`)).rows[0].d;

test('고정 시각이 now() 에 반영된다(메커니즘)', async () => {
  const db = await world('2026-12-31T14:59:59Z');   // KST 23:59:59
  assert.equal(await kstDate(db), '2026-12-31');
});

for (const [name, frozen, expectDate] of [
  ['KST 자정 직전(12-06 23:59:59 = 14:59:59Z)', '2026-12-06T14:59:59Z', '2026-12-06'],
  ['KST 자정 직후(12-07 00:00:01)', '2026-12-06T15:00:01Z', '2026-12-07'],
  ['월말→월초(11-30 23:59:59 KST → 12-01)', '2026-11-30T15:00:00Z', '2026-12-01'],
  ['연말→연초(12-31 23:59:59 KST → 01-01)', '2026-12-31T15:00:00Z', '2027-01-01'],
  ['UTC 와 KST 날짜 불일치 구간(UTC 12-06 16:00 = KST 12-07 01:00)', '2026-12-06T16:00:00Z', '2026-12-07'],
]) {
  test(`KST 날짜 판정: ${name}`, async () => {
    const db = await world(frozen);
    assert.equal(await kstDate(db), expectDate);
  });
}

test('calc_deadline: 수업일(KST) 기준 N일 전 HH:MM — 자정 경계 수업', async () => {
  const db = await world('2026-12-06T14:59:00Z');
  const dl = async (start, kind, fmt = 'group') => (await db.query(`select to_char(calc_deadline($1, $2, $3::timestamptz, $4) at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI') d`, [C, fmt, start, kind])).rows[0].d;
  assert.equal(await dl('2026-12-07T00:30:00+09', 'book'), '2026-12-06 22:00', '수업 KST 00:30 → 예약 마감은 전날 22:00');
  assert.equal(await dl('2026-12-06T23:30:00+09', 'book'), '2026-12-05 22:00', '수업 KST 23:30 → 전날(12-05) 22:00');
  assert.equal(await dl('2026-12-06T15:00:00Z', 'cancel'), '2026-12-07 12:00', '당일 취소 마감(수업 KST 12-07 00:00) → 같은 날 12:00 (시작 이후 시각)');
  assert.equal(await dl('2027-01-01T00:10:00+09', 'book'), '2026-12-31 22:00', '연초 수업의 전날(연말) 마감');
  assert.equal(await dl('2026-12-01T00:10:00+09', 'book', 'private'), '2026-11-30 22:00', '월초 수업의 전날(월말) 마감');
});

test('같은 실행 시각이 자정 앞/뒤로 갈릴 때 "마감 지남" 판정이 달라진다(재현 가능한 경계)', async () => {
  // 수업: KST 12-07 10:00, 취소 마감 규칙: 당일 12:00(0일 전) — 12-07 11:59 KST 는 허용, 12:01 은 차단
  const pastDeadline = async (frozen) => {
    const db = await world(frozen);
    return (await db.query(`select now() > calc_deadline($1, 'group', '2026-12-07T10:00:00+09'::timestamptz, 'cancel') past`, [C])).rows[0].past;
  };
  assert.equal(await pastDeadline('2026-12-07T02:59:00Z'), false);   // KST 11:59
  assert.equal(await pastDeadline('2026-12-07T03:01:00Z'), true);    // KST 12:01
});
