/*
  예약조건 QA fixture 생성/정리(Production QA 센터 전용). 전부 "[QA <runId>] …" 이름이고 UUID를 추적해 그 목록으로만 정리한다.
  - 센터 단위 광범위 delete 금지: 정리는 이번 실행이 만든 수업/상품 id로 "그것을 참조하는 행"을 모아서 지운다.
  - 비밀값/개인정보는 다루지 않는다. 계정은 기존 QA 계정(TEST_USER_A/B, TEST_MANAGER_A)을 재사용하고 계정 자체는 지우지 않는다.
*/
import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanupFixtures, FixtureTracker, qaName } from "../runContext";
import type { QaFixtureState } from "./center";
import {
  addDaysYmd, kstIso, kstTodayYmd, nextYmdForDow, type ClassFacts, type ClassSpec, type ProductSpec, type RuleSpec,
} from "./ruleMatrix";

export const SECONDARY_CENTER_NAME = "[QA] MWHABIT 자동테스트 보조(예약조건 교차센터)";

export type ClassRef = { id: string; title: string; facts: ClassFacts; startIso: string; centerId: string };
export type ProductRef = { id: string; name: string; centerId: string };

export type World = {
  runId: string;
  startedAt: string;
  tracker: FixtureTracker;
  state: QaFixtureState;
  secondaryCenterId: string;
  bAccountId: string;
  bProfileId: string;
  classes: Record<string, ClassRef>;
  products: Record<string, ProductRef>;
  memberships: Record<string, string>;     // 키 → membership id (A 소유)
  extra: { ruleProductIds: string[]; priceProductIds: string[]; centerMemberIds: string[]; capClassIds: string[]; waitlistSettingTouched: boolean };
};

export function newWorld(runId: string, state: QaFixtureState, bAccountId: string, bProfileId: string): World {
  return {
    runId, startedAt: new Date(Date.now() - 5000).toISOString(), tracker: new FixtureTracker(runId), state,
    secondaryCenterId: "", bAccountId, bProfileId, classes: {}, products: {}, memberships: {},
    extra: { ruleProductIds: [], priceProductIds: [], centerMemberIds: [], capClassIds: [], waitlistSettingTouched: false },
  };
}

const fail = (what: string, e: { message: string; code?: string } | null | undefined): never => { throw new Error(`${what} 실패: ${e?.message ?? "unknown"}${e?.code ? ` (${e.code})` : ""}`); };

export const titleOf = (w: World, name: string) => qaName(w.runId, name);

// ---- 센터
export async function ensureSecondaryCenter(admin: SupabaseClient): Promise<string> {
  const found = await admin.from("centers").select("id, is_internal, status").eq("name", SECONDARY_CENTER_NAME).order("created_at", { ascending: true });
  if (found.error) fail("보조 센터 조회", found.error);
  let id: string;
  if (found.data && found.data.length > 0) id = found.data[0].id as string;
  else {
    const ins = await admin.from("centers").insert({ name: SECONDARY_CENTER_NAME, status: "approved", is_internal: true }).select("id").single();
    if (ins.error || !ins.data) return fail("보조 센터 생성", ins.error);
    id = ins.data.id as string;
  }
  const upd = await admin.from("centers").update({ status: "approved", is_internal: true }).eq("id", id);
  if (upd.error) fail("보조 센터 상태 설정", upd.error);
  await admin.from("center_settings").upsert({ center_id: id, daily_book_limit_enabled: false, daily_book_limit: null }, { onConflict: "center_id" });
  return id;
}

export async function ensureCenterMember(admin: SupabaseClient, w: World, centerId: string, profileId: string): Promise<void> {
  const f = await admin.from("center_members").select("id").eq("center_id", centerId).eq("profile_id", profileId).limit(1).maybeSingle();
  if (f.error) fail("center_members 조회", f.error);
  if (f.data) return;   // 이미 있던 관계는 건드리지 않는다(정리 대상 아님)
  const ins = await admin.from("center_members").insert({ center_id: centerId, profile_id: profileId, status: "active" }).select("id").single();
  if (ins.error || !ins.data) return fail("center_members 생성", ins.error);
  w.extra.centerMemberIds.push(ins.data.id as string);
}

