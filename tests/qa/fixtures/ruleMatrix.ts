/*
  예약조건(membership_schedule_rules) QA — 순수 helper(네트워크 없음, 단위 테스트 대상) + 시간표/수강권 정의.
  제품 원칙(스펙 §2): 예약조건이 있는 수강권 = whitelist. 규칙 한 줄은 (요일 null|일치) AND (시간 null|일치) AND (수업명 null|정확히 일치)이고,
  규칙들 사이는 OR. 규칙이 0개면 자유이용(제한 없음). 구매 시 고른 bound 요일/시간은 규칙과 AND로 추가 강제된다.
  이 oracle은 "원칙"을 표현하며 서버 구현을 복사한 것이 아니다 — 서버가 다르게 동작하면 그것이 finding이다.
  모든 날짜/요일은 Asia/Seoul 기준(DB도 같은 기준)이며 DB day_of_week는 0=일 … 6=토.
*/
export type RuleSpec = { dow: number | null; time: string | null; title: string | null };
export type Bound = { dow: number | null; time: string | null };
export type ClassFacts = { dow: number; time: string; title: string };

export function principleAllows(rules: RuleSpec[], bound: Bound, cls: ClassFacts): boolean {
  if (bound.dow !== null && bound.dow !== cls.dow) return false;
  if (bound.time !== null && bound.time !== cls.time) return false;
  if (rules.length === 0) return true;
  return rules.some((r) => (r.dow === null || r.dow === cls.dow) && (r.time === null || r.time === cls.time) && (r.title === null || r.title === cls.title));
}

export function kstTodayYmd(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
export function addDaysYmd(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
export function dowOfYmd(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
/** KST 오늘 기준 minDaysAhead일 이후(포함) 첫 번째 해당 요일의 날짜. */
export function nextYmdForDow(dow: number, minDaysAhead: number, now: Date = new Date()): string {
  const base = addDaysYmd(kstTodayYmd(now), minDaysAhead);
  const diff = (dow - dowOfYmd(base) + 7) % 7;
  return addDaysYmd(base, diff);
}
export function kstIso(ymd: string, hhmm: string): string { return `${ymd}T${hhmm}:00+09:00`; }

export type ClassSpec = { key: string; dow: number; time: string; name: string; weeksAhead?: number };
const C = (key: string, dow: number, time: string, name: string, weeksAhead = 0): ClassSpec => ({ key, dow, time, name, weeksAhead });
// 스펙 §4 시간표(월=1 … 일=0)
export const SCHEDULE: ClassSpec[] = [
  C("mon0900기초", 1, "09:00", "기초반"), C("mon1000기초", 1, "10:00", "기초반"), C("mon1900정규", 1, "19:00", "정규반"), C("mon1900고급", 1, "19:00", "고급반"), C("mon2000정규", 1, "20:00", "정규반"),
  C("tue0900기초", 2, "09:00", "기초반"), C("tue1900정규", 2, "19:00", "정규반"), C("tue2000고급", 2, "20:00", "고급반"),
  C("wed0700새벽", 3, "07:00", "새벽반"), C("wed1900정규", 3, "19:00", "정규반"), C("wed2030정규", 3, "20:30", "정규반"),
  C("thu1900정규", 4, "19:00", "정규반"),
  C("fri1940개인", 5, "19:40", "개인안무반"), C("fri1940정규", 5, "19:40", "정규반"),
  C("sat1000정규", 6, "10:00", "정규반"), C("sat1630정규", 6, "16:30", "정규반"),
  C("sun0710정규", 0, "07:10", "정규반"), C("sun1130정규", 0, "11:30", "정규반"), C("sun1930정규", 0, "19:30", "정규반"),
  // 추가: 별도 날짜의 동일(요일/시간/제목) 수업(주간 반복 규칙은 이것도 허용해야 한다), KST 자정 경계
  C("mon1900정규+1w", 1, "19:00", "정규반", 1),
  C("mon0010경계", 1, "00:10", "경계반"), C("sun2350경계", 0, "23:50", "경계반"),
];

export type ProductSpec = {
  key: string; label: string; rules: RuleSpec[];
  passType?: "count" | "period"; unlimited?: boolean;
  weekdaySelectable?: boolean; timeSelectable?: boolean; countSelectable?: boolean;
  bound?: Bound;   // 구매/지급 시 고른 값(해당 membership에 저장)
};
const R = (dow: number | null, time: string | null, name: string | null): RuleSpec => ({ dow, time, title: name });
export const PRODUCTS: ProductSpec[] = [
  { key: "P0", label: "자유이용(규칙 0개)", rules: [] },
  { key: "P1", label: "단일 정확 조건", rules: [R(1, "19:00", "정규반")] },
  { key: "P2", label: "같은 요일 여러 시간", rules: [R(1, "09:00", "기초반"), R(1, "19:00", "정규반"), R(1, "20:00", "정규반")] },
  { key: "P3", label: "여러 요일", rules: [R(1, "19:00", "정규반"), R(3, "20:30", "정규반"), R(5, "19:40", "개인안무반")] },
  { key: "P4", label: "같은 시간 다른 수업명", rules: [R(5, "19:40", "개인안무반")] },
  { key: "P5", label: "같은 수업명 다른 시간", rules: [R(1, "19:00", "정규반")] },
  { key: "P6", label: "같은 시간/수업 다른 요일", rules: [R(1, "19:00", "정규반")] },
  { key: "P7", label: "요일 지정 + 모든 시간/수업", rules: [R(1, null, null)] },
  { key: "P8", label: "모든 요일 + 특정 시간", rules: [R(null, "19:00", null)] },
  { key: "P9", label: "특정 요일/시간 + 모든 수업", rules: [R(5, "19:40", null)] },
  { key: "P10", label: "모든 요일/시간 + 특정 수업명", rules: [R(null, null, "정규반")] },
  { key: "P11", label: "broad + exact 혼합", rules: [R(null, null, "기초반"), R(3, "19:00", "정규반")] },
  { key: "P15", label: "기간권(remaining null)", rules: [R(1, "19:00", "정규반"), R(2, "19:00", "정규반")], passType: "period" },
  { key: "P16", label: "unlimited(만료 없음)", rules: [R(1, "19:00", "정규반")], passType: "period", unlimited: true },
  { key: "P12", label: "요일 선택형(월 선택)", rules: [R(1, "19:00", "정규반"), R(1, "20:00", "정규반"), R(3, "19:00", "정규반")], weekdaySelectable: true, bound: { dow: 1, time: null } },
  { key: "P13", label: "요일+시간 선택형(월 20:00)", rules: [R(1, "19:00", "정규반"), R(1, "20:00", "정규반"), R(3, "19:00", "정규반")], weekdaySelectable: true, timeSelectable: true, bound: { dow: 1, time: "20:00" } },
  { key: "P14", label: "횟수 선택형 + 조건", rules: [R(1, "19:00", "정규반")], countSelectable: true },
];
export const productSpec = (key: string): ProductSpec => PRODUCTS.find((p) => p.key === key)!;

export const DAY_KO = ["일", "월", "화", "수", "목", "금", "토"];
export type Mismatch = { product: string; cls: string; check: string; expected: unknown; actual: unknown };
