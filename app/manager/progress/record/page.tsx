"use client";

import { errMsg } from "../../../components/errorMessage";
import { buildTree, skillGroups, type TreeNode } from "../../../../lib/progressTree";
import Link from "next/link";
import SheetOverlay from "../../../components/SheetOverlay";

/*
  매니저 - 진도 기록 (2단계)
  - 회원 선택 → 오늘 가르친 기술 여러 개 체크 → 저장
  - 회원의 진도 이력 표시
  - 진도표 관리 권한(customer.progress) 필요
  - 기술 목록은 1단계에서 만든 progress_categories 에서 실제로 불러옴
*/

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Loading from "../../../components/Loading";
import DatePicker from "../../../components/DatePicker";
import { fetchMyCenters, type ManagedCenter } from "../../../../lib/manager";
import {
  fetchCategories,
  fetchProgressMembers, fetchMemberProgress, recordProgress,
  deleteProgressByDate,
  type ProgressRecord,
} from "../../../../lib/progress";
import { canSeeManagerMenu } from "../../../../lib/roles";
import { useMyEffectivePerms } from "../../../components/useMyEffectivePerms";

function todayStr() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
}
function fmtMD(d: string) {
  return d.slice(5).replace("-", "/");
}

export default function ProgressRecordPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ProgressRecordContent />
    </Suspense>
  );
}

