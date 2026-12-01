"use client";

import { errMsg } from "../../components/errorMessage";
import Link from "next/link";
import SheetOverlay from "../../components/SheetOverlay";

/*
  매니저 - 상품 관리 (대여·물품)
  - 피겨화 대여 같은 상품. 수강권과 별개.
  - 무제한(대여권) 또는 횟수제한(5회권처럼) 선택
  - 회원이 수업 예약 시 이 상품을 같이 선택해 차감할 수 있음 (횟수제한인 경우)
  - 수강권 관리 권한(pass.update) 필요
*/

import { useCallback, useEffect, useMemo, useState } from "react";
import Loading from "../../components/Loading";
import { fetchMyCenters, type ManagedCenter } from "../../../lib/manager";
import { fetchProducts, createProduct, updateProduct, deleteProduct, deleteProducts, type Product } from "../../../lib/passes";
import { bulkDeleteConfirmMessage, bulkDeleteToast, effectiveSelection, selectAllVisible, toggleSelected } from "../../../lib/bulkSelect";
import BulkSelectBar from "../../components/BulkSelectBar";
import { canSeeManagerMenu } from "../../../lib/roles";
import ExpiryOptionField, { type ExpiryOptionValue } from "../../components/ExpiryOptionField";
import { validateGoodsForm, goodsListLabel, nextUnlimitedForMode, draftsFromTiers, type GoodsPricingMode } from "../../../lib/goodsForm";
import { draftsToTiers, type TierDraft } from "../../../lib/selectableCount";
import { filterCatalog, catalogEmptyMessage, EMPTY_CATALOG_FILTER } from "../../../lib/catalogFilter";
import CountPriceEditor from "../../components/CountPriceEditor";
import CatalogSearchFilter from "../../components/CatalogSearchFilter";
import { useMyEffectivePerms } from "../../components/useMyEffectivePerms";
import { useLatestRequest } from "../../components/useLatestRequest";
import { useResetOnChange } from "../../components/useResetOnChange";

