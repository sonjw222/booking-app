"use client";

/*
  매니저 - 회원·수강권 가져오기(CSV). 서버 기능 스위치가 꺼져 있으면(기본) 안내만 보여준다.
  파일 선택 → 미리보기(서버에서 실제처럼 검증 후 되돌림) → 확인 → 실행 → 결과 내려받기.
*/

import { useCallback, useEffect, useState } from "react";
import Loading from "../../../components/Loading";
import { errMsg } from "../../../components/errorMessage";
import { useLatestRequest } from "../../../components/useLatestRequest";
import { fetchMyCenters, type ManagedCenter } from "../../../../lib/manager";
import { csvDateStamp, exportCsvFile } from "../../../../lib/csv";
import {
  IMPORT_STATUS_LABEL, MAX_IMPORT_FILE_BYTES, buildImport, decodeCsv, fetchImportProducts, importResultCsv,
  importTemplateCsv, isImportEnabled, parseCsv, runImport,
  type ImportMember, type ImportResult, type RowError,
} from "../../../../lib/memberImport";

type Loaded = { members: ImportMember[]; errors: RowError[]; requestKey: string };

export default function MemberImportPage() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [centers, setCenters] = useState<ManagedCenter[]>([]);
  const [centerId, setCenterId] = useState("");
  const [reason, setReason] = useState("기존 회원 이전");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const latest = useLatestRequest();

  useEffect(() => {
    (async () => {
      try {
        const on = await isImportEnabled();
        if (on) {
          const list = (await fetchMyCenters()).filter((c) => c.status === "active");
          setCenters(list);
          setCenterId(list[0]?.id ?? "");
        }
        setEnabled(on);
      } catch (e) { setError(errMsg(e)); setEnabled(false); }
    })();
  }, []);

  const reset = useCallback(() => { latest.cancel(); setLoaded(null); setResult(null); setError(""); setBusy(false); }, [latest]);

  async function onFile(file: File | undefined) {
    reset();
    if (!file) return;
    const isCurrent = latest.start();
    setBusy(true);
    try {
      if (file.size > MAX_IMPORT_FILE_BYTES) throw new Error("파일이 너무 커요. 1MB 이하로 나눠주세요");
      const table = parseCsv(decodeCsv(await file.arrayBuffer()));
      const parsed = buildImport(table, await fetchImportProducts(centerId));
      const next = { ...parsed, requestKey: crypto.randomUUID() };
      const preview = parsed.members.length ? await runImport(centerId, parsed.members, reason, next.requestKey, true) : { dryRun: true, replayed: false, rows: [] };
      if (!isCurrent()) return;
      setLoaded(next); setResult(preview);
    } catch (e) { if (isCurrent()) setError(errMsg(e)); }
    finally { if (isCurrent()) setBusy(false); }
  }

  async function execute() {
    if (!loaded || busy) return;
    const count = result?.rows.filter((r) => r.status === "created" || r.status === "matched").length ?? 0;
    const name = centers.find((c) => c.id === centerId)?.name ?? "";
    if (!window.confirm(`${name}에 ${count}명을 가져올까요? 되돌리려면 하나씩 정리해야 해요.`)) return;
    const isCurrent = latest.start();
    setBusy(true); setError("");
    try {
      // 같은 requestKey 로 다시 눌러도(응답 유실 포함) 한 번만 반영된다.
      const done = await runImport(centerId, loaded.members, reason, loaded.requestKey, false);
      if (isCurrent()) setResult(done);
    } catch (e) { if (isCurrent()) setError(errMsg(e)); }
    finally { if (isCurrent()) setBusy(false); }
  }

  async function save(csv: string, filename: string) {
    try { await exportCsvFile(csv, filename); } catch (e) { setError(errMsg(e)); }
  }

  if (enabled === null) return <div className="app-shell"><Loading /></div>;
  if (!enabled) {
    return (
      <div className="app-shell">
        <h1>회원 가져오기</h1>
        <p>아직 사용할 수 없는 기능이에요.</p>
        {error && <p role="alert">{error}</p>}
      </div>
    );
  }

  const done = !!result && !result.dryRun;
  const byStatus = (s: keyof typeof IMPORT_STATUS_LABEL) => result?.rows.filter((r) => r.status === s).length ?? 0;
  const runnable = byStatus("created") + byStatus("matched");

  return (
    <div className="app-shell">
      <h1>회원 가져오기</h1>
      <label>
        센터
        <select value={centerId} disabled={busy} onChange={(e) => { reset(); setCenterId(e.target.value); }}>
          {centers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label>
        이전 사유
        <input value={reason} maxLength={200} disabled={busy} onChange={(e) => setReason(e.target.value)} />
      </label>
      <button type="button" onClick={() => save(importTemplateCsv(), "회원가져오기_양식.csv")}>양식 내려받기</button>
      <label>
        CSV 파일
        <input type="file" accept=".csv,text/csv" disabled={busy || !centerId || !reason.trim()}
          onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      {busy && <Loading />}
      {error && <p role="alert">{error}</p>}
      {loaded && result && (
        <section>
          <h2>{done ? "가져오기 결과" : "미리보기 (아직 저장하지 않았어요)"}</h2>
          <p>새 회원 {byStatus("created")} · 기존 회원 {byStatus("matched")} · 중복 후보 {byStatus("duplicate")} · 오류 {byStatus("error") + loaded.errors.length}</p>
          <ul>
            {loaded.errors.map((e) => <li key={`e${e.line}`}>{e.line}번 줄: {e.message}</li>)}
            {result.rows.filter((r) => r.status === "error" || r.status === "duplicate").map((r) => (
              <li key={r.row}>{r.row}번 줄 {IMPORT_STATUS_LABEL[r.status]}: {r.message}</li>
            ))}
          </ul>
          {!done && <button type="button" disabled={busy || runnable === 0} onClick={execute}>{runnable}명 가져오기</button>}
          <button type="button" onClick={() => save(importResultCsv(loaded.members, result, loaded.errors), `회원가져오기_결과_${csvDateStamp()}.csv`)}>결과 내려받기</button>
        </section>
      )}
    </div>
  );
}
