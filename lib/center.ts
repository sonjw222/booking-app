/*
  센터 상세 화면 데이터
  - 센터 기본 정보 (이름/주소/연락처/소개)
  - 그 센터의 앞으로 예약 가능한 수업 목록
  로그인 없이도 볼 수 있는 공개 조회
*/

import { nicepayDiscoveryScope } from "./nicepayReviewScope";
import { mergePassNamesForDisplay } from "./passNameDisplay";
import { supabase } from "./supabaseClient";
import { isFixedExpiryPassed, type PeriodSource } from "./servicePeriod";
import { sanitizeRichText } from "./security";
import { getMyAccountId } from "./authAccount";
import { computeSelectableSchedule, type ScheduleRule, type SelectableSchedule } from "./passes";
import type { CountTier } from "./selectableCount";

import { todayKstYmd } from "./membershipExpiry";
import { one, queryOf } from "./embed";
export type CenterDetail = {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  intro: string | null;
  photoUrl: string | null;
  sns: string | null;
  categories: string[];
  latitude: number | null;
  longitude: number | null;
  introBlocks: IntroBlock[];
  payMethods: string[] | null;
  reviewPoint: number;
};

// 센터 소개 블록 (블로그식: 글/사진 번갈아)
export type IntroTextStyle = "heading" | "body" | "small";
export type IntroAlign = "left" | "center" | "right";
export type IntroBlock =
  | {
      type: "text";
      value: string;              // 기존 저장분(평문). html 이 있으면 html 우선
      html?: string;              // 리치 텍스트 (부분 굵게/색상/기울임 등)
      align?: IntroAlign;         // 정렬
      style?: IntroTextStyle;     // 구버전 호환
      bold?: boolean;             // 구버전 호환
      fontSize?: number;          // 블록 기본 글자 크기
    }
  | { type: "image"; value: string };   // value = storage 경로

export type CenterClass = {
  id: string;
  title: string;
  startText: string;   // "8/3 (월) 19:30"
  reserved: number;
  capacity: number;
};

const KST_DT = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "numeric", day: "numeric", weekday: "short",
  hour: "2-digit", minute: "2-digit", hour12: false,
});

export async function fetchCenterDetail(centerId: string): Promise<CenterDetail | null> {
  const { data, error } = await supabase
    .from("centers")
    .select("id, name, address, phone, intro, intro_blocks, photo_url, sns, categories, latitude, longitude, pay_methods, review_point, status")
    .eq("id", centerId)
    .eq("status", "approved")
    .maybeSingle();
  if (error) throw new Error("센터 정보를 불러오지 못했어요: " + error.message);
  if (!data) return null;
  return {
    id: data.id, name: data.name,
    address: data.address, phone: data.phone, intro: data.intro,
    photoUrl: data.photo_url, sns: data.sns, categories: data.categories ?? [],
    latitude: data.latitude, longitude: data.longitude,
    // 읽기 시점 정화: 텍스트 블록 html 은 저장 경로(클라이언트)를 우회해 쓰였을 수 있다.
    introBlocks: Array.isArray(data.intro_blocks)
      ? (data.intro_blocks as IntroBlock[]).map((b) => (b && b.type === "text" && typeof b.html === "string" ? { ...b, html: sanitizeRichText(b.html) } : b))
      : [],
    payMethods: data.pay_methods ?? null,
    reviewPoint: data.review_point ?? 1000,
  };
}

