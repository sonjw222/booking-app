"use client";

import { useState, type ImgHTMLAttributes, type ReactNode } from "react";

// 저장소 이미지가 로드에 실패(삭제/네트워크 오류)하면 깨진 이미지 아이콘 대신 기존 디자인의 플레이스홀더(fallback)를 보여준다.
// src 가 바뀌면(다른 사진) 다시 시도한다. 이미지 자체의 크기·crop·스타일은 그대로 className 에 맡긴다.
export default function FallbackImg({ fallback, ...img }: ImgHTMLAttributes<HTMLImageElement> & { fallback: ReactNode }) {
  const src = typeof img.src === "string" ? img.src : "";
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (failedSrc !== null && failedSrc === src) return <>{fallback}</>;
  // eslint-disable-next-line @next/next/no-img-element -- Storage public URL, next/image 미사용(변환 비용 방지)
  return <img {...img} alt={img.alt ?? ""} onError={() => setFailedSrc(src)} />;
}
