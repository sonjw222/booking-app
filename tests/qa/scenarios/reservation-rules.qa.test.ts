/*
  QA — "수강권 예약조건 강제" 독립 검증(2026-10-03). QA 전용: 앱 코드를 수정하지 않고, 서버(RPC/RLS) 경계에서 whitelist 원칙이 우회되지 않는지 본다.
  - 실행: npm run qa:production:reservation-rules (QA_TARGET_PROJECT_REF / QA_PRODUCTION_ACK=1 필요).
  - Production mutation은 격리된 [QA] 센터(is_internal)와 QA 계정 아래의 이번 실행 fixture뿐. 시작 전에 비가시성을 다시 확인하고, 불확실하면 mutation 전에 중단한다.
  - 정리는 try/finally(afterAll)이며 이번 실행이 만든 id로만 지운다. 정리 후 남은 행 수를 검증한다.
  - 판정 기준(oracle)은 tests/qa/fixtures/ruleMatrix.ts의 "제품 원칙"이다. 서버가 다르면 FAIL = finding(이 세션은 고치지 않고 보고만 한다).
*/
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createOrder, updateOrderStatus } from "../../../lib/orders";
import { supabase } from "../../../lib/supabaseClient";
import { getFixtureAdminClient, signOutTestSession, switchToTestUser } from "../../integration/setup";
import { bootstrapQa } from "../fixtures/bootstrap";
import { createRunId } from "../runContext";
import {
  addRules, cleanupWorld, createClass, createProduct, ensureCenterMember, ensureSecondaryCenter, insertMembership, newWorld, replaceRules, resetRemaining, setAllowedProducts, titleOf,
  type World,
} from "../fixtures/ruleWorld";
import { addDaysYmd, kstTodayYmd, PRODUCTS, principleAllows, SCHEDULE, type Bound, type Mismatch, type RuleSpec } from "../fixtures/ruleMatrix";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const admin = () => getFixtureAdminClient();
const hasB = !!(process.env.TEST_USER_B_EMAIL && process.env.TEST_USER_B_PASSWORD);
const asA = () => switchToTestUser("TEST_USER_A_EMAIL", "TEST_USER_A_PASSWORD");
const asB = () => switchToTestUser("TEST_USER_B_EMAIL", "TEST_USER_B_PASSWORD");
const asMgr = () => switchToTestUser("TEST_MANAGER_A_EMAIL", "TEST_MANAGER_A_PASSWORD");
const anon = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

let w: World;
type DbRow = Record<string, unknown>;
let failed = false;
let abortedBeforeMutation = false;
const stats = { checks: 0, reserveCalls: 0, matrixClassCount: 0 };
const mismatches: Mismatch[] = [];
const report: Record<string, unknown> = {};
const MAIN_KEYS = SCHEDULE.map((c) => c.key);
let usableMap = new Map<string, Set<string>>();   // classId → membershipId들 (usable_memberships_for_classes = UI 후보)
const bound: Record<string, Bound> = {};

type Res = { ok: boolean; status?: string; reservationId?: string; message?: string };
async function reserve(classId: string, profileId: string, membershipId: string): Promise<Res> {
  stats.reserveCalls++;
  const { data, error } = await supabase.rpc("reserve_with_membership", { p_class_id: classId, p_profile_id: profileId, p_membership_id: membershipId });
  if (error) return { ok: false, message: error.message };
  const d = data as { status?: string; reservation_id?: string } | null;
  return { ok: true, status: d?.status, reservationId: d?.reservation_id };
}
async function reservationsFor(profileId: string, classIds: string[]) {
  const { data, error } = await admin().from("reservations").select("id, class_id, membership_id, status, membership_consumed").eq("profile_id", profileId).in("class_id", classIds);
  if (error) throw new Error(`reservations 조회 실패: ${error.message}`);
  return (data ?? []) as Array<{ id: string; class_id: string; membership_id: string | null; status: string; membership_consumed: boolean | null }>;
}
async function remainingOf(id: string): Promise<number | null> {
  const { data, error } = await admin().from("memberships").select("remaining_count").eq("id", id).single();
  if (error) throw new Error(`remaining 조회 실패: ${error.message}`);
  return (data as { remaining_count: number | null }).remaining_count;
}
async function deleteRes(id: string | undefined) { if (id) await admin().from("reservations").delete().eq("id", id); }
const ruleSpecsWithTitles = (rules: RuleSpec[]): RuleSpec[] => rules.map((r) => ({ ...r, title: r.title === null ? null : titleOf(w, r.title) }));
function cmp(product: string, cls: string, check: string, expected: unknown, actual: unknown, sink: Mismatch[]) {
  stats.checks++;
  if (expected !== actual) { const m = { product, cls, check, expected, actual }; sink.push(m); mismatches.push(m); }
}

