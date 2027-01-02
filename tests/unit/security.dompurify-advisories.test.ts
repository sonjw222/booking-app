// @vitest-environment jsdom
//
// DOMPurify 공식 권고(GHSA, 2026-04 ~ 2026-12) 유형별 회귀 테스트.
// golden(3.4.12 출력과 동일)만으로는 "보안 수정이 실제로 적용됐다"를 증명하지 못하므로,
// 권고가 다루는 공격 유형을 앱의 실제 설정(sanitizeRichText: b/i/u/br/div/span/p + style 만 허용)에 직접 넣어
// 출력이 항상 (1) 허용 태그만, (2) style 외 속성 없음, (3) 위험 URL/핸들러 없음, (4) 재파싱해도 변하지 않음(mXSS 불변)임을 확인한다.
// 주의: 앱은 SAFE_FOR_TEMPLATES / IN_PLACE / WHOLE_DOCUMENT / FORCE_BODY 를 쓰지 않으므로 그 옵션 전용 우회는 도달 불가 경로다(DEPENDENCY_ADVISORIES.md).
// 이 테스트는 그 도달 불가 판단에 기대지 않고 "허용 목록 밖은 어떤 경로로도 출력에 남지 않는다"를 페이로드로 검증한다.
import { describe, it, expect } from "vitest";
import { sanitizeRichText } from "../../lib/security";

const ALLOWED = new Set(["B", "I", "U", "BR", "DIV", "SPAN", "P"]);

