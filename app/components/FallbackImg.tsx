"use client";

import { useEffect, useState, type ImgHTMLAttributes, type ReactNode } from "react";
import { freshState, onImgError, onOnline, syncState, type ImgState } from "./fallbackImgState";

// 저장소 이미지가 로드에 실패(삭제/네트워크 오류)하면 깨진 이미지 아이콘 대신 기존 디자인의 플레이스홀더(fallback)를 보여준다.
// - 실패 상태는 src 에 묶인다: src 가 바뀌면 다시 시도하고, 이전 src 의 늦은 오류 이벤트는 무시한다(fallbackImgState.ts).
// - <img> 는 src/재시도 횟수로 key 를 줘서 src 변경 시 새 요소로 교체(이전 요소의 늦은 이벤트가 새 이미지에 영향 X).
// - 네트워크가 복구(online)되면 src 당 1회만 재시도한다. 다시 실패하면 fallback 유지(무한 재요청 없음).
// - src 가 비었으면 요청하지 않고 fallback. 이미지 크기·crop·스타일은 그대로 className 에 맡긴다.
export default function FallbackImg({ fallback, ...img }: ImgHTMLAttributes<HTMLImageElement> & { fallback: ReactNode }) {
  const src = typeof img.src === "string" ? img.src : "";
  const [state, setState] = useState<ImgState>(() => freshState(src));
  const cur = syncState(state, src);
  if (cur !== state) setState(cur); // 렌더 중 파생 상태 정렬(React 권장 패턴): src 가 바뀌면 이전 기록 폐기

  const waitingForOnline = cur.failed && !cur.retried;
  useEffect(() => {
    if (!waitingForOnline) return;
    const handler = () => setState((prev) => onOnline(prev, src));
    window.addEventListener("online", handler);
    return () => window.removeEventListener("online", handler);
  }, [waitingForOnline, src]);

  if (src === "" || cur.failed) return <>{fallback}</>;
  // eslint-disable-next-line @next/next/no-img-element -- Storage public URL, next/image 미사용(변환 비용 방지)
  return <img key={`${src}#${cur.nonce}`} {...img} alt={img.alt ?? ""} onError={(e) => { const evSrc = e.currentTarget.getAttribute("src"); setState((prev) => onImgError(prev, src, evSrc)); }} />;
}
