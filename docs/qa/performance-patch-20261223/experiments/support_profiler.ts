/* Phase 2A(React Profiler) 전용 하네스 — 기존 support.ts 를 수정하지 않고 위에 얹는다.
   모든 응답은 mock(고정 지연)이다. 실제 Supabase/운영 서버에 접속하지 않는다. 숫자는 mock 환경의 값이며 실서버 지연은 NOT MEASURED. */
import type { Page, Route } from "@playwright/test";
import { MOCK_API_DELAY_MS } from "./support";

/** React DevTools 전역 훅의 최소 구현. onCommitFiberRoot 에서 커밋 횟수와 root fiber actualDuration(프로파일링 빌드에서만 의미)을 기록한다.
    일반 production react-dom 은 actualDuration 을 갱신하지 않으므로(-1/0) 일반 빌드에서는 커밋 "횟수"만 유효하다. */
export const PROFILER_HOOK_SCRIPT = `(() => {
  const w = window;
  const P = (w.__prof = { commits: [], long: [], reqMarks: [] });
  const hook = {
    supportsFiber: true, isDisabled: false, renderers: new Map(), supportsFlight: true,
    inject(r) { const id = hook.renderers.size + 1; hook.renderers.set(id, r); return id; },
    onCommitFiberRoot(id, root) {
      const cur = root && root.current;
      P.commits.push({ t: performance.now(), d: cur && typeof cur.actualDuration === 'number' ? cur.actualDuration : -1 });
    },
    onPostCommitFiberRoot() {}, onCommitFiberUnmount() {}, onScheduleFiberRoot() {}, checkDCE() {},
  };
  Object.defineProperty(w, '__REACT_DEVTOOLS_GLOBAL_HOOK__', { value: hook, configurable: true, writable: true });
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) P.long.push({ t: e.startTime, d: e.duration }); }).observe({ type: 'longtask', buffered: true }); } catch {}
})();`;

const json = (route: Route, body: unknown, extra: Record<string, string> = {}, status = 200) =>
  route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-expose-headers": "*", ...extra }, body: JSON.stringify(body) });
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export const KST_TODAY = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());   // YYYY-MM-DD (KST)
/** KST 오늘 hour:min 의 ISO */
const kstIso = (dayOffset: number, h: number, m: number) => new Date(new Date(`${KST_TODAY}T00:00:00+09:00`).getTime() + dayOffset * 86400_000 + (h * 60 + m) * 60_000).toISOString();

/** n 개의 수업을 KST 오늘 06:00~23:00 에 걸쳐 만든다(같은 시각에도 겹치게 — 한 날의 "수업 목록" 렌더 비용을 보는 목적). */
export function makeClasses(n: number, centerId = "c-near") {
  return Array.from({ length: n }, (_, i) => {
    const slot = i % 34, h = 6 + Math.floor(slot / 2), m = (slot % 2) * 30;
    const start = kstIso(0, h, m), end = kstIso(0, h, m + 50);
    return {
      id: `scale-cls-${i}`, center_id: centerId, title: `스케일 수업 ${String(i).padStart(4, "0")}`, description: null, class_format: i % 7 === 0 ? "private" : "group", place: null,
      start_time: start, end_time: end, capacity: 10, status: "open", booking_deadline_min: 60, cancel_deadline_min: 60, pass_selection_mode: "all", recurring_group_id: null,
      allow_goods: false, allow_cancel: true, room_id: null, rooms: null,
      centers: { id: centerId, name: "하늘 요가 스튜디오", categories: ["요가"], status: "approved" },
    };
  });
}

export function makeMembers(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `cm-${i}`, profile_id: `prof-${i}`, grade_id: null, registered_at: new Date(Date.now() - i * 3600_000).toISOString(), last_attended_at: i % 3 === 0 ? new Date(Date.now() - i * 7200_000).toISOString() : null,
    app_linked: i % 2 === 0, memo: i % 5 === 0 ? "메모 있음" : null, status: i % 11 === 0 ? "dormant" : "active",
    profiles: { name: `회원${String(i).padStart(4, "0")}`, account_id: i % 2 === 0 ? `a-${i}` : null, accounts: { address: i % 4 === 0 ? "서울 중구 세종대로 110" : null } },
    member_grades: null,
  }));
}

