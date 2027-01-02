// 실제 동시성 시나리오(독립 DB 세션 M개 × 반복 N회). 불변식은 SQL 로 검증한다. 운영 접근 없음 — 격리 컨테이너 전용.
// 실행: node tests/real-concurrency/scenarios.mjs   (환경변수: RACE_REPS=30 RACE_CONNS=8 RACE_ONLY=S1,S4 RACE_KEEP=1 RACE_JSON=out.json)
import { startContainer, stopContainer, applyRepoSchema, psqlOnce, q1, race, ROOT } from './lib.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const REPS = Number(process.env.RACE_REPS || 30), CONNS = Number(process.env.RACE_CONNS || 8);
const ONLY = process.env.RACE_ONLY ? process.env.RACE_ONLY.split(',') : null;
const C = 'c0a00000-0000-0000-0000-00000000c0a0';          // 시드 센터(공개)
const PRODUCT = 'e1000000-0000-0000-0000-0000000000e1';    // 시드 상품(가격 1000, 3회)
const MANAGER_UID = '33333333-3333-3333-3333-333333333333'; // 시드 센터 관리자(auth id)
const hex = n => n.toString(16).padStart(2, '0');
const mem = i => ({ uid: `7a000000-0000-0000-0000-0000000000${hex(i)}`, acc: `7b000000-0000-0000-0000-0000000000${hex(i)}`, prof: `7c000000-0000-0000-0000-0000000000${hex(i)}` });
const as = uid => `set role authenticated; select set_config('request.jwt.claims','{"sub":"${uid}","role":"authenticated"}',false);`;
// RACE_PROD_RPC=1: reserve_class/cancel_reservation 을 운영 본문 스냅샷(tests/sql/fixtures/prod-rpc-20261223, 2026-12-23 읽기 전용 추출)으로 교체하고 예약은 reserve_class 로 호출한다.
const PROD = !!process.env.RACE_PROD_RPC;
const resv = (cls, i, m) => PROD ? `select reserve_class('${cls}','${mem(i).prof}');` : `select reserve_with_membership('${cls}','${mem(i).prof}','${m}');`;
const rid = () => q1('select gen_random_uuid()');

function seedBase() {
  if (q1(`select count(*) from auth.users where id='11111111-1111-1111-1111-111111111111'`) === '0') psqlOnce(readFileSync(path.join(ROOT, 'tests/rls-real/10_seed.sql'), 'utf8'));
  for (let i = 1; i <= 16; i++) {
    const m = mem(i);
    psqlOnce(`insert into auth.users(id,email) values ('${m.uid}','race${i}@test.invalid') on conflict do nothing;
      insert into accounts(id,auth_id,name) values ('${m.acc}','${m.uid}','경합회원${i}') on conflict do nothing;
      insert into profiles(id,account_id,name,is_primary) values ('${m.prof}','${m.acc}','경합회원${i}',true) on conflict do nothing;
      insert into center_members(profile_id,center_id) select '${m.prof}','${C}' where not exists (select 1 from center_members where profile_id='${m.prof}' and center_id='${C}');`);
  }
  psqlOnce(`update center_settings set waitlist_weekly_limit=5 where center_id='${C}'`);
}
const newClass = (cap, fmt = 'group', startExpr = `now()+interval '3 days'`) => {
  const id = rid();
  psqlOnce(`insert into classes(id,center_id,title,start_time,end_time,capacity,status,pass_selection_mode,class_format,booking_deadline_min)
    values ('${id}','${C}','[RACE]',${startExpr},(${startExpr})+interval '1 hour',${cap},'open','all','${fmt}',0)`);
  return id;
};
const newMembership = (i, remaining, total = remaining) => {
  const id = rid();
  psqlOnce(`insert into memberships(id,profile_id,center_id,product_id,product_name,total_count,remaining_count,status,pass_type,expires_at)
    values ('${id}','${mem(i).prof}','${C}','${PRODUCT}','RACE',${total},${remaining},'active','count',current_date+90)`);
  return id;
};
const reset = () => psqlOnce(`
  delete from point_transactions where reason like '%RACE%' or order_id in (select id from orders where product_name='RACE');
  delete from payments where memo like '%RACE%' or order_id in (select id from orders where product_name='RACE');
  delete from member_coupons where order_id in (select id from orders where product_name='RACE') or coupon_id in (select id from coupons where name like '[RACE]%');
  delete from orders where product_name='RACE';
  delete from reservations where class_id in (select id from classes where title='[RACE]');
  delete from classes where title='[RACE]';
  delete from memberships where product_name='RACE' or profile_id::text like '7c000000-%';
  delete from coupons where name like '[RACE]%';`, { check: false });

