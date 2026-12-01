"use client";

/*
  "가장 마지막에 시작한 요청의 결과만 화면에 반영" 하기 위한 작은 가드 훅(Issue #274 Batch 3).

  예전 매니저 목록 화면(룸·리드·상품·휴무일·후기·쿠폰·주문·스태프 등)의 load():
    setLoading(true); setError(null); try { setX(await fetchX(centerId)); } catch (e) { setError(...); } finally { setLoading(false); }
  는 센터를 빠르게 바꾸면 먼저 시작한 느린 요청의 응답이 나중에 도착해 새 센터 화면을 이전 센터 데이터로 덮거나 로딩 표시를 일찍 꺼 버릴 수 있었다.
  start() 는 이전 요청을 무효화하고 "내가 아직 최신인가?" 를 돌려주는 함수를 반환한다. cancel() 은 진행 중인 모든 요청을 무효화(언마운트·의존값 변경 시 effect cleanup 에서 호출).
  가드 객체는 컴포넌트 수명 동안 같은 참조라 effect/useCallback 의존성에 넣어도 재실행을 만들지 않는다. lib/classes.ts 의 createLatestGuard 와 같은 개념(해당 모듈의 무거운 import 를 피하려고 훅 안에 둔다).
*/
import { useState } from "react";

export interface LatestRequest {
  /** 새 요청을 시작한다(이전 요청 무효화). 반환 함수는 "이 요청이 아직 최신이고 취소되지 않았는지". */
  start: () => () => boolean;
  /** 진행 중인 모든 요청을 무효화한다. */
  cancel: () => void;
}

export function useLatestRequest(): LatestRequest {
  const [guard] = useState<LatestRequest>(() => {
    let seq = 0;
    return {
      start() { const token = ++seq; return () => token === seq; },
      cancel() { seq++; },
    };
  });
  return guard;
}
