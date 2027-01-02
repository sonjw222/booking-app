"use client";

import { errMsg } from "../components/errorMessage";
import Link from "next/link";
import SheetOverlay from "../components/SheetOverlay";

/*
  매니저 대시보드 (매니저 모드 홈)
  - 내가 운영하는 센터 선택 (여러 개면 전환)
  - 오늘 수업 + 예약 현황 요약
  - 관리 메뉴: 수업/수강권조건/진도표/회원 (일부는 다음 단계에서 실연동)
  - "회원 모드로 전환" → 홈으로
*/

import { useCallback, useEffect, useState } from "react";
import Loading from "../components/Loading";
import { useLaunchVisibility } from "../components/useLaunchVisibility";
import UiIcon from "../components/UiIcon";
import { fetchMyCenters, fetchTodayClasses, type ManagedCenter, type TodayClass } from "../../lib/manager";
import { replaceTabNavigation } from "../../lib/navState";
import { fetchClassAttendees, setAttendance, type ClassAttendee } from "../../lib/classes";
import { fetchMemberDetail, type MemberDetailData } from "../../lib/members";
import { canSeeManagerMenu } from "../../lib/roles";
import { futureAttendanceMessage, isClassNotStarted } from "../../lib/attendanceGuard";
import { todayKstYmd } from "../../lib/membershipExpiry";
import { BANK_TRANSFER_UI_ENABLED } from "../../lib/bankTransfer";
import { fetchDashboardSummary, won, type DashboardSummary } from "../../lib/sales";
import EmptyState from "../components/EmptyState";
import ErrorState from "../components/ErrorState";
import { useMyEffectivePerms } from "../components/useMyEffectivePerms";
import { useResetOnChange } from "../components/useResetOnChange";
import { useLatestRequest } from "../components/useLatestRequest";

type DashPeriod = "today" | "7d" | "30d";

function kstToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
}
function kstDaysAgo(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(d);
}
function dashRangeFor(period: DashPeriod): { from: string; to: string } {
  const to = kstToday();
  if (period === "today") return { from: to, to };
  if (period === "7d") return { from: kstDaysAgo(6), to };
  return { from: kstDaysAgo(29), to };
}

