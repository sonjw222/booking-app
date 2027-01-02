/*
  Issue #292 — KST 자정 전후·월말·연말·윤년에서 "오늘 안의 미래 시각" 계산의 결정적 검증(모의 시계 주입, 머신 시간대·Mac 시간 변경 없음).
  기대값은 helper 와 독립인 Intl(Asia/Seoul) 로 계산한다. 음성 대조: 단순 "now + N분" 이나 호스트(UTC) 달력 사용은 같은 시각에서 날짜가 어긋난다는 것을 함께 고정한다.
*/
import { describe, expect, it } from "vitest";
import { kstSafeSameDayFutureTime } from "../helpers/kstSameDay";

const F = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const kst = (d: Date) => { const p = Object.fromEntries(F.formatToParts(d).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`; };
const at = (iso: string) => new Date(iso);

describe("kstSafeSameDayFutureTime — 항상 now 와 같은 KST 날짜 안의 미래", () => {
  it.each([
    ["낮(KST 12:00)", "2027-01-02T12:00:00+09:00", "2027-01-02 15:00"],
    ["KST 20:50 → +3h = 23:50 (자정 전이라 그대로)", "2027-01-02T20:50:00+09:00", "2027-01-02 23:50"],
    ["KST 20:59 → +3h 는 23:59 이지만 runway 로 23:58 에서 멈춤", "2027-01-02T20:59:00+09:00", "2027-01-02 23:58"],
    ["KST 21:00 → +3h 는 자정 → 23:58 로 줄임", "2027-01-02T21:00:00+09:00", "2027-01-02 23:58"],
    ["KST 23:00", "2027-01-02T23:00:00+09:00", "2027-01-02 23:58"],
    ["KST 23:57:59 (runway 직전)", "2027-01-02T23:57:59+09:00", "2027-01-02 23:58"],
    ["KST 00:00:00 정각(UTC 는 전날 15:00)", "2027-01-03T00:00:00+09:00", "2027-01-03 03:00"],
    ["KST 00:10", "2027-01-03T00:10:00+09:00", "2027-01-03 03:10"],
    ["월말 비윤년 2/28 23:30 → 3/1 로 넘어가지 않음", "2027-02-28T23:30:00+09:00", "2027-02-28 23:58"],
    ["윤년 2/28 23:30 → 2/29 로 넘어가지 않음", "2028-02-28T23:30:00+09:00", "2028-02-28 23:58"],
    ["윤일 2/29 23:00", "2028-02-29T23:00:00+09:00", "2028-02-29 23:58"],
    ["연말 12/31 23:00 → 다음 해로 넘어가지 않음", "2026-12-31T23:00:00+09:00", "2026-12-31 23:58"],
    ["4/30(30일 달) 22:00", "2027-04-30T22:00:00+09:00", "2027-04-30 23:58"],
  ])("%s", (_n, now, expected) => {
    const n = at(now);
    const t = kstSafeSameDayFutureTime(180, 2, n);
    expect(kst(t)).toBe(expected);
    expect(kst(t).slice(0, 10)).toBe(kst(n).slice(0, 10));   // 같은 KST 날짜
    expect(t.getTime()).toBeGreaterThan(n.getTime());        // 미래
  });
  it("자정까지 runway(2분) 이내(KST 23:58:00~23:59:59)는 의도적으로 throw — 자정 이후 재실행 안내", () => {
    expect(() => kstSafeSameDayFutureTime(180, 2, at("2027-01-02T23:58:00+09:00"))).toThrow(/자정/);
    expect(() => kstSafeSameDayFutureTime(180, 2, at("2027-01-02T23:59:30+09:00"))).toThrow(/자정/);
    expect(() => kstSafeSameDayFutureTime(180, 0, at("2027-01-02T23:59:30+09:00"))).not.toThrow();
  });
  it("UTC 러너와 KST 로컬에서 같은 결과(호스트 시간대 무관) — 절대 시각이 같다", () => {
    const n = at("2027-01-02T15:30:00Z"); // KST 2027-01-03 00:30
    expect(kstSafeSameDayFutureTime(180, 2, n).toISOString()).toBe("2027-01-02T18:30:00.000Z");
  });
});

describe("음성 대조 — 보호 장치가 없으면 같은 입력에서 날짜가 어긋난다(테스트가 실제로 의미 있음)", () => {
  it("단순 now + 180분 은 KST 21:00 에 다음 날이 된다", () => {
    const n = at("2027-01-02T21:00:00+09:00");
    const naive = new Date(n.getTime() + 180 * 60 * 1000);
    expect(kst(naive).slice(0, 10)).not.toBe(kst(n).slice(0, 10));
    expect(kst(kstSafeSameDayFutureTime(180, 2, n)).slice(0, 10)).toBe(kst(n).slice(0, 10));
  });
  it("UTC 달력(getUTCDate/getUTCDay)은 KST 00:00~08:59 에 하루 전이다 — 러너(UTC)에서 getDay() 를 쓰면 생기는 오류", () => {
    const n = at("2027-01-03T00:30:00+09:00"); // UTC 1/2 15:30
    expect(n.getUTCDate()).toBe(2);
    expect(kst(n).slice(0, 10)).toBe("2027-01-03");
    expect(n.getUTCDay()).not.toBe(new Date("2027-01-03T12:00:00+09:00").getUTCDay());
  });
});
