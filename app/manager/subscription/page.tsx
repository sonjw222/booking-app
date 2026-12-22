"use client";

/*
  매니저 - 플랫폼 구독 (센터 → 우리에게 내는 월 구독료)
  - 원래 app/manager/settings(운영 설정) 안의 한 섹션이었는데, 회원/예약 운영 설정과
    성격이 완전히 다른 축(우리 쪽 매출/계약)이라 별도 메뉴로 분리함.
  - 스튜디오 오너 전용(사용자 결정, 2026-08-26) — facility.operation 같은 위임 가능한
    권한 키가 아니라 center_roles.is_owner로 직접 고정. 스태프에게 위임할 성격의 화면이
    아니라고 판단(플랫폼과의 결제 계약 상태). 오너가 아니면 화면 자체를 막는다(메뉴에서
    숨기는 것과 별개로, 직접 URL 접근도 차단).
*/

import Link from "next/link";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Loading from "../../components/Loading";
import UiIcon from "../../components/UiIcon";
import NicepaySubscriptionReview from "../../components/NicepaySubscriptionReview";
import { useLaunchFeature } from "../../components/useLaunchVisibility";
import { fetchMyCenters, type ManagedCenter } from "../../../lib/manager";
import {
  fetchCenterSubscription, requestCenterBillingAuth, confirmCenterBilling, centerChangeOwnSubscriptionPlan,
  centerCancelOwnSubscription, fetchCenterBillingReviewOverride, BILLING_ENABLED, STATUS_LABEL,
  type CenterSubscription,
} from "../../../lib/centerSubscription";
import { fetchSubscriptionPlans, type SubscriptionPlan } from "../../../lib/operator";
import { BUSINESS_INFO } from "../../../lib/businessInfo";
import { BUSINESS_ADDRESS } from "../../../lib/businessAddress";

// 결제/카드 등록 후속 안내의 종류 — 예전엔 성공/실패/진행중이 전부 같은 error-toast(빨간색)로
// 보여서 "첫 결제 성공" 메시지까지 오류처럼 보였다(QA, 2026-10-01). 종류별로 스타일과
// 접근성 role을 나눈다: success/info는 status-toast(기존 success/info 토큰 재사용,
// role="status"), error는 기존 error-toast 그대로(role="alert").
type BillingNotice = { type: "success" | "error" | "info"; message: string };

export default function ManagerSubscriptionPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ManagerSubscriptionContent />
    </Suspense>
  );
}

