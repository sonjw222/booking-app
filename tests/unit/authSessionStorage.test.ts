import { describe, it, expect, vi } from "vitest";
import { createAuthStorage, hasPersistedAuthSessionKey, REMEMBER_ME_KEY, type AuthStorageLike } from "../../lib/authSessionStorage";
import { isStorageError } from "../../lib/authStorageError";

const K = "sb-test-auth-token";
function mem(opts: { failRemove?: boolean; silentRemove?: boolean; failSet?: boolean; failGet?: boolean } = {}) {
  const m = new Map<string, string>();
  const s: AuthStorageLike & { m: Map<string, string>; o: typeof opts } = {
    m, o: opts,
    getItem: (k) => { if (s.o.failGet) throw new DOMException("x", "SecurityError"); return m.get(k) ?? null; },
    setItem: (k, v) => { if (s.o.failSet) throw new DOMException("x", "QuotaExceededError"); m.set(k, v); },
    removeItem: (k) => { if (s.o.failRemove) throw new DOMException("x", "SecurityError"); if (!s.o.silentRemove) m.delete(k); },
  };
  return s;
}
function world(opts: Parameters<typeof mem>[0] = {}, sopts: Parameters<typeof mem>[0] = {}) {
  const local = mem(opts), session = mem(sopts);
  return { local, session, a: createAuthStorage({ local, session }) };
}

describe("authSessionStorage — 선택 정책 보존", () => {
  it("플래그 없음/1 → localStorage, 0 → sessionStorage", () => {
    const w = world(); w.a.setItem(K, "A");
    expect(w.local.m.get(K)).toBe("A"); expect(w.session.m.has(K)).toBe(false);
    const w2 = world(); w2.local.m.set(REMEMBER_ME_KEY, "0"); w2.a.setItem(K, "B");
    expect(w2.session.m.get(K)).toBe("B"); expect(w2.local.m.has(K)).toBe(false);
  });
  it("플래그 값이 없으면(기존 사용자·E2E storageState) 영속 저장소 — 기존 정책 유지", () => {
    const w = world(); w.local.m.set(K, "L"); expect(w.a.getItem(K)).toBe("L");
  });
  it("플래그 읽기 실패(unknown): 영속 저장소를 임의 선택하지 않는다 — 읽기 null, 쓰기 예외(fail-closed)", () => {
    const w = world(); w.local.m.set(K, "L"); w.session.m.set(K, "S");
    const orig = w.local.getItem; w.local.getItem = (k) => { if (k === REMEMBER_ME_KEY) throw new DOMException("x", "SecurityError"); return orig(k); };
    expect(w.a.getItem(K)).toBeNull();
    let err: unknown; try { w.a.setItem(K, "NEW"); } catch (e) { err = e; }
    expect(isStorageError(err)).toBe(true);
    expect(w.local.m.get(K)).toBe("L"); expect(w.session.m.get(K)).toBe("S");   // 아무것도 쓰거나 지우지 않음
  });
  it("플래그 읽기 실패 상태에서도 로그아웃(removeItem)은 양쪽을 지운다", () => {
    const w = world(); w.local.m.set(K, "L"); w.session.m.set(K, "S");
    const orig = w.local.getItem; w.local.getItem = (k) => { if (k === REMEMBER_ME_KEY) throw new DOMException("x", "SecurityError"); return orig(k); };
    w.a.removeItem(K);
    expect(w.local.m.has(K)).toBe(false); expect(w.session.m.has(K)).toBe(false);
  });
});

describe("authSessionStorage — 조용한 쓰기·삭제 무시", () => {
  it("선택 저장소 setItem 이 조용히 무시되면 예외 + 흔적 정리", () => {
    const w = world(); const m = w.local.m; w.local.setItem = () => { /* 무시 */ };
    expect(() => w.a.setItem(K, "NEW")).toThrow(); expect(m.has(K)).toBe(false);
  });
  it("다른 값이 저장되는 저장소(손상)도 실패로 처리", () => {
    const w = world(); w.local.setItem = (k, v) => { w.local.m.set(k, v + "-corrupt"); };
    expect(() => w.a.setItem(K, "NEW")).toThrow(); expect(w.local.m.has(K)).toBe(false);
  });
  it("반대편 removeItem 이 조용히 무시되면 쓰기 거부(두 곳에 동시 존재 금지)", () => {
    const w = world(); w.local.m.set(REMEMBER_ME_KEY, "0"); w.local.m.set(K, "OLD"); w.local.o.silentRemove = true;
    expect(() => w.a.setItem(K, "NEW")).toThrow(); expect(w.session.m.has(K)).toBe(false);
  });
  it("정상 쓰기는 성공하고 같은 값을 읽는다", () => {
    const w = world(); w.a.setItem(K, "NEW"); expect(w.a.getItem(K)).toBe("NEW");
  });
});