export async function fetchCenterClasses(centerId: string): Promise<CenterClass[]> {
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from("classes")
    .select("id, title, start_time, capacity")
    .eq("center_id", centerId)
    .eq("status", "open")
    .gte("start_time", nowIso)
    .order("start_time", { ascending: true })
    .limit(60);
  if (error) throw new Error("수업을 불러오지 못했어요: " + error.message);

  let rows = data ?? [];

  // 같은 이름의 수업은 가장 빠른 1개만 (센터 소개에서 종류별로 한눈에)
  const seen = new Set<string>();
  rows = rows.filter((r) => {
    if (seen.has(r.title)) return false;
    seen.add(r.title);
    return true;
  }).slice(0, 20);

  const ids = rows.map((r) => r.id);
  const counts: Record<string, number> = {};
  if (ids.length > 0) {
    const { data: cnt } = await supabase
      .from("class_reservation_counts")
      .select("class_id, confirmed_count")
      .in("class_id", ids);
    for (const c of cnt ?? []) counts[c.class_id] = c.confirmed_count;
  }

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    startText: KST_DT.format(new Date(r.start_time)),
    reserved: counts[r.id] ?? 0,
    capacity: r.capacity,
  }));
}

// 매니저가 센터 소개글 수정
export async function updateCenterIntro(
  centerId: string,
  fields: { intro: string; address: string; phone: string; photoUrl: string | null; sns: string; categories: string[]; latitude: number | null; longitude: number | null; introBlocks: IntroBlock[]; payMethods: string[]; reviewPoint: number }
): Promise<void> {
  const { error } = await supabase
    .from("centers")
    .update({
      intro: fields.intro || null,
      address: fields.address || null,
      phone: fields.phone || null,
      photo_url: fields.photoUrl || null,
      sns: fields.sns || null,
      categories: fields.categories,
      latitude: fields.latitude,
      longitude: fields.longitude,
      intro_blocks: fields.introBlocks.map((b) =>
        b.type === "text" ? { ...b, html: sanitizeRichText(b.html ?? "") } : b
      ),
      pay_methods: fields.payMethods.length > 0 ? fields.payMethods : null,
      review_point: fields.reviewPoint,
    })
    .eq("id", centerId);
  if (error) throw new Error("저장에 실패했어요: " + error.message);
}

