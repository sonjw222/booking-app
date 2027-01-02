// 센터에서 결제한 수강권의 환불 "기록"(add_center_refund_record_20270102.sql). 돈은 센터가 직접 돌려주고, 여기서는 기록과 수강권 회수만 한다.
import { supabase } from "./supabaseClient";

export const REFUND_RECORD_NOT_READY = "환불 기록 기능을 아직 사용할 수 없어요. 운영 DB 업데이트 후 이용해주세요.";

export function centerRefundErrorMessage(error: { code?: string; message?: string }): string {
  // SQL 적용 전 배포: 함수가 없으면 PostgREST 가 PGRST202 를 돌려준다.
  if (error.code === "PGRST202" || error.code === "42883") return REFUND_RECORD_NOT_READY;
  return error.message || "환불 기록에 실패했어요";
}

export async function recordCenterRefund(input: { membershipId: string; amount: number; reason: string }) {
  const { data, error } = await supabase.rpc("center_refund_membership", {
    p_membership_id: input.membershipId, p_refund_amount: input.amount, p_reason: input.reason.trim(),
  });
  if (error) throw new Error(centerRefundErrorMessage(error));
  return data as { refunded: boolean; amount: number; paid: number; benefitsRestored: boolean };
}
