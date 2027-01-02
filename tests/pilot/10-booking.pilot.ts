// Batch E/F — 수업 생성 → 회원 예약·취소·대기 → 관리자 배치 → 출석. 기대 동작을 단언한다(실패 = 결함).
import { beforeAll, describe, expect, it } from "vitest";
import { createClass, updateClass, managerBookMember, setAttendance, fetchClassAttendees, deleteClass, type ClassInput } from "../../lib/classes";
import { reserveClass, cancelReservation, reserveWithMembership } from "../../lib/reservations";
import { saveSettings, fetchSettings } from "../../lib/settings";
import { ensureSeed, type Seed } from "./seed";
import { as, errorOf, membershipOf, remaining, reservationOf, slot, sql } from "./harness";

let s: Seed;
beforeAll(async () => {
  s = await ensureSeed(50);
  // 새 센터의 기본값은 대기예약 미사용(주 0회) — 파일럿 센터는 켠 상태로 검증한다.
  await as(s.ownerA.email);
  await saveSettings(s.centerA, { ...(await fetchSettings(s.centerA)), waitlistWeeklyLimit: 5 });
});

const base = (hours: number, over: Partial<ClassInput> = {}): ClassInput => ({ title: "파일럿 그룹", ...slot(hours), capacity: 8, allowGoods: true, ...over });
async function makeClass(hours: number, over: Partial<ClassInput> = {}) {
  await as(s.ownerA.email);
  return createClass(s.centerA, base(hours, over));
}
const m = (i: number) => s.members[i - 1];
const pass = (i: number) => membershipOf(m(i).profileId, s.centerA);

