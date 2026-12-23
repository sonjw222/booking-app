import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// FallbackImg 는 jsdom/testing-library 가 없는 이 저장소의 node 환경에서 렌더하지 않고, 계약(소스)만 고정한다.
// 실제 로드 실패 동작은 docs/qa/performance-patch-20261223/experiments/images.perf.ts 의 브라우저 측정으로 확인한다.
const src = readFileSync("app/components/FallbackImg.tsx", "utf8");

describe("FallbackImg 계약", () => {
  it("onError 시 같은 src 에 대해서만 fallback 으로 바꾼다(다른 사진이면 다시 시도)", () => {
    expect(src).toContain("onError={() => setFailedSrc(src)}");
    expect(src).toContain("failedSrc === src");
  });
  it("alt 기본값은 빈 문자열(장식 이미지) 이고 className 등 나머지 속성은 그대로 전달한다", () => {
    expect(src).toContain('alt={img.alt ?? ""}');
    expect(src).toContain("{...img}");
  });
});