function ProgressRecordContent() {
  const [centers, setCenters] = useState<ManagedCenter[]>([]);
  const [centerId, setCenterId] = useState<string | null>(null);
  // 센터 기본 데이터(기술 트리·회원)는 "어느 센터의 결과인지"(centerId)와 함께 보관하고, 현재 센터와 같을 때만 쓴다(센터 전환 직후 이전 센터 값 잔류·늦은 응답 덮어쓰기 방지).
  const [baseRes, setBaseRes] = useState<{ centerId: string; tree: TreeNode[]; members: { profileId: string; name: string }[] } | null>(null);
  const [centersLoaded, setCentersLoaded] = useState(false);
  const searchParams = useSearchParams();
  const preProfile = searchParams.get("profile") ?? "";
  const [chosenProfileId, setChosenProfileId] = useState(preProfile);   // 사용자가 고른(또는 ?profile=) 회원 — 현재 센터 회원 목록에 없으면 쓰지 않는다
  const [historyRes, setHistoryRes] = useState<{ profileId: string; rows: ProgressRecord[] } | null>(null);
  const [historyVersion, setHistoryVersion] = useState(0);   // 저장·삭제 뒤 이력 재조회 트리거
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // 오늘 가르친 기술 선택 상태
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [lessonDate, setLessonDate] = useState(todayStr());
  const [note, setNote] = useState("");
  const [addSheet, setAddSheet] = useState(false);

  function showToast(m: string) { setToast(m); setTimeout(() => setToast(null), 2200); }

  useEffect(() => {
    (async () => {
      try {
        const list = await fetchMyCenters();
        setCenters(list);
        if (list.length > 0) setCenterId(list[0].id);
      } catch (e) { setError(errMsg(e)); }
      finally { setCentersLoaded(true); }
    })();
  }, []);

  function selectCenter(id: string) {
    if (id === centerId) return;
    setCenterId(id);
    setChosenProfileId("");   // 이전 센터의 회원을 새 센터로 끌고 가지 않는다(첫 회원으로 되돌림)
    setSelected(new Set());
    setAddSheet(false);
    setError(null);
  }

  const activeCenter = centers.find((c) => c.id === centerId);

  const myPerms = useMyEffectivePerms(activeCenter, setError);

  const canManageProgress = canSeeManagerMenu(activeCenter?.isOwner ?? false, myPerms, "customer.progress");

  // 센터 기본 데이터: 센터가 바뀌면 이전 요청은 무시(cancelled)하고, 결과는 centerId 와 함께 저장한다.
  useEffect(() => {
    if (!centerId) return;
    let cancelled = false;
    (async () => {
      try {
        const [cats, ms] = await Promise.all([fetchCategories(centerId), fetchProgressMembers(centerId)]);
        if (!cancelled) setBaseRes({ centerId, tree: buildTree(cats), members: ms });
      } catch (e) {
        if (!cancelled) { setError(errMsg(e)); setBaseRes({ centerId, tree: [], members: [] }); }
      }
    })();
    return () => { cancelled = true; };
  }, [centerId]);

  const baseReady = baseRes !== null && baseRes.centerId === centerId;
  const tree = useMemo(() => (baseReady ? baseRes.tree : []), [baseReady, baseRes]);
  const members = useMemo(() => (baseReady ? baseRes.members : []), [baseReady, baseRes]);
  const loading = !centersLoaded || (centerId !== null && !baseReady);
  // 기록 대상 회원: 고른 회원이 "현재 센터 회원 목록"에 있을 때만, 아니면 첫 회원.
  const profileId = members.some((m) => m.profileId === chosenProfileId) ? chosenProfileId : (members[0]?.profileId ?? "");

  // 회원 진도 이력: 회원이 바뀌거나 저장·삭제(historyVersion)로 갱신될 때 조회하고, 늦게 도착한 이전 회원 응답은 버린다.
  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    (async () => {
      try {
        const rows = await fetchMemberProgress(profileId);
        if (!cancelled) setHistoryRes({ profileId, rows });
      } catch (e) { if (!cancelled) setError(errMsg(e)); }
    })();
    return () => { cancelled = true; };
  }, [profileId, historyVersion]);

  const history = useMemo(() => (historyRes && historyRes.profileId === profileId ? historyRes.rows : []), [historyRes, profileId]);

  function toggleSkill(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  async function handleSave() {
    if (!profileId) { setError("회원을 선택해주세요"); return; }
    if (selected.size === 0) { setError("가르친 기술을 1개 이상 선택해주세요"); return; }
    setBusy(true);
    try {
      // 같은 날짜 기존 기록을 지우고 다시 기록 → 수정/중복방지
      await deleteProgressByDate(profileId, lessonDate);
      await recordProgress(profileId, Array.from(selected), lessonDate, note.trim() || null);
      showToast("진도를 기록했어요");
      setSelected(new Set());
      setNote("");
      setAddSheet(false);
      setHistoryVersion((v) => v + 1);
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  // 날짜별 카드: 삭제 (그 날 전체)
  async function handleDeleteDate(date: string) {
    if (!(await globalThis.appConfirm(`${fmtMD(date)} 진도 기록을 삭제할까요?`))) return;
    setBusy(true);
    try { await deleteProgressByDate(profileId, date); showToast("삭제했어요"); setHistoryVersion((v) => v + 1); }
    catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  // 진도 추가 시트 열기 (새 기록)
  function openAddSheet() {
    setSelected(new Set());
    setNote("");
    setLessonDate(todayStr());
    setAddSheet(true);
  }

  // 날짜별 카드: 수정 (그 날 내용을 입력 시트로 불러오기)
  function handleEditDate(date: string, recs: ProgressRecord[]) {
    setLessonDate(date);
    setSelected(new Set(recs.map((r) => r.categoryId)));
    const noteRec = recs.find((r) => r.note);
    setNote(noteRec?.note ?? "");
    setAddSheet(true);
  }

  // 이력을 날짜별로 묶기
  const historyByDate: Record<string, ProgressRecord[]> = {};
  for (const r of history) {
    (historyByDate[r.lessonDate] ??= []).push(r);
  }

  const sg = skillGroups(tree);

  if (centers.length === 0 && !loading) {
    return (
      <div className="app-shell">
        <div className="back-header">
          <Link className="side" href="/manager" prefetch={false}>‹</Link>
          <div className="title">진도 기록</div>
          <div className="side" />
        </div>
        <div className="daylist-empty" style={{ paddingTop: 80 }}>운영 중인 센터가 없어요</div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {toast && <div className="toast">{toast}</div>}

      <div className="back-header">
        <Link className="side" href="/manager" prefetch={false}>‹</Link>
        <div className="title">진도 기록</div>
        <Link className="header-action" href="/manager/progress" prefetch={false}>기술 목록</Link>
      </div>

      {centers.length > 1 && (
        <div className="center-switcher">
          {centers.map((c) => (
            <button key={c.id} className={`center-chip ${c.id === centerId ? "on" : ""}`} onClick={() => selectCenter(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
      )}

      {error && <div className="auth-msg error" style={{ margin: "8px 20px" }}>{error}</div>}

      {loading ? (
        <Loading />
      ) : tree.length === 0 ? (
        <div className="daylist-empty" style={{ paddingTop: 40 }}>
          먼저 분류와 기술 목록을 만들어주세요<br />
          <Link href="/manager/progress" className="more-link" style={{ display: "inline-block", marginTop: 8 }} prefetch={false}>진도표 기술 목록 ›</Link>
        </div>
      ) : (
        <>
          {/* 회원 선택 */}
          <section className="progress-member-panel">
          <div className="menu-section-label">기록할 회원</div>
          <div className="progress-member-select">
            <select className="input-field" value={profileId} onChange={(e) => setChosenProfileId(e.target.value)}>
              {members.length === 0 && <option value="">회원이 없어요</option>}
              {members.map((m) => <option key={m.profileId} value={m.profileId}>{m.name}</option>)}
            </select>
          </div>
          {canManageProgress && (
            <button className="outline-action progress-add-record" disabled={!profileId} onClick={openAddSheet}>진도 기록 추가</button>
          )}
          </section>

          <div className="divider" />

          {/* 진도 이력 (메인) */}
          <div className="menu-section-label">진도 이력</div>
          {history.length === 0 ? (
            <div className="daylist-empty" style={{ paddingTop: 20 }}>아직 기록이 없어요</div>
          ) : (
            <div className="prog-hist">
              {Object.entries(historyByDate).map(([date, recs]) => (
                <div key={date} className="prog-hist-day">
                  <div className="prog-hist-line">
                    <span className="prog-hist-date">{fmtMD(date)}</span>
                    <span className="prog-hist-skills-inline">
                      {recs.map((r) => (
                        <span key={r.id} className="skill-tag">{r.skillName}</span>
                      ))}
                    </span>
                  </div>
                  {[...new Set(recs.filter((r) => r.note).map((r) => r.note))].map((note, ni) => (
                    <div key={ni} className="prog-hist-note">{note}</div>
                  ))}
                  {canManageProgress && (
                    <div className="prog-hist-actions row-actions">
                      <button className="quiet-action" onClick={() => handleEditDate(date, recs)}>수정</button>
                      <button className="quiet-action danger" disabled={busy} onClick={() => handleDeleteDate(date)}>삭제</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          <div style={{ height: 40 }} />
        </>
      )}

      {/* 진도 기록 입력 시트 */}
      {addSheet && (
        <SheetOverlay className="sheet-overlay" onClick={() => setAddSheet(false)}>
          <div className="sheet prog-add-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-title">진도 기록</div>

            <div className="menu-section-label" style={{ padding: "4px 0 6px" }}>수업 날짜</div>
            <DatePicker value={lessonDate} onChange={setLessonDate} label="수업일 선택" />

            <div className="menu-section-label" style={{ padding: "12px 0 6px" }}>가르친 기술 (여러 개 가능)</div>
            <div className="prog-rec-wrap" style={{ padding: 0, maxHeight: 240, overflowY: "auto" }}>
              {sg.groups.map((g) => (
                <div key={g.skills[0].id} className="prog-rec-group">
                  <div className="prog-rec-top">{g.path.join(" › ")}</div>
                  <div className="prog-rec-skills">
                    {g.skills.map((c) => (
                      <button key={c.id} className={`skill-chip ${selected.has(c.id) ? "on" : ""}`} onClick={() => toggleSkill(c.id)}>
                        {c.name}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {sg.groups.length === 0 && (
                <div className="prog-rec-empty">기록할 기술이 없어요. 기술 목록에서 분류 아래에 기술을 추가해주세요.</div>
              )}
            </div>

            <div className="menu-section-label" style={{ padding: "12px 0 6px" }}>메모 (선택)</div>
            <input className="input-field" placeholder="예: 왈츠점프 약간 애매함" value={note} onChange={(e) => setNote(e.target.value)} />

            <div className="add-profile-actions" style={{ marginTop: 14 }}>
              <button className="ghost-btn" onClick={() => setAddSheet(false)}>취소</button>
              <button className="primary-btn" disabled={busy || selected.size === 0} onClick={handleSave}>
                {busy ? "저장 중..." : selected.size === 0 ? "기술 선택" : `${selected.size}개 기록`}
              </button>
            </div>
          </div>
        </SheetOverlay>
      )}
    </div>
  );
}
