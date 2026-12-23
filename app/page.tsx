"use client";

/*
  홈 화면
  - 디자인은 유지하되, 제휴 센터/예약 가능한 클래스는 실제 DB 데이터로
  - 카테고리·클래스·센터·하단 네비를 실제 라우트로 연결
*/

import { balancedCategoryColumns } from "../lib/categoryGrid";
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useState, useRef } from "react";
import { fetchMyProfileIds, fetchHomeCenters, fetchHomeClasses, fetchMyUpcomingClasses, fetchNextReservation, type HomeCenter, type HomeClass, type NextReservation } from "../lib/home";
import { fetchBanners, fetchCategories, type HomeBanner, type ServiceCategory } from "../lib/operator";
import { fetchMyCenters } from "../lib/manager";
import { supabase } from "../lib/supabaseClient";
import { fetchMyNicepayReviewAccess } from "../lib/authAccount";
import BusinessAddressLine from "./components/BusinessAddressLine";
import { BUSINESS_INFO } from "../lib/businessInfo";
import { consumePostLoginNext } from "../lib/postLoginReturn";
import { replaceTabNavigation } from "../lib/navState";
import { fetchUnreadCount, subscribeNotifications } from "../lib/notifications";
import UiIcon, { type IconName } from "./components/UiIcon";
// 릴리스 폴리시 배치 8차(2026-09-18), 5번 — 운영자 모드 "종목 관리"가 이 홈 화면과
// 똑같은 아이콘을 재사용해야 해서(이모지 제거) CATEGORY_ICONS/CATEGORY_IMAGES를
// app/components/categoryIcons.ts로 옮겼다(단일 출처, 새 asset 없음). 이 파일은 그
// 공용 모듈을 그대로 import — 동작은 이전과 동일하다.
import CategoryIcon, { CATEGORY_ICONS, CATEGORY_IMAGES } from "./components/categoryIcons";

const CATEGORIES = [
  { icon: "skate" as IconName, image: "/icons/categories/skate.png", label: "피겨스케이팅" },
  { icon: "pilates" as IconName, image: "/icons/categories/pilates.png", label: "필라테스" },
  { icon: "ballet" as IconName, image: "/icons/categories/ballet.png", label: "발레" },
  { icon: "rhythm" as IconName, image: "/icons/categories/rhythm.png", label: "리듬체조" },
  { icon: "yoga" as IconName, image: "/icons/categories/yoga.png", label: "요가" },
  { icon: "boxing" as IconName, image: "/icons/categories/boxing.png", label: "복싱" },
  { icon: "swim" as IconName, image: "/icons/categories/swim.png", label: "수영" },
  { icon: "golf" as IconName, image: "/icons/categories/golf.png", label: "골프" },
];

// 홈 탭 재진입 시 빈 목록 깜빡임을 방지하기 위한 짧은 데이터 캐시.
// 항상 새 데이터를 조회하며, 이 캐시가 인증/심사센터 접근 권한을 결정하지 않는다.
// GPS 위치는 홈에서 자동 수집하지 않고, 검색의 '내 주변 20km' 필터를 켠 경우에만 사용한다.
let homeDataCache: {
  centers: HomeCenter[];
  classes: HomeClass[];
  banners: HomeBanner[];
  categories: ServiceCategory[];
  at: number;
} | null = null;
const HOME_CACHE_TTL_MS = 30_000;