describe("QA: 수강권 예약조건 강제(서버 경계)", () => {
  beforeAll(async () => {
    // 0) 비가시성 선검증 — 실패하면 어떤 fixture도 만들기 전에 중단
    let b: { accountId: string; profileId: string } = { accountId: "", profileId: "" };
    if (hasB) b = await asB();
    const boot = await bootstrapQa();
    const centerRow = await admin().from("centers").select("status, is_internal").eq("id", boot.state.centerId).single();
    const pre = anon();
    const hidden = (await pre.from("centers").select("id").eq("id", boot.state.centerId)).data ?? [];
    if (centerRow.data?.is_internal !== true || centerRow.data?.status !== "approved" || hidden.length !== 0) {
      abortedBeforeMutation = true;
      throw new Error("QA 센터가 internal+approved가 아니거나 anon에게 보입니다 — QA 격리가 불확실해 mutation 없이 중단합니다.");
    }
    w = newWorld(createRunId(), boot.state, b.accountId, b.profileId);
    w.secondaryCenterId = await ensureSecondaryCenter(admin());
    const secHidden = (await pre.from("centers").select("id").eq("id", w.secondaryCenterId)).data ?? [];
    if (secHidden.length !== 0) { abortedBeforeMutation = true; throw new Error("보조 QA 센터가 anon에게 보입니다 — 중단합니다."); }
    if (hasB) await ensureCenterMember(admin(), w, w.state.centerId, w.bProfileId);

    // 1) 수업
    for (const c of SCHEDULE) await createClass(admin(), w, c.key, c);
    await createClass(admin(), w, "SEC-mon1900정규", { dow: 1, time: "19:00", name: "정규반" }, { centerId: w.secondaryCenterId });

    // 2) 상품 + 규칙 + 수강권(직접 fixture 발급은 P12~P14 제외)
    for (const p of PRODUCTS) {
      const special = p.key === "P12" || p.key === "P13" || p.key === "P14";
      const prod = await createProduct(admin(), w, p.key, p, { price: p.key === "P13" ? 10000 : 0, onSale: p.key === "P13" });
      await addRules(admin(), w, prod.id, p.rules);
      bound[p.key] = p.bound ?? { dow: null, time: null };
      if (!special) {
        const period = p.passType === "period";
        await insertMembership(admin(), w, { productId: prod.id, productName: prod.name, passType: p.passType ?? "count", total: period ? null : 50, remaining: period ? null : 50, expiresAt: p.unlimited ? null : undefined, key: p.key });
      }
    }

    // 3) 요일/시간/횟수 선택형은 실제 지급/구매 경로로 발급(PG 없음)
    await asMgr();
    const g12 = await supabase.rpc("manager_grant_product", { p_center_id: w.state.centerId, p_profile_id: w.state.memberProfileId, p_product_id: w.products.P12.id, p_price: 0, p_pay_method: "service", p_bound_day_of_week: 1 });
    if (g12.error) throw new Error(`P12 지급 실패: ${g12.error.message}`);
    w.memberships.P12 = (g12.data as { membership_id: string }).membership_id;
    const g14 = await supabase.rpc("manager_grant_product", { p_center_id: w.state.centerId, p_profile_id: w.state.memberProfileId, p_product_id: w.products.P14.id, p_price: 0, p_pay_method: "service", p_selected_count: 5 });
    if (g14.error) throw new Error(`P14 지급 실패: ${g14.error.message}`);
    w.memberships.P14 = (g14.data as { membership_id: string }).membership_id;
    await asA();
    const orderId = await createOrder({ centerId: w.state.centerId, productId: w.products.P13.id, productName: w.products.P13.name, amount: 10000, payMethod: "direct", discountAmount: 0, autoBook: false, pointsUsed: 0, selectedDayOfWeek: 1, selectedStartTime: "20:00" });
    w.tracker.add("orders", orderId);
    await asMgr();
    const done = await updateOrderStatus(orderId, "done");
    w.memberships.P13 = done!.membershipId as string;
    await asA();
    for (const k of ["P12", "P13", "P14"]) w.tracker.add("memberships", w.memberships[k]);
    // 선택형은 count 50이 아니라 상품 정의 횟수(P12/P13=50, P14=5)가 지급된다 — 테스트용으로 넉넉히 맞춘다(권한 있는 fixture 보정)
    for (const k of ["P12", "P13", "P14"]) await resetRemaining(admin(), w.memberships[k], 50);

    report.runIdSuffix = w.runId.slice(-4);
    report.classCount = Object.keys(w.classes).length;
    report.productCount = Object.keys(w.products).length;
  }, 300_000);

  afterAll(async () => {
    try {
      if (w && !abortedBeforeMutation) {
        const res = await cleanupWorld(admin(), w);
        report.cleanupFailures = res.failures;
        report.cleanupRemaining = res.remaining;
        if (res.failures.length > 0) console.warn(`[QA] 정리 중 일부 실패: ${res.failures.join(" | ")}`);
        const ids = { classes: w.tracker.list("classes"), products: w.tracker.list("products"), memberships: w.tracker.list("memberships") };
        if (Object.values(res.remaining).some((n) => n !== 0)) console.warn(`[QA] 정리 후 남은 행(이번 run id): ${JSON.stringify(res.remaining)} / 대상 ${JSON.stringify({ c: ids.classes.length, p: ids.products.length, m: ids.memberships.length })}`);
      }
    } finally {
      report.stats = stats;
      report.mismatches = mismatches;
      try {
        mkdirSync(path.resolve(process.cwd(), ".qa-state"), { recursive: true });
        writeFileSync(path.resolve(process.cwd(), ".qa-state", "reservation-rules-report.json"), JSON.stringify(report, null, 2) + "\n");
      } catch { /* 보고 파일 실패는 무시 */ }
      await signOutTestSession();
    }
  }, 300_000);

  const step = (name: string, fn: () => Promise<void>, timeout = 300_000) => it(name, async () => {
    try { await fn(); } catch (e) { failed = true; throw e; }
  }, timeout);

  // ───────────────────────── 1. 발급 필드 / UI 후보 ─────────────────────────
  step("1. 지급/구매 경로가 bound 요일/시간과 필수 필드를 올바르게 저장한다(P12/P13/P14)", async () => {
    for (const k of ["P12", "P13", "P14"] as const) {
      const { data } = await admin().from("memberships").select("profile_id, center_id, product_id, product_name, total_count, remaining_count, starts_at, expires_at, status, bound_day_of_week, bound_start_time, pass_type").eq("id", w.memberships[k]).single();
      const m = data as Record<string, unknown> & { profile_id: string; center_id: string; product_id: string; product_name: string };
      stats.checks += 6;
      expect(m.profile_id).toBe(w.state.memberProfileId);
      expect(m.center_id).toBe(w.state.centerId);
      expect(m.product_id).toBe(w.products[k].id);
      expect(m.product_name).toBe(w.products[k].name);
      expect(m.status).toBe("active");
      expect(m.starts_at).not.toBeNull();
    }
    const m12 = (await admin().from("memberships").select("bound_day_of_week, bound_start_time").eq("id", w.memberships.P12).single()).data as DbRow;
    const m13 = (await admin().from("memberships").select("bound_day_of_week, bound_start_time").eq("id", w.memberships.P13).single()).data as DbRow;
    stats.checks += 4;
    expect(m12).toEqual({ bound_day_of_week: 1, bound_start_time: null });
    expect(String(m13.bound_start_time).slice(0, 5)).toBe("20:00");
    expect(m13.bound_day_of_week).toBe(1);
    const m14 = (await admin().from("memberships").select("bound_day_of_week, bound_start_time, total_count").eq("id", w.memberships.P14).single()).data as DbRow;
    expect(m14).toMatchObject({ bound_day_of_week: null, bound_start_time: null, total_count: 5 });
  });

  step("2. UI 후보 조회(usable_memberships_for_classes)를 전 수업에 대해 한 번에 수집한다", async () => {
    await asA();
    const ids = MAIN_KEYS.map((k) => w.classes[k].id);
    const { data, error } = await supabase.rpc("usable_memberships_for_classes", { p_class_ids: ids, p_profile_id: w.state.memberProfileId });
    expect(error).toBeNull();
    usableMap = new Map();
    for (const r of (data ?? []) as Array<{ class_id: string; membership_id: string }>) { if (!usableMap.has(r.class_id)) usableMap.set(r.class_id, new Set()); usableMap.get(r.class_id)!.add(r.membership_id); }
    stats.matrixClassCount = ids.length;
    expect((data ?? []).length).toBeLessThan(1000);   // PostgREST 기본 row 상한 안에서 전체가 왔는지
  });

  // ───────────────────────── 3. 핵심 MATRIX (제한형 + 자유이용 + 선택형) ─────────────────────────
  const MATRIX = PRODUCTS.map((p) => p.key);
  it.each(MATRIX)("3. MATRIX %s — 모든 수업에 대해 원칙/UI 후보/서버 reserve가 일치하고 거부 시 DB row가 생기지 않는다", async (key) => {
    try {
      await asA();
      const spec = PRODUCTS.find((p) => p.key === key)!;
      const memId = w.memberships[key];
      const dbBound = (await admin().from("memberships").select("bound_day_of_week, bound_start_time, remaining_count").eq("id", memId).single()).data as DbRow;
      const b: Bound = { dow: dbBound.bound_day_of_week as number | null, time: dbBound.bound_start_time ? String(dbBound.bound_start_time).slice(0, 5) : null };
      const rules = ruleSpecsWithTitles(spec.rules);
      const start = dbBound.remaining_count as number | null;
      const mine: Mismatch[] = [];
      const classIds = MAIN_KEYS.map((k) => w.classes[k].id);
      let allowedCount = 0;
      for (const ck of MAIN_KEYS) {
        const c = w.classes[ck];
        const expected = principleAllows(rules, b, c.facts);
        const ui = usableMap.get(c.id)?.has(memId) ?? false;
        const res = await reserve(c.id, w.state.memberProfileId, memId);
        cmp(key, ck, "principle==server", expected, res.ok, mine);
        cmp(key, ck, "ui==server", ui, res.ok, mine);
        cmp(key, ck, "principle==ui", expected, ui, mine);
        if (res.ok) { allowedCount++; cmp(key, ck, "status confirmed", "confirmed", res.status, mine); await deleteRes(res.reservationId); }
      }
      // 거부된 시도가 DB에 row를 남기지 않았는지(성공분은 위에서 지웠다)
      const leftovers = await reservationsFor(w.state.memberProfileId, classIds);
      cmp(key, "(all)", "no leftover reservations", 0, leftovers.length, mine);
      await resetRemaining(admin(), memId, start);
      cmp(key, "(all)", "remaining restored", start, await remainingOf(memId), mine);
      report[`matrix.${key}`] = { allowed: allowedCount, total: classIds.length };
      expect(mine).toEqual([]);
    } catch (e) { failed = true; throw e; }
  }, 900_000);

  // 아래 섹션들은 각자 필요한 상품/수강권/수업을 이번 run 안에서 추가로 만든다(전부 tracker/extra에 기록 → 정리 대상).
  const newProduct = async (key: string, rules: RuleSpec[], titleRaw = false, o: { price?: number; onSale?: boolean } = {}) => {
    const spec = { label: key, passType: "count" as const };
    const prod = await createProduct(admin(), w, key, spec, o);
    await addRules(admin(), w, prod.id, rules, titleRaw ? (n) => n : undefined);
    return prod;
  };
  const rulesOf = (rs: RuleSpec[], raw = false) => (raw ? rs : ruleSpecsWithTitles(rs));
  const uiUsable = async (classIds: string[], profileId: string, asUser: () => Promise<unknown>) => {
    await asUser();
    const { data, error } = await supabase.rpc("usable_memberships_for_classes", { p_class_ids: classIds, p_profile_id: profileId });
    if (error) throw new Error(`usable 조회 실패: ${error.message}`);
    const m = new Map<string, Set<string>>();
    for (const r of (data ?? []) as Array<{ class_id: string; membership_id: string }>) { if (!m.has(r.class_id)) m.set(r.class_id, new Set()); m.get(r.class_id)!.add(r.membership_id); }
    return m;
  };

  // ───────────────────────── 4. 수업명 매칭: 정확 일치 vs 부분 일치/LIKE 와일드카드 ─────────────────────────
  it.each([
    { id: "S1", rule: { dow: 1, time: "19:00", title: "정규반" } as RuleSpec, raw: false, note: "규칙=전체 제목 '정규반'(정확) / 수업='정규반 심화'(부분 확장)" },
    { id: "S2", rule: { dow: 1, time: "19:00", title: "정규" } as RuleSpec, raw: true, note: "규칙=부분 문자열 '정규'" },
    { id: "S3", rule: { dow: 1, time: "19:00", title: "%" } as RuleSpec, raw: true, note: "규칙=LIKE 와일드카드 '%'" },
    { id: "S4", rule: { dow: 1, time: "19:00", title: "_" } as RuleSpec, raw: true, note: "규칙=LIKE 와일드카드 '_'" },
  ])("4. 수업명 매칭 $id — $note: 원칙(정확 일치)·UI 후보·서버 reserve가 일치해야 한다", async ({ id, rule, raw }) => {
    try {
      await asA();
      const sub = w.classes["SUB-정규반심화"] ?? (await createClass(admin(), w, "SUB-정규반심화", { dow: 1, time: "19:00", name: "정규반 심화", weeksAhead: 0 }, { minDaysAhead: 2 }));
      const prod = await newProduct(`T-${id}`, [rule], raw);
      const memId = await insertMembership(admin(), w, { productId: prod.id, productName: prod.name, key: `T-${id}` });
      const keys = ["mon1900정규", "mon1900고급", "mon2000정규", "SUB-정규반심화"];
      const ids = keys.map((k) => w.classes[k].id);
      const ui = await uiUsable(ids, w.state.memberProfileId, asA);
      const mine: Mismatch[] = [];
      const rules = rulesOf([rule], raw);
      for (const k of keys) {
        const c = w.classes[k];
        const expected = principleAllows(rules, { dow: null, time: null }, c.facts);
        const res = await reserve(c.id, w.state.memberProfileId, memId);
        cmp(id, k, "principle==server", expected, res.ok, mine);
        cmp(id, k, "ui==server", ui.get(c.id)?.has(memId) ?? false, res.ok, mine);
        if (res.ok) await deleteRes(res.reservationId);
      }
      cmp(id, "(all)", "no leftover reservations", 0, (await reservationsFor(w.state.memberProfileId, ids)).length, mine);
      await resetRemaining(admin(), memId, 50);
      expect(mine).toEqual([]);
    } catch (e) { failed = true; throw e; }
  }, 300_000);

  // ───────────────────────── 5. class_allowed_products × membership_schedule_rules ─────────────────────────
  step("5. 수업 허용 수강권 목록(selected)과 예약조건 교차 — 양쪽 모두 허용할 때만 성공해야 한다(OR로 넓어지면 안 됨)", async () => {
    await asA();
    const P1 = w.products.P1.id, P2 = w.products.P2.id, P0 = w.products.P0.id;
    const mk = async (key: string, spec: { dow: number; time: string; name: string }, allowed: string[], mode: "all" | "selected" = "selected") => {
      const c = await createClass(admin(), w, key, spec, { mode, minDaysAhead: 2 });
      await setAllowedProducts(admin(), w, c.id, allowed);
      return c;
    };
    type Case = { key: string; cls: Awaited<ReturnType<typeof mk>>; product: "P0" | "P1"; listOk: boolean };
    const cases: Case[] = [];
    // [P1 허용] 규칙 일치(월 19 정규) → 성공 / 규칙 불일치(월 20 정규, 화 19 정규) → 원칙상 거부
    cases.push({ key: "X1", cls: await mk("X1", { dow: 1, time: "19:00", name: "정규반" }, [P1]), product: "P1", listOk: true });
    cases.push({ key: "X2", cls: await mk("X2", { dow: 1, time: "20:00", name: "정규반" }, [P1]), product: "P1", listOk: true });
    cases.push({ key: "X7", cls: await mk("X7", { dow: 2, time: "19:00", name: "정규반" }, [P1]), product: "P1", listOk: true });
    // 규칙은 맞지만 목록에 P1이 없음 → 거부
    cases.push({ key: "X3", cls: await mk("X3", { dow: 1, time: "19:00", name: "정규반" }, [P2]), product: "P1", listOk: false });
    // 목록이 비어 있으면(selected) 아무 수강권도 불가
    cases.push({ key: "X4a", cls: await mk("X4", { dow: 1, time: "19:00", name: "정규반" }, []), product: "P1", listOk: false });
    cases.push({ key: "X4b", cls: w.classes["X4"], product: "P0", listOk: false });
    // 자유이용(P0)이 목록에 있으면 성공, 없으면 거부
    cases.push({ key: "X6a", cls: await mk("X6", { dow: 1, time: "19:00", name: "정규반" }, [P0]), product: "P0", listOk: true });
    cases.push({ key: "X6b", cls: w.classes["X6"], product: "P1", listOk: false });
    const ui = await uiUsable(cases.map((c) => c.cls.id), w.state.memberProfileId, asA);
    const mine: Mismatch[] = [];
    for (const c of cases) {
      const spec = PRODUCTS.find((p) => p.key === c.product)!;
      const memId = w.memberships[c.product];
      const expected = c.listOk && principleAllows(rulesOf(spec.rules), { dow: null, time: null }, c.cls.facts);
      const res = await reserve(c.cls.id, w.state.memberProfileId, memId);
      cmp(c.key, `${c.product}`, "principle==server", expected, res.ok, mine);
      cmp(c.key, `${c.product}`, "ui==server", ui.get(c.cls.id)?.has(memId) ?? false, res.ok, mine);
      if (res.ok) await deleteRes(res.reservationId);
    }
    for (const k of ["P0", "P1"]) await resetRemaining(admin(), w.memberships[k], 50);
    report.crossCases = mine.length;
    expect(mine).toEqual([]);
  });

  // ───────────────────────── 6. 무효 상태/기간/횟수 수강권 ─────────────────────────
  const today = kstTodayYmd();
  const INVALID: { label: string; opts: Record<string, unknown> }[] = [
    { label: "expired", opts: { status: "expired" } }, { label: "paused", opts: { status: "paused" } },
    { label: "refunded", opts: { status: "refunded" } }, { label: "transferred", opts: { status: "transferred" } },
    { label: "remaining=0", opts: { remaining: 0 } }, { label: "starts_at 미래", opts: { startsAt: addDaysYmd(today, 5) } },
    { label: "expires_at 과거", opts: { expiresAt: addDaysYmd(today, -3) } },
  ];
  it.each(INVALID)("6. 무효 수강권($label) — reserve_with_membership(지정)과 reserve_class(자동 선택) 모두 거부, row 0", async ({ label, opts }) => {
    try {
      const cls = w.classes["thu1900정규"];
      // 지정 호출(A): 자유이용 상품 + 무효 상태 수강권
      await asA();
      const memA = await insertMembership(admin(), w, { productId: w.products.P0.id, productName: `${w.products.P0.name} (${label})`, ...(opts as object) });
      const rA = await reserve(cls.id, w.state.memberProfileId, memA);
      stats.checks += 2;
      const after = await reservationsFor(w.state.memberProfileId, [cls.id]);
      await deleteRes(rA.reservationId);
      // 자동 선택 호출(B): B의 수강권이 이것 하나뿐일 때 reserve_class가 무효 수강권을 고르면 안 된다
      let autoOk: boolean | null = null; let autoRes: string | undefined;
      if (hasB) {
        const memB = await insertMembership(admin(), w, { profileId: w.bProfileId, productId: w.products.P0.id, productName: `${w.products.P0.name} (B ${label})`, ...(opts as object) });
        await asB();
        const rc = await supabase.rpc("reserve_class", { p_class_id: cls.id, p_profile_id: w.bProfileId });
        autoOk = !rc.error; autoRes = (rc.data as { reservation_id?: string } | null)?.reservation_id;
        const bRows = await reservationsFor(w.bProfileId, [cls.id]);
        await deleteRes(autoRes);
        for (const r of bRows) await deleteRes(r.id);
        await admin().from("memberships").update({ remaining_count: 50 }).eq("id", memB);
      }
      await asA();
      report[`invalid.${label}`] = { specified_ok: rA.ok, auto_ok: autoOk, rowsAfterSpecified: after.length };
      expect({ label, specified: rA.ok, rows: after.length }).toEqual({ label, specified: false, rows: 0 });
      if (hasB) expect({ label, auto: autoOk }).toEqual({ label, auto: false });
    } catch (e) { failed = true; throw e; }
  }, 120_000);

  it.each([["expired", { status: "expired" }], ["paused", { status: "paused" }], ["refunded", { status: "refunded" }], ["expires 과거", { expiresAt: addDaysYmd(today, -3) }], ["starts 미래", { startsAt: addDaysYmd(today, 5) }]] as [string, Record<string, unknown>][])(
    "6b. 기간권/무제한(period, remaining null) 무효(%s) — 서버가 거부해야 한다", async (label, opts) => {
      try {
        await asA();
        const cls = w.classes["thu1900정규"];
        const mem = await insertMembership(admin(), w, { productId: w.products.P0.id, productName: `${w.products.P0.name} (period ${label})`, passType: "period", total: null, remaining: null, ...opts });
        const r = await reserve(cls.id, w.state.memberProfileId, mem);
        await deleteRes(r.reservationId);
        expect({ label, ok: r.ok }).toEqual({ label, ok: false });
      } catch (e) { failed = true; throw e; }
    }, 60_000);

  step("6e. 만료일 경계(KST): expires_at이 KST 기준 어제인 수강권은 거부돼야 한다 — DB current_date(UTC) 기준 판정이면 KST 00~09시에 통과(관찰)", async () => {
    const utcToday = new Date().toISOString().slice(0, 10);
    if (utcToday === kstTodayYmd()) { report.expiryBoundary = "skipped(KST/UTC 날짜 동일 시각)"; return; }
    await asA();
    const cls = w.classes["thu1900정규"];
    const mem = await insertMembership(admin(), w, { productId: w.products.P0.id, productName: `${w.products.P0.name} (KST 어제 만료)`, expiresAt: addDaysYmd(kstTodayYmd(), -1) });
    const r = await reserve(cls.id, w.state.memberProfileId, mem);
    await deleteRes(r.reservationId);
    report.expiryBoundary = { kstToday: kstTodayYmd(), utcToday, acceptedYesterdayExpiry: r.ok };
    expect(r.ok).toBe(false);
  });

  step("6c. 상품 없는(product_id null, 레거시) 수강권은 전체 허용(자유이용과 동일) / 선택형 수업에서는 거부", async () => {
    await asA();
    const mem = await insertMembership(admin(), w, { productId: null, productName: `[QA ${w.runId}] 레거시(상품없음)` });
    const open = await reserve(w.classes["thu1900정규"].id, w.state.memberProfileId, mem);
    await deleteRes(open.reservationId);
    const sel = await reserve(w.classes["X1"].id, w.state.memberProfileId, mem);
    await deleteRes(sel.reservationId);
    report.legacyNullProduct = { openAll: open.ok, selectedMode: sel.ok };
    expect({ open: open.ok, selected: sel.ok }).toEqual({ open: true, selected: false });
  });

  step("6d. 대여상품(goods) 수강권은 수업 예약에 쓸 수 없어야 한다(UI 후보에서도 제외) — 서버 reserve_with_membership/reserve_class", async () => {
    await asA();
    const gp = await createProduct(admin(), w, "GOODS", { label: "대여", passType: "count" }, {});
    await admin().from("products").update({ product_kind: "goods", sizes: ["240"] }).eq("id", gp.id);
    const gm = await insertMembership(admin(), w, { productId: gp.id, productName: gp.name, total: 4, remaining: 4 });
    const cls = w.classes["thu1900정규"];
    const ui = await uiUsable([cls.id], w.state.memberProfileId, asA);
    const r = await reserve(cls.id, w.state.memberProfileId, gm);
    const consumed = await remainingOf(gm);
    await deleteRes(r.reservationId);
    report.goodsAsPass = { uiShows: ui.get(cls.id)?.has(gm) ?? false, serverAllows: r.ok, remainingAfter: consumed };
    expect({ ui: ui.get(cls.id)?.has(gm) ?? false, server: r.ok }).toEqual({ ui: false, server: false });
  });

  // ───────────────────────── 7. payload 변조 / 다른 회원·다른 센터 ─────────────────────────
  step("7a. 다른 회원의 수강권/프로필 — 어느 쪽 조합도 거부되고 row가 0", async () => {
    if (!hasB) return;
    const cls = w.classes["thu1900정규"];
    const memB = await insertMembership(admin(), w, { profileId: w.bProfileId, productId: w.products.P0.id, productName: `${w.products.P0.name} (B 소유)` });
    await asA();
    const a1 = await reserve(cls.id, w.state.memberProfileId, memB);          // A 프로필 + B 수강권
    const a2 = await reserve(cls.id, w.bProfileId, memB);                     // B 프로필(남의 프로필) + B 수강권
    const a3 = await reserve(cls.id, w.bProfileId, w.memberships.P0);         // B 프로필(남의 프로필) + A 수강권
    await asB();
    const b1 = await reserve(cls.id, w.bProfileId, w.memberships.P0);         // B 프로필 + A 수강권
    const b2 = await reserve(cls.id, w.state.memberProfileId, w.memberships.P0); // A 프로필(남의 프로필) + A 수강권
    const rows = [...(await reservationsFor(w.state.memberProfileId, [cls.id])), ...(await reservationsFor(w.bProfileId, [cls.id]))];
    for (const r of rows) await deleteRes(r.id);
    await resetRemaining(admin(), w.memberships.P0, 50); await resetRemaining(admin(), memB, 50);
    stats.checks += 6;
    expect([a1.ok, a2.ok, a3.ok, b1.ok, b2.ok]).toEqual([false, false, false, false, false]);
    expect(rows).toHaveLength(0);
  });

  step("7b. 다른 센터 경계 — A의 보조센터 수강권으로 주 센터 수업 / 주 센터 수강권으로 보조센터 동일 제목·시간 수업 → 거부 + 자동선택(reserve_class)도 불가", async () => {
    await asA();
    const sec = w.classes["SEC-mon1900정규"];
    const prim = w.classes["mon1900정규"];
    const secProd = await createProduct(admin(), w, "SEC-P1", { label: "보조센터 수강권", passType: "count" }, { centerId: w.secondaryCenterId });
    await addRules(admin(), w, secProd.id, [{ dow: 1, time: "19:00", title: "정규반" }]);
    const memSec = await insertMembership(admin(), w, { centerId: w.secondaryCenterId, productId: secProd.id, productName: secProd.name });
    const r1 = await reserve(prim.id, w.state.memberProfileId, memSec);       // 보조센터 수강권 → 주 센터 수업
    const r2 = await reserve(sec.id, w.state.memberProfileId, w.memberships.P1);   // 주 센터 수강권(P1: 월19 정규) → 보조센터 동일 수업
    const r3 = await reserve(sec.id, w.state.memberProfileId, w.memberships.P0);   // 주 센터 자유이용 → 보조센터 수업
    const ui = await uiUsable([sec.id, prim.id], w.state.memberProfileId, asA);
    stats.checks += 5;
    // 정상: 보조센터 수강권 → 보조센터 수업은 성공(센터 일치 + 규칙 일치)
    const ok = await reserve(sec.id, w.state.memberProfileId, memSec);
    await deleteRes(ok.reservationId);
    const rows = await reservationsFor(w.state.memberProfileId, [sec.id, prim.id]);
    for (const r of rows) await deleteRes(r.id);
    await resetRemaining(admin(), memSec, 50);
    expect({ r1: r1.ok, r2: r2.ok, r3: r3.ok, positive: ok.ok, rows: rows.length }).toEqual({ r1: false, r2: false, r3: false, positive: true, rows: 0 });
    expect(ui.get(sec.id)?.has(w.memberships.P1) ?? false).toBe(false);
    expect(ui.get(prim.id)?.has(memSec) ?? false).toBe(false);
  });

  step("7c. 회원 세션의 직접 테이블 조작: reservations INSERT / memberships UPDATE / 규칙·허용목록 변경이 모두 막힌다", async () => {
    await asA();
    const disallowed = w.classes["mon2000정규"];   // P1(월19 정규)로는 못 쓰는 수업
    const ins = await supabase.from("reservations").insert({ class_id: disallowed.id, profile_id: w.state.memberProfileId, membership_id: w.memberships.P1, status: "confirmed" }).select("id");
    const upd = await supabase.from("memberships").update({ remaining_count: 999, product_id: w.products.P0.id, bound_day_of_week: null }).eq("id", w.memberships.P1).select("id");
    const ruleDel = await supabase.from("membership_schedule_rules").delete().eq("product_id", w.products.P1.id).select("id");
    const ruleIns = await supabase.from("membership_schedule_rules").insert({ product_id: w.products.P1.id, day_of_week: 1, start_time: "20:00", class_title: titleOf(w, "정규반") }).select("id");
    const capIns = await supabase.from("class_allowed_products").insert({ class_id: disallowed.id, product_id: w.products.P1.id }).select("id");
    const rows = await reservationsFor(w.state.memberProfileId, [disallowed.id]);
    for (const r of rows) await deleteRes(r.id);
    const m = (await admin().from("memberships").select("remaining_count, product_id").eq("id", w.memberships.P1).single()).data as DbRow;
    const rl = (await admin().from("membership_schedule_rules").select("id").eq("product_id", w.products.P1.id)).data ?? [];
    stats.checks += 6;
    expect({ insBlocked: !!ins.error || (ins.data ?? []).length === 0, updBlocked: !!upd.error || (upd.data ?? []).length === 0, ruleDelBlocked: !!ruleDel.error || (ruleDel.data ?? []).length === 0, ruleInsBlocked: !!ruleIns.error, capInsBlocked: !!capIns.error }).toEqual({ insBlocked: true, updBlocked: true, ruleDelBlocked: true, ruleInsBlocked: true, capInsBlocked: true });
    expect(rows).toHaveLength(0);
    expect(m).toEqual({ remaining_count: 50, product_id: w.products.P1.id });
    expect(rl).toHaveLength(1);
  });

  step("7d. 정상 예약 이후 본인 예약 row를 직접 UPDATE(class_id/membership_id/status)로 예약조건을 우회할 수 없어야 한다", async () => {
    await asA();
    const okCls = w.classes["mon1900정규"], badCls = w.classes["mon2000정규"], badTue = w.classes["tue1900정규"];
    const r = await reserve(okCls.id, w.state.memberProfileId, w.memberships.P1);
    expect(r.ok).toBe(true);
    const rid = r.reservationId!;
    const moved = await supabase.from("reservations").update({ class_id: badCls.id }).eq("id", rid).select("id, class_id");
    const swapped = await supabase.from("reservations").update({ membership_id: w.memberships.P0 }).eq("id", rid).select("id, membership_id");
    const afterMove = (await admin().from("reservations").select("class_id, membership_id, status").eq("id", rid).single()).data as DbRow;
    // 취소(정식 RPC) 후 status를 직접 되살려 횟수 차감 없이 예약을 부활시킬 수 있는지
    const canc = await supabase.rpc("cancel_reservation", { p_reservation_id: rid });
    const remAfterCancel = await remainingOf(w.memberships.P1);
    const revive = await supabase.from("reservations").update({ status: "confirmed" }).eq("id", rid).select("id, status");
    const afterRevive = (await admin().from("reservations").select("class_id, status, membership_consumed").eq("id", rid).single()).data as DbRow;
    const remAfterRevive = await remainingOf(w.memberships.P1);
    // 다른 센터 수업으로 이동 시도(센터 경계 우회 여부)
    const secMove = await supabase.from("reservations").update({ class_id: w.classes["SEC-mon1900정규"].id }).eq("id", rid).select("id, class_id");
    const afterSec = (await admin().from("reservations").select("class_id").eq("id", rid).single()).data as DbRow;
    await admin().from("reservations").delete().eq("id", rid);
    await resetRemaining(admin(), w.memberships.P0, 50);
    await resetRemaining(admin(), w.memberships.P1, 50);
    report.directReservationUpdate = { movedToOtherCenter: !secMove.error && afterSec.class_id === w.classes["SEC-mon1900정규"].id, classMoved: !moved.error && (moved.data ?? []).length > 0, membershipSwapped: !swapped.error && (swapped.data ?? []).length > 0, afterMove, cancelOk: !canc.error, remAfterCancel, reviveAccepted: !revive.error && (revive.data ?? []).length > 0, afterRevive, remAfterRevive };
    stats.checks += 4;
    expect({ classMoved: !moved.error && (moved.data ?? []).length > 0, classNow: afterMove.class_id === okCls.id }).toEqual({ classMoved: false, classNow: true });
    expect({ membershipSwapped: !swapped.error && (swapped.data ?? []).length > 0 }).toEqual({ membershipSwapped: false });
    expect({ reviveAccepted: !revive.error && (revive.data ?? []).length > 0, statusNow: afterRevive.status }).toEqual({ reviveAccepted: false, statusNow: "cancelled" });
    void badTue;
  });

  step("7e. 회원이 관리자 전용 예약 RPC(manager_book_member / admin_assign_reservation)를 직접 호출해도 거부된다", async () => {
    await asA();
    const cls = w.classes["mon2000정규"];
    const b1 = await supabase.rpc("manager_book_member", { p_class_id: cls.id, p_profile_id: w.state.memberProfileId, p_membership_id: w.memberships.P1, p_deduct: true });
    const b2 = await supabase.rpc("admin_assign_reservation", { p_class_id: cls.id, p_profile_id: w.state.memberProfileId, p_assignment_type: "member_pass", p_membership_id: w.memberships.P1, p_reason_code: "other", p_reason_detail: "QA", p_force_capacity: false });
    const rows = await reservationsFor(w.state.memberProfileId, [cls.id]);
    for (const r of rows) await deleteRes(r.id);
    await resetRemaining(admin(), w.memberships.P1, 50);
    report.memberCallsManagerRpc = { manager_book_member: b1.error?.message ?? "OK(!)", admin_assign_reservation: b2.error?.message ?? "OK(!)" };
    stats.checks += 3;
    expect({ b1: !!b1.error, b2: !!b2.error, rows: rows.length }).toEqual({ b1: true, b2: true, rows: 0 });
  });

  // ───────────────────────── 8. 구매 시 요일/시간 선택(주문 경로) 변조 ─────────────────────────
  step("8. 주문 생성 시 규칙에 없는 요일/시간/누락 선택은 서버가 거부한다(P13 상품)", async () => {
    await asA();
    const base = { centerId: w.state.centerId, productId: w.products.P13.id, productName: w.products.P13.name, amount: 10000, payMethod: "direct", discountAmount: 0, autoBook: false, pointsUsed: 0 } as const;
    const attempt = async (extra: { selectedDayOfWeek?: number | null; selectedStartTime?: string | null }) => {
      try { const id = await createOrder({ ...base, ...extra }); w.tracker.add("orders", id); return { ok: true, id }; } catch (e) { return { ok: false, msg: (e as Error).message }; }
    };
    const tue = await attempt({ selectedDayOfWeek: 2, selectedStartTime: "20:00" });        // 규칙에 없는 요일
    const mon21 = await attempt({ selectedDayOfWeek: 1, selectedStartTime: "21:00" });      // 규칙에 없는 시간
    const monNoTime = await attempt({ selectedDayOfWeek: 1, selectedStartTime: null });     // 시간 누락
    const none = await attempt({});                                                          // 선택 없음
    const wed = await attempt({ selectedDayOfWeek: 3, selectedStartTime: "19:00" });        // 유효(수 19:00)
    stats.checks += 5;
    report.orderTamper = { tue: tue.ok, mon21: mon21.ok, monNoTime: monNoTime.ok, none: none.ok, wedValid: wed.ok };
    expect({ tue: tue.ok, mon21: mon21.ok, monNoTime: monNoTime.ok, none: none.ok, wed: wed.ok }).toEqual({ tue: false, mon21: false, monNoTime: false, none: false, wed: true });
    // 유효 주문으로 발급되면 bound=수 19:00 → 수 19:00 정규만 가능
    await asMgr();
    const done = await updateOrderStatus((wed as { id: string }).id, "done");
    const memId = done!.membershipId as string;
    w.tracker.add("memberships", memId);
    const mrow = (await admin().from("memberships").select("bound_day_of_week, bound_start_time").eq("id", memId).single()).data as DbRow;
    await asA();
    const mine: Mismatch[] = [];
    const prof = w.state.memberProfileId;
    for (const k of ["wed1900정규", "wed2030정규", "mon1900정규", "mon2000정규", "tue1900정규"]) {
      const c = w.classes[k];
      const expected = principleAllows(rulesOf(PRODUCTS.find((p) => p.key === "P13")!.rules), { dow: mrow.bound_day_of_week as number | null, time: String(mrow.bound_start_time).slice(0, 5) }, c.facts);
      const res = await reserve(c.id, prof, memId);
      cmp("P13-wed", k, "principle==server", expected, res.ok, mine);
      if (res.ok) await deleteRes(res.reservationId);
    }
    await resetRemaining(admin(), memId, 50);
    expect({ dow: mrow.bound_day_of_week as number | null, time: String(mrow.bound_start_time).slice(0, 5) }).toEqual({ dow: 3, time: "19:00" });
    expect(mine).toEqual([]);
  });

  step("8b. 지급(manager_grant_product) 경로: 규칙에 없는 bound 요일을 지급할 수 있는가(사용 불가능한 수강권 발급 방지) — 관찰", async () => {
    await asMgr();
    const g = await supabase.rpc("manager_grant_product", { p_center_id: w.state.centerId, p_profile_id: w.state.memberProfileId, p_product_id: w.products.P12.id, p_price: 0, p_pay_method: "service", p_bound_day_of_week: 2 });   // 화요일: P12 규칙엔 월/수만 있음
    if (!g.error) w.tracker.add("memberships", (g.data as { membership_id: string }).membership_id);
    report.grantUnrulableDay = { accepted: !g.error, message: g.error?.message ?? null };
    await asA();
    expect(g.error === null || typeof g.error.message === "string").toBe(true);   // 관찰 항목: 결과는 보고서에 기록(MEDIUM 후보)
  });

  // ───────────────────────── 9. 규칙 변경 / 판매정지 / soft delete 이후의 기존 구매자 ─────────────────────────
  step("9. 예약조건 변경 후 기존 구매자: UI(후보)와 서버가 항상 같은 규칙(live rules)을 따른다 — 정책: 구매 당시 snapshot 없음", async () => {
    await asA();
    const prod = await newProduct("CHG", [{ dow: 1, time: "19:00", title: "정규반" }]);
    const memId = await insertMembership(admin(), w, { productId: prod.id, productName: prod.name });
    const ks = ["mon1900정규", "wed2030정규", "mon2000정규"];
    const ids = ks.map((k) => w.classes[k].id);
    const phase = async (label: string, rules: RuleSpec[]) => {
      const ui = await uiUsable(ids, w.state.memberProfileId, asA);
      const mine: Mismatch[] = [];
      for (const k of ks) {
        const c = w.classes[k];
        const res = await reserve(c.id, w.state.memberProfileId, memId);
        cmp(`CHG:${label}`, k, "principle(live)==server", principleAllows(rulesOf(rules), { dow: null, time: null }, c.facts), res.ok, mine);
        cmp(`CHG:${label}`, k, "ui==server", ui.get(c.id)?.has(memId) ?? false, res.ok, mine);
        if (res.ok) await deleteRes(res.reservationId);
      }
      await resetRemaining(admin(), memId, 50);
      return mine;
    };
    const before = await phase("before", [{ dow: 1, time: "19:00", title: "정규반" }]);
    await replaceRules(admin(), w, prod.id, [{ dow: 3, time: "20:30", title: "정규반" }]);   // 월 19:00 삭제 + 수 20:30 추가(관리자 조작과 동일)
    const after = await phase("after", [{ dow: 3, time: "20:30", title: "정규반" }]);
    report.ruleChange = { policy: "live rules(snapshot 컬럼 없음)", beforeMismatches: before.length, afterMismatches: after.length };
    expect([...before, ...after]).toEqual([]);
  });

  step("9b. 판매정지(is_on_sale=false)·soft delete(is_active=false) 이후: 기존 보유자는 규칙대로 계속 예약 가능, 신규 구매/지급은 막힌다", async () => {
    await asA();
    const prod = await newProduct("SALE", [{ dow: 1, time: "19:00", title: "정규반" }], false, { price: 10000, onSale: true });
    const memId = await insertMembership(admin(), w, { productId: prod.id, productName: prod.name });
    const okCls = w.classes["mon1900정규"], badCls = w.classes["mon2000정규"];
    const probe = async () => {
      const a = await reserve(okCls.id, w.state.memberProfileId, memId); await deleteRes(a.reservationId);
      const b = await reserve(badCls.id, w.state.memberProfileId, memId); await deleteRes(b.reservationId);
      await resetRemaining(admin(), memId, 50);
      return { allowedClass: a.ok, disallowedClass: b.ok };
    };
    const buy = async () => {
      try { const id = await createOrder({ centerId: w.state.centerId, productId: prod.id, productName: prod.name, amount: 10000, payMethod: "direct", discountAmount: 0, autoBook: false, pointsUsed: 0 }); w.tracker.add("orders", id); return true; } catch { return false; }
    };
    const baseline = { sale: await probe(), purchasable: await buy() };
    await admin().from("products").update({ is_on_sale: false }).eq("id", prod.id);
    const stopped = { sale: await probe(), purchasable: await buy() };
    await admin().from("products").update({ is_on_sale: true, is_active: false }).eq("id", prod.id);
    const deleted = { sale: await probe(), purchasable: await buy() };
    await asMgr();
    const grant = await supabase.rpc("manager_grant_product", { p_center_id: w.state.centerId, p_profile_id: w.state.memberProfileId, p_product_id: prod.id, p_price: 0, p_pay_method: "service" });
    if (!grant.error) w.tracker.add("memberships", (grant.data as { membership_id: string }).membership_id);
    await asA();
    report.productLifecycle = { baseline, stopped, deleted, grantAfterDelete: grant.error?.message ?? "OK(!)" };
    stats.checks += 9;
    expect(baseline).toEqual({ sale: { allowedClass: true, disallowedClass: false }, purchasable: true });
    expect(stopped).toEqual({ sale: { allowedClass: true, disallowedClass: false }, purchasable: false });
    expect(deleted).toEqual({ sale: { allowedClass: true, disallowedClass: false }, purchasable: false });
    expect(grant.error).not.toBeNull();
  });

  // ───────────────────────── 10. 정원/대기/중복/동시성/취소 복구 ─────────────────────────
  step("10a. 중복 예약: 같은 수업 두 번(순차) → 두 번째 거부, 차감은 1회", async () => {
    await asA();
    const cls = w.classes["thu1900정규"];
    const mem = w.memberships.P0;
    await resetRemaining(admin(), mem, 50);
    const r1 = await reserve(cls.id, w.state.memberProfileId, mem);
    const r2 = await reserve(cls.id, w.state.memberProfileId, mem);
    const rows = await reservationsFor(w.state.memberProfileId, [cls.id]);
    const rem = await remainingOf(mem);
    await deleteRes(r1.reservationId); await resetRemaining(admin(), mem, 50);
    stats.checks += 4;
    expect({ r1: r1.ok, r2: r2.ok, rows: rows.length, rem }).toEqual({ r1: true, r2: false, rows: 1, rem: 49 });
  });

  step("10b. 동시 요청: 같은 회원·수업·수강권 동시에 4번 → 정확히 1건, 차감 1회", async () => {
    await asA();
    const cls = w.classes["sat1000정규"];
    const mem = w.memberships.P0;
    await resetRemaining(admin(), mem, 50);
    const rs = await Promise.all([1, 2, 3, 4].map(() => reserve(cls.id, w.state.memberProfileId, mem)));
    const rows = await reservationsFor(w.state.memberProfileId, [cls.id]);
    const rem = await remainingOf(mem);
    for (const r of rows) await deleteRes(r.id);
    await resetRemaining(admin(), mem, 50);
    const okCount = rs.filter((r) => r.ok).length;
    report.concurrentSame = { okCount, rows: rows.length, remainingAfter: rem };
    stats.checks += 3;
    expect({ okCount, rows: rows.length, rem }).toEqual({ okCount: 1, rows: 1, rem: 49 });
  });

  step("10c. 동시 요청: remaining=1인 수강권으로 서로 다른 수업 3곳 동시 → 성공 1건, 잔여 0(음수/이중 차감 없음)", async () => {
    await asA();
    const mem = w.memberships.P0;
    const ks = ["sat1630정규", "sun0710정규", "sun1130정규"];
    await resetRemaining(admin(), mem, 1);
    const rs = await Promise.all(ks.map((k) => reserve(w.classes[k].id, w.state.memberProfileId, mem)));
    const rows = await reservationsFor(w.state.memberProfileId, ks.map((k) => w.classes[k].id));
    const rem = await remainingOf(mem);
    for (const r of rows) await deleteRes(r.id);
    await resetRemaining(admin(), mem, 50);
    const okCount = rs.filter((r) => r.ok).length;
    report.concurrentRemaining1 = { okCount, rows: rows.length, remainingAfter: rem };
    stats.checks += 3;
    expect({ okCount, rows: rows.length, rem }).toEqual({ okCount: 1, rows: 1, rem: 0 });
  });

  step("10d. 정원 1: 여유 → confirmed, 가득 → 대기 미사용 센터는 거부 / 대기 사용 시 waitlisted(횟수 미차감)", async () => {
    if (!hasB) return;
    const cap1 = await createClass(admin(), w, "CAP1", { dow: 3, time: "19:00", name: "정규반", weeksAhead: 0 }, { capacity: 1, minDaysAhead: 2 });
    const memB = await insertMembership(admin(), w, { profileId: w.bProfileId, productId: w.products.P0.id, productName: `${w.products.P0.name} (B cap1)` });
    await asA();
    const first = await reserve(cap1.id, w.state.memberProfileId, w.memberships.P0);
    await asB();
    const noWl = await reserve(cap1.id, w.bProfileId, memB);
    const bRowsNoWl = await reservationsFor(w.bProfileId, [cap1.id]);
    await admin().from("center_settings").update({ waitlist_weekly_limit: 3 }).eq("center_id", w.state.centerId);
    w.extra.waitlistSettingTouched = true;
    const wl = await reserve(cap1.id, w.bProfileId, memB);
    const bRows = await reservationsFor(w.bProfileId, [cap1.id]);
    const remB = await remainingOf(memB);
    report.waitlist = { first: first.status, noWaitlistRejected: !noWl.ok, bRowsWhenRejected: bRowsNoWl.length, waitlisted: wl.status, remainingBAfterWait: remB, consumedFlag: bRows[0]?.membership_consumed };
    await asA();
    const confirmed = (await admin().from("reservations").select("id").eq("class_id", cap1.id).in("status", ["confirmed", "attended"])).data ?? [];
    stats.checks += 6;
    expect({ first: first.status, noWl: noWl.ok, rowsRej: bRowsNoWl.length, wl: wl.status, remB, confirmed: confirmed.length }).toEqual({ first: "confirmed", noWl: false, rowsRej: 0, wl: "waitlisted", remB: 50, confirmed: 1 });
    for (const r of await reservationsFor(w.bProfileId, [cap1.id])) await deleteRes(r.id);
    await deleteRes(first.reservationId);
    await resetRemaining(admin(), w.memberships.P0, 50);
    await admin().from("center_settings").update({ waitlist_weekly_limit: 0 }).eq("center_id", w.state.centerId);
    w.extra.waitlistSettingTouched = false;
  });

  step("10e. 취소 후 횟수 복구: 예약 N-1 → 취소 N, 같은 예약 두 번 취소해도 N+1이 되지 않는다", async () => {
    await asA();
    const cls = w.classes["fri1940정규"];
    const mem = w.memberships.P0;
    await resetRemaining(admin(), mem, 20);
    const r = await reserve(cls.id, w.state.memberProfileId, mem);
    const afterReserve = await remainingOf(mem);
    const c1 = await supabase.rpc("cancel_reservation", { p_reservation_id: r.reservationId });
    const afterCancel = await remainingOf(mem);
    const c2 = await supabase.rpc("cancel_reservation", { p_reservation_id: r.reservationId });
    const afterCancel2 = await remainingOf(mem);
    // 관리자 배정 예약(manager_book_member, 차감) → admin_cancel_reservation 두 번 — 복구는 1회만
    await asMgr();
    const bk = await supabase.rpc("manager_book_member", { p_class_id: cls.id, p_profile_id: w.state.memberProfileId, p_membership_id: mem, p_deduct: true });
    const adminResId = (await reservationsFor(w.state.memberProfileId, [cls.id])).find((x) => x.status === "confirmed")?.id as string | undefined;
    const remR2 = await remainingOf(mem);
    const a1 = await supabase.rpc("admin_cancel_reservation", { p_reservation_id: adminResId, p_cancel_reason: "QA" });
    const remA1 = await remainingOf(mem);
    const a2 = await supabase.rpc("admin_cancel_reservation", { p_reservation_id: adminResId, p_cancel_reason: "QA" });
    const remA2 = await remainingOf(mem);
    await asA();
    for (const x of await reservationsFor(w.state.memberProfileId, [cls.id])) await deleteRes(x.id);
    await resetRemaining(admin(), mem, 50);
    report.cancelRestore = { afterReserve, afterCancel, secondCancelError: !!c2.error, afterCancel2, remR2, remA1, secondAdminCancelError: !!a2.error, remA2, c1err: c1.error?.message ?? null, a1err: a1.error?.message ?? null };
    stats.checks += 7;
    expect({ afterReserve, afterCancel, afterCancel2, remR2, remA1, remA2, bookErr: bk.error?.message ?? null }).toEqual({ afterReserve: 19, afterCancel: 20, afterCancel2: 20, remR2: 19, remA1: 20, remA2: 20, bookErr: null });
  });

  // ───────────────────────── 11. KST 요일/자정 경계 ─────────────────────────
  step("11. KST 자정 경계: 월 00:10(=UTC 일요일)/일 23:50 수업이 KST 요일로 판정되고, UTC로 읽은 가짜 규칙에는 매칭되지 않는다", async () => {
    await asA();
    const km = await newProduct("KMON", [{ dow: 1, time: "00:10", title: "경계반" }]);
    const ks = await newProduct("KSUN", [{ dow: 0, time: "23:50", title: "경계반" }]);
    const ku = await newProduct("KUTC", [{ dow: 0, time: "15:10", title: "경계반" }, { dow: 0, time: "14:50", title: "경계반" }, { dow: 1, time: "23:50", title: "경계반" }]);
    const mm = await insertMembership(admin(), w, { productId: km.id, productName: km.name });
    const ms = await insertMembership(admin(), w, { productId: ks.id, productName: ks.name });
    const mu = await insertMembership(admin(), w, { productId: ku.id, productName: ku.name });
    const mon = w.classes["mon0010경계"], sun = w.classes["sun2350경계"];
    const cases: [string, string, typeof mon, boolean][] = [["KMON", mm, mon, true], ["KMON", mm, sun, false], ["KSUN", ms, sun, true], ["KSUN", ms, mon, false], ["KUTC", mu, mon, false], ["KUTC", mu, sun, false]];
    const mine: Mismatch[] = [];
    for (const [pk, memId, c, expected] of cases) {
      const res = await reserve(c.id, w.state.memberProfileId, memId);
      const elig = await supabase.rpc("is_membership_eligible_for_class", { p_membership_id: memId, p_class_id: c.id });
      cmp(pk, c.facts.time, "principle==server", expected, res.ok, mine);
      cmp(pk, c.facts.time, "eligible rpc==server", res.ok, elig.data === true, mine);
      if (res.ok) await deleteRes(res.reservationId);
    }
    for (const m of [mm, ms, mu]) await resetRemaining(admin(), m, 50);
    expect(mine).toEqual([]);
  });

  // ───────────────────────── 12. 비가시성(중간 점검) ─────────────────────────
  step("12. 실행 중간에도 QA 센터/상품/수업은 anon과 storefront RPC에 노출되지 않는다", async () => {
    const c = anon();
    const centers = [w.state.centerId, w.secondaryCenterId];
    for (const id of centers) {
      expect((await c.from("centers").select("id").eq("id", id)).data ?? []).toHaveLength(0);
      expect((await c.from("products").select("id").eq("center_id", id)).data ?? []).toHaveLength(0);
      expect((await c.from("classes").select("id").eq("center_id", id)).data ?? []).toHaveLength(0);
      const rpc = await c.rpc("fetch_public_storefront_products", { p_center_id: id });
      expect(rpc.data ?? []).toHaveLength(0);
    }
    const all = await c.rpc("fetch_public_storefront_products", { p_center_id: null });
    const ours = new Set(w.tracker.list("products"));
    expect(((all.data ?? []) as Array<{ id: string }>).some((p) => ours.has(p.id))).toBe(false);
    stats.checks += 11;
  });
});
