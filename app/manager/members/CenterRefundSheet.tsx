"use client";

import { useState } from "react";
import SheetOverlay from "../../components/SheetOverlay";
import { recordCenterRefund } from "../../../lib/centerRefund";

// 센터가 실제 환불(계좌·현금·카드 취소)을 마친 뒤 기록한다. 금액·권한·대상 검증은 서버 RPC 가 한다.
export default function CenterRefundSheet({ target, onClose, onDone }: {
  target: { id: string; name: string };
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = amount !== "" && reason.trim().length >= 2;

  async function submit() {
    if (!ready || saving) return;
    const value = Number(amount);
    const ok = await globalThis.appConfirm(`${target.name} 수강권을 회수하고 환불 ${value.toLocaleString()}원을 기록할까요?\n돈은 자동으로 송금되지 않으며, 되돌릴 수 없어요.`);
    if (!ok) return;
    setSaving(true); setError(null);
    try {
      const r = await recordCenterRefund({ membershipId: target.id, amount: value, reason });
      onDone(`환불 ${r.amount.toLocaleString()}원을 기록했어요`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "환불 기록에 실패했어요");
      setSaving(false);
    }
  }

  return (
    <SheetOverlay className="sheet-overlay" swipeDismiss={!saving} onClick={() => !saving && onClose()}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-title">센터 환불 기록</div>
        <div className="admin-row"><span className="k">수강권</span><span className="v">{target.name}</span></div>
        <div className="perm-guide" style={{ margin: "10px 0" }}>센터에서 회원에게 실제로 환불한 뒤 기록해주세요. 수강권은 회수되고 잔여 횟수는 0이 돼요.</div>
        <div className="menu-section-label" style={{ padding: "0 0 6px" }}>환불한 금액(원)</div>
        <input aria-label="환불 금액" className="input-field" inputMode="numeric" value={amount} disabled={saving}
          onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))} />
        <div className="menu-section-label" style={{ padding: "10px 0 6px" }}>환불 사유</div>
        <input aria-label="환불 사유" className="input-field" maxLength={200} value={reason} disabled={saving}
          onChange={(e) => setReason(e.target.value)} style={{ marginBottom: 10 }} />
        {error && <div className="perm-guide is-error" role="alert" style={{ margin: "0 0 10px" }}>{error}</div>}
        <div className="add-profile-actions">
          <button className="ghost-btn" disabled={saving} onClick={onClose}>취소</button>
          <button className="primary-btn" disabled={saving || !ready} onClick={submit}>{saving ? "기록 중..." : "환불 기록"}</button>
        </div>
      </div>
    </SheetOverlay>
  );
}