export type ScaleOpts = { n: number };

/** 규모 fixture + 관리자/예약 화면이 "정상 데이터"를 그리도록 하는 응답을 덧씌운다. setup() 이후에 호출해야 먼저 실행된다(나중 등록 우선).
    고정 지연은 여기서도 동일하게 적용한다. 처리하지 않는 요청은 route.fallback() 으로 기존 mock 에 넘긴다. */
export async function installScale(page: Page, { n }: ScaleOpts) {
  const classes = makeClasses(n);
  const members = makeMembers(n);
  const classById = new Map(classes.map((c) => [c.id, c]));
  const unhandled = new Set<string>();
  await page.route("**/*.supabase.co/rest/v1/**", async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fallback();
    const url = new URL(req.url());
    const rel = url.pathname.replace(/^\/rest\/v1\//, "");
    const t = rel.split("/")[0];
    const q = url.searchParams;
    const h = req.headers();
    const wantsObject = (h["accept"] ?? "").includes("vnd.pgrst.object");
    const wantCount = (h["prefer"] ?? "").includes("count=exact");
    const delay = MOCK_API_DELAY_MS;
    const page_ = <T,>(all: T[]) => {   // postgrest-js 는 range() 를 offset/limit 쿼리로 보내거나 Range 헤더로 보낸다 — 둘 다 해석
      let off = Number(q.get("offset") ?? 0), lim = q.get("limit") != null ? Number(q.get("limit")) : Infinity;
      const rg = h["range"]; if (rg && /^\d+-\d+$/.test(rg)) { const [a, b] = rg.split("-").map(Number); off = a; lim = b - a + 1; }
      const slice = all.slice(off, off + lim);
      const end = Math.max(off + slice.length - 1, off);
      return { slice, headers: { "content-range": slice.length ? `${off}-${end}/${wantCount ? all.length : "*"}` : `*/${wantCount ? all.length : "*"}` } };
    };
    const inList = (key: string): string[] | null => { const v = q.get(key); return v?.startsWith("in.(") ? v.slice(4, -1).split(",").map((s) => s.replace(/^"|"$/g, "")) : null; };

    if (t === "classes") {
      const idEq = q.get("id")?.replace("eq.", "");
      if (idEq) return route.fallback();
      const centerIn = inList("center_id"); const centerEq = q.get("center_id")?.startsWith("eq.") ? q.get("center_id")!.slice(3) : undefined;
      if (q.get("title")) return route.fallback();
      if (!centerIn && !centerEq) return route.fallback();
      if (centerEq && centerEq !== "c-near") return route.fallback();
      if (!q.get("start_time") && !q.getAll("start_time").length && centerEq) {
        // 센터 상세 등 기간 조건 없는 조회는 기존 mock(5건)을 유지한다.
        return route.fallback();
      }
      if (process.env.PERF_TRACE) console.log("CLASSES", url.search.slice(0, 300));
      const bounds = q.getAll("start_time");
      const gte = bounds.find((b) => b.startsWith("gte."))?.slice(4), lt = bounds.find((b) => b.startsWith("lt."))?.slice(3), lte = bounds.find((b) => b.startsWith("lte."))?.slice(4);
      const ok = (iso: string) => (!gte || iso >= new Date(gte).toISOString()) && (!lt || iso < new Date(lt).toISOString()) && (!lte || iso <= new Date(lte).toISOString());
      const rows = classes.filter((c) => ok(c.start_time)).sort((a, b) => a.start_time.localeCompare(b.start_time));
      const { slice, headers } = page_(rows);
      await sleep(delay);
      return json(route, slice, headers);
    }
    if (t === "class_reservation_counts") {
      const ids = inList("class_id"); if (!ids || !ids.some((id) => classById.has(id))) return route.fallback();
      await sleep(delay);
      return json(route, ids.map((id) => ({ class_id: id, confirmed_count: Number(id.split("-").pop()) % 10, waitlisted_count: 0 })));
    }
    if (t === "center_members") {
      if (req.method() === "HEAD") return route.fallback();
      const { slice, headers } = page_(members);
      await sleep(delay);
      return json(route, slice, headers);
    }
    if (t === "member_grades") { await sleep(delay); return json(route, []); }
    if (t === "memberships") {
      const profs = inList("profile_id");
      if (profs && profs.some((p) => p.startsWith("prof-"))) {
        const rows = profs.filter((p) => p.startsWith("prof-")).map((p, i) => ({ id: `ms-${p}`, profile_id: p, product_name: "하타 10회권", remaining_count: i % 4 === 0 ? 0 : 7, expires_at: "2099-01-01", pass_type: "count", status: "active" }));
        const { slice, headers } = page_(rows);
        await sleep(delay);
        return json(route, slice, headers);
      }
      return route.fallback();
    }
    if (t === "cart_items") {
      if (req.method() !== "GET") return route.fallback();
      await sleep(delay);
      return json(route, [1, 2, 3].map((i) => ({ id: `ci-${i}`, center_id: "c-near", product_id: `prod-${i}`, product_name: `하타 ${i * 5}회권`, price: 50000 * i, selected_size: null, selected_count: null, products: { sizes: null, purchase_count_selectable: false } })));
    }
    if (t === "rpc") {
      const fn = rel.split("/")[1];
      if (fn === "fetch_member_phones_safe") { await sleep(delay); return json(route, (req.postDataJSON() as { p_profile_ids?: string[] } | null)?.p_profile_ids?.map((p) => ({ profile_id: p, account_phone: "010-0000-0000" })) ?? []); }
      if (fn === "class_trainer_names") {
        const ids = (req.postDataJSON() as { p_class_ids?: string[] } | null)?.p_class_ids ?? [];
        if (!ids.some((id) => classById.has(id))) return route.fallback();
        await sleep(delay); return json(route, ids.slice(0, 200).map((id) => ({ class_id: id, name: "김하늘", sort_order: 1 })));
      }
      if (fn === "usable_memberships_for_classes") {   // 기존 mock 은 offset/limit 을 무시해 1000행 응답이 끝나지 않는다(1000건 fixture 에서 100회 반복되는 mock 아티팩트) → 페이지네이션을 지킨다
        const body = req.postDataJSON() as { p_class_ids?: string[] } | null;
        const rows = (body?.p_class_ids ?? []).map((id) => ({ class_id: id, membership_id: "m1", product_name: "하타 10회권", remaining_count: 5, expires_at: "2099-01-01", owner_profile: "회원A", is_mine: true, issued_at: null }));
        const { slice, headers } = page_(rows); await sleep(delay); return json(route, slice, headers);
      }
      if (fn === "fetch_purchasable_products") {
        const prods = Array.from({ length: 12 }, (_, i) => ({ id: `prod-${i + 1}`, center_id: "c-near", name: `하타 ${i + 1}회 수강권`, price: 40000 + i * 10000, product_kind: i % 5 === 4 ? "goods" : "pass", total_count: (i + 1) * 4, unlimited: false, description: i % 2 === 0 ? "수강권 설명입니다.\n이용 안내를 확인하세요." : null, sizes: null, auto_book_days: null, group_label: i % 3 === 0 ? "정규반" : null, max_quantity: null, coupon_eligible: false, weekday_selectable: false, time_selectable: false, purchase_count_selectable: false, is_active: true, is_on_sale: true }));
        await sleep(delay); return json(route, prods);
      }
      if (fn === "manager_dashboard_summary") {
        await sleep(delay);
        return json(route, { todayRevenue: 1250000, monthRevenue: 18700000, periodRevenue: 18700000, periodPaymentCount: 142, periodMembershipRevenue: 15200000, periodGoodsRevenue: 3500000, unpaidTotal: 90000, byMethod: { card: 9000000, cash: 4000000, transfer: 5200000, point: 500000 }, daily: Array.from({ length: 30 }, (_, i) => ({ date: `${KST_TODAY.slice(0, 8)}${String(i + 1).padStart(2, "0")}`, revenue: 400000 + (i % 7) * 60000 })) });
      }
    }
    if (process.env.PERF_TRACE) console.log("REQ", req.method(), rel.slice(0, 150), "->fallback");
    unhandled.add(`${req.method()} ${t}${t === "rpc" ? "/" + rel.split("/")[1] : ""}`);
    return route.fallback();
  });
  return { unhandled, classes, members };
}

export const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };
export const range = (a: number[]) => (a.length ? `${Math.min(...a)}-${Math.max(...a)}` : "");
