/*
  예약조건 QA의 순수 로직 — oracle(제품 원칙), KST 날짜/요일 helper, 클라이언트 후보 필터(matchesAnyScheduleRule/computeSelectableSchedule) 일치.
  네트워크 없음. Production QA(tests/qa/scenarios/reservation-rules.qa.test.ts)가 쓰는 helper가 맞는지 먼저 확인한다.
*/
import { describe, expect, it } from "vitest";
import { computeSelectableSchedule, matchesAnyScheduleRule, type ScheduleRule } from "../../lib/passes";
import {
  addDaysYmd, dowOfYmd, kstIso, kstTodayYmd, nextYmdForDow, PRODUCTS, principleAllows, SCHEDULE, type ClassFacts, type RuleSpec,
} from "../qa/fixtures/ruleMatrix";

const toRule = (r: RuleSpec, i: number): ScheduleRule => ({ id: String(i), dayOfWeek: r.dow, startTime: r.time, classTitle: r.title });

describe("QA oracle(principleAllows)", () => {
  const cls = (dow: number, time: string, title: string): ClassFacts => ({ dow, time, title });
  const none = { dow: null, time: null };
  it("규칙 0개 = 자유이용, 있으면 whitelist(필드 하나만 어긋나도 거부)", () => {
    expect(principleAllows([], none, cls(2, "09:00", "아무거나"))).toBe(true);
    const r1: RuleSpec[] = [{ dow: 1, time: "19:00", title: "정규반" }];
    expect(principleAllows(r1, none, cls(1, "19:00", "정규반"))).toBe(true);
    for (const wrong of [cls(1, "20:00", "정규반"), cls(1, "19:00", "고급반"), cls(2, "19:00", "정규반"), cls(0, "19:00", "정규반")]) expect(principleAllows(r1, none, wrong)).toBe(false);
  });
  it("null = 와일드(요일/시간/제목 각각), 규칙 사이는 OR", () => {
    expect(principleAllows([{ dow: 1, time: null, title: null }], none, cls(1, "03:00", "x"))).toBe(true);
    expect(principleAllows([{ dow: 1, time: null, title: null }], none, cls(2, "03:00", "x"))).toBe(false);
    expect(principleAllows([{ dow: null, time: "19:00", title: null }], none, cls(6, "19:00", "x"))).toBe(true);
    expect(principleAllows([{ dow: null, time: null, title: "A" }, { dow: 3, time: "19:00", title: "B" }], none, cls(3, "19:00", "B"))).toBe(true);
    expect(principleAllows([{ dow: null, time: null, title: "A" }, { dow: 3, time: "19:00", title: "B" }], none, cls(3, "19:00", "C"))).toBe(false);
  });
  it("bound 요일/시간은 규칙과 AND", () => {
    const rules: RuleSpec[] = [{ dow: 1, time: "19:00", title: "정규반" }, { dow: 1, time: "20:00", title: "정규반" }, { dow: 3, time: "19:00", title: "정규반" }];
    expect(principleAllows(rules, { dow: 1, time: "20:00" }, cls(1, "20:00", "정규반"))).toBe(true);
    for (const wrong of [cls(1, "19:00", "정규반"), cls(3, "19:00", "정규반"), cls(2, "20:00", "정규반")]) expect(principleAllows(rules, { dow: 1, time: "20:00" }, wrong)).toBe(false);
    expect(principleAllows(rules, { dow: 1, time: null }, cls(1, "19:00", "정규반"))).toBe(true);
    expect(principleAllows(rules, { dow: 1, time: null }, cls(3, "19:00", "정규반"))).toBe(false);
  });
  it("fixture 상품/시간표가 스펙 구성을 갖는다(제한형 P1~P11, 선택형 P12~P14, 기간권/무제한)", () => {
    expect(new Set(PRODUCTS.map((p) => p.key)).size).toBe(PRODUCTS.length);
    expect(new Set(SCHEDULE.map((c) => c.key)).size).toBe(SCHEDULE.length);
    for (const c of SCHEDULE) { expect(c.dow).toBeGreaterThanOrEqual(0); expect(c.dow).toBeLessThanOrEqual(6); expect(c.time).toMatch(/^\d{2}:\d{2}$/); }
    for (const p of PRODUCTS) for (const r of p.rules) if (r.time) expect(r.time).toMatch(/^\d{2}:\d{2}$/);
    expect(PRODUCTS.find((p) => p.key === "P0")!.rules).toHaveLength(0);
    expect(PRODUCTS.filter((p) => p.weekdaySelectable).map((p) => p.key)).toEqual(["P12", "P13"]);
  });
});

