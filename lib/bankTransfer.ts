/*
  계좌이체(무통장입금, pay_method="bank_transfer") — 센터가 회원 입금을 직접 받는 수단. PG 의 "transfer"(온라인 계좌이체)와 별개다.
  ON/OFF 는 두 겹이다.
   1) 화면 스위치: NEXT_PUBLIC_BANK_TRANSFER_ENABLED === "true" (기본 OFF) — UI 노출용일 뿐 보안 근거가 아니다.
   2) 서버 스위치: DB bank_transfer_settings.enabled(기본 false). orders BEFORE INSERT 트리거가 OFF 면 어떤 경로의 접수도 거부한다.
  화면은 둘 다 ON 이고 센터에 활성 입금계좌가 있을 때만(bank_transfer_checkout_available RPC) 계좌이체를 보여 준다. 어느 하나라도 확인 실패하면 숨긴다(fail-closed).
  자동 입금확인·자동 만료/취소/환불·현금영수증 자동 발급은 이 기능의 범위가 아니다.
*/
import { supabase } from "./supabaseClient";

export const BANK_TRANSFER_METHOD_ID = "bank_transfer";
export const BANK_TRANSFER_UI_ENABLED = process.env.NEXT_PUBLIC_BANK_TRANSFER_ENABLED === "true";
export const DEPOSITOR_NAME_MAX = 30;

/** 화면 스위치 + 서버 확인이 모두 true 일 때만 true. 화면 스위치가 꺼져 있으면 서버를 호출하지도 않는다. 오류·비로그인은 false. */
export async function fetchBankTransferAvailable(centerId: string, uiEnabled: boolean = BANK_TRANSFER_UI_ENABLED): Promise<boolean> {
  if (!uiEnabled || !centerId) return false;
  try {
    const { data, error } = await supabase.rpc("bank_transfer_checkout_available", { p_center_id: centerId });
    return !error && data === true;
  } catch { return false; }
}

/** 센터가 허용한 결제수단 목록(centers.pay_methods; null/빈 목록 = 전체 허용)에서 계좌이체가 허용되는지. */
export function centerAllowsBankTransfer(allowed: string[] | null): boolean {
  return !allowed || allowed.length === 0 || allowed.includes(BANK_TRANSFER_METHOD_ID);
}

export function cleanDepositorName(v: string): string { return v.trim().slice(0, DEPOSITOR_NAME_MAX); }

export function formatDepositAccount(a: { bankName: string; accountNumber: string; accountHolder: string }): string {
  return `${a.bankName} ${a.accountNumber} (${a.accountHolder})`;
}

/* ---------- 회원: 내 계좌이체 주문의 입금 안내(접수 당시 스냅샷) ---------- */
export type DepositGuide = {
  orderId: string; amount: number; productName: string; status: string;
  bankName: string; accountNumber: string; accountHolder: string; depositorName: string | null; guidedAt: string | null;
};
type DepositGuideRow = {
  id: string; amount: number; product_name: string; status: string; deposit_bank_name: string | null; deposit_account_number: string | null;
  deposit_account_holder: string | null; depositor_name: string | null; deposit_guided_at: string | null;
};
export function mapDepositGuide(r: DepositGuideRow): DepositGuide | null {
  if (!r.deposit_bank_name || !r.deposit_account_number || !r.deposit_account_holder) return null;
  return { orderId: r.id, amount: r.amount, productName: r.product_name, status: r.status, bankName: r.deposit_bank_name, accountNumber: r.deposit_account_number,
    accountHolder: r.deposit_account_holder, depositorName: r.depositor_name, guidedAt: r.deposit_guided_at };
}
export async function fetchDepositGuide(orderId: string): Promise<DepositGuide | null> {
  const { data, error } = await supabase.from("orders")
    .select("id, amount, product_name, status, deposit_bank_name, deposit_account_number, deposit_account_holder, depositor_name, deposit_guided_at").eq("id", orderId).maybeSingle();
  if (error) throw new Error("입금 안내를 불러오지 못했어요: " + error.message);
  return data ? mapDepositGuide(data as DepositGuideRow) : null;
}
export async function setOrderDepositorName(orderId: string, name: string): Promise<void> {
  const { error } = await supabase.rpc("set_order_depositor_name", { p_order_id: orderId, p_name: cleanDepositorName(name) });
  if (error) throw new Error("입금자명을 바꾸지 못했어요: " + error.message);
}

/* ---------- 센터 관리자: 입금계좌 ---------- */
export type DepositAccount = { centerId: string; bankName: string; accountNumber: string; accountHolder: string; isActive: boolean; updatedAt: string };
type DepositAccountRow = { center_id: string; bank_name: string; account_number: string; account_holder_name: string; is_active: boolean; updated_at: string };
export async function fetchCenterDepositAccount(centerId: string): Promise<DepositAccount | null> {
  const { data, error } = await supabase.from("center_deposit_accounts")
    .select("center_id, bank_name, account_number, account_holder_name, is_active, updated_at").eq("center_id", centerId).maybeSingle();
  if (error) throw new Error("입금계좌를 불러오지 못했어요: " + error.message);
  const r = data as DepositAccountRow | null;
  return r ? { centerId: r.center_id, bankName: r.bank_name, accountNumber: r.account_number, accountHolder: r.account_holder_name, isActive: r.is_active, updatedAt: r.updated_at } : null;
}
export type SaveDepositAccountResult = { pendingOrdersWithOldAccount: number };
export async function saveCenterDepositAccount(centerId: string, v: { bankName: string; accountNumber: string; accountHolder: string; isActive: boolean }): Promise<SaveDepositAccountResult> {
  const { data, error } = await supabase.rpc("upsert_center_deposit_account", {
    p_center_id: centerId, p_bank_name: v.bankName, p_account_number: v.accountNumber, p_account_holder_name: v.accountHolder, p_is_active: v.isActive });
  if (error) throw new Error("입금계좌를 저장하지 못했어요: " + error.message);
  const n = (data as { pending_orders_with_old_account?: number } | null)?.pending_orders_with_old_account;
  return { pendingOrdersWithOldAccount: typeof n === "number" ? n : 0 };
}

/** 관리자 입금 확인 대화상자 문구(순수 함수 — 테스트 대상). */
export function depositConfirmMessage(o: { id: string; amount: number; productName: string; depositorName: string | null; memberName: string }): string {
  return `실제 은행 입금 내역에서 아래 입금을 확인하셨나요?\n\n주문번호: ${o.id.slice(0, 8)}\n회원: ${o.memberName}\n상품: ${o.productName}\n입금액: ${o.amount.toLocaleString()}원\n입금자명: ${o.depositorName ?? "(미입력)"}\n\n확인하면 수강권이 발급되며 되돌릴 수 없어요.`;
}
