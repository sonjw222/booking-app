import { describe, expect, it } from "vitest";
import {
  IMAGE_RESIZE_MAX_EDGE, KEEP_IF_BYTES_AT_MOST, extensionForMime, planImageResize, resizeImageForUpload, type ImageResizeDeps,
} from "../../lib/imageResize";

const meta = (o: Partial<{ width: number; height: number; size: number; type: string }> = {}) =>
  ({ width: 4032, height: 3024, size: 4_900_000, type: "image/jpeg", ...o });

describe("planImageResize", () => {
  it("큰 가로 사진은 긴 변을 상한으로 줄인다(비율 유지, JPEG)", () => {
    expect(planImageResize(meta(), 1600)).toMatchObject({ action: "resize", width: 1600, height: 1200, outputType: "image/jpeg" });
  });
  it("세로 사진(방향 반영 후 크기)도 긴 변 기준", () => {
    expect(planImageResize(meta({ width: 3024, height: 4032 }), 1600)).toMatchObject({ width: 1200, height: 1600 });
  });
  it("작은 사진은 확대/재압축하지 않는다", () => {
    expect(planImageResize(meta({ width: 800, height: 600, size: 124_000 }), 1600)).toEqual({ action: "keep", reason: "already-small" });
  });
  it("해상도는 작지만 용량이 큰 사진은 같은 크기로 재압축", () => {
    expect(planImageResize(meta({ width: 1200, height: 900, size: KEEP_IF_BYTES_AT_MOST + 1 }), 1600)).toMatchObject({ action: "resize", reason: "recompress-only", width: 1200, height: 900 });
  });
  it("투명 PNG 는 PNG 로 유지(알파 보존)", () => {
    expect(planImageResize(meta({ type: "image/png", width: 2400, height: 2400 }), 1600)).toMatchObject({ outputType: "image/png", width: 1600, height: 1600 });
  });
  it("GIF/SVG/비이미지는 원본 유지", () => {
    expect(planImageResize(meta({ type: "image/gif" }), 1600)).toEqual({ action: "keep", reason: "animated-or-vector" });
    expect(planImageResize(meta({ type: "image/svg+xml" }), 1600)).toEqual({ action: "keep", reason: "animated-or-vector" });
    expect(planImageResize(meta({ type: "application/pdf" }), 1600)).toEqual({ action: "keep", reason: "not-image" });
  });
  it("프리셋 상한: 아바타 512, 센터 대표 1600", () => {
    expect(IMAGE_RESIZE_MAX_EDGE.avatar).toBe(512);
    expect(IMAGE_RESIZE_MAX_EDGE.centerPhoto).toBe(1600);
  });
  it("확장자 매핑", () => {
    expect(extensionForMime("image/png")).toBe("png");
    expect(extensionForMime("image/jpeg")).toBe("jpg");
  });
});

describe("resizeImageForUpload", () => {
  const big = new File([new Uint8Array(2_000_000)], "photo.HEIC", { type: "image/jpeg" });
  const deps = (over: Partial<ImageResizeDeps> = {}): ImageResizeDeps => ({
    decode: async () => ({ width: 4032, height: 3024 }),
    encode: async () => new Blob([new Uint8Array(150_000)], { type: "image/jpeg" }),
    ...over,
  });

  it("플래그 OFF 면 항상 원본 그대로(기본 동작 불변)", async () => {
    const r = await resizeImageForUpload(big, "centerPhoto", deps(), false);
    expect(r.file).toBe(big);
    expect(r.plan).toEqual({ action: "keep", reason: "flag-off" });
  });
  it("플래그 ON 이면 축소 결과를 새 File 로, 확장자는 MIME 에 맞춘다", async () => {
    const r = await resizeImageForUpload(big, "centerPhoto", deps(), true);
    expect(r.file).not.toBe(big);
    expect(r.file.name).toBe("photo.jpg");
    expect(r.file.type).toBe("image/jpeg");
    expect(r.outputBytes).toBe(150_000);
  });
  it("디코드 실패(HEIC 미지원 등)면 원본 유지", async () => {
    const r = await resizeImageForUpload(big, "centerPhoto", deps({ decode: async () => { throw new Error("decode"); } }), true);
    expect(r.file).toBe(big);
  });
  it("인코드 실패 또는 결과가 더 크면 원본 유지", async () => {
    expect((await resizeImageForUpload(big, "centerPhoto", deps({ encode: async () => { throw new Error("x"); } }), true)).file).toBe(big);
    expect((await resizeImageForUpload(big, "centerPhoto", deps({ encode: async () => new Blob([new Uint8Array(3_000_000)]) }), true)).file).toBe(big);
  });
  it("GIF 는 디코드조차 시도하지 않고 원본 유지", async () => {
    const gif = new File([new Uint8Array(10)], "a.gif", { type: "image/gif" });
    let called = false;
    const r = await resizeImageForUpload(gif, "review", deps({ decode: async () => { called = true; return { width: 1, height: 1 }; } }), true);
    expect(r.file).toBe(gif); expect(called).toBe(false);
  });
});
