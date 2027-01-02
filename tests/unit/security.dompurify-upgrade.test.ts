// @vitest-environment jsdom
//
// DOMPurify 3.4.12 -> 3.5.x 보안 업데이트 회귀 테스트.
//
// 1) golden 비교: 업데이트 "전"(3.4.12) 버전에서 같은 corpus로 생성해 커밋해 둔
//    sanitizeRichText 출력(fixtures/sanitizeGolden.dompurify-3.4.12.json)과
//    업데이트 "후" 출력이 글자 단위로 같은지 확인한다(허용 태그/속성 유지, 정상
//    콘텐츠 손실 없음, XSS 제거 결과 불변).
// 2) 불변식 검사: 출력을 다시 DOM으로 파싱해 위험 요소/속성이 하나도 없는지 확인한다
//    (golden과 무관하게 항상 성립해야 하는 보안 속성).
import { describe, it, expect } from "vitest";
import golden from "./fixtures/sanitizeGolden.dompurify-3.4.12.json";
import { SANITIZE_CORPUS } from "./fixtures/sanitizeCorpus";
import { sanitizeRichText } from "../../lib/richTextSanitizer";

const goldenMap = golden as Record<string, string>;
const ALLOWED_TAGS = new Set(["B", "I", "U", "BR", "DIV", "SPAN", "P"]);

function parse(html: string): HTMLElement {
  const root = document.createElement("div");
  root.innerHTML = html;
  return root;
}

describe("DOMPurify upgrade: golden 비교 (3.4.12 기준 출력과 동일)", () => {
  it("corpus 전체가 golden에 존재한다", () => {
    for (const c of SANITIZE_CORPUS) {
      expect(goldenMap, c.id).toHaveProperty(c.id);
    }
    expect(Object.keys(goldenMap).length).toBe(SANITIZE_CORPUS.length);
  });

  for (const c of SANITIZE_CORPUS) {
    it(`[${c.group}] ${c.id}`, () => {
      expect(sanitizeRichText(c.html)).toBe(goldenMap[c.id]);
    });
  }
});

describe("DOMPurify upgrade: 보안 불변식 (corpus 전체)", () => {
  for (const c of SANITIZE_CORPUS) {
    it(`${c.id}: 허용 태그/속성만 남고 실행 가능 요소 없음`, () => {
      const out = sanitizeRichText(c.html);
      const root = parse(out);
      for (const el of Array.from(root.querySelectorAll("*"))) {
        expect(ALLOWED_TAGS.has(el.tagName), `${c.id}: <${el.tagName}>`).toBe(true);
        for (const attr of Array.from(el.attributes)) {
          expect(attr.name, c.id).toBe("style");
          // style은 color/font-size 선언만
          for (const decl of attr.value.split(";").map((s) => s.trim()).filter(Boolean)) {
            expect(decl, c.id).toMatch(/^(color|font-size):\s/i);
            expect(decl.toLowerCase(), c.id).not.toMatch(/url\(|expression|javascript|@import/);
          }
        }
      }
      expect(out).not.toMatch(/<script|<iframe|<object|<embed|<svg|<style|<form|<meta|<base/i);
      // 출력을 다시 sanitize해도 변하지 않는다(멱등성: 재파싱 mXSS 방어)
      expect(sanitizeRichText(out)).toBe(out);
    });
  }
});

describe("DOMPurify upgrade: 정상 콘텐츠 보존", () => {
  it("서식 태그와 color/font-size 스타일을 유지한다", () => {
    const html =
      '<div><b>굵게</b><i>기울임</i><u>밑줄</u><br><p>문단</p><span style="color: #ff0000; font-size: 18px">서식</span></div>';
    expect(sanitizeRichText(html)).toBe(html);
  });
  it("한글/이모지/엔티티 텍스트를 잃지 않는다", () => {
    const out = sanitizeRichText("<p>🧘‍♀️ 요가 &amp; 필라테스 &lt;무료&gt;</p>");
    expect(out).toBe("<p>🧘‍♀️ 요가 &amp; 필라테스 &lt;무료&gt;</p>");
  });
  it("공지 본문 형태(div/br/span color)를 그대로 유지한다", () => {
    const html =
      '<div><b>[공지]</b> 휴무 안내</div><div><br></div><div>감사합니다<br>새해 <span style="color: #e11d48">복</span></div>';
    expect(sanitizeRichText(html)).toBe(html);
  });
  it("legacy <font color>는 span style로 승격하고 size는 버린다", () => {
    expect(sanitizeRichText('<font color="#ff0000" size="7">x</font>')).toBe(
      '<span style="color: #ff0000">x</span>',
    );
  });
});

describe("DOMPurify upgrade: 링크/URL 처리", () => {
  it("<a>는 허용 태그가 아니므로 href/target/rel 없이 텍스트만 남는다", () => {
    expect(
      sanitizeRichText('<a href="https://example.com" target="_blank" rel="noopener">link</a>'),
    ).toBe("link");
  });
  it("javascript:/data: URL은 어떤 형태로도 남지 않는다", () => {
    for (const h of [
      '<a href="javascript:alert(1)">x</a>',
      '<a href="jav&#x09;ascript:alert(1)">x</a>',
      '<a href="data:text/html;base64,AAAA">x</a>',
      '<img src="javascript:alert(1)">',
    ]) {
      const out = sanitizeRichText(h);
      expect(out).not.toMatch(/javascript|data:|href|src=/i);
    }
  });
  it("img는 제거된다(외부 추적 픽셀 차단)", () => {
    expect(sanitizeRichText('<img src="https://t.example/p.png">')).toBe("");
  });
  it("target/rel 속성은 어떤 태그에서도 유지되지 않는다", () => {
    expect(sanitizeRichText('<span target="_blank" rel="x">t</span>')).toBe("<span>t</span>");
  });
});
