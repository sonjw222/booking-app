"use client";

import { errMsg } from "../../components/errorMessage";
import Link from "next/link";
import SheetOverlay from "../../components/SheetOverlay";

/*
  매니저 - 수업매출 캘린더
  - 결제일이 아니라 "수업이 실제로 열린 날짜" 기준 매출을 본다.
  - 기간 선택 → 그 기간 총 수업매출(기존 "매출" 화면과 동일한 개념의 요약 카드).
  - 월 캘린더 → 날짜별 금액 표시, 클릭하면 그 날 어떤 수업/상품으로 얼마 났는지 breakdown.
  - breakdown에서 수업(그룹) 클릭 → 회원/시간/장소 펼침. 횟수제 수강권 그룹은 회차별
    금액을 매니저가 직접 커스텀할 수 있는 편집 버튼도 함께 보여준다.
*/

import { useEffect, useMemo, useRef, useState } from "react";
import Loading from "../../components/Loading";
import DatePicker from "../../components/DatePicker";
import { fetchMyCenters, type ManagedCenter } from "../../../lib/manager";
import { won } from "../../../lib/sales";
import {
  fetchClassRevenueDaily, fetchClassRevenueForDate, groupClassRevenueRows, revenueBreakdownLabels, type UnlimitedRevenueMode,
  fetchMembershipSessionEditData, setMembershipSessionAmounts,
  type ClassRevenueDaily, type ClassRevenueGroup,
} from "../../../lib/classRevenue";
import { fetchSettings } from "../../../lib/settings";
import { canSeeManagerMenu } from "../../../lib/roles";
import { useMyEffectivePerms } from "../../components/useMyEffectivePerms";

function todayStr() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
}
function monthStartStr() {
  return todayStr().slice(0, 8) + "01";
}

const TYPE_LABEL: Record<string, string> = {
  class: "수업", period_pass: "정기권", goods: "상품", refund: "환불",
};

