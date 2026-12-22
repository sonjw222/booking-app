"use client";

/*
  매니저 - 센터 정보 편집 (P1-13, 2026-08-14 최종 확정 — 두 세션이 같은 티켓을 서로 다른
  레이어에서 손대 아래처럼 합쳐졌다. 겹치지 않고 서로 보완함, 확인 완료)

  - 전체 필드(소개글/주소/연락처/사진/SNS/카테고리/좌표 포함, pay_methods/review_point
    까지 전부): "매니저 센터 수정" RLS가 has_permission(id,'facility.info') OR
    is_platform_admin()으로 이미 좁혀져 있다(다른 세션이 fix_centers_update_facility_info_
    permission.sql로 Live 적용, PR #54) — facility.info가 없으면 이 화면 어떤 필드를
    고쳐도 저장 자체가 막힌다. 오너는 has_permission()이 항상 통과시켜 그대로 전권.
  - 그 위에 추가로: 결제수단(pay_methods)은 오너 또는 facility.paymethod 권한 보유자만,
    후기 적립 포인트(review_point)는 오너 전용(대응 permission key 없음) — guard_center_
    sensitive_fields_change 트리거(fix_center_info_sensitive_fields_permission_draft_
    proposed.sql)가 강제한다. facility.info는 있지만 facility.paymethod는 없는 스태프가
    "시설 정보는 맡되 결제수단은 아직" 같은 세분화된 위임을 받을 수 있게 하는 게 목적이라
    facility.info 체크와 중복이 아니다.
  - 이 화면은 fetchMyEffectivePermissionKeys로 미리 계산해, facility.info 자체가 없으면
    저장 버튼을 막고 안내 배너를 띄우며, facility.info는 있어도 pay_methods/review_point
    권한이 없으면 그 두 필드만 추가로 비활성화한다(DB 레이어가 최종 방어선, UI는 편의).
*/

import { errMsg } from "../../components/errorMessage";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Loading from "../../components/Loading";
import { fetchMyCenters, type ManagedCenter } from "../../../lib/manager";
import { fetchCenterDetail, updateCenterIntro, uploadCenterPhoto, centerPhotoUrl, type IntroBlock } from "../../../lib/center";
import { canSeeManagerMenu } from "../../../lib/roles";
import { BANK_TRANSFER_UI_ENABLED } from "../../../lib/bankTransfer";
import MapPicker from "./MapPicker";
import MapPreview from "../../components/MapPreview";
import RichTextEditor from "../../components/RichTextEditor";
import { fetchCategories, type ServiceCategory } from "../../../lib/operator";
import { ZoomableImage } from "../../components/ImageViewer";
import UiIcon from "../../components/UiIcon";
import { isAppSettingsSupported, openAppSettings } from "../../../lib/nativeAppSettings";
import { useMyEffectivePerms } from "../../components/useMyEffectivePerms";
import { useLatestRequest } from "../../components/useLatestRequest";
import { useResetOnChange } from "../../components/useResetOnChange";

// 구버전 평문 블록을 HTML로 변환 (줄바꿈 유지 + 태그 이스케이프)
function escapeToHtml(text: string): string {
  if (!text) return "";
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>");
}

// 센터가 회원에게 보일 결제수단 선택지. 계좌이체(무통장입금, bank_transfer)는 PG 의 "계좌이체"(transfer)와 별개이며 화면 스위치가 켜졌을 때만 선택지로 나온다(입금계좌는 /manager/deposit-account).
const PAY_METHOD_CHIPS: { id: string; label: string }[] = [
  { id: "card", label: "카드" },
  { id: "kakao", label: "카카오페이" },
  { id: "toss", label: "토스페이" },
  { id: "transfer", label: "계좌이체" },
  ...(BANK_TRANSFER_UI_ENABLED ? [{ id: "bank_transfer", label: "무통장입금(계좌이체)" }] : []),
  { id: "direct", label: "직접결제" },
];

