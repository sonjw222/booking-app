// Batch B/C/D/G/H/I — 센터 설정·회원 도입·수강권·직접결제·매출·권한.
import { beforeAll, describe, expect, it } from "vitest";
import { createClass, managerBookMember, fetchClasses } from "../../lib/classes";
import { assignReservation, cancelAdminReservation } from "../../lib/adminAssignment";
import { grantProductToMember, fetchPayments, fetchDashboardSummary } from "../../lib/sales";
import { createOrder, updateOrderStatus, fetchCenterOrders } from "../../lib/orders";
import { fetchMembers, searchAccountsForMember, addMemberToCenter, extendMembershipExpiry, fetchMemberDetail } from "../../lib/members";
import { createProduct } from "../../lib/passes";
import { fetchSettings, saveSettings } from "../../lib/settings";
import { addHoliday } from "../../lib/holidays";
import { fetchMyPage } from "../../lib/mypage";
import { supabase } from "../../lib/supabaseClient";
import { ensureSeed, type Seed } from "./seed";
import { as, errorOf, kstDate, membershipOf, remaining, reservationOf, slot, sql } from "./harness";

let s: Seed;
beforeAll(async () => { s = await ensureSeed(50); });
const m = (i: number) => s.members[i - 1];
const count = (q: string) => Number(sql(`select count(*) from ${q}`));
const paidAt = () => new Date().toISOString();
const grant = (profileId: string, productId: string, price: number, centerId = s.centerA) =>
  grantProductToMember({ centerId, profileId, productId, productName: "x", price, payMethod: price ? "cash" : "service", paidAt: paidAt() } as never);
const month = () => ({ from: kstDate().slice(0, 8) + "01", to: kstDate() });

describe("B. 센터 설정", () => {
  it("저장한 운영설정이 다시 읽어도 같고 다른 센터에 번지지 않는다", async () => {
    await as(s.ownerA.email);
    const before = sql(`select row_to_json(c)::text from center_settings c where center_id='${s.centerB}'`);
    await saveSettings(s.centerA, { ...(await fetchSettings(s.centerA)), dailyBookLimitEnabled: true, dailyBookLimit: 5 });
    expect((await fetchSettings(s.centerA)).dailyBookLimit).toBe(5);
    expect(sql(`select row_to_json(c)::text from center_settings c where center_id='${s.centerB}'`)).toBe(before);
  });

  it("휴무일 등록은 예약이 있으면 확인을 요구하고, 확정하면 횟수를 복구한다", async () => {
    await as(s.ownerA.email);
    const c = await createClass(s.centerA, { title: "휴무대상", ...slot(24 * 20), capacity: 5, allowGoods: true });
    const pid = m(20).profileId;
    const before = remaining(membershipOf(pid, s.centerA));
    await managerBookMember(c, pid, membershipOf(pid, s.centerA), true);
    const first = await addHoliday(s.centerA, slot(24 * 20).date, "임시 휴무");
    expect(first.needsConfirm).toBe(true);
    await addHoliday(s.centerA, slot(24 * 20).date, "임시 휴무", true);
    expect(remaining(membershipOf(pid, s.centerA))).toBe(before);
  });
});

describe("C. 기존 회원 도입", () => {
  it("앱에 가입한 회원은 휴대폰 번호 전체로만 찾아 등록한다(이름 검색은 센터 회원만)", async () => {
    await as(s.staff.manager.email);
    const newbie = m(49);
    expect((await searchAccountsForMember(s.centerA, newbie.name)).map((f) => f.profileId)).not.toContain(newbie.profileId);
    const found = await searchAccountsForMember(s.centerA, newbie.phone);
    expect(found.map((f) => f.profileId)).toEqual([newbie.profileId]);
    await addMemberToCenter(s.centerA, newbie.profileId);
    expect(await errorOf(addMemberToCenter(s.centerA, newbie.profileId))).toMatch(/이미/);
    expect(count(`center_members where center_id='${s.centerA}' and profile_id='${newbie.profileId}'`)).toBe(1);
  });

  it("동명이인은 휴대폰 번호로 구분된다", async () => {
    await as(s.ownerA.email);
    const rows = (await fetchMembers(s.centerA)).filter((r) => r.name === "김동명");
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((r) => r.phone)).size).toBe(2);
  });

  it("두 센터를 쓰는 회원의 수강권·회원정보는 센터별로 분리된다", async () => {
    await as(s.ownerB.email);
    const d = await fetchMemberDetail(m(2).profileId, s.centerB);
    expect(JSON.stringify(d)).not.toContain("그룹 10회권");
  });
});

