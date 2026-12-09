"use client";

/*
  운영자 - 후기 신고 관리 (Release Blocker Cleanup Batch A)
  - 신고된 후기를 상태별(대기/확인완료/기각)로 조회
  - 신고 확인 완료 / 기각 처리
  - 필요하면 기존 매니저/운영자 후기 삭제 경로(deleteReviewAsManager) 그대로 재사용
    (새 삭제 경로를 만들지 않음 — 자동 삭제/차단은 이번 범위 밖)
*/

import { errMsg } from "../../components/errorMessage";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  fetchReviewReportsForAdmin, resolveReviewReport, deleteReviewAsManager,
  REVIEW_REPORT_REASON_LABELS, type ReviewReportForAdmin, type ReviewReportStatus,
} from "../../../lib/reviews";
import { checkPlatformAdmin } from "../../../lib/admin";
import Loading from "../../components/Loading";
import { useLatestRequest } from "../../components/useLatestRequest";
import { useResetOnChange } from "../../components/useResetOnChange";

const STATUS_TABS: { key: ReviewReportStatus; label: string }[] = [
  { key: "pending", label: "대기" },
  { key: "reviewed", label: "확인 완료" },
  { key: "dismissed", label: "기각" },
];

export default function AdminReviewReportsPage() {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [status, setStatus] = useState<ReviewReportStatus>("pending");
  const [reports, setReports] = useState<ReviewReportForAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  function showToast(m: string) { setToast(m); setTimeout(() => setToast(null), 2000); }

  // Issue #274 Batch 5B — 조회 응답은 "가장 최근에 시작한 요청"일 때만 반영(상태 변경은 then/catch/finally 콜백 안)하고, 탭(상태) 변경·재요청·언마운트 때 이전 응답은 버린다.
  //  운영자 확인(checkPlatformAdmin)은 그대로 먼저 하고(비운영자는 조회 요청을 보내지 않음), 운영자일 때만 현재 상태 탭의 목록을 조회한다 — 예전의 두 effect(마운트 후 조회·상태 변경 시 재조회)를 하나로 합쳐 같은 시점에 같은 요청 수로 조회한다.
  const latest = useLatestRequest();
  const fetchData = useCallback((s: ReviewReportStatus) => {
    const current = latest.start();
    return fetchReviewReportsForAdmin(s)
      .then((list) => { if (current()) setReports(list); })
      .catch((e) => { if (current()) setError(errMsg(e)); })
      .finally(() => { if (current()) setLoading(false); });
  }, [latest]);
  // 처리(확인/기각/삭제) 직후 재조회 — 로딩 표시 → 오류 초기화 → 조회(예전 load 와 동일).
  const load = useCallback(async (s: ReviewReportStatus) => {
    setLoading(true); setError(null);
    await fetchData(s);
  }, [fetchData]);

  useEffect(() => {
    let mounted = true;
    void checkPlatformAdmin().then((admin) => {
      if (!mounted) return;
      setIsAdmin(admin);
      if (!admin) setLoading(false);
    });
    return () => { mounted = false; };
  }, []);

  // 탭(상태)이 바뀌면 같은 렌더에서 로딩 표시 + 오류 초기화(운영자 확인이 끝난 뒤에만 — 확인 전에는 처음부터 loading=true 라 그대로).
  useResetOnChange([status], () => { if (isAdmin) { setLoading(true); setError(null); } });
  useEffect(() => {
    if (!isAdmin) return;
    void fetchData(status);
    return () => latest.cancel();
  }, [isAdmin, status, fetchData, latest]);

  async function handleResolve(reportId: string, next: "reviewed" | "dismissed") {
    setBusyId(reportId);
    try {
      await resolveReviewReport(reportId, next);
      showToast(next === "reviewed" ? "확인 완료로 처리했어요" : "신고를 기각했어요");
      await load(status);
    } catch (e) { setError(errMsg(e)); }
    finally { setBusyId(null); }
  }

  async function handleDeleteReview(report: ReviewReportForAdmin) {
    if (!(await globalThis.appConfirm("이 후기를 삭제할까요? 되돌릴 수 없어요."))) return;
    setBusyId(report.id);
    try {
      await deleteReviewAsManager(report.reviewId);
      await resolveReviewReport(report.id, "reviewed");
      showToast("후기를 삭제하고 신고를 처리했어요");
      await load(status);
    } catch (e) { setError(errMsg(e)); }
    finally { setBusyId(null); }
  }

  if (isAdmin === false) {
    return (
      <div className="app-shell">
        <div className="back-header">
          <Link className="side" href="/admin" prefetch={false}>‹</Link>
          <div className="title">후기 신고 관리</div>
          <div className="side" />
        </div>
        <div className="daylist-empty" style={{ paddingTop: 80 }}>
          플랫폼 운영자만 접근할 수 있는 화면이에요
        </div>
      </div>
    );
  }
  if (isAdmin === null) return <div className="app-shell"><Loading /></div>;

  return (
    <div className="app-shell">
      <div className="back-header">
        <Link className="side" href="/admin" prefetch={false}>‹</Link>
        <div className="title">후기 신고 관리</div>
        <div className="side" />
      </div>

      <div style={{ display: "flex", gap: 8, padding: "10px 16px" }}>
        {STATUS_TABS.map((t) => (
          <button
            key={t.key}
            className={`filter-chip ${status === t.key ? "on" : ""}`}
            onClick={() => setStatus(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <div className="auth-msg error" style={{ margin: "0 16px 8px" }}>{error}</div>}
      {toast && <div className="toast">{toast}</div>}

      {loading ? (
        <Loading />
      ) : reports.length === 0 ? (
        <div className="daylist-empty" style={{ padding: "40px 20px" }}>
          {status === "pending" ? "대기 중인 신고가 없어요" : "해당 상태의 신고가 없어요"}
        </div>
      ) : (
        <div style={{ padding: "0 16px 40px" }}>
          {reports.map((r) => (
            <div key={r.id} className="admin-card" style={{ marginBottom: 12 }}>
              <div className="admin-row">
                <span className="k">신고 사유</span>
                <span className="v">{REVIEW_REPORT_REASON_LABELS[r.reason]}</span>
              </div>
              {r.detail && (
                <div className="admin-row">
                  <span className="k">상세</span>
                  <span className="v">{r.detail}</span>
                </div>
              )}
              <div className="admin-row">
                <span className="k">신고자</span>
                <span className="v">{r.reporterName}</span>
              </div>
              <div className="admin-row">
                <span className="k">신고 시각</span>
                <span className="v">{r.createdAt}</span>
              </div>
              <div className="admin-row">
                <span className="k">후기 작성자</span>
                <span className="v">{r.reviewWriterName} ({"★".repeat(r.reviewRating)})</span>
              </div>
              <div className="admin-row" style={{ alignItems: "flex-start" }}>
                <span className="k">후기 내용</span>
                <span className="v" dangerouslySetInnerHTML={{ __html: r.reviewContent }} />
              </div>

              {status === "pending" && (
                <div className="add-profile-actions" style={{ marginTop: 12 }}>
                  <button className="ghost-btn" disabled={busyId === r.id} onClick={() => handleResolve(r.id, "dismissed")}>
                    기각
                  </button>
                  <button className="ghost-btn" disabled={busyId === r.id} onClick={() => handleDeleteReview(r)}>
                    후기 삭제
                  </button>
                  <button className="primary-btn" disabled={busyId === r.id} onClick={() => handleResolve(r.id, "reviewed")}>
                    확인 완료
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
