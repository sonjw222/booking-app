/*
  로그인 때문에 하던 작업(결제, 장바구니, 예약 등)이 끊긴 경우, 로그인 완료 후 원래 있던
  화면으로 돌아가기 위한 공용 메커니즘.

  왜 세션스토리지인가: /login으로 들어오는 경로가 이메일/구글/애플/카카오/네이버 5갈래인데,
  구글·애플은 Supabase의 signInWithOAuth(redirectTo)가 리다이렉트를 관리하고, 카카오·네이버는
  커스텀 콜백 화면(app/login/*-callback/page.tsx)을 거친다 — 성공 경로마다 최종적으로 어느
  URL로 떨어지는지 형태가 제각각이다. 다행히 다섯 갈래 전부 최종적으로 홈("/")에 도착하도록
  이미 통일돼 있어서(각 페이지가 window.location.href = "/"), 그 홈 진입 시점 단 한 곳에서만
  실제 이동을 처리하면 다섯 갈래를 전부 따로 손댈 필요가 없다. sessionStorage는 이 리다이렉트
  체인(동일 탭, 동일 출처) 내내 유지된다.

  보안: next는 sanitizeNextPath()를 통과한 같은 출처 내부 경로만 허용한다(오픈 리다이렉트 방지 —
  "/login?next=https://evil.com", "//evil.com", "/\\evil.com", 인코딩/제어문자 변형 포함). 저장 시점과 이동 직전 두 번 검사한다.
*/

// 경로와 저장 시각을 "하나의 레코드"(JSON)로 한 키에 저장한다 — 두 키가 따로 남아 한쪽만 지워지는 불일치를 없앤다.
// 형식: {"v":1,"p":"/경로","t":저장시각ms}. 호환 정책: 예전 형식(시각 없는 평문 경로 문자열, 별도 post_login_next_at 키)은
// 저장 시점을 알 수 없으므로 신뢰하지 않는다 — 지우고 기본 경로(홈)로 보낸다(배포 직전 로그인 도중이던 사용자만 1회 영향).
const KEY = "post_login_next";
const LEGACY_KEY_AT = "post_login_next_at";
export const POST_LOGIN_NEXT_TTL_MS = 30 * 60 * 1000;

// 로그인 후 이동 대상으로 허용하는 "같은 출처의 내부 경로"인지 검사한다(2026-10-08 보안 감사 P2 — 예전에는 startsWith("/") && !startsWith("//")만 봐서
// "/\\evil.com", "/\t/evil.com" 같은 값이 브라우저의 URL 정규화(백슬래시→슬래시, 탭/개행 제거)로 외부 호스트가 됐다).
// 통과하면 그 문자열 그대로, 아니면 null. 정상: "/checkout?center=..&product=..", "/reservation?openClassId=..". 차단: "//x", "/\\x", "https://x", 인코딩/제어문자 변형.
const MAX_NEXT_LENGTH = 2000;
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
export function sanitizeNextPath(next: string | null | undefined): string | null {
  if (typeof next !== "string" || next.length === 0 || next.length > MAX_NEXT_LENGTH) return null;
  if (CONTROL_CHARS.test(next) || next.includes("\\")) return null;          // 탭/개행/제어문자·백슬래시는 브라우저가 슬래시/무시로 바꿔 외부 호스트를 만든다
  if (!next.startsWith("/") || next.startsWith("//")) return null;              // 절대 URL, 프로토콜 상대 URL 차단
  // 인코딩 변형: 최대 2번 디코드해 보고 그 결과가 외부/프로토콜 상대/백슬래시/제어문자가 되면 거부(예: "/%2F%2Fevil.com", "/%5Cevil.com", "/%252F%252Fevil.com")
  let decoded = next;
  for (let i = 0; i < 2; i++) {
    try { decoded = decodeURIComponent(decoded); } catch { return null; }
    if (CONTROL_CHARS.test(decoded) || decoded.includes("\\") || decoded.startsWith("//") || !decoded.startsWith("/")) return null;
  }
  // 최종 확인: 실제 URL 파서로 해석해도 같은 출처의 경로여야 한다.
  try {
    const base = "https://app.invalid";
    const u = new URL(next, base);
    if (u.origin !== base || !u.pathname.startsWith("/")) return null;
  } catch { return null; }
  return next;
}

