/*
  Issue #289 — 통합 테스트 수강권 fixture 의 만료일 계산이 시각·UTC/KST 날짜 경계에 흔들리지 않는지 고정 시각으로 결정적 검증(모의 시계: now 인자 주입, 머신 시간대 무관).
  기대값은 helper 와 독립인 Intl.DateTimeFormat(Asia/Seoul) 로 계산한다. (tests/unit/integrationKstMonthBoundary.test.ts 와 같은 방식.)
*/
import { describe, expect, it } from "vitest";
import { testMembershipExpiryDate } from "../helpers/fixtureDates";

const KST_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" });   // "YYYY-MM-DD"
const kstToday = (d: Date) => KST_DATE.format(d);
const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);

// [설명, 현재 시각(UTC ISO)] — KST 오후 · KST 23:59 · KST 00:01 · UTC/KST 날짜가 다른 시각 · 월말 · 연말(12→1월) · 윤년
const INSTANTS: [string, string][] = [
  ["KST 일반 오후(15:00)", "2026-12-07T06:00:00Z"],
  ["KST 23:59", "2026-12-07T14:59:00Z"],
  ["KST 00:01(UTC 는 전날)", "2026-12-07T15:01:00Z"],
  ["UTC/KST 날짜가 다른 시각(KST 08:59 = UTC 전날 23:59)", "2026-12-06T23:59:00Z"],
  ["KST 09:00 (UTC/KST 날짜 일치 시작)", "2026-12-07T00:00:00Z"],
  ["월말 KST 23:59 (11/30)", "2026-11-30T14:59:00Z"],
  ["월말 직후 KST 00:01 (12/1)", "2026-11-30T15:01:00Z"],
  ["연말 KST 23:59 (12/31)", "2026-12-31T14:59:00Z"],
  ["연초 KST 00:01 (1/1)", "2026-12-31T15:01:00Z"],
  ["윤년 2/29 KST 23:59", "2028-02-29T14:59:00Z"],
  ["비윤년 2/28 KST 23:59", "2027-02-28T14:59:00Z"],
];

describe("testMembershipExpiryDate — 고정 시각에서 활성/만료 판정이 어긋나지 않는다", () => {
  it.each(INSTANTS)("%s", (_name, iso) => {
    const now = new Date(iso);
    const today = kstToday(now);
    const active = testMembershipExpiryDate(false, now.getTime());
    const expired = testMembershipExpiryDate(true, now.getTime());
    expect(active).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(expired).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // 활성: KST 오늘보다 59일 이상 뒤(= 오늘 + 60일 ± UTC/KST 하루 차이) — 어느 시각에도 만료되지 않은 수강권
    expect(dayDiff(active, today)).toBeGreaterThanOrEqual(59);
    expect(dayDiff(active, today)).toBeLessThanOrEqual(61);
    // 만료: KST 오늘보다 앞 — 어느 시각에도 이미 만료된 수강권
    expect(dayDiff(expired, today)).toBeLessThan(0);
  });

  it("동작은 인라인 계산(Date.now() ± 24h/60일 → UTC 날짜)과 같다", () => {
    const now = Date.parse("2026-12-07T15:01:00Z");
    expect(testMembershipExpiryDate(false, now)).toBe(new Date(now + 60 * 24 * 3600 * 1000).toISOString().slice(0, 10));
    expect(testMembershipExpiryDate(true, now)).toBe(new Date(now - 24 * 3600 * 1000).toISOString().slice(0, 10));
  });
});
