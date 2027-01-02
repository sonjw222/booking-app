// 지급 요청 식별값(add_grant_request_idempotency_20270102.sql). 결과를 못 받은 요청은 기기에 남겨,
// 다시 누르거나 앱을 다시 켠 뒤 같은 내용으로 시도하면 같은 식별값을 쓴다 → 서버가 두 번 발급하지 않는다.
export function newRequestId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const PREFIX = "pendingGrant:";
const TTL_MS = 24 * 60 * 60 * 1000;
const memory = new Map<string, string>();   // 저장소를 못 쓰는 환경에서도 같은 실행 안의 재시도는 지킨다

function read(key: string): string | null {
  try { return localStorage.getItem(key) ?? memory.get(key) ?? null; } catch { return memory.get(key) ?? null; }
}
function write(key: string, value: string | null) {
  if (value === null) memory.delete(key); else memory.set(key, value);
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* 저장 불가 */ }
}

export function pendingRequest(content: unknown, now = Date.now()): { id: string; settle: () => void } {
  const key = PREFIX + JSON.stringify(content);
  let id: string | null = null;
  try {
    const saved = JSON.parse(read(key) ?? "null") as { id?: string; at?: number } | null;
    if (saved?.id && typeof saved.at === "number" && now - saved.at < TTL_MS) id = saved.id;
  } catch { /* 손상된 값은 버린다 */ }
  if (!id) { id = newRequestId(); write(key, JSON.stringify({ id, at: now })); }
  // settle: 성공했거나 서버가 거절해 "결과가 확정"된 경우에만 부른다.
  return { id, settle: () => write(key, null) };
}
