"use client";

/*
  매니저 - 관리자 배치 내역
  - 관리자 직접배치 / 무료 추가 배치 / 취소 로그 조회 (admin_action_logs)
  - 기본 조회 + 실무 필터만 구현 (통계 대시보드·엑셀 다운로드는 이번 범위 제외)
*/

import { errMsg } from "../../components/errorMessage";
import { useResetOnChange } from "../../components/useResetOnChange";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Loading from "../../components/Loading";
import DatePicker from "../../components/DatePicker";
import { fetchMyCenters, type ManagedCenter } from "../../../lib/manager";
import { fetchAdminActionLogs, type AdminActionLog, type AdminActionLogFilters } from "../../../lib/adminAssignment";
import { RESERVATION_TYPE_LABELS, ADMIN_REASON_CODES, ADMIN_REASON_LABELS, type ReservationType, type AdminReasonCode } from "../../../lib/reservationTypes";
import { useLatestRequest } from "../../components/useLatestRequest";

const ACTION_LABELS: Record<AdminActionLog["actionType"], string> = {
  CREATE_ASSIGNMENT: "일반 직접배치",
  CREATE_FREE: "무료 추가 배치",
  CANCEL_ASSIGNMENT: "직접배치 취소",
  CANCEL_FREE: "무료배치 취소",
};

const KST_DT = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hour12: false,
});
function fmt(iso: string) {
  return KST_DT.format(new Date(iso)).replace(/\. /g, "-").replace(".", "").replace(",", "");
}

