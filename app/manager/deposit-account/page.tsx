"use client";

/*
  매니저 - 계좌이체(무통장입금) 입금계좌
  - 회원이 계좌이체로 주문할 때 안내받는 "센터 소유" 입금계좌. 플랫폼 정산계좌(/manager/settlement)와 완전히 별개다.
  - 권한: 센터 오너 또는 facility.paymethod 권한 보유자(서버 RPC 가 최종 판정 — 화면 숨김은 편의일 뿐).
  - 기능 스위치: 화면 NEXT_PUBLIC_BANK_TRANSFER_ENABLED 가 꺼져 있으면 준비 중 안내만 보인다(기본). 서버 스위치(DB)는 별도라 이 화면을 열어도 서버가 OFF 면 회원 접수는 거부된다.
  - 계좌번호 오입력·제3자 계좌 등록 방지: 계좌번호 재입력 확인 + 본인(센터/사업자) 명의 계좌 확인 체크 + 변경 시 대기 주문 영향 안내.
    변경자·시각은 DB(updated_by/at)에 남고, 접수된 주문에는 접수 당시 계좌가 스냅샷으로 남는다.
*/
import { errMsg } from "../../components/errorMessage";
import Link from "next/link";
import { useEffect, useState } from "react";
import Loading from "../../components/Loading";
import { fetchMyCenters, type ManagedCenter } from "../../../lib/manager";
import { canSeeManagerMenu } from "../../../lib/roles";
import { useMyEffectivePerms } from "../../components/useMyEffectivePerms";
import { useResetOnChange } from "../../components/useResetOnChange";
import { BANK_TRANSFER_UI_ENABLED, fetchCenterDepositAccount, saveCenterDepositAccount, type DepositAccount } from "../../../lib/bankTransfer";

