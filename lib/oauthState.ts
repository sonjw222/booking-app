/*
  Issue #296 PR-3 — 카카오·네이버 OAuth CSRF state 저장/소비 공용 도우미.

  원칙(보안): fail-closed. state 를 저장·확인하지 못하면 인증을 시작하지 않고, 콜백에서 저장값을 읽거나 지우지 못해도 인증을 거부한다.
  CSRF 검증 자체(저장값 === URL state)는 완화하지 않으며, state 를 URL·쿠키·메모리 등 다른 곳으로 옮기지 않는다.
*/

// state 를 새로 만들어 sessionStorage 에 저장하고, 실제로 같은 값이 읽히는지 확인한 뒤에만 돌려준다.
// 저장 예외(Quota/Security)·읽기 불가·쓰기가 조용히 무시된 경우·randomUUID 사용 불가 → null (호출한 쪽은 인증을 시작하지 않는다).
export function issueOAuthState(key: string): string | null {
  let state: string;
  try { state = crypto.randomUUID(); } catch { return null; }
  try {
    sessionStorage.setItem(key, state);
    if (sessionStorage.getItem(key) === state) return state;
  } catch { /* 아래에서 정리 */ }
  try { sessionStorage.removeItem(key); } catch { /* 정리 실패는 무시 — 어차피 인증을 시작하지 않는다 */ }
  return null;
}

// 콜백에서 저장된 state 를 1회성으로 꺼낸다. 읽기 실패·삭제 실패(예외)·삭제가 조용히 무시된 경우(다시 읽으면 값이 그대로)·삭제 후 읽기 실패는 모두 null(= 인증 거부).
// 저장값이 없어도 null. 같은 state 로 콜백이 반복돼도 두 번째부터는 저장값이 없어 거부된다.
export function consumeOAuthState(key: string): string | null {
  try {
    const saved = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    if (sessionStorage.getItem(key) !== null) return null;   // removeItem 이 예외 없이 무시됐다 — 1회성을 보장할 수 없으므로 거부
    return saved || null;
  } catch { return null; }
}
