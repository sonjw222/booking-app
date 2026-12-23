"use client";

import { errMsg } from "../../components/errorMessage";
import SheetOverlay from "../../components/SheetOverlay";

/*
  매니저 - 공지사항
  - 자기 센터 공지 작성 (제목 + 서식 본문 + 사진)
  - 목록 / 수정 / 삭제
  - 작성 시 관계된 회원 전원에게 알림 발송 (create_announcement RPC)
*/

import { useEffect, useRef, useState } from "react";
import { fetchMyCenters, type ManagedCenter } from "../../../lib/manager";
import {
  fetchCenterAnnouncements, createAnnouncement, updateAnnouncement,
  deleteAnnouncement, uploadAnnouncementPhoto, announcementPhotoUrl,
  type Announcement,
} from "../../../lib/announcements";
import Loading from "../../components/Loading";
import RichTextEditor from "../../components/RichTextEditor";
import { ZoomableImage } from "../../components/ImageViewer";
import { canSeeManagerMenu } from "../../../lib/roles";
import { useMyEffectivePerms } from "../../components/useMyEffectivePerms";

export default function ManagerAnnouncementsPage() {
  const [centers, setCenters] = useState<ManagedCenter[]>([]);
  const [centerId, setCenterId] = useState<string | null>(null);
  // 공지 목록은 조회한 센터(centerId)에 귀속한다 — 현재 센터와 다르면 표시·수정·삭제하지 않는다(센터 전환 중 이전 센터 공지가 잠깐 보이거나 잘못 수정·삭제되는 경로 차단).
  const [listState, setListState] = useState<{ centerId: string; rows: Announcement[]; failed: boolean } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);   // 센터 목록 조회 중
  const activeCenterRef = useRef<string | null>(null);   // 비동기 완료 시점에 "아직 같은 센터를 보고 있는가" 판단용(토스트·오류가 새 센터 화면을 오염시키지 않게)
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // 작성/수정 시트
  const [sheet, setSheet] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [align, setAlign] = useState<"left" | "center" | "right">("left");
  const [fontSize, setFontSize] = useState(15);
  const [photos, setPhotos] = useState<string[]>([]);
  const [pinned, setPinned] = useState(false);
  const [uploading, setUploading] = useState(false);

  function showToast(m: string) { setToast(m); setTimeout(() => setToast(null), 2200); }

  // 센터 목록은 한 번만 조회(센터 전환마다 다시 받지 않는다).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const cs = await fetchMyCenters();
        if (cancelled) return;
        setCenters(cs);
        const cid = cs[0]?.id ?? null;
        activeCenterRef.current = cid;
        setCenterId(cid);
      } catch (e) {
        if (!cancelled) setError(errMsg(e) || "불러오지 못했어요");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // 선택한 센터의 공지 조회: 센터 변경/재시도/언마운트 시 이전 응답은 버리고, 결과는 조회한 centerId 와 함께 저장한다.
  useEffect(() => {
    if (!centerId) return;
    const cid = centerId;
    let cancelled = false;
    (async () => {
      try {
        const rows = await fetchCenterAnnouncements(cid);
        if (!cancelled) setListState({ centerId: cid, rows, failed: false });
      } catch (e) {
        if (!cancelled) { setListState({ centerId: cid, rows: [], failed: true }); setError(errMsg(e) || "불러오지 못했어요"); }
      }
    })();
    return () => { cancelled = true; };
  }, [centerId, reloadKey]);
  const list = listState !== null && listState.centerId === centerId ? listState : null;
  const listLoading = centerId !== null && list === null;

  function switchCenter(id: string) {
    if (id === centerId) return;
    activeCenterRef.current = id;
    setSheet(false); setEditingId(null);   // 이전 센터용 작성/수정 시트를 닫는다
    setError(null);
    setCenterId(id);
  }

  const activeCenter = centers.find((c) => c.id === centerId);

  const myPerms = useMyEffectivePerms(activeCenter, setError);

  function canDo(key: string): boolean {
    return canSeeManagerMenu(activeCenter?.isOwner ?? false, myPerms, key);
  }
  const canWriteAnnouncement = canDo("board.notice.write");
  const canDeleteAnnouncement = canDo("board.notice.delete");

  async function reloadList(cid: string) {
    try { const rows = await fetchCenterAnnouncements(cid); setListState({ centerId: cid, rows, failed: false }); } catch { /* 무시 */ }   // 조회한 센터에 귀속 — 이미 다른 센터를 보고 있으면 표시되지 않는다
  }
  const sameCenter = (cid: string) => activeCenterRef.current === cid;

  function openNew() {
    setEditingId(null);
    setTitle(""); setBody(""); setAlign("left"); setFontSize(15);
    setPhotos([]); setPinned(false);
    setSheet(true);
  }

  function openEdit(a: Announcement) {
    setEditingId(a.id);
    setTitle(a.title); setBody(a.body); setAlign("left"); setFontSize(15);
    setPhotos(a.photos ?? []); setPinned(a.pinned);
    setSheet(true);
  }

  async function handleSave() {
    if (!centerId) return;
    if (!title.trim()) { setError("제목을 입력해주세요"); return; }
    const plain = body.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
    if (!plain && photos.length === 0) { setError("내용이나 사진을 넣어주세요"); return; }
    const cid = centerId;   // 저장 요청은 시작 시점의 센터에만 귀속
    setBusy(true); setError(null);
    try {
      if (editingId) {
        await updateAnnouncement(editingId, title.trim(), body, photos, pinned);
        if (sameCenter(cid)) showToast("공지를 수정했어요");
      } else {
        await createAnnouncement(cid, title.trim(), body, photos, pinned);
        if (sameCenter(cid)) showToast("공지를 등록하고 회원에게 알렸어요");
      }
      if (sameCenter(cid)) setSheet(false);
      await reloadList(cid);
    } catch (e) { if (sameCenter(cid)) setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  async function handleDelete(id: string) {
    if (!(await globalThis.appConfirm("이 공지를 삭제할까요?"))) return;
    const cid = centerId;   // 삭제 요청도 시작 시점의 센터에 귀속(목록은 현재 센터 것만 표시되므로 id 는 그 센터의 공지)
    setBusy(true);
    try {
      await deleteAnnouncement(id);
      if (cid && sameCenter(cid)) showToast("공지를 삭제했어요");
      if (cid) await reloadList(cid);
    } catch (e) { if (!cid || sameCenter(cid)) setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  async function handlePhotoPick(file: File) {
    setUploading(true);
    try {
      const path = await uploadAnnouncementPhoto(file);
      setPhotos((prev) => [...prev, path]);
    } catch (e) { setError(errMsg(e)); }
    finally { setUploading(false); }
  }

  if (loading) return <Loading />;

  return (
    <div className="app-shell">
      <div className="header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div className="title" style={{ fontSize: 20, fontWeight: 800 }}>공지사항</div>
        {canWriteAnnouncement && (
          <button className="primary-btn" style={{ width: "auto", padding: "8px 14px", fontSize: 13 }} onClick={openNew}>
            + 새 공지
          </button>
        )}
      </div>

      {centers.length > 1 && (
        <div className="chip-row" style={{ padding: "0 20px 10px", display: "flex", gap: 8, flexWrap: "wrap" }}>
          {centers.map((c) => (
            <button key={c.id}
              className={`filter-chip ${c.id === centerId ? "on" : ""}`}
              onClick={() => switchCenter(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
      )}

      {error && <div className="auth-msg error" style={{ margin: "0 20px 10px" }}>{error}</div>}

      {listLoading ? (
        <Loading />
      ) : list?.failed ? (
        <div className="empty-note" style={{ padding: "40px 20px", textAlign: "center", color: "var(--text-dim)" }}>
          공지를 불러오지 못했어요
          <div><button className="ghost-btn" style={{ marginTop: 12 }} onClick={() => { setListState(null); setError(null); setReloadKey((k) => k + 1); }}>다시 불러오기</button></div>
        </div>
      ) : (list?.rows ?? []).length === 0 ? (
        <div className="empty-note" style={{ padding: "40px 20px", textAlign: "center", color: "var(--text-dim)" }}>
          아직 공지가 없어요. 첫 공지를 올려보세요!
        </div>
      ) : (
        <div className="announce-list" style={{ padding: "0 20px" }}>
          {(list?.rows ?? []).map((a) => (
            <div key={a.id} className="announce-item">
              <div className="announce-head">
                {a.pinned && <span className="announce-pin">고정</span>}
                <span className="announce-title">{a.title}</span>
                <span className="announce-date">{a.createdAt}</span>
              </div>
              <div className="announce-body" dangerouslySetInnerHTML={{ __html: a.body }} />
              {a.photos && a.photos.length > 0 && (
                <div className="review-photos">
                  {a.photos.map((ph, i) => (
                    <ZoomableImage
                      key={i} className="review-photo" src={announcementPhotoUrl(ph) ?? ""}
                      group={a.photos!.map((p) => announcementPhotoUrl(p) ?? "")} groupIndex={i}
                    />
                  ))}
                </div>
              )}
              {(canWriteAnnouncement || canDeleteAnnouncement) && (
                <div className="review-actions">
                  {canWriteAnnouncement && (
                    <button className="review-edit" disabled={busy} onClick={() => openEdit(a)}>수정</button>
                  )}
                  {canDeleteAnnouncement && (
                    <button className="review-del" disabled={busy} onClick={() => handleDelete(a.id)}>삭제</button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 작성/수정 시트 */}
      {sheet && (
        <SheetOverlay className="sheet-overlay" onClick={() => setSheet(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-title">{editingId ? "공지 수정" : "새 공지"}</div>

            {editingId && (
              // 수정은 공지 본문만 바꾼다. 등록 때 이미 보낸 알림(알림함의 제목·내용)은 그대로 남는다.
              <div className="perm-guide" style={{ margin: "0 0 10px" }}>공지를 수정해도 <b>이미 보낸 알림의 제목·내용은 바뀌지 않아요.</b> 회원이 공지를 열면 수정된 내용이 보여요.</div>
            )}
            <div className="menu-section-label" style={{ padding: "4px 0 6px" }}>제목</div>
            <input className="input-field" aria-label="공지 제목" placeholder="공지 제목"
              value={title} onChange={(e) => setTitle(e.target.value)} />

            <div className="menu-section-label" style={{ padding: "12px 0 6px" }}>내용</div>
            <RichTextEditor
              html={body} align={align} fontSize={fontSize}
              onChangeHtml={setBody} onChangeAlign={setAlign} onChangeFontSize={setFontSize}
            />

            <div className="menu-section-label" style={{ padding: "12px 0 6px" }}>사진 (선택, 여러 장)</div>
            <div className="rv-photo-add">
              {photos.map((ph, i) => (
                <div key={i} className="rv-photo-thumb">
                  <img src={announcementPhotoUrl(ph) ?? ""} alt="" loading="lazy" decoding="async" />
                  <button className="rv-photo-del" onClick={() => setPhotos((prev) => prev.filter((_, x) => x !== i))}>×</button>
                </div>
              ))}
              <label className="rv-photo-btn">
                {uploading ? "…" : "+"}
                <input type="file" accept="image/*" hidden onChange={async (e) => {
                  const f = e.target.files?.[0]; if (!f) return;
                  await handlePhotoPick(f);
                  e.target.value = "";
                }} />
              </label>
            </div>

            <label className="announce-pin-toggle" style={{ display: "flex", alignItems: "center", gap: 8, margin: "14px 0 0", fontSize: 13.5 }}>
              <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
              상단에 고정
            </label>

            <div className="add-profile-actions" style={{ marginTop: 16 }}>
              <button className="ghost-btn" onClick={() => setSheet(false)}>취소</button>
              <button className="primary-btn" disabled={busy || !canWriteAnnouncement} onClick={handleSave}>
                {busy ? "저장 중..." : (editingId ? "수정" : "등록하고 알림 보내기")}
              </button>
            </div>
          </div>
        </SheetOverlay>
      )}

      {toast && <div className="toast">{toast}</div>}
      <div style={{ height: 20 }} />
    </div>
  );
}