// ───── 시나리오 정의: setup() → {works[], check()} ─────
const S = {};

S.S1 = { name: '마지막 예약 정원 경쟁(정원 1, 서로 다른 회원 M명이 각자 수강권으로 동시 예약)', setup() {
  const cls = newClass(1); const ms = [];
  for (let i = 1; i <= CONNS; i++) ms.push(newMembership(i, 10));
  return { works: ms.map((m, k) => `${as(mem(k + 1).uid)} ${resv(cls, k + 1, m)}`),
    outcome: () => q1(`select 'confirmed=' || count(*) filter (where status='confirmed') || ',waitlisted=' || count(*) filter (where status='waitlisted') from reservations where class_id='${cls}'`),
    check: () => q1(`select concat_ws(';',
      case when (select count(*) from reservations where class_id='${cls}' and status in ('confirmed','attended')) > 1 then 'OVERBOOK confirmed>1' end,
      case when (select count(*) from reservations where class_id='${cls}' and status='confirmed') <> 1 then 'NOT_EXACTLY_ONE_CONFIRMED' end,
      case when exists (select 1 from memberships m where m.id in (${ms.map(m => `'${m}'`).join(',')}) and m.remaining_count <> 10 - (select count(*) from reservations r where r.membership_id=m.id and r.status in ('confirmed','attended'))) then 'COUNT_MISMATCH' end,
      case when exists (select 1 from reservations where class_id='${cls}' and status='waitlisted' and waitlist_order is null) then 'WAITLIST_ORDER_NULL' end,
      case when (select count(distinct waitlist_order) from reservations where class_id='${cls}' and status='waitlisted') <> (select count(*) from reservations where class_id='${cls}' and status='waitlisted') then 'WAITLIST_ORDER_DUP' end)`) };
} };

S.S2 = { name: '동일 회원 중복 예약(같은 회원·같은 수업·같은 수강권을 M개 세션이 동시 호출, 연타)', setup() {
  const cls = newClass(5); const m = newMembership(1, 10);
  return { works: Array.from({ length: CONNS }, () => `${as(mem(1).uid)} ${resv(cls, 1, m)}`),
    check: () => q1(`select concat_ws(';',
      case when (select count(*) from reservations where class_id='${cls}' and profile_id='${mem(1).prof}' and status in ('confirmed','waitlisted','attended')) <> 1 then 'DUP_OR_ZERO_ACTIVE' end,
      case when (select remaining_count from memberships where id='${m}') <> 9 then 'DEDUCT_NOT_ONCE' end)`) };
} };

