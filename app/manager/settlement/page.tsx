"use client";

/*
  매니저 - 정산계좌
  - 스튜디오 오너 전용(플랫폼 구독과 동일한 이유 — center_roles.is_owner로 직접 고정,
    위임 가능한 권한 키가 아니다). 오너가 아니면 화면 자체를 막는다.
  - 회원 결제(카드/카카오페이/토스페이/계좌이체)는 각 센터가 아니라 플랫폼(대표
    개인사업자) 명의 Toss 가맹점으로 직접 수납되고, 센터에는 별도 정산하는 구조다
    (사용자 결정, 2026-09-02).
  - 이 화면엔 두 가지 정산 방식이 있다.
    1) 수동 정산용 계좌(지금 바로 쓸 수 있음) — 대표가 은행 인터넷뱅킹의 대량이체
       기능으로 계좌이체할 때 참고할 계좌를 오너가 직접 입력. Toss 지급대행 월 이용료
       (30만원+VAT, 2026-09-04 Toss 회신)가 지금 규모엔 비싸다고 판단해(사용자 결정)
       당분간 이 방식을 쓴다.
    2) Toss 지급대행 자동화(준비 중) — 계약이 확정되면 실제 API 연동, 그때까지는
       PAYOUTS_ENABLED 플래그로 잠가둠(기존 로직 그대로 유지).
*/

import { errMsg } from "../../components/errorMessage";
import Link from "next/link";
import { useEffect, useState } from "react";
import Loading from "../../components/Loading";
import { fetchMyCenters, type ManagedCenter } from "../../../lib/manager";
import { fetchCenterPayoutAccount, PAYOUTS_ENABLED, STATUS_LABEL, type CenterPayoutAccount } from "../../../lib/payouts";
import { fetchCenterSettlementAccount, saveCenterSettlementAccount } from "../../../lib/settlementAccounts";

