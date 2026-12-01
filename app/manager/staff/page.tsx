"use client";

import { errMsg } from "../../components/errorMessage";
import Link from "next/link";
import SheetOverlay from "../../components/SheetOverlay";

/*
  매니저 - 스태프 & 권한 관리
  - 스태프 탭: 초대(계정 검색), 역할 변경, 삭제
  - 권한 탭: 역할 선택 → 카테고리별 권한 체크 → 저장
    (권한 목록은 DB의 permissions 카탈로그를 읽어서 자동으로 그려짐)
*/

import { useCallback, useEffect, useState } from "react";
import Loading from "../../components/Loading";
import UiIcon from "../../components/UiIcon";
import { fetchMyCenters, type ManagedCenter } from "../../../lib/manager";
import { useMyEffectivePerms } from "../../components/useMyEffectivePerms";
import { useLatestRequest } from "../../components/useLatestRequest";
import { useResetOnChange } from "../../components/useResetOnChange";
import {
  fetchPermissions, fetchRoles, createRole, deleteRole,
  fetchRolePermissions, saveRolePermissions,
  fetchStaff, searchAccounts, type StaffCandidate, inviteStaff, updateStaffRole, removeStaff,
  buildTree, togglePermission, CATEGORY_LABEL,
  canSeeManagerMenu,
  type Permission, type Role, type Staff,
} from "../../../lib/roles";

type Tab = "staff" | "perm";

