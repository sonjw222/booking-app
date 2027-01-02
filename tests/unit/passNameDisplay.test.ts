import { describe, expect, it } from "vitest";
import { mergePassNamesForDisplay, stripPassCount } from "../../lib/passNameDisplay";

// 2026-11-09 표시 정책: 횟수 표기(N회/N회권)만 합치고, 개월·기간제는 유지한다. 표시 전용(데이터·자격 불변).
describe("passNameDisplay", () => {
  it("횟수 표기를 제거한다", () => {
    for (const [i, o] of [["하타 10회권", "하타"], ["필라테스 8회", "필라테스"], ["필라테스 (8회)", "필라테스"], ["필라테스 - 4회권", "필라테스"]]) expect(stripPassCount(i)).toBe(o);
  });
  it("개월·기간제는 유지한다", () => { expect(stripPassCount("기간제 1개월")).toBe("기간제 1개월"); expect(stripPassCount("필라테스 3개월")).toBe("필라테스 3개월"); });
  it("횟수만 다른 항목은 하나로 합치고 첫 등장 순서를 유지한다(대소문자 무시)", () => {
    expect(mergePassNamesForDisplay(["하타 10회권", "기간제 1개월", "하타 5회권"])).toEqual(["하타", "기간제 1개월"]);
    expect(mergePassNamesForDisplay(["Yoga 1회", "yoga 8회"])).toEqual(["Yoga"]);
  });
  it("이름이 횟수뿐이면 원본을 유지하고 빈 값은 건너뛴다", () => { expect(stripPassCount("10회")).toBe("10회"); expect(mergePassNamesForDisplay(["", "10회"])).toEqual(["10회"]); });
});
