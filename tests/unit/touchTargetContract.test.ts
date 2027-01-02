/*
  터치 영역 44px 계약(G-4, 2026-12-28) — app/globals.css 끝의 "터치 영역 보강" 블록 정적 검증.
  · 시각 크기는 그대로 두고 ::after 로만 hit area 를 넓힌다 → 각 요소의 (현재 시각 크기 + ::after inset 확장) 이 44px 이상이어야 한다.
  · ::after 는 투명(배경/테두리 없음)이어야 하며, 요소 자체의 width/height/padding/margin 을 이 블록이 바꾸면 안 된다.
  · 실제 렌더 hit 측정(elementFromPoint)은 docs/qa/fix-sprint-20261228/experiments/touch.perf.ts 가 담당한다(목 서버 필요, CI 제외).
*/
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.resolve(__dirname, "../../app/globals.css"), "utf8");
const start = css.indexOf("터치 영역 보강 (G-4");
const block = css.slice(start, css.indexOf("시트 상품 카드(2026-11-09)", start));

// [selector, 시각 padding-box 가로(px), 세로(px)] — 측정값(390x844 목 환경). 이미 44 이상인 축은 null.
const CASES: [string, number | null, number | null][] = [
  [".segmented-tabs button::after", null, 40],
  [".center-tab::after", null, 40],
  [".reservation-top-tabs a::after", 40, null],
  [".mypage-cal-head button::after", 30, 30],
  [".cal-nav-btn::after", 38, null],
  [".switch::after", null, 26],
  [".profile-edit::after", null, 16],
  [".noti-head a::after", 31, 40],
  [".cal-export-btn:not(.side)::after", null, 26],
];

describe("터치 영역 보강 블록", () => {
  it("블록이 존재하고 시각 속성(크기/여백/배경)을 바꾸지 않는다", () => {
    expect(block.length).toBeGreaterThan(100);
    const decls = block.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(decls).not.toMatch(/\b(width|height|padding|margin|background|border)\s*:/);
    expect(decls).not.toMatch(/!important/);
  });
  it.each(CASES)("%s 는 확장 후 44px 이상이다", (sel, w, h) => {
    const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = new RegExp(`${esc}\\s*\\{\\s*inset:\\s*([^;]+);`).exec(block);
    expect(m, `${sel} inset 규칙`).not.toBeNull();
    const v = m![1].trim().split(/\s+/).map((t) => Math.abs(parseFloat(t)));
    const [t, r, b, l] = v.length === 1 ? [v[0], v[0], v[0], v[0]] : v.length === 2 ? [v[0], v[1], v[0], v[1]] : v.length === 3 ? [v[0], v[1], v[2], v[1]] : v;
    if (w !== null) expect(w + l + r).toBeGreaterThanOrEqual(44);
    if (h !== null) expect(h + t + b).toBeGreaterThanOrEqual(44);
  });
  it("::after 는 absolute + 빈 content 이고 요소는 position:relative 이다", () => {
    expect(block).toMatch(/content: ""; position: absolute;/);
    expect(block).toMatch(/\.switch,[\s\S]*?\{ position: relative; \}/);
  });
});