export default function AdminAssignmentLogPage() {
  const [centers, setCenters] = useState<ManagedCenter[]>([]);
  const [centerId, setCenterId] = useState<string | null>(null);
  const [logs, setLogs] = useState<AdminActionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [typeFilter, setTypeFilter] = useState<ReservationType | "all">("all");
  const [actionFilter, setActionFilter] = useState<AdminActionLog["actionType"] | "all">("all");
  const [capacityOnly, setCapacityOnly] = useState(false);
  const [reasonFilter, setReasonFilter] = useState<AdminReasonCode | "all">("all");
  const [keyword, setKeyword] = useState("");
  // UX 감사(B-8) — 필터는 이미 충분히 있는데 최종 결과(실측 200건)는 페이징 없이 전부
  // 렌더됐다. 20개씩 "더보기"로 완화.
  const PAGE_SIZE = 20;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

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

  // Issue #274 Batch 3 — 센터가 바뀔 때의 "불러오는 중" 표시는 렌더 중에 바로 켜고(이전 센터 목록이 한 프레임도 보이지 않음), 조회 결과는 가장 최근 요청의 것만 반영한다(늦은 이전 센터 응답 무시).
  const latest = useLatestRequest();
  const fetchData = useCallback(() => {
    if (!centerId) return Promise.resolve();
    const current = latest.start();
    return fetchAdminActionLogs(centerId, (() => {
      const filters: AdminActionLogFilters = {};
      if (fromDate) filters.fromDate = fromDate;
      if (toDate) filters.toDate = toDate;
      if (typeFilter !== "all") filters.reservationType = typeFilter;
      if (actionFilter !== "all") filters.actionType = actionFilter;
      if (capacityOnly) filters.capacityOverrideOnly = true;
      if (reasonFilter !== "all") filters.reasonCode = reasonFilter;
      return filters;
    })())
      .then((list) => { if (current()) setLogs(list); })
      .catch((e) => { if (current()) setError(errMsg(e)); })
      .finally(() => { if (current()) setLoading(false); });
  }, [centerId, fromDate, toDate, typeFilter, actionFilter, capacityOnly, reasonFilter, latest]);
  useResetOnChange([centerId, fromDate, toDate, typeFilter, actionFilter, capacityOnly, reasonFilter], () => { if (centerId) { setLoading(true); setError(null); } });
  useEffect(() => { void fetchData(); return () => latest.cancel(); }, [fetchData, latest]);

  const kw = keyword.trim();
  const shown = kw
    ? logs.filter((l) => l.memberName.includes(kw) || l.adminName.includes(kw) || l.classTitle.includes(kw))
    : logs;
  useResetOnChange([logs, kw], () => setVisibleCount(PAGE_SIZE));   // 목록·검색어가 바뀌면 "더 보기" 개수를 처음으로(effect 없이 렌더 중 초기화)

  if (loading && logs.length === 0) {
    return <div className="app-shell assignment-page"><Loading /></div>;
  }

  return (
    <div className="app-shell" style={{ paddingBottom: 90 }}>
      <div className="back-header">
        <Link className="side" href="/manager" prefetch={false}>‹</Link>
        <div className="title">관리자 배치 내역</div>
        <div className="side" />
      </div>

      {error && <div className="error-toast">{error}<button onClick={() => setError(null)}>×</button></div>}

      {centers.length > 1 && (
        <div className="center-switcher">
          {centers.map((c) => (
            <button aria-pressed={c.id === centerId} key={c.id} className={`center-chip ${c.id === centerId ? "on" : ""}`} onClick={() => setCenterId(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
      )}

      {(fromDate || toDate || typeFilter !== "all" || actionFilter !== "all" || reasonFilter !== "all" || capacityOnly || keyword) && <div className="filter-summary">
        <span>{[fromDate || toDate ? "기간" : "", typeFilter !== "all" ? RESERVATION_TYPE_LABELS[typeFilter] : "", actionFilter !== "all" ? ACTION_LABELS[actionFilter] : "", reasonFilter !== "all" ? ADMIN_REASON_LABELS[reasonFilter] : "", capacityOnly ? "정원 초과" : "", keyword ? "검색어" : ""].filter(Boolean).join(" · ")}</span>
        <button className="text-btn" onClick={() => { setFromDate(""); setToDate(""); setTypeFilter("all"); setActionFilter("all"); setReasonFilter("all"); setCapacityOnly(false); setKeyword(""); }}>초기화</button>
      </div>}
      <div className="menu-section-label" style={{ padding: "10px 20px 6px" }}>기간</div>
      <div className="time-row" style={{ padding: "0 20px" }}>
        <DatePicker value={fromDate} onChange={setFromDate} label="조회 시작일" />
        <span className="time-sep">~</span>
        <DatePicker value={toDate} onChange={setToDate} label="조회 종료일" />
      </div>

      <div className="menu-section-label" style={{ padding: "10px 20px 6px" }}>배치 유형</div>
      <div className="mem-filters">
        <button aria-pressed={typeFilter === "all"} className={`filter-chip ${typeFilter === "all" ? "on" : ""}`} onClick={() => setTypeFilter("all")}>전체</button>
        <button aria-pressed={typeFilter === "ADMIN_ASSIGNMENT"} className={`filter-chip ${typeFilter === "ADMIN_ASSIGNMENT" ? "on" : ""}`} onClick={() => setTypeFilter("ADMIN_ASSIGNMENT")}>
          {RESERVATION_TYPE_LABELS.ADMIN_ASSIGNMENT}
        </button>
        <button aria-pressed={typeFilter === "ADMIN_FREE"} className={`filter-chip ${typeFilter === "ADMIN_FREE" ? "on" : ""}`} onClick={() => setTypeFilter("ADMIN_FREE")}>
          {RESERVATION_TYPE_LABELS.ADMIN_FREE}
        </button>
      </div>

      <div className="menu-section-label" style={{ padding: "10px 20px 6px" }}>작업</div>
      <div className="mem-filters">
        <button aria-pressed={actionFilter === "all"} className={`filter-chip ${actionFilter === "all" ? "on" : ""}`} onClick={() => setActionFilter("all")}>전체</button>
        {(Object.keys(ACTION_LABELS) as AdminActionLog["actionType"][]).map((a) => (
          <button aria-pressed={actionFilter === a} key={a} className={`filter-chip ${actionFilter === a ? "on" : ""}`} onClick={() => setActionFilter(a)}>
            {ACTION_LABELS[a]}
          </button>
        ))}
      </div>

      <div className="menu-section-label" style={{ padding: "10px 20px 6px" }}>배치 사유</div>
      <div className="mem-filters">
        <button aria-pressed={reasonFilter === "all"} className={`filter-chip ${reasonFilter === "all" ? "on" : ""}`} onClick={() => setReasonFilter("all")}>전체</button>
        {ADMIN_REASON_CODES.map((code) => (
          <button aria-pressed={reasonFilter === code} key={code} className={`filter-chip ${reasonFilter === code ? "on" : ""}`} onClick={() => setReasonFilter(code)}>
            {ADMIN_REASON_LABELS[code]}
          </button>
        ))}
      </div>

      <div className="set-row" style={{ padding: "10px 20px" }}>
        <div className="set-label">정원 초과 배치만 보기</div>
        <button role="switch" aria-label="정원 초과 배치만 보기" aria-checked={capacityOnly} className={`switch ${capacityOnly ? "on" : ""}`} onClick={() => setCapacityOnly((v) => !v)}>
          <span className="knob" />
        </button>
      </div>

      <div style={{ padding: "0 20px" }}>
        <input aria-label="회원 / 관리자 / 수업명 검색" className="input-field" placeholder="회원 / 관리자 / 수업명 검색"
          value={keyword} onChange={(e) => setKeyword(e.target.value)} />
      </div>

      <div className="menu-section-label" style={{ padding: "14px 20px 6px" }}>결과 ({shown.length})</div>

      {shown.length === 0 ? (
        <div className="daylist-empty" style={{ padding: "40px 20px" }}>조건에 맞는 배치 내역이 없어요</div>
      ) : (
        <div className="assignment-log-list">
          {shown.slice(0, visibleCount).map((l) => (
            <article key={l.id} className={`assignment-log action-${l.actionType.toLowerCase()}`}>
              <div className="hist-main" style={{ width: "100%" }}>
                <div className="hist-title">
                  <span className="assignment-action">{ACTION_LABELS[l.actionType]}</span>
                  <strong>{l.memberName}</strong>
                  {l.capacityOverride && <span className="assignment-warning">정원 초과</span>}
                </div>
                <div className="hist-sub">
                  {l.classTitle} · {l.classStart ? fmt(l.classStart) : ""}
                </div>
                <div className="hist-sub">
                  배치 관리자 {l.adminName}
                  {l.reasonCode && <> · 사유 {ADMIN_REASON_LABELS[l.reasonCode]}</>}
                  {l.reasonDetail && <> ({l.reasonDetail})</>}
                </div>
                <div className="hist-sub">{fmt(l.createdAt)}</div>
              </div>
            </article>
          ))}
          {shown.length > visibleCount && (
            <button className="ghost-btn" style={{ margin: "12px 20px" }} onClick={() => setVisibleCount((v) => v + PAGE_SIZE)}>
              더보기 ({shown.length - visibleCount}건 더 있음)
            </button>
          )}
        </div>
      )}

    </div>
  );
}
