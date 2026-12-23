/*
  Issue #296 PR-2b (후보·승인 전 병합 금지) — 인증 세션 저장소 어댑터.
  정책 요약
  - 저장소 선택은 기존과 같다: remember-me 플래그가 "0"이면 sessionStorage, 그 외(값 없음·"1")는 localStorage(기존 정책).
  - remember-me 플래그를 읽지 못하면(unknown) 영속 저장소를 임의로 고르지 않는다 — 읽기 null, 쓰기 예외.
  - 쓰기 후 같은 값이 실제로 읽히는지 확인한다(조용한 쓰기 무시 → 예외·정리).
  - 읽기는 선택된 저장소만 본다. 반대편 저장소에 남은 과거 세션은 자동으로 선택하지 않는다(재등장 방지).
  - 쓰기는 "반대편 저장소의 같은 키를 먼저 지우고 확인"한 뒤 선택 저장소에 쓴다. 지우지 못하면 쓰지 않고 예외(= 로그인 성공으로 처리하지 않음).
  - 삭제는 양쪽 저장소를 모두 지우고 다시 읽어 확인한다. 한쪽이라도 남으면 예외(= 로그아웃 완료로 표시하지 않음).
  - 메모리 폴백·쿠키·URL 저장 없음(Node 테스트용 메모리 저장소는 window 가 없을 때만).
  한계: 두 저장소에 걸친 쓰기/삭제는 원자적이지 않다. 위 순서(반대편 삭제 → 선택 저장소 쓰기)는 중간 실패 시에도 "세션이 두 곳에 동시에 존재"하는 상태를 만들지 않는다.
*/

export type AuthStorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type ScannableStorage = (AuthStorageLike & { length?: number; key?: (i: number) => string | null }) | undefined;

export const REMEMBER_ME_KEY = "sb-remember-me";

function storageError(message: string): Error {
  const e = new Error(message);
  e.name = "InvalidStateError"; // isStorageError()가 저장소 오류로 인식 → 로그인/로그아웃 핸들러가 안내문을 표시
  return e;
}

// remember-me 플래그 해석: "0" → 세션 저장소, 값 없음/"1"/그 외 → 영속 저장소(기존 정책 유지, 기존 사용자·E2E storageState 호환),
// 읽기 실패 → 알 수 없음(unknown). 알 수 없을 때는 영속 저장소를 임의로 고르지 않는다: 읽기는 null, 쓰기는 예외(fail-closed).
type Choice = "session" | "persistent" | "unknown";

export function createAuthStorage(deps: {
  local: AuthStorageLike;
  session: AuthStorageLike;
  rememberKey?: string;
}): AuthStorageLike {
  const rememberKey = deps.rememberKey ?? REMEMBER_ME_KEY;
  const choose = (): Choice => {
    try { return deps.local.getItem(rememberKey) === "0" ? "session" : "persistent"; } catch { return "unknown"; }
  };
  const verifyRemoved = (s: AuthStorageLike, key: string): boolean => {
    try { s.removeItem(key); return s.getItem(key) === null; } catch { return false; }
  };

  return {
    getItem: (key) => {
      const c = choose();
      if (c === "unknown") return null;                       // 어느 저장소가 맞는지 모르면 세션을 읽지 않는다(로그인 안 됨으로 처리)
      return (c === "session" ? deps.session : deps.local).getItem(key);
    },
    setItem: (key, value) => {
      const c = choose();
      if (c === "unknown") throw storageError("auth storage: remember-me preference unreadable");
      const own = c === "session" ? deps.session : deps.local;
      const other = c === "session" ? deps.local : deps.session;
      if (!verifyRemoved(other, key)) throw storageError("auth storage: stale session cleanup failed");   // 예외·조용한 삭제 무시 모두 포함
      own.setItem(key, value);
      let stored: string | null = null;
      try { stored = own.getItem(key); } catch { /* 아래에서 실패 처리 */ }
      if (stored !== value) {                                  // 조용한 쓰기 무시(또는 다른 값)도 실패로 처리하고 흔적을 지운다
        verifyRemoved(own, key);
        throw storageError("auth storage: session write not persisted");
      }
    },
    removeItem: (key) => {
      let failed = false;
      for (const s of [deps.session, deps.local]) if (!verifyRemoved(s, key)) failed = true;
      if (failed) throw storageError("auth storage: session removal incomplete");
    },
  };
}

// 어느 저장소에든 Supabase 세션 키(sb-*-auth-token)가 남아 있는지 — 로그아웃 완료 판정용.
// getSession() 은 "선택된" 저장소만 보므로, 반대편에 남은 세션이나 삭제 불완전 상태를 놓치지 않으려고 양쪽 키를 직접 확인한다. 값은 읽지 않는다.
export function hasPersistedAuthSessionKey(stores?: { local: ScannableStorage; session: ScannableStorage }): boolean {
  let pair: { local: ScannableStorage; session: ScannableStorage } | null;
  try {
    pair = stores ?? (typeof window === "undefined" ? null : { local: window.localStorage, session: window.sessionStorage });
  } catch {
    return true;   // 저장소 객체 접근 자체가 막힘(SecurityError) → "남아 있지 않다"고 단정하지 않는다
  }
  if (!pair) return false;
  for (const s of [pair.local, pair.session]) {
    if (!s) continue;   // 저장소가 없는 환경(Node 테스트 등)
    try {
      const n = s.length ?? 0;
      for (let i = 0; i < n; i++) {
        const k = s.key?.(i) ?? "";
        if (/^sb-.+-auth-token$/.test(k)) return true;
      }
    } catch {
      return true;   // 읽을 수 없으면 "남아 있지 않다"고 단정하지 않는다
    }
  }
  return false;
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
