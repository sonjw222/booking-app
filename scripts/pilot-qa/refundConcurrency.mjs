// 환불 RPC 의 실제 Postgres 병렬 검증(격리 스택 전용). 실행 전: 40-browser-world 시드 + PILOT_EXTRA_SQL 에 환불 SQL 2건 포함.
import { spawn, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { CFG } from "./env.mjs";

const world = JSON.parse(readFileSync("test-results/pilot/world.json", "utf8"));
const REPS = Number(process.env.REPS ?? 20);
const args = ["exec", "-i", CFG.dbContainer, "psql", "-U", "postgres", "-h", "127.0.0.1", "-qAt", "-v", "ON_ERROR_STOP=1"];
const sql = (q) => execFileSync("docker", args, { input: q }).toString().trim();
const authOf = (a) => sql(`select auth_id from accounts where id='${a}'`);
const owner = authOf(world.ownerA.accountId);
const C = world.centerA;
const ms = world.members.slice(20, 24).map((m) => ({ ...m, auth: authOf(m.accountId) }));
const m = ms[0];

async function race(calls) {
  const at = sql("select clock_timestamp() + interval '700 milliseconds'");
  return Promise.all(calls.map(({ auth, q }) => new Promise((resolve) => {
    const p = spawn("docker", args);
    let out = "", err = "";
    p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (err += d));
    p.on("close", (code) => resolve({ ok: code === 0, out: out.trim(), err: (err.match(/ERROR:.*/) ?? [""])[0] }));
    p.stdin.end(`set role authenticated;\nselect set_config('request.jwt.claims', '{"sub":"${auth}","role":"authenticated"}', false) \\g /dev/null\nselect pg_sleep(greatest(0, extract(epoch from ('${at}'::timestamptz - clock_timestamp())))) \\g /dev/null\n${q};\n`);
  })));
}
const tally = {}, failures = [], outcomes = {};
const expect = (n, c, d) => { tally[n] ??= { pass: 0, fail: 0 }; if (c) tally[n].pass++; else { tally[n].fail++; if (failures.length < 12) failures.push(`${n}: ${d}`); } };
const note = (n, v) => { outcomes[n] ??= {}; outcomes[n][v] = (outcomes[n][v] ?? 0) + 1; };

const clean = () => sql(`delete from membership_refund_records where membership_id in (select id from memberships where product_name='환불경합');
  delete from payments where membership_id in (select id from memberships where product_name='환불경합');
  delete from reservations where class_id in (select id from classes where title='환불경합'); delete from classes where title='환불경합'; delete from memberships where product_name='환불경합';`);
const mkPass = ({ unpaid = 0 } = {}) => {
  const p = sql(`insert into memberships (profile_id,center_id,product_name,pass_type,total_count,remaining_count,status) values ('${m.profileId}','${C}','환불경합','count',10,10,'active') returning id`);
  const pay = sql(`insert into payments (center_id,profile_id,membership_id,sale_type,revenue_category,cash_amount,total_amount,unpaid_amount,status) values ('${C}','${m.profileId}','${p}','new','membership',100000,100000,${unpaid},'paid') returning id`);
  return { p, pay };
};
const mkClass = (start = "now()+interval '3 days'") => sql(`insert into classes (center_id,title,start_time,end_time,capacity,class_format) values ('${C}','환불경합',${start},${start}+interval '1 hour',5,'group') returning id`);
const refund = (p, amount = 100000, req = randomUUID(), ack = false) => ({ auth: owner, q: `select center_refund_membership('${p}',${amount},0,0,0,'병렬 검증','${req}',${ack})` });
const state = (p) => JSON.parse(sql(`select json_build_object('status',status,'rem',remaining_count,'records',(select count(*) from membership_refund_records where membership_id='${p}'),
  'rows',(select count(*) from payments where membership_id='${p}' and sale_type='refund'),'net',(select coalesce(sum(total_amount),0) from payments where membership_id='${p}'),
  'active',(select count(*) from reservations r join classes c on c.id=r.class_id where r.membership_id='${p}' and r.status in ('confirmed','waitlisted') and c.end_time>now())) from memberships where id='${p}'`));
const deadlock = (res) => res.some((x) => /deadlock/i.test(x.err));

