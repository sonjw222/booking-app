// 센터에서 결제한 수강권의 환불 "기록"(add_center_refund_record_20270102.sql). 돈은 센터가 직접 돌려주고, 여기서는 기록과 이용 종료만 한다.
import { supabase } from "./supabaseClient";

export const REFUND_RECORD_NOT_READY = "환불 기록 기능을 아직 사용할 수 없어요. 운영 DB 업데이트 후 이용해주세요.";
export const REFUND_RESULT_UNKNOWN = "응답을 받지 못했어요. 같은 화면에서 다시 누르면 중복 없이 처리 결과를 확인해요.";

export type RefundMethod = "cash" | "transfer" | "card" | "direct";
export const REFUND_METHODS: { key: RefundMethod; label: string }[] = [
  { key: "cash", label: "현금" }, { key: "transfer", label: "계좌이체" },
  { key: "card", label: "카드(현장 단말 취소)" }, { key: "direct", label: "기타 직접 지급" },
];
export type RefundPreview = Record<RefundMethod, number> & { paid: number; point: number; unpaid: number };

export function centerRefundErrorMessage(error: { code?: string; message?: string }): string {
  // SQL 적용 전 배포: 함수가 없으면 PostgREST 가 PGRST202 를 돌려준다.
  if (error.code === "PGRST202" || error.code === "42883") return REFUND_RECORD_NOT_READY;
  // code 없이 실패 = 네트워크 단절·타임아웃. 서버가 처리했는지 알 수 없다.
  if (!error.code) return REFUND_RESULT_UNKNOWN;
  return error.message || "환불 기록에 실패했어요";
}

export function newRequestId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export async function fetchRefundPreview(membershipId: string): Promise<RefundPreview> {
  const { data, error } = await supabase.rpc("center_refund_preview", { p_membership_id: membershipId });
  if (error) throw new Error(centerRefundErrorMessage(error));
  return data as RefundPreview;
}

export async function recordCenterRefund(input: {
  membershipId: string; amounts: Record<RefundMethod, number>; reason: string; requestId: string; acknowledgeUnpaid: boolean;
}) {
  const { data, error } = await supabase.rpc("center_refund_membership", {
    p_membership_id: input.membershipId,
    p_cash: input.amounts.cash, p_transfer: input.amounts.transfer, p_card: input.amounts.card, p_direct: input.amounts.direct,
    p_reason: input.reason.trim(), p_request_id: input.requestId, p_acknowledge_unpaid: input.acknowledgeUnpaid,
  });
  if (error) throw new Error(centerRefundErrorMessage(error));
  return data as { refunded: boolean; amount: number; paid: number; benefitsRestored: boolean; replayed: boolean };
}