describe("authSessionStorage — 양쪽 저장소에 세션이 있는 경우 실패 처리·복구", () => {
  it("양쪽 존재 + 한쪽 삭제 실패 → 예외, 성공한 쪽은 지워짐, 복구 후 재시도로 완전 삭제", () => {
    const w = world({ failRemove: true }); w.local.m.set(K, "L"); w.session.m.set(K, "S");
    expect(() => w.a.removeItem(K)).toThrow(); expect(w.session.m.has(K)).toBe(false); expect(w.local.m.has(K)).toBe(true);
    w.local.o.failRemove = false; w.a.removeItem(K); expect(w.local.m.has(K)).toBe(false);
  });
  it("양쪽 존재 + 로그인(setItem): 반대편 정리 후 선택 저장소만 남음(복구)", () => {
    const w = world(); w.local.m.set(K, "L"); w.session.m.set(K, "S"); w.local.m.set(REMEMBER_ME_KEY, "0");
    w.a.setItem(K, "NEW"); expect(w.session.m.get(K)).toBe("NEW"); expect(w.local.m.has(K)).toBe(false);
  });
});

describe("hasPersistedAuthSessionKey — 로그아웃 완료 판정(양쪽 키 스캔)", () => {
  const store = (keys: string[], fail = false) => ({
    get length() { if (fail) throw new DOMException("x", "SecurityError"); return keys.length; },
    key: (i: number) => keys[i] ?? null, getItem: () => null, setItem: () => {}, removeItem: () => {},
  });
  it("양쪽 모두 세션 키가 없으면 false(remember 플래그·PKCE verifier 는 세션 아님)", () => {
    expect(hasPersistedAuthSessionKey({ local: store([REMEMBER_ME_KEY, "sb-abc-auth-token-code-verifier", "other"]), session: store([]) })).toBe(false);
  });
  it("선택되지 않은 반대편에 남은 세션도 감지(getSession 은 못 보는 경우)", () => {
    expect(hasPersistedAuthSessionKey({ local: store([]), session: store(["sb-abc-auth-token"]) })).toBe(true);
    expect(hasPersistedAuthSessionKey({ local: store(["sb-abc-auth-token"]), session: store([]) })).toBe(true);
  });
  it("저장소를 읽을 수 없으면 '없다'고 단정하지 않는다", () => {
    expect(hasPersistedAuthSessionKey({ local: store([], true), session: store([]) })).toBe(true);
  });
  it("값은 읽지 않는다(getItem 미사용)", () => {
    const s = store(["sb-abc-auth-token"]); const spy = vi.spyOn(s, "getItem");
    hasPersistedAuthSessionKey({ local: s, session: store([]) }); expect(spy).not.toHaveBeenCalled();
  });
});

describe("authSessionStorage — 어댑터가 건드리는 키 범위", () => {
  it("전달된 키 외의 항목(OAuth state·복귀 경로·remember 플래그·다른 sb- 키)은 읽거나 쓰거나 지우지 않는다", () => {
    const w = world(); for (const k of ["oauth_state", "post_login_next", REMEMBER_ME_KEY, "sb-other-auth-token"]) { w.local.m.set(k, "x"); w.session.m.set(k, "y"); }
    w.a.setItem(K, "NEW"); w.a.removeItem(K);
    for (const k of ["oauth_state", "post_login_next", REMEMBER_ME_KEY, "sb-other-auth-token"]) { expect(w.local.m.get(k)).toBe("x"); expect(w.session.m.get(k)).toBe("y"); }
  });
  it("SDK 보조 키(code-verifier 등)도 같은 정책을 따른다(키 단위로 반대편 정리·양쪽 삭제)", () => {
    const w = world(); const V = "sb-test-auth-token-code-verifier"; w.session.m.set(V, "old"); w.a.setItem(V, "v"); expect(w.session.m.has(V)).toBe(false); expect(w.local.m.get(V)).toBe("v");
  });
});