sql(`delete from center_settings where center_id='${C}'; insert into center_settings(center_id, waitlist_weekly_limit) values ('${C}', 50);`);
for (let i = 0; i < REPS; i++) {
  clean();
  { const { p } = mkPass(); const res = await race([refund(p), refund(p), refund(p, 60000)]); const s = state(p);
    expect("R1 서로 다른 요청의 동시 환불 → 1건만", res.filter((x) => x.ok).length === 1 && s.records === 1 && s.rows === 1 && !deadlock(res), JSON.stringify(s) + res.map((x) => x.err).join()); }
  { clean(); const { p } = mkPass(); const req = randomUUID(); const res = await race([refund(p, 100000, req), refund(p, 100000, req), refund(p, 100000, req)]); const s = state(p);
    expect("R2 같은 요청 ID 동시 재전송 → 모두 성공·1건 기록", res.every((x) => x.ok) && s.records === 1 && s.rows === 1 && s.net === 0, JSON.stringify(s) + res.map((x) => x.err).join()); }
  { clean(); const { p } = mkPass(); const res = await race([{ auth: m.auth, q: `select refund_membership('${p}')` }, refund(p)]); const s = state(p);
    expect("R3 회원 셀프 환불 vs 센터 환불 → 센터 기록만 1건", !res[0].ok && res[1].ok && s.rows === 1, res.map((x) => x.err).join()); }
  { clean(); const { p } = mkPass(); const c = mkClass();
    const res = await race([refund(p), { auth: m.auth, q: `select reserve_with_membership('${c}','${m.profileId}','${p}')` }]); const s = state(p);
    note("R4", res[0].ok ? "환불 성공" : "예약 먼저");
    expect("R4 환불 vs 회원 예약 → 환불 수강권에 예약이 남지 않는다", !(s.status === "refunded" && s.active > 0) && (res[0].ok !== res[1].ok) && s.rem >= 0 && !deadlock(res), JSON.stringify(s) + res.map((x) => x.err || "ok").join()); }
  { clean(); const { p } = mkPass(); const c = mkClass();
    const res = await race([refund(p), { auth: owner, q: `select manager_book_member('${c}','${m.profileId}','${p}',true)` }]); const s = state(p);
    note("R5", res[0].ok ? "환불 성공" : "예약 먼저");
    expect("R5 환불 vs 대리 예약", !(s.status === "refunded" && s.active > 0) && (res[0].ok !== res[1].ok) && s.rem >= 0 && !deadlock(res), JSON.stringify(s) + res.map((x) => x.err || "ok").join()); }
  { clean(); const { p } = mkPass(); const c = mkClass("now()-interval '3 hours'");
    const r = sql(`insert into reservations (class_id,profile_id,membership_id,status,membership_consumed) values ('${c}','${m.profileId}','${p}','confirmed',true) returning id`);
    sql(`update memberships set remaining_count=9 where id='${p}'`);
    const res = await race([refund(p), { auth: owner, q: `select manager_set_attendance('${r}','cancelled')` }]); const s = state(p);
    note("R6 잔여", `rem=${s.rem}`);
    expect("R6 환불 vs 끝난 수업의 출결 취소 → 환불 상태 유지·교착 없음", s.status === "refunded" && s.records === 1 && !deadlock(res), JSON.stringify(s) + res.map((x) => x.err || "ok").join()); }
  { clean(); const { p } = mkPass();
    const res = await race([refund(p), { auth: owner, q: `update memberships set remaining_count=remaining_count+5 where id='${p}'` }]); const s = state(p);
    note("R7 잔여", `rem=${s.rem}`);
    expect("R7 환불 vs 잔여 횟수 직접 조정 → 환불 상태·1건 유지", s.status === "refunded" && s.records === 1 && !deadlock(res), JSON.stringify(s) + res.map((x) => x.err || "ok").join()); }
  { clean(); const { p, pay } = mkPass({ unpaid: 50000 });
    const res = await race([refund(p, 100000, randomUUID(), true), { auth: owner, q: `select collect_unpaid_payment('${pay}',0,50000,0,0,now(),'병렬')` }]); const s = state(p);
    note("R8", res.map((x) => (x.ok ? "ok" : "err")).join("/"));
    expect("R8 환불 vs 미수금 회수 → 교착 없음·환불 1건·장부 합 일치", res[0].ok && s.records === 1 && !deadlock(res) && s.net === (res[1].ok ? 50000 : 0), JSON.stringify(s) + res.map((x) => x.err || "ok").join()); }
}
// 순서를 강제: 앞 트랜잭션이 1.5초 동안 커밋하지 않은 상태에서 뒤 요청이 들어온다.
async function ordered(first, second) {
  const run = ({ auth, q }, { delay = 0, hold = 0 }) => new Promise((resolve) => setTimeout(() => {
    const p = spawn("docker", args); let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("close", (code) => resolve({ ok: code === 0, err: (err.match(/ERROR:.*/) ?? [""])[0] }));
    p.stdin.end(`begin;\nset local role authenticated;\nselect set_config('request.jwt.claims', '{"sub":"${auth}","role":"authenticated"}', true) \\g /dev/null\n${q};\nselect pg_sleep(${hold}) \\g /dev/null\ncommit;\n`);
  }, delay));
  return Promise.all([run(first, { hold: 1.5 }), run(second, { delay: 600 })]);
}
for (const [name, fn] of [["reserve_with_membership", (c, p) => ({ auth: m.auth, q: `select reserve_with_membership('${c}','${m.profileId}','${p}')` })], ["manager_book_member", (c, p) => ({ auth: owner, q: `select manager_book_member('${c}','${m.profileId}','${p}',true)` })]]) {
  { clean(); const { p } = mkPass(); const c = mkClass(); const [a, b] = await ordered(fn(c, p), refund(p)); const s = state(p);
    expect(`R9 ${name} 선행(미커밋) → 환불은 대기 후 거절`, a.ok && !b.ok && /예약이나 대기/.test(b.err) && s.status === "active" && s.active === 1, a.err + b.err + JSON.stringify(s)); }
  { clean(); const { p } = mkPass(); const c = mkClass(); const [a, b] = await ordered(refund(p), fn(c, p)); const s = state(p);
    expect(`R10 환불 선행(미커밋) → ${name} 거절`, a.ok && !b.ok && s.status === "refunded" && s.active === 0 && s.rem === 0, a.err + b.err + JSON.stringify(s)); note("R10 거절 사유", b.err); }
}
clean();
console.log(JSON.stringify({ reps: REPS, tally, outcomes, failures }, null, 1));
process.exit(Object.values(tally).some((t) => t.fail) ? 1 : 0);