describe("D. 수강권 발급·수정", () => {
  it("발급 1회 = 수강권 1건 + 매출 1건, 회원 화면 잔여와 일치", async () => {
    await as(s.ownerA.email);
    const pid = m(35).profileId;
    await grant(pid, s.products.ten, 200000);
    expect(count(`memberships where profile_id='${pid}' and center_id='${s.centerA}'`)).toBe(1);
    expect(count(`payments where profile_id='${pid}' and center_id='${s.centerA}'`)).toBe(1);
    await as(m(35).email);
    const page = await fetchMyPage();
    expect(JSON.stringify(page)).toContain('"remainingCount":10');
  });

  it("만료일 연장은 반영되고, 권한 없는 스태프는 거부된다", async () => {
    const id = membershipOf(m(1).profileId, s.centerA);
    await as(s.staff.desk.email);
    expect(await errorOf(extendMembershipExpiry({ membershipId: id, mode: "days", days: 7 }))).toBeTruthy();
    await as(s.ownerA.email);
    const r = await extendMembershipExpiry({ membershipId: id, mode: "days", days: 7, reason: "파일럿" });
    expect(r.daysAdded).toBe(7);
  });

  it("잔여 횟수는 DB 에서 음수가 될 수 없다", async () => {
    await as(s.ownerA.email);
    const id = membershipOf(m(1).profileId, s.centerA);
    const { error } = await supabase.from("memberships").update({ remaining_count: -1 }).eq("id", id);
    expect(error).toBeTruthy();
  });

  it("상품에 지정된 수업 전용 조건: 선택형 수업은 허용 수강권만", async () => {
    await as(s.ownerA.email);
    const c = await createClass(s.centerA, { title: "전용", ...slot(24 * 5), capacity: 5, allowGoods: true });
    const { setClassProducts, updateClassPassSelectionMode } = await import("../../lib/classes");
    await setClassProducts(c, [s.products.month]);
    await updateClassPassSelectionMode(c, "selected");
    await as(m(1).email);
    const { reserveClass } = await import("../../lib/reservations");
    expect(await errorOf(reserveClass(c))).toBeTruthy();
  });

  it("관리자 직접배치 → 취소는 정확히 1회 차감/복구, 로그가 남는다", async () => {
    await as(s.ownerA.email);
    const c = await createClass(s.centerA, { title: "배치", ...slot(24 * 6), capacity: 1, allowGoods: true });
    const id = membershipOf(m(21).profileId, s.centerA);
    const before = remaining(id);
    const r = await assignReservation({ classId: c, profileId: m(21).profileId, assignmentType: "ADMIN_ASSIGNMENT", membershipId: id });
    expect(r.needsCapacityConfirm).toBe(false);
    const again = await assignReservation({ classId: c, profileId: m(22).profileId, assignmentType: "ADMIN_ASSIGNMENT", membershipId: membershipOf(m(22).profileId, s.centerA) });
    expect(again.needsCapacityConfirm).toBe(true);
    await cancelAdminReservation(reservationOf(c, m(21).profileId), "파일럿");
    expect(remaining(id)).toBe(before);
    expect(count(`admin_action_logs where class_id='${c}'`)).toBe(2);
  });
});