S.S3 = { name: '예약↔취소 경합(정원 1: 확정자 A 취소 ×3 세션 + 신규 회원 B·C·D·… 동시 예약 + 대기자 W 존재)', setup() {
  const cls = newClass(1); const ma = newMembership(1, 10), mw = newMembership(2, 10); const others = []; for (let i = 3; i <= Math.max(CONNS, 4); i++) others.push([i, newMembership(i, 10)]);
  // A 확정, W 대기(시드를 직접 구성: 호출 순서 보장)
  psqlOnce(`${as(mem(1).uid)} ${resv(cls, 1, ma)} reset role;
            ${as(mem(2).uid)} ${resv(cls, 2, mw)} reset role;`);
  const ra = q1(`select id from reservations where class_id='${cls}' and profile_id='${mem(1).prof}'`);
  const works = [1, 2, 3].map(() => `${as(mem(1).uid)} select cancel_reservation('${ra}');`);
  for (const [i, m] of others.slice(0, Math.max(0, CONNS - 3))) works.push(`${as(mem(i).uid)} ${resv(cls, i, m)}`);
  const allM = [ma, mw, ...others.map(o => o[1])];
  return { works, check: () => q1(`select concat_ws(';',
      case when (select count(*) from reservations where class_id='${cls}' and status in ('confirmed','attended')) > 1 then 'OVERBOOK' end,
      case when exists (select 1 from memberships where id in (${allM.map(m => `'${m}'`).join(',')}) and (remaining_count<0 or remaining_count>total_count)) then 'COUNT_OUT_OF_RANGE' end,
      case when exists (select 1 from memberships m where m.id in (${allM.map(m => `'${m}'`).join(',')}) and m.remaining_count <> m.total_count - (select count(*) from reservations r where r.membership_id=m.id and r.status in ('confirmed','attended'))) then 'COUNT_MISMATCH(이중환급/이중차감)' end,
      case when (select count(*) from reservations where class_id='${cls}' and profile_id='${mem(1).prof}' and status='cancelled') <> 1 then 'CANCEL_NOT_ONCE' end,
      case when (select count(*) from reservations where class_id='${cls}' and status='confirmed') = 0 and exists (select 1 from reservations where class_id='${cls}' and status='waitlisted') then 'EMPTY_SEAT_WITH_WAITLIST' end)`) };
} };

S.S4 = { name: '수강권 횟수 경합(잔여 1인 수강권 하나를 서로 다른 수업 M곳에 동시 사용)', setup() {
  const m = newMembership(1, 1, 10); const classes = Array.from({ length: CONNS }, () => newClass(10));
  return { works: classes.map(c => `${as(mem(1).uid)} ${resv(c, 1, m)}`),
    check: () => q1(`select concat_ws(';',
      case when (select remaining_count from memberships where id='${m}') < 0 then 'NEGATIVE' end,
      case when (select count(*) from reservations where membership_id='${m}' and status in ('confirmed','attended')) <> 1 then 'USED_MORE_OR_LESS_THAN_ONCE' end,
      case when (select remaining_count from memberships where id='${m}') <> 0 then 'REMAINING_NOT_ZERO' end)`) };
} };

const newOrder = (prof, o = {}) => { const id = rid();
  psqlOnce(`insert into orders(id,profile_id,center_id,product_id,product_name,amount,status,pay_method,points_used,member_coupon_id) values ('${id}','${prof}','${C}','${PRODUCT}','RACE',${o.amount ?? 1000},'pending','direct',${o.points ?? 0},${o.coupon ? `'${o.coupon}'` : 'null'})`);
  return id; };

S.S5 = { name: '직접결제 주문 확정 경쟁(같은 pending 주문을 관리자 M개 세션이 동시에 fulfill_order)', setup() {
  const o = newOrder(mem(1).prof);
  return { works: Array.from({ length: CONNS }, () => `${as(MANAGER_UID)} select fulfill_order('${o}');`),
    check: () => q1(`select concat_ws(';',
      case when (select count(*) from payments where order_id='${o}') <> 1 then 'PAYMENT_COUNT_NOT_1' end,
      case when (select count(*) from memberships where profile_id='${mem(1).prof}' and product_name='RACE') <> 1 then 'MEMBERSHIP_COUNT_NOT_1' end,
      case when (select status from orders where id='${o}') <> 'done' then 'ORDER_NOT_DONE' end)`) };
} };

