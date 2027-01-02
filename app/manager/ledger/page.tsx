"use client";

/* 매니저 - 운영 장부 내려받기. NEXT_PUBLIC_LEDGER_EXPORT_ENABLED 가 "true" 일 때만 열린다(기본 OFF, 메뉴 링크 없음). */

import { useEffect, useState } from "react";
import Loading from "../../components/Loading";
import { errMsg } from "../../components/errorMessage";
import { useLatestRequest } from "../../components/useLatestRequest";
import { fetchMyCenters, type ManagedCenter } from "../../../lib/manager";
import { useCenterPermissionGate } from "../../../lib/permissionGate";
import { csvDateStamp, exportCsvFile, safeFileName } from "../../../lib/csv";
import { LEDGER_EXPORT_ENABLED, buildPassesLedger, buildReservationsLedger, type Ledger } from "../../../lib/ledgerExport";

export default function LedgerPage() {
  const [centers, setCenters] = useState<ManagedCenter[] | null>(null);
  const [centerId, setCenterId] = useState("");
  const [from, setFrom] = useState(() => csvDateStamp().slice(0, 8) + "01");
  const [to, setTo] = useState(() => csvDateStamp());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const latest = useLatestRequest();
  const reservationsGate = useCenterPermissionGate(centers ?? [], centerId, "customer.member.view");
  const passesGate = useCenterPermissionGate(centers ?? [], centerId, "customer.member.pass_detail");

  useEffect(() => {
    if (!LEDGER_EXPORT_ENABLED) return;
    fetchMyCenters()
      .then((list) => { const active = list.filter((c) => c.status === "active"); setCenters(active); setCenterId(active[0]?.id ?? ""); })
      .catch((e) => { setError(errMsg(e)); setCenters([]); });
  }, []);

  async function download(label: string, build: () => Promise<Ledger>) {
    if (busy) return;
    const isCurrent = latest.start();
    const center = centers?.find((c) => c.id === centerId)?.name ?? "";
    setBusy(true); setError(""); setMessage("");
    try {
      const ledger = await build();
      if (!isCurrent()) return;   // 센터를 바꾼 뒤 이전 센터 자료를 저장하지 않는다
      if (ledger.count === 0) { setMessage("내보낼 내용이 없어요"); return; }
      const saved = await exportCsvFile(ledger.csv, `${safeFileName(center)}_${label}_${csvDateStamp()}.csv`);
      if (saved !== "cancelled") setMessage(`${ledger.count}건을 내보냈어요 (${ledger.summary})`);
    } catch (e) { if (isCurrent()) setError(errMsg(e)); }
    finally { if (isCurrent()) setBusy(false); }
  }

  if (!LEDGER_EXPORT_ENABLED) return <div className="app-shell"><h1>운영 장부</h1><p>아직 사용할 수 없는 기능이에요.</p></div>;
  if (centers === null) return <div className="app-shell"><Loading /></div>;

  return (
    <div className="app-shell">
      <h1>운영 장부</h1>
      <label>
        센터
        <select value={centerId} onChange={(e) => { latest.cancel(); setBusy(false); setMessage(""); setError(""); setCenterId(e.target.value); }}>
          {centers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label>시작일 <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
      <label>종료일 <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      <button type="button" disabled={busy || reservationsGate !== "allowed"}
        onClick={() => download("예약출석", () => buildReservationsLedger(centerId, from, to))}>예약·출석 장부</button>
      <button type="button" disabled={busy || passesGate !== "allowed"}
        onClick={() => download("수강권현황", () => buildPassesLedger(centerId, csvDateStamp()))}>수강권 현황(오늘 기준)</button>
      {busy && <Loading />}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