describe("클라이언트 후보 필터(lib/passes)와 oracle 일치 — UI가 숨기는 기준 = 원칙", () => {
  it("모든 상품 × 수업 조합에서 matchesAnyScheduleRule === principleAllows(bound 없음)", () => {
    let n = 0;
    for (const p of PRODUCTS) {
      const rules = p.rules.map(toRule);
      for (const c of SCHEDULE) {
        const facts = { dayOfWeek: c.dow, startTime: c.time, classTitle: c.name };
        const oracle = principleAllows(p.rules, { dow: null, time: null }, { dow: c.dow, time: c.time, title: c.name });
        expect(matchesAnyScheduleRule(rules, facts), `${p.key} ${c.key}`).toBe(oracle);
        n++;
      }
    }
    expect(n).toBe(PRODUCTS.length * SCHEDULE.length);
  });
  it("computeSelectableSchedule: 구매 시 고를 요일/시간 후보는 규칙에서만 나온다(모든 요일 규칙 제외, 시간 오름차순)", () => {
    const p12 = PRODUCTS.find((p) => p.key === "P12")!.rules.map(toRule);
    expect(computeSelectableSchedule(p12)).toEqual({ days: [1, 3], timesByDay: { 1: ["19:00", "20:00"], 3: ["19:00"] } });
    expect(computeSelectableSchedule([{ id: "x", dayOfWeek: null, startTime: "19:00", classTitle: null }])).toEqual({ days: [], timesByDay: {} });
    expect(computeSelectableSchedule([])).toEqual({ days: [], timesByDay: {} });
  });
  it("클라이언트는 수업명을 정확 일치로 비교한다(부분 일치 규칙이 허용하지 않음) — 서버 LIKE와의 차이는 FINDING-F1", () => {
    const rules = [toRule({ dow: 1, time: "19:00", title: "정규반" }, 0)];
    expect(matchesAnyScheduleRule(rules, { dayOfWeek: 1, startTime: "19:00", classTitle: "정규반 심화" })).toBe(false);
    expect(matchesAnyScheduleRule([toRule({ dow: 1, time: "19:00", title: "%" }, 0)], { dayOfWeek: 1, startTime: "19:00", classTitle: "고급반" })).toBe(false);
  });
});

describe("KST 날짜/요일 helper (Asia/Seoul)", () => {
  it("dowOfYmd/addDaysYmd: 0=일 … 6=토, 월/연 경계", () => {
    expect(dowOfYmd("2026-11-01")).toBe(0);   // 일
    expect(dowOfYmd("2026-11-02")).toBe(1);   // 월
    expect(dowOfYmd("2026-11-07")).toBe(6);   // 토
    expect(addDaysYmd("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysYmd("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("kstTodayYmd: UTC로는 전날인 KST 자정~09시도 KST 날짜", () => {
    expect(kstTodayYmd(new Date("2026-11-01T15:10:00Z"))).toBe("2026-11-02");   // KST 월요일 00:10
    expect(kstTodayYmd(new Date("2026-11-01T14:50:00Z"))).toBe("2026-11-01");   // KST 일요일 23:50
    expect(kstTodayYmd(new Date("2026-11-02T00:00:00Z"))).toBe("2026-11-02");
  });
  it("nextYmdForDow: minDaysAhead 이후 첫 해당 요일, 모든 요일이 2~8일 안", () => {
    const now = new Date("2026-11-01T15:10:00Z");   // KST 2026-11-02(월) 00:10
    for (let d = 0; d <= 6; d++) {
      const ymd = nextYmdForDow(d, 2, now);
      expect(dowOfYmd(ymd)).toBe(d);
      const diff = (Date.parse(ymd) - Date.parse("2026-11-02")) / 86400000;
      expect(diff).toBeGreaterThanOrEqual(2);
      expect(diff).toBeLessThanOrEqual(8);
    }
  });
  it("kstIso: 월 00:10 KST는 UTC 일요일 15:10, 일 23:50 KST는 UTC 일요일 14:50", () => {
    const mon = new Date(kstIso("2026-11-02", "00:10"));
    expect(mon.toISOString()).toBe("2026-11-01T15:10:00.000Z");
    expect(mon.getUTCDay()).toBe(0);
    const sun = new Date(kstIso("2026-11-08", "23:50"));
    expect(sun.toISOString()).toBe("2026-11-08T14:50:00.000Z");
  });
});