S.S6 = { name: '중복 수강권 발급(같은 주문에 fulfill_order(관리자) 절반 + 회원 자가취소 절반이 동시에 경합)', setup() {
  const o = newOrder(mem(1).prof); const half = Math.max(1, Math.floor(CONNS / 2));
  const works = Array.from({ length: CONNS - half }, () => `${as(MANAGER_UID)} select fulfill_order('${o}');`);
  for (let i = 0; i < half; i++) works.push(`${as(mem(1).uid)} update orders set status='cancelled' where id='${o}';`);
  return { works, outcome: () => q1(`select 'order=' || (select status from orders where id='${o}') || ',payments=' || (select count(*) from payments where order_id='${o}')`), check: () => q1(`select concat_ws(';',
      case when (select count(*) from payments where order_id='${o}') > 1 then 'DUP_PAYMENT' end,
      case when (select count(*) from memberships where profile_id='${mem(1).prof}' and product_name='RACE') > 1 then 'DUP_MEMBERSHIP' end,
      case when (select status from orders where id='${o}')='cancelled' and exists (select 1 from payments where order_id='${o}') then 'CANCELLED_BUT_ISSUED' end,
      case when (select status from orders where id='${o}')='done' and (select count(*) from payments where order_id='${o}') <> 1 then 'DONE_WITHOUT_ONE_PAYMENT' end)`) };
} };

S.S7 = { name: '쿠폰 중복 차감(같은 member_coupon 을 쓰는 서로 다른 pending 주문 M건을 동시에 fulfill_order)', setup() {
  const cp = rid(), mc = rid();
  psqlOnce(`insert into coupons(id,center_id,name,discount_type,discount_value,applies_to,status) values ('${cp}','${C}','[RACE] 쿠폰','fixed',500,'all','active');
    insert into member_coupons(id,coupon_id,center_member_id,status) select '${mc}','${cp}',id,'available' from center_members where profile_id='${mem(1).prof}' and center_id='${C}'`);
  const orders = Array.from({ length: CONNS }, () => newOrder(mem(1).prof, { amount: 500, coupon: mc }));
  return { works: orders.map(o => `${as(MANAGER_UID)} select fulfill_order('${o}');`),
    outcome: () => q1(`select 'done=' || count(*) filter (where status='done') || ',pending=' || count(*) filter (where status='pending') from orders where id in (${orders.map(o => `'${o}'`).join(',')})`),
    check: () => q1(`select concat_ws(';',
      case when (select count(*) from orders where id in (${orders.map(o => `'${o}'`).join(',')}) and status='done') > 1 then 'COUPON_USED_BY_MULTIPLE_ORDERS(done=' || (select count(*) from orders where id in (${orders.map(o => `'${o}'`).join(',')}) and status='done') || ')' end,
      case when (select count(*) from member_coupons where id='${mc}' and status='used') <> 1 then 'COUPON_NOT_USED_ONCE' end)`) };
} };

S.S8 = { name: '포인트 중복 차감(a) 같은 주문에 use_points ×M 동시, (b) 잔액 500 으로 서로 다른 주문 M건이 각 500 사용', setup() {
  psqlOnce(`insert into point_transactions(profile_id,center_id,amount,reason) values ('${mem(1).prof}','${C}',500,'RACE 적립')`);
  const o1 = newOrder(mem(1).prof, { amount: 500, points: 500 });
  const others = Array.from({ length: CONNS - 2 }, () => newOrder(mem(1).prof, { amount: 500, points: 500 }));
  const works = [`${as(mem(1).uid)} select use_points('${C}','${mem(1).prof}',500,'${o1}');`, `${as(mem(1).uid)} select use_points('${C}','${mem(1).prof}',500,'${o1}');`];
  for (const o of others) works.push(`${as(mem(1).uid)} select use_points('${C}','${mem(1).prof}',500,'${o}');`);
  return { works, check: () => q1(`select concat_ws(';',
      case when (select coalesce(sum(amount),0) from point_transactions where profile_id='${mem(1).prof}' and center_id='${C}') < 0 then 'NEGATIVE_BALANCE' end,
      case when (select count(*) from point_transactions where order_id='${o1}' and reason='결제 시 사용' and amount<0) > 1 then 'DUP_DEBIT_SAME_ORDER' end,
      case when (select count(*) from point_transactions where profile_id='${mem(1).prof}' and reason='결제 시 사용' and amount<0) > 1 then 'OVERSPEND_ACROSS_ORDERS' end)`) };
} };