// ---- 수업
export type ClassOpts = { centerId?: string; capacity?: number; mode?: "all" | "selected"; minDaysAhead?: number; dateYmd?: string; durationMin?: number; titleName?: string };
export async function createClass(admin: SupabaseClient, w: World, key: string, spec: Pick<ClassSpec, "dow" | "time" | "name" | "weeksAhead">, o: ClassOpts = {}): Promise<ClassRef> {
  const centerId = o.centerId ?? w.state.centerId;
  const ymd = o.dateYmd ?? addDaysYmd(nextYmdForDow(spec.dow, o.minDaysAhead ?? 2), 7 * (spec.weeksAhead ?? 0));
  const start = new Date(kstIso(ymd, spec.time));
  const end = new Date(start.getTime() + (o.durationMin ?? 60) * 60_000);
  const title = titleOf(w, o.titleName ?? spec.name);
  const ins = await admin.from("classes").insert({
    center_id: centerId, title, start_time: start.toISOString(), end_time: end.toISOString(), capacity: o.capacity ?? 8,
    class_format: "group", allow_goods: false, status: "open", pass_selection_mode: o.mode ?? "all",
  }).select("id").single();
  if (ins.error || !ins.data) return fail(`수업 생성(${key})`, ins.error);
  w.tracker.add("classes", ins.data.id);
  const ref: ClassRef = { id: ins.data.id as string, title, facts: { dow: spec.dow, time: spec.time, title }, startIso: start.toISOString(), centerId };
  w.classes[key] = ref;
  return ref;
}

export async function setAllowedProducts(admin: SupabaseClient, w: World, classId: string, productIds: string[]): Promise<void> {
  w.extra.capClassIds.push(classId);
  if (productIds.length === 0) return;
  const ins = await admin.from("class_allowed_products").insert(productIds.map((p) => ({ class_id: classId, product_id: p })));
  if (ins.error) fail("class_allowed_products 설정", ins.error);
}

// ---- 상품 / 규칙
export type ProductOpts = { price?: number; onSale?: boolean; centerId?: string; totalCount?: number };
export async function createProduct(admin: SupabaseClient, w: World, key: string, spec: Pick<ProductSpec, "label" | "passType" | "unlimited" | "weekdaySelectable" | "timeSelectable" | "countSelectable">, o: ProductOpts = {}): Promise<ProductRef> {
  const centerId = o.centerId ?? w.state.centerId;
  const name = qaName(w.runId, `${key} ${spec.label}`);
  const row: Record<string, unknown> = {
    center_id: centerId, name, price: o.price ?? 0, pass_type: spec.passType ?? "count", total_count: spec.unlimited ? null : (o.totalCount ?? 50),
    product_kind: "pass", is_active: true, is_on_sale: o.onSale ?? false, visibility_type: "all", expiry_mode: "none",
    unlimited: false, unlimited_pass: !!spec.unlimited, weekday_selectable: !!spec.weekdaySelectable, time_selectable: !!spec.timeSelectable,
    purchase_count_selectable: !!spec.countSelectable,
  };
  const ins = await admin.from("products").insert(row).select("id").single();
  if (ins.error || !ins.data) return fail(`상품 생성(${key})`, ins.error);
  w.tracker.add("products", ins.data.id);
  const ref = { id: ins.data.id as string, name, centerId };
  w.products[key] = ref;
  if (spec.countSelectable) {
    w.extra.priceProductIds.push(ref.id);
    const pr = await admin.from("product_count_prices").insert([{ product_id: ref.id, count: 5, price: 1000 }, { product_id: ref.id, count: 10, price: 2000 }]);
    if (pr.error) fail("횟수 가격표 생성", pr.error);
  }
  return ref;
}

export async function addRules(admin: SupabaseClient, w: World, productId: string, rules: RuleSpec[], titleMap: (name: string | null) => string | null = (n) => (n === null ? null : titleOf(w, n))): Promise<void> {
  if (!w.extra.ruleProductIds.includes(productId)) w.extra.ruleProductIds.push(productId);
  if (rules.length === 0) return;
  const ins = await admin.from("membership_schedule_rules").insert(rules.map((r) => ({ product_id: productId, day_of_week: r.dow, start_time: r.time, class_title: titleMap(r.title) })));
  if (ins.error) fail("예약조건 생성", ins.error);
}

