"use client";

/*
  매니저 - 개인별 권한 설정
  - 특정 스태프(manager_centers.id)의 권한을 역할 위에 덮어쓰기
  - 각 권한은 3상태: 역할따름 / 허용추가(allow) / 차단(deny)
  - 오너만 접근 (facility.role_permission 권한)
  - URL: /manager/staff/permissions?mc=<manager_center_id>&role=<role_id>&name=<이름>
*/

import { errMsg } from "../../../components/errorMessage";
import Link from "next/link";
import { useEffect, useState, Suspense } from "react";
import Loading from "../../../components/Loading";
import ErrorState from "../../../components/ErrorState";
import { useSearchParams } from "next/navigation";
import { fetchMyCenters, isOwnerOfCenter } from "../../../../lib/manager";
import {
  fetchPermissions, fetchRolePermissions,
  fetchStaffOverrides, setStaffOverride,
  buildTree, effectiveState, CATEGORY_LABEL,
  fetchMyEffectivePermissionKeys,
  type Permission, type GrantType, type EffectiveState,
} from "../../../../lib/roles";

function PermInner() {
  const params = useSearchParams();
  const mcId = params.get("mc");
  const roleId = params.get("role");
  const centerId = params.get("center");
  const staffName = params.get("name") ?? "스태프";

  // 한 직원(mc)·역할·센터 조합을 "키"로 보고, 결과를 키와 함께 저장한다. 같은 라우트에서 쿼리만 바뀌어도(컴포넌트 재사용) 이전 직원의 늦은 응답이 화면을 덮거나
  // 그 화면을 보고 다른 직원의 권한을 저장하는 일이 없게, 화면에는 현재 키의 결과만 보여준다(키가 다르면 로딩).
  const key = `${centerId}|${roleId}|${mcId}`;
  type Res = { key: string; perms: Permission[]; rolePermKeys: Set<string>; overrides: Record<string, GrantType>; hasAccess: boolean | null; error: string | null };
  const [res, setRes] = useState<Res | null>(null);
  const [activeCat, setActiveCat] = useState("facility");
  const [busy, setBusy] = useState<{ key: string; perm: string } | null>(null);
  const [actionErr, setActionErr] = useState<{ key: string; msg: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const empty = { key, perms: [] as Permission[], rolePermKeys: new Set<string>(), overrides: {} as Record<string, GrantType> };
      let next: Res;
      if (!mcId || !roleId || !centerId) {
        next = { ...empty, hasAccess: false, error: "잘못된 접근이에요" };
      } else {
        let access: boolean | null = null;
        try {
          const myCenters = await fetchMyCenters();
          const owned = isOwnerOfCenter(myCenters, centerId);
          // 서버 쓰기 정책(add_personal_permissions.sql)과 동일 기준: 오너 또는
          // facility.role_permission 보유자만 이 화면에 들어올 수 있어야 한다.
          // 클라이언트 가드가 오너로만 한정돼 있으면, 오너가 그 권한을 다른 매니저에게
          // 줘도 정작 그 매니저는 화면에 못 들어가는 불일치가 생긴다(P2-14).
          const myMc = myCenters.find((c) => c.id === centerId);
          let allowed = owned;
          if (!allowed && myMc) {
            const myPerms = await fetchMyEffectivePermissionKeys(myMc.managerCenterId, myMc.roleId);
            allowed = myPerms.has("facility.role_permission");
          }
          access = allowed;
          if (!allowed) { next = { ...empty, hasAccess: false, error: null }; }
          else {
            const [ps, rk, ov] = await Promise.all([fetchPermissions(), fetchRolePermissions(roleId), fetchStaffOverrides(mcId)]);
            next = { key, perms: ps, rolePermKeys: new Set(rk), overrides: ov, hasAccess: true, error: null };
          }
        } catch (e) { next = { ...empty, hasAccess: access, error: errMsg(e) }; }
      }
      if (!cancelled) setRes(next);
    })();
    return () => { cancelled = true; };
  }, [key, mcId, roleId, centerId]);

  const ready = res !== null && res.key === key;
  const loading = !ready;
  const perms = ready ? res.perms : [];
  const rolePermKeys = ready ? res.rolePermKeys : new Set<string>();
  const overrides = ready ? res.overrides : {};
  const hasAccess = ready ? res.hasAccess : null;
  const error = ready ? (actionErr && actionErr.key === key ? actionErr.msg : res.error) : null;
  const busyKey = busy && busy.key === key ? busy.perm : null;

  // 한 권한의 상태를 순환: 역할따름 → 허용 → 차단 → 역할따름
  async function cycle(permKey: string) {
    if (!mcId) return;
    const cur = effectiveState(permKey, rolePermKeys, overrides);
    // 다음 상태 결정
    let nextGrant: GrantType | null;
    if (cur === "role-on" || cur === "role-off") nextGrant = "allow";
    else if (cur === "allow") nextGrant = "deny";
    else nextGrant = null; // deny → 역할따름

    const scope = key;   // 요청 시작 시점의 (직원·역할·센터) — 도중에 화면이 다른 직원으로 바뀌면 이 결과는 그 화면에 반영하지 않는다
    setBusy({ key: scope, perm: permKey });
    setActionErr(null);
    try {
      await setStaffOverride(mcId, permKey, nextGrant);
      setRes((prev) => {
        if (!prev || prev.key !== scope) return prev;
        const next = { ...prev.overrides };
        if (nextGrant === null) delete next[permKey];
        else next[permKey] = nextGrant;
        return { ...prev, overrides: next };
      });
    } catch (e) { setActionErr({ key: scope, msg: errMsg(e) }); }
    finally { setBusy((b) => (b && b.key === scope && b.perm === permKey ? null : b)); }
  }

  function stateBadge(st: EffectiveState) {
    switch (st) {
      case "allow": return <span className="ov-badge allow">허용 추가</span>;
      case "deny": return <span className="ov-badge deny">차단</span>;
      case "role-on": return <span className="ov-badge role-on">역할 있음</span>;
      case "role-off": return <span className="ov-badge role-off">역할 없음</span>;
    }
  }

  if (hasAccess === false) {
    return (
      <div className="app-shell">
        <div className="back-header">
          <Link className="side" href="/manager/staff" prefetch={false}>‹</Link>
          <div className="title">{staffName} 개인 권한</div>
          <div className="side" />
        </div>
        <ErrorState
          title={error === "잘못된 접근이에요" ? error : "권한이 없어요"}
          description={error === "잘못된 접근이에요" ? undefined : "이 화면은 오너 또는 권한 설정 권한을 가진 매니저만 접근할 수 있어요."}
          action={<Link className="primary-btn" href="/manager/staff" prefetch={false}>스태프 화면으로 이동</Link>}
        />
      </div>
    );
  }

  if (loading) return <div className="app-shell"><Loading /></div>;
  if (hasAccess === null) {   // 접근 권한 확인 중 오류 — 예전엔 로딩이 영원히 유지됐다. 오류를 보여준다.
    return (
      <div className="app-shell">
        <div className="back-header">
          <Link className="side" href="/manager/staff" prefetch={false}>‹</Link>
          <div className="title">{staffName} 개인 권한</div>
          <div className="side" />
        </div>
        <ErrorState title="불러오지 못했어요" description={error ?? undefined} action={<Link className="primary-btn" href="/manager/staff" prefetch={false}>스태프 화면으로 이동</Link>} />
      </div>
    );
  }

  const tree = buildTree(perms, activeCat);

  return (
    <div className="app-shell">

      <div className="back-header">
        <Link className="side" href="/manager/staff" prefetch={false}>‹</Link>
        <div className="title">{staffName} 개인 권한</div>
        <div className="side" />
      </div>

      <div className="perm-guide">
        각 권한을 눌러 <b>역할따름 → 허용추가 → 차단</b> 순으로 바꿀 수 있어요.
        개인 설정은 역할 권한보다 우선합니다.
      </div>

      {error && <div className="auth-msg error" style={{ margin: "8px 20px" }}>{error}</div>}

      {/* 카테고리 탭 */}
      <div className="mem-filters">
        {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
          <button key={k} className={`filter-chip ${activeCat === k ? "on" : ""}`} onClick={() => setActiveCat(k)}>
            {v}
          </button>
        ))}
      </div>

      <div className="perm-list">
        {tree.length === 0 ? (
          <div className="daylist-empty" style={{ paddingTop: 20 }}>이 카테고리에 권한이 없어요</div>
        ) : (
          tree.map((p) => {
            const all = [p, ...p.children];
            return (
              <div key={p.key} className="perm-group">
                {all.map((perm, idx) => {
                  const st = effectiveState(perm.key, rolePermKeys, overrides);
                  return (
                    <button
                      key={perm.key}
                      className={`ov-item ${idx > 0 ? "child" : ""} st-${st}`}
                      disabled={busyKey === perm.key}
                      onClick={() => cycle(perm.key)}
                    >
                      <div className="perm-text">
                        <div className="perm-label">{perm.label}</div>
                        {perm.description && <div className="perm-desc">{perm.description}</div>}
                      </div>
                      {stateBadge(st)}
                    </button>
                  );
                })}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default function StaffPermissionsPage() {
  return (
    <Suspense fallback={<div className="app-shell"><Loading /></div>}>
      <PermInner />
    </Suspense>
  );
}