export default function CenterInfoPage() {
  const [centers, setCenters] = useState<ManagedCenter[]>([]);
  const [centerId, setCenterId] = useState<string | null>(null);
  const [intro, setIntro] = useState("");
  const [introBlocks, setIntroBlocks] = useState<IntroBlock[]>([]);
  const [uploadingBlock, setUploadingBlock] = useState(false);
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [catOptions, setCatOptions] = useState<ServiceCategory[]>([]);
  const [sns, setSns] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [mapPicker, setMapPicker] = useState(false);
  const [payMethods, setPayMethods] = useState<string[]>([]);
  const [reviewPoint, setReviewPoint] = useState("1000");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 위치 권한을 "다시 묻지 않음"으로 거부한 경우 — 앱 안에서 재요청이 불가능해(OS가
  // 다이얼로그를 다시 안 띄움) 설정 화면 진입 버튼을 error-toast에 추가로 보여준다.
  const [locPermDenied, setLocPermDenied] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(m: string) { setToast(m); setTimeout(() => setToast(null), 2200); }

  // --- 소개 블록 편집 ---
  function addTextBlock() { setIntroBlocks((b) => [...b, { type: "text", value: "" }]); }
  async function addImageBlock(file: File) {
    setUploadingBlock(true);
    try {
      const path = await uploadCenterPhoto(file);
      setIntroBlocks((b) => [...b, { type: "image", value: path }]);
    } catch (e) { setError(errMsg(e)); }
    finally { setUploadingBlock(false); }
  }
  // 리치 텍스트 저장 (html + 검색/미리보기용 평문 value 동시 갱신)
  function updateBlockHtml(i: number, html: string) {
    const plain = html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "");
    setIntroBlocks((b) => b.map((blk, idx) =>
      idx === i && blk.type === "text" ? { ...blk, html, value: plain } : blk));
  }
  // 정렬·글자크기 등 블록 속성 변경
  function updateBlockField(i: number, patch: Partial<Extract<IntroBlock, { type: "text" }>>) {
    setIntroBlocks((b) => b.map((blk, idx) =>
      idx === i && blk.type === "text" ? { ...blk, ...patch } : blk));
  }
  function removeBlock(i: number) { setIntroBlocks((b) => b.filter((_, idx) => idx !== i)); }
  function moveBlock(i: number, dir: number) {
    setIntroBlocks((b) => {
      const j = i + dir;
      if (j < 0 || j >= b.length) return b;
      const copy = [...b];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });
  }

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

  // Issue #274 Batch 4A — 센터가 바뀔 때의 "불러오는 중" 은 렌더 중에 켜고(이전 센터 값이 한 프레임도 보이지 않음), 조회 결과·오류·로딩 해제는 가장 최근 요청일 때만 반영한다(늦은 이전 센터 응답 무시).
  const latest = useLatestRequest();
  const fetchData = useCallback(() => {
    if (!centerId) return Promise.resolve();
    const current = latest.start();
    return fetchCenterDetail(centerId)
      .then(async (c) => {
        if (!current()) return;
        // 승인 전 센터는 fetchCenterDetail이 null → manager 목록의 이름만이라도
        setIntro(c?.intro ?? "");
        setPayMethods(c?.payMethods ?? []);
        setReviewPoint(String(c?.reviewPoint ?? 1000));
        // 블록이 없고 옛 소개글만 있으면 텍스트 블록 하나로 변환
        const blocks = c?.introBlocks ?? [];
        if (blocks.length === 0 && c?.intro) setIntroBlocks([{ type: "text", value: c.intro }]);
        else setIntroBlocks(blocks);
        setAddress(c?.address ?? "");
        setPhone(c?.phone ?? "");
        setPhotoUrl(c?.photoUrl ?? null);
        setCategories(c?.categories ?? []);
        try { const options = await fetchCategories(); if (current()) setCatOptions(options); } catch { /* 무시 */ }
        if (!current()) return;
        setSns(c?.sns ?? "");
        setLat(c?.latitude ?? null);
        setLng(c?.longitude ?? null);
      })
      .catch((e) => { if (current()) setError(errMsg(e)); })
      .finally(() => { if (current()) setLoading(false); });
  }, [centerId, latest]);
  useResetOnChange([centerId], () => { if (centerId) { setLoading(true); setError(null); } });
  useEffect(() => { void fetchData(); return () => latest.cancel(); }, [fetchData, latest]);

  const activeCenter = centers.find((c) => c.id === centerId);

  // 결제수단/후기포인트 편집 가능 여부 계산 (오너는 전권이라 건너뜀) — DB 트리거
  // (guard_center_sensitive_fields_change)가 최종 방어선이고, 이건 그걸 미리 UI에
  // 반영해 권한 없는 스태프가 애초에 값을 못 건드리게 하는 용도.
  const myPerms = useMyEffectivePerms(activeCenter, setError);

  // 이 화면 전체(소개글/주소/전화 등 포함)에 대한 편집 권한 — "매니저 센터 수정" RLS가
  // 이제 has_permission(id,'facility.info') OR is_platform_admin()으로 좁혀져 있어
  // (다른 세션이 같은 P1-13 티켓을 이 방향으로 이미 Live 적용, 2026-08-14), facility.info가
  // 없으면 이 화면의 어떤 필드를 고쳐도 저장 자체가 RLS에 막힌다. 그 raw 에러를 그대로
  // 보여주는 대신 저장 버튼을 미리 막고 안내한다.
  const canEditFacilityInfo = canSeeManagerMenu(activeCenter?.isOwner ?? false, myPerms, "facility.info");
  // 결제수단/후기포인트는 facility.info가 있어도 별도로 더 좁게 막는다(guard_center_
  // sensitive_fields_change 트리거) — "시설 정보는 맡기지만 결제수단/포인트까지는 아직
  // 못 믿는다" 같은 실제 시나리오를 위한 추가 방어층, facility.info와 독립적으로 필요.
  const canEditPayMethods = canEditFacilityInfo && canSeeManagerMenu(activeCenter?.isOwner ?? false, myPerms, "facility.paymethod");
  const canEditReviewPoint = canEditFacilityInfo && (activeCenter?.isOwner ?? false); // 대응 permission key 없음 — 오너 전용

  async function handleSave() {
    if (!centerId) return;
    setBusy(true);
    try {
      await updateCenterIntro(centerId, {
        intro: intro.trim(), address: address.trim(), phone: phone.trim(),
        photoUrl, sns: sns.trim(), categories, latitude: lat, longitude: lng,
        introBlocks,
        payMethods,
        reviewPoint: parseInt(reviewPoint || "0", 10) || 0,
      });
      showToast("저장했어요");
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  if (centers.length === 0 && !loading) {
    return (
      <div className="app-shell">
        <div className="back-header">
          <Link className="side" href="/manager" prefetch={false}>‹</Link>
          <div className="title">센터 정보</div>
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
        <div className="title">센터 정보</div>
        <div className="side" />
      </div>

      {!loading && activeCenter && !canEditFacilityInfo && (
        <div className="error-toast">이 센터 정보를 수정할 권한이 없어요 — 오너에게 문의하세요.</div>
      )}

      {centers.length > 1 && (
        <div className="center-switcher">
          {centers.map((c) => (
            <button aria-pressed={c.id === centerId} key={c.id} className={`center-chip ${c.id === centerId ? "on" : ""}`} onClick={() => setCenterId(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
      )}

      <div className="perm-guide">
        여기 입력한 내용이 회원에게 보이는 <b>센터 상세 화면</b>에 표시돼요.
      </div>

      {error && (
        <div className={`error-toast${locPermDenied && isAppSettingsSupported() ? " error-toast-with-action" : ""}`}>
          {error}
          <button onClick={() => { setError(null); setLocPermDenied(false); }}>×</button>
          {locPermDenied && isAppSettingsSupported() && (
            <button className="error-toast-action" onClick={() => openAppSettings()}>설정에서 위치 권한 열기</button>
          )}
        </div>
      )}

      {mapPicker && (
        <MapPicker
          initialLat={lat}
          initialLng={lng}
          onPick={(la, ln) => { setLat(la); setLng(ln); showToast("지도에서 위치를 지정했어요"); }}
          onClose={() => setMapPicker(false)}
        />
      )}

      {loading ? (
        <Loading />
      ) : (
        <div className="center-info-form" style={{ padding: "0 20px 40px" }}>
          <section className="form-section">
          <div className="menu-section-label" style={{ padding: "8px 0 6px" }}>종목 (여러 개 선택 가능 · 홈 분류용)</div>
          <div className="mem-filters" style={{ padding: 0, marginBottom: 4 }}>
            {catOptions.map((cat) => (
              <button aria-pressed={categories.includes(cat.label)} key={cat.id} className={`filter-chip ${categories.includes(cat.label) ? "on" : ""}`}
                onClick={() => setCategories((prev) => prev.includes(cat.label) ? prev.filter((x) => x !== cat.label) : [...prev, cat.label])}>
                {cat.label.replace(/^[^\p{L}\p{N}]+/u, "")}
              </button>
            ))}
          </div>
          </section>

          <section className="form-section">
          <div className="menu-section-label" style={{ padding: "8px 0 6px" }}>프로필 사진 <span style={{ fontSize: 11, color: "var(--text-dim)" }}>· 센터 이름 위에 뜨는 작은 사진</span></div>
          <div className="avatar-edit" style={{ alignItems: "flex-start" }}>
            {photoUrl
              ? <ZoomableImage className="center-photo-preview" src={centerPhotoUrl(photoUrl) ?? ""} />
              : <div className="center-photo-placeholder">사진 없음</div>}
            <label className="avatar-edit-btn">
              {uploadingPhoto ? "업로드 중..." : "사진 변경"}
              <input type="file" accept="image/*" hidden onChange={async (e) => {
                const f = e.target.files?.[0]; if (!f || !centerId) return;
                setUploadingPhoto(true);
                try { setPhotoUrl(await uploadCenterPhoto(f)); }
                catch (err) { setError(errMsg(err)); }
                finally { setUploadingPhoto(false); }
              }} />
            </label>
          </div>
          </section>

          <section className="form-section">
          <div className="menu-section-label" style={{ padding: "12px 0 6px" }}>주소</div>
          <input aria-label="주소" className="input-field" placeholder="예: 서울 강남구 ..." value={address} onChange={(e) => setAddress(e.target.value)} />
          </section>

          <section className="form-section form-section-wide">
          <div className="menu-section-label" style={{ padding: "12px 0 6px" }}>센터 위치</div>
          {lat != null && lng != null && <MapPreview lat={lat} lng={lng} />}
          <div className="loc-btn-row">
            <button className="ghost-btn" onClick={() => {
              if (!navigator.geolocation) { setError("이 브라우저는 위치를 지원하지 않아요"); return; }
              setLocPermDenied(false);
              navigator.geolocation.getCurrentPosition(
                (pos) => { setLat(pos.coords.latitude); setLng(pos.coords.longitude); showToast("현재 위치를 저장했어요"); },
                (err) => {
                  // code 1 === PERMISSION_DENIED (POSITION_UNAVAILABLE=2, TIMEOUT=3은
                  // 권한과 무관 — "설정 열기" 버튼은 실제 거부일 때만 보여준다)
                  setLocPermDenied(err.code === 1);
                  setError("위치를 가져올 수 없어요 (권한 확인)");
                }
              );
            }}>현재위치</button>
            <button className="ghost-btn" onClick={() => setMapPicker(true)}>위치찾기</button>
          </div>
          {lat != null && lng != null && (
            <div className="perm-guide" style={{ margin: "6px 0 0" }}>
              회원 홈에서 가까운 순으로 노출되고, 길찾기 목적지로 쓰여요
            </div>
          )}
          </section>

          <section className="form-section form-section-wide">
          <div className="menu-section-label" style={{ padding: "18px 0 6px" }}>센터 소개 <span style={{ fontSize: 11, color: "var(--text-dim)" }}>· 사진과 글을 자유롭게 배치</span></div>
          <div className="intro-editor">
            {introBlocks.length === 0 && (
              <div className="perm-guide" style={{ margin: "0 0 8px" }}>아래 버튼으로 글이나 사진을 추가해보세요.</div>
            )}
            {introBlocks.map((blk, i) => (
              <div key={i} className="intro-block">
                <div className="intro-block-controls">
                  <button className="ib-btn" aria-label="블록 위로 이동" onClick={() => moveBlock(i, -1)} disabled={i === 0}>↑</button>
                  <button className="ib-btn" aria-label="블록 아래로 이동" onClick={() => moveBlock(i, 1)} disabled={i === introBlocks.length - 1}>↓</button>
                  <button className="ib-btn del" onClick={() => removeBlock(i)} aria-label="블록 삭제"><UiIcon name="close" size={13} /></button>
                </div>
                {blk.type === "text" ? (
                  <RichTextEditor
                    html={blk.html ?? escapeToHtml(blk.value)}
                    align={blk.align ?? "left"}
                    fontSize={blk.fontSize ?? 14}
                    onChangeHtml={(h) => updateBlockHtml(i, h)}
                    onChangeAlign={(a) => updateBlockField(i, { align: a })}
                    onChangeFontSize={(n) => updateBlockField(i, { fontSize: n })}
                  />
                ) : (
                  <ZoomableImage className="intro-block-img" src={centerPhotoUrl(blk.value) ?? ""} />
                )}
              </div>
            ))}
            <div className="intro-add-row">
              <button className="ghost-btn" style={{ flex: 1 }} onClick={addTextBlock}>+ 글 추가</button>
              <label className="ghost-btn" style={{ flex: 1, textAlign: "center", cursor: "pointer" }}>
                {uploadingBlock ? "업로드 중..." : "+ 사진 추가"}
                <input type="file" accept="image/*" hidden onChange={(e) => {
                  const f = e.target.files?.[0]; if (f) addImageBlock(f); e.target.value = "";
                }} />
              </label>
            </div>
          </div>
          </section>

          <section className="form-section">
          <div className="menu-section-label" style={{ padding: "18px 0 6px" }}>결제 수단 <span style={{ fontSize: 11, color: "var(--text-dim)" }}>· 회원 결제화면에 보일 수단</span></div>
          <div className="mem-filters" style={{ padding: 0, opacity: canEditPayMethods ? 1 : 0.5 }}>
            {PAY_METHOD_CHIPS.map((m) => (
              <button aria-pressed={payMethods.includes(m.id)} key={m.id} className={`filter-chip ${payMethods.includes(m.id) ? "on" : ""}`}
                disabled={!canEditPayMethods}
                onClick={() => setPayMethods((prev) => prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id])}>
                {m.label}
              </button>
            ))}
            <button className="text-btn pay-method-toggle" disabled={!canEditPayMethods}
              onClick={() => setPayMethods((prev) => prev.length === PAY_METHOD_CHIPS.length ? [] : PAY_METHOD_CHIPS.map((m) => m.id))}>
              {payMethods.length === PAY_METHOD_CHIPS.length ? "전체 해제" : "전체 선택"}
            </button>
          </div>
          <div className="perm-guide" style={{ margin: "6px 0 0" }}>
            {canEditPayMethods
              ? "선택한 결제 수단만 회원 화면에 보여요. 아무것도 선택하지 않으면 표시하지 않아요."
              : "결제수단 변경 권한이 없어요 — 오너에게 문의하세요."}
          </div>
          </section>

          <section className="form-section">
          <div className="menu-section-label" style={{ padding: "18px 0 6px" }}>후기 작성 포인트 <span style={{ fontSize: 11, color: "var(--text-dim)" }}>· 회원이 후기를 쓰면 지급</span></div>
          <input aria-label="후기 작성 포인트" className="input-field" inputMode="numeric" placeholder="예: 1000" disabled={!canEditReviewPoint}
            value={reviewPoint} onChange={(e) => setReviewPoint(e.target.value.replace(/[^0-9]/g, ""))} />
          <div className="perm-guide" style={{ margin: "4px 0 0" }}>
            {canEditReviewPoint
              ? "0으로 두면 포인트를 지급하지 않아요. 적립된 포인트는 이 센터 결제에만 쓸 수 있어요."
              : "후기 포인트 변경은 오너만 할 수 있어요."}
          </div>
          </section>

          <section className="form-section">
          <div className="menu-section-label" style={{ padding: "18px 0 6px" }}>연락처</div>
          <input aria-label="연락처" className="input-field" placeholder="예: 02-1234-5678" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </section>

          <section className="form-section form-section-wide">
          <div className="menu-section-label" style={{ padding: "18px 0 6px" }}>SNS (한 줄에 하나씩)</div>
          <textarea aria-label={"예:\n인스타그램 @mystudio\n카카오톡 채널 mystudio\n네이버 예약 ..."}
            className="input-field"
            style={{ minHeight: 90, resize: "vertical", lineHeight: 1.6 }}
            placeholder={"예:\n인스타그램 @mystudio\n카카오톡 채널 mystudio\n네이버 예약 ..."}
            value={sns}
            onChange={(e) => setSns(e.target.value)}
          />
          </section>

          <button
            className="primary-btn"
            style={{ margin: "20px 0 8px" }}
            disabled={busy || !canEditFacilityInfo}
            onClick={handleSave}
          >
            {busy ? "저장 중" : "저장"}
          </button>
        </div>
      )}
    </div>
  );
}