S.S9 = { name: '[특성화] payments.order_id 유니크 부재: 함수 밖 직접 INSERT 를 M세션이 동시에(관찰 O-2)', characterization: true, setup() {
  const o = newOrder(mem(1).prof);
  return { works: Array.from({ length: CONNS }, () => `insert into payments(center_id,profile_id,order_id,sale_type,revenue_category,total_amount,paid_at,status,memo) values ('${C}','${mem(1).prof}','${o}','new','membership',1000,now(),'paid','RACE');`),
    check: () => q1(`select case when (select count(*) from payments where order_id='${o}') > 1 then 'OBSERVED_DUP_PAYMENT_ROWS=' || (select count(*) from payments where order_id='${o}') end`) };
} };


// 일일 예약 한도·프라이빗 동시 한도 경합. 저장소 기본 본문(수정 전)과 fix_reservation_limit_race_20261023.sql 적용 후를 각각 측정한다.
const limitScenario = (label, pre) => ({ name: `한도 경합 ${label}: (a)일일 한도 1 — 같은 회원이 서로 다른 수강권으로 같은 날 다른 수업 2곳 동시 예약, (b)프라이빗 동시 한도 1 — 다른 회원 2명이 같은 시간 다른 프라이빗 수업 동시 예약`, pre,
  characterization: label.startsWith('수정 전'), setup() {
  const day = `date_trunc('day', now() at time zone 'Asia/Seoul') + interval '3 days 14 hours'`;
  const st = `(${day}) at time zone 'Asia/Seoul'`;
  const a1 = newClass(5, 'group', `(${st}) - interval '5 hours'`), a2 = newClass(5, 'group', `(${st}) + interval '1 hour'`);
  const p1 = newClass(1, 'private', st), p2 = newClass(1, 'private', st);
  const m1 = newMembership(1, 10), m2 = newMembership(1, 10), m3 = newMembership(2, 10), m4 = newMembership(3, 10);
  psqlOnce(`update center_settings set daily_book_limit_enabled=true, daily_book_limit=1, private_max_concurrent_enabled=true, private_max_concurrent=1 where center_id='${C}'`);
  return { works: [
      `${as(mem(1).uid)} ${resv(a1, 1, m1)}`, `${as(mem(1).uid)} ${resv(a2, 1, m2)}`,
      `${as(mem(2).uid)} ${resv(p1, 2, m3)}`, `${as(mem(3).uid)} ${resv(p2, 3, m4)}`],
    outcome: () => q1(`select 'daily_confirmed=' || (select count(*) from reservations where class_id in ('${a1}','${a2}') and status='confirmed') || ',private_confirmed=' || (select count(*) from reservations where class_id in ('${p1}','${p2}') and status='confirmed')`),
    check: () => { const v = q1(`select concat_ws(';',
      case when (select count(*) from reservations where class_id in ('${a1}','${a2}') and status='confirmed') > 1 then 'DAILY_LIMIT_EXCEEDED' end,
      case when (select count(*) from reservations where class_id in ('${p1}','${p2}') and status='confirmed') > 1 then 'PRIVATE_CONCURRENT_EXCEEDED' end)`);
      psqlOnce(`update center_settings set daily_book_limit_enabled=false, daily_book_limit=null, private_max_concurrent_enabled=false, private_max_concurrent=null where center_id='${C}'`); return v; } };
} });
S.S10 = limitScenario('수정 전(저장소 기본 본문)', null);
S.S11 = limitScenario(PROD ? '운영 스냅샷(reserve_class 에 limit-race-lock 포함)' : '수정 후(fix_reservation_limit_race_20261023.sql 적용)', PROD ? null : 'fix_reservation_limit_race_20261023.sql');
if (PROD) delete S.S10;

