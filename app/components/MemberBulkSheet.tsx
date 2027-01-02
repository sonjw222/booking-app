"use client";

/* 선택한 회원의 등급·상태 일괄 변경. 미리보기(바뀌는 인원) → 확인 → 결과(실패 목록). 등급은 되돌리기 가능. */

import { useState } from "react";
import SheetOverlay from "./SheetOverlay";
import { runBulk, type BulkFailure } from "../../lib/memberBulk";
import { updateMemberGrade, updateMemberStatus, type CenterMember, type Grade } from "../../lib/members";

type Status = "active" | "expired" | "dormant";
const STATUS_LABEL: Record<Status, string> = { active: "활성", expired: "만료", dormant: "휴면" };
type Change = { kind: "grade"; gradeId: string | null; label: string } | { kind: "status"; status: Status; label: string };
type Result = { change: Change; done: CenterMember[]; failed: BulkFailure<CenterMember>[]; undone?: boolean };

export default function MemberBulkSheet({ targets, grades, onClose, onChanged }: {
  targets: CenterMember[]; grades: Grade[]; onClose: () => void; onChanged: () => void;
}) {
  const [change, setChange] = useState<Change | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const affected = !change ? [] : targets.filter((m) => change.kind === "grade" ? (m.gradeId ?? null) !== change.gradeId : m.status !== change.status);
  const apply = (m: CenterMember, c: Change) => c.kind === "grade" ? updateMemberGrade(m.id, c.gradeId) : updateMemberStatus(m.id, c.status);

  async function execute() {
    if (!change || busy || affected.length === 0) return;
    if (!window.confirm(`${affected.length}명의 ${change.label}(으)로 바꿀까요?`)) return;
    setBusy(true);
    const r = await runBulk(affected, (m) => apply(m, change));
    setResult({ change, ...r });
    setBusy(false);
    onChanged();
  }

  async function undoGrade() {
    if (!result || busy) return;
    setBusy(true);
    const r = await runBulk(result.done, (m) => updateMemberGrade(m.id, m.gradeId ?? null));
    setResult({ ...result, done: r.done, failed: r.failed, undone: true });
    setBusy(false);
    onChanged();
  }

  const close = () => { if (!busy) onClose(); };

  return (
    <SheetOverlay className="sheet-overlay" onClick={close} swipeDismiss={!busy}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-title">{targets.length}명 일괄 변경</div>
        {!result ? (
          <>
            <div>
              <button type="button" className={`filter-chip ${change?.kind === "grade" && !change.gradeId ? "on" : ""}`} disabled={busy}
                onClick={() => setChange({ kind: "grade", gradeId: null, label: "등급 없음" })}>등급 없음</button>
              {grades.map((g) => (
                <button type="button" key={g.id} className={`filter-chip ${change?.kind === "grade" && change.gradeId === g.id ? "on" : ""}`} disabled={busy}
                  onClick={() => setChange({ kind: "grade", gradeId: g.id, label: `등급 '${g.name}'` })}>{g.name}</button>
              ))}
            </div>
            <div>
              {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
                <button type="button" key={s} className={`filter-chip ${change?.kind === "status" && change.status === s ? "on" : ""}`} disabled={busy}
                  onClick={() => setChange({ kind: "status", status: s, label: `상태 '${STATUS_LABEL[s]}'` })}>{STATUS_LABEL[s]}</button>
              ))}
            </div>
            {change && <p>{affected.length}명이 바뀌고 {targets.length - affected.length}명은 이미 같아요.</p>}
            {change?.kind === "status" && <p>상태 변경은 한 번에 되돌릴 수 없어요. 휴면을 풀면 기간권 만료일이 늘어나요.</p>}
            <button type="button" className="primary-btn" disabled={busy || affected.length === 0} onClick={execute}>{busy ? "바꾸는 중…" : "변경"}</button>
          </>
        ) : (
          <>
            <p role="status">{result.undone ? "되돌림" : "변경"} 성공 {result.done.length}명 · 실패 {result.failed.length}명</p>
            <ul>{result.failed.map((f) => <li key={f.item.id}>{f.item.name}: {f.message}</li>)}</ul>
            {result.change.kind === "grade" && !result.undone && result.done.length > 0 && (
              <button type="button" className="quiet-action" disabled={busy} onClick={undoGrade}>등급 되돌리기</button>
            )}
            <button type="button" className="primary-btn" disabled={busy} onClick={close}>닫기</button>
          </>
        )}
      </div>
    </SheetOverlay>
  );
}