describe("G. 직접결제", () => {
  let orderId = "";
  const buyer = () => m(36);
  it("회원 주문은 pending — 수강권·매출이 생기지 않는다", async () => {
    await as(buyer().email);
    orderId = await createOrder({ centerId: s.centerA, productId: s.products.ten, productName: "그룹 10회권", amount: 200000, payMethod: "direct" });
    expect(sql(`select status from orders where id='${orderId}'`)).toBe("pending");
    expect(count(`memberships where profile_id='${buyer().profileId}'`)).toBe(0);
    expect(count(`payments where profile_id='${buyer().profileId}'`)).toBe(0);
  });

  it("회원은 자기 주문을 결제완료/발급 상태로 만들 수 없고 Mock·PG 확정도 쓸 수 없다", async () => {
    for (const status of ["paid", "done"]) await supabase.from("orders").update({ status }).eq("id", orderId);
    await supabase.rpc("confirm_test_payment", { p_order_id: orderId, p_provider_ref: "x" });
    expect(await errorOf(updateOrderStatus(orderId, "done"))).toMatch(/권한/);
    expect(sql(`select status from orders where id='${orderId}'`)).toBe("pending");
    expect(count(`memberships where profile_id='${buyer().profileId}'`)).toBe(0);
  });

  it("금액을 조작한 주문은 발급되지 않는다", async () => {
    await as(m(37).email);
    const bad = await createOrder({ centerId: s.centerA, productId: s.products.ten, productName: "그룹 10회권", amount: 1000, payMethod: "direct" }).catch(() => null);
    await as(s.ownerA.email);
    if (bad) expect(await errorOf(updateOrderStatus(bad, "done"))).toMatch(/금액/);
    expect(count(`memberships where profile_id='${m(37).profileId}'`)).toBe(0);
  });

  it("확정 버튼 연타(동시 2회)에도 수강권·매출은 1건", async () => {
    await as(s.staff.desk.email);
    expect((await fetchCenterOrders(s.centerA, "pending")).some((o) => o.id === orderId)).toBe(true);
    await Promise.allSettled([updateOrderStatus(orderId, "done"), updateOrderStatus(orderId, "done")]);
    expect(count(`memberships where profile_id='${buyer().profileId}'`)).toBe(1);
    expect(count(`payments where order_id='${orderId}'`)).toBe(1);
    expect(sql(`select direct_amount||'/'||total_amount||'/'||coalesce(payment_provider,'-')||'/'||card_amount from payments where order_id='${orderId}'`)).toBe("200000/200000/-/0");
  });

  it("발급 후 회원은 예약할 수 있다", async () => {
    await as(s.ownerA.email);
    const c = await createClass(s.centerA, { title: "직접결제후", ...slot(24 * 7), capacity: 5, allowGoods: true });
    await as(buyer().email);
    const { reserveClass } = await import("../../lib/reservations");
    expect(await reserveClass(c)).toBe("confirmed");
  });

  it("취소한 pending 주문은 발급할 수 없다", async () => {
    await as(m(38).email);
    const o = await createOrder({ centerId: s.centerA, productId: s.products.ten, productName: "그룹 10회권", amount: 200000, payMethod: "direct" });
    await updateOrderStatus(o, "cancelled");
    await as(s.ownerA.email);
    expect(await errorOf(updateOrderStatus(o, "done"))).toMatch(/취소/);
  });

  it("발급 완료 주문은 '취소'로 바꿔 수강권만 남기는 상태가 될 수 없다", async () => {
    await as(s.ownerA.email);
    expect(await errorOf(updateOrderStatus(orderId, "cancelled"))).toBeTruthy();
    expect(sql(`select status from orders where id='${orderId}'`)).toBe("done");
  });
});

describe("H. 매출 정합성", () => {
  it("대시보드 월 매출 = 매출 목록 합계 = DB 원본, 결제대기 주문은 미포함", async () => {
    await as(s.ownerA.email);
    const { from, to } = month();
    const dash = await fetchDashboardSummary(s.centerA, from, to);
    const list = (await fetchPayments(s.centerA, from, to)) as unknown as { total: number }[];
    const raw = Number(sql(`select coalesce(sum(total_amount),0) from payments where center_id='${s.centerA}' and status='paid'`));
    expect(dash.periodRevenue).toBe(raw);
    expect(list.length).toBe(count(`payments where center_id='${s.centerA}'`));
    expect(dash.periodMembershipRevenue + dash.periodGoodsRevenue).toBe(dash.periodRevenue);
  });

  it("현장에서 현금 수납·발급한 수강권을 회원이 앱에서 스스로 '환불' 처리할 수 없어야 한다", async () => {
    await as(s.ownerA.email);
    const pid = m(39).profileId;
    await grant(pid, s.products.ten, 200000);
    await as(m(39).email);
    const { error } = await supabase.rpc("refund_membership", { p_membership_id: membershipOf(pid, s.centerA) });
    expect(error, "센터가 돈을 돌려주지 않았는데 수강권이 회수되고 환불 매출이 기록됨").toBeTruthy();
  });
});