// ───── 실행 ─────
const KNOWN_OK = /(이미 예약|예약할 수 없|사용할 수 없는 수강권|이미 취소|예약을 찾을 수|정원이 찼|이미 다른 회원|대기예약|사용할 수 없는 쿠폰|포인트가 부족|사용할 수 있는 수강권이 없|uq_payments_order_new_paid|하루 예약 가능|같은 시간대에 진행|취소된 주문|이미 사용|찾을 수 없|duplicate key value violates unique constraint "(unique_active_reservation|uq_point_tx_order_debit)")/;
const results = [];
async function run(id) {
  const sc = S[id]; const tally = { outcomes: {}, reps: 0, violations: 0, viol: {}, unexpectedErr: {}, businessErr: 0, ok: 0, sessions: 0 };
  if (sc.pre) psqlOnce(readFileSync(path.join(ROOT, sc.pre), 'utf8'));
  for (let r = 0; r < REPS; r++) {
    reset(); const { works, check, outcome } = sc.setup();
    const res = await race(works); tally.reps++; tally.sessions += res.length;
    for (const x of res) {
      if (x.out && /^[{(]|already_done|\{/.test(x.out)) tally.ok++;
      for (const line of x.err.split('\n').filter(l => /ERROR:/.test(l))) {
        const msg = line.replace(/^.*ERROR:\s*/, '').replace(/[0-9a-f-]{36}/g, '<uuid>').slice(0, 120);
        if (KNOWN_OK.test(msg)) tally.businessErr++; else tally.unexpectedErr[msg] = (tally.unexpectedErr[msg] || 0) + 1;
      }
    }
    if (outcome) { const o = outcome(); tally.outcomes[o] = (tally.outcomes[o] || 0) + 1; }
    const v = check();
    if (v) { tally.violations++; for (const k of v.split(';')) tally.viol[k] = (tally.viol[k] || 0) + 1; }
  }
  const row = { id, name: sc.name, conns: tally.sessions / Math.max(1, tally.reps), ...tally, characterization: !!sc.characterization };
  results.push(row);
  console.log(`${id} 연결=${row.conns} 반복=${row.reps} 위반=${row.violations} ${JSON.stringify(row.viol)} 예상밖오류=${JSON.stringify(row.unexpectedErr)} 업무오류=${row.businessErr} 결과분포=${JSON.stringify(row.outcomes)}`);
}

(async () => {
  if (!process.env.RACE_REUSE) { startContainer(); const failed = applyRepoSchema(); if (failed.length) console.log('적용 실패 파일:', failed.join(',')); }
  seedBase();
  if (PROD) {
    for (const f of ['reserve_class', 'cancel_reservation']) psqlOnce(readFileSync(path.join(ROOT, `tests/sql/fixtures/prod-rpc-20261223/${f}.sql`), 'utf8'));
    console.log('운영 스냅샷 적용 md5(prosrc):', q1(`select string_agg(proname || '=' || left(md5(prosrc), 8), ' ' order by proname) from pg_proc where pronamespace='public'::regnamespace and proname in ('reserve_class','cancel_reservation')`));
  }
  if (process.env.RACE_PRE) psqlOnce(readFileSync(path.join(ROOT, process.env.RACE_PRE), 'utf8'));   // 선택: 후보 SQL 적용 후 재검증
  try { for (const id of Object.keys(S)) if (!ONLY || ONLY.includes(id)) await run(id); }
  finally { reset(); if (!process.env.RACE_KEEP) stopContainer(); }
  if (process.env.RACE_JSON) writeFileSync(process.env.RACE_JSON, JSON.stringify({ reps: REPS, conns: CONNS, results }, null, 2));
  const bad = results.filter(r => !r.characterization && (r.violations > 0 || Object.keys(r.unexpectedErr).length));
  console.log(bad.length ? `FAIL: ${bad.map(b => b.id).join(',')}` : 'PASS(불변식 위반 0, 예상밖 오류 0; 특성화 항목 제외)');
  process.exit(bad.length ? 1 : 0);
})();