export default function GoodsPage() {
  const [centers, setCenters] = useState<ManagedCenter[]>([]);
  const [centerId, setCenterId] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [sheet, setSheet] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [pName, setPName] = useState("");
  const [pPrice, setPPrice] = useState("");
  const [unlimited, setUnlimited] = useState(false);
  const [pExpiry, setPExpiry] = useState<ExpiryOptionValue>({ mode: "none", days: "", date: "", cutoffDay: "", allowEarlyUse: false });
  const [pCount, setPCount] = useState("");
  const [pDesc, setPDesc] = useState("");
  const [pSizes, setPSizes] = useState("");
  // 쿠폰 적용 가능 여부(add_product_coupon_eligibility.sql) — 기본값 true.
  const [pCouponEligible, setPCouponEligible] = useState(true);
  // 2026-10-01 — 가격 방식: 고정 횟수 상품 / 구매자가 횟수 선택(회차별 개별 가격표, 가격이 있는 회차만 판매)
  const [pMode, setPMode] = useState<GoodsPricingMode>("fixed");
  const [pTiers, setPTiers] = useState<TierDraft[]>(() => draftsFromTiers([]));
  const [editWasSelectable, setEditWasSelectable] = useState(false);
  // 상품 검색(이름/설명) — load() 후에도 유지되는 컴포넌트 state
  const [query, setQuery] = useState("");
  // 다중 선택 삭제 — 평상시에는 꺼져 있고 "선택"을 눌러야 체크 UI가 나타난다.
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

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
  const canCreateProduct = canDo("pass.create");
  const canEditProduct = canDo("pass.update");

  // Issue #274 Batch 3 — 센터가 바뀔 때의 "불러오는 중" 표시는 렌더 중에 바로 켜고(이전 센터 목록이 한 프레임도 보이지 않음), 조회 결과는 가장 최근 요청의 것만 반영한다(늦은 이전 센터 응답 무시).
  const latest = useLatestRequest();
  const fetchData = useCallback(() => {
    if (!centerId) return Promise.resolve();
    const current = latest.start();
    return fetchProducts(centerId, "goods")
      .then((list) => { if (current()) setProducts(list); })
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

  const num = (s: string) => parseInt(s.replace(/[^0-9]/g, "") || "0", 10);
  // 상품 검색(이름/설명). 이미 받아 온 목록을 즉시 거를 뿐 순서는 그대로, 새 API 없음.
  const shownProducts = useMemo(
    () => filterCatalog(products.map((p) => ({ ...p, kind: p.kind })), { ...EMPTY_CATALOG_FILTER, query }),
    [products, query],
  );

  async function handleCreate() {
    if (!centerId || !pName.trim()) { setError("상품 이름을 입력해주세요"); return; }
    const formError = validateGoodsForm({ mode: pMode, unlimited, price: num(pPrice), totalCount: num(pCount), tiers: pTiers });
    if (formError) { setError(formError); return; }
    if (pExpiry.mode === "days" && !pExpiry.days.trim()) { setError("만료까지 며칠인지 입력해주세요"); return; }
    if (pExpiry.mode === "date" && !pExpiry.date) { setError("만료일을 선택해주세요"); return; }
    if (pExpiry.mode === "rolling_month" && (!pExpiry.cutoffDay.trim() || num(pExpiry.cutoffDay) < 1 || num(pExpiry.cutoffDay) > 31)) {
      setError("며칠부터 다음 달로 칠지 1~31 사이로 입력해주세요"); return;
    }
    setBusy(true);
    try {
      const sizeArr = pSizes.split(",").map((s) => s.trim()).filter(Boolean);
      const expiry = {
        mode: pExpiry.mode, days: pExpiry.mode === "days" ? num(pExpiry.days) : null, date: pExpiry.mode === "date" ? pExpiry.date : null,
        cutoffDay: pExpiry.mode === "rolling_month" ? num(pExpiry.cutoffDay) : null, allowEarlyUse: pExpiry.allowEarlyUse,
      };
      // 선택형은 유한 횟수 상품이라 unlimited=false로 저장하고, 가격표는 서버 RPC(set_product_count_prices)가 한 번에 교체한다.
      // 고정으로 되돌리면(이전이 선택형이었던 경우만) 가격표를 해제한다.
      const selectableExtra = {
        countSelectable: pMode === "selectable",
        countPrices: pMode === "selectable" ? draftsToTiers(pTiers) : undefined,
        wasCountSelectable: editWasSelectable,
      };
      if (editId) {
        await updateProduct(editId, pName.trim(), num(pPrice), num(pCount), unlimited, { description: pDesc.trim(), sizes: sizeArr, expiry, couponEligible: pCouponEligible, ...selectableExtra });
      } else {
        await createProduct(centerId, pName.trim(), num(pPrice), num(pCount), "goods", unlimited, { description: pDesc.trim(), sizes: sizeArr, expiry, couponEligible: pCouponEligible, ...selectableExtra });
      }
      setPName(""); setPPrice(""); setPCount(""); setUnlimited(false); setPDesc(""); setPSizes(""); setPMode("fixed"); setPTiers(draftsFromTiers([])); setEditWasSelectable(false); setPExpiry({ mode: "none", days: "", date: "", cutoffDay: "", allowEarlyUse: false }); setPCouponEligible(true);
      setSheet(false);
      showToast(editId ? "상품을 수정했어요" : "상품을 추가했어요");
      setEditId(null);
      await load();
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  function openEdit(p: Product) {
    setEditId(p.id);
    setPName(p.name);
    setPPrice(String(p.price ?? ""));
    setPCount(String(p.totalCount ?? ""));
    setUnlimited(p.unlimited);
    setPMode(p.countSelectable ? "selectable" : "fixed");
    setPTiers(draftsFromTiers(p.countPrices));
    setEditWasSelectable(p.countSelectable);
    setPDesc(p.description ?? "");
    setPSizes((p.sizes ?? []).join(", "));
    setPExpiry({
      mode: p.expiryMode ?? "none",
      days: p.expiryDays != null ? String(p.expiryDays) : "",
      date: p.expiryDate ?? "",
      cutoffDay: p.rollingMonthCutoffDay != null ? String(p.rollingMonthCutoffDay) : "",
      allowEarlyUse: p.rollingMonthAllowEarlyUse ?? false,
    });
    setPCouponEligible(p.couponEligible);
    setSheet(true);
  }

  function openCreate() {
    setEditId(null);
    setPName(""); setPPrice(""); setPCount(""); setUnlimited(false); setPDesc(""); setPSizes(""); setPExpiry({ mode: "none", days: "", date: "", cutoffDay: "", allowEarlyUse: false });
    setPCouponEligible(true);
    setPMode("fixed"); setPTiers(draftsFromTiers([])); setEditWasSelectable(false);
    setSheet(true);
  }

  async function handleDelete(p: Product) {
    if (!(await globalThis.appConfirm(`'${p.name}' 상품을 삭제할까요?`))) return;
    setBusy(true);
    try { await deleteProduct(p.id); showToast("삭제했어요"); await load(); }
    catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  const selectedIds = effectiveSelection(selected, shownProducts.map((p) => p.id));
  function exitSelect() { setSelecting(false); setSelected(new Set()); }
  async function handleBulkDelete() {
    if (!centerId || selectedIds.length === 0) return;
    if (!(await globalThis.appConfirm(bulkDeleteConfirmMessage(selectedIds.length)))) return;   // 취소하면 아무것도 바꾸지 않는다
    setBusy(true);
    try {
      const n = await deleteProducts(centerId, selectedIds);
      exitSelect();
      showToast(bulkDeleteToast(n));
      await load();
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  if (centers.length === 0 && !loading) {
    return (
      <div className="app-shell">
        <div className="back-header">
          <Link className="side" href="/manager" prefetch={false}>‹</Link>
          <div className="title">상품 관리</div>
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
        <div className="title">상품 관리</div>
        {canCreateProduct && (
          <button className="header-action" onClick={openCreate}>+ 상품</button>
        )}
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

      <div className="perm-guide">
        피겨화 대여 같은 물품·대여 상품이에요. 수강권과 별개예요.
        무제한 또는 횟수제한(예: 5회권)으로 만들 수 있고, 횟수제한 상품은
        회원이 수업 예약 때 같이 선택해 차감할 수 있어요.
      </div>

      {error && <div className="error-toast">{error}<button onClick={() => setError(null)}>×</button></div>}

      {loading ? (
        <Loading />
      ) : products.length === 0 ? (
        <div className="daylist-empty" style={{ paddingTop: 30 }}>
          등록된 상품이 없어요<br />
          <span style={{ fontSize: 12 }}>우측 상단 &apos;+ 상품&apos;으로 추가하세요</span>
        </div>
      ) : (
        <div className="pass-list">
          <CatalogSearchFilter
            query={query} onQuery={setQuery} placeholder="상품 검색" searchLabel="상품 검색"
            groups={[]} group={null} onGroup={() => {}} sticky={false}
            resultText={query.trim() ? `검색 결과 ${shownProducts.length}개` : null}
          />
          {canEditProduct && (
            <BulkSelectBar
              selecting={selecting} selectedCount={selectedIds.length} totalVisible={shownProducts.length} busy={busy}
              onEnter={() => setSelecting(true)} onCancel={exitSelect}
              onSelectAll={() => setSelected(selectAllVisible(shownProducts.map((p) => p.id)))} onClear={() => setSelected(new Set())}
              onDelete={handleBulkDelete}
            />
          )}
          {shownProducts.length === 0 && (
            <div className="catalog-empty">
              {catalogEmptyMessage(products.length, { ...EMPTY_CATALOG_FILTER, query }, "상품")}
              <div><button type="button" className="quiet-action" onClick={() => setQuery("")}>전체 보기</button></div>
            </div>
          )}
          {shownProducts.map((p) => (
            <div key={p.id} className={`pass-card${selecting && selected.has(p.id) ? " bulk-selected" : ""}`}>
              {selecting && (
                <label className="bulk-check-row">
                  <input type="checkbox" checked={selected.has(p.id)} onChange={() => setSelected((prev) => toggleSelected(prev, p.id))} aria-label={`${p.name} 선택`} />
                  <span>선택</span>
                </label>
              )}
              <div className="pass-head">
                <div className="goods-card-content">
                  <div className="pass-name">
                    {p.name}
                    {!p.couponEligible && (
                      <span className="pass-group-tag" style={{ background: "var(--danger-soft)", color: "var(--danger)" }}>
                        쿠폰 적용 불가
                      </span>
                    )}
                  </div>
                  <div className="pass-sub">
                    {goodsListLabel(p)}
                  </div>
                  {p.description && <div className="goods-description">{p.description}</div>}
                  {!!p.sizes?.length && <div className="goods-sizes">{p.sizes.map((size) => <span key={size}>{size}</span>)}</div>}
                </div>
                {canEditProduct && (
                  <div className="row-actions goods-card-actions">
                    <button className="quiet-action" onClick={() => openEdit(p)}>수정</button>
                    <button className="quiet-action danger" disabled={busy} onClick={() => handleDelete(p)}>삭제</button>
                  </div>
                )}
              </div>
            </div>
          ))}
          <div style={{ height: 40 }} />
        </div>
      )}

      {/* 상품 추가 시트 */}
      {sheet && (
        <SheetOverlay className="sheet-overlay" onClick={() => setSheet(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-title">{editId ? "상품 수정" : "상품 추가"}</div>

            <div className="menu-section-label" style={{ padding: "4px 0 6px" }}>상품 이름</div>
            <input aria-label="상품 이름" className="input-field" placeholder="예: 피겨화 대여" value={pName} onChange={(e) => setPName(e.target.value)} />

            <div className="menu-section-label" style={{ padding: "12px 0 6px" }}>가격 방식</div>
            <div className="mem-filters" style={{ padding: 0 }}>
              <button aria-pressed={pMode === "fixed"} className={`filter-chip ${pMode === "fixed" ? "on" : ""}`}
                onClick={() => setPMode("fixed")}>고정 횟수 상품</button>
              <button aria-pressed={pMode === "selectable"} className={`filter-chip ${pMode === "selectable" ? "on" : ""}`}
                onClick={() => { setPMode("selectable"); setUnlimited(nextUnlimitedForMode("selectable", unlimited)); }}>구매자가 횟수 선택</button>
            </div>

            {pMode === "fixed" ? (
              <>
                <div className="menu-section-label" style={{ padding: "12px 0 6px" }}>가격</div>
                <input aria-label="가격" inputMode="numeric" className="input-field" placeholder="0" value={pPrice} onChange={(e) => setPPrice(e.target.value)} />

                <div className="set-row" style={{ padding: "14px 0 6px", borderBottom: "none" }}>
                  <div className="set-label">횟수 제한 없음 (무제한)</div>
                  <button role="switch" aria-checked={unlimited} aria-label="횟수 제한 없음 (무제한)" className={`switch ${unlimited ? "on" : ""}`} onClick={() => setUnlimited(!unlimited)}>
                    <span className="knob" />
                  </button>
                </div>

                {!unlimited && (
                  <>
                    <div className="menu-section-label" style={{ padding: "6px 0 6px" }}>총 횟수 (예: 5회권 → 5)</div>
                    <input aria-label="총 횟수" inputMode="numeric" className="input-field" placeholder="예: 5" value={pCount} onChange={(e) => setPCount(e.target.value)} />
                  </>
                )}
              </>
            ) : (
              <CountPriceEditor rows={pTiers} onChange={setPTiers} disabled={busy} />
            )}

            <ExpiryOptionField value={pExpiry} onChange={setPExpiry} />

            {/* 쿠폰 적용 가능 여부(add_product_coupon_eligibility.sql) — 끄면 이 상품엔
                쿠폰을 적용할 수 없다. 쿠폰 쪽 설정보다 우선하며, 결제 확정 시 서버가
                다시 강제한다. */}
            <div className="set-row" style={{ padding: "12px 0 6px", borderBottom: "none" }}>
              <div className="set-label">쿠폰 적용 가능<br /><span style={{ fontSize: 11, color: "var(--text-dim)" }}>끄면 이 상품엔 어떤 쿠폰도 적용할 수 없어요</span></div>
              <button role="switch" aria-checked={pCouponEligible} aria-label="쿠폰 적용 가능" className={`switch ${pCouponEligible ? "on" : ""}`} onClick={() => setPCouponEligible(!pCouponEligible)}>
                <span className="knob" />
              </button>
            </div>

            <div className="menu-section-label" style={{ padding: "12px 0 6px" }}>상세 설명 (선택)</div>
            <textarea aria-label="상품 설명 (회원이 이름을 누르면 보여요)" className="input-field" style={{ minHeight: 70, resize: "vertical", lineHeight: 1.5 }}
              placeholder="상품 설명 (회원이 이름을 누르면 보여요)" value={pDesc} onChange={(e) => setPDesc(e.target.value)} />

            <div className="menu-section-label" style={{ padding: "12px 0 6px" }}>사이즈 (선택, 쉼표로 구분)</div>
            <input aria-label="사이즈 (쉼표로 구분)" className="input-field" placeholder="예: 230, 240, 250, 260" value={pSizes} onChange={(e) => setPSizes(e.target.value)} />
            <div className="size-preview" aria-label="사이즈 미리보기">{[...new Set(pSizes.split(",").map(s => s.trim()).filter(Boolean))].map(size => <span key={size}>{size}</span>)}</div>
            <div className="perm-guide" style={{ margin: "4px 0 0" }}>
              대여화·의류처럼 사이즈가 있으면 입력하세요. 회원이 구매 시 사이즈를 선택해요.
            </div>

            <div className="add-profile-actions" style={{ marginTop: 14 }}>
              <button className="ghost-btn" onClick={() => { setSheet(false); setEditId(null); }}>취소</button>
              <button className="primary-btn" disabled={busy} onClick={handleCreate}>{editId ? "수정" : "추가"}</button>
            </div>
          </div>
        </SheetOverlay>
      )}
    </div>
  );
}
