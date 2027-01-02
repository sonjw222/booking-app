// FallbackImg 의 실패 상태 전이(순수 함수). 컴포넌트에서 분리해 node 환경 vitest 로 검증한다.
// 규칙:
//  - 상태는 항상 "특정 src" 에 묶인다. src 가 바뀌면 이전 src 의 실패/재시도 기록은 버리고 새로 시작한다(A→B→A 도 새로 시도).
//  - 오류 이벤트는 "그 이벤트를 낸 src" 가 현재 src 와 같을 때만 반영한다(늦게 도착한 이전 src 의 오류가 새 이미지를 실패로 만들지 않는다).
//  - 자동 재시도는 src 당 최대 1회(네트워크 복구 시점). 다시 실패하면 그 src 는 더 이상 요청하지 않는다(무한 재요청·fallback 반복 금지).
export type ImgState = { src: string; failed: boolean; retried: boolean; nonce: number };

export const freshState = (src: string): ImgState => ({ src, failed: false, retried: false, nonce: 0 });

/** 렌더 시점의 src 에 맞는 상태로 정렬한다(다른 src 의 상태는 폐기). */
export const syncState = (state: ImgState, src: string): ImgState => (state.src === src ? state : freshState(src));

/** 이미지 오류 이벤트. eventSrc 는 오류를 낸 <img> 의 src 속성. */
export const onImgError = (state: ImgState, currentSrc: string, eventSrc: string | null): ImgState => {
  const cur = syncState(state, currentSrc);
  if (eventSrc !== null && eventSrc !== currentSrc) return cur; // 이전 src 의 지연된 오류 → 무시
  return cur.failed ? cur : { ...cur, failed: true };
};

/** 브라우저 online 이벤트: 실패 상태이고 아직 재시도하지 않은 src 만 1회 재시도. */
export const onOnline = (state: ImgState, currentSrc: string): ImgState => {
  const cur = syncState(state, currentSrc);
  if (!cur.failed || cur.retried) return cur;
  return { ...cur, failed: false, retried: true, nonce: cur.nonce + 1 };
};