export default function ManagerDashboard() {
  const launch = useLaunchVisibility();   // 1차 출시 노출 정책(lib/launchPolicy.ts) — 유료 알림톡·카드 구독 메뉴
  const [centers, setCenters] = useState<ManagedCenter[]>([]);
  const [activeCenterId, setActiveCenterId] = useState<string | null>(null);
  const [todayClasses, setTodayClasses] = useState<TodayClass[]>([]);
  const [todayLoading, setTodayLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // 메뉴 노출용 유효 권한 (오너는 전권이라 계산하지 않음 — null이면 "아직 로딩중")
  // 예약자 명단 / 회원 정보
  const [rosterClass, setRosterClass] = useState<TodayClass | null>(null);
  const [roster, setRoster] = useState<ClassAttendee[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [memberInfo, setMemberInfo] = useState<{ name: string; profileId: string; data: MemberDetailData | null } | null>(null);
  const [attBusy, setAttBusy] = useState(false);
  // 매출 요약 대시보드 (P4)
  const [dashPeriod, setDashPeriod] = useState<DashPeriod>("today");
  // 매출 요약 결과는 "어느 센터·기간 기준인지(key)"와 함께 저장하고 렌더 중에 파생한다 — 센터·계정·기간이 바뀐 직후 이전 결과가 한 프레임도 보이지 않는다.
  const [dashRes, setDashRes] = useState<{ key: string; data: DashboardSummary | null; error: string | null } | null>(null);

  // 출결 처리 (출석/결석/노쇼/예약취소) — 취소는 되돌릴 수 없음
  async function handleAttendance(a: ClassAttendee, status: "attended" | "no_show" | "confirmed" | "cancelled") {
    if (a.status === "cancelled") {
      setError("이미 취소된 예약이라 출결 상태를 바꿀 수 없어요");
      return;
    }
    if (status === "cancelled") {
      const ok = await globalThis.appConfirm(
        `${a.name}님의 예약을 취소할까요?\n\n` +
        `· 사용한 수강권 횟수가 1회 복구돼요\n` +
        `· 취소 후에는 출석·결석·노쇼로 되돌릴 수 없어요\n\n` +
        `정말 취소하시겠어요?`
      );
      if (!ok) return;
    }
    // 수업 관리 화면과 같은 오탭 방지: 시작 전 수업의 출석/노쇼는 한 번 더 확인한다(이 명단은 항상 오늘 수업).
    if ((status === "attended" || status === "no_show") && rosterClass && a.status !== status && isClassNotStarted(todayKstYmd(), rosterClass.start)) {
      if (!(await globalThis.appConfirm(futureAttendanceMessage(a.name, status)))) return;
    }
    setAttBusy(true);
    try {
      await setAttendance(a.reservationId, status);
      // 명단과 예약 n/N 숫자를 병렬로 다시 조회(서로 독립)
      const [nextRoster, nextToday] = await Promise.all([
        rosterClass ? fetchClassAttendees(rosterClass.id) : Promise.resolve(null),
        activeCenterId ? fetchTodayClasses(activeCenterId) : Promise.resolve(null),
      ]);
      if (nextRoster) setRoster(nextRoster);
      if (nextToday) setTodayClasses(nextToday);
    } catch (e) { setError(errMsg(e)); }
    finally { setAttBusy(false); }
  }

  async function openRoster(cls: TodayClass) {
    setRosterClass(cls);
    setRoster([]);
    setRosterLoading(true);
    try {
      setRoster(await fetchClassAttendees(cls.id));
    } catch (e) {
      // 실패 시 빈 명단이 "예약자 없음"으로 오인되지 않도록 시트를 닫고 상단 에러로만 알린다.
      setRosterClass(null);
      setError(errMsg(e));
    } finally {
      setRosterLoading(false);
    }
  }

  async function openMemberInfo(a: ClassAttendee) {
    setMemberInfo({ name: a.name, profileId: a.profileId, data: null });
    if (!activeCenterId) return;
    try {
      const data = await fetchMemberDetail(a.profileId, activeCenterId);
      setMemberInfo({ name: a.name, profileId: a.profileId, data });
    } catch (e) {
      // 실패 시 로딩 스피너가 무한히 남지 않도록 시트를 닫고 상단 에러로만 알린다.
      setMemberInfo(null);
      setError(errMsg(e));
    }
  }

  // Issue #274 Batch 4A — 최초 진입은 초기 상태(loading=true, error=null)에서 바로 조회하고(effect 안의 동기 setState 없음), "다시 시도" 버튼은 예전처럼 로딩 표시 → 오류 초기화 → 조회.
  // 언마운트·재시도로 요청이 겹치면 가장 최근 요청의 결과만 반영한다.
  const latestCenters = useLatestRequest();
  const fetchCenters = useCallback(() => {
    const current = latestCenters.start();
    return fetchMyCenters()
      .then((list) => { if (!current()) return; setCenters(list); if (list.length > 0) setActiveCenterId(list[0].id); })
      .catch((e) => { if (current()) setError(errMsg(e)); })
      .finally(() => { if (current()) setLoading(false); });
  }, [latestCenters]);
  const loadCenters = useCallback(async () => {
    setLoading(true);
    setError(null);
    await fetchCenters();
  }, [fetchCenters]);

  useEffect(() => { void fetchCenters(); return () => latestCenters.cancel(); }, [fetchCenters, latestCenters]);

  // 센터가 바뀌면 이전 센터의 오늘 수업을 비우고 "불러오는 중" 으로 — 렌더 중 초기화(이전 센터 수업이 한 프레임도 커밋되지 않음). 센터가 없으면 예전처럼 아무것도 하지 않는다.
  useResetOnChange([activeCenterId], () => { if (activeCenterId) { setTodayClasses([]); setTodayLoading(true); } });
  useEffect(() => {
    if (!activeCenterId) return;
    let cancelled = false;
    fetchTodayClasses(activeCenterId)
      .then((classes) => { if (!cancelled) setTodayClasses(classes); })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setTodayLoading(false); });
    return () => { cancelled = true; };
  }, [activeCenterId]);

  const activeCenter = centers.find((c) => c.id === activeCenterId);

  // 활성 센터의 메뉴 노출용 권한 계산 (오너는 전권이라 건너뜀)
  const myPerms = useMyEffectivePerms(activeCenter, setError);

  // 메뉴 노출 가능 여부: 오너면 전권, 아니면 계산된 유효 권한에 포함될 때만.
  function canSeeMenu(permissionKey: string): boolean {
    return canSeeManagerMenu(activeCenter?.isOwner ?? false, myPerms, permissionKey);
  }

  // 매출 RPC(manager_dashboard_summary)는 서버가 pass.sales.view 를 강제한다 — 권한이 확인된 경우에만 호출한다.
  // 권한 확인 중(myPerms=null)·조회 실패·권한 없음이면 호출하지 않는다(불필요한 거부 요청·오류 표시 방지).
  const canSeeSales = !!activeCenterId && canSeeMenu("pass.sales.view");
  const dashKey = `${activeCenterId ?? ""}|${dashPeriod}`;
  useEffect(() => {
    if (!canSeeSales || !activeCenterId) return;
    let cancelled = false;
    const key = `${activeCenterId}|${dashPeriod}`;
    const { from, to } = dashRangeFor(dashPeriod);
    fetchDashboardSummary(activeCenterId, from, to)
      .then((d) => { if (!cancelled) setDashRes({ key, data: d, error: null }); })
      .catch((e) => { if (!cancelled) setDashRes({ key, data: null, error: errMsg(e) }); });
    return () => { cancelled = true; };
  }, [canSeeSales, activeCenterId, dashPeriod]);
  const dashCur = canSeeSales && dashRes?.key === dashKey ? dashRes : null;
  const dash = dashCur?.data ?? null;
  const dashError = dashCur?.error ?? null;
  const dashLoading = canSeeSales && dashCur === null;

  if (loading) {
    return (
      <div className="app-shell">
        <Loading />
      </div>
    );
  }

  if (error && centers.length === 0) {
    return (
      <div className="app-shell">
        <ErrorState title="관리 화면을 불러오지 못했어요" description={error}
          action={<button type="button" className="primary-btn" onClick={loadCenters}>다시 시도</button>} />
      </div>
    );
  }

  if (centers.length === 0) return <div className="app-shell">
    <EmptyState icon="building" title="관리할 센터가 없어요" description="센터를 등록하거나 관리자 초대를 확인해 주세요."
      action={<a className="primary-btn" href="/mypage/register-center">센터 등록하기</a>} />
  </div>;

  return (
    <div className="app-shell manager-home-v2">
      {error && <div className="workspace-inline-error" role="alert">
        <span>{error}</span><button type="button" onClick={() => setError(null)} aria-label="오류 닫기">×</button>
      </div>}
      {/* 매니저 모드 헤더 */}
      <div className="mgr-mode-bar">
        <span className="mgr-mode-label"><UiIcon name="building" size={15} /> 관리자 모드</span>
        <a className="mgr-mode-switch" href="/" onClick={(e) => replaceTabNavigation(e, "/")}>회원 모드로 전환 ↩</a>
      </div>

      {/* 센터 선택 (여러 센터 운영 시) */}
      <div className="center-switcher">
        {centers.map((c) => (
          <button
            key={c.id}
            className={`center-chip ${c.id === activeCenterId ? "on" : ""}`}
            onClick={() => {
              if (c.id === activeCenterId) return;
              setError(null);
              setRosterClass(null);
              setMemberInfo(null);
              setActiveCenterId(c.id);
            }}
            aria-pressed={c.id === activeCenterId}
          >
            {c.name}
            <span className="center-role">{c.roleName}</span>
          </button>
        ))}
      </div>

      <section className="manager-today-overview">
        <div className="manager-today-head">
          <div><span>오늘 할 일</span><b>{new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short" }).format(new Date())}</b></div>
          <Link href="/manager/classes" prefetch={false}>수업 관리 ›</Link>
        </div>
        <div className="manager-today-metrics">
          <Link href="/manager/classes" prefetch={false}><span>오늘 수업</span><b>{todayLoading ? "—" : todayClasses.length}</b></Link>
          <Link href="/manager/classes" prefetch={false}><span>예약 인원</span><b>{todayLoading ? "—" : todayClasses.reduce((sum, item) => sum + item.reserved, 0)}</b></Link>
          <Link href="/manager/classes" prefetch={false}><span>마감 수업</span><b>{todayLoading ? "—" : todayClasses.filter((item) => item.reserved >= item.capacity).length}</b></Link>
        </div>
        <div className="manager-today-actions">
          {canSeeMenu("board.inquiry.view") && (
            <Link href="/manager/inquiries" prefetch={false}><UiIcon name="message" size={17} />문의 확인</Link>
          )}
          {canSeeMenu("pass.order.view") && (
            <Link href="/manager/orders" prefetch={false}><UiIcon name="receipt" size={17} />주문 확인</Link>
          )}
          {canSeeMenu("schedule.admin_assignment_log.view") && (
            <Link href="/manager/admin-assignments" prefetch={false}><UiIcon name="users" size={17} />회원 배치</Link>
          )}
        </div>
      </section>

      {/* 매출 요약 대시보드 */}
      {canSeeMenu("pass.sales.view") && (
        <section className="manager-dashboard-block" aria-label="매출 요약">
          <div className="period-tabs">
            {([["today", "오늘"], ["7d", "7일"], ["30d", "30일"]] as [DashPeriod, string][]).map(([p, label]) => (
              <button key={p} className={`period-chip ${dashPeriod === p ? "on" : ""}`} onClick={() => setDashPeriod(p)}>
                {label}
              </button>
            ))}
          </div>
          {dashLoading ? (
            <Loading />
          ) : dashError ? (
            <div className="daylist-empty" style={{ margin: "0 20px 14px" }}>매출 통계를 불러오지 못했어요: {dashError}</div>
          ) : dash ? (
            <>
              <div className="dash-cards">
                <div className="dash-card">
                  <div className="dash-card-label">오늘 매출</div>
                  <div className="dash-card-value">{won(dash.todayRevenue)}</div>
                </div>
                <div className="dash-card">
                  <div className="dash-card-label">이번 달 매출</div>
                  <div className="dash-card-value">{won(dash.monthRevenue)}</div>
                </div>
                <div className="dash-card">
                  <div className="dash-card-label">기간 매출 · {dash.periodPaymentCount}건</div>
                  <div className="dash-card-value">{won(dash.periodRevenue)}</div>
                </div>
                <div className="dash-card">
                  <div className="dash-card-label">미수금</div>
                  <div className={`dash-card-value${dash.unpaidTotal > 0 ? " is-error-text" : ""}`}>{won(dash.unpaidTotal)}</div>
                </div>
                <div className="dash-card">
                  <div className="dash-card-label">수강권 매출</div>
                  <div className="dash-card-value">{won(dash.periodMembershipRevenue)}</div>
                </div>
                <div className="dash-card">
                  <div className="dash-card-label">상품 매출</div>
                  <div className="dash-card-value">{won(dash.periodGoodsRevenue)}</div>
                </div>
              </div>
              {dash.daily.length > 1 && (
                <div className="dash-daily">
                  {(() => {
                    const max = Math.max(1, ...dash.daily.map((d) => d.revenue));
                    return dash.daily.map((d) => (
                      <div
                        key={d.date}
                        className={`dash-daily-bar ${d.revenue > 0 ? "has-value" : ""}`}
                        style={{ height: `${Math.max(2, Math.round((d.revenue / max) * 100))}%` }}
                        title={`${d.date} · ${won(d.revenue)}`}
                      />
                    ));
                  })()}
                </div>
              )}
            </>
          ) : null}
        </section>
      )}

      {/* 오늘 수업 요약 */}
      <section className="manager-today-classes" aria-label="오늘 수업">
      <div className="section-title" style={{ paddingTop: 8 }}>
        오늘 수업 {todayClasses.length > 0 && <span className="info">({todayClasses.length}개)</span>}
      </div>
      <div className="daylist" style={{ minHeight: 0 }}>
        {todayLoading ? <Loading /> : todayClasses.length === 0 ? (
          <div className="daylist-empty">오늘 등록된 수업이 없어요</div>
        ) : (
          todayClasses.map((cls) => {
            const full = cls.reserved >= cls.capacity;
            return (
              <div key={cls.id} className="class-row">
                <div className="class-color" style={{ background: "var(--accent)" }} />
                <div className="class-info">
                  <div className="class-row-title">{cls.title}</div>
                  <div className="class-row-meta">{cls.start}~{cls.end}</div>
                </div>
                <div className="class-right">
                  <button type="button" className={`class-count clickable ${full ? "full" : ""}`} onClick={() => openRoster(cls)}>
                    예약 {cls.reserved}/{cls.capacity} ›
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
      </section>

      {/* 관리 메뉴 */}
      <section className="manager-menu-panel" aria-label={`${activeCenter?.name ?? "센터"} 관리 메뉴`}>
      <div className="menu-section-label">{activeCenter?.name ?? "센터"} 관리</div>
      {(canSeeMenu("pass.create") || canSeeMenu("pass.update")) && (
        <Link className="list-row" href="/manager/membership-rules" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="ticket" /></span>수강권·예약조건 설정</div>
          <span className="chevron">›</span>
        </Link>
      )}
      {canSeeMenu("pass.goods.view") && (
        <Link className="list-row" href="/manager/goods" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="receipt" /></span>상품 관리</div>
          <span className="chevron">›</span>
        </Link>
      )}
      {canSeeMenu("customer.member.issue_pass") && (
        <Link className="list-row" href="/manager/coupons" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="card" /></span>쿠폰 관리</div>
          <span className="chevron">›</span>
        </Link>
      )}
      {canSeeMenu("customer.progress") && (
        <Link className="list-row" href="/manager/progress/record" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="edit" /></span>회원 진도 기록</div>
          <span className="chevron">›</span>
        </Link>
      )}
      {/* UX 감사(B-10) — 회원 목록이 하단 탭(ManagerNav)에만 있고 이 목록형 메뉴에는
          대응 항목이 없어, 메뉴를 훑는 사람은 못 찾는 문제 대응. ManagerNav의 "회원" 탭과
          동일한 권한 키(customer.member.view)로 가림. */}
      {canSeeMenu("customer.member.view") && (
        <Link className="list-row" href="/manager/members" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="users" /></span>회원 관리</div>
          <span className="chevron">›</span>
        </Link>
      )}
      {canSeeMenu("customer.lead.view") && (
        <Link className="list-row" href="/manager/leads" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="message" /></span>상담고객 관리</div>
          <span className="chevron">›</span>
        </Link>
      )}
      {canSeeMenu("message.alimtalk.view") && launch.paidMessaging && (
        <Link className="list-row" href="/manager/alimtalk" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="bell" /></span>알림톡</div>
          <span className="chevron">›</span>
        </Link>
      )}
      {canSeeMenu("facility.staff.view") && (
        <Link className="list-row" href="/manager/staff" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="shield" /></span>스태프 & 권한</div>
          <span className="chevron">›</span>
        </Link>
      )}
      {canSeeMenu("pass.sales.view") && (
        <Link className="list-row" href="/manager/sales" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="receipt" /></span>매출 관리</div>
          <span className="chevron">›</span>
        </Link>
      )}
      {canSeeMenu("board.notice.view") && (
        <Link className="list-row" href="/manager/announcements" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="megaphone" /></span>공지사항</div>
          <span className="chevron">›</span>
        </Link>
      )}
      {canSeeMenu("board.inquiry.view") && (
        <Link className="list-row" href="/manager/inquiries" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="message" /></span>1:1 문의</div>
          <span className="chevron">›</span>
        </Link>
      )}
      {canSeeMenu("facility.review.view") && (
        <Link className="list-row" href="/manager/reviews" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="star" /></span>후기 관리</div>
          <span className="chevron">›</span>
        </Link>
      )}
      {canSeeMenu("pass.order.view") && (
        <Link className="list-row" href="/manager/orders" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="receipt" /></span>주문 관리 (수강권·상품 구매)</div>
          <span className="chevron">›</span>
        </Link>
      )}
      {canSeeMenu("schedule.admin_assignment_log.view") && (
        <Link className="list-row" href="/manager/admin-assignments" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="users" /></span>관리자 배치 내역</div>
          <span className="chevron">›</span>
        </Link>
      )}
      {canSeeMenu("facility.info") && (
        <Link className="list-row" href="/manager/center-info" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="building" /></span>센터 정보</div>
          <span className="chevron">›</span>
        </Link>
      )}
      {canSeeMenu("facility.room") && (
        <Link className="list-row" href="/manager/rooms" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="grid" /></span>룸(장소) 관리</div>
          <span className="chevron">›</span>
        </Link>
      )}
      {canSeeMenu("facility.operation") && (
        <Link className="list-row" href="/manager/settings" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="settings" /></span>운영 설정</div>
          <span className="chevron">›</span>
        </Link>
      )}
      {/* 원래 운영 설정 안의 한 섹션이었으나, 회원/예약 운영 설정과 성격이 다른 축(우리
          쪽 매출·계약)이라 별도 메뉴로 분리(2026-08-26). 권한 키가 아니라 오너 여부로
          직접 고정(사용자 결정, 2026-08-26) — 스태프에게 위임 가능한 facility.operation과
          달리, 플랫폼과의 결제 계약 상태는 오너만 볼 수 있어야 한다는 판단. */}
      {activeCenter?.isOwner && launch.cardBilling && (
        <Link className="list-row" href="/manager/subscription" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="card" /></span>플랫폼 구독</div>
          <span className="chevron">›</span>
        </Link>
      )}
      {/* 정산계좌(플랫폼 구독과 같은 이유로 오너 전용 고정) — 회원 결제는 플랫폼 명의로
          수납되고 센터에는 별도 정산하는 구조라, 정산계좌도 플랫폼과의 금전 관계다. */}
      {/* 계좌이체(무통장입금) 입금계좌 — 화면 스위치(NEXT_PUBLIC_BANK_TRANSFER_ENABLED)가 꺼져 있으면 메뉴 자체를 숨긴다(기본). 권한은 오너 또는 facility.paymethod(페이지·서버 RPC 가 재확인). */}
      {BANK_TRANSFER_UI_ENABLED && activeCenter && (activeCenter.isOwner || canSeeManagerMenu(false, myPerms, "facility.paymethod")) && (
        <Link className="list-row" href="/manager/deposit-account" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="bank" /></span>입금계좌(계좌이체)</div>
          <span className="chevron">›</span>
        </Link>
      )}
      {activeCenter?.isOwner && (
        <Link className="list-row" href="/manager/settlement" prefetch={false}>
          <div className="left"><span className="icon"><UiIcon name="bank" /></span>정산계좌</div>
          <span className="chevron">›</span>
        </Link>
      )}
      </section>
      {/* 예약자 명단 시트 */}
      {rosterClass && (
        <SheetOverlay className="sheet-overlay" onClick={() => setRosterClass(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-title">{rosterClass.title} 예약자</div>
            <div className="hist-summary" style={{ padding: "0 0 8px" }}>
              {rosterClass.start}~{rosterClass.end}
            </div>
            <div className="mem-detail-list">
              {rosterLoading ? (
                <Loading />
              ) : roster.length === 0 ? (
                <div className="daylist-empty" style={{ padding: 16 }}>예약자가 없어요</div>
              ) : (
                roster.map((a) => (
                  <div key={a.reservationId} className="roster-item">
                    <div className="roster-head">
                      <button className="roster-name-btn" onClick={() => openMemberInfo(a)}>
                        {a.name}
                        {a.status === "waitlisted" && a.waitlistOrder != null && <span className="roster-wait"> 대기{a.waitlistOrder}</span>}
                      </button>
                      <span className={`hist-status s-${a.status}`}>
                        {a.status === "confirmed" ? "확정" : a.status === "waitlisted" ? "대기"
                          : a.status === "attended" ? "출석" : a.status === "no_show" ? "노쇼" : "취소"}
                      </span>
                    </div>
                    <div className="roster-actions">
                      {a.status === "cancelled" ? (
                        <span className="att-locked">취소된 예약 · 변경 불가</span>
                      ) : !canSeeMenu("schedule.attendance") ? (
                        <span className="att-locked">출결 처리 권한 없음</span>
                      ) : (
                        <>
                          {/* 대기(waitlisted)는 아직 확정된 적이 없어 출석/결석을 매길 대상이 아니다 —
                              manager_set_attendance()도 이 상태에선 attended/no_show를 거부한다
                              (fix_attendance_consolidate_and_guard). 대기 취소만 남겨둔다. */}
                          {a.status !== "waitlisted" && (
                            <>
                              <button className={`att-btn ${a.status === "attended" ? "on" : ""}`} disabled={attBusy}
                                onClick={() => handleAttendance(a, "attended")}>출석</button>
                              {/* "결석" 버튼은 실제로는 status를 confirmed로 되돌려 표시를 취소하는
                                  동작이다(결석이라는 별도 상태는 없음) — 실제 결석 처리는 "결석(노쇼)". */}
                              <button className={`att-btn ${a.status === "confirmed" ? "on" : ""}`} disabled={attBusy}
                                onClick={() => handleAttendance(a, "confirmed")}>되돌리기</button>
                              <button className={`att-btn ${a.status === "no_show" ? "on" : ""}`} disabled={attBusy}
                                onClick={() => handleAttendance(a, "no_show")}>결석(노쇼)</button>
                            </>
                          )}
                          <button className="att-btn cancel" disabled={attBusy}
                            onClick={() => handleAttendance(a, "cancelled")}>예약취소</button>
                        </>
                      )}
                      <Link className="att-btn prog" href={`/manager/progress/record?profile=${a.profileId}`} prefetch={false}>진도</Link>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="add-profile-actions" style={{ marginTop: 6 }}>
              <button className="ghost-btn" onClick={() => setRosterClass(null)}>닫기</button>
            </div>
          </div>
        </SheetOverlay>
      )}

      {/* 회원 정보 팝업 */}
      {memberInfo && (
        <SheetOverlay className="sheet-overlay" onClick={() => setMemberInfo(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-title">{memberInfo.name}</div>
            {!memberInfo.data ? (
              <Loading />
            ) : (
              <>
                {memberInfo.data.activePasses.length > 0 && (
                  <div className="mem-pass-summary">
                    {memberInfo.data.activePasses.map((p) => (
                      <div key={p.id} className="mem-pass-chip">
                        {p.name}{p.remaining != null ? ` · ${p.remaining}회` : ""} <span className="mem-pass-exp">~{p.expiresAt ?? "무제한"}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="menu-section-label" style={{ padding: "4px 0 6px" }}>최근 예약</div>
                <div className="mem-detail-list" style={{ maxHeight: 200 }}>
                  {memberInfo.data.reservations.length === 0 ? (
                    <div className="daylist-empty" style={{ padding: 12 }}>예약 내역이 없어요</div>
                  ) : (
                    memberInfo.data.reservations.slice(0, 10).map((r) => (
                      <div key={r.id} className="mem-detail-row">
                        <span className="mem-detail-date">{r.date}</span>
                        <span className="mem-detail-main">{r.title}</span>
                      </div>
                    ))
                  )}
                </div>
                <Link className="primary-btn" href={`/manager/members?profile=${memberInfo.profileId}`} style={{ marginTop: 10, display: "block", textAlign: "center" }} prefetch={false}>회원 관리에서 전체 보기</Link>
              </>
            )}
            <div className="add-profile-actions" style={{ marginTop: 6 }}>
              <button className="ghost-btn" onClick={() => setMemberInfo(null)}>닫기</button>
            </div>
          </div>
        </SheetOverlay>
      )}
    </div>
  );
}
