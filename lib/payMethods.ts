/*
  결제수단 노출 정책(체크아웃/장바구니 공용, 2026-10-01 토스 전자결제 심사 대응)
  - 온라인 PG 수단(카드/카카오페이/토스페이/계좌이체)은 NEXT_PUBLIC_PG_CHECKOUT_ENABLED === "true"일 때만
    일반 회원에게 보인다(심사관 계정의 accounts.pg_checkout_override는 호출부가 pgEnabled에 반영).
  - PG가 꺼져 있으면 센터의 pay_methods 설정과 무관하게 항상 직접결제("direct")만 보인다 —
    센터 설정 때문에 선택지가 0개가 되거나 숨겨진 PG 수단이 기본 선택되는 일이 없게 한다.
  - PG가 켜져 있어도 센터 설정으로 걸러서 비면 직접결제로 안전하게 대체한다.
  - 카카오페이/토스페이는 PG가 켜진 사용자(정식 오픈 또는 심사관 override)에게 센터 설정(pay_methods)대로 노출된다(HIDDEN_PAY_METHOD_IDS 비어 있음).
*/
export const DIRECT_PAY_METHOD_ID = "direct";
// 사용자 UI에서 숨기는 결제수단 id. 2026-10-02에는 카카오페이/토스페이를 계약 활성화 전까지 숨겼으나(["kakao", "toss"]), 2026-10-07부터 다시 노출한다.
// 숨김 메커니즘 자체(필터 + resolveSelectedPayMethod의 stale 선택값 보정)는 남겨 둔다 — 다시 숨겨야 할 때 id만 추가하면 된다.
// PG 전역 OFF 정책(pgEnabled=false → direct만)과 센터 pay_methods 제한/direct fallback은 이 배열과 무관하게 그대로다.
export const HIDDEN_PAY_METHOD_IDS: readonly string[] = [];

export const BANK_TRANSFER_PAY_METHOD_ID = "bank_transfer";

/* bankTransferAvailable: lib/bankTransfer.fetchBankTransferAvailable 결과(화면 스위치 + 서버 스위치 + 센터 활성 입금계좌). 기본 false — 확인되지 않으면 계좌이체는 절대 보이지 않는다.
   계좌이체는 PG(pgEnabled)와 무관하게 센터 pay_methods(null=전체)가 허용할 때만 직접결제 앞에 추가된다. 센터가 pay_methods 를 지정했는데 bank_transfer 를 뺐다면 숨긴다. */
export function visiblePayMethodIds(opts: { pgEnabled: boolean; allowed: string[] | null; all: string[]; bankTransferAvailable?: boolean }): string[] {
  const bank = opts.bankTransferAvailable === true && (!opts.allowed || opts.allowed.length === 0 || opts.allowed.includes(BANK_TRANSFER_PAY_METHOD_ID));
  const online = visibleOnlineMethodIds(opts);
  return bank ? [...online.filter((id) => id !== DIRECT_PAY_METHOD_ID), BANK_TRANSFER_PAY_METHOD_ID, ...online.filter((id) => id === DIRECT_PAY_METHOD_ID)] : online;
}

function visibleOnlineMethodIds(opts: { pgEnabled: boolean; allowed: string[] | null; all: string[] }): string[] {
  if (!opts.pgEnabled) return [DIRECT_PAY_METHOD_ID];
  const all = opts.all.filter((id) => !HIDDEN_PAY_METHOD_IDS.includes(id) && id !== BANK_TRANSFER_PAY_METHOD_ID);
  const byCenter = !opts.allowed || opts.allowed.length === 0
    ? all
    : all.filter((id) => opts.allowed!.includes(id));
  return byCenter.length > 0 ? byCenter : [DIRECT_PAY_METHOD_ID];
}

// 현재 선택값이 보이는 목록 안에 없으면 첫 번째 보이는 수단으로 되돌린다(숨겨진 PG 수단이 선택된 채 결제되는 것 방지).
export function resolveSelectedPayMethod(selected: string, visible: string[]): string {
  return visible.includes(selected) ? selected : (visible[0] ?? DIRECT_PAY_METHOD_ID);
}

/* NICEPAY v3 결제창은 카드(PayMethod=CARD)만 연동·검증한다(서버 승인 SQL/검증이 카드 3001 만 허용). 카카오페이·토스페이·계좌이체는 계약 범위 확인 전까지 NICEPAY 일 때 노출하지 않는다.
   직접결제(direct)는 PG 와 무관하므로 항상 유지. provider 가 nicepay 가 아니면 목록을 바꾸지 않는다. */
export const NICEPAY_ONLINE_METHOD_IDS: readonly string[] = ["card"];
export function methodsForProvider(all: string[], provider: string): string[] {
  if (provider !== "nicepay") return all;
  return all.filter((id) => id === DIRECT_PAY_METHOD_ID || NICEPAY_ONLINE_METHOD_IDS.includes(id));
}
