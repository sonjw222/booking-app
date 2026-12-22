"use client";

/*
  계좌이체(무통장입금) 입금 안내 카드 — 주문 접수 완료 화면·구매내역에서 공용.
  - 접수 당시 센터 입금계좌 스냅샷(서버가 기록)을 보여 준다. 센터가 이후 계좌를 바꿔도 이 주문은 접수 때 안내한 계좌 그대로다.
  - 주문 접수 ≠ 결제 완료. 센터 관리자가 실제 입금을 확인하면 이용권이 발급된다는 점을 항상 함께 안내한다.
  - 입금자명은 확인 대기(pending) 중에만 본인이 수정할 수 있다(전용 RPC).
*/
import { useState } from "react";
import { DEPOSITOR_NAME_MAX, setOrderDepositorName, type DepositGuide } from "../../lib/bankTransfer";
import { errMsg } from "./errorMessage";

export default function BankTransferGuide({ guide, onChanged }: { guide: DepositGuide; onChanged?: (g: DepositGuide) => void }) {
  const [name, setName] = useState(guide.depositorName ?? "");
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const pending = guide.status === "pending";

  async function copy(text: string, label: string) {
    try { await navigator.clipboard.writeText(text); setMsg({ kind: "ok", text: `${label}을 복사했어요` }); }
    catch { setMsg({ kind: "error", text: "복사하지 못했어요. 직접 선택해서 복사해주세요." }); }
  }
  async function saveName() {
    if (saving) return;
    setSaving(true); setMsg(null);
    try { await setOrderDepositorName(guide.orderId, name); setMsg({ kind: "ok", text: "입금자명을 저장했어요" }); onChanged?.({ ...guide, depositorName: name.trim().slice(0, DEPOSITOR_NAME_MAX) || null }); }
    catch (e) { setMsg({ kind: "error", text: errMsg(e) }); }
    finally { setSaving(false); }
  }

  return (
    <section data-testid="bank-transfer-guide" aria-label="입금 안내" style={{ margin: "12px 20px", padding: "14px", borderRadius: 12, background: "var(--card-bg)", border: "1px solid var(--line)", textAlign: "left", fontSize: 14 }}>
      <div style={{ fontWeight: 700, marginBottom: 8 }}>{pending ? "아래 계좌로 입금해주세요" : "입금 안내 계좌(접수 당시)"}</div>
      <div data-testid="deposit-bank">{guide.bankName}</div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", margin: "2px 0" }}>
        <b data-testid="deposit-account-number" style={{ fontSize: 16 }}>{guide.accountNumber}</b>
        <button type="button" className="quiet-action" onClick={() => copy(guide.accountNumber, "계좌번호")}>계좌번호 복사</button>
      </div>
      <div>예금주 {guide.accountHolder}</div>
      <div style={{ margin: "6px 0" }}>입금액 <b data-testid="deposit-amount">{guide.amount.toLocaleString()}원</b> <button type="button" className="quiet-action" onClick={() => copy(String(guide.amount), "입금액")}>금액 복사</button></div>
      {pending ? (
        <div style={{ marginTop: 8 }}>
          <label htmlFor="depositor-name" style={{ fontSize: 12, color: "var(--text-dim)" }}>입금자명 (실제 입금하는 분의 이름)</label>
          <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
            <input id="depositor-name" className="input" value={name} maxLength={DEPOSITOR_NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder="예: 홍길동" style={{ flex: 1 }} />
            <button type="button" className="quiet-action" disabled={saving} onClick={saveName}>{saving ? "저장 중..." : "저장"}</button>
          </div>
        </div>
      ) : guide.depositorName ? <div>입금자명 {guide.depositorName}</div> : null}
      {msg && <div role={msg.kind === "error" ? "alert" : "status"} style={{ marginTop: 6, fontSize: 12, color: msg.kind === "error" ? "var(--danger)" : "var(--text-dim)" }}>{msg.text}</div>}
      {pending && <div style={{ marginTop: 8, fontSize: 12, color: "var(--text-dim)" }}>
        주문 접수는 결제 완료가 아니에요. 입금 후 센터가 입금을 확인하면 이용권이 발급돼요. 입금자명이 다르면 확인이 늦어질 수 있어요. 환불은 센터와 환불 정책에 따라 처리돼요.
      </div>}
    </section>
  );
}