describe("I. 역할별 권한(서버 판정)", () => {
  it("다른 센터 오너는 A 센터의 회원·매출·수업·주문을 볼 수 없다", async () => {
    await as(s.ownerB.email);
    expect(await fetchMembers(s.centerA)).toHaveLength(0);
    expect(await fetchPayments(s.centerA, "2026-01-01", "2027-12-31")).toHaveLength(0);
    expect(await errorOf(fetchDashboardSummary(s.centerA, "2027-01-01", "2027-01-02"))).toMatch(/권한/);
    expect(await fetchCenterOrders(s.centerA)).toHaveLength(0);
    expect(await errorOf(grant(m(40).profileId, s.products.ten, 200000))).toBeTruthy();
    expect(await errorOf(createClass(s.centerA, { title: "침입", ...slot(24 * 8), capacity: 5, allowGoods: true }))).toMatch(/권한/);
  });

  it("권한 없는 스태프: 매출·발급·확정·설정·휴무·수업 생성이 거부된다", async () => {
    await as(s.staff.noperm.email);
    expect(await errorOf(fetchDashboardSummary(s.centerA, "2027-01-01", "2027-01-02"))).toMatch(/권한/);
    expect(await fetchPayments(s.centerA, "2026-01-01", "2027-12-31")).toHaveLength(0);
    expect(await errorOf(grant(m(40).profileId, s.products.ten, 200000))).toMatch(/권한/);
    expect(await errorOf(createClass(s.centerA, { title: "x", ...slot(24 * 9), capacity: 5, allowGoods: true }))).toMatch(/권한/);
    expect(await errorOf(addHoliday(s.centerA, "2027-03-01", "x"))).toMatch(/권한/);
    expect(await errorOf(saveSettings(s.centerA, { ...(await fetchSettings(s.centerA)), dailyBookLimit: 1 }))).toBeTruthy();
    expect(await errorOf(createProduct(s.centerA, "무단", 1, 1))).toBeTruthy();
  });

  it("출석 전용 스태프에게 회원 전화번호·매출이 보이지 않는다", async () => {
    await as(s.staff.attendance.email);
    const members = await fetchMembers(s.centerA).catch(() => []);
    expect(members.filter((r) => r.phone).length).toBe(0);
    expect(await fetchPayments(s.centerA, "2026-01-01", "2027-12-31")).toHaveLength(0);
  });

  it("예약 권한 없는 스태프는 회원을 대리 예약(수강권 차감)할 수 없다", async () => {
    await as(s.ownerA.email);
    const c = await createClass(s.centerA, { title: "권한", ...slot(24 * 10), capacity: 5, allowGoods: true });
    const id = membershipOf(m(23).profileId, s.centerA);
    const before = remaining(id);
    await as(s.staff.noperm.email);
    const e1 = await errorOf(managerBookMember(c, m(23).profileId, id, true));
    const e2 = await errorOf(assignReservation({ classId: c, profileId: m(24).profileId, assignmentType: "ADMIN_ASSIGNMENT", membershipId: membershipOf(m(24).profileId, s.centerA) }));
    expect(remaining(id), `book=${e1} / assign=${e2}`).toBe(before);
    expect([e1, e2].every(Boolean), `book=${e1} / assign=${e2}`).toBe(true);
  });

  it("회원 계정은 관리자 기능을 호출할 수 없다", async () => {
    await as(m(25).email);
    expect(await errorOf(grant(m(25).profileId, s.products.ten, 0))).toMatch(/권한/);
    expect(await errorOf(fetchClasses(s.centerA, kstDate(), kstDate(30)).then((r) => { if (r.length) return; throw new Error("empty"); }))).toBeDefined();
  });
});
