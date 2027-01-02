"use client";

import { errMsg } from "../../components/errorMessage";
import Link from "next/link";
import SheetOverlay from "../../components/SheetOverlay";

/*
  매니저 - 휴무일 설정
  - 날짜 + 사유로 휴무일 추가
  - 목록에서 삭제 (지난 날짜는 흐리게)
*/

import { useCallback, useEffect, useState } from "react";
import Loading from "../../components/Loading";
import DatePicker from "../../components/DatePicker";
import { fetchMyCenters, type ManagedCenter } from "../../../lib/manager";
import { fetchHolidays, addHoliday, deleteHoliday, type Holiday } from "../../../lib/holidays";
import { canSeeManagerMenu } from "../../../lib/roles";
import { useMyEffectivePerms } from "../../components/useMyEffectivePerms";
import { useLatestRequest } from "../../components/useLatestRequest";
import { useResetOnChange } from "../../components/useResetOnChange";

function todayStr() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
}
function fmtDate(d: string) {
  const dt = new Date(d + "T00:00:00+09:00");
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "short" }).format(dt);
}

export default function HolidaysPage() {
  const [centers, setCenters] = useState<ManagedCenter[]>([]);
  const [centerId, setCenterId] = useState<string | null>(null);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [date, setDate] = useState(todayStr());
  const [confirmHoliday, setConfirmHoliday] = useState<{ classCount: number; reservationCount: number } | null>(null);
  const [reason, setReason] = useState("");

  function showToast(m: string) { setToast(m); setTimeout(() => setToast(null), 2200); }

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

  // add_holiday_safe/remove_holiday_safe RPC 둘 다 schedule.own.group.delete를 요구한다
  // (수업/그룹 삭제와 같은 키 재사용 — P0-6에서 지적된 것과 동일한 사안, 의도적으로 그대로 둠).
  const canManageHoliday = canSeeManagerMenu(activeCenter?.isOwner ?? false, myPerms, "schedule.own.group.delete");

  // Issue #274 Batch 3 — 센터가 바뀔 때의 "불러오는 중" 표시는 렌더 중에 바로 켜고(이전 센터 목록이 한 프레임도 보이지 않음), 조회 결과는 가장 최근 요청의 것만 반영한다(늦은 이전 센터 응답 무시).
  const latest = useLatestRequest();
  const fetchData = useCallback(() => {
    if (!centerId) return Promise.resolve();
    const current = latest.start();
    return fetchHolidays(centerId)
      .then((list) => { if (current()) setHolidays(list); })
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

  async function handleAdd(force = false) {
    if (!centerId || !date) { setError("날짜를 선택해주세요"); return; }
    setBusy(true);
    try {
      const result = await addHoliday(centerId, date, reason.trim(), force);
      if (result.needsConfirm) {
        // 예약자가 있는 수업이 있으면 확인 요청
        setConfirmHoliday({ classCount: result.classCount, reservationCount: result.reservationCount });
        setBusy(false);
        return;
      }
      setReason("");
      setConfirmHoliday(null);
      const msg = result.deletedClasses > 0
        ? `휴무일 지정 완료 (수업 ${result.deletedClasses}개 폐강${result.cancelledReservations > 0 ? `, 예약 ${result.cancelledReservations}건 취소` : ""})`
        : "휴무일을 추가했어요";
      showToast(msg);
      await load();
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  async function handleDelete(h: Holiday) {
    if (!(await globalThis.appConfirm(`${fmtDate(h.date)} 휴무일을 삭제할까요?`))) return;
    setBusy(true);
    try {
      await deleteHoliday(h.id);
      showToast("삭제했어요");
      await load();
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  if (centers.length === 0 && !loading) {
    return (
      <div className="app-shell">
        <div className="back-header">
          <Link className="side" href="/manager" prefetch={false}>‹</Link>
          <div className="title">휴무일 설정</div>
          <div className="side" />
        </div>
        <div className="daylist-empty" style={{ paddingTop: 80 }}>운영 중인 센터가 없어요</div>
      </div>
    );
  }

  const today = todayStr();

  return (
    <div className="app-shell">
      {toast && <div className="toast">{toast}</div>}

      <div className="back-header">
        <Link className="side" href="/manager" prefetch={false}>‹</Link>
        <div className="title">휴무일 설정</div>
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

      <div className="perm-guide">
        휴무일로 지정하면 그날은 회원이 예약할 수 없어요. (정기휴무, 빙질정비 등)
      </div>

      {/* 추가 폼 */}
      {canManageHoliday ? (
        <div className="hol-add">
          <DatePicker value={date} onChange={setDate} label="휴무일 선택" />
          <input className="input-field" placeholder="사유 (선택)" aria-label="휴무 사유" value={reason} onChange={(e) => setReason(e.target.value)} />
          <button className="primary-btn small" disabled={busy} onClick={() => handleAdd()}>추가</button>
        </div>
      ) : (
        <div className="perm-guide">휴무일 지정 권한이 없어요 — 오너에게 문의하세요.</div>
      )}

      {error && <div className="error-toast">{error}<button onClick={() => setError(null)}>×</button></div>}

      {loading ? (
        <Loading />
      ) : holidays.length === 0 ? (
        <div className="daylist-empty" style={{ paddingTop: 30 }}>등록된 휴무일이 없어요</div>
      ) : (
        <div className="hol-list">
          {holidays.map((h) => {
            const past = h.date < today;
            return (
              <div key={h.id} className={`hol-row ${past ? "past" : ""}`}>
                <div className="hol-main">
                  <div className="hol-date">{fmtDate(h.date)}</div>
                  {h.reason && <div className="hol-reason">{h.reason}</div>}
                </div>
                {canManageHoliday && (
                  <button className="quiet-action danger" disabled={busy} onClick={() => handleDelete(h)}>삭제</button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {/* 예약자 있는 수업 폐강 확인(F08: 실제 동작은 삭제가 아니라 폐강 보존) */}
      {confirmHoliday && (
        <SheetOverlay className="sheet-overlay" swipeDismiss={false} onClick={() => setConfirmHoliday(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-title">휴무일로 지정할까요?</div>
            <div className="perm-guide" style={{ margin: "0 0 14px" }}>
              {date}에 수업 <b>{confirmHoliday.classCount}개</b>가 있고,
              그중 <b>{confirmHoliday.reservationCount}건</b>의 예약이 있어요.<br /><br />
              계속하면 <b>예약이 모두 취소되고 수업은 폐강 처리</b>돼요(수업 기록은 삭제되지 않고 폐강 상태로 남아요).
              반복수업이면 이 날짜만 폐강돼요. 휴무일을 삭제하면 폐강된 수업은 다시 예약 가능 상태로 돌아가요.
              취소된 회원에게는 별도로 안내해주세요.
            </div>
            <div className="del-options">
              <button className="del-opt danger" disabled={busy} onClick={() => handleAdd(true)}>
                <div className="del-opt-title">예약 취소하고 휴무일 지정</div>
                <div className="del-opt-sub">수업 {confirmHoliday.classCount}개 폐강 · 예약 {confirmHoliday.reservationCount}건 취소</div>
              </button>
              <button className="ghost-btn" style={{ width: "100%", marginTop: 10 }} onClick={() => setConfirmHoliday(null)}>취소</button>
            </div>
          </div>
        </SheetOverlay>
      )}
    </div>
  );
}