// 이번 로그인 화면 진입에서 새 복귀 경로를 저장하지 못했다는 표시(모듈 메모리). 저장소에 남아 있는 "이전" 경로(예: 예전에 저장된 /mypage)를
// 이번 로그인의 복귀 경로로 잘못 재사용하지 않기 위한 것 — 이전 값을 지우는 removeItem 까지 실패하는 경우를 막는다.
// 한계: 모듈 메모리라 페이지가 완전히 새로 로드되면(예: 소셜 로그인으로 나갔다 돌아옴) 표시가 사라진다 — 그 상황은 저장소가 쓰기·삭제 모두 불가능한 경우뿐.
let stashFailed = false;

export function stashPostLoginNext(next: string | null | undefined): void {
  const safe = sanitizeNextPath(next);
  // Issue #296 — sessionStorage 쓰기가 막힌 환경에서도 로그인 화면은 정상 표시돼야 한다. 저장 실패 시 복귀 경로 없이 진행(로그인 후 홈).
  if (safe) {
    try {
      sessionStorage.removeItem(LEGACY_KEY_AT);
      sessionStorage.setItem(KEY, JSON.stringify({ v: 1, p: safe, t: Date.now() }));
      stashFailed = false;
    } catch {
      stashFailed = true;                                  // 이전에 저장된 경로가 남아 있어도 이번에는 쓰지 않는다
      clearStored();
    }
    return;
  }
  // PR-2c — 이번 진입에 쓸 수 있는 경로가 없다(next 없음·허용되지 않은 값·외부 URL). 과거 진입이 남긴 경로를 정리한다. 정리 실패 시 이번 진입에서는 소비하지 않는다.
  stashFailed = !clearStored();
}

// 저장된 복귀 경로 삭제. 삭제 후 실제로 비었는지 다시 읽어 확인한다(removeItem 이 예외 없이 무시되는 경우 포함). 확인되면 true.
function clearStored(): boolean {
  try {
    sessionStorage.removeItem(KEY); sessionStorage.removeItem(LEGACY_KEY_AT);
    return sessionStorage.getItem(KEY) === null;
  } catch { return false; }
}

function parseRecord(raw: string | null): string | null {
  if (!raw) return null;
  let r: unknown;
  try { r = JSON.parse(raw); } catch { return null; }          // 예전 평문 경로 등 — 신뢰하지 않음
  if (typeof r !== "object" || r === null) return null;
  const { v, p, t } = r as { v?: unknown; p?: unknown; t?: unknown };
  if (v !== 1 || typeof p !== "string" || typeof t !== "number" || !Number.isFinite(t)) return null;   // 시각 누락·비정상
  const now = Date.now();
  if (t > now + 60_000 || now - t > POST_LOGIN_NEXT_TTL_MS) return null;                                // 미래·만료
  return sanitizeNextPath(p);                                                                           // 이동 직전 재검증(이중 확인)
}

export function consumePostLoginNext(): string | null {
  if (stashFailed) {                                        // 새 경로 저장/정리 실패 → 남아 있을 수 있는 이전 경로는 무시(기본 경로)
    stashFailed = false;
    clearStored();
    return null;
  }
  let raw: string | null = null;
  try { raw = sessionStorage.getItem(KEY); } catch { return null; }
  if (raw === null) return null;
  if (!clearStored()) return null;                          // 삭제 실패·무시 — 1회성 소비를 보장 못 하므로 경로를 반환하지 않는다
  return parseRecord(raw);
}

// 현재 화면(경로+쿼리)을 /login?next=... 링크에 그대로 쓰기 위한 헬퍼.
export function loginHrefWithReturnToHere(): string {
  if (typeof window === "undefined") return "/login";
  return `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
}