export default function ManagerSettlementPage() {
  const [centers, setCenters] = useState<ManagedCenter[]>([]);
  const [centerId, setCenterId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 수동 정산용 계좌 — 조회 결과·편집값·메시지는 모두 "조회한 센터(centerId)"에 귀속한다. 현재 센터와 다르면 표시·편집·저장하지 않는다(센터 전환 중 이전 센터 계좌가 남거나 새 센터에 저장되는 경로 차단).
  type ManualState = { centerId: string; status: "ok" | "error"; bankName: string; accountNumber: string; accountHolderName: string; message: { type: "error" | "ok"; text: string } | null };
  const [manual, setManual] = useState<ManualState | null>(null);
  const [savingFor, setSavingFor] = useState<string | null>(null);   // 저장 요청이 진행 중인 센터(시작 시점 귀속)
  const [reloadKey, setReloadKey] = useState(0);
  const manualReady = manual !== null && manual.centerId === centerId;
  const manualOk = manualReady && manual.status === "ok";
  const manualLoading = !manualReady;
  const manualSaving = savingFor !== null && savingFor === centerId;
  const bankName = manualOk ? manual.bankName : "";
  const accountNumber = manualOk ? manual.accountNumber : "";
  const accountHolderName = manualOk ? manual.accountHolderName : "";
  const manualMessage = manualReady ? manual.message : null;
  function editManual(field: "bankName" | "accountNumber" | "accountHolderName", v: string) {
    setManual((prev) => (prev && prev.centerId === centerId && prev.status === "ok" ? { ...prev, [field]: v } : prev));
  }

  // Toss 지급대행(준비 중) — 역시 조회한 센터에 귀속
  const [acct, setAcct] = useState<{ centerId: string; account: CenterPayoutAccount | null; error: string | null } | null>(null);
  const acctReady = acct !== null && acct.centerId === centerId;
  const acctLoading = !acctReady;
  const account = acctReady ? acct.account : null;
  const acctError = acctReady ? acct.error : null;

  useEffect(() => {
    (async () => {
      try {
        const list = await fetchMyCenters();
        // 오너인 센터만 이 화면의 대상 — 스태프로만 소속된 센터는 전환 목록에서도 뺀다.
        setCenters(list.filter((c) => c.isOwner));
        if (list.some((c) => c.isOwner)) setCenterId(list.find((c) => c.isOwner)!.id);
        else setLoading(false);
      } catch (e) { setError(errMsg(e)); setLoading(false); }
    })();
  }, []);

  // 조회 2건: effect 안에서 직접 수행(응답 후에만 setState). 센터 변경/재시도/언마운트 시 이전 응답은 버리고, 결과는 조회한 centerId 와 함께 저장한다.
  useEffect(() => {
    if (!centerId) return;
    const cid = centerId;
    let cancelled = false;
    (async () => {
      try {
        const acc = await fetchCenterSettlementAccount(cid);
        if (cancelled) return;
        setManual({ centerId: cid, status: "ok", bankName: acc?.bankName ?? "", accountNumber: acc?.accountNumber ?? "", accountHolderName: acc?.accountHolderName ?? "", message: null });
      } catch (e) {
        if (!cancelled) setManual({ centerId: cid, status: "error", bankName: "", accountNumber: "", accountHolderName: "", message: { type: "error", text: errMsg(e) } });
      }
    })();
    (async () => {
      try {
        const a = await fetchCenterPayoutAccount(cid);
        if (!cancelled) setAcct({ centerId: cid, account: a, error: null });
      } catch (e) {
        if (!cancelled) setAcct({ centerId: cid, account: null, error: errMsg(e) });
      }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [centerId, reloadKey]);

  async function handleSaveManual() {
    // 현재 센터의 조회가 성공한 뒤에만 저장 가능. 저장 요청은 시작 시점의 센터·입력값에 귀속한다.
    if (!centerId || !manualOk || savingFor !== null) return;
    const cid = centerId;
    const values = { bankName, accountNumber, accountHolderName };
    setSavingFor(cid);
    const setMsg = (message: { type: "error" | "ok"; text: string }) =>
      setManual((prev) => (prev && prev.centerId === cid ? { ...prev, message } : prev));   // 센터가 바뀌었으면 새 센터 화면에 반영하지 않는다
    setManual((prev) => (prev && prev.centerId === cid ? { ...prev, message: null } : prev));
    try {
      await saveCenterSettlementAccount(cid, values);
      setMsg({ type: "ok", text: "정산 계좌를 저장했어요." });
    } catch (e) {
      setMsg({ type: "error", text: errMsg(e) });
    } finally {
      setSavingFor(null);
    }
  }

  if (centers.length === 0 && !loading) {
    return (
      <div className="app-shell">
        <div className="back-header">
          <Link className="side" href="/manager" prefetch={false}>‹</Link>
          <div className="title">정산계좌</div>
          <div className="side" />
        </div>
        <div className="daylist-empty" style={{ paddingTop: 80 }}>
          스튜디오 오너만 접근할 수 있는 화면이에요
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <div className="back-header">
        <Link className="side" href="/manager" prefetch={false}>‹</Link>
        <div className="title">정산계좌</div>
        <div className="side" />
      </div>

      {centers.length > 1 && (
        <div className="center-switcher">
          {centers.map((c) => (
            <button key={c.id} className={`center-chip ${c.id === centerId ? "on" : ""}`} onClick={() => setCenterId(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
      )}

      {error && <div className="error-toast">{error}<button onClick={() => setError(null)}>×</button></div>}

      {loading ? (
        <Loading />
      ) : (
        <div className="settings-wrap settlement-workspace">
          <div className="perm-guide" style={{ margin: "0 0 12px" }}>
            회원 결제 대금은 지금 대표 사업자 계좌로 먼저 들어오고, 이 센터로는 별도
            정산됩니다. 아래 계좌를 입력해두시면 대표가 은행 대량이체로 정산할 때
            참고합니다.
          </div>

          <section className="workspace-form-panel">
          <h2 className="menu-section-label">정산 계좌 (수동 정산용)</h2>
          {manualLoading ? (
            <div className="set-row"><div className="set-label">불러오는 중...</div></div>
          ) : !manualOk ? (
            <div className="login-wrap" style={{ padding: "10px 0 20px", alignItems: "stretch" }}>
              {manualMessage && <div className={`auth-msg ${manualMessage.type}`}>{manualMessage.text}</div>}
              <button className="ghost-btn" onClick={() => { setManual(null); setReloadKey((k) => k + 1); }}>다시 불러오기</button>
            </div>
          ) : (
            <div className="login-wrap" style={{ padding: "10px 0 20px", alignItems: "stretch" }}>
              <label htmlFor="settlement-bank">은행명</label>
              <input id="settlement-bank"
                className="input-field" placeholder="은행명 (예: 국민은행)"
                value={bankName} onChange={(e) => editManual("bankName", e.target.value)}
              />
              <label htmlFor="settlement-number">계좌번호</label>
              <input id="settlement-number"
                className="input-field" placeholder="계좌번호" inputMode="numeric"
                value={accountNumber} onChange={(e) => editManual("accountNumber", e.target.value)}
              />
              <label htmlFor="settlement-holder">예금주명</label>
              <input id="settlement-holder"
                className="input-field" placeholder="예금주명"
                value={accountHolderName} onChange={(e) => editManual("accountHolderName", e.target.value)}
              />
              {manualMessage && <div className={`auth-msg ${manualMessage.type}`}>{manualMessage.text}</div>}
              <button className="primary-btn" onClick={handleSaveManual} disabled={manualSaving || !manualOk}>
                {manualSaving ? "저장 중..." : "저장"}
              </button>
            </div>
          )}

          </section>
          <section className="workspace-form-panel">
          <h2 className="menu-section-label">정산 자동화 (Toss 지급대행 — 준비 중)</h2>
          {acctError && <div className="error-toast">{acctError}<button onClick={() => setAcct((p) => (p && p.centerId === centerId ? { ...p, error: null } : p))}>×</button></div>}
          {acctLoading ? (
            <div className="set-row"><div className="set-label">불러오는 중...</div></div>
          ) : !account ? (
            <div className="set-row"><div className="set-label">정산계좌 정보가 아직 없어요</div></div>
          ) : (
            <>
              <div className="set-row">
                <div className="set-label">상태</div>
                <span className={`hist-status s-${
                  account.status === "approved" ? "attended"
                  : account.status === "not_registered" ? "waitlisted"
                  : account.status === "rejected" || account.status === "suspended" ? "cancelled"
                  : "waitlisted"
                }`}>{STATUS_LABEL[account.status]}</span>
              </div>
              {account.bankName && account.bankAccountLast4 && (
                <div className="set-row">
                  <div className="set-label">등록된 계좌</div>
                  <div className="set-inline">{account.bankName} {account.accountHolderName ?? ""} ****{account.bankAccountLast4}</div>
                </div>
              )}
              {account.rejectionReason && (
                <div className="set-row">
                  <div className="set-label">반려 사유</div>
                  <div className="set-inline">{account.rejectionReason}</div>
                </div>
              )}

              <div className="set-row col">
                <div className="set-label">정산계좌 등록</div>
                {PAYOUTS_ENABLED ? (
                  <button className="primary-btn" disabled>등록</button>
                ) : (
                  <>
                    <button className="ghost-btn" disabled>계좌 등록</button>
                    <div className="set-soon-note">
                      정산 자동화 연동 준비 중이에요 — 계약이 확정되면 이 화면에서
                      등록할 수 있어요. 그때까지는 위 &quot;정산 계좌(수동 정산용)&quot;으로
                      운영해주세요.
                    </div>
                  </>
                )}
              </div>
            </>
          )}
          </section>
        </div>
      )}
    </div>
  );
}
