// @vitest-environment jsdom
// G-3: dompurify 지연 로딩 래퍼의 보안 불변식 검증.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { sanitizeRichText as syncSanitize } from "../../lib/richTextSanitizer";
import golden from "./fixtures/sanitizeGolden.dompurify-3.4.12.json";
import { SANITIZE_CORPUS } from "./fixtures/sanitizeCorpus";

const EVIL = '<p>hi</p><img src=x onerror="alert(1)"><script>alert(2)</script><a href="javascript:alert(3)">x</a>';

describe("lib/security.ts 구조", () => {
  it("dompurify / 동기 구현을 정적으로 import하지 않는다(동적 import만)", () => {
    const src = readFileSync(resolve(__dirname, "../../lib/security.ts"), "utf8");
    expect(src).not.toMatch(/^\s*import[^(\n]*from\s+["']dompurify["']/m);
    expect(src).not.toMatch(/^\s*import[^(\n]*from\s+["']\.\/richTextSanitizer["']/m);
    expect(src).toMatch(/import\(\s*["']\.\/richTextSanitizer["']\s*\)/);
  });
  it("앱 코드(app/, lib/)는 동기 구현을 직접 import하지 않는다", async () => {
    const { execSync } = await import("node:child_process");
    const out = execSync(
      "grep -rln \"richTextSanitizer\\|from \\\"dompurify\\\"\" app lib || true",
      { cwd: resolve(__dirname, "../.."), encoding: "utf8" }
    ).split("\n").filter(Boolean).sort();
    expect(out).toEqual(["lib/richTextSanitizer.ts", "lib/security.ts"]);
  });
});

describe("sanitizeRichTextAsync 동등성/캐싱", () => {
  it("corpus 전체에서 동기 구현과 출력이 동일하다", async () => {
    const { sanitizeRichTextAsync } = await import("../../lib/security");
    for (const c of SANITIZE_CORPUS) {
      const out = await sanitizeRichTextAsync(c.html);
      expect(out).toBe(syncSanitize(c.html));
      expect(out).toBe((golden as Record<string, string>)[c.id]); // 3.4.12 golden과도 동일
    }
  });
  it("반복 호출은 같은 로드 Promise를 재사용한다", async () => {
    const { loadRichTextSanitizer } = await import("../../lib/security");
    expect(loadRichTextSanitizer()).toBe(loadRichTextSanitizer());
  });
  it("빈 문자열은 로드 없이 빈 문자열", async () => {
    const { sanitizeRichTextAsync, sanitizeRichTextForDisplay } = await import("../../lib/security");
    expect(await sanitizeRichTextAsync("")).toBe("");
    expect(await sanitizeRichTextForDisplay("")).toBe("");
  });
});

describe("동적 import 실패 시 안전한 fallback", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.doMock("../../lib/richTextSanitizer", () => {
      throw new Error("chunk load failed");
    });
  });

  it("저장 경로는 reject한다(미정화 HTML 반환/저장 없음)", async () => {
    const { sanitizeRichTextAsync } = await import("../../lib/security");
    await expect(sanitizeRichTextAsync(EVIL)).rejects.toThrow();
  });

  it("표시 경로는 원본 HTML을 노출하지 않고 이스케이프된 텍스트를 반환한다", async () => {
    const { sanitizeRichTextForDisplay } = await import("../../lib/security");
    const out = await sanitizeRichTextForDisplay(EVIL);
    expect(out).not.toMatch(/<[a-z!\/]/i);
    expect(out).not.toContain("onerror=\"");
    const host = document.createElement("div");
    host.innerHTML = out;
    expect(host.querySelector("script,img,a")).toBeNull();
  });

  it("이스케이프된 fallback은 태그 문자를 전부 엔티티로 바꾼다", async () => {
    const { toEscapedPlainText } = await import("../../lib/security");
    expect(toEscapedPlainText('<b>a</b> "q" & \'s\' <3')).toBe("a &quot;q&quot; &amp; &#39;s&#39; &lt;3");
  });

  it("실패 후에는 캐시가 비워져 재시도가 가능하다", async () => {
    const { loadRichTextSanitizer } = await import("../../lib/security");
    const p1 = loadRichTextSanitizer();
    await expect(p1).rejects.toThrow();
    const p2 = loadRichTextSanitizer();
    expect(p2).not.toBe(p1);
    await expect(p2).rejects.toThrow();
  });
});