describe("authSessionStorage — 시나리오 1·3·4·5·9: 반대편 과거 세션", () => {
  it("ON→OFF 전환: 새 세션 저장 시 localStorage 의 이전 세션이 지워진다", () => {
    const w = world(); w.local.m.set(K, "OLD"); w.local.m.set(REMEMBER_ME_KEY, "0");
    w.a.setItem(K, "NEW");
    expect(w.session.m.get(K)).toBe("NEW"); expect(w.local.m.has(K)).toBe(false);
  });
  it("OFF→ON 전환도 sessionStorage 의 이전 세션을 지운다", () => {
    const w = world(); w.session.m.set(K, "OLD"); w.local.m.set(REMEMBER_ME_KEY, "1");
    w.a.setItem(K, "NEW");
    expect(w.local.m.get(K)).toBe("NEW"); expect(w.session.m.has(K)).toBe(false);
  });
  it("읽기는 선택 저장소만 본다 — 반대편 세션을 자동 선택하지 않는다", () => {
    const w = world(); w.local.m.set(REMEMBER_ME_KEY, "0"); w.local.m.set(K, "STALE");
    expect(w.a.getItem(K)).toBeNull();
  });
  it("양쪽에 동시에 있어도 선택 저장소 값만 반환", () => {
    const w = world(); w.local.m.set(K, "L"); w.session.m.set(K, "S");
    expect(w.a.getItem(K)).toBe("L");
  });
  it("다른 계정 로그인: 반대편의 이전 계정 세션이 남지 않는다", () => {
    const w = world(); w.session.m.set(K, "ACCOUNT_A"); w.a.setItem(K, "ACCOUNT_B");
    expect(w.session.m.has(K)).toBe(false); expect(w.local.m.get(K)).toBe("ACCOUNT_B");
  });
});

describe("authSessionStorage — 시나리오 2·9: 로그아웃", () => {
  it("로그아웃은 양쪽을 지운다(OFF 로그아웃 후 이전 ON 세션이 되살아나지 않음)", () => {
    const w = world(); w.local.m.set(K, "ON_OLD"); w.session.m.set(K, "OFF_NOW"); w.local.m.set(REMEMBER_ME_KEY, "0");
    w.a.removeItem(K);
    expect(w.local.m.has(K)).toBe(false); expect(w.session.m.has(K)).toBe(false);
    w.local.m.set(REMEMBER_ME_KEY, "1");
    expect(w.a.getItem(K)).toBeNull();
  });
  it("한쪽 삭제가 예외여도 다른 쪽은 지우고, 전체는 실패로 던진다(로그아웃 완료로 표시 금지)", () => {
    const w = world({ failRemove: true }); w.session.m.set(K, "S"); w.local.m.set(K, "L");
    let err: unknown; try { w.a.removeItem(K); } catch (e) { err = e; }
    expect(isStorageError(err)).toBe(true); expect(w.session.m.has(K)).toBe(false);
  });
  it("removeItem 이 조용히 무시돼도 재확인으로 실패를 감지한다", () => {
    const w = world({ silentRemove: true }); w.local.m.set(K, "L");
    expect(() => w.a.removeItem(K)).toThrow();
  });
});

describe("authSessionStorage — 시나리오 8: 저장소 실패 시 fail-closed", () => {
  it("반대편 삭제 실패 → 새 세션을 쓰지 않는다(영속 저장소 임의 저장 금지)", () => {
    const w = world(); w.local.m.set(REMEMBER_ME_KEY, "0"); w.local.o.failRemove = true;
    let err: unknown; try { w.a.setItem(K, "NEW"); } catch (e) { err = e; }
    expect(isStorageError(err)).toBe(true); expect(w.session.m.has(K)).toBe(false); expect(w.local.m.has(K)).toBe(false);
  });
  it("반대편 삭제가 조용히 무시되면 쓰지 않는다", () => {
    const w = world(); w.local.m.set(REMEMBER_ME_KEY, "0"); w.local.m.set(K, "OLD"); w.local.o.silentRemove = true;
    expect(() => w.a.setItem(K, "NEW")).toThrow(); expect(w.session.m.has(K)).toBe(false);
  });
  it("선택 저장소 쓰기 실패는 그대로 전파(OFF 일 때 localStorage 로 대체하지 않음)", () => {
    const w = world({}, { failSet: true }); w.local.m.set(REMEMBER_ME_KEY, "0");
    expect(() => w.a.setItem(K, "NEW")).toThrow(); expect(w.local.m.has(K)).toBe(false);
  });
});

describe("authSessionStorage — 손상 데이터·정적 계약", () => {
  it("손상된 JSON 값도 그대로 문자열로 전달(파싱·검증은 SDK) — 어댑터가 값을 해석하지 않는다", () => {
    const w = world(); w.local.m.set(K, "{broken"); expect(w.a.getItem(K)).toBe("{broken");
  });
  it("메모리 폴백·쿠키·URL 저장 코드가 없다(Node 전용 Map 제외)", async () => {
    const fs = await import("node:fs"); const src = fs.readFileSync("lib/authSessionStorage.ts", "utf8").replace(/\/\*[\s\S]*?\*\//, "");
    expect(src).not.toMatch(/document\.cookie|location\.(search|hash)|history\./);
    expect(src.match(/new Map/g)?.length).toBe(1);
    expect(src).toMatch(/typeof window === "undefined"/);
  });
});