export default function ClassRevenuePage() {
  const [centers, setCenters] = useState<ManagedCenter[]>([]);
  const [centerId, setCenterId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // 기간 선택 → 그 기간 총 매출 요약
  const [from, setFrom] = useState(monthStartStr());
  const [to, setTo] = useState(todayStr());
  // 조회 결과는 "어느 센터·기간의 것인지(key)"와 함께 보관하고, 현재 key 와 같을 때만 화면에 쓴다 — 센터·기간을 바꾼 직후 이전 값이 보이거나 늦은 응답이 덮어쓰지 않게 한다.
  const [periodRes, setPeriodRes] = useState<{ key: string; rows: ClassRevenueDaily[] } | null>(null);

  // 캘린더(월 단위 탐색, 위 기간선택과 별개)
  const [cal, setCal] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() + 1 }; });
  const [calRes, setCalRes] = useState<{ key: string; rows: ClassRevenueDaily[] } | null>(null);

  // 선택한 날짜의 breakdown
  const [selectedRaw, setSelectedRaw] = useState<{ centerId: string; date: string } | null>(null);   // 선택한 날짜는 센터에 묶는다(센터 전환 시 이전 센터의 날짜·상세가 남지 않게)
  const [detailRes, setDetailRes] = useState<{ key: string; groups: ClassRevenueGroup[] } | null>(null);
  const detailReqRef = useRef<string | null>(null);   // 가장 최근에 요청한 상세 key — 늦게 도착한 이전 응답은 버린다
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  // 회차별 금액 편집 모달
  const [editTarget, setEditTarget] = useState<{ membershipId: string; classTitle: string | null } | null>(null);
  const [editAmounts, setEditAmounts] = useState<number[]>([]);
  const [editPaidTotal, setEditPaidTotal] = useState(0);
  const [editLoading, setEditLoading] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [revenueModeFor, setRevenueModeFor] = useState<{ centerId: string; mode: UnlimitedRevenueMode } | null>(null);   // 센터 설정의 정기권 매출 표시 방식(없으면 기본 usage_split 문구)

  function showToast(m: string) { setToast(m); setTimeout(() => setToast(null), 2400); }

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

  useEffect(() => {
    if (!centerId) return;
    let cancelled = false;
    fetchSettings(centerId).then((st) => { if (!cancelled) setRevenueModeFor({ centerId, mode: st.unlimitedPassRevenueMode as UnlimitedRevenueMode }); }).catch(() => { /* 문구만 기본값으로 */ });
    return () => { cancelled = true; };
  }, [centerId]);
  const revenueLabels = revenueBreakdownLabels(revenueModeFor?.centerId === centerId ? revenueModeFor.mode : null);   // 다른 센터의 값은 쓰지 않는다

  const canEditSessionAmounts = canSeeManagerMenu(activeCenter?.isOwner ?? false, myPerms, "pass.payment.update");

  const periodKey = centerId ? `${centerId}|${from}|${to}` : null;
  useEffect(() => {
    if (!centerId || !periodKey) return;
    let cancelled = false;
    (async () => {
      let rows: ClassRevenueDaily[] = [];
      try { rows = await fetchClassRevenueDaily(centerId, from, to); }
      catch (e) { if (!cancelled) setError(errMsg(e)); }
      if (cancelled) return;
      setPeriodRes({ key: periodKey, rows });
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [centerId, from, to, periodKey]);
  const periodDaily = useMemo(() => (periodRes?.key === periodKey ? periodRes.rows : []), [periodRes, periodKey]);
  const periodLoading = periodKey !== null && periodRes?.key !== periodKey;

  const pad = (n: number) => String(n).padStart(2, "0");
  const calFrom = `${cal.y}-${pad(cal.m)}-01`;
  const calDaysInMonth = new Date(cal.y, cal.m, 0).getDate();
  const calTo = `${cal.y}-${pad(cal.m)}-${pad(calDaysInMonth)}`;

  const calKey = centerId ? `${centerId}|${calFrom}|${calTo}` : null;
  useEffect(() => {
    if (!centerId || !calKey) return;
    let cancelled = false;
    (async () => {
      let rows: ClassRevenueDaily[] = [];
      try { rows = await fetchClassRevenueDaily(centerId, calFrom, calTo); }
      catch (e) { if (!cancelled) setError(errMsg(e)); }
      if (cancelled) return;
      setCalRes({ key: calKey, rows });
    })();
    return () => { cancelled = true; };
  }, [centerId, calFrom, calTo, calKey]);
  const calDaily = calRes?.key === calKey ? calRes.rows : [];
  const calLoading = calKey !== null && calRes?.key !== calKey;

  // 선택한 날짜: 현재 센터의 것일 때만 유효
  const selected = selectedRaw && selectedRaw.centerId === centerId ? selectedRaw.date : null;
  function setSelected(date: string | null) { setSelectedRaw(date && centerId ? { centerId, date } : null); }
  const detailKey = selected && centerId ? `${centerId}|${selected}` : null;
  const detailGroups = detailRes?.key === detailKey ? detailRes.groups : [];
  const detailLoading = detailKey !== null && detailRes?.key !== detailKey;

  const periodTotal = useMemo(
    () => periodDaily.reduce((sum, d) => sum + d.total, 0), [periodDaily]
  );
  const periodByType = useMemo(() => ({
    classRevenue: periodDaily.reduce((s, d) => s + d.classRevenue, 0),
    periodPassRevenue: periodDaily.reduce((s, d) => s + d.periodPassRevenue, 0),
    goodsRevenue: periodDaily.reduce((s, d) => s + d.goodsRevenue, 0),
    refundAmount: periodDaily.reduce((s, d) => s + d.refundAmount, 0),
  }), [periodDaily]);

  const calByDate: Record<string, ClassRevenueDaily> = {};
  for (const d of calDaily) calByDate[d.date] = d;

  const startDow = new Date(cal.y, cal.m - 1, 1).getDay();
  const cells: (number | null)[] = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= calDaysInMonth; d++) cells.push(d);

  function prevMonth() { setSelected(null); setCal((c) => c.m === 1 ? { y: c.y - 1, m: 12 } : { y: c.y, m: c.m - 1 }); }
  function nextMonth() { setSelected(null); setCal((c) => c.m === 12 ? { y: c.y + 1, m: 1 } : { y: c.y, m: c.m + 1 }); }

  async function loadDetail(dateKey: string) {
    const cid = centerId;
    if (!cid) return;
    const key = `${cid}|${dateKey}`;
    detailReqRef.current = key;
    let groups: ClassRevenueGroup[] = [];
    try { groups = groupClassRevenueRows(await fetchClassRevenueForDate(cid, dateKey)); }
    catch (e) { if (detailReqRef.current === key) setError(errMsg(e)); }
    if (detailReqRef.current !== key) return;   // 더 최근 요청(다른 날짜·센터)이 있으면 이 응답은 버린다
    setDetailRes({ key, groups });
  }
  async function selectDate(dateKey: string) {
    if (selected === dateKey) { setSelected(null); detailReqRef.current = null; return; }
    setSelected(dateKey);
    setExpandedKey(null);
    await loadDetail(dateKey);
  }

  // 모달을 닫았다 다른 수강권을 여는 사이 늦게 도착한 이전 수강권 응답이 새 모달의 금액·총액을 덮어쓰지 않게 가장 최근 요청만 반영한다.
  const editReqRef = useRef(0);
  function closeSessionEdit() { editReqRef.current++; setEditTarget(null); }

  async function openSessionEdit(membershipId: string, classTitle: string | null) {
    const req = ++editReqRef.current;
    setEditTarget({ membershipId, classTitle });
    setEditLoading(true);
    try {
      const data = await fetchMembershipSessionEditData(membershipId);
      if (req !== editReqRef.current) return;
      setEditAmounts(data.amounts);
      setEditPaidTotal(data.paidTotal);
    } catch (e) { if (req === editReqRef.current) { setError(errMsg(e)); setEditTarget(null); } }
    finally { if (req === editReqRef.current) setEditLoading(false); }
  }

  const editSum = editAmounts.reduce((s, n) => s + (n || 0), 0);
  const editValid = editSum === editPaidTotal;

  async function saveSessionEdit() {
    if (!editTarget || !editValid) return;
    setEditSaving(true);
    try {
      await setMembershipSessionAmounts(editTarget.membershipId, editAmounts);
      showToast("회차별 금액을 저장했어요");
      closeSessionEdit();
      if (selected) await loadDetail(selected); // 같은 날짜를 다시 조회해 반영(토글로 닫히지 않게 selectDate 를 쓰지 않는다)
    } catch (e) { setError(errMsg(e)); }
    finally { setEditSaving(false); }
  }

  if (centers.length === 0 && !loading) {
    return (
      <div className="app-shell">
        <div className="back-header">
          <Link className="side" href="/manager" prefetch={false}>‹</Link>
          <div className="title">수업매출</div>
          <div className="side" />
        </div>
        <div className="daylist-empty" style={{ paddingTop: 80 }}>운영 중인 센터가 없어요</div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {toast && <div className="toast">{toast}</div>}
      {error && <div className="error-toast">{error}<button onClick={() => setError(null)}>×</button></div>}

      <div className="back-header">
        <Link className="side" href="/manager/sales" prefetch={false}>‹</Link>
        <div className="title">수업매출</div>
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

      <div className="date-range">
        <DatePicker value={from} onChange={setFrom} label="수업매출 조회 시작일" />
        <span className="date-tilde">~</span>
        <DatePicker value={to} onChange={setTo} label="수업매출 조회 종료일" />
      </div>

      {loading ? (
        <Loading />
      ) : (
        <>
          {/* 기간 요약 */}
          <div className="sales-summary">
            <div className="sales-big">
              <div className="sales-big-label">기간 내 수업매출 합계</div>
              <div className="sales-big-value">{periodLoading ? "…" : won(periodTotal)}</div>
            </div>
          </div>
          <div className="menu-section-label">구분별</div>
          <div className="perm-guide" style={{ margin: "0 20px 8px" }}>{revenueLabels.note}</div>
          <div className="sales-breakdown">
            <div className="sales-bd-item"><span className="bd-label">{revenueLabels.classLabel}</span><span className="bd-value">{won(periodByType.classRevenue)}</span></div>
            <div className="sales-bd-item"><span className="bd-label">{revenueLabels.periodLabel}</span><span className="bd-value">{won(periodByType.periodPassRevenue)}</span></div>
            <div className="sales-bd-item"><span className="bd-label">상품</span><span className="bd-value">{won(periodByType.goodsRevenue)}</span></div>
            <div className="sales-bd-item"><span className="bd-label">환불</span><span className="bd-value">{won(periodByType.refundAmount)}</span></div>
          </div>

          {/* 캘린더 */}
          <div className="mypage-cal" style={{ margin: "12px 20px" }}>
            <div className="mypage-cal-head">
              <button onClick={prevMonth} aria-label="이전 달">‹</button>
              <span>{cal.y}.{pad(cal.m)}</span>
              <button onClick={nextMonth} aria-label="다음 달">›</button>
            </div>
            <div className="mypage-cal-grid">
              {["일", "월", "화", "수", "목", "금", "토"].map((d) => <div key={d} className="mypage-cal-dow">{d}</div>)}
              {cells.map((day, i) => {
                if (day === null) return <div key={i} className="mypage-cal-cell empty" />;
                const key = `${cal.y}-${pad(cal.m)}-${pad(day)}`;
                const info = calByDate[key];
                const isSel = selected === key;
                return (
                  <button key={i} className={`mypage-cal-cell tappable ${isSel ? "sel" : ""}`} onClick={() => selectDate(key)}>
                    <span className="mypage-cal-day">{day}</span>
                    {/* UX 감사(B-13) — 500원 미만 금액은 "0.0만"으로 반올림돼 0원인지
                        소액인지 구분이 안 됐다. 그 구간만 정확한 원 단위로 표시. */}
                    {!calLoading && info && info.total !== 0 && (
                      <span className={info.total > 0 ? "" : "is-error-text"} style={{ fontSize: 10, color: info.total > 0 ? "var(--brand-ink)" : undefined, display: "block" }}>
                        {Math.abs(info.total) < 500 ? won(info.total) : `${(info.total / 10000).toFixed(info.total % 10000 === 0 ? 0 : 1)}만`}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 선택한 날 breakdown */}
          {selected && (
            <div className="cal-detail">
              <div className="cal-detail-date">{selected.replace(/-/g, ".")}</div>
              {detailLoading ? (
                <Loading />
              ) : detailGroups.length === 0 ? (
                <div className="daylist-empty" style={{ padding: 16 }}>이 날은 매출이 없어요</div>
              ) : (
                detailGroups.map((g) => (
                  <div key={g.key} className="cal-detail-card">
                    <div className="cal-detail-top" style={{ cursor: "pointer" }} onClick={() => setExpandedKey(expandedKey === g.key ? null : g.key)}>
                      <div>
                        <div className="cal-detail-title">
                          {g.type === "class" ? (g.classTitle ?? "수업") : (g.productName ?? TYPE_LABEL[g.type])}
                        </div>
                        <div className="cal-detail-sub">
                          <span className="profile-tag sm">{TYPE_LABEL[g.type]}</span>
                          {g.type === "class" && g.time && (
                            <span style={{ marginLeft: 6 }}>
                              {new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(g.time))}
                              {g.place ? ` · ${g.place}` : ""}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className={g.total >= 0 ? "" : "is-error-text"} style={{ fontWeight: 600 }}>{won(g.total)}</span>
                    </div>
                    {expandedKey === g.key && (
                      <div style={{ padding: "8px 0 0" }}>
                        {g.rows.map((r, i) => (
                          <div key={i} className="cal-detail-sub" style={{ display: "flex", justifyContent: "space-between", padding: "4px 0" }}>
                            <span>{r.profileName}{r.sessionIndex ? ` · ${r.sessionIndex}회차` : ""}</span>
                            <span>{won(r.amount)}</span>
                          </div>
                        ))}
                        {g.type === "class" && g.rows[0]?.membershipId && canEditSessionAmounts && (
                          <button
                            className="primary-btn small"
                            style={{ marginTop: 6 }}
                            onClick={() => openSessionEdit(g.rows[0].membershipId!, g.classTitle)}
                          >
                            이 수강권 회차별 금액 수정
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
          <div style={{ height: 40 }} />
        </>
      )}

      {/* 회차별 금액 편집 모달 */}
      {editTarget && (
        <SheetOverlay className="sheet-overlay" swipeDismiss={!editSaving} onClick={() => !editSaving && closeSessionEdit()}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-title">회차별 금액 수정{editTarget.classTitle ? ` — ${editTarget.classTitle}` : ""}</div>
            {editLoading ? (
              <Loading />
            ) : (
              <div style={{ padding: "8px 20px 20px" }}>
                <div className="set-soon-note" style={{ marginBottom: 10 }}>
                  회차 번호(N회차)에 금액을 지정해요 — 실제로 어떤 수업이 N번째가 되는지는
                  예약 순서에 따라 바뀔 수 있고, 그 수업에 이 금액이 그대로 따라가요. 합계는
                  이 수강권의 총 결제금액({won(editPaidTotal)})과 정확히 같아야 저장돼요.
                </div>
                {editAmounts.map((amt, i) => (
                  <div key={i} className="set-row" style={{ padding: "6px 0" }}>
                    <div className="set-label">{i + 1}회차</div>
                    <input
                      type="number" min={0} className="set-num" style={{ width: 90 }}
                      value={amt}
                      onChange={(e) => {
                        const v = Math.max(0, parseInt(e.target.value || "0", 10));
                        setEditAmounts((prev) => prev.map((p, idx) => idx === i ? v : p));
                      }}
                    />
                  </div>
                ))}
                <div className="set-row" style={{ borderTop: "1px solid var(--line)", marginTop: 8, paddingTop: 8 }}>
                  <div className="set-label">합계</div>
                  <div className={editValid ? "" : "is-error-text"} style={{ fontWeight: 600 }}>
                    {won(editSum)} {editValid ? "" : `(총 결제금액과 ${won(Math.abs(editSum - editPaidTotal))} 차이)`}
                  </div>
                </div>
                {/* 2026-10-01(B-8, 전체 sheet 감사에서 발견) — "저장" 버튼 하나뿐이라 여러
                    회차 금액을 수정하다 그만두고 싶을 때 명시적으로 빠져나갈 방법이 없었다
                    (배경 탭은 되지만 버튼으로 보이지 않음). 취소를 추가하고 배경 탭과 같은
                    동작(editSaving 중엔 막힘)을 쓴다. */}
                <div className="add-profile-actions sheet-actions-37" style={{ marginTop: 12 }}>
                  <button className="ghost-btn" disabled={editSaving} onClick={closeSessionEdit}>취소</button>
                  <button
                    className="primary-btn"
                    disabled={!editValid || editSaving}
                    onClick={saveSessionEdit}
                  >
                    {editSaving ? "저장 중" : "저장"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </SheetOverlay>
      )}
    </div>
  );
}