function ManagerSubscriptionContent() {
  const sp = useSearchParams();
  const [centers, setCenters] = useState<ManagedCenter[]>([]);
  const [centerId, setCenterId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [subscription, setSubscription] = useState<CenterSubscription | null>(null);
  const [subLoading, setSubLoading] = useState(true);
  const [subError, setSubError] = useState<string | null>(null);
  const [subBusy, setSubBusy] = useState(false);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [billingNotice, setBillingNotice] = useState<BillingNotice | null>(null);
  // 전역 플래그(BILLING_ENABLED)가 꺼져 있어도 이 센터가 토스 심사용으로 지정돼 있으면
  // (center_subscriptions.billing_review_override) 카드 등록 버튼만 예외적으로 연다 —
  // lib/authAccount.ts의 fetchMyPgCheckoutOverride() + app/checkout/page.tsx의
  // pgCheckoutEnabled와 동일한 패턴(2026-09-11, add_center_subscription_billing_
  // reviewer_override.sql). 일반 센터 오너에게는 아무 변화 없음.
  const [billingEnabled, setBillingEnabled] = useState(BILLING_ENABLED);
  const cardUi = useLaunchFeature("cardBilling");   // 1차 출시 노출 정책(lib/launchPolicy.ts)

  useEffect(() => {
    (async () => {
      try {
        const list = await fetchMyCenters();
        // 오너인 센터만 이 화면의 대상 — 스태프로만 소속된 센터는 전환 목록에서도 뺀다.
        setCenters(list.filter((c) => c.isOwner));
        if (list.some((c) => c.isOwner)) setCenterId(list.find((c) => c.isOwner)!.id);
        else setLoading(false);
      } catch (e: any) { setError(e.message); setLoading(false); }
    })();
  }, []);


  const cardUiVisible = cardUi.visible;
  const loadSubscription = useCallback(async () => {
    if (!centerId || !cardUiVisible) return;   // 1차 출시: 카드 구독 UI 가 숨겨진 사용자(일반 관리자·권한 확인 중)는 구독 정보도 읽지 않는다
    setSubLoading(true); setSubError(null);
    try {
      const [sub, planList] = await Promise.all([fetchCenterSubscription(centerId), fetchSubscriptionPlans()]);
      setSubscription(sub);
      setPlans(planList.filter((p) => p.isActive));
      // 전역 게이트가 이미 켜져 있으면 굳이 조회하지 않는다(app/checkout/page.tsx의
      // PG_CHECKOUT_ENABLED 최적화와 동일 이유).
      if (!BILLING_ENABLED) {
        try {
          const override = await fetchCenterBillingReviewOverride(centerId);
          setBillingEnabled(override);
        } catch { /* 조회 실패 시 조용히 무시 — 기본값(비활성화)만 유지 */ }
      }
    } catch (e: any) { setSubError(e.message); }
    finally { setSubLoading(false); setLoading(false); }
  }, [centerId, cardUiVisible]);

  useEffect(() => { loadSubscription(); }, [loadSubscription]);

  // 토스 카드 등록창(requestBillingAuth)이 successUrl/failUrl로 돌아온 뒤의 후속 처리.
  // billing=success면 authKey/customerKey를 서버(app/api/billing/confirm)로 넘겨
  // billingKey 교환 + 최초 결제까지 확정한다. 처리 후 쿼리를 지워 새로고침 시 중복
  // 청구되지 않게 한다(app/checkout/success/page.tsx와 동일한 관례).
  // 1차 출시(Issue #298 보완): 카드 UI 가 숨겨진 사용자(일반 관리자)와 권한 확인 중인 사용자는 이 후속 처리를 시작하지 않는다 — URL 의 billing=success·authKey·customerKey 로
  // confirmCenterBilling() 이 호출되지 않게 한다(서버 /api/billing/confirm 의 오너 인증·BILLING 게이트와 별개로 클라이언트에서도 시작 자체를 막는다). 확인이 끝나기 전에는 쿼리를 지우지 않는다.
  const billingHandled = useRef(false);
  useEffect(() => {
    if (billingHandled.current || !cardUi.ready) return;
    const billing = sp.get("billing");
    if (!billing) { billingHandled.current = true; return; }
    billingHandled.current = true;
    window.history.replaceState(null, "", window.location.pathname);   // 처리 여부와 무관하게 쿼리는 한 번만 소비(새로고침 중복 방지)
    if (!cardUi.visible) return;                                       // 숨겨진 사용자: 후속 처리 없음(confirmCenterBilling 호출 0)
    const qsCenterId = sp.get("center");
    if (billing === "fail") {
      setBillingNotice({ type: "error", message: "카드 등록이 취소됐거나 실패했어요. 다시 시도해주세요." });
      return;
    }
    if (billing !== "success" || !qsCenterId) return;
    const authKey = sp.get("authKey");
    const customerKey = sp.get("customerKey");
    if (!authKey || !customerKey) {
      setBillingNotice({ type: "error", message: "카드 등록 응답이 올바르지 않아요. 다시 시도해주세요." });
      return;
    }
    (async () => {
      setBillingNotice({ type: "info", message: "카드 등록을 확인하는 중이에요..." });
      try {
        await confirmCenterBilling(authKey, customerKey, qsCenterId);
        setBillingNotice({ type: "success", message: "카드 등록과 첫 결제가 완료돼서 구독이 시작됐어요." });
        setCenterId(qsCenterId);
        await loadSubscription();
      } catch (e: any) {
        setBillingNotice({ type: "error", message: e.message ?? "카드 등록 확정에 실패했어요" });
      }
    })();
    // 마운트 시점 쿼리만 처리하면 됨(중복 확정 방지) — sp/loadSubscription 재실행 불필요.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardUi.ready, cardUi.visible]);

  async function handleCardRegister() {
    if (!centerId) return;
    setSubBusy(true); setSubError(null);
    try {
      await requestCenterBillingAuth(centerId, billingEnabled);
      // 성공 시 토스 결제창이 successUrl/failUrl로 브라우저를 이동시키므로
      // 여기서는 별도 후처리가 필요 없음(플래그가 꺼진 지금은 이 경로 자체가 실행되지 않음).
    } catch (e: any) {
      setSubError(e.message);
    } finally {
      setSubBusy(false);
    }
  }

  async function handleChangePlan(planId: string) {
    if (!centerId || !planId || planId === subscription?.planId) return;
    setSubBusy(true); setSubError(null);
    try {
      await centerChangeOwnSubscriptionPlan(centerId, planId);
      await loadSubscription();
    } catch (e: any) { setSubError(e.message); }
    finally { setSubBusy(false); }
  }

  // 실제 결제 연동(BILLING_ENABLED) 전에는 구독 취소도 막아둔다 — 취소해도 상태만
  // 'canceled'로 바뀔 뿐 플랜 제한은 그대로 적용되는데(사용자 결정), 지금은 어차피
  // 실제로 요금이 청구되는 것도 아니라 "취소"가 아무 의미 없는 상태 전환만 만들어
  // 오히려 혼란스럽다(QA 중 발견). 버튼 자체는 남겨두되 비활성화 + 안내 문구로 카드
  // 등록 버튼과 동일한 패턴을 쓰고, 실결제 연동 후 이 게이트를 풀 것.
  async function handleCancel() {
    if (!centerId || !billingEnabled) return;
    // appConfirm은 message 하나만 받고(첫 줄=제목, 나머지=설명, 버튼 문구는 고정 — 커스텀
    // label 미지원이라 API를 확장하지 않고 문구만 정리). "취소"가 들어가 있어 확인 버튼은
    // 자동으로 danger 스타일로 나온다.
    const ok = await globalThis.appConfirm(
      "구독을 취소할까요?\n이미 결제한 이용 기간까지는 계속 사용할 수 있어요\n다음 결제일부터 자동결제가 중단돼요"
    );
    if (!ok) return;
    setSubBusy(true); setSubError(null);
    try {
      await centerCancelOwnSubscription(centerId);
      await loadSubscription();
    } catch (e: any) { setSubError(e.message); }
    finally { setSubBusy(false); }
  }

  if (centers.length === 0 && !loading) {
    return (
      <div className="app-shell">
        <div className="back-header">
          <Link className="side" href="/manager" prefetch={false}>‹</Link>
          <div className="title">플랫폼 구독</div>
          <div className="side" />
        </div>
        <div className="daylist-empty" style={{ paddingTop: 80 }}>
          스튜디오 오너만 접근할 수 있는 화면이에요
        </div>
      </div>
    );
  }

  // 1차 출시: 카드 등록·자동결제·플랜 변경·애드온 안내는 일반 센터 오너에게 보이지 않는다 — 전역 BILLING_ENABLED·센터 심사 override(billingEnabled)가 켜져 있어도
  // 이 정책이 우선한다(예외는 플랫폼 관리자뿐, 권한 확인 중·실패에도 열지 않는다). NICEPAY 공식 심사 화면(NicepaySubscriptionReview)은 자체 서버 권한으로만 열리므로 그대로 둔다.
  if (!cardUi.visible) {
    if (!cardUi.ready) return <Loading />;
    return (
      <div className="app-shell">
        <div className="back-header">
          <Link className="side" href="/manager" prefetch={false}>‹</Link>
          <div className="title">플랫폼 구독</div>
          <div className="side" />
        </div>
        <NicepaySubscriptionReview centerId={centerId} entry />
        <div className="daylist-empty" style={{ paddingTop: 80 }} role="status">지금은 이용할 수 없는 화면이에요</div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <div className="back-header">
        <Link className="side" href="/manager" prefetch={false}>‹</Link>
        <div className="title">플랫폼 구독</div>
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

      <NicepaySubscriptionReview centerId={centerId} entry />

      {error && <div className="error-toast">{error}<button onClick={() => setError(null)}>×</button></div>}
      {billingNotice && (billingNotice.type === "error" ? (
        <div className="error-toast" role="alert">{billingNotice.message}<button aria-label="닫기" onClick={() => setBillingNotice(null)}>×</button></div>
      ) : (
        <div className={`status-toast is-${billingNotice.type}`} role="status">
          {billingNotice.type === "success" && <UiIcon name="check" size={16} />}
          <span>{billingNotice.message}</span>
          <button aria-label="닫기" onClick={() => setBillingNotice(null)}>×</button>
        </div>
      ))}

      {loading ? (
        <Loading />
      ) : (
        /* 안정화 배치(2026-09-22) — 이 화면의 첫 카드(플랜 카드, 아래)가 위(모바일은
           back-header, tablet/desktop은 ManagerChrome 상단바) 경계에 바로 붙어 보이던
           문제. .settings-wrap은 여러 화면이 공유하는 클래스라 여기 top padding을 주면
           다른 화면까지 영향을 주므로, 이 페이지 인스턴스에만 인라인으로 좁게 적용한다. */
        <div className="settings-wrap" style={{ paddingTop: 16 }}>
          {subError && <div className="error-toast">{subError}<button onClick={() => setSubError(null)}>×</button></div>}
          {subscription && (
            <div className="set-row col" style={{ background: "var(--card-bg)", borderRadius: 12, padding: "14px 16px", marginBottom: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2, flexWrap: "wrap" }}>
                <div className="set-label" style={{ fontWeight: 700, fontSize: 15 }}>{subscription.planName}</div>
                <span style={{
                  fontSize: 10.5, fontWeight: 700, color: "var(--accent)", background: "var(--accent-soft)",
                  padding: "2px 7px", borderRadius: 999,
                }}>센터 운영자용 · 플랫폼 구독</span>
              </div>
              {/* 일반 회원이 센터에서 구매하는 수강권·상품과는 완전히 다른 축(센터 운영자가
                  모하빗 플랫폼에 내는 B2B 월 구독료)임을 토스 심사관이 한눈에 구분할 수
                  있도록 배지로 명시(2026-09-14, 토스 카드사 심사 보완). */}
              <ul style={{
                margin: "10px 0 0", padding: 0, listStyle: "none",
                fontSize: 13, lineHeight: 1.9, color: "var(--text-dim)",
              }}>
                <li>
                  <strong style={{ color: "var(--ink)" }}>가격</strong>{" — "}
                  {subscription.monthlyPrice > 0
                    ? `월 ${subscription.monthlyPrice.toLocaleString()}원 (부가세 포함)`
                    : "운영자가 가격을 확정하는 대로 이 화면에 바로 반영돼요"}
                </li>
                <li><strong style={{ color: "var(--ink)" }}>결제 방식</strong>{" — "}신용카드 자동(정기)결제, 1회 결제당 서비스 제공기간 1개월</li>
                <li><strong style={{ color: "var(--ink)" }}>제공 기능</strong>{" — "}센터 회원 관리, 수업·예약 관리, 수강권 관리, 회원 대상 알림 발송 등 모하빗 매니저 기능 전체</li>
                <li><strong style={{ color: "var(--ink)" }}>자동 갱신</strong>{" — "}별도로 해지하지 않으면 매월 자동으로 갱신·청구돼요. 결제일은 최초 카드 등록일과 같은 날짜(매월)예요</li>
                <li>
                  <strong style={{ color: "var(--ink)" }}>해지</strong>{" — "}이 화면의 &ldquo;구독 취소&rdquo; 버튼으로 언제든 가능하며, 해지해도
                  이미 결제된 기간 동안은 계속 이용할 수 있고 다음 결제일부터 청구가 중단돼요
                </li>
              </ul>
              <div style={{ fontSize: 12, lineHeight: 1.7, color: "var(--text-dim)", marginTop: 10 }}>
                자세한 환불 기준은{" "}
                <a href="/legal/refund" target="_blank" rel="noopener noreferrer">환불·취소 정책</a>,
                이용 약관은{" "}
                <a href="/legal/terms" target="_blank" rel="noopener noreferrer">이용약관</a>,
                개인정보 처리는{" "}
                <a href="/legal/privacy" target="_blank" rel="noopener noreferrer">개인정보처리방침</a>
                을 확인해주세요.
              </div>
            </div>
          )}
          {subLoading ? (
            <div className="set-row"><div className="set-label">불러오는 중...</div></div>
          ) : !subscription ? (
            <div className="set-row"><div className="set-label">구독 정보가 아직 없어요</div></div>
          ) : (
            <>
              <div className="set-row">
                <div className="set-label">플랜</div>
                <div className="set-inline">{subscription.planName}
                  {subscription.monthlyPrice > 0 ? ` (월 ${subscription.monthlyPrice.toLocaleString()}원, 부가세 포함)` : " (가격 미정)"}</div>
              </div>
              <div className="set-row">
                <div className="set-label">상태</div>
                <span className={`hist-status s-${
                  subscription.status === "active" ? "attended"
                  : subscription.status === "pending_billing_setup" || subscription.status === "past_due" ? "waitlisted"
                  : "cancelled"
                }`}>{STATUS_LABEL[subscription.status]}</span>
              </div>
              {subscription.status === "active" && subscription.nextBillingDate && (
                <div className="set-row">
                  <div className="set-label">다음 결제일</div>
                  <div className="set-inline">{subscription.nextBillingDate}</div>
                </div>
              )}
              {subscription.cardLast4 && (
                <div className="set-row">
                  <div className="set-label">등록된 카드</div>
                  <div className="set-inline">{subscription.cardCompany ?? ""} {subscription.cardLast4}****</div>
                </div>
              )}
              {subscription.status === "past_due" && (
                <div className="set-row col">
                  <div className="set-soon-note">
                    최근 정기결제가 실패했어요. 등록된 카드로 매일 자동으로 다시
                    시도하고 있고, 그동안 서비스는 계속 이용할 수 있어요. 카드 문제로
                    보이면 아래에서 새 카드로 다시 등록해주세요.
                  </div>
                  {billingEnabled ? (
                    <button className="ghost-btn" disabled={subBusy} onClick={handleCardRegister}>
                      {subBusy ? "처리 중..." : "새 카드로 다시 등록"}
                    </button>
                  ) : null}
                </div>
              )}
              {subscription.status === "payment_failed" && (
                <div className="set-row col">
                  <div className="set-soon-note" style={{ color: "var(--danger)" }}>
                    정기결제가 중지되었습니다. 결제수단을 다시 등록해주세요.
                  </div>
                  {billingEnabled ? (
                    <button className="primary-btn" disabled={subBusy} onClick={handleCardRegister}>
                      {subBusy ? "처리 중..." : "새 카드 등록하고 재개"}
                    </button>
                  ) : (
                    <div className="set-soon-note">자동결제 계약 심사가 끝나면 재등록할 수 있어요.</div>
                  )}
                </div>
              )}
              {subscription.status === "pending_billing_setup" && (
                <div className="set-row col">
                  <div className="set-label">카드 등록</div>
                  {billingEnabled ? (
                    <button className="primary-btn" disabled={subBusy} onClick={handleCardRegister}>
                      {subBusy ? "처리 중..." : "카드 등록"}
                    </button>
                  ) : (
                    <>
                      <button className="ghost-btn" disabled>카드 등록</button>
                      <div className="set-soon-note">구독 결제 연동 준비 중이에요 — 자동결제 계약 심사가 끝나면 이용할 수 있어요.</div>
                    </>
                  )}
                </div>
              )}
              <div className="set-row">
                <div className="set-label">카카오 알림톡</div>
                <div className="set-inline">
                  {subscription.alimtalkAddon
                    ? `사용 중 · 건당 ${(subscription.alimtalkAddonUnitPrice ?? 0).toLocaleString()}원`
                    : "미신청 — 신청은 플랫폼 운영자에게 문의해주세요"}
                </div>
              </div>
              {plans.length > 0 && (
                <div className="set-row">
                  <div className="set-label">플랜 변경</div>
                  <select
                    className="input-field" style={{ width: "auto" }}
                    value="" disabled={subBusy}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v) handleChangePlan(v);
                      e.target.value = "";
                    }}
                  >
                    <option value="">플랜 선택...</option>
                    {plans.map((p) => (
                      <option key={p.id} value={p.id} disabled={p.id === subscription.planId}>
                        {p.name}{p.id === subscription.planId ? " (현재)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {/* 구독 관리 — 다른 set-row와 같은 정렬(왼쪽 label+설명 / 오른쪽 버튼). 예전엔
                  버튼만 단독으로 왼쪽 아래에 떠 있어 정렬이 안 맞고 위험 동작이라는 의미가
                  약했다. 파괴적 동작이지만 solid 빨강 대신 기존 quiet-action.danger(테두리+
                  danger 글자)를 써서 네이비/화이트 톤을 유지한다. canceled 상태에는 이 행
                  자체가 없다(상태 행에 "해지됨"만 보임, 기존 정책 그대로). */}
              {subscription.status !== "canceled" && (
                <div className="set-row sub-manage-row" data-testid="subscription-manage-row">
                  <div className="sub-manage-text">
                    <div className="set-label">구독 관리</div>
                    <div className="sub-manage-help">
                      {billingEnabled
                        ? "다음 결제일부터 자동결제를 중단할 수 있어요."
                        : "구독 취소는 아직 지원하지 않아요 — 실제 결제 연동(자동결제 심사)이 끝나면 이용할 수 있어요."}
                    </div>
                  </div>
                  <button
                    className="quiet-action danger"
                    disabled={subBusy || !billingEnabled}
                    onClick={handleCancel}
                  >
                    구독 취소
                  </button>
                </div>
              )}
            </>
          )}

          {/* 토스페이먼츠 자동결제 계약 심사 요구사항 — 사업자등록증과 일치하는 사업자
              정보를 결제 상품 화면 하단에 표시. 이 앱은 모바일 앱 셸 구조(전역 하단
              네비게이션 바)라 전통적인 웹사이트 footer가 없어, 결제 상품 화면 자체의
              맨 아래에 배치한다(lib/businessInfo.ts가 단일 출처, /legal/business와 동일 값). */}
          <div className="set-row col" style={{ marginTop: 24, paddingTop: 16, borderTop: "1px solid var(--line)", fontSize: 12, color: "var(--text-dim)", lineHeight: 1.8 }}>
            <div>{BUSINESS_INFO.serviceName} · 상호 {BUSINESS_INFO.companyName} · 대표 {BUSINESS_INFO.ceoName}</div>
            <div>사업자등록번호 {BUSINESS_INFO.businessRegNo} · 통신판매업 신고번호 {BUSINESS_INFO.mailOrderRegNo}</div>
            <div>{BUSINESS_ADDRESS}</div>
            <div>고객센터 {BUSINESS_INFO.customerServicePhone} · {BUSINESS_INFO.email}</div>
            <div><a href="/legal/business" target="_blank" rel="noopener noreferrer">사업자 정보 전체보기</a></div>
          </div>
        </div>
      )}
    </div>
  );
}
