// 실제 Postgres 에서 독립 세션들이 같은 시각에 RPC 를 호출하는 병렬 검증(격리 스택 전용). 실행 전: 40-browser-world 시드, SQL 초안 적용 여부는 PILOT_EXTRA_SQL.
import { spawn, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { CFG } from "./env.mjs";

const world = JSON.parse(readFileSync("test-results/pilot/world.json", "utf8"));
const REPS = Number(process.env.REPS ?? 30);
const psqlArgs = ["exec", "-i", CFG.dbContainer, "psql", "-U", "postgres", "-h", "127.0.0.1", "-qAt", "-v", "ON_ERROR_STOP=1"];
const sql = (q) => execFileSync("docker", psqlArgs, { input: q }).toString().trim();
const authOf = (accountId) => sql(`select auth_id from accounts where id='${accountId}'`);
const owner = authOf(world.ownerA.accountId);
const C = world.centerA;
const members = world.members.slice(0, 12).map((m) => ({ ...m, auth: authOf(m.accountId) }));

/** 각 호출을 별도 세션으로 띄우고 같은 시각에 출발시킨다. */
async function race(calls) {
  const at = sql("select clock_timestamp() + interval '700 milliseconds'");
  return Promise.all(calls.map(({ auth, q }) => new Promise((resolve) => {
    const p = spawn("docker", psqlArgs);
    let out = "", err = "";
    p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (err += d));
    p.on("close", (code) => resolve({ ok: code === 0, out: out.trim(), err: (err.match(/ERROR:.*/) ?? [""])[0] }));
    p.stdin.end(`set role authenticated;\nselect set_config('request.jwt.claims', '{"sub":"${auth}","role":"authenticated"}', false) \\g /dev/null\nselect pg_sleep(greatest(0, extract(epoch from ('${at}'::timestamptz - clock_timestamp())))) \\g /dev/null\n${q};\n`);
  })));
}

const failures = [], tally = {};
const expect = (name, cond, detail) => { tally[name] ??= { pass: 0, fail: 0 }; cond ? tally[name].pass++ : (tally[name].fail++, failures.length < 12 && failures.push(`${name}: ${detail}`)); };
const clean = () => sql(`delete from reservations where class_id in (select id from classes where title like '경합%'); delete from classes where title like '경합%'; delete from memberships where product_name='경합권';`);
const mkClass = (cap) => sql(`insert into classes (center_id,title,start_time,end_time,capacity,class_format) values ('${C}','경합',now()+interval '3 days',now()+interval '3 days 1 hour',${cap},'group') returning id`);
const mkPass = (m) => sql(`insert into memberships (profile_id,center_id,product_name,pass_type,total_count,remaining_count,status) values ('${m.profileId}','${C}','경합권','count',10,10,'active') returning id`);
const mkRes = (cls, m, pass, status, order) => sql(`insert into reservations (class_id,profile_id,membership_id,status,waitlist_order,membership_consumed) values ('${cls}','${m.profileId}','${pass}','${status}',${order ?? "null"},${status === "confirmed"}) returning id; ${status === "confirmed" ? `update memberships set remaining_count=remaining_count-1 where id='${pass}';` : ""}`).split("\n")[0];
const rem = (p) => Number(sql(`select remaining_count from memberships where id='${p}'`));
const status = (r) => sql(`select status from reservations where id='${r}'`);
const consistent = () => sql(`select count(*) from memberships m where m.product_name='경합권' and m.remaining_count <> 10 - (select count(*) from reservations r where r.membership_id=m.id and r.membership_consumed and r.status<>'cancelled')`) === "0";
const memberCancel = (m, r) => ({ auth: m.auth, q: `select cancel_reservation('${r}')` });
const staff = (r, s) => ({ auth: owner, q: `select manager_set_attendance('${r}','${s}')` });