// 센터 사진 업로드 (avatars 버킷 재사용)
export async function uploadCenterPhoto(file: File): Promise<string> {
  const ext = file.name.split(".").pop() ?? "jpg";
  const path = `center-${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("avatars").upload(path, file, { upsert: false });
  if (error) throw new Error("사진 업로드에 실패했어요: " + error.message);
  return path;
}

export function centerPhotoUrl(path: string | null): string | null {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  const { data } = supabase.storage.from("avatars").getPublicUrl(path);
  return data?.publicUrl ?? null;
}

/* ============================================================
   센터 판매 상품 (회원 구매용) + 구매 신청
   ============================================================ */

export type CenterProduct = {
  id: string;
  name: string;
  price: number;
  kind: "pass" | "goods";
  totalCount: number | null;
  unlimited: boolean;
  validDays: number | null;
  description: string | null;
  sizes: string[] | null;
  autoBookDays: number[] | null;
  groupLabel: string | null;
  remaining: number | null; // 판매 수량 제한이 없으면 null(무제한), 있으면 남은 개수(0=매진)
  couponEligible: boolean;  // false면 결제 화면에서 쿠폰 선택 UI 자체를 숨긴다. add_product_coupon_eligibility.sql
  // 2026-10-01(Batch C) — 구매 시 요일/시간 선택형 수강권. lib/passes.ts의 Product와
  // 같은 의미, 회원용(CenterProduct) 타입에도 그대로 추가.
  weekdaySelectable: boolean;
  timeSelectable: boolean;
  // 2026-10-01 — 구매 횟수 선택형(회차별 가격표, add_selectable_count_pricing.sql). pass/goods 공통.
  // 선택형의 price는 호환 값(가격표 최저가)일 뿐 주문 금액이 아니다 — 금액은 항상 countPrices(서버는 주문 snapshot).
  countSelectable: boolean;
  countPrices: CountTier[];        // 로그인 경로에서만 채워진다(공개 RPC는 요약만)
  minCount: number | null;         // 가격표/공개 RPC에서 계산된 선택 가능 횟수 범위(표시용)
  maxCount: number | null;
  minTierPrice: number | null;     // "~원부터" 표시용 최저 회차 가격
  // 공개(비로그인) 목록에서 만든 모델이면 true — 요일/시간 선택·쿠폰 가능 여부 같은 구매용 설정이 "알 수 없음"(기본값)이다.
  // 이 모델로는 결제를 진행하면 안 된다(checkout이 막는다).
  publicFallback?: boolean;
  // 수강권 이용기간 원본(products.expiry_*). 회원용 목록(fetch_purchasable_products = select p.*)에서만 채워지고, 공개 목록은 기간 RPC 가 있을 때만 채워진다.
  // null/undefined 면 "알 수 없음" — 화면은 날짜를 만들어 내지 않고 공통 안내만 보인다(lib/servicePeriod.ts).
  periodSource?: PeriodSource | null;
};

const CENTER_PRODUCTS_SELECT_BASE = "id, name, price, product_kind, total_count, unlimited, description, sizes, auto_book_days, group_label, max_quantity, coupon_eligible";
const CENTER_PRODUCTS_SELECT_WEEKDAY = `${CENTER_PRODUCTS_SELECT_BASE}, weekday_selectable, time_selectable`;
// 구매 횟수 선택형 컬럼까지 포함(가장 먼저 시도, 컬럼이 없는 환경은 42703으로 순서대로 폴백)
const CENTER_PRODUCTS_SELECT_FULL = `${CENTER_PRODUCTS_SELECT_WEEKDAY}, purchase_count_selectable`;
// 이용기간 원본 컬럼 — fetch_purchasable_products() 가 select p.* 라 이미 반환하는 값이고 SQL 변경이 필요 없다. 컬럼이 없는 환경(42703)이면 아래 단계적 폴백이 이 컬럼을 뺀다.
const CENTER_PRODUCTS_SELECT_PERIOD = "expiry_mode, expiry_days, expiry_date, rolling_month_cutoff_day, rolling_month_allow_early_use";
const CENTER_PRODUCTS_SELECT_FULL_PERIOD = `${CENTER_PRODUCTS_SELECT_FULL}, ${CENTER_PRODUCTS_SELECT_PERIOD}`;

// 2026-10-01 — 토스페이먼츠 전자결제 심사 대응. 비로그인 사용자는 fetch_purchasable_products()를
// 호출할 권한이 없어(일부러 anon revoke — 회원 등급/지정 회원 전용 상품이 새지 않게) 센터
// 화면 전체가 "찾을 수 없어요"로 떨어졌다. 그래서 두 경로로 나눈다:
//   - 로그인 회원 → 기존 fetchMemberCenterProducts()(회원별 구매 가능 상품, 보안 정책 그대로)
//   - 비로그인    → fetch_public_storefront_products()(승인 센터의 활성·판매중·전체공개 상품만)
// 구매(checkout)는 여전히 로그인이 필요하다 — 여기서 공개되는 건 "조회"뿐이다.
export async function fetchCenterProducts(centerId: string): Promise<CenterProduct[]> {
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) return fetchPublicCenterProducts(centerId);
  try {
    return await fetchMemberCenterProducts(centerId);
  } catch (e) {
    // 세션 토큰이 만료돼 요청이 anon으로 처리되면 회원용 RPC는 권한 오류(42501)로 실패한다 —
    // 이때만 공개 목록으로 대체한다(그 외 오류는 그대로 던짐).
    if ((e as { code?: string } | null | undefined)?.code === "42501") return fetchPublicCenterProducts(centerId);
    throw e;
  }
}

// fetch_purchasable_products RPC(setof products) 응답 행 — 이 함수가 읽는 열만 선언한다(컬럼 폴백으로 select 문자열이 동적).
interface MemberProductRow {
  id: string; name: string; price: number; product_kind?: string | null;
  total_count: number | null; unlimited?: boolean | null; description?: string | null;
  sizes?: string[] | null; auto_book_days?: number[] | null; group_label?: string | null;
  max_quantity?: number | null; coupon_eligible?: boolean | null;
  weekday_selectable?: boolean | null; time_selectable?: boolean | null; purchase_count_selectable?: boolean | null;
}

// fetch_public_storefront_products RPC 응답 행(snake_case) — 이 파일이 읽는 열만 선언한다.
type PublicStorefrontRow = {
  id: string; center_id: string; center_name: string; name: string; price: number; product_kind?: string | null;
  description?: string | null; total_count?: number | null; unlimited?: boolean | null; unlimited_pass?: boolean | null; group_label?: string | null;
  remaining?: number | null; purchase_count_selectable?: boolean | null; min_purchase_count?: number | null; max_purchase_count?: number | null; min_tier_price?: number | null;
};

export type PublicStorefrontProduct = {
  id: string; centerId: string; centerName: string; name: string; price: number;
  kind: "pass" | "goods"; description: string | null; totalCount: number | null;
  unlimited: boolean; unlimitedPass: boolean; groupLabel: string | null;
  remaining: number | null; // null=수량 제한 없음, 0=매진
  countSelectable: boolean; minCount: number | null; maxCount: number | null; minTierPrice: number | null;
  periodSource?: PeriodSource | null;   // fetch_public_storefront_product_periods(검토용 SQL) 적용 시에만 채워진다
};

// products 행(회원용 RPC) → 이용기간 원본. expiry_mode 가 없으면 null(알 수 없음 — 날짜를 추측하지 않는다).
export function periodSourceFromRow(row: unknown): PeriodSource | null {
  const p = row as { expiry_mode?: PeriodSource["expiryMode"]; expiry_days?: number | null; expiry_date?: string | null; rolling_month_cutoff_day?: number | null; rolling_month_allow_early_use?: boolean | null } | null | undefined;
  if (!p || !p.expiry_mode) return null;
  return {
    expiryMode: p.expiry_mode, expiryDays: p.expiry_days ?? null, expiryDate: p.expiry_date ?? null,
    rollingMonthCutoffDay: p.rolling_month_cutoff_day ?? null, rollingMonthAllowEarlyUse: p.rolling_month_allow_early_use ?? null,
  };
}

// 공개 상품 이용기간(검토용 add_public_storefront_product_periods_20261027.sql — 추가 전용 RPC). 함수가 아직 없거나 실패하면 조용히 빈 맵 → 화면은 공통 안내만 보인다.
async function fetchPublicProductPeriods(centerId?: string | null): Promise<Map<string, PeriodSource>> {
  const map = new Map<string, PeriodSource>();
  try {
    const { data, error } = await supabase.rpc("fetch_public_storefront_product_periods", centerId ? { p_center_id: centerId } : {});
    if (error) return map;
    for (const r of (data ?? []) as Array<{ product_id?: string }>) {
      const src = periodSourceFromRow(r); if (src && r.product_id) map.set(r.product_id, src);
    }
  } catch { /* 기간 안내는 보조 정보 — 실패해도 상품 목록은 그대로 */ }
  return map;
}

// 비로그인 포함 누구나 호출 가능한 공개 판매상품(add_public_storefront_products.sql).
// centerId를 생략하면 승인된 모든 센터의 공개 상품(/products 페이지용).
export async function fetchPublicStorefrontProducts(centerId?: string | null): Promise<PublicStorefrontProduct[]> {
  const { data, error } = await supabase.rpc(
    "fetch_public_storefront_products",
    centerId ? { p_center_id: centerId } : {}
  );
  if (error) throw new Error("상품을 불러오지 못했어요: " + error.message);
  const periods = await fetchPublicProductPeriods(centerId);
  // NICEPAY 심사관: 허용된 실제 센터가 있으면 전체 상품 목록(/products)도 그 센터 상품만 보인다(별도 심사 센터의 테스트 상품은 탐색과 같은 기준으로 제외). 센터 지정 조회·일반 회원은 영향 없음.
  const reviewScope = centerId ? null : await nicepayDiscoveryScope().catch(() => null);
  const allowed = reviewScope && reviewScope.extraCenterIds.length > 0 ? new Set(reviewScope.extraCenterIds) : null;
  return ((data ?? []) as PublicStorefrontRow[]).filter((p) => !allowed || allowed.has(p.center_id)).map((p) => ({
    periodSource: periods.get(p.id) ?? null,
    id: p.id, centerId: p.center_id, centerName: p.center_name, name: p.name, price: p.price,
    kind: p.product_kind === "goods" ? "goods" : "pass",
    description: p.description ?? null, totalCount: p.total_count ?? null,
    unlimited: p.unlimited ?? false, unlimitedPass: p.unlimited_pass ?? false,
    groupLabel: p.group_label ?? null, remaining: p.remaining ?? null,
    countSelectable: p.purchase_count_selectable ?? false,
    minCount: p.min_purchase_count ?? null, maxCount: p.max_purchase_count ?? null,
    minTierPrice: p.min_tier_price ?? null,
  }));
}

// 센터별로 묶는다(서버가 센터명 순으로 정렬해서 주므로 등장 순서를 그대로 유지). 상품이 있는
// 센터만 그룹이 생기므로 빈 그룹은 구조적으로 만들어지지 않는다(/products 페이지용).
export function groupPublicProductsByCenter(products: PublicStorefrontProduct[]) {
  const groups: { centerId: string; centerName: string; items: PublicStorefrontProduct[] }[] = [];
  for (const p of products) {
    let g = groups.find((x) => x.centerId === p.centerId);
    if (!g) { g = { centerId: p.centerId, centerName: p.centerName, items: [] }; groups.push(g); }
    g.items.push(p);
  }
  return groups;
}

// 센터 화면이 쓰는 CenterProduct 형태로 변환. 사이즈/자동예약/요일 선택/쿠폰 가능 여부처럼
// 공개 RPC가 일부러 반환하지 않는 항목은 안전한 기본값 — 어차피 구매는 로그인 후
// 회원용 경로(sizes 등 전체 필드)로 진행된다.
async function fetchPublicCenterProducts(centerId: string): Promise<CenterProduct[]> {
  // 서버(fetch_public_storefront_products)가 고정 만료일이 지난 상품을 이미 뺀다 — SQL 미적용·오래된 응답 대비 방어선(같은 규칙).
  const rows = (await fetchPublicStorefrontProducts(centerId)).filter((p) => !isFixedExpiryPassed(p.periodSource));
  return rows.map((p) => ({
    id: p.id, name: p.name, price: p.price, kind: p.kind,
    totalCount: p.totalCount, unlimited: p.unlimited,
    validDays: null, description: p.description, sizes: null, autoBookDays: null,
    groupLabel: p.groupLabel, remaining: p.remaining, couponEligible: true,
    weekdaySelectable: false, timeSelectable: false,
    countSelectable: p.countSelectable, countPrices: [], minCount: p.minCount, maxCount: p.maxCount,
    minTierPrice: p.minTierPrice, publicFallback: true, periodSource: p.periodSource ?? null,
  }));
}

// 구매(checkout)용 — 공개 목록으로 대체하지 않는다. 세션이 없거나 만료돼 회원용 목록을 못 받으면 오류로 둔다
// (공개 모델은 weekdaySelectable=false라 요일 선택형 수강권이 선택 없이 팔릴 수 있다).
export async function fetchCenterProductsForPurchase(centerId: string): Promise<CenterProduct[]> {
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) return fetchPublicCenterProducts(centerId);   // 표시용(결제 시점에 publicFallback으로 막힘)
  return fetchMemberCenterProducts(centerId);
}

async function fetchMemberCenterProducts(centerId: string): Promise<CenterProduct[]> {
  // MWHABIT Membership Visibility Batch(2026-09-18) — 원래는 이 센터의 is_active+
  // is_on_sale 상품을 전부(공개범위 무관) 가져왔다. fetch_purchasable_products()
  // RPC(SECURITY DEFINER, add_membership_visibility_and_coupons.sql)가 로그인한
  // 회원(my_profile_ids())이 실제로 구매 가능한 상품만 서버에서 걸러서 돌려준다 —
  // "UI에서만 숨기는 방식으로 끝내지 말 것" 원칙에 따라 이 목록 자체가 서버 계산
  // 결과이지, 클라이언트가 전체를 받아서 감추는 게 아니다. 정렬(product_kind asc,
  // price asc)도 RPC 안에서 그대로 유지한다.
  // fetch_purchasable_products()는 "select p.* from products p ..."라 add_weekday_
  // time_fixed_memberships.sql이 만드는 두 새 컬럼도 RPC 자체는 자동으로 포함한다 —
  // 이 select() 프로젝션 문자열만 바뀌면 된다. 컬럼이 아직 없는 환경(42703)에서도
  // 구매 화면 전체가 깨지지 않도록 방어(lib/rooms.ts, lib/passes.ts와 동일 패턴).
  const withPeriod = await supabase
    .rpc("fetch_purchasable_products", { p_center_id: centerId })
    .select(CENTER_PRODUCTS_SELECT_FULL_PERIOD);
  const first = withPeriod.error?.code === "42703"
    ? await supabase.rpc("fetch_purchasable_products", { p_center_id: centerId }).select(CENTER_PRODUCTS_SELECT_FULL)
    : withPeriod;
  let data = queryOf<MemberProductRow>(first).data;
  let error = first.error;
  if (error?.code === "42703") {
    const second = await supabase
      .rpc("fetch_purchasable_products", { p_center_id: centerId })
      .select(CENTER_PRODUCTS_SELECT_WEEKDAY);
    data = queryOf<MemberProductRow>(second).data;
    error = second.error;
    if (error?.code === "42703") {
      const fallback = await supabase
        .rpc("fetch_purchasable_products", { p_center_id: centerId })
        .select(CENTER_PRODUCTS_SELECT_BASE);
      data = queryOf<MemberProductRow>(fallback).data;
      error = fallback.error;
    }
  }
  if (error) throw Object.assign(new Error("상품을 불러오지 못했어요: " + error.message), { code: error.code });
  // Postgres 함수가 setof products를 반환하는 RPC라 supabase-js의 기본 타입 추론이
  // "단일 행 | 배열" 유니온으로 잡는다(.single() 없이도) — 실제로는 여러 행이 올 수
  // 있으므로 배열로 명시한다.
  const rows = data ?? [];

  const limitedIds = rows.filter((p) => p.max_quantity != null).map((p) => p.id);
  const soldByProduct: Record<string, number> = {};
  if (limitedIds.length > 0) {
    const { data: counts, error: countErr } = await supabase
      .from("product_sale_counts")
      .select("product_id, sold_count")
      .in("product_id", limitedIds);
    if (countErr) throw new Error("판매 개수를 불러오지 못했어요: " + countErr.message);
    for (const c of counts ?? []) soldByProduct[c.product_id] = c.sold_count;
  }

  // 회차별 가격표(product_count_prices) — 선택형 상품 id들만 한 번에 조회. 테이블이 없거나 조회가 실패하면
  // 빈 가격표로 취급하고, 가격표가 없는 선택형 상품은 구매 불가이므로 아래에서 목록에서 제외한다
  // (1회분 가격으로 잘못 팔리는 일이 없게).
  const selectableIds = rows.filter((p) => p.purchase_count_selectable).map((p) => p.id);
  const tiersByProduct: Record<string, CountTier[]> = {};
  if (selectableIds.length > 0) {
    const { data: tierRows, error: tierErr } = await supabase
      .from("product_count_prices")
      .select("product_id, count, price")
      .in("product_id", selectableIds);
    if (!tierErr) {
      for (const t of tierRows ?? []) (tiersByProduct[t.product_id] ??= []).push({ count: t.count, price: t.price });
    }
    for (const id of Object.keys(tiersByProduct)) tiersByProduct[id].sort((a, b) => a.count - b.count);
  }

  return rows
    .filter((p: any) => !p.purchase_count_selectable || (tiersByProduct[p.id]?.length ?? 0) > 0)
    .filter((p) => !isFixedExpiryPassed(periodSourceFromRow(p)))   // 고정 만료일이 지난 상품은 구매 목록에서 제외(서버 fetch_purchasable_products 와 같은 규칙, 방어선)
    .map((p) => {
      const tiers = tiersByProduct[p.id] ?? [];
      return {
        id: p.id, name: p.name, price: p.price,
        kind: p.product_kind === "goods" ? "goods" : "pass",
        totalCount: p.total_count, unlimited: p.unlimited ?? false,
        validDays: null,
        periodSource: periodSourceFromRow(p),
        description: p.description ?? null,
        sizes: p.sizes ?? null,
        autoBookDays: p.auto_book_days ?? null,
        groupLabel: p.group_label ?? null,
        remaining: p.max_quantity != null ? Math.max(0, p.max_quantity - (soldByProduct[p.id] ?? 0)) : null,
        couponEligible: p.coupon_eligible ?? true,
        weekdaySelectable: p.weekday_selectable ?? false,
        timeSelectable: p.time_selectable ?? false,
        countSelectable: p.purchase_count_selectable ?? false,
        countPrices: tiers,
        minCount: tiers.length ? tiers[0].count : null,
        maxCount: tiers.length ? tiers[tiers.length - 1].count : null,
        minTierPrice: tiers.length ? Math.min(...tiers.map((t) => t.price)) : null,
      } as CenterProduct;
    });
}

// 2026-10-01(Batch C, C-5) — weekdaySelectable 상품의 구매 시 요일/시간 선택 후보.
// lib/passes.ts의 매니저용 fetchRules/computeSelectableSchedule과 같은 테이블
// (membership_schedule_rules)을 재사용한다 — 새 스케줄 데이터를 만들지 않음. RLS
// "예약조건 조회"가 로그인한 사용자 전체에게 select를 허용해서(관리자 권한 불필요)
// 회원 화면에서도 매니저 전용 함수를 거치지 않고 바로 조회할 수 있다.
export async function fetchPurchaseScheduleOptions(productId: string): Promise<SelectableSchedule> {
  const { data, error } = await supabase
    .from("membership_schedule_rules")
    .select("day_of_week, start_time")
    .eq("product_id", productId);
  if (error) throw new Error("선택 가능한 요일/시간을 불러오지 못했어요: " + error.message);
  const rules: ScheduleRule[] = (data ?? []).map((r) => ({
    id: "", dayOfWeek: r.day_of_week, startTime: r.start_time ? String(r.start_time).slice(0, 5) : null, classTitle: null,
  }));
  return computeSelectableSchedule(rules);
}

// 회원이 특정 센터에 유효한 수강권을 갖고 있는지 (예약 가능 여부 판단)
export async function hasActivePassAtCenter(centerId: string): Promise<boolean> {
  const accountId = await getMyAccountId();
  if (!accountId) return false;
  const { data: profs } = await supabase.from("profiles").select("id").eq("account_id", accountId).is("deleted_at", null);
  const ids = (profs ?? []).map((p) => p.id);
  if (ids.length === 0) return false;

  const { data } = await supabase
    .from("memberships")
    .select("id, remaining_count, expires_at, status, products(product_kind)")
    .in("profile_id", ids)
    .eq("center_id", centerId)
    .eq("status", "active");
  const today = todayKstYmd();
  return (data ?? []).some((m) =>
    one<{ product_kind: string }>(m.products)?.product_kind !== "goods" &&
    (m.remaining_count == null || m.remaining_count > 0) &&
    (!m.expires_at || m.expires_at >= today)
  );
}

// 구매 신청 (온라인 결제 전이므로, 매니저가 확인할 신청으로 기록)
export async function requestPurchase(centerId: string, productId: string, productName: string): Promise<void> {
  const accountId = await getMyAccountId();
  if (!accountId) throw new Error("로그인이 필요해요");
  const { data: profs } = await supabase
    .from("profiles").select("id, is_primary, created_at")
    .eq("account_id", accountId)
    .is("deleted_at", null)
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(1);
  const prof = profs?.[0];
  if (!prof) throw new Error("프로필을 찾을 수 없어요. 프로필 관리에서 프로필을 만들어주세요.");

  const { error } = await supabase.from("purchase_requests").insert({
    center_id: centerId, profile_id: prof.id, product_id: productId, product_name: productName,
  });
  if (error) throw new Error("구매 신청에 실패했어요: " + error.message);
}

/* ============================================================
   수업별 이용 가능 수강권 (센터 상세에서 표시)
   - 특정 수업을 어떤 수강권으로 들을 수 있는지
   - class_allowed_products 로 지정된 게 있으면 그 수강권들,
     없으면 "모든 수강권" 으로 간주
   ============================================================ */

/** 수업 목록에서 보여줄 수강권 정보 — class_id 기준. 읽을 수 없는 경우를 "모든 수강권 가능"으로 말하지 않는다. */
export type ClassPassInfo =
  | { kind: "all" }
  | { kind: "list"; names: string[] }
  | { kind: "unknown" };

export async function fetchClassAllowedPasses(centerId: string): Promise<Record<string, ClassPassInfo>> {
  const { data: classes, error: classErr } = await supabase
    .from("classes").select("id, pass_selection_mode").eq("center_id", centerId);
  if (classErr) throw new Error("수업 정보를 불러오지 못했어요: " + classErr.message);
  const selectedIds: string[] = [];
  const out: Record<string, ClassPassInfo> = {};
  for (const c of classes ?? []) {
    const row = c as { id: string; pass_selection_mode: string | null };
    if (row.pass_selection_mode === "selected") { selectedIds.push(row.id); out[row.id] = { kind: "unknown" }; }
    else out[row.id] = { kind: "all" };
  }
  if (selectedIds.length === 0) return out;

  // 비로그인은 RLS 가 행을 숨기므로 빈 결과를 "없음"으로 단정하지 않는다(unknown 유지).
  const { data: links, error } = await supabase
    .from("class_allowed_products")
    .select("class_id, products(name)")
    .in("class_id", selectedIds);
  if (error) throw new Error("수강권 정보를 불러오지 못했어요: " + error.message);

  const byClass: Record<string, string[]> = {};
  for (const l of links ?? []) {
    const link = l as unknown as { class_id: string; products: { name: string | null } | { name: string | null }[] | null };
    const classId = link.class_id;
    const pname = (Array.isArray(link.products) ? link.products[0] : link.products)?.name;
    if (!classId || !pname) continue;
    (byClass[classId] ??= []).push(pname);
  }
  for (const id of Object.keys(byClass)) out[id] = { kind: "list", names: mergePassNamesForDisplay(byClass[id]) };
  return out;
}

// PERF-003 — 센터 상세가 독립 요청을 미리 동시에 시작해 두고 기존 순서대로 결과만 기다릴 때 쓰는
// 헬퍼. 거부를 값으로 바꿔 두면 먼저 끝난 요청의 실패가 "처리 안 된 거부"로 남지 않고,
// 필수 요청은 unwrap()으로 원래처럼 throw, 선택 요청은 ok 여부만 보고 무시할 수 있다.
export type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown };
export function settle<T>(p: Promise<T>): Promise<Settled<T>> {
  return p.then((value) => ({ ok: true as const, value }), (error: unknown) => ({ ok: false as const, error }));
}
export function unwrap<T>(r: Settled<T>): T {
  if (r.ok) return r.value;
  throw r.error;
}
