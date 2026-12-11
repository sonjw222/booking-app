/*
  PR-1 한계 재현(읽기 전용 분석): lib/postLoginReturn.ts(88e696aa)를 모듈 인스턴스를 새로 만들어(= 페이지 완전 새로고침 모사) 호출한다.
  사용: node --experimental-strip-types docs/qa/auth-storage-adapter-design-20261211/experiments/returnPath.mjs
*/
const OBS = (id, v) => console.log(`OBS ${id} ${JSON.stringify(v)}`);
const store = {}; const f = { set: false, rm: false, get: false };
const boom = () => { throw new DOMException("denied", "SecurityError"); };
globalThis.sessionStorage = { getItem: (k) => { if (f.get) boom(); return store[k] ?? null; }, setItem: (k, v) => { if (f.set) boom(); store[k] = v; }, removeItem: (k) => { if (f.rm) boom(); delete store[k]; } };
let n = 0; const fresh = () => import(`../../../../lib/postLoginReturn.ts?v=${++n}`);   // 새 모듈 인스턴스 = 페이지 완전 새로고침
const reset = () => { for (const k of Object.keys(store)) delete store[k]; Object.assign(f, { set: false, rm: false, get: false }); };

reset(); store.post_login_next = "/mypage"; Object.assign(f, { set: true, rm: true });
let m = await fresh(); m.stashPostLoginNext("/reservation"); OBS("R-A1 같은 문서(새로고침 없음): set·rm 실패 후 consume", m.consumePostLoginNext());
reset(); store.post_login_next = "/mypage"; Object.assign(f, { set: true, rm: true });
m = await fresh(); m.stashPostLoginNext("/reservation"); Object.assign(f, { set: false, rm: false }); m = await fresh(); OBS("R-A2 한계 A: set·rm 실패 → 완전 새로고침(모듈 재초기화) → 저장소 복구 → consume", m.consumePostLoginNext());
reset(); store.post_login_next = "/mypage"; Object.assign(f, { set: true }); m = await fresh(); m.stashPostLoginNext("/reservation"); Object.assign(f, { set: false }); m = await fresh(); OBS("R-A3 set 만 실패(rm 정상) → 새로고침 → consume(이전 값은 삭제됨)", m.consumePostLoginNext());
reset(); store.post_login_next = "/mypage"; m = await fresh(); m.stashPostLoginNext("https://evil.com"); OBS("R-B1 한계 B: 이전 경로 /mypage 존재 + 유효하지 않은 next(https://evil.com) → consume", m.consumePostLoginNext());
reset(); store.post_login_next = "/mypage"; m = await fresh(); m.stashPostLoginNext(null); OBS("R-B2 이전 경로 존재 + next 파라미터 없는 /login → consume", m.consumePostLoginNext());
reset(); store.post_login_next = "https://evil.com"; m = await fresh(); OBS("R-B3 저장소에 외부 URL 이 들어 있어도 consume(검증 유지)", m.consumePostLoginNext());
reset(); m = await fresh(); m.stashPostLoginNext("/reservation"); m = await fresh(); OBS("R-C OAuth 외부 리다이렉트 복귀 모사: stash → 새 문서 → consume(정상 저장소)", m.consumePostLoginNext());
