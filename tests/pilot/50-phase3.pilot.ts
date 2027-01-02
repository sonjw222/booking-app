// Phase 3 — 반복 수업 일괄 수정, 휴면·복귀, 만료, 포인트 사용·복원.
import { beforeAll, describe, expect, it } from "vitest";
import { createRecurringClasses, updateClassGroup, managerBookMember } from "../../lib/classes";
import { updateMemberStatus } from "../../lib/members";
import { createOrder, updateOrderStatus } from "../../lib/orders";
import { supabase } from "../../lib/supabaseClient";
import { ensureSeed, type Seed } from "./seed";
import { as, errorOf, kstDate, membershipOf, sql } from "./harness";

let s: Seed;
beforeAll(async () => { s = await ensureSeed(50); });
const m = (i: number) => s.members[i - 1];
const cmId = (profileId: string) => sql(`select id from center_members where center_id='${s.centerA}' and profile_id='${profileId}'`);
const expiry = (id: string) => sql(`select expires_at::text from memberships where id='${id}'`);

describe("E. 반복 수업 일괄 수정", () => {
  it("제목·정원·시간 일괄 수정: 같은 그룹만, 예약은 유지, 확정 인원보다 작은 정원은 전체 거절, 권한 없는 스태프 거절", async () => {
    await as(s.ownerA.email);
    const ids = await createRecurringClasses(s.centerA, { title: "반복P3", daysOfWeek: [0, 1, 2, 3, 4, 5, 6], fromDate: kstDate(30), toDate: kstDate(34), start: "10:00", end: "11:00", capacity: 5 });
    expect(ids.length).toBeGreaterThanOrEqual(3);
    const other = await createRecurringClasses(s.centerA, { title: "다른반P3", daysOfWeek: [0, 1, 2, 3, 4, 5, 6], fromDate: kstDate(30), toDate: kstDate(31), start: "14:00", end: "15:00", capacity: 5 });
    for (const i of [21, 22]) await managerBookMember(ids[0], m(i).profileId, membershipOf(m(i).profileId, s.centerA), true);
    const group = sql(`select recurring_group_id from classes where id='${ids[0]}'`);
    await updateClassGroup(group, "반복P3-수정", 3, { changes: { title: "반복P3-수정", capacity: 3 }, time: { start: "11:00", end: "12:00" } } as never);
    expect(sql(`select count(*)||':'||min(capacity)||':'||count(distinct title) from classes where recurring_group_id='${group}'`)).toBe(`${ids.length}:3:1`);
    expect(sql(`select count(*) from classes where recurring_group_id='${group}' and (start_time at time zone 'Asia/Seoul')::time='11:00'`)).toBe(String(ids.length));
    expect(sql(`select count(*) from reservations where class_id='${ids[0]}' and status='confirmed'`)).toBe("2");
    expect(sql(`select title from classes where id='${other[0]}'`)).toBe("다른반P3");
    expect(await errorOf(updateClassGroup(group, "실패", 1, { changes: { title: "실패", capacity: 1 } } as never))).toBeTruthy();
    expect(sql(`select count(*) from classes where recurring_group_id='${group}' and title='실패'`)).toBe("0");
    await as(s.staff.noperm.email);
    expect(await errorOf(updateClassGroup(group, "권한없음", 3, { changes: { title: "권한없음" } } as never))).toBeTruthy();
  });
});

describe("E. 휴면·복귀·만료", () => {
  it("휴면 후 복귀하면 휴면 일수만큼 만료일이 늘고, 같은 복귀를 두 번 눌러도 한 번만 늘어난다", async () => {
    await as(s.ownerA.email);
    const p = m(23).profileId, pass = membershipOf(p, s.centerA);
    const before = expiry(pass);
    await updateMemberStatus(cmId(p), "dormant");
    sql(`update center_members set dormant_since = now() - interval '10 days 1 hour' where id='${cmId(p)}'`);
    await updateMemberStatus(cmId(p), "active");
    await updateMemberStatus(cmId(p), "active");
    expect(expiry(pass)).toBe(sql(`select ('${before}'::date + 10)::text`));
  });

  it("휴면 전에 이미 만료된 수강권은 복귀해도 되살아나지 않아야 한다", async () => {
    await as(s.ownerA.email);
    const p = m(24).profileId, pass = membershipOf(p, s.centerA);
    sql(`update memberships set expires_at = (now() at time zone 'Asia/Seoul')::date - 40 where id='${pass}'`);
    const before = expiry(pass);
    await updateMemberStatus(cmId(p), "dormant");
    sql(`update center_members set dormant_since = now() - interval '30 days 1 hour' where id='${cmId(p)}'`);
    await updateMemberStatus(cmId(p), "active");
    expect(expiry(pass)).toBe(before);
  });

  it("어제 만료된 수강권은 예약 불가, 오늘 만료는 예약 가능(KST)", async () => {
    await as(s.ownerA.email);
    const [c] = await createRecurringClasses(s.centerA, { title: "만료경계", daysOfWeek: [0, 1, 2, 3, 4, 5, 6], fromDate: kstDate(3), toDate: kstDate(3), start: "09:00", end: "10:00", capacity: 5 });
    const p = m(25).profileId, pass = membershipOf(p, s.centerA);
    const reserve = async () => (await supabase.rpc("reserve_with_membership", { p_class_id: c, p_profile_id: p, p_membership_id: pass })).error?.message ?? null;
    await as(m(25).email);
    sql(`update memberships set expires_at = (now() at time zone 'Asia/Seoul')::date - 1 where id='${pass}'`);
    expect(await reserve()).toBeTruthy();
    sql(`update memberships set expires_at = (now() at time zone 'Asia/Seoul')::date + 1 where id='${pass}'`);
    expect(await reserve()).toBeNull();
  });
});

describe("E. 포인트 사용·복원(직접결제 주문)", () => {
  it("주문에 쓴 포인트는 1회만 차감되고, 주문 취소 시 1회만 복원된다", async () => {
    const p = m(26).profileId;
    sql(`insert into point_transactions (profile_id, center_id, amount, reason) values ('${p}','${s.centerA}',5000,'QA 적립')`);
    const balance = () => sql(`select coalesce(sum(amount),0) from point_transactions where profile_id='${p}' and center_id='${s.centerA}'`);
    await as(m(26).email);
    const order = await createOrder({ centerId: s.centerA, productId: s.products.ten, productName: "x", amount: 197000, payMethod: "direct", pointsUsed: 3000, profileId: p });
    const use = () => supabase.rpc("use_points", { p_center_id: s.centerA, p_profile_id: p, p_amount: 3000, p_order_id: order });
    expect((await use()).error).toBeNull();
    await use();
    expect(balance()).toBe("2000");
    await supabase.from("orders").update({ status: "cancelled" }).eq("id", order);
    await supabase.from("orders").update({ status: "cancelled" }).eq("id", order);
    expect(balance()).toBe("5000");
    await as(s.ownerA.email);
    expect(await errorOf(updateOrderStatus(order, "done" as never))).toBeTruthy();
  });
});