export default function Home() {
  // Issue #274 Batch 5A — 홈 탭 재진입 시 TTL 이내의 캐시를 "첫 렌더부터" 보여준다(마운트 때 한 번만 읽음 — 예전엔 effect 안에서 상태를 채워 한 프레임 빈 목록이 먼저 그려졌다).
  //  캐시는 클라이언트 조회가 끝난 뒤에만 채워지므로 서버 렌더·첫 하이드레이션에서는 항상 비어 있어(null) 서버/클라이언트 첫 렌더가 일치한다. 아래 effect 는 캐시와 무관하게 항상 새로 조회한다(데이터 정확성·권한은 캐시가 결정하지 않음).
  const [initialCache] = useState(() => (homeDataCache && Date.now() - homeDataCache.at < HOME_CACHE_TTL_MS ? homeDataCache : null));
  const [centers, setCenters] = useState<HomeCenter[]>(initialCache?.centers ?? []);
  const [classes, setClasses] = useState<HomeClass[]>(initialCache?.classes ?? []);
  const [myUpcoming, setMyUpcoming] = useState<HomeClass[]>([]);
  const [nextReservation, setNextReservation] = useState<NextReservation | null>(null);
  const [unread, setUnread] = useState(0);
  const [banners, setBanners] = useState<HomeBanner[]>(initialCache?.banners ?? []);
  const [catList, setCatList] = useState<ServiceCategory[]>(initialCache?.categories ?? []);
  const [bannerIdx, setBannerIdx] = useState(0);
  const touchStartX = useRef(0);
  const [loading, setLoading] = useState(!initialCache);
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  const [isManager, setIsManager] = useState(false);
  const [isNicepayReviewer, setIsNicepayReviewer] = useState(false);
  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | null = null;
    fetchUnreadCount().then((count) => { if (mounted) setUnread(count); }).catch(() => {});
    subscribeNotifications(() => { if (mounted) setUnread((count) => count + 1); })
      .then((stop) => { if (mounted) unsubscribe = stop; else stop(); }).catch(() => {});
    return () => { mounted = false; unsubscribe?.(); };
  }, []);
  const validBanners = useMemo(
    () => banners.filter((banner) => banner.title?.trim().length >= 2),
    [banners]
  );
  function goBanner(dir: number) {
    if (validBanners.length <= 1) return;
    setBannerIdx((i) => (i + dir + validBanners.length) % validBanners.length);
  }
  const [showAllCategories, setShowAllCategories] = useState(false);
  const allCategories = useMemo(
    () => (catList.length > 0
      ? catList.map((category) => ({
          icon: CATEGORY_ICONS[category.label] ?? "grid" as IconName,
          image: CATEGORY_IMAGES[category.label] ?? null,
          label: category.label,
        }))
      : CATEGORIES),
    [catList]
  );
  // 추가 요구사항 배치(2026-09-23) — "종목 둘러보기" 반응형 레이아웃. 예전엔
  // allCategories.slice(0,8)로 항상 딱 8개만 첫 grid에 렌더하고, 나머지(9번째 이상,
  // 예: 테니스)를 완전히 별개의 두 번째 .cat-grid에 렌더했다. 그 결과: (1) 태블릿/데스크톱
  // 처럼 8개보다 훨씬 많은 아이콘이 한 줄에 들어갈 수 있는 폭에서도 8개 이상은 절대
  // 안 보여줘서 오른쪽에 큰 빈 공간이 남았고, (2) "전체 종목"을 펼치면 9번째 항목이 첫
  // grid의 column 흐름과 무관한 "새 grid 컨테이너에 아이템 1개"가 되어, auto-fit 트랙이
  // 그 아이템 하나에 1fr 전체 폭을 몰아줘 화면 중앙에 혼자 떠 보였다(각 breakpoint의
  // .cat-grid { grid-template-columns: repeat(N,1fr) 또는 auto-fit,minmax(...) } 확인).
  //
  // 수정: 모든 종목을 하나의 .cat-grid에 순서 그대로 렌더한다(mobile/desktop용 배열을
  // 따로 관리하지 않음) — tablet/desktop(768px+)은 .cat-grid의 CSS 2행 클램프
  // (grid-template-rows:repeat(2,auto); grid-auto-rows:0; overflow:hidden)에 그대로
  // 맡긴다(breakpoint별 컬럼 수가 "2행에 몇 개"를 자연스럽게 결정).
  //
  // 추가 QA 배치(2026-09-24) — mobile(<768, 4열)에서는 위 CSS 클램프 방식이 "안 보이게
  // 자르기만" 해서, 9번째 아이템이 실제로는 DOM에 렌더된 채 3번째(잘린) 행 상단 1px~
  // 몇 px가 overflow:hidden 경계 바로 위에서 살짝 삐져나와 보이는 문제가 있었다(row-gap
  // 계산과 서브픽셀 반올림 때문 — 완전히 0이 아님). 모바일은 "안 보이게 자르기"가 아니라
  // "애초에 렌더 대상 자체를 8개로 제한"하는 방식으로 바꾼다(요구사항 그대로) — 9번째
  // 이상은 DOM에 존재조차 하지 않아 삐져나올 수가 없다. 768px 이상은 기존 CSS 클램프
  // 방식을 그대로 유지(그쪽은 "실제로 몇 개가 한 행에 들어가는지"가 컨테이너 폭에 따라
  // 달라져야 해서 고정 개수로 자르면 안 됨).
  const MOBILE_COLLAPSED_COUNT = 8;
  const catGridRef = useRef<HTMLDivElement>(null);
  // SSR/최초 클라이언트 렌더는 항상 "모바일"로 가정(이 앱 트래픽 대부분이 모바일이고,
  // 서버는 실제 뷰포트를 모르므로 하이드레이션 불일치를 피하려면 서버·클라이언트 첫
  // 렌더가 반드시 같아야 한다 — window.innerWidth를 렌더링에 직접 쓰지 않음). 마운트
  // 직후 useLayoutEffect(페인트 전)가 matchMedia로 실제 값을 반영해, 데스크톱에서도
  // 화면에 "8개만 있다가 늘어나는" 게 보이지 않는다.
  const [isMobileViewport, setIsMobileViewport] = useState(true);
  useLayoutEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setIsMobileViewport(!mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  const displayCategories = useMemo(() => {
    if (showAllCategories) return allCategories;
    if (isMobileViewport) return allCategories.slice(0, MOBILE_COLLAPSED_COUNT);
    return allCategories;
  }, [allCategories, showAllCategories, isMobileViewport]);

  // V07: 데스크톱(768px+)에서 종목 수가 한 줄 최대 칸 수를 조금만 넘으면(예: 8칸에 9개) 마지막 한 개가 둘째 줄에 혼자 남았다 →
  // 본문 폭을 실측해 줄 수는 유지하고 줄마다 고르게 나눈다(lib/categoryGrid). 모바일은 4열·기본 8개 정책 그대로라 적용하지 않는다.
  const [desktopCatCols, setDesktopCatCols] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (isMobileViewport) return;   // 모바일에서는 값을 쓰지 않는다(렌더에서 !isMobileViewport 일 때만 적용)
    const el = catGridRef.current;
    if (!el) return;
    function measure() {
      if (!el) return;
      const cs = getComputedStyle(el);
      const inner = el.clientWidth - parseFloat(cs.paddingLeft || "0") - parseFloat(cs.paddingRight || "0");
      setDesktopCatCols(balancedCategoryColumns(allCategories.length, inner));
    }
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isMobileViewport, allCategories.length]);

  const [collapsedHasOverflow, setCollapsedHasOverflow] = useState(true);
  useLayoutEffect(() => {
    // 모바일은 이제 렌더 대상 자체가 최대 8개라 "잘리는 게 있는지" 측정이 필요 없고
    // (항상 정확히 8개뿐이라 클리핑 자체가 발생하지 않음), 대신 버튼 노출 여부는 전체
    // 종목 수를 8과 단순 비교해서 정한다(아래 showCategoryToggle).
    if (showAllCategories || isMobileViewport) return;
    const el = catGridRef.current;
    if (!el) return;
    function measure() {
      if (!el) return;
      setCollapsedHasOverflow(el.scrollHeight - el.clientHeight > 4);
    }
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [showAllCategories, isMobileViewport, allCategories.length]);
  // mobile: 종목이 MOBILE_COLLAPSED_COUNT개를 넘을 때만 필요(단순 개수 비교 — 요구사항
  // "8개 이하라면 버튼 불필요, 9개 이상이면 표시"). tablet/desktop: 펼친 상태이거나,
  // 접힌 상태에서 실제로 잘리는 항목이 있을 때만(ResizeObserver 실측).
  const showCategoryToggle = showAllCategories || (
    isMobileViewport ? allCategories.length > MOBILE_COLLAPSED_COUNT : collapsedHasOverflow
  );
  const visibleClasses = useMemo(() => myUpcoming.length > 0 ? myUpcoming : classes, [classes, myUpcoming]);

  // PERF-001 — 홈 마운트 한 번 동안만 유지되는 ref(모듈 전역 아님)라 다른 사용자 세션
  // 데이터가 재사용되지 않는다. "다음 예약"과 "지금 예약 가능"이 같은 프로필 id 조회
  // (RPC + profiles)를 한 번만 하도록 Promise를 공유한다.
  const profileIdsRef = useRef<Promise<string[]> | null>(null);
  function getProfileIds(): Promise<string[]> {
    if (!profileIdsRef.current) profileIdsRef.current = fetchMyProfileIds();
    return profileIdsRef.current;
  }

  useEffect(() => {
    // 소셜 로그인 콜백 실패(사용자가 provider 동의 화면에서 취소, provider가 접근 거부 등)는
    // Supabase가 성공 시 세션 토큰을 싣는 것과 같은 방식으로 이 페이지의 URL 해시에
    // #error=...&error_description=...로 실어 보낸다. 홈 화면에 그대로 두면 아무 안내 없이
    // 조용히 로그인 안 된 상태로만 보여서, 감지되면 로그인 화면으로 보내 이유를 안내한다.
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const oauthError = hashParams.get("error_description") || hashParams.get("error");
    if (oauthError) {
      window.location.replace(`/login?oauth_error=${encodeURIComponent(oauthError)}`);
      return;
    }
    // 계정/프로필 부트스트랩(ensureAccountForCurrentUser)은 app/components/SessionWatcher.tsx로
    // 옮겨 앱 전체에서 한 번만 처리한다(어느 페이지로 로그인/OAuth 리다이렉트가 와도 보장됨).
    //
    // ⚠️ 실기기 iOS 진단(2026-09-13, Google 최초 로그인 무한 로딩) — 여기서 원래
    // supabase.auth.getUser()를 썼는데, 이는 로컬 세션을 읽는 게 아니라 Supabase Auth
    // 서버에 매번 새로 네트워크 요청을 보내 토큰을 검증한다. OAuth(암묵적 흐름, 해시
    // 프래그먼트 토큰) 콜백으로 막 돌아온 이 시점엔 supabase-js가 URL 해시를 파싱해
    // 세션을 세팅하는 내부 초기화(initializePromise)가 이미 끝난 뒤라 세션은 로컬에
    // 이미 존재하는데, 그걸 확인하겠다고 다시 서버 왕복을 만드는 게 불필요했다. 구글
    // OAuth 직후는 앱이 막 구글 서버와 통신하다 돌아온 직후라 실기기 모바일 네트워크가
    // 아직 안정되지 않았을 수 있는데(특히 앱 최초 설치 후 첫 실행이라 TLS 연결도
    // 전부 콜드 상태), 이 불필요한 추가 왕복이 느려지거나 걸리면 아래 로직 전체가
    // 멈춘 것처럼 보인다 — 반면 세션 자체는 이미 로컬에 저장돼 있어서 앱을 강제
    // 종료 후 재실행하면 이 네트워크 호출 없이도(대개 그때는 계정도 이미 만들어져
    // 있어 SessionWatcher 쪽 경로도 더 짧아짐) 바로 로그인된 화면이 뜬다 — 실기기
    // 재현 증상과 정확히 일치. getSession()은 로컬에 이미 세팅된 세션을 그대로
    // 읽기만 해서(네트워크 요청 없음) 이 지연 원인 자체를 없앤다. 이메일/구글/애플/
    // 카카오/네이버 다섯 갈래 전부 결국 이 홈 마운트를 거치므로 한 곳만 고치면 됨.
    supabase.auth.getSession().then(({ data }) => {
      const user = data.session?.user ?? null;
      setLoggedIn(!!user);
      // 로그인이 필요해 /login?next=...로 갔다가 돌아온 경우, 이메일/구글/애플/카카오/네이버
      // 다섯 갈래 전부 결국 이 홈으로 도착하도록 이미 통일돼 있어(lib/postLoginReturn.ts
      // 주석 참고) 여기 한 곳에서만 원래 화면으로 이어서 보낸다. 실제로 로그인된 경우에만
      // (user 존재) 이동한다 — 세션 없이 next만 남아있는 경우는 그대로 홈에 둔다.
      if (user) {
        fetchNextReservation(getProfileIds()).then(setNextReservation).catch(() => {});
        const next = consumePostLoginNext();
        if (next) { window.location.replace(next); return; }
        // 관리자 모드 진입 버튼(오른쪽 위) 노출 여부 — ACL-005와 동일하게 active
        // manager_centers 소속 여부로만 판단(mypage의 "관리자 모드로 전환"과 같은 기준).
        fetchMyCenters().then((centers) => setIsManager(centers.length > 0)).catch(() => {});
      }
    });
  }, []);

  useEffect(() => {
    (async () => {
      // 홈은 전국 센터를 기본 조회한다. 20km 조건은 검색 페이지에서 사용자가
      // '내 주변 20km' 버튼을 눌렀을 때만 적용하므로 홈 진입 시 GPS를 요청하지 않는다.

      try {
        // 릴리스 폴리시 배치(2026-09-14, 3차) — fetchMyUpcomingClasses()가 원래 위 4개
        // Promise.all이 끝난 "뒤"에 따로 시작돼 불필요하게 순차적이었다(서로 결과를
        // 참조하지 않는데도 네트워크 왕복 하나가 그냥 더 얹힌 셈) — 동시에 시작해두고
        // 마지막에만 기다린다. 비로그인 실패는 기존처럼 여기서 조용히 삼킨다.
        const upcomingPromise = fetchMyUpcomingClasses(getProfileIds()).catch(() => null);
        const [cs, cl, bn, ct, reviewer] = await Promise.all([
          fetchHomeCenters(), fetchHomeClasses(), fetchBanners(true), fetchCategories(),
          fetchMyNicepayReviewAccess(),
        ]);
        setCenters(cs);
        setClasses(cl);
        setBanners(bn);
        setCatList(ct);
        setIsNicepayReviewer(reviewer);
        homeDataCache = { centers: cs, classes: cl, banners: bn, categories: ct, at: Date.now() };
        const upcoming = await upcomingPromise;
        if (upcoming) setMyUpcoming(upcoming);
      } catch {
        // 홈은 로그인 전에도 열리므로 오류 시 조용히 빈 상태로
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div>
      <div className="app-shell member-home">
        {/* 헤더 */}
        <div className="header">
          <div className="header-row home-heading-row">
            <div className="location">모하빗</div>
            <div className="header-icons">
              {loggedIn === false && (
                <a className="login-link" href="/login">로그인</a>
              )}
              {isManager && (
                <a className="login-link" href="/manager" onClick={(e) => replaceTabNavigation(e, "/manager")}>관리자 모드</a>
              )}
              {loggedIn && <Link className="home-notification-link" href="/notifications" aria-label={`알림${unread > 0 ? `, 읽지 않은 알림 ${unread}개` : ""}`} prefetch={false}>
                <UiIcon name="bell" size={22} />{unread > 0 && <span className="home-notification-badge">{unread > 9 ? "9+" : unread}</span>}
              </Link>}
            </div>
          </div>
          {nextReservation && <Link className="home-next-reservation" href="/my-reservations" prefetch={false}>
            <span className="home-next-label">{nextReservation.status === "waitlisted" ? "대기 중인 수업" : "다가오는 예약"}</span>
            <strong>{nextReservation.title}</strong>
            <span>{nextReservation.startText} · {nextReservation.centerName}</span>
            <b>예약 확인하기 <span aria-hidden="true">›</span></b>
          </Link>}
          <Link className="searchbar" href="/search" prefetch={false}>
            <span>클래스, 센터를 검색해보세요</span>
            <UiIcon name="search" size={20} />
          </Link>
        </div>

        {/* 종목 카테고리 그리드 */}
        <div className="home-category-head">
          <h2>종목 둘러보기</h2>
          {showCategoryToggle && (
            <button type="button" onClick={() => setShowAllCategories((v) => !v)}>
              {showAllCategories ? "접기" : "전체 종목"}
            </button>
          )}
          {/* PERF-010(CLS) — 종목 데이터 도착 전에는 정적 8개 목록이라 토글 버튼이 없다가, 실제 종목(9개 이상)이
              도착하면 버튼(44px 터치 영역)이 생기면서 헤더 줄이 18px 커져 아래 전체(종목 그리드·프로모션·수업 목록)가
              밀렸다. 모바일에서 토글이 없는 모든 상태(로딩·빈 응답·조회 실패·8개 이하)에 버튼과 같은 크기의 보이지 않는 자리를 둬 데이터 도착 전후 높이를 같게 맞춘다(8개 이하일 때 도착 후 자리가 사라지며 반대로 밀리는 회귀 방지).
              접근성 트리/포커스에는 나타나지 않는다(aria-hidden, 포커스 불가). */}
          {!showCategoryToggle && isMobileViewport && (
            <span className="home-category-toggle-reserve" aria-hidden="true" />
          )}
        </div>
        <div className={`cat-grid ${showAllCategories ? "is-expanded" : ""}`} ref={catGridRef} style={!isMobileViewport && desktopCatCols ? { gridTemplateColumns: `repeat(${desktopCatCols}, minmax(0, 1fr))` } : undefined}>
          {displayCategories.map((cat) => (
            <Link className="cat-item" key={cat.label} href={`/category/${encodeURIComponent(cat.label)}`} prefetch={false}>
              <div className="cat-icon">
                <CategoryIcon label={cat.label} size="100%" />
              </div>
              <div className="cat-label">{cat.label}</div>
            </Link>
          ))}
        </div>

        {/* 프로모션 슬롯: 종목 다음, 수업 목록 이전. 광고 SDK와 독립적인 영역. */}
        <section className="promotion-slot" aria-label="프로모션">
        {validBanners.length > 0 ? (
          <div className="hero-wrap"
            onTouchStart={(e) => { touchStartX.current = e.touches[0].clientX; }}
            onTouchEnd={(e) => {
              const dx = e.changedTouches[0].clientX - touchStartX.current;
              if (Math.abs(dx) > 40) goBanner(dx < 0 ? 1 : -1);
            }}>
            <a className="hero" href={validBanners[bannerIdx]?.linkUrl || "/reservation"} style={{ display: "flex", textDecoration: "none" }}>
              <div className="eyebrow">추천</div>
              <h1>{validBanners[bannerIdx]?.title}</h1>
              {validBanners[bannerIdx]?.subtitle && <div className="chip">{validBanners[bannerIdx]?.subtitle}</div>}
              <div className="deco" aria-hidden="true" />
              {validBanners.length > 1 && <div className="banner-dots" aria-hidden="true">{validBanners.map((_, i) => <span key={i} className={`banner-dot ${i === bannerIdx ? "on" : ""}`} />)}</div>}
            </a>
            {validBanners.length > 1 && <div className="home-banner-controls">
              <button type="button" onClick={() => goBanner(-1)} aria-label="이전 추천">‹</button>
              <span aria-live="polite">{bannerIdx + 1} / {validBanners.length}</span>
              <button type="button" onClick={() => goBanner(1)} aria-label="다음 추천">›</button>
            </div>}
          </div>
        ) : (
          <Link className="hero" href="/search" style={{ display: "flex", textDecoration: "none" }} prefetch={false}>
            <div className="eyebrow">이번 주 추천</div>
            <h1>내 주변에서 시작하는<br />새로운 움직임</h1>
            <div className="chip">원하는 종목과 시간을 찾아보세요</div>
            <div className="deco" aria-hidden="true" />
          </Link>
        )}

        </section>

        {/* 전용 심사관에게만 표시. 센터 ID는 조회 결과를 사용하고, 실제 접근은 서버 RLS로 다시 제한한다. */}
        {isNicepayReviewer && centers.length > 0 && (
          <section aria-label="수강권 및 결제 확인 센터">
            <div className="home-class-head"><h2>수강권 및 결제 확인 센터</h2></div>
            <div style={{ padding: "0 20px 12px" }}>
              <Link href="/center-subscription" prefetch={false} style={{ color: "var(--accent)", fontSize: 13, fontWeight: 700 }}>
                센터 운영자용 월 구독 상품 확인 ›
              </Link>
            </div>
            <div className="home-class-list">
              {centers.map((c) => (
                <Link key={c.id} className="home-class-row" href={`/center/${c.id}`} prefetch={false}>
                  <div className="home-class-photo photo-fallback" aria-hidden="true">
                    <UiIcon name="calendar" size={26} />
                  </div>
                  <div className="home-class-copy">
                    <strong>{c.name}</strong>
                    <small>테스트 센터 · 수강권 및 결제 과정 확인</small>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* 비회원(로그인 안 한 상태)에게는 "곧 시작하는 클래스"/"내 수강권으로 예약
            가능"을 아예 숨긴다(2026-09-04, 사용자 결정) — 종목 둘러보기·센터 정보·내 주변
            센터 검색은 비회원도 그대로 이용 가능, 예약 관련 개인화 목록만 가입 유도. 로딩
            중(loggedIn === null)엔 깜빡임 방지를 위해 계속 보여주다가, 확실히 비로그인으로
            확인되면(loggedIn === false) 숨긴다. */}
        {loggedIn !== false && (
          <>
            <div className="home-class-head"><h2>{myUpcoming.length > 0 ? "내 수강권에 맞는 수업" : "곧 시작하는 클래스"}</h2><Link href="/reservation" prefetch={false}>전체보기 ›</Link></div>
            {visibleClasses.length === 0 ? (
              <div className="daylist-empty" style={{ padding: "12px 20px 30px" }}>
                {loading ? "불러오는 중..." : "예약 가능한 수업이 없어요"}
              </div>
            ) : (
              <div className="home-class-list">
                {visibleClasses.slice(0, 3).map((c) => {
                  const full = c.reserved >= c.capacity;
                  const center = centers.find((item) => item.id === c.centerId);
                  return (
                    <Link className="home-class-row" key={c.id} href={`/center/${c.centerId}`} prefetch={false}>
                      <div className="home-class-photo photo-fallback" aria-label={`${center?.name ?? c.centerName} 클래스 이미지`}><UiIcon name={CATEGORY_ICONS[center?.categories[0] ?? ""] ?? "calendar"} size={26} /></div>
                      <div className="home-class-copy">
                        <span>{c.startText}</span>
                        <strong>{c.title}</strong>
                        <small>{c.centerName}</small>
                        {/* UX 감사(C-3) — 이 화면만 "정원 8명 중 6명 남음"(잔여 기준)이라
                            센터 상세/예약 화면의 "예약 2/8"(예약자 기준)과 형식이 달라 같은
                            숫자를 매번 다시 해석해야 했다. 두 화면이 이미 쓰는 형식으로 통일. */}
                        <small>예약 {c.reserved}/{c.capacity}{full ? " · 대기" : ""}</small>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* 전자상거래법상 사업자정보는 로그인 없이도 항상 볼 수 있어야 한다. 값은 lib/businessInfo.ts 단일 출처 — 여기서 하드코딩하지 않는다.
            · 2026-09-04 — 당시 사용자 결정: 사업장 주소가 자택이라 홈 화면에 상시 노출하지 않고 /legal/business 에서만 확인하게 했다.
            · 2026-10-01 — 토스페이먼츠 심사 안내("홈페이지 하단에 상호명")에 맞춰 상호·대표자·사업자등록번호·통신판매업 신고번호·고객센터만 표시(주소/이메일 제외).
            · 2026-10-27 — NICEPAY 카드사 심사 사전 보완 요청("홈페이지 하단에 사업자등록증상 주소 표시")으로 사업장 소재지를 하단 사업자정보에 추가했다.
              ⚠ 이 주소는 자택 주소이므로 공개 배포는 사용자 승인 후에만 한다(미승인 상태에서는 push/배포 금지 — 이 변경은 로컬 커밋 상태). 주소 값 자체는 사업자등록증과 일치하는지 사용자 확인이 필요하다. */}
        <div className="home-footer">
          <div className="home-footer-links">
            <Link href="/products" prefetch={false}>판매 상품</Link>
            <Link href="/legal/terms" prefetch={false}>이용약관</Link>
            <Link href="/legal/privacy" prefetch={false}>개인정보처리방침</Link>
            <Link href="/legal/business" prefetch={false}>사업자 정보</Link>
            <Link href="/legal/refund" prefetch={false}>환불·취소 정책</Link>
            <Link href="/legal/notices/nicepay-20261030" prefetch={false}>NICEPAY 정책 변경 사전 안내</Link>
          </div>
          <div className="home-footer-biz">
            <div>{BUSINESS_INFO.companyName} · 대표 {BUSINESS_INFO.ceoName}</div>
            <div>사업자등록번호 {BUSINESS_INFO.businessRegNo}</div>
            <div>통신판매업 신고번호 {BUSINESS_INFO.mailOrderRegNo}</div>
            <BusinessAddressLine />
            <div>고객센터 {BUSINESS_INFO.customerServicePhone}</div>
          </div>
        </div>

      </div>

      {/* 하단 네비게이션 */}
    </div>
  );
}