export async function replaceRules(admin: SupabaseClient, w: World, productId: string, rules: RuleSpec[]): Promise<void> {
  const del = await admin.from("membership_schedule_rules").delete().eq("product_id", productId);
  if (del.error) fail("예약조건 삭제", del.error);
  await addRules(admin, w, productId, rules);
}

// ---- 수강권(회원 보유)
export type MembershipOpts = {
  profileId?: string; centerId?: string; productId: string | null; productName: string; passType?: "count" | "period"; total?: number | null; remaining?: number | null;
  startsAt?: string | null; expiresAt?: string | null; status?: string; boundDow?: number | null; boundTime?: string | null; key?: string;
};
export async function insertMembership(admin: SupabaseClient, w: World, o: MembershipOpts): Promise<string> {
  const today = kstTodayYmd();
  const row: Record<string, unknown> = {
    profile_id: o.profileId ?? w.state.memberProfileId, center_id: o.centerId ?? w.state.centerId, product_id: o.productId, product_name: o.productName,
    pass_type: o.passType ?? "count", total_count: o.total === undefined ? 50 : o.total, remaining_count: o.remaining === undefined ? 50 : o.remaining,
    starts_at: o.startsAt === undefined ? addDaysYmd(today, -2) : o.startsAt,   // UTC/KST 날짜 차이로 "시작 전"이 되지 않도록 여유를 둔다
    expires_at: o.expiresAt === undefined ? addDaysYmd(today, 90) : o.expiresAt, status: o.status ?? "active",
    bound_day_of_week: o.boundDow ?? null, bound_start_time: o.boundTime ?? null,
  };
  const ins = await admin.from("memberships").insert(row).select("id").single();
  if (ins.error || !ins.data) return fail(`수강권 생성(${o.productName})`, ins.error);
  w.tracker.add("memberships", ins.data.id);
  if (o.key) w.memberships[o.key] = ins.data.id as string;
  return ins.data.id as string;
}

export async function resetRemaining(admin: SupabaseClient, membershipId: string, remaining: number | null): Promise<void> {
  const u = await admin.from("memberships").update({ remaining_count: remaining }).eq("id", membershipId);
  if (u.error) fail("remaining 복원", u.error);
}

