/*
  Issue #296 PR-2b (후보·승인 전 병합 금지) — 인증 세션 저장소 어댑터.
  정책 요약
  - 저장소 선택은 기존과 같다: remember-me 플래그가 "0"이면 sessionStorage, 그 외(없음·"1"·읽기 실패)는 localStorage.
  - 읽기는 선택된 저장소만 본다. 반대편 저장소에 남은 과거 세션은 자동으로 선택하지 않는다(재등장 방지).
  - 쓰기는 "반대편 저장소의 같은 키를 먼저 지우고 확인"한 뒤 선택 저장소에 쓴다. 지우지 못하면 쓰지 않고 예외(= 로그인 성공으로 처리하지 않음).
  - 삭제는 양쪽 저장소를 모두 지우고 다시 읽어 확인한다. 한쪽이라도 남으면 예외(= 로그아웃 완료로 표시하지 않음).
  - 메모리 폴백·쿠키·URL 저장 없음(Node 테스트용 메모리 저장소는 window 가 없을 때만).
  한계: 두 저장소에 걸친 쓰기/삭제는 원자적이지 않다. 위 순서(반대편 삭제 → 선택 저장소 쓰기)는 중간 실패 시에도 "세션이 두 곳에 동시에 존재"하는 상태를 만들지 않는다.
*/

export type AuthStorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const REMEMBER_ME_KEY = "sb-remember-me";

function storageError(message: string): Error {
  const e = new Error(message);
  e.name = "InvalidStateError"; // isStorageError()가 저장소 오류로 인식 → 로그인/로그아웃 핸들러가 안내문을 표시
  return e;
}

export function createAuthStorage(deps: {
  local: AuthStorageLike;
  session: AuthStorageLike;
  rememberKey?: string;
}): AuthStorageLike {
  const rememberKey = deps.rememberKey ?? REMEMBER_ME_KEY;
  const wantsSession = () => {
    try { return deps.local.getItem(rememberKey) === "0"; } catch { return false; }
  };
  const pick = () => (wantsSession() ? { own: deps.session, other: deps.local } : { own: deps.local, other: deps.session });

  return {
    getItem: (key) => pick().own.getItem(key),
    setItem: (key, value) => {
      const { own, other } = pick();
      let stale: string | null;
      try {
        other.removeItem(key);
        stale = other.getItem(key);
      } catch {
        throw storageError("auth storage: stale session cleanup failed");
      }
      if (stale !== null) throw storageError("auth storage: stale session remains");
      own.setItem(key, value);
    },
    removeItem: (key) => {
      let failed = false;
      for (const s of [deps.session, deps.local]) {
        try {
          s.removeItem(key);
          if (s.getItem(key) !== null) failed = true;
        } catch {
          failed = true;
        }
      }
      if (failed) throw storageError("auth storage: session removal incomplete");
    },
  };
}

const memoryStorage = new Map<string, string>();
const nodeStorage: AuthStorageLike = {
  getItem: (key) => memoryStorage.get(key) ?? null,
  setItem: (key, value) => { memoryStorage.set(key, value); },
  removeItem: (key) => { memoryStorage.delete(key); },
};

export function createDefaultAuthStorage(): AuthStorageLike {
  if (typeof window === "undefined") return nodeStorage;
  return createAuthStorage({ local: window.localStorage, session: window.sessionStorage });
}
