"use client";

import { errMsg } from "../../components/errorMessage";
import Link from "next/link";
import SheetOverlay from "../../components/SheetOverlay";

/*
  매니저 - 룸(장소) 관리
  - 센터가 사용하는 강습 공간 추가/수정/삭제
  - 수업 등록 시 이 룸 목록에서 선택
*/

import { useCallback, useEffect, useState } from "react";
import { fetchMyCenters, type ManagedCenter } from "../../../lib/manager";
import { fetchRooms, addRoom, updateRoom, deleteRoom, type Room } from "../../../lib/rooms";
import Loading from "../../components/Loading";
import MapPicker from "../center-info/MapPicker";
import MapPreview from "../../components/MapPreview";
import { canSeeManagerMenu } from "../../../lib/roles";
import { useMyEffectivePerms } from "../../components/useMyEffectivePerms";
import { useLatestRequest } from "../../components/useLatestRequest";
import { useResetOnChange } from "../../components/useResetOnChange";

export default function RoomsPage() {
  const [centers, setCenters] = useState<ManagedCenter[]>([]);
  const [centerId, setCenterId] = useState<string | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // 추가/수정 시트
  const [editing, setEditing] = useState<Room | null>(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [memo, setMemo] = useState("");
  const [address, setAddress] = useState("");
  const [detailAddress, setDetailAddress] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [mapPicker, setMapPicker] = useState(false);

  function showToast(m: string) { setToast(m); setTimeout(() => setToast(null), 2000); }

  useEffect(() => {
    (async () => {
      try {
        const list = await fetchMyCenters();
        setCenters(list);
        if (list.length > 0) setCenterId(list[0].id);
        else setLoading(false);
      } catch (e) { setError(errMsg(e)); setLoading(false); }
    })();
  }, []);

  const activeCenter = centers.find((c) => c.id === centerId);

  const myPerms = useMyEffectivePerms(activeCenter, setError);

  const canManageRooms = canSeeManagerMenu(activeCenter?.isOwner ?? false, myPerms, "facility.room");

  // Issue #274 Batch 3 — 센터가 바뀔 때의 "불러오는 중" 표시는 렌더 중에 바로 켜고(이전 센터 목록이 한 프레임도 보이지 않음), 조회 결과는 가장 최근 요청의 것만 반영한다(늦은 이전 센터 응답 무시).
  const latest = useLatestRequest();
  const fetchData = useCallback(() => {
    if (!centerId) return Promise.resolve();
    const current = latest.start();
    return fetchRooms(centerId)
      .then((list) => { if (current()) setRooms(list); })
      .catch((e) => { if (current()) setError(errMsg(e)); })
      .finally(() => { if (current()) setLoading(false); });
  }, [centerId, latest]);
  // 수동 재조회(저장·삭제 후 호출부) — 예전 load() 와 같은 동작(로딩 표시 → 오류 초기화 → 조회).
  const load = useCallback(async () => {
    if (!centerId) return;
    setLoading(true); setError(null);
    await fetchData();
  }, [centerId, fetchData]);
  useResetOnChange([centerId], () => { if (centerId) { setLoading(true); setError(null); } });
  useEffect(() => { void fetchData(); return () => latest.cancel(); }, [fetchData, latest]);

  function openAdd() { setAdding(true); setEditing(null); setName(""); setMemo(""); setAddress(""); setDetailAddress(""); setLat(null); setLng(null); }
  function openEdit(r: Room) { setEditing(r); setAdding(false); setName(r.name); setMemo(r.memo ?? ""); setAddress(r.address ?? ""); setDetailAddress(r.detailAddress ?? ""); setLat(r.latitude); setLng(r.longitude); }
  function closeSheet() { setAdding(false); setEditing(null); }

  async function handleSave() {
    if (!name.trim()) { setError("룸 이름을 입력해주세요"); return; }
    if (!centerId) return;
    setBusy(true);
    try {
      const input = { name: name.trim(), memo: memo.trim(), address: address.trim(), detailAddress: detailAddress.trim(), latitude: lat, longitude: lng };
      if (editing) { await updateRoom(editing.id, input); showToast("룸을 수정했어요"); }
      else { await addRoom(centerId, input); showToast("룸을 추가했어요"); }
      closeSheet();
      await load();
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  async function handleDelete(r: Room) {
    if (!(await globalThis.appConfirm(`'${r.name}' 룸을 삭제할까요? (이 룸으로 지정된 수업은 장소가 비워져요)`))) return;
    setBusy(true);
    try { await deleteRoom(r.id); await load(); }
    catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  return (
    <div className="app-shell">
      {error && <div className="error-toast">{error}<button onClick={() => setError(null)}>×</button></div>}
      {toast && <div className="toast">{toast}</div>}

      <div className="back-header">
        <Link className="side" href="/manager" prefetch={false}>‹</Link>
        <div className="title">룸(장소) 관리</div>
        {canManageRooms && (
          <button className="header-action" onClick={openAdd}>+ 추가</button>
        )}
      </div>

      {centers.length > 1 && (
        <div className="center-switcher">
          {centers.map((c) => (
            <button aria-pressed={c.id === centerId} key={c.id} className={`center-chip ${c.id === centerId ? "on" : ""}`} onClick={() => setCenterId(c.id)}>{c.name}</button>
          ))}
        </div>
      )}

      {loading ? <Loading /> : (
        <>
          {rooms.length === 0 ? (
            <div className="empty-action">
              <div className="empty-action-text">아직 등록된 룸이 없어요.<br />수업을 진행하는 공간을 추가해보세요.</div>
              {canManageRooms && (
                <button className="empty-action-btn" onClick={openAdd}>+ 첫 룸 추가하기</button>
              )}
            </div>
          ) : (
            <div className="room-card-list">
              {rooms.map((r) => (
                <article key={r.id} className="room-card">
                  <button className="room-card-main" onClick={() => openEdit(r)}>
                    <div className="room-card-name">{r.name}</div>
                    {r.memo && <div className="room-card-memo">{r.memo}</div>}
                    {r.address && (
                      <div className="room-card-address">{r.address}{r.detailAddress ? ` ${r.detailAddress}` : ""}</div>
                    )}
                  </button>
                  {canManageRooms && (
                    <div className="row-actions room-card-actions">
                      <button className="quiet-action" onClick={() => openEdit(r)}>수정</button>
                      <button className="quiet-action danger" disabled={busy} onClick={() => handleDelete(r)}>삭제</button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {/* 추가/수정 시트 */}
      {(adding || editing) && (
        <SheetOverlay className="sheet-overlay" onClick={closeSheet}>
          <div className="sheet room-edit-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-title">{editing ? "룸 수정" : "룸 추가"}</div>
            <div className="menu-section-label" style={{ padding: "4px 0 6px" }}>룸 이름</div>
            <input aria-label="룸 이름" className="input-field" placeholder="예: A룸, 1번 스튜디오" value={name} onChange={(e) => setName(e.target.value)} />
            <div className="menu-section-label" style={{ padding: "10px 0 6px" }}>설명 (선택)</div>
            <input aria-label="룸 설명" className="input-field" placeholder="예: 2층, 거울방" value={memo} onChange={(e) => setMemo(e.target.value)} />
            <div className="menu-section-label" style={{ padding: "10px 0 6px" }}>도로명 주소 (회원 길찾기용, 선택)</div>
            {/* 2026-10-01 — 기존처럼 직접 타이핑도 그대로 가능(회귀 없음). 지도에서 검색/
                클릭으로 주소를 찾으면 이 필드에 자동으로 채워지고(직접 입력한 값이 이미
                있으면 지도 직접 클릭은 그 값을 덮지 않음 — MapPicker 참고), 검색 결과를
                고르면 항상 최신 선택으로 덮어쓴다. 이 필드는 기존에도 .input-field라
                이미 16px로 iOS 확대 버그가 없다(app/globals.css 기존 규칙, 새 변경 없음). */}
            <input aria-label="도로명 주소" className="input-field" placeholder="예: 서울 강남구 ... (직접 입력하거나 지도에서 검색)" value={address} onChange={(e) => setAddress(e.target.value)} />
            <div className="menu-section-label" style={{ padding: "10px 0 6px" }}>상세주소 (건물명, 층, 호수 등, 선택)</div>
            <input aria-label="상세주소" className="input-field" placeholder="예: 3층 301호" value={detailAddress} onChange={(e) => setDetailAddress(e.target.value)} />
            {lat != null && lng != null ? (
              <>
                <MapPreview lat={lat} lng={lng} />
                <button className="outline-action map-location-btn" onClick={() => setMapPicker(true)}>위치 수정하기</button>
              </>
            ) : (
              <button className="outline-action map-location-btn" onClick={() => setMapPicker(true)}>지도에서 위치 지정</button>
            )}
            <div className="add-profile-actions" style={{ marginTop: 14 }}>
              <button className="ghost-btn" onClick={closeSheet}>취소</button>
              <button className="primary-btn" disabled={busy || !canManageRooms} onClick={handleSave}>{editing ? "수정하기" : "추가하기"}</button>
            </div>
          </div>
        </SheetOverlay>
      )}

      {mapPicker && (
        <MapPicker
          initialLat={lat}
          initialLng={lng}
          onPick={(la, ln, addr) => {
            setLat(la); setLng(ln);
            // addr(검색 결과 선택 또는 지도 클릭 역지오코딩)이 있으면 도로명 주소를
            // 최신 선택으로 갱신한다. 없으면(역지오코딩 실패 등) 기존에 직접 입력해둔
            // 주소를 그대로 둔다 — 좌표 지정 자체는 addr 유무와 무관하게 항상 반영됨.
            if (addr) setAddress(addr);
            showToast("지도에서 위치를 지정했어요");
          }}
          onClose={() => setMapPicker(false)}
        />
      )}
    </div>
  );
}