// ---- 이번 실행이 만든 것을 "참조하는 행"까지 모아 정리
export async function cleanupWorld(admin: SupabaseClient, w: World): Promise<{ failures: string[]; remaining: Record<string, number> }> {
  const failures: string[] = [];
  const classIds = w.tracker.list("classes");
  const productIds = w.tracker.list("products");
  const note = (what: string, e: { message: string } | null) => { if (e) failures.push(`${what}: ${e.message}`); };

  if (classIds.length > 0) {
    const r = await admin.from("reservations").select("id").in("class_id", classIds);
    note("reservations 조회", r.error);
    for (const x of r.data ?? []) w.tracker.add("reservations", (x as { id: string }).id);
  }
  if (productIds.length > 0) {
    const m = await admin.from("memberships").select("id").in("product_id", productIds);
    note("memberships 조회", m.error);
    for (const x of m.data ?? []) w.tracker.add("memberships", (x as { id: string }).id);
    const o = await admin.from("orders").select("id").in("product_id", productIds);
    note("orders 조회", o.error);
    for (const x of o.data ?? []) w.tracker.add("orders", (x as { id: string }).id);
  }
  // 상품 없이(product_id null) 만든 이번 실행 수강권도 tracker에 이미 있다. 수강권을 참조하는 결제/감사로그/예약
  const memIds = w.tracker.list("memberships");
  if (memIds.length > 0) {
    const p = await admin.from("payments").select("id").in("membership_id", memIds);
    note("payments 조회", p.error);
    for (const x of p.data ?? []) w.tracker.add("payments", (x as { id: string }).id);
    const l = await admin.from("admin_action_logs").select("id").in("membership_id", memIds);
    if (!l.error) for (const x of l.data ?? []) w.tracker.add("admin_action_logs", (x as { id: string }).id);
    const rr = await admin.from("reservations").select("id").in("membership_id", memIds);
    note("reservations(membership) 조회", rr.error);
    for (const x of rr.data ?? []) w.tracker.add("reservations", (x as { id: string }).id);
  }
  const orderIds = w.tracker.list("orders");
  if (orderIds.length > 0) {
    const p = await admin.from("payments").select("id").in("order_id", orderIds);
    note("payments(order) 조회", p.error);
    for (const x of p.data ?? []) w.tracker.add("payments", (x as { id: string }).id);
    const pt = await admin.from("point_transactions").select("id").in("order_id", orderIds);
    if (!pt.error) for (const x of pt.data ?? []) w.tracker.add("point_transactions", (x as { id: string }).id);
  }

  // 수업/상품을 직접 참조하는 보조 테이블(이번 실행 id로만)
  if (w.extra.capClassIds.length > 0 || classIds.length > 0) {
    const d = await admin.from("class_allowed_products").delete().in("class_id", classIds.length ? classIds : [w.extra.capClassIds[0]]);
    note("class_allowed_products 삭제", d.error);
  }
  if (productIds.length > 0) {
    const d1 = await admin.from("class_allowed_products").delete().in("product_id", productIds);
    note("class_allowed_products(product) 삭제", d1.error);
  }
  // FK 순서: 예약/결제/수강권/주문이 먼저(cleanupFixtures가 순서대로), 그 다음 규칙/가격표, 마지막에 상품
  const base = await cleanupFixtures(admin, w.tracker, {});
  failures.push(...base.failures);
  // cleanupFixtures가 products까지 한 번에 지우므로 규칙/가격표가 FK로 막았다면 지금 지우고 한 번 더 시도한다
  if (w.extra.ruleProductIds.length > 0) note("membership_schedule_rules 삭제", (await admin.from("membership_schedule_rules").delete().in("product_id", w.extra.ruleProductIds)).error);
  if (w.extra.priceProductIds.length > 0) note("product_count_prices 삭제", (await admin.from("product_count_prices").delete().in("product_id", w.extra.priceProductIds)).error);
  if (productIds.length > 0) {
    const left = await admin.from("products").select("id").in("id", productIds);
    if ((left.data ?? []).length > 0) note("products 재삭제", (await admin.from("products").delete().in("id", (left.data ?? []).map((x: { id: string }) => x.id))).error);
  }
  if (w.extra.centerMemberIds.length > 0) note("center_members 삭제", (await admin.from("center_members").delete().in("id", w.extra.centerMemberIds)).error);
  // 이번 실행 중 QA 계정에게 생긴 알림(예약/취소 트리거)만: QA 센터 + 실행 시작 이후 + QA 계정 수신자
  const qaCenters = [w.state.centerId, w.secondaryCenterId].filter(Boolean);
  const recipients = [w.state.memberAccountId, w.state.managerAccountId, w.bAccountId].filter(Boolean);
  if (qaCenters.length && recipients.length) {
    note("notifications 삭제", (await admin.from("notifications").delete().in("center_id", qaCenters).in("recipient_account_id", recipients).gte("created_at", w.startedAt)).error);
  }
  if (w.extra.waitlistSettingTouched) {
    note("waitlist 설정 복원", (await admin.from("center_settings").update({ waitlist_weekly_limit: 0 }).eq("center_id", w.state.centerId)).error);
  }
  // 검증: 남은 행 수
  const remaining: Record<string, number> = {};
  const count = async (label: string, q: PromiseLike<{ data: unknown[] | null; error: unknown }>) => { const r = await q; remaining[label] = r.error ? -1 : (r.data ?? []).length; };
  if (classIds.length) await count("classes", admin.from("classes").select("id").in("id", classIds));
  if (classIds.length) await count("reservations(class)", admin.from("reservations").select("id").in("class_id", classIds));
  if (productIds.length) {
    await count("products", admin.from("products").select("id").in("id", productIds));
    await count("memberships(product)", admin.from("memberships").select("id").in("product_id", productIds));
    await count("rules", admin.from("membership_schedule_rules").select("id").in("product_id", productIds));
    await count("orders(product)", admin.from("orders").select("id").in("product_id", productIds));
  }
  const memIds2 = w.tracker.list("memberships");
  if (memIds2.length) await count("memberships(tracked)", admin.from("memberships").select("id").in("id", memIds2));
  if (w.extra.centerMemberIds.length) await count("center_members(B)", admin.from("center_members").select("id").in("id", w.extra.centerMemberIds));
  return { failures, remaining };
}