describe("E. 예약 기본 흐름", () => {
  it("예약 → 1회 차감, 취소 → 1회 복구, 중복 예약 거부", async () => {
    const c = await makeClass(72);
    await as(m(1).email);
    const before = remaining(pass(1));
    expect(await reserveClass(c)).toBe("confirmed");
    expect(Number(remaining(pass(1)))).toBe(Number(before) - 1);
    expect(await errorOf(reserveClass(c))).toMatch(/이미|예약/);
    await cancelReservation(reservationOf(c, m(1).profileId));
    expect(remaining(pass(1))).toBe(before);
  });

  it("정원 초과 → 대기, 확정 취소 → 대기 1순위 승격+차감", async () => {
    const c = await makeClass(73, { capacity: 1 });
    await as(m(2).email); expect(await reserveClass(c)).toBe("confirmed");
    await as(m(3).email); const b3 = remaining(pass(3)); expect(await reserveClass(c)).toBe("waitlisted");
    expect(remaining(pass(3))).toBe(b3);
    await as(m(2).email); await cancelReservation(reservationOf(c, m(2).profileId));
    expect(sql(`select status from reservations where id='${reservationOf(c, m(3).profileId)}'`)).toBe("confirmed");
    expect(Number(remaining(pass(3)))).toBe(Number(b3) - 1);
  });

  it("마지막 1회 수강권은 두 번 쓸 수 없다", async () => {
    const c1 = await makeClass(74), c2 = await makeClass(75);
    await as(m(31).email);
    await reserveClass(c1);
    expect(remaining(pass(31))).toBe("0");
    expect(await errorOf(reserveClass(c2))).toBeTruthy();
    expect(remaining(pass(31))).toBe("0");
  });

  it("만료 수강권으로는 예약할 수 없다", async () => {
    const c = await makeClass(76);
    await as(m(34).email);
    expect(await errorOf(reserveClass(c))).toBeTruthy();
  });

  it("다른 사람의 수강권을 지정해 예약할 수 없다", async () => {
    const c = await makeClass(77);
    await as(m(4).email);
    expect(await errorOf(reserveWithMembership(c, m(4).profileId, pass(5)))).toBeTruthy();
  });

  it("센터 취소 마감(시작 24시간 전)은 새로 만든 수업에도 적용된다", async () => {
    await as(s.ownerA.email);
    const st = await fetchSettings(s.centerA);
    await saveSettings(s.centerA, { ...st, groupCancelDaysBefore: 1, groupCancelTime: "00:00", deductOnLateCancel: false, groupBookDaysBefore: 0, groupBookTime: "23:59" } as never);
    const saved = await fetchSettings(s.centerA);
    expect(saved.groupCancelDaysBefore).toBe(1);
    const c = await makeClass(3); // 3시간 뒤 수업 — 마감(전날)은 이미 지났다
    await as(m(6).email);
    await reserveClass(c);
    // 예약 직후 10분은 취소 유예 — 유예를 지난 예약으로 만든다(격리 DB 에서만).
    sql(`update reservations set created_at = now() - interval '2 days' where id='${reservationOf(c, m(6).profileId)}'`);
    const err = await errorOf(cancelReservation(reservationOf(c, m(6).profileId)));
    expect(err, "마감이 지난 취소는 거부돼야 한다").toMatch(/마감/);
  });

  it("수업의 룸만 바꿔 저장해도 센터 취소 마감 설정이 유지된다(null → 0 으로 바뀌지 않음)", async () => {
    const c = await makeClass(78);
    sql(`update classes set cancel_deadline_min = null where id='${c}'`);
    await as(s.ownerA.email);
    await updateClass(c, base(78, { roomId: s.rooms[0], cancelDeadlineMin: null }));
    expect(sql(`select coalesce(cancel_deadline_min::text,'null') from classes where id='${c}'`)).toBe("null");
  });

  it("정원을 확정 인원보다 줄일 수 없다", async () => {
    const c = await makeClass(79, { capacity: 3 });
    for (const i of [7, 8]) { await as(m(i).email); await reserveClass(c); }
    await as(s.ownerA.email);
    expect(await errorOf(updateClass(c, base(79, { capacity: 1 })))).toMatch(/정원/);
  });

  it("예약자가 있는 수업은 삭제되지 않는다", async () => {
    const c = await makeClass(80);
    await as(m(9).email); await reserveClass(c);
    await as(s.ownerA.email);
    expect(await errorOf(deleteClass(c))).toMatch(/삭제할 수 없/);
  });

  it("수업 시간을 옮기면 회원의 예약 내역에도 새 시간이 보인다(옛 시간이 남지 않는다)", async () => {
    const c = await makeClass(81);
    await as(m(10).email); await reserveClass(c);
    await as(s.ownerA.email);
    await updateClass(c, base(105));
    await as(m(10).email);
    const { fetchMyReservationHistory } = await import("../../lib/mypage");
    const row = (await fetchMyReservationHistory()).find((h) => JSON.stringify(h).includes("파일럿 그룹"));
    expect(JSON.stringify(row)).toContain(slot(105).start);
  });
});

