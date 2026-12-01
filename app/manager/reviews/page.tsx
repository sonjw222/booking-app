"use client";

import { errMsg } from "../../components/errorMessage";
import Link from "next/link";
import SheetOverlay from "../../components/SheetOverlay";

/*
  매니저 - 후기 관리
  - 자기 센터에 달린 후기 모아보기
  - 답변 작성/수정
  - 악성 후기 삭제
*/

import { useCallback, useEffect, useState } from "react";
import { fetchMyCenters, type ManagedCenter } from "../../../lib/manager";
import {
  fetchCenterReviewsForManager, fetchReviewStats, replyToReview, deleteReviewAsManager,
  reviewPhotoUrl, type ManagerReview, type ReviewStats,
} from "../../../lib/reviews";
import Loading from "../../components/Loading";
import RichTextEditor from "../../components/RichTextEditor";
import { extractPlainText } from "../../../lib/security";
import { ZoomableImage } from "../../components/ImageViewer";
import { canSeeManagerMenu } from "../../../lib/roles";
import { useMyEffectivePerms } from "../../components/useMyEffectivePerms";
import { useLatestRequest } from "../../components/useLatestRequest";
import { useResetOnChange } from "../../components/useResetOnChange";

export default function ManagerReviewsPage() {
  const [centers, setCenters] = useState<ManagedCenter[]>([]);
  const [centerId, setCenterId] = useState<string | null>(null);
  const [reviews, setReviews] = useState<ManagerReview[]>([]);
  const [stats, setStats] = useState<ReviewStats>({ total: 0, avgRating: 0, noReply: 0 });
  const [filter, setFilter] = useState<"all" | "noreply">("all");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // 답변 작성 (서식 지원: HTML)
  const [replyFor, setReplyFor] = useState<ManagerReview | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replyAlign, setReplyAlign] = useState<"left" | "center" | "right">("left");
  const [replyFontSize, setReplyFontSize] = useState(15);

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

  function canDo(key: string): boolean {
    return canSeeManagerMenu(activeCenter?.isOwner ?? false, myPerms, key);
  }
  const canReplyReview = canDo("facility.review.reply");
  const canDeleteReview = canDo("facility.review.delete");

  // Issue #274 Batch 3 — 센터가 바뀔 때의 "불러오는 중" 표시는 렌더 중에 바로 켜고(이전 센터 목록이 한 프레임도 보이지 않음), 조회 결과는 가장 최근 요청의 것만 반영한다(늦은 이전 센터 응답 무시).
  const latest = useLatestRequest();
  const fetchData = useCallback(() => {
    if (!centerId) return Promise.resolve();
    const current = latest.start();
    return Promise.all([
      fetchCenterReviewsForManager(centerId),
      fetchReviewStats(centerId),
    ])
      .then(([rs, st]) => { if (!current()) return; setReviews(rs); setStats(st); })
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

  function openReply(r: ManagerReview) {
    setReplyFor(r);
    setReplyText(r.reply ?? "");
    setReplyAlign("left");
    setReplyFontSize(15);
  }

  async function handleReply() {
    if (!replyFor) return;
    setBusy(true);
    try {
      // HTML 태그를 벗긴 실제 텍스트가 비었으면 삭제로 간주
      const plain = replyText.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
      const toSave = plain ? replyText : "";
      await replyToReview(replyFor.id, toSave);
      showToast(plain ? "답변을 등록했어요" : "답변을 삭제했어요");
      setReplyFor(null);
      await load();
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  async function handleDelete(r: ManagerReview) {
    // 리뷰 내용이 HTML일 수 있어(굵게/색상 등), 확인창에는 태그를 뺀 실제
    // 글자만 미리보기로 보여준다(ConfirmDialog도 순수 텍스트로만 표시되므로
    // 이건 보안이 아니라 가독성 목적).
    const plainPreview = extractPlainText(r.content);
    if (!(await globalThis.appConfirm(
      `이 후기를 삭제할까요?\n\n` +
      `작성자: ${r.writerName}\n` +
      `내용: ${plainPreview.slice(0, 40)}${plainPreview.length > 40 ? "…" : ""}\n\n` +
      `되돌릴 수 없어요. 부적절한 내용일 때만 삭제해주세요.`
    ))) return;
    setBusy(true);
    try {
      await deleteReviewAsManager(r.id);
      showToast("후기를 삭제했어요");
      await load();
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  const shown = filter === "noreply" ? reviews.filter((r) => !r.reply) : reviews;

  return (
    <div className="app-shell">
      {error && <div className="error-toast">{error}<button onClick={() => setError(null)}>×</button></div>}
      {toast && <div className="toast">{toast}</div>}

      <div className="back-header">
        <Link className="side" href="/manager" prefetch={false}>‹</Link>
        <div className="title">후기 관리</div>
        <div className="side" />
      </div>

      {centers.length > 1 && (
        <div className="center-switcher">
          {centers.map((c) => (
            <button key={c.id} className={`center-chip ${c.id === centerId ? "on" : ""}`} onClick={() => setCenterId(c.id)}>{c.name}</button>
          ))}
        </div>
      )}

      {/* 요약 */}
      <div className="rv-stats">
        <div className="rv-stat">
          <span className="rv-stat-label">전체</span>
          <span className="rv-stat-value">{stats.total}</span>
        </div>
        <div className="rv-stat">
          <span className="rv-stat-label">평균 별점</span>
          <span className="rv-stat-value">
            {stats.avgRating > 0 ? `★ ${stats.avgRating}` : "-"}
          </span>
        </div>
        <div className="rv-stat">
          <span className="rv-stat-label">답변 대기</span>
          <span className="rv-stat-value warn">{stats.noReply}</span>
        </div>
      </div>

      <div className="mem-filters">
        <button className={`filter-chip ${filter === "all" ? "on" : ""}`} onClick={() => setFilter("all")}>전체</button>
        <button className={`filter-chip ${filter === "noreply" ? "on" : ""}`} onClick={() => setFilter("noreply")}>
          답변 대기 {stats.noReply > 0 ? `(${stats.noReply})` : ""}
        </button>
      </div>

      {loading ? <Loading /> : shown.length === 0 ? (
        <div className="daylist-empty" style={{ padding: "50px 20px" }}>
          {filter === "noreply" ? "답변을 기다리는 후기가 없어요" : "아직 후기가 없어요"}
        </div>
      ) : (
        <div className="mgr-review-list">
          {shown.map((r) => (
            <div key={r.id} className="mgr-review">
              <div className="mgr-review-head">
                <span className="review-stars">
                  {"★".repeat(r.rating)}<span className="review-stars-off">{"★".repeat(5 - r.rating)}</span>
                </span>
                <span className="mgr-review-writer">{r.writerName}</span>
                <span className="review-date">{r.createdAt}</span>
              </div>

              <div className="review-content" dangerouslySetInnerHTML={{ __html: r.content }} />

              {r.photos && r.photos.length > 0 && (
                <div className="review-photos">
                  {r.photos.map((ph, i) => (
                    <ZoomableImage
                      key={i} className="review-photo" src={reviewPhotoUrl(ph) ?? ""}
                      group={r.photos!.map((p) => reviewPhotoUrl(p) ?? "")} groupIndex={i}
                    />
                  ))}
                </div>
              )}

              {r.reply && (
                <div className="review-reply">
                  <div className="review-reply-head">
                    센터 답변 {r.repliedAt && <span className="review-reply-date">{r.repliedAt}</span>}
                  </div>
                  <div className="review-reply-body" dangerouslySetInnerHTML={{ __html: r.reply }} />
                </div>
              )}

              {(canReplyReview || canDeleteReview) && (
                <div className="review-actions">
                  {canReplyReview && (
                    <button className="review-edit" disabled={busy} onClick={() => openReply(r)}>
                      {r.reply ? "답변 수정" : "답변 달기"}
                    </button>
                  )}
                  {canDeleteReview && (
                    <button className="review-del" disabled={busy} onClick={() => handleDelete(r)}>삭제</button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 답변 시트 */}
      {replyFor && (
        <SheetOverlay className="sheet-overlay" onClick={() => setReplyFor(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-title">답변 {replyFor.reply ? "수정" : "달기"}</div>

            <div className="mgr-review-quote">
              <span className="review-stars">
                {"★".repeat(replyFor.rating)}<span className="review-stars-off">{"★".repeat(5 - replyFor.rating)}</span>
              </span>
              <div className="review-content" style={{ marginTop: 6 }} dangerouslySetInnerHTML={{ __html: replyFor.content }} />
            </div>

            <div className="menu-section-label" style={{ padding: "12px 0 6px" }}>답변 내용</div>
            <RichTextEditor
              html={replyText}
              align={replyAlign}
              fontSize={replyFontSize}
              onChangeHtml={setReplyText}
              onChangeAlign={setReplyAlign}
              onChangeFontSize={setReplyFontSize}
            />
            <div className="perm-guide" style={{ margin: "6px 0 0" }}>
              글자를 굵게·기울임·색상·크기로 꾸밀 수 있어요. 비우고 저장하면 기존 답변이 삭제돼요.
            </div>

            <div className="add-profile-actions" style={{ marginTop: 14 }}>
              <button className="ghost-btn" onClick={() => setReplyFor(null)}>취소</button>
              <button className="primary-btn" disabled={busy || !canReplyReview} onClick={handleReply}>저장</button>
            </div>
          </div>
        </SheetOverlay>
      )}

      <div style={{ height: 20 }} />
    </div>
  );
}