export default function StaffPage() {
  const [centers, setCenters] = useState<ManagedCenter[]>([]);
  const [centerId, setCenterId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("staff");

  const [roles, setRoles] = useState<Role[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [perms, setPerms] = useState<Permission[]>([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // 권한 탭 상태
  const [activeRoleId, setActiveRoleId] = useState<string | null>(null);
  const [activeCat, setActiveCat] = useState<string>("facility");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dirty, setDirty] = useState(false);

  // 시트
  const [inviteSheet, setInviteSheet] = useState(false);
  const [searchKw, setSearchKw] = useState("");
  const [found, setFound] = useState<StaffCandidate[]>([]);
  const [searchedOnce, setSearchedOnce] = useState(false);   // 검색을 실행했는지(0건 안내용)
  const [searchMsg, setSearchMsg] = useState<string | null>(null);   // 번호 형식/검색 오류 안내(시트 안에 표시)
  const [inviteRoleId, setInviteRoleId] = useState<string>("");
  const [roleSheet, setRoleSheet] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");
  const [staffDetail, setStaffDetail] = useState<Staff | null>(null);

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

  // Issue #274 Batch 3 — 센터가 바뀔 때의 "불러오는 중" 표시는 렌더 중에 바로 켜고(이전 센터 목록이 한 프레임도 보이지 않음), 조회 결과는 가장 최근 요청의 것만 반영한다(늦은 이전 센터 응답 무시).
  const latest = useLatestRequest();
  const fetchData = useCallback(() => {
    if (!centerId) return Promise.resolve();
    const current = latest.start();
    return Promise.all([
      fetchRoles(centerId), fetchStaff(centerId), fetchPermissions(),
    ])
      .then(([rs, st, ps]) => {
        if (!current()) return;
        setRoles(rs); setStaff(st); setPerms(ps);
        // 오너가 아닌 첫 역할을 기본 선택 (오너는 모든 권한 자동 보유라 편집 불필요)
        const editable = rs.find((r) => !r.isOwner);
        // PERF-044: activeRoleId를 deps에 두면 첫 로드 직후 load가 재생성되어 역할/스태프/권한 3요청이 한 번 더 나갔다 → 함수형 갱신으로 의존 제거
        if (editable) setActiveRoleId((prev) => prev ?? editable.id);
      })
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

  const activeCenter = centers.find((c) => c.id === centerId);

  // 이 화면 자체는 오너/매니저 누구나 열 수 있지만(메뉴 노출은 별도), 버튼별로
  // 실제 서버 권한(facility.staff.*, facility.role_permission)이 있는지 미리 계산해
  // 없는 버튼은 눌러도 RLS에 막힐 걸 미리 숨긴다 — 오너는 항상 전권.
  const myPerms = useMyEffectivePerms(activeCenter, setError);

  function canDo(key: string): boolean {
    return canSeeManagerMenu(activeCenter?.isOwner ?? false, myPerms, key);
  }
  const canAddStaff = canDo("facility.staff.create");
  const canUpdateStaffRole = canDo("facility.staff.update");
  const canRemoveStaff = canDo("facility.staff.delete");
  const canManageRolePermissions = canDo("facility.role_permission");

  // 역할 바뀌면 그 역할의 권한 불러오기
  useEffect(() => {
    if (!activeRoleId) return;
    (async () => {
      try {
        const keys = await fetchRolePermissions(activeRoleId);
        setSelected(new Set(keys));
        setDirty(false);
      } catch (e) { setError(errMsg(e)); }
    })();
  }, [activeRoleId]);

  function handleToggle(key: string, checked: boolean) {
    setSelected((prev) => togglePermission(perms, prev, key, checked));
    setDirty(true);
  }

  function handleSelectAllInCat() {
    const keys = perms.filter((p) => p.category === activeCat).map((p) => p.key);
    setSelected((prev) => {
      const next = new Set(prev);
      keys.forEach((k) => next.add(k));
      return next;
    });
    setDirty(true);
  }

  function handleDeselectAllInCat() {
    const keys = new Set(perms.filter((p) => p.category === activeCat).map((p) => p.key));
    setSelected((prev) => {
      const next = new Set(prev);
      keys.forEach((k) => next.delete(k));
      return next;
    });
    setDirty(true);
  }

  async function handleSavePerms() {
    if (!activeRoleId) return;
    setBusy(true);
    try {
      await saveRolePermissions(activeRoleId, Array.from(selected));
      showToast("권한을 저장했어요");
      setDirty(false);
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  // 스태프 후보 검색: 센터별 서버 RPC, 정확한 전체 휴대폰 번호만(이름/번호 일부 전역 검색 없음)
  async function handleSearch() {
    if (!centerId) return;
    setSearchMsg(null); setFound([]); setSearchedOnce(false);
    try { setFound(await searchAccounts(centerId, searchKw)); setSearchedOnce(true); }
    catch (e) { setSearchMsg(errMsg(e)); }
  }

  async function handleInvite(accountId: string) {
    if (!centerId || !inviteRoleId) { setError("역할을 선택해주세요"); return; }
    setBusy(true);
    try {
      await inviteStaff(centerId, accountId, inviteRoleId);
      showToast("스태프를 추가했어요");
      setInviteSheet(false); setSearchKw(""); setFound([]); setSearchedOnce(false); setSearchMsg(null);
      await load();
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  async function handleChangeRole(roleId: string) {
    if (!staffDetail) return;
    setBusy(true);
    try {
      await updateStaffRole(staffDetail.id, roleId);
      showToast("역할을 변경했어요");
      setStaffDetail(null);
      await load();
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  async function handleRemoveStaff(s: Staff) {
    if (s.isOwner) { setError("오너는 삭제할 수 없어요"); return; }
    if (!(await globalThis.appConfirm(`${s.name} 님을 스태프에서 제외할까요?`))) return;
    setBusy(true);
    try {
      await removeStaff(s.id);
      showToast("스태프를 제외했어요");
      setStaffDetail(null);
      await load();
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  async function handleCreateRole() {
    if (!centerId || !newRoleName.trim()) { setError("역할 이름을 입력해주세요"); return; }
    setBusy(true);
    try {
      await createRole(centerId, newRoleName.trim());
      setNewRoleName("");
      showToast("역할을 추가했어요");
      await load();
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  async function handleDeleteRole(r: Role) {
    if (r.isSystem) { setError("기본 역할은 삭제할 수 없어요"); return; }
    if (!(await globalThis.appConfirm(`'${r.name}' 역할을 삭제할까요?`))) return;
    setBusy(true);
    try {
      await deleteRole(r.id);
      showToast("역할을 삭제했어요");
      if (activeRoleId === r.id) setActiveRoleId(null);
      await load();
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  if (centers.length === 0 && !loading) {
    return (
      <div className="app-shell">
        <div className="back-header">
          <Link className="side" href="/manager" prefetch={false}>‹</Link>
          <div className="title">스태프 & 권한</div>
          <div className="side" />
        </div>
        <div className="daylist-empty" style={{ paddingTop: 80 }}>운영 중인 센터가 없어요</div>
      </div>
    );
  }

  const activeRole = roles.find((r) => r.id === activeRoleId) ?? null;
  const tree = buildTree(perms, activeCat);

  return (
    <div className="app-shell">
      {toast && <div className="toast">{toast}</div>}

      <div className="back-header">
        <Link className="side" href="/manager" prefetch={false}>‹</Link>
        <div className="title">스태프 & 권한</div>
        <div className="side" />
      </div>

      {centers.length > 1 && (
        <div className="center-switcher">
          {centers.map((c) => (
            <button aria-pressed={c.id === centerId} key={c.id} className={`center-chip ${c.id === centerId ? "on" : ""}`} onClick={() => setCenterId(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
      )}

      <div className="perm-tabs">
        <button aria-pressed={tab === "staff"} className={`perm-tab ${tab === "staff" ? "on" : ""}`} onClick={() => setTab("staff")}>스태프</button>
        <button aria-pressed={tab === "perm"} className={`perm-tab ${tab === "perm" ? "on" : ""}`} onClick={() => setTab("perm")}>역할별 권한</button>
      </div>

      {error && <div className="error-toast">{error}<button onClick={() => setError(null)}>×</button></div>}

      {loading ? (
        <Loading />
      ) : tab === "staff" ? (
        /* ---------- 스태프 탭 ---------- */
        <>
          <div className="mem-toolbar">
            <span className="mem-count">스태프 {staff.length}명</span>
            {canAddStaff && (
              <button className="quiet-action" onClick={() => { setInviteSheet(true); setInviteRoleId(roles.find((r) => !r.isOwner)?.id ?? ""); }}>
                스태프 추가
              </button>
            )}
          </div>

          <div className="mem-list">
            {[...staff].sort((a, b) => {
              const ownerOrder = Number(b.isOwner) - Number(a.isOwner);
              if (ownerOrder) return ownerOrder;
              const aRank = roles.findIndex((r) => r.id === a.roleId);
              const bRank = roles.findIndex((r) => r.id === b.roleId);
              return (aRank < 0 ? Number.MAX_SAFE_INTEGER : aRank) - (bRank < 0 ? Number.MAX_SAFE_INTEGER : bRank);
            }).map((s) => (
              <button key={s.id} className="mem-row" onClick={() => setStaffDetail(s)}>
                <div className="mem-main">
                  <div className="mem-name-line">
                    <span className="mem-name">{s.name}</span>
                    {s.roleName && <span className={`grade-badge staff-role ${s.isOwner ? "owner" : ""}`}>{s.roleName}</span>}
                    {s.status === "pending" && <span className="mem-flag">승인대기</span>}
                  </div>
                  <div className="mem-sub">{s.phone ?? "번호 없음"}</div>
                </div>
                <span className="chevron">›</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        /* ---------- 권한 탭 ---------- */
        <>
          <div className="mem-toolbar">
            {/* UX 감사(B-4) — activeRoleId가 로드 시 자동으로 첫 편집가능 역할로 채워지는데도
                이 라벨이 항상 "역할을 선택하세요"로 고정돼 있어 지금 어느 역할을 편집 중인지
                알 수 없었다. 실제 활성 역할 이름을 보여주도록 수정. */}
            <span className="mem-count">
              {!activeRole ? "역할을 선택하세요"
                : activeRole.isOwner ? `${activeRole.name} (모든 권한 보유)`
                : `${activeRole.name} 권한 편집 중`}
            </span>
            {canManageRolePermissions && (
              <button className="quiet-action" onClick={() => setRoleSheet(true)}>역할 관리</button>
            )}
          </div>

          <div className="mem-filters">
            {roles.map((r) => (
              <button aria-pressed={activeRoleId === r.id}
                key={r.id}
                className={`filter-chip ${activeRoleId === r.id ? "on" : ""}`}
                onClick={() => setActiveRoleId(r.id)}
              >
                {r.name}
              </button>
            ))}
          </div>

          {activeRole?.isOwner ? (
            <div className="daylist-empty" style={{ paddingTop: 30 }}>
              스튜디오 오너는 모든 권한을 가져요<br />
              <span style={{ fontSize: 12 }}>권한 설정이 필요 없습니다</span>
            </div>
          ) : !activeRoleId ? (
            <div className="daylist-empty" style={{ paddingTop: 30 }}>역할을 선택해주세요</div>
          ) : (
            <>
              {/* 카테고리 탭 */}
              <div className="mem-filters">
                {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
                  <button aria-pressed={activeCat === k} key={k} className={`filter-chip ${activeCat === k ? "on" : ""}`} onClick={() => setActiveCat(k)}>
                    {v}
                  </button>
                ))}
              </div>

              {!canManageRolePermissions && (
                <div className="perm-guide" style={{ margin: "0 0 6px" }}>
                  권한 편집 권한이 없어요 — 오너에게 문의하세요.
                </div>
              )}
              <div className="perm-actions">
                <div className="perm-bulk">
                  <button className="text-btn" disabled={!canManageRolePermissions} onClick={handleSelectAllInCat}>이 탭 모두 선택</button>
                  <button className="text-btn" disabled={!canManageRolePermissions} onClick={handleDeselectAllInCat}>모두 해제</button>
                </div>
                {dirty ? (
                  <button className="primary-btn small" disabled={busy || !canManageRolePermissions} onClick={handleSavePerms}>
                    {busy ? "저장 중..." : "저장"}
                  </button>
                ) : (
                  // UX 감사(B-4) — "저장됨"을 계속 클릭 가능해 보이는 disabled 버튼으로 두면
                  // 실제로는 아무 동작도 안 하는데 눌러야 할 것 같은 버튼처럼 보였다. 편집할
                  // 게 없을 때는 버튼이 아니라 상태 배지로 보여줘 혼동을 없앤다.
                  <span className="ov-badge role-on perm-saved-badge">
                    <UiIcon name="check" size={12} /> 저장됨
                  </span>
                )}
              </div>

              <div className="perm-list">
                {tree.length === 0 ? (
                  <div className="daylist-empty" style={{ paddingTop: 20 }}>이 카테고리에 권한이 없어요</div>
                ) : (
                  tree.map((p) => (
                    <div key={p.key} className="perm-group">
                      <label className="perm-item">
                        <input
                          type="checkbox"
                          disabled={!canManageRolePermissions}
                          checked={selected.has(p.key)}
                          onChange={(e) => handleToggle(p.key, e.target.checked)}
                        />
                        <div className="perm-text">
                          <div className="perm-label">{p.label}</div>
                          {p.description && <div className="perm-desc">{p.description}</div>}
                        </div>
                      </label>

                      {p.children.length > 0 && (
                        <div className="perm-children">
                          {p.children.map((c) => (
                            <label key={c.key} className="perm-item child">
                              <input
                                type="checkbox"
                                disabled={!canManageRolePermissions}
                                checked={selected.has(c.key)}
                                onChange={(e) => handleToggle(c.key, e.target.checked)}
                              />
                              <div className="perm-text">
                                <div className="perm-label">{c.label}</div>
                                {c.description && <div className="perm-desc">{c.description}</div>}
                              </div>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </>
      )}

      {/* 스태프 추가 시트 */}
      {inviteSheet && (
        <SheetOverlay className="sheet-overlay" onClick={() => setInviteSheet(false)}>
          <div className="sheet staff-invite-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-title">스태프 추가</div>
            <div className="menu-section-label" style={{ padding: "4px 0 6px" }}>이미 가입한 계정을 휴대폰 번호 전체로 찾아 추가해요</div>
            <div className="perm-guide" style={{ margin: "0 0 8px" }}>개인정보 보호를 위해 이름이나 번호 일부로는 검색되지 않아요. 가입한 분의 <b>휴대폰 번호 전체</b>(하이픈 입력 가능)를 입력해 주세요.</div>

            <div className="staff-search-row">
              <input aria-label="휴대폰 번호 전체"
                className="input-field"
                type="tel" inputMode="tel"
                placeholder="휴대폰 번호 전체 (010-1234-5678)"
                value={searchKw}
                onChange={(e) => setSearchKw(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              />
              <button className="outline-action" onClick={handleSearch}>검색</button>
            </div>
            {searchMsg && <div className="auth-msg error" role="alert" style={{ marginTop: 8 }}>{searchMsg}</div>}
            {searchedOnce && found.length === 0 && !searchMsg && (
              <div className="daylist-empty" style={{ padding: 12 }}>해당 번호로 가입한 계정을 찾지 못했어요</div>
            )}

            <div className="menu-section-label" style={{ padding: "12px 0 6px" }}>역할</div>
            <div className="mem-filters" style={{ padding: 0 }}>
              {roles.filter((r) => !r.isOwner).map((r) => (
                <button aria-pressed={inviteRoleId === r.id} key={r.id} className={`filter-chip ${inviteRoleId === r.id ? "on" : ""}`} onClick={() => setInviteRoleId(r.id)}>
                  {r.name}
                </button>
              ))}
            </div>

            {found.length > 0 && (
              <>
                <div className="menu-section-label" style={{ padding: "12px 0 6px" }}>검색 결과</div>
                <div className="grade-list">
                  {found.map((a) => (
                    <div key={a.id} className="grade-item">
                      <span className="grade-name">{a.name} <span style={{ color: "var(--text-dim)", fontSize: 12 }}>{a.phone}</span></span>
                      {a.alreadyStaff
                        ? <span style={{ fontSize: 12, color: "var(--ink-soft)" }}>이미 이 센터의 스태프예요{a.staffStatus === "pending" ? " (수락 대기)" : a.staffStatus === "suspended" ? " (정지됨)" : ""}</span>
                        : <button className="text-btn" disabled={busy} onClick={() => handleInvite(a.id)}>추가</button>}
                    </div>
                  ))}
                </div>
              </>
            )}

            <div className="add-profile-actions">
              <button className="ghost-btn" onClick={() => setInviteSheet(false)}>닫기</button>
            </div>
          </div>
        </SheetOverlay>
      )}

      {/* 스태프 상세 시트 */}
      {staffDetail && (
        <SheetOverlay className="sheet-overlay" onClick={() => setStaffDetail(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-title">{staffDetail.name}</div>
            <div className="admin-row"><span className="k">전화</span><span className="v">{staffDetail.phone ?? "-"}</span></div>
            <div className="admin-row"><span className="k">현재 역할</span><span className="v">{staffDetail.roleName ?? "없음"}</span></div>

            {!staffDetail.isOwner && canUpdateStaffRole && (
              <>
                <div className="menu-section-label" style={{ padding: "12px 0 6px" }}>역할 변경</div>
                <div className="mem-filters" style={{ padding: 0 }}>
                  {roles.filter((r) => !r.isOwner).map((r) => (
                    <button aria-pressed={staffDetail.roleId === r.id} key={r.id} className={`filter-chip ${staffDetail.roleId === r.id ? "on" : ""}`} disabled={busy} onClick={() => handleChangeRole(r.id)}>
                      {r.name}
                    </button>
                  ))}
                </div>
              </>
            )}

            <div className="add-profile-actions">
              <button className="ghost-btn" onClick={() => setStaffDetail(null)}>닫기</button>
              {!staffDetail.isOwner && canRemoveStaff && (
                <button className="danger-btn" disabled={busy} onClick={() => handleRemoveStaff(staffDetail)}>스태프 제외</button>
              )}
            </div>

            {!staffDetail.isOwner && staffDetail.roleId && canManageRolePermissions && (
              <Link
                className="list-row"
                href={`/manager/staff/permissions?mc=${staffDetail.id}&role=${staffDetail.roleId}&name=${encodeURIComponent(staffDetail.name)}&center=${centerId}`}
                style={{ marginTop: 8 }}
               prefetch={false}>
                <div className="left"><span className="icon"><UiIcon name="settings" /></span>개인 권한 설정 (역할 예외)</div>
                <span className="chevron">›</span>
              </Link>
            )}
          </div>
        </SheetOverlay>
      )}

      {/* 역할 관리 시트 */}
      {roleSheet && (
        <SheetOverlay className="sheet-overlay" onClick={() => setRoleSheet(false)}>
          <div className="sheet role-manage-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-title">역할 관리</div>

            <div className="grade-list">
              {roles.map((r) => (
                <div key={r.id} className="grade-item">
                  <span className="grade-name">
                    {r.name}
                    {r.isSystem && <span style={{ color: "var(--text-dim)", fontSize: 11, marginLeft: 6 }}>기본</span>}
                  </span>
                  {!r.isSystem && canManageRolePermissions && (
                    <button className="quiet-action danger" disabled={busy} onClick={() => handleDeleteRole(r)}>삭제</button>
                  )}
                </div>
              ))}
            </div>

            {canManageRolePermissions && (
              <>
                <div className="menu-section-label" style={{ padding: "12px 0 6px" }}>새 역할 추가</div>
                <input aria-label="역할 이름 (예: 데스크)" className="input-field" placeholder="역할 이름 (예: 데스크)" value={newRoleName} onChange={(e) => setNewRoleName(e.target.value)} />
              </>
            )}

            <div className="add-profile-actions">
              <button className="ghost-btn" onClick={() => setRoleSheet(false)}>닫기</button>
              {canManageRolePermissions && (
                <button className="primary-btn" disabled={busy} onClick={handleCreateRole}>추가</button>
              )}
            </div>
          </div>
        </SheetOverlay>
      )}
    </div>
  );
}