sql(`delete from center_settings where center_id='${C}'; insert into center_settings(center_id, waitlist_weekly_limit) values ('${C}', 50);`);
for (let i = 0; i < REPS; i++) {
  clean();
  // S1 같은 예약: 회원 취소 2회 + 직원 취소 2회
  { const c = mkClass(5), p = mkPass(members[0]), r = mkRes(c, members[0], p, "confirmed");
    const res = await race([memberCancel(members[0], r), staff(r, "cancelled"), memberCancel(members[0], r), staff(r, "cancelled")]);
    expect("S1 동일 예약 동시 취소는 1회만", res.filter((x) => x.ok).length === 1 && rem(p) === 10, `ok=${res.filter((x) => x.ok).length} rem=${rem(p)}`); }
  // S2 같은 예약: 출석 처리 vs 회원 취소
  { const c = mkClass(5), p = mkPass(members[1]), r = mkRes(c, members[1], p, "confirmed");
    const [a, b] = await race([staff(r, "attended"), memberCancel(members[1], r)]);
    const st = status(r);
    expect("S2 출석 vs 취소 후 상태·횟수 일치", (st === "attended" && rem(p) === 9 && !b.ok) || (st === "cancelled" && rem(p) === 10 && !a.ok), `${st} rem=${rem(p)} ${a.err}${b.err}`); }
  // S3 정원 2, 대기 3: 회원 취소와 직원 취소가 동시에 → 둘 다 성공, 2명 승급, deadlock 없음
  { clean(); const c = mkClass(2);
    const ms = members.slice(2, 7), ps = ms.map(mkPass);
    const rs = ms.map((m, k) => mkRes(c, m, ps[k], k < 2 ? "confirmed" : "waitlisted", k < 2 ? null : k - 1));
    const res = await race([memberCancel(ms[0], rs[0]), staff(rs[1], "cancelled")]);
    const confirmed = Number(sql(`select count(*) from reservations where class_id='${c}' and status='confirmed'`));
    expect("S3 두 자리 동시 취소 → 둘 다 성공·2명 승급", res.every((x) => x.ok) && confirmed === 2 && consistent(), `${res.map((x) => x.err || "ok").join(" / ")} confirmed=${confirmed}`); }
  // S5 같은 회원 대리 예약 5연타
  { clean(); const c = mkClass(5), p = mkPass(members[7]);
    const call = { auth: owner, q: `select manager_book_member('${c}','${members[7].profileId}','${p}',true)` };
    const res = await race([call, call, call, call, call]);
    expect("S5 대리 예약 연타 → 1건·1회 차감", res.filter((x) => x.ok).length === 1 && rem(p) === 9, `ok=${res.filter((x) => x.ok).length} rem=${rem(p)}`); }
  // S6 대기 1순위 수강권이 소진 → 2순위 승급
  { clean(); const c = mkClass(1), ms = members.slice(8, 11), ps = ms.map(mkPass);
    const r0 = mkRes(c, ms[0], ps[0], "confirmed"), r1 = mkRes(c, ms[1], ps[1], "waitlisted", 1), r2 = mkRes(c, ms[2], ps[2], "waitlisted", 2);
    sql(`update memberships set remaining_count=0 where id='${ps[1]}'`);
    const [x] = await race([staff(r0, "cancelled")]);
    expect("S6 1순위 자격 없음 → 2순위 승급", x.ok && status(r1) === "waitlisted" && status(r2) === "confirmed" && rem(ps[1]) === 0 && rem(ps[2]) === 9, `${x.err} ${status(r1)}/${status(r2)}`); }
}
// S7 함수 도중 오류 → 전체 롤백
{ clean(); const c = mkClass(1), ms = members.slice(0, 2), ps = ms.map(mkPass);
  const r0 = mkRes(c, ms[0], ps[0], "confirmed"), r1 = mkRes(c, ms[1], ps[1], "waitlisted", 1);
  sql(`create function public.pilot_boom() returns trigger language plpgsql as $$ begin if new.status='confirmed' then raise exception 'boom'; end if; return new; end $$; create trigger pilot_boom before update on reservations for each row execute function public.pilot_boom();`);
  const [x] = await race([staff(r0, "cancelled")]);
  sql(`drop trigger pilot_boom on reservations; drop function public.pilot_boom();`);
  expect("S7 승급 중 오류 → 취소·복구까지 롤백", !x.ok && status(r0) === "confirmed" && status(r1) === "waitlisted" && rem(ps[0]) === 9 && rem(ps[1]) === 10, `${status(r0)} ${rem(ps[0])}`); }
clean();
console.log(JSON.stringify({ reps: REPS, tally, failures }, null, 1));
process.exit(Object.values(tally).some((t) => t.fail) ? 1 : 0);