function assertSafe(out: string, label: string) {
  const root = document.createElement("div");
  root.innerHTML = out;
  for (const el of Array.from(root.querySelectorAll("*"))) {
    expect(ALLOWED.has(el.tagName), `${label}: 허용 밖 태그 ${el.tagName}`).toBe(true);
    for (const a of Array.from(el.attributes)) {
      expect(a.name, `${label}: 허용 밖 속성`).toBe("style");
      expect(a.value, `${label}: 위험 style`).not.toMatch(/url\(|expression|javascript:|-moz-binding|behavior/i);
    }
  }
  expect(out.toLowerCase(), label).not.toMatch(/javascript:|vbscript:|data:text\/html|\bon[a-z]+\s*=|srcdoc|<script|<iframe|<object|<embed|<svg|<math|<form|<style|<link|<meta|<base/);
  // mXSS 불변: 출력을 DOM 에 넣었다가 다시 직렬화해도 같아야 한다(재파싱으로 새 요소가 생기면 안 됨).
  expect(root.innerHTML, `${label}: 재직렬화 불일치`).toBe(out);
  // 같은 입력을 한 번 더 정화해도 변하지 않는다(멱등).
  expect(sanitizeRichText(out), `${label}: 멱등 아님`).toBe(out);
}

const PAYLOADS: Record<string, string> = {
  // 권고 유형별(요지만 재현, 권고 원문 PoC 를 그대로 복사하지 않음)
  "mXSS: form/math/mglyph/style 네임스페이스 혼동": "<form><math><mtext></form><form><mglyph><style></math><img src onerror=alert(1)>",
  "mXSS: svg>p>style 속성 내 종료 태그": '<svg></p><style><a id="</style><img src=1 onerror=alert(1)>">',
  "mXSS: noscript 속성 내 종료 태그": '<noscript><p title="</noscript><img src=x onerror=alert(1)>">',
  "SAFE_FOR_TEMPLATES 유형: 중첩 form 로 표현식 재조립(GHSA-hrxw 유형)": "<form><form>{<b>{constructor.constructor('alert(1)')()}</b>}</form></form>{{7*7}}",
  "SAFE_FOR_TEMPLATES 유형: textarea/title 안의 style + 엔티티": "<textarea><style>&#123;&#123;1+1&#125;&#125;</style></textarea><title><style>&lbrace;&lbrace;x&rbrace;&rbrace;</style></title>",
  "SAFE_FOR_TEMPLATES 유형: NUL 로 마커 분리": "{\u0000{alert(1)}\u0000}",
  "SAFE_FOR_TEMPLATES 유형: 조기 종료 주석": "{<!-- -->{a}<!--->}",
  "selectedcontent 유형": "<select><button><selectedcontent></selectedcontent></button><option><img src=x onerror=alert(1)></option></select>",
  "테이블 텍스트 조각 결합 유형": "<table><tr><td>{{</td><td>constructor</td><td>}}</td></tr></table>",
  "head/body 구조 유형(WHOLE_DOCUMENT/FORCE_BODY)": "<html><head><script>alert(1)</script></head><body onload=alert(1)>본문<img src=x onerror=alert(1)></body></html>",
  "DOM clobbering: name/id": '<form name="attributes"><input name="nodeName"></form><img name="body" id="currentScript">',
  "URL 난독화: 탭/개행 삽입": '<a href="jav&#x09;ascript:alert(1)">x</a><a href="java\nscript:alert(1)">y</a>',
  "URL: data:text/html": '<a href="data:text/html,<script>alert(1)</script>">x</a><iframe srcdoc="<script>alert(1)</script>"></iframe>',
  "이벤트 핸들러 대소문자/중복 속성": '<p ONCLICK=alert(1) onClick="x" style="color:red" style="background:url(javascript:alert(1))">t</p>',
  "style 속성 공격": '<span style="color:red;background:url(//evil.example/x);-moz-binding:url(x);width:expression(alert(1))">s</span>',
  "속성 값 대소문자 보존 중복(3.5.3 수정 유형)": '<span STYLE="color:red" style="color:#00f">k</span>',
  "매우 많은 자식(성능 유형)": "<div>" + "<b></b>".repeat(5000) + "</div>",
  "중첩 깊이": "<div>".repeat(200) + "x" + "</div>".repeat(200),
  "font 변환 경로": '<font color="red" size="7" onclick="alert(1)">a</font><font color="url(javascript:alert(1))">b</font>',
};

describe("DOMPurify 권고 유형 회귀 (앱 설정 기준)", () => {
  for (const [label, html] of Object.entries(PAYLOADS)) {
    it(label, () => { assertSafe(sanitizeRichText(html), label); });
  }

  it("Object.prototype 오염 상태에서도 허용 목록이 넓어지지 않는다(3.5.3 수정 유형 — 3.5.2 에서의 실제 동작 확인)", () => {
    const proto = Object.prototype as unknown as Record<string, unknown>;
    const had = ["img", "script", "onerror", "onclick", "src", "href"].map((k) => [k, Object.prototype.hasOwnProperty.call(proto, k)] as const);
    try {
      for (const k of ["img", "script", "onerror", "onclick", "src", "href"]) proto[k] = true;
      const out = sanitizeRichText('<img src="x" onerror="alert(1)"><a href="https://a.example" onclick="x">a</a><b>ok</b>');
      assertSafe(out, "prototype-pollution");
      expect(out).toContain("<b>ok</b>");
    } finally {
      for (const [k, own] of had) if (!own) delete proto[k];
    }
  });

  it("음성 대조: 정화되지 않은 위험 마크업은 assertSafe 가 실제로 실패시킨다(테스트가 항상 통과하는 빈 검사가 아님)", () => {
    expect(() => assertSafe('<img src=x onerror="alert(1)">', "control")).toThrow();
    expect(() => assertSafe('<a href="javascript:alert(1)">x</a>', "control")).toThrow();
    expect(() => assertSafe("<b>a</b><script>1</script>", "control")).toThrow();
  });

  it("정상 콘텐츠는 손실되지 않는다(허용 태그·색·크기)", () => {
    expect(sanitizeRichText('<p><b>굵게</b> <i>기울임</i> <u>밑줄</u><br><span style="color: #ff0000; font-size: 16px">색</span></p>'))
      .toBe('<p><b>굵게</b> <i>기울임</i> <u>밑줄</u><br><span style="color: #ff0000; font-size: 16px">색</span></p>');
    expect(sanitizeRichText("<div>안녕하세요 😀 한글 &amp; 특수문자 &lt;tag&gt;</div>")).toBe("<div>안녕하세요 😀 한글 &amp; 특수문자 &lt;tag&gt;</div>");
  });
});