export default function ManagerDepositAccountPage() {
  const [centers, setCenters] = useState<ManagedCenter[]>([]);
  const [centerId, setCenterId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<DepositAccount | null>(null);
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountNumber2, setAccountNumber2] = useState("");
  const [holder, setHolder] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [ownAccount, setOwnAccount] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "error" | "ok"; text: string } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const list = (await fetchMyCenters()).filter((c) => c.status === "active");
        setCenters(list);
        if (list.length > 0) setCenterId(list[0].id); else setLoading(false);
      } catch (e) { setError(errMsg(e)); setLoading(false); }
    })();
  }, []);

  const activeCenter = centers.find((c) => c.id === centerId) ?? null;
  const myPerms = useMyEffectivePerms(activeCenter ?? undefined, setError);
  const canManage = !!activeCenter && (activeCenter.isOwner || (myPerms !== null && canSeeManagerMenu(false, myPerms, "facility.paymethod")));

  // 센터가 바뀌면 같은 렌더에서 로딩 표시·이전 메시지를 초기화하고(이전 센터 계좌가 한 프레임도 남지 않게), 조회는 effect 의 비동기 콜백에서만 상태를 바꾼다.
  const [reloadKey, setReloadKey] = useState(0);   // 저장 직후 재조회(메시지·대기 주문 영향 경고는 유지)
  useResetOnChange([centerId], () => { setLoading(true); setMessage(null); });
  useEffect(() => {
    if (!centerId || !BANK_TRANSFER_UI_ENABLED) return;
    let cancelled = false;
    fetchCenterDepositAccount(centerId).then((acc) => {
      if (cancelled) return;
      setSaved(acc);
      setBankName(acc?.bankName ?? ""); setAccountNumber(acc?.accountNumber ?? ""); setAccountNumber2(acc?.accountNumber ?? "");
      setHolder(acc?.accountHolder ?? ""); setIsActive(acc?.isActive ?? true); setOwnAccount(false);
      setLoading(false);
    }).catch((e) => { if (!cancelled) { setMessage({ type: "error", text: errMsg(e) }); setLoading(false); } });
    return () => { cancelled = true; };
  }, [centerId, reloadKey]);

  async function handleSave() {
    if (!centerId || saving) return;
    if (accountNumber.trim() !== accountNumber2.trim()) { setMessage({ type: "error", text: "계좌번호가 서로 달라요. 다시 확인해주세요." }); return; }
    if (!ownAccount) { setMessage({ type: "error", text: "센터(사업자) 본인 명의 계좌임을 확인해주세요." }); return; }
    setSaving(true); setMessage(null);
    try {
      const r = await saveCenterDepositAccount(centerId, { bankName, accountNumber, accountHolder: holder, isActive });
      setMessage({ type: "ok", text: r.pendingOrdersWithOldAccount > 0
        ? `저장했어요. 이전 계좌로 입금 안내를 받은 확인 대기 주문이 ${r.pendingOrdersWithOldAccount}건 있어요. 그 주문은 접수 당시 계좌로 입금될 수 있으니 이전 계좌를 한동안 유지하거나, 주문을 취소하고 다시 접수하도록 안내해주세요.`
        : "입금계좌를 저장했어요." });
      setReloadKey((k) => k + 1);
    } catch (e) { setMessage({ type: "error", text: errMsg(e) }); }
    finally { setSaving(false); }
  }

  const header = (<div className="back-header"><Link className="side" href="/manager" prefetch={false}>‹</Link><div className="title">입금계좌(계좌이체)</div><div className="side" /></div>);

  if (!BANK_TRANSFER_UI_ENABLED) {
    return (<div className="app-shell">{header}<div className="daylist-empty" data-testid="deposit-account-off" style={{ paddingTop: 80 }}>계좌이체 기능은 아직 준비 중이에요</div></div>);
  }
  if (!loading && centers.length === 0) {
    return (<div className="app-shell">{header}<div className="daylist-empty" style={{ paddingTop: 80 }}>관리 중인 센터가 없어요</div></div>);
  }

  return (
    <div className="app-shell">
      {header}
      {centers.length > 1 && (
        <div className="center-switcher">
          {centers.map((c) => (<button key={c.id} className={`center-chip ${c.id === centerId ? "on" : ""}`} onClick={() => setCenterId(c.id)}>{c.name}</button>))}
        </div>
      )}
      {error && <div className="error-toast">{error}<button onClick={() => setError(null)}>×</button></div>}
      {loading || (activeCenter && !activeCenter.isOwner && myPerms === null) ? <Loading /> : !canManage ? (
        <div className="daylist-empty" data-testid="deposit-account-denied" style={{ paddingTop: 80 }}>입금계좌는 센터 오너 또는 결제수단 관리 권한이 있는 스태프만 바꿀 수 있어요</div>
      ) : (
        <div className="settings-wrap">
          <div className="perm-guide" style={{ margin: "0 0 12px" }}>
            회원이 계좌이체(무통장입금)를 선택하면 이 계좌로 입금하도록 안내돼요. 입금액은 센터 계좌로 직접 들어오며 모하빗이 받거나 보관하지 않아요.
            실제 입금을 확인한 뒤 주문 관리에서 &lsquo;입금 확인 후 수강권 발급&rsquo;을 눌러야 이용권이 발급돼요. 현금영수증 발급 등 세무 처리는 센터가 직접 확인해주세요.
          </div>
          {saved && <div className="perm-guide" style={{ margin: "0 0 12px" }}>현재 {saved.isActive ? "사용 중" : "사용 안 함"} · 마지막 변경 {new Date(saved.updatedAt).toLocaleString("ko-KR")}</div>}
          <section className="workspace-form-panel">
            <div className="login-wrap" style={{ padding: "10px 0 20px", alignItems: "stretch" }}>
              <label htmlFor="dep-bank">은행명</label>
              <input id="dep-bank" className="input-field" placeholder="은행명 (예: 국민은행)" value={bankName} onChange={(e) => setBankName(e.target.value)} />
              <label htmlFor="dep-number">계좌번호</label>
              <input id="dep-number" className="input-field" placeholder="숫자와 하이픈(-)만" inputMode="numeric" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} />
              <label htmlFor="dep-number2">계좌번호 확인 (한 번 더 입력)</label>
              <input id="dep-number2" className="input-field" placeholder="계좌번호를 다시 입력" inputMode="numeric" value={accountNumber2} onChange={(e) => setAccountNumber2(e.target.value)} />
              <label htmlFor="dep-holder">예금주명</label>
              <input id="dep-holder" className="input-field" placeholder="예금주명" value={holder} onChange={(e) => setHolder(e.target.value)} />
              <label style={{ display: "flex", gap: 8, alignItems: "center", margin: "8px 0" }}>
                <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} /> 회원에게 이 계좌를 안내해요 (끄면 계좌이체 접수가 멈춰요)
              </label>
              <label style={{ display: "flex", gap: 8, alignItems: "flex-start", margin: "4px 0 10px", fontSize: 13 }}>
                <input type="checkbox" checked={ownAccount} onChange={(e) => setOwnAccount(e.target.checked)} />
                <span>센터(또는 센터 사업자) 본인 명의 계좌이고, 은행명·계좌번호·예금주를 통장과 대조해 확인했어요. 제3자 계좌는 등록할 수 없어요.</span>
              </label>
              {message && <div className={`auth-msg ${message.type}`} role={message.type === "error" ? "alert" : "status"}>{message.text}</div>}
              <button className="primary-btn" onClick={handleSave} disabled={saving}>{saving ? "저장 중..." : "저장"}</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
