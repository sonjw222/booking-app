/*
  업로드 전 클라이언트 이미지 축소 유틸 — **후보 코드(기본 비활성, 어디에도 연결되지 않음)**.
  설계/근거: docs/qa/fix-sprint-20261228/IMAGE_DELIVERY.md

  - 기능 플래그 NEXT_PUBLIC_IMAGE_UPLOAD_RESIZE === "true" 일 때만 resizeImageForUpload 가 동작한다(기본 OFF).
    플래그가 꺼져 있거나 어떤 단계든 실패하면 **원본 File 을 그대로 반환**한다(업로드 동작 불변).
  - 기존 Storage 객체는 건드리지 않는다. 신규 업로드에만 쓰는 설계다.
  - 판단 로직(planImageResize)은 순수 함수라 노드 환경에서 단위 테스트한다. 실제 디코드/인코드는 브라우저 API 의존이라
    deps 로 주입한다(테스트는 가짜 구현). 실기기(iOS WKWebView/Android WebView) 검증 전에는 켜지 않는다.
*/

export type ImageResizePreset = "avatar" | "review" | "announcement" | "inquiry" | "centerPhoto" | "centerIntro" | "alimtalk";

// 용도별 긴 변 상한(px). 갤러리처럼 고화질이 필요한 화면은 프리셋을 만들지 않는다(= 원본 업로드 유지).
export const IMAGE_RESIZE_MAX_EDGE: Record<ImageResizePreset, number> = {
  avatar: 512, review: 1280, announcement: 1280, inquiry: 1280, centerPhoto: 1600, centerIntro: 1600, alimtalk: 1280,
};

/** 이미 충분히 작으면(바이트) 재인코딩하지 않는다 — 화질 손실 대비 이득이 없음. */
export const KEEP_IF_BYTES_AT_MOST = 300 * 1024;
export const JPEG_QUALITY = 0.82;
/** 서버(avatars/alimtalk-images) 상한과 같은 값. 초과 시 축소 결과가 이 값 이하일 때만 업로드. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export type ResizeReason =
  | "flag-off" | "not-image" | "animated-or-vector" | "already-small" | "heic-needs-decode"
  | "resize" | "recompress-only";

export type ResizePlan =
  | { action: "keep"; reason: ResizeReason }
  | { action: "resize"; reason: "resize" | "recompress-only"; width: number; height: number; outputType: "image/jpeg" | "image/png"; quality: number };

export interface ImageMeta { width: number; height: number; size: number; type: string }

export function isImageResizeEnabled(): boolean {
  return process.env.NEXT_PUBLIC_IMAGE_UPLOAD_RESIZE === "true";
}

/** 방향(EXIF)이 이미 반영된 width/height 를 입력으로 받는다(디코드 단계에서 imageOrientation: "from-image"). */
export function planImageResize(meta: ImageMeta, maxEdge: number): ResizePlan {
  const type = meta.type.toLowerCase();
  if (!type.startsWith("image/")) return { action: "keep", reason: "not-image" };
  // GIF(애니메이션)·SVG(벡터)는 캔버스를 거치면 1프레임/래스터가 되므로 원본 유지.
  if (type === "image/gif" || type === "image/svg+xml") return { action: "keep", reason: "animated-or-vector" };
  const longEdge = Math.max(meta.width, meta.height);
  if (longEdge <= maxEdge && meta.size <= KEEP_IF_BYTES_AT_MOST) return { action: "keep", reason: "already-small" };
  const scale = longEdge > maxEdge ? maxEdge / longEdge : 1; // 확대 금지
  const width = Math.max(1, Math.round(meta.width * scale));
  const height = Math.max(1, Math.round(meta.height * scale));
  // PNG 는 투명도를 보존하기 위해 PNG 로 유지(JPEG 는 알파를 잃음). 그 외(JPEG/WebP/HEIC 디코드 결과)는 JPEG.
  const outputType = type === "image/png" ? "image/png" : "image/jpeg";
  return { action: "resize", reason: scale < 1 ? "resize" : "recompress-only", width, height, outputType, quality: JPEG_QUALITY };
}

export function extensionForMime(mime: string): string {
  return mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
}

export interface ImageResizeDeps {
  /** 방향 반영된 크기를 돌려준다. 디코드 불가(HEIC 미지원 브라우저 등)면 throw. */
  decode(file: File): Promise<{ width: number; height: number }>;
  /** 계획에 따라 인코딩한 Blob. */
  encode(file: File, plan: Extract<ResizePlan, { action: "resize" }>): Promise<Blob>;
}

export interface ImageResizeResult { file: File; plan: ResizePlan; originalBytes: number; outputBytes: number }

/**
 * 업로드 직전에 호출하는 진입점(현재 미연결). 어떤 실패에서도 원본 file 을 반환한다.
 * 결과가 원본보다 크거나 MAX_UPLOAD_BYTES 를 넘으면 원본을 유지한다(10MB 초과 원본은 서버가 거절 — 별도 안내 필요).
 */
export async function resizeImageForUpload(
  file: File, preset: ImageResizePreset, deps: ImageResizeDeps, enabled: boolean = isImageResizeEnabled(),
): Promise<ImageResizeResult> {
  const keep = (reason: ResizeReason): ImageResizeResult => ({ file, plan: { action: "keep", reason }, originalBytes: file.size, outputBytes: file.size });
  if (!enabled) return keep("flag-off");
  const type = file.type.toLowerCase();
  if (!type.startsWith("image/")) return keep("not-image");
  if (type === "image/gif" || type === "image/svg+xml") return keep("animated-or-vector");
  let dims: { width: number; height: number };
  try { dims = await deps.decode(file); } catch { return keep("heic-needs-decode"); }
  const plan = planImageResize({ ...dims, size: file.size, type }, IMAGE_RESIZE_MAX_EDGE[preset]);
  if (plan.action === "keep") return { file, plan, originalBytes: file.size, outputBytes: file.size };
  try {
    const blob = await deps.encode(file, plan);
    if (blob.size === 0 || blob.size >= file.size || blob.size > MAX_UPLOAD_BYTES) return keep("already-small");
    const base = file.name.replace(/\.[^.]+$/, "") || "image";
    const out = new File([blob], `${base}.${extensionForMime(plan.outputType)}`, { type: plan.outputType, lastModified: file.lastModified });
    return { file: out, plan, originalBytes: file.size, outputBytes: out.size };
  } catch { return keep("heic-needs-decode"); }
}

/** 브라우저용 기본 구현(후보). Safari 는 createImageBitmap 옵션 지원 차이가 있어 실기기 검증 필요. */
export const browserImageResizeDeps: ImageResizeDeps = {
  async decode(file) {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const dims = { width: bmp.width, height: bmp.height };
    bmp.close();
    return dims;
  },
  async encode(file, plan) {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    try {
      const canvas = document.createElement("canvas");
      canvas.width = plan.width; canvas.height = plan.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas unavailable");
      if (plan.outputType === "image/jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, plan.width, plan.height); } // 투명 → 흰 배경
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bmp, 0, 0, plan.width, plan.height);
      return await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), plan.outputType, plan.quality));
    } finally { bmp.close(); }
  },
};
