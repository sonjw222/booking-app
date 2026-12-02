"use client";

import { errMsg } from "../../../components/errorMessage";
import Link from "next/link";
import SheetOverlay from "../../../components/SheetOverlay";

/*
  매니저 - 알림톡 보내기 (더보기 > 알림톡 > 알림톡 보내기)
  회원탭(app/manager/members/page.tsx)의 발송 시트와 같은 컴포저(AlimtalkComposer)·같은
  발송 함수(sendAlimtalkToMembers)를 재사용한다 — 여기는 회원탭 진입 없이 검색으로 대상을
  골라 바로 보내는 진입점.
*/

import { useCallback, useEffect, useState } from "react";
import Loading from "../../../components/Loading";
import AlimtalkComposer, {
  emptyAlimtalkBlocks, flattenAlimtalkBlocks, hasAlimtalkContent, type AlimtalkBlock,
} from "../../../components/AlimtalkComposer";
import { fetchMyCenters, type ManagedCenter } from "../../../../lib/manager";
import { useCenterPermissionGate } from "../../../../lib/permissionGate";
import PermissionGateShell from "../../../components/PermissionGateShell";
import {
  fetchMembers, fetchGrades, sendAlimtalkToMembers, type CenterMember, type Grade,
} from "../../../../lib/members";
import {
  fetchAlimtalkTemplates, extractTemplateVariables,
  ALIMTALK_AUTO_VARIABLE_NAMES, type AlimtalkTemplate,
} from "../../../../lib/alimtalk";
import { fetchCenterSubscription } from "../../../../lib/centerSubscription";
import { useLatestRequest } from "../../../components/useLatestRequest";
import { useResetOnChange } from "../../../components/useResetOnChange";

const STATUS_LABEL: Record<string, string> = {
  active: "이용중", expired: "만료", dormant: "휴면",
};

