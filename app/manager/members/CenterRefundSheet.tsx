"use client";

import { useEffect, useRef, useState } from "react";
import SheetOverlay from "../../components/SheetOverlay";
import { fetchRefundPreview, newRequestId, recordCenterRefund, REFUND_METHODS, type RefundMethod, type RefundPreview } from "../../../lib/centerRefund";

const EMPTY: Record<RefundMethod, string> = { cash: "", transfer: "", card: "", direct: "" };
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

// 센터가 실제 환불(계좌·현금·카드 취소)을 마친 뒤 기록한다. 금액·권한·대상 검증은 서버 RPC 가 한다.
export default function CenterRefundSheet({ target, onClose, onDone }: {
  target: { id: string; name: string };
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [preview, setPreview] = useState<RefundPreview | null>(null);
  const [amounts, setAmounts] = useState(EMPTY);
  const [reason, setReason] = useState("");
  const [ackUnpaid, setAckUnpaid] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requestId] = useState(newRequestId);   // 이 화면에서의 재시도는 같은 요청으로 처리된다
  const busy = useRef(false);

  useEffect(() => {
    let alive = true;
    fetchRefundPreview(target.id).then(
      (p) => { if (alive) setPreview(p); },
      (e) => { if (alive) setError(e instanceof Error ? e.message : "수납 내역을 불러오지 못했어요"); },
    );
    return () => { alive = false; };
  }, [target.id]);

  const values = { cash: Number(amounts.cash), transfer: Number(amounts.transfer), card: Number(amounts.card), direct: Number(amounts.direct) };
  const total = values.cash + values.transfer + values.card + values.direct;
  const over = !!preview && total > preview.paid;
  const ready = !!preview && total > 0 && !over && reason.trim().length >= 2 && (preview.unpaid === 0 || ackUnpaid);

  async function submit() {
    if (!ready || busy.current) return;
    busy.current = true;
    try {
      const ok = await globalThis.appConfirm(`${target.name} 이용을 종료하고 환불 ${won(total)}을 기록할까요?\n남은 횟수는 0이 돼요. 돈은 자동으로 송금되지 않으며, 되돌릴 수 없어요.`);
      if (!ok) return;
      setSaving(true); setError(null);
      const r = await recordCenterRefund({ membershipId: target.id, amounts: values, reason, requestId, acknowledgeUnpaid: ackUnpaid });
      onDone(`환불 ${won(r.amount)}을 기록했어요`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "환불 기록에 실패했어요");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  const received = preview ? REFUND_METHODS.filter((m) => preview[m.key] > 0).map((m) => `${m.label} ${won(preview[m.key])}`).join(" · ") : "";

  return (
    <SheetOverlay className="sheet-overlay" swipeDismiss={!saving} onClick={() => !saving && onClose()}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-title">센터 환불 기록</div>
        <div className="admin-row"><span className="k">수강권</span><span className="v">{target.name}</span></div>
        {preview && <div className="admin-row"><span className="k">실제 받은 금액</span><span className="v">{won(preview.paid)}{received ? ` (${received})` : ""}</span></div>}
        <div className="perm-guide" style={{ margin: "10px 0" }}>
          센터에서 회원에게 실제로 환불한 뒤 기록해주세요. 기록하면 이 수강권은 더 이용할 수 없어요. 매출 화면에 이미 환불을 직접 입력했다면 중복되니 기록하지 마세요.
        </div>
        <div className="menu-section-label" style={{ padding: "0 0 6px" }}>돌려준 방법별 금액(원)</div>
        {REFUND_METHODS.map((m) => (
          <div key={m.key} className="admin-row">
            <span className="k">{m.label}</span>
            <input aria-label={`${m.label} 환불 금액`} className="input-field" inputMode="numeric" style={{ maxWidth: 140 }} value={amounts[m.key]} disabled={saving}
              onChange={(e) => setAmounts((a) => ({ ...a, [m.key]: e.target.value.replace(/[^0-9]/g, "") }))} />
          </div>
        ))}
        <div className={`perm-guide ${over ? "is-error" : ""}`} style={{ margin: "8px 0" }}>
          환불 합계 {won(total)}{over ? " · 실제 받은 금액보다 커요" : ""}
        </div>
        {!!preview && preview.unpaid > 0 && (
          <label className="perm-guide" style={{ display: "flex", gap: 8, margin: "0 0 10px" }}>
            <input type="checkbox" checked={ackUnpaid} disabled={saving} onChange={(e) => setAckUnpaid(e.target.checked)} />
            <span>미수금 {won(preview.unpaid)}은 그대로 남는 것을 확인했어요</span>
          </label>
        )}
        <div className="menu-section-label" style={{ padding: "0 0 6px" }}>환불 사유</div>
        <input aria-label="환불 사유" className="input-field" maxLength={200} value={reason} disabled={saving}
          onChange={(e) => setReason(e.target.value)} style={{ marginBottom: 10 }} />
        {error && <div className="perm-guide is-error" role="alert" style={{ margin: "0 0 10px" }}>{error}</div>}
        <div className="add-profile-actions">
          <button className="ghost-btn" disabled={saving} onClick={onClose}>닫기</button>
          <button className="primary-btn" disabled={saving || !ready} onClick={submit}>{saving ? "기록 중..." : "환불 기록"}</button>
        </div>
      </div>
    </SheetOverlay>
  );
}