describe("E. 관리자 대리 예약·취소", () => {
  it("무료 배치(차감 안 함)를 출결 화면에서 취소해도 횟수가 늘지 않는다", async () => {
    const c = await makeClass(82);
    const before = remaining(pass(11));
    await managerBookMember(c, m(11).profileId, pass(11), false);
    expect(remaining(pass(11))).toBe(before);
    await setAttendance(reservationOf(c, m(11).profileId), "cancelled");
    expect(remaining(pass(11))).toBe(before);
  });

  it("무료 배치를 회원이 취소해도 횟수가 늘지 않는다", async () => {
    const c = await makeClass(83);
    const before = remaining(pass(12));
    await managerBookMember(c, m(12).profileId, pass(12), false);
    await as(m(12).email);
    await cancelReservation(reservationOf(c, m(12).profileId));
    expect(remaining(pass(12))).toBe(before);
  });

  it("차감 배치 후 취소하면 정확히 1회 복구된다(취소 두 번 눌러도)", async () => {
    const c = await makeClass(84);
    const before = remaining(pass(13));
    await managerBookMember(c, m(13).profileId, pass(13), true);
    const r = reservationOf(c, m(13).profileId);
    await setAttendance(r, "cancelled");
    await errorOf(setAttendance(r, "cancelled"));
    expect(remaining(pass(13))).toBe(before);
  });

  it("관리자가 출결 화면에서 확정 예약을 취소하면 대기자가 승격된다", async () => {
    const c = await makeClass(85, { capacity: 1 });
    await as(m(14).email); await reserveClass(c);
    await as(m(15).email); await reserveClass(c);
    await as(s.ownerA.email);
    await setAttendance(reservationOf(c, m(14).profileId), "cancelled");
    expect(sql(`select status from reservations where id='${reservationOf(c, m(15).profileId)}'`)).toBe("confirmed");
  });

  it("수업 센터와 다른 센터의 수강권은 차감할 수 없다", async () => {
    // member01 은 A·B 두 센터 회원. B 수강권을 B 오너가 발급한 뒤, A 오너가 A 수업에 그 수강권을 지정한다.
    await as(s.ownerB.email);
    const { grantProductToMember } = await import("../../lib/sales");
    await grantProductToMember({ centerId: s.centerB, profileId: m(1).profileId, productId: s.products.bTen, productName: "x", price: 100000, payMethod: "cash", paidAt: new Date().toISOString() } as never);
    const bPass = membershipOf(m(1).profileId, s.centerB);
    const before = remaining(bPass);
    const c = await makeClass(86);
    const err = await errorOf(managerBookMember(c, m(1).profileId, bPass, true));
    expect(remaining(bPass)).toBe(before);
    expect(err).toBeTruthy();
  });

  it("이 센터 회원이 아닌 사람은 대리 예약할 수 없다", async () => {
    const c = await makeClass(87);
    expect(await errorOf(managerBookMember(c, m(50).profileId, null, false))).toBeTruthy();
  });
});

describe("F. 출석", () => {
  it("출석·노쇼·되돌리기는 횟수를 바꾸지 않고 새로고침 후에도 유지된다", async () => {
    const c = await makeClass(88);
    await as(m(16).email); await reserveClass(c);
    const after = remaining(pass(16));
    await as(s.staff.attendance.email);
    const r = reservationOf(c, m(16).profileId);
    for (const st of ["attended", "attended", "no_show", "attended"] as const) await setAttendance(r, st);
    expect(remaining(pass(16))).toBe(after);
    await as(s.ownerA.email);
    expect((await fetchClassAttendees(c))[0].status).toBe("attended");
  });

  it("취소된 예약은 출석 처리할 수 없다", async () => {
    const c = await makeClass(89);
    await as(m(17).email); await reserveClass(c); await cancelReservation(reservationOf(c, m(17).profileId));
    await as(s.staff.attendance.email);
    expect(await errorOf(setAttendance(reservationOf(c, m(17).profileId), "attended"))).toMatch(/취소/);
  });

  it("권한 없는 스태프와 일반 회원은 출석을 바꿀 수 없다", async () => {
    const c = await makeClass(90);
    await as(m(18).email); await reserveClass(c);
    const r = reservationOf(c, m(18).profileId);
    await as(s.staff.noperm.email);
    expect(await errorOf(setAttendance(r, "attended"))).toMatch(/권한/);
    await as(m(18).email);
    expect(await errorOf(setAttendance(r, "attended"))).toMatch(/권한/);
  });

  it("[현재 동작 기록] 시작 전 수업의 출석 차단은 화면(attendanceGuard)에만 있고 서버는 허용한다", async () => {
    const c = await makeClass(91);
    await as(m(19).email); await reserveClass(c);
    await as(s.staff.attendance.email);
    expect(await errorOf(setAttendance(reservationOf(c, m(19).profileId), "attended"))).toBeNull();
  });
});