export default function AlimtalkSendPage() {
  const [centers, setCenters] = useState<ManagedCenter[]>([]);
  const [centerId, setCenterId] = useState<string | null>(null);
  const [members, setMembers] = useState<CenterMember[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [gradeFilter, setGradeFilter] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [keyword, setKeyword] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [composerOpen, setComposerOpen] = useState(false);
  const [blocks, setBlocks] = useState<AlimtalkBlock[]>(emptyAlimtalkBlocks());
  const [templates, setTemplates] = useState<AlimtalkTemplate[]>([]);
  const [templateId, setTemplateId] = useState("");
  // 2026-10-01(A-4/A-5) — 템플릿의 변수 중 자동으로 알 수 없는 것(예: [[수업명]],
  // [[예약일시]])은 매니저가 여기서 직접 값을 입력한다. 선택한 대상 전원에게 동일하게
  // 적용되고(회원마다 다른 [[회원명]] 등은 자동으로 채워짐 — resolveKnownAlimtalkVariables),
  // 전부 채우기 전에는 발송 버튼을 막는다(A-6, 원문 그대로 발송 금지).
  const [manualVars, setManualVars] = useState<Record<string, string>>({});
  const [addonEnabled, setAddonEnabled] = useState(true); // 확인 전까지는 막지 않음(로딩 중 깜빡임 방지)
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(m: string) { setToast(m); setTimeout(() => setToast(null), 2600); }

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

  // 센터가 바뀔 때만 다시 불러오는 것들(필터/검색과 무관) — 템플릿 목록, 등급 목록,
  // 애드온 신청 여부.
  // Issue #274 Batch 4A — 센터가 바뀌면 이전 센터의 등급·템플릿·애드온 응답은 무시한다(발송 대상 등급이 이전 센터 것으로 보이면 안 됨). 순서(등급 → 템플릿 → 애드온)와 각 조회의 실패 처리(빈 목록/애드온 허용)는 예전과 같고,
  // 센터가 이미 바뀌었으면 남은 조회는 시작하지 않는다.
  const latestMeta = useLatestRequest();
  const fetchMeta = useCallback(() => {
    if (!centerId) return Promise.resolve();
    const current = latestMeta.start();
    return fetchGrades(centerId)
      .then((list) => { if (current()) setGrades(list); }, () => { if (current()) setGrades([]); })
      // 템플릿 관리 화면(app/manager/alimtalk/templates)에서 만든 템플릿을 여기서 바로
      // 불러올 방법이 없어 보낼 때마다 처음부터 다시 타이핑해야 했다(2026-09-06 UX 감사).
      .then(() => (current() ? fetchAlimtalkTemplates(centerId).then((list) => { if (current()) setTemplates(list); }, () => { if (current()) setTemplates([]); }) : undefined))
      // 알림톡 애드온 미신청 센터는 어차피 서버(send-alimtalk)가 발송을 거부하므로,
      // 여러 명 실패 토스트를 보고 나서야 알게 되는 대신 여기서 미리 안내한다.
      .then(() => (current() ? fetchCenterSubscription(centerId).then((sub) => { if (current()) setAddonEnabled(sub?.alimtalkAddon ?? false); }, () => { if (current()) setAddonEnabled(true); }) : undefined));
  }, [centerId, latestMeta]);
  // 센터가 바뀌면 이전 센터의 등급·템플릿·애드온 상태를 같은 렌더에서 초기값으로 되돌린다(이전 센터 등급이 새 센터 화면에 남지 않음 — 발송 대상 등급 선택이 이전 센터 것으로 보이면 안 됨).
  // 초기값은 첫 진입과 같다(애드온은 확인 전까지 막지 않음 — 로딩 중 깜빡임 방지 정책 유지). 센터가 없으면(null) 예전처럼 아무것도 하지 않는다.
  useResetOnChange([centerId], () => { if (centerId) { setGrades([]); setTemplates([]); setAddonEnabled(true); } });
  useEffect(() => { void fetchMeta(); return () => latestMeta.cancel(); }, [fetchMeta, latestMeta]);

  // 발송 화면도 알림톡 메뉴와 같은 권한(message.alimtalk.view). 확인 중·확인 실패는 허용이 아니다(fail-closed).
  const gateRaw = useCenterPermissionGate(centers, centerId, "message.alimtalk.view");
  const gate = centers.length === 0 && !loading ? "denied" : gateRaw;

  // 등급/상태 필터 + 검색(콤마로 여러 명 동시 검색 가능, lib/members.ts의 fetchMembers 참고)
  const loadMembers = useCallback(async () => {
    if (!centerId) return;
    setLoading(true); setError(null);
    try {
      setMembers(await fetchMembers(centerId, { gradeId: gradeFilter, status: statusFilter, keyword, searchField: "all" }));
    } catch (e) { setError(errMsg(e)); }
    finally { setLoading(false); }
  }, [centerId, gradeFilter, statusFilter, keyword]);

  // 검색어 입력 중엔 300ms 기다렸다 조회 (결과 깜빡임 방지, app/manager/members와 동일 패턴)
  useEffect(() => {
    const t = setTimeout(() => { loadMembers(); }, 300);
    return () => clearTimeout(t);
  }, [loadMembers]);

  function toggle(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function selectAllFiltered() {
    setSelectedIds(new Set(members.filter((m) => m.phone?.trim()).map((m) => m.id)));
  }

  // 2026-10-01(A-5) — 현재 문구의 변수 중 자동으로 못 채우는 것(입력창이 필요한 것)만 뽑는다.
  // ALIMTALK_AUTO_VARIABLE_NAMES에 있는 건 발송 시 대상별로 자동 치환되니 여기서 빼도 된다.
  const composerContent = flattenAlimtalkBlocks(blocks);
  const manualVarNames = extractTemplateVariables(composerContent).filter(
    (v) => !ALIMTALK_AUTO_VARIABLE_NAMES.includes(v)
  );
  const manualVarsFilled = manualVarNames.every((v) => manualVars[v]?.trim());

  async function handleSend() {
    if (!centerId || selectedIds.size === 0 || !hasAlimtalkContent(blocks) || !manualVarsFilled) return;
    const targets = members.filter((m) => selectedIds.has(m.id));
    if (targets.length !== selectedIds.size || targets.some((m) => !m.phone?.trim())) {
      setError("선택한 회원의 연락처가 변경됐어요. 전화번호를 확인하고 다시 선택해주세요.");
      return;
    }
    const content = flattenAlimtalkBlocks(blocks);
    // 승인된 템플릿을 고르고 문구를 그대로 뒀을 때만 templateCode를 실어 진짜 카카오 알림톡으로
    // 나가게 한다 — 고른 뒤 내용을 고치면(아래 onChange에서) 선택이 자동 해제되므로, 여기 남아있는
    // templateId는 항상 "문구가 승인된 템플릿과 일치"를 뜻한다.
    const selectedTemplate = templates.find((t) => t.id === templateId);
    const templateCode =
      selectedTemplate && selectedTemplate.status === "approved" && selectedTemplate.aligoTemplateCode
        ? selectedTemplate.aligoTemplateCode
        : undefined;
    // 알림톡(templateCode 있음)과 SMS는 건당 요금이 다르다 — SMS로 나갈 때는 실수로 카톡인 줄
    // 알고 다수 발송하는 걸 막기 위해 매번 확인받는다(app/components/AppConfirmProvider.tsx,
    // 다른 화면의 삭제/취소 확인과 같은 패턴).
    if (!templateCode) {
      const recipientCount = targets.filter((m) => m.phone).length;
      const ok = await globalThis.appConfirm(
        `카카오 알림톡이 아니라 SMS로 나가요.\n번호가 있는 ${recipientCount}명에게 SMS 요금이 발생해요 — 계속할까요?`
      );
      if (!ok) return;
    }
    setSending(true);
    try {
      const centerName = centers.find((c) => c.id === centerId)?.name ?? "";
      // 2026-10-01(A-4) — 회원마다 다른 자동 변수(회원명/수강권명/잔여횟수/잔여일)를 채울 수
      // 있도록 대상 목록에 passName/remainingCount/expiresAt도 같이 넘긴다(기존엔 name/phone만
      // 넘겨서 [[회원명]] 조차 자동으로 안 채워졌다).
      const result = await sendAlimtalkToMembers(
        targets.map((m) => ({ name: m.name, phone: m.phone, passName: m.passName, remainingCount: m.remainingCount, expiresAt: m.expiresAt })),
        content, centerId, templateCode, { centerName, commonVariables: manualVars }
      );
      const parts: string[] = [];
      if (result.sent > 0) parts.push(`${result.sent}명 발송`);
      if (result.skipped > 0) parts.push(`${result.skipped}명 번호 없음`);
      if (result.failed > 0) parts.push(`${result.failed}명 실패`);
      if (result.unresolved > 0) parts.push(`${result.unresolved}명 변수 미입력으로 건너뜀`);
      showToast(parts.join(" · "));
      setSelectedIds(new Set());
      setComposerOpen(false);
      setBlocks(emptyAlimtalkBlocks());
      setTemplateId("");
      setManualVars({});
    } catch (e) { setError(errMsg(e)); }
    finally { setSending(false); }
  }

  function closeComposer() {
    if (sending) return;
    setComposerOpen(false);
    setBlocks(emptyAlimtalkBlocks());
    setTemplateId("");
    setManualVars({});
  }

  if (centers.length === 0 && !loading) {
    return (
      <div className="app-shell recipient-page">
        <div className="back-header">
          <Link className="side" href="/manager/alimtalk" prefetch={false}>‹</Link>
          <div className="title">알림톡 보내기</div>
          <div className="side" />
        </div>
        <div className="daylist-empty" style={{ paddingTop: 80 }}>운영 중인 센터가 없어요</div>
      </div>
    );
  }
  if (gate !== "allowed") return <PermissionGateShell title="알림톡 보내기" backHref="/manager/alimtalk" state={gate} what="알림톡 보내기" centers={centers} centerId={centerId} onSelectCenter={setCenterId} error={error} />;

  return (
    <div className="app-shell recipient-page">
      <div className="back-header">
        <Link className="side" href="/manager/alimtalk" prefetch={false}>‹</Link>
        <div className="title">알림톡 보내기</div>
        <div className="side" />
      </div>

      {centers.length > 1 && (
        <div className="center-switcher">
          {centers.map((c) => (
            <button aria-pressed={c.id === centerId} key={c.id} className={`center-chip ${c.id === centerId ? "on" : ""}`} onClick={() => { setCenterId(c.id); setSelectedIds(new Set()); setComposerOpen(false); setBlocks(emptyAlimtalkBlocks()); setTemplateId(""); }}>
              {c.name}
            </button>
          ))}
        </div>
      )}

      {error && <div className="daylist-empty" style={{ margin: "0 20px 10px" }}>{error}</div>}

      {!loading && !addonEnabled && (
        <div className="daylist-empty" style={{ margin: "0 20px 10px" }}>
          이 센터는 카카오 알림톡/SMS 발송 애드온을 신청하지 않아 발송할 수 없어요. 플랫폼 운영자에게 문의해주세요.
        </div>
      )}

      {addonEnabled && (
        <>
          <div className="recipient-search">
            <label htmlFor="recipient-search">발송 대상 검색</label>
            <input
              id="recipient-search"
              className="input-field"
              placeholder="이름 또는 전화번호 검색"
              aria-describedby="recipient-search-help"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
            <p id="recipient-search-help">여러 명을 찾으려면 쉼표로 구분하세요. 예: 회원1, 회원2</p>
          </div>

          <div className="mem-filters">
            <button aria-pressed={!gradeFilter} className={`filter-chip ${!gradeFilter ? "on" : ""}`} onClick={() => setGradeFilter(null)}>등급 전체</button>
            {grades.map((g) => (
              <button aria-pressed={gradeFilter === g.id} key={g.id} className={`filter-chip ${gradeFilter === g.id ? "on" : ""}`} onClick={() => setGradeFilter(g.id)}>
                <span className="grade-dot" style={{ background: g.color ?? "var(--line-strong)" }} />{g.name}
              </button>
            ))}
          </div>
          <div className="mem-filters">
            <button aria-pressed={!statusFilter} className={`filter-chip ${!statusFilter ? "on" : ""}`} onClick={() => setStatusFilter(null)}>상태 전체</button>
            {Object.entries(STATUS_LABEL).map(([k, v]) => (
              <button aria-pressed={statusFilter === k} key={k} className={`filter-chip ${statusFilter === k ? "on" : ""}`} onClick={() => setStatusFilter(k)}>{v}</button>
            ))}
          </div>

          <div className="recipient-toolbar">
            <span className="info" aria-live="polite">{selectedIds.size > 0 ? `${selectedIds.size}명 선택됨 (전체 ${members.length}명 중)` : `${members.length}명`}</span>
            <div className="recipient-actions">
              {selectedIds.size > 0 && <button className="outline-action compact" onClick={() => setSelectedIds(new Set())}>선택 해제</button>}
              <button className="outline-action compact" onClick={selectAllFiltered} disabled={members.length === 0}>검색결과 전체 선택</button>
            </div>
          </div>

          {loading ? (
            <Loading />
          ) : (
            <div className="recipient-list">
              <div className="recipient-columns" aria-hidden="true"><span>회원 이름</span><span>전화번호</span><span>연락처 상태</span></div>
              {members.length === 0 ? (
                <div className="daylist-empty">회원이 없어요</div>
              ) : (
                members.map((m) => (
                  <label key={m.id} className={`recipient-row ${selectedIds.has(m.id) ? "selected" : ""}`}>
                    <input type="checkbox" aria-label={`${m.name} 선택`} disabled={!m.phone?.trim()} checked={selectedIds.has(m.id)} onChange={() => toggle(m.id)} />
                    <span className="recipient-name">{m.name}</span>
                    <span className="recipient-phone">{m.phone || "번호 없음"}</span>
                    <span className="recipient-status">{m.phone ? "번호 등록됨" : "전화번호 필요"}</span>
                  </label>
                ))
              )}
            </div>
          )}
        </>
      )}

      {addonEnabled && <div className="recipient-sticky-action">
        <button className="primary-btn" disabled={selectedIds.size === 0 || loading} onClick={() => setComposerOpen(true)}>
          {selectedIds.size}명에게 알림톡 보내기
        </button>
      </div>}

      {composerOpen && (
        <SheetOverlay className="sheet-overlay" onClick={closeComposer}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-title">알림톡 보내기</div>
            <div className="perm-guide" style={{ margin: "0 0 10px" }}>
              선택한 {selectedIds.size}명에게 보내요. 발송 전 연락처를 다시 확인해요.
            </div>
            {templates.length > 0 && (
              <select
                className="input-field"
                style={{ marginBottom: 10 }}
                value={templateId}
                disabled={sending}
                onChange={(e) => {
                  const id = e.target.value;
                  setTemplateId(id);
                  const t = templates.find((x) => x.id === id);
                  if (t) setBlocks([{ type: "text", value: t.content }]);
                  setManualVars({}); // 템플릿이 바뀌면 변수 목록도 바뀌니 입력값 초기화
                }}
              >
                <option value="">템플릿 불러오기 (선택)</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>{t.title}{t.status !== "approved" ? ` · ${t.status === "pending" ? "승인대기" : t.status === "rejected" ? "반려됨" : "임시"}` : ""}</option>
                ))}
              </select>
            )}
            <AlimtalkComposer
              blocks={blocks}
              onChange={(next) => {
                setBlocks(next);
                // 템플릿을 고른 뒤 문구를 고치면 더 이상 승인된 템플릿과 일치하지 않으므로
                // 선택을 풀어 SMS 대체발송으로만 나가게 한다(발송 시 알리고가 거부하는 것보다
                // 미리 막는 편이 안전).
                if (templateId) {
                  const t = templates.find((x) => x.id === templateId);
                  if (t && flattenAlimtalkBlocks(next) !== t.content) setTemplateId("");
                }
              }}
              disabled={sending}
            />
            {/* 2026-10-01(A-4/A-5/A-6) — [[회원명]]처럼 대상마다 자동으로 채워지는 변수는
                입력창 없이 그대로 두고, [[수업명]]/[[예약일시]]처럼 자동으로 알 수 없는 변수만
                여기서 미리 입력받는다. 전부 채우기 전에는 발송을 막는다(원문 placeholder
                그대로 발송 금지). */}
            {manualVarNames.length > 0 && (
              <div className="alimtalk-manual-vars" style={{ margin: "0 0 10px" }}>
                <div className="menu-section-label" style={{ padding: "2px 0 6px" }}>
                  자동으로 알 수 없는 변수 — 직접 입력해주세요
                </div>
                {manualVarNames.map((v) => (
                  <input
                    key={v}
                    aria-label={v}
                    className="input-field"
                    style={{ marginBottom: 8 }}
                    placeholder={v}
                    value={manualVars[v] ?? ""}
                    disabled={sending}
                    onChange={(e) => setManualVars((prev) => ({ ...prev, [v]: e.target.value }))}
                  />
                ))}
              </div>
            )}
            <div className="perm-guide" style={{ margin: "4px 0 0" }}>
              {(() => {
                const t = templates.find((x) => x.id === templateId);
                return t && t.status === "approved" && t.aligoTemplateCode
                  ? "승인된 템플릿 그대로 보내면 카카오 알림톡으로 나가요."
                  : "카카오 알림톡은 승인된 템플릿 문구 그대로만 가능해요 — 지금은 SMS로 나가요.";
              })()}
            </div>
            {manualVarNames.length > 0 && !manualVarsFilled && (
              <div className="perm-guide is-error" style={{ margin: "4px 0 0" }}>
                {manualVarNames.join(", ")}을(를) 입력해 주세요.
              </div>
            )}
            <div className="add-profile-actions">
              <button className="ghost-btn" disabled={sending} onClick={closeComposer}>취소</button>
              <button className="primary-btn" disabled={sending || !hasAlimtalkContent(blocks) || !manualVarsFilled} onClick={handleSend}>
                {sending ? "발송 중..." : "발송"}
              </button>
            </div>
          </div>
        </SheetOverlay>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
