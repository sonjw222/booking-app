/*
  매니저 - 매출 관리
  - 결제 등록 (분할결제: 카드/현금/이체/포인트, 매출구분, 미수금)
  - 매출 조회 (기간별 합계, 구분별·수단별 집계, 목록)
*/

import { omitKeys } from "./objectUtil";
import { pendingRequest } from "./grantRequest";
import type { CountTier } from "./selectableCount";
import { supabase } from "./supabaseClient";
import { one, queryOf, rowsOf } from "./embed";

// payments 조회 행(임베드는 런타임상 객체/null — lib/embed.ts 참고).
interface PaymentDbRow {
  id: string; sale_type: string; card_amount: number; cash_amount: number; transfer_amount: number; point_amount: number;
  direct_amount: number | null; total_amount: number; unpaid_amount: number; paid_at: string; memo: string | null;
  profiles: { name: string } | null; accounts: { name: string } | null; memberships: { product_name: string } | null;
}
interface PointTxDbRow {
  id: string; profile_id: string; amount: number; reason: string; created_at: string; profiles: { name: string } | null;
}
// products 조회 행(컬럼 폴백으로 select 문자열이 동적 — 구버전 DB에는 일부 열이 없다).
interface SaleProductDbRow {
  id: string; name: string; price: number; total_count: number | null; product_kind: string | null; unlimited?: boolean | null;
  sizes?: string[] | null; is_on_sale?: boolean | null;
  weekday_selectable?: boolean | null; time_selectable?: boolean | null; purchase_count_selectable?: boolean | null;
}

export const SALE_TYPE_LABEL: Record<string, string> = {
  new: "신규결제",
  renew: "재결제",
  trial: "체험",
  upgrade: "업그레이드",
  refund: "환불",
  unpaid_pay: "미수금 결제",
  transfer_fee: "양도수수료",
  service: "서비스(무상 지급)",
};

export const METHOD_LABEL: Record<string, string> = {
  card: "카드",
  cash: "현금",
  transfer: "계좌이체",
  point: "포인트",
  direct: "직접결제",
};

export type PaymentInput = {
  centerId: string;
  profileId: string;
  membershipId?: string | null;
  // 상품을 선택하면 그 상품으로 수강권(memberships)을 새로 발급하고 결제에 연결
  productId?: string | null;
  productName?: string | null;
  productCount?: number | null;
  validDays?: number | null;
  // 추가 상품(대여·물품 등)도 함께 발급 (선택)
  extraProducts?: { id: string; name: string; count: number | null; unlimited: boolean }[];
  saleType: string;
  cardAmount: number;
  cashAmount: number;
  transferAmount: number;
  pointAmount: number;
  unpaidAmount: number;
  trainerAccountId?: string | null;
  paidAt: string;      // "2026-07-18"
  memo?: string;
};

export type PaymentRow = {
  id: string;
  profileName: string;
  saleType: string;
  productName: string | null;
  cardAmount: number;
  cashAmount: number;
  transferAmount: number;
  pointAmount: number;
  directAmount: number;
  totalAmount: number;
  unpaidAmount: number;
  trainerName: string | null;
  paidAt: string;
  paidAtFull: string;   // 시·분 포함 (상세 표시용)
  memo: string | null;
};

export type RevenueSummary = {
  totalSales: number;        // 순매출 (환불 반영)
  totalUnpaid: number;       // 미수금 합계
  byMethod: Record<string, number>;   // 결제수단별
  bySaleType: Record<string, number>; // 매출구분별
  bySaleTypeCount: Record<string, number>; // 매출구분별 건수 (서비스처럼 항상 0원인 구분은 금액 대신 건수로 표시)
  count: number;
};

const KST_DATE = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
});
// 결제 상세용 (시·분까지)
const KST_DATETIME = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hour12: false,
});

// 결제 등록
export async function registerPayment(p: PaymentInput): Promise<{ replayed: boolean }> {
  const total =
    p.cardAmount + p.cashAmount + p.transferAmount + p.pointAmount;
  const isRefund = p.saleType === "refund";
  // 환불이면 합계를 음수로 저장 (매출 집계에서 자동 차감됨)
  const signedTotal = isRefund ? -Math.abs(total) : total;
  // P2-45 fix(2026-09-19): 환불이어도 이 4개 컬럼엔 그동안 양수 그대로 저장돼
  // "결제수단별" 합계(summarize()의 byMethod, manager_dashboard_summary RPC의
  // byMethod 둘 다 이 컬럼들을 그대로 SUM)가 환불을 전혀 반영하지 못했다(총
  // 매출은 total_amount가 이미 음수라 정상, 결제수단별만 어긋남 — QA P2-45).
  // total_amount와 동일한 부호 규칙을 적용해 SUM(card_amount) 등이 자동으로
  // 환불을 차감하도록 한다.
  const sign = isRefund ? -1 : 1;
  const signedCard = sign * Math.abs(p.cardAmount);
  const signedCash = sign * Math.abs(p.cashAmount);
  const signedTransfer = sign * Math.abs(p.transferAmount);
  const signedPoint = sign * Math.abs(p.pointAmount);

  const once = await registerPaymentOnce(p, { total: signedTotal, card: signedCard, cash: signedCash, transfer: signedTransfer, point: signedPoint });
  if (once) return once;

  // 상품이 선택됐고 환불이 아니면 → 수강권(memberships) 새로 발급
  let membershipId = p.membershipId ?? null;
  if (p.productId && p.saleType !== "refund") {
    const days = p.validDays && p.validDays > 0 ? p.validDays : 60;
    const expires = new Date();
    expires.setDate(expires.getDate() + days);
    const { data: mem, error: memErr } = await supabase
      .from("memberships")
      .insert({
        profile_id: p.profileId,
        center_id: p.centerId,
        product_id: p.productId,
        product_name: p.productName ?? "수강권",
        pass_type: "count",
        total_count: p.productCount ?? null,
        remaining_count: p.productCount ?? null,
        expires_at: expires.toISOString().slice(0, 10),
        status: "active",
      })
      .select("id")
      .single();
    if (memErr) throw new Error("수강권 발급에 실패했어요: " + memErr.message);
    membershipId = mem.id;
  }

  // 추가 상품(대여·물품 등)도 발급 (환불 아닐 때)
  if (p.extraProducts && p.extraProducts.length > 0 && p.saleType !== "refund") {
    const expires = new Date();
    expires.setDate(expires.getDate() + (p.validDays && p.validDays > 0 ? p.validDays : 60));
    const rows = p.extraProducts.map((g) => ({
      profile_id: p.profileId,
      center_id: p.centerId,
      product_id: g.id,
      product_name: g.name,
      pass_type: "count",
      total_count: g.unlimited ? null : g.count,
      remaining_count: g.unlimited ? null : g.count,
      expires_at: expires.toISOString().slice(0, 10),
      status: "active",
    }));
    const { error: gErr } = await supabase.from("memberships").insert(rows);
    if (gErr) throw new Error("상품 발급에 실패했어요: " + gErr.message);
  }

  const { error } = await supabase.from("payments").insert({
    center_id: p.centerId,
    profile_id: p.profileId,
    membership_id: membershipId,
    sale_type: p.saleType,
    revenue_category: "membership",
    card_amount: signedCard,
    cash_amount: signedCash,
    transfer_amount: signedTransfer,
    point_amount: signedPoint,
    total_amount: signedTotal,
    unpaid_amount: p.unpaidAmount,
    trainer_account_id: p.trainerAccountId ?? null,
    paid_at: p.paidAt,
    memo: p.memo ?? null,
    status: "paid",
  });
  if (error) throw new Error("결제 등록에 실패했어요: " + error.message);
  return { replayed: false };
}

// 발급+매출을 한 트랜잭션·한 번만(register_payment_once). 함수가 없으면 null → 기존 2단계 경로.
async function registerPaymentOnce(p: PaymentInput, amount: { total: number; card: number; cash: number; transfer: number; point: number }): Promise<{ replayed: boolean } | null> {
  const issue = p.saleType !== "refund";
  const expires = new Date();
  expires.setDate(expires.getDate() + (p.validDays && p.validDays > 0 ? p.validDays : 60));
  const expiresAt = expires.toISOString().slice(0, 10);
  const memberships = !issue ? [] : [
    ...(p.productId ? [{ main: true, product_id: p.productId, product_name: p.productName ?? "수강권", total_count: p.productCount ?? null, expires_at: expiresAt }] : []),
    ...(p.extraProducts ?? []).map((g) => ({ main: false, product_id: g.id, product_name: g.name, total_count: g.unlimited ? null : g.count, expires_at: expiresAt })),
  ];
  const payment = {
    membership_id: p.membershipId ?? null, sale_type: p.saleType,
    card_amount: amount.card, cash_amount: amount.cash, transfer_amount: amount.transfer, point_amount: amount.point,
    total_amount: amount.total, unpaid_amount: p.unpaidAmount,
    trainer_account_id: p.trainerAccountId ?? null, paid_at: p.paidAt, memo: p.memo ?? null,
  };
  const request = pendingRequest(["payment", p.centerId, p.profileId, payment, memberships.map((m) => ({ ...m, expires_at: null }))]);
  const { data, error } = await supabase.rpc("register_payment_once", {
    p_request_id: request.id, p_center_id: p.centerId, p_profile_id: p.profileId, p_payment: payment, p_memberships: memberships,
  });
  if (!error) { request.settle(); return { replayed: !!(data as { replayed?: boolean } | null)?.replayed }; }
  if (!error.code) throw new Error(GRANT_RETRY_SAFE);
  request.settle();
  if (isMissingRpc(error)) return null;
  throw new Error("결제 등록에 실패했어요: " + error.message);
}

// 회원 상세 화면(app/manager/members)에서 매니저가 주문 없이 바로 수강권/상품을
// 지급한다 — "서비스로 준다" 같은 상황을 위한 것(2026-09-08 요청). 결제 등록
// (registerPayment)과 달리 상품의 실제 만료 설정(무제한권/시즌권/기간)을 반영한다
// (fulfill_order() SQL의 계산 로직을 그대로 옮김, add_product_expiry_options.sql 참고) —
// registerPayment는 이 컬럼들이 생기기 전에 만들어져서 항상 validDays(기본 60일)만 썼다.
export type GrantInput = {
  centerId: string;
  profileId: string;
  productId: string;
  productName: string;
  price: number;                                        // 0원 = 서비스
  payMethod: "card" | "cash" | "transfer" | "service";  // 0원일 때만 "service"
  memo?: string;
  trainerAccountId?: string | null;
  paidAt: string;
  // 2026-10-01(Batch C, C-10) — weekdaySelectable 상품을 관리자가 직접 발급할 때도
  // 요일/시간 귀속 없이 만들어지면 안 된다(구매 플로우와 동일한 누락 방지). 호출부
  // (app/manager/members)가 상품의 weekdaySelectable/timeSelectable을 보고 UI에서
  // 선택을 받아 여기로 넘긴다.
  boundDayOfWeek?: number | null;
  boundStartTime?: string | null;
  // 2026-10-01 — 상품(대여화 등)에 sizes가 정의돼 있으면 필수. memberships.selected_size에 저장된다.
  selectedSize?: string | null;
  // 2026-10-01 — 구매 횟수 선택형 상품만: 지급 횟수(범위는 서버가 검증). 고정 상품에는 넘기지 않는다(서버가 거부).
  selectedCount?: number | null;
};

// 2026-10-01 — 지급은 서버 원자 RPC(manager_grant_product, add_manager_grant_product_rpc.sql)가 담당한다:
// 권한/같은 센터/사이즈/요일·시간/판매수량 검증 + memberships·payments를 한 트랜잭션으로 생성(goods는 revenue_category 'etc').
// RPC가 아직 없는 환경(SQL 미적용)에서만 아래 레거시 2단계 경로로 폴백한다.
// 결과를 알 수 없을 때(응답 유실)의 안내. 서버에 멱등 함수가 있으면 다시 눌러도 두 번 지급되지 않는다.
export const GRANT_RESULT_UNKNOWN = "응답을 받지 못했어요. 이미 지급됐을 수 있으니 회원의 보유 수강권과 매출을 확인한 뒤 다시 시도해주세요.";
export const GRANT_RETRY_SAFE = "응답을 받지 못했어요. 같은 내용으로 다시 누르면 중복 없이 처리 결과를 확인해요.";

const isMissingRpc = (e: { code?: string; message?: string }) =>
  e.code === "PGRST202" || e.code === "42883" || /Could not find the function/i.test(e.message ?? "");

// replayed=true: 앞선 요청이 이미 처리돼 이번에는 새로 발급하지 않았다.
export async function grantProductToMember(input: GrantInput): Promise<{ replayed: boolean }> {
  const params = {
    p_center_id: input.centerId,
    p_profile_id: input.profileId,
    p_product_id: input.productId,
    p_price: input.price,
    p_pay_method: input.payMethod,
    p_memo: input.memo ?? null,
    p_paid_at: input.paidAt,
    p_trainer_account_id: input.trainerAccountId ?? null,
    p_bound_day_of_week: input.boundDayOfWeek ?? null,
    p_bound_start_time: input.boundStartTime ?? null,
    p_selected_size: input.selectedSize ?? null,
    p_selected_count: input.selectedCount ?? null,
  };
  const request = pendingRequest(["grant", { ...params, p_paid_at: null }]);
  const once = await supabase.rpc("manager_grant_product_once", { p_request_id: request.id, ...params });
  if (!once.error) { request.settle(); return { replayed: !!(once.data as { replayed?: boolean } | null)?.replayed }; }
  if (!once.error.code) throw new Error(GRANT_RETRY_SAFE);        // 같은 id 를 남겨 둔다
  request.settle();
  if (!isMissingRpc(once.error)) throw new Error(once.error.message.replace(/^.*?:\s*/, ""));

  // SQL 적용 전: 기존 경로(멱등성 없음).
  const { error: rpcErr } = await supabase.rpc("manager_grant_product", params);
  if (!rpcErr) return { replayed: false };
  // PostgREST/DB 가 응답했으면 code 가 있다. code 없이 실패한 것은 네트워크 단절·타임아웃이라 결과를 알 수 없다.
  if (!isMissingRpc(rpcErr) && !rpcErr.code) throw new Error(GRANT_RESULT_UNKNOWN);
  if (!isMissingRpc(rpcErr)) throw new Error(rpcErr.message.replace(/^.*?:\s*/, ""));
  // 레거시 2단계 경로는 선택형 횟수를 알지 못한다 — 1회 가격으로 잘못 지급되지 않게 막는다.
  if (input.selectedCount != null) throw new Error("구매 횟수 선택형 상품은 DB 업데이트(add_manager_grant_product_rpc.sql) 적용 후 지급할 수 있어요");
  await grantProductToMemberLegacy(input);
  return { replayed: false };
}
async function grantProductToMemberLegacy(input: GrantInput): Promise<void> {
  const { data: product, error: prodErr } = await supabase
    .from("products")
    .select("product_kind, unlimited, unlimited_pass, total_count, expiry_mode, expiry_days, expiry_date")
    .eq("id", input.productId)
    .single();
  if (prodErr || !product) throw new Error("상품 정보를 불러오지 못했어요: " + (prodErr?.message ?? ""));

  const isUnlimited = product.product_kind === "goods" ? !!product.unlimited : !!product.unlimited_pass;
  const totalCount = isUnlimited ? null : product.total_count;
  let expiresAt: string | null = null;
  if (product.expiry_mode === "date" && product.expiry_date) {
    expiresAt = product.expiry_date;
  } else if (product.expiry_mode === "days") {
    const d = new Date();
    d.setDate(d.getDate() + (product.expiry_days ?? 0));
    expiresAt = d.toISOString().slice(0, 10);
  } // expiry_mode === "none" → null(무제한)

  const membershipRow: Record<string, unknown> = {
    profile_id: input.profileId,
    center_id: input.centerId,
    product_id: input.productId,
    product_name: input.productName,
    pass_type: "count",
    total_count: totalCount,
    remaining_count: totalCount,
    expires_at: expiresAt,
    status: "active",
    bound_day_of_week: input.boundDayOfWeek ?? null,
    bound_start_time: input.boundStartTime ?? null,
    selected_size: input.selectedSize ?? null,
  };
  let { data: mem, error: memErr } = await supabase.from("memberships").insert(membershipRow).select("id").single();
  if (memErr?.code === "42703") {
    // 2026-10-01(Batch C) — add_weekday_time_fixed_memberships.sql / selected_size 미실행 환경 방어.
    const withoutWeekday = omitKeys(membershipRow, ["bound_day_of_week", "bound_start_time", "selected_size"]);
    ({ data: mem, error: memErr } = await supabase.from("memberships").insert(withoutWeekday).select("id").single());
  }
  if (memErr || !mem) throw new Error("수강권 발급에 실패했어요: " + (memErr?.message ?? "no data"));

  const { error: payErr } = await supabase.from("payments").insert({
    center_id: input.centerId,
    profile_id: input.profileId,
    membership_id: mem.id,
    sale_type: input.payMethod === "service" ? "service" : "new",
    revenue_category: product.product_kind === "goods" ? "etc" : "membership",
    card_amount: input.payMethod === "card" ? input.price : 0,
    cash_amount: input.payMethod === "cash" ? input.price : 0,
    transfer_amount: input.payMethod === "transfer" ? input.price : 0,
    point_amount: 0,
    total_amount: input.price,
    unpaid_amount: 0,
    trainer_account_id: input.trainerAccountId ?? null,
    paid_at: input.paidAt,
    memo: input.memo ?? null,
    status: "paid",
  });
  if (payErr) {
    // 결제 기록이 실패하면 방금 만든 수강권도 되돌린다 — 이 함수는 RPC가 아니라
    // 클라이언트에서 두 테이블에 순서대로 insert하는 구조라 DB 트랜잭션으로 묶이지
    // 않는다. 롤백 안 하면 결제 기록 없이 수강권만 무상으로 남는 사고가 남(실제로
    // sale_type='service'가 아직 DB에 없어서 이 경로로 QA 중 재현됨, 2026-09-08).
    await supabase.from("memberships").delete().eq("id", mem.id);
    throw new Error("결제/지급 기록에 실패해서 발급도 취소했어요: " + payErr.message);
  }
}

// 미수금 회수 — 원래 결제 행의 unpaid_amount를 차감하고, 회수 내역은 그 행과 연결된
// 새 결제(sale_type="unpaid_pay")로 남긴다(add_payments_unpaid_link.sql). 예전엔 이
// 연결이 없어 나중에 돈을 받아도 "이번 달 미수금 합계"가 줄지 않는 문제가 있었다
// (2026-09-06 UX 감사).
export async function collectUnpaidPayment(input: {
  originalPaymentId: string;
  cardAmount: number; cashAmount: number; transferAmount: number; pointAmount: number;
  paidAt: string; memo?: string;
}): Promise<void> {
  const { error } = await supabase.rpc("collect_unpaid_payment", {
    p_original_payment_id: input.originalPaymentId,
    p_card_amount: input.cardAmount,
    p_cash_amount: input.cashAmount,
    p_transfer_amount: input.transferAmount,
    p_point_amount: input.pointAmount,
    p_paid_at: input.paidAt,
    p_memo: input.memo ?? null,
  });
  if (error) throw new Error(error.message.replace(/^.*?:\s*/, ""));
}

// 기간별 결제 목록
export async function fetchPayments(
  centerId: string,
  fromDate: string,
  toDate: string
): Promise<PaymentRow[]> {
  // PERF-042: PostgREST 기본 max-rows(보통 1000)에 걸려 기간 결제가 1000건을 넘으면 요약이 조용히 잘릴 수 있어
  // (서버 설정은 NOT VERIFIED) .range() 페이지 반복으로 전부 가져온다. 1000건 이하이면 요청 1회로 기존과 동일.
  // 페이지 사이 순서가 흔들리지 않도록 동률 보조 정렬(id)을 추가했다.
  const PAGE_SIZE = 1000;
  const data: PaymentDbRow[] = [];
  for (let start = 0; ; start += PAGE_SIZE) {
  const { data: page, error } = await supabase
    .from("payments")
    .select(`
      id, sale_type, card_amount, cash_amount, transfer_amount, point_amount, direct_amount,
      total_amount, unpaid_amount, paid_at, memo,
      profiles(name),
      accounts(name),
      memberships(product_name)
    `)
    .eq("center_id", centerId)
    // P2-45 fix(2026-09-19): 아래 두 조건 모두 manager_dashboard_summary() RPC
    // (add_manager_dashboard_summary_draft_proposed.sql)와 기준을 맞춘 것 —
    // 이전엔 여기(클라이언트 집계)만 기준이 달라 같은 기간의 "총 매출"이
    // 홈 대시보드의 "이번 달 매출"과 어긋났다(QA P2-45).
    // (1) mock 결제(payment_provider='mock', 결제 테스트 전용) 제외 — RPC는
    //     원래부터 제외해왔는데 여기만 빠져 있었다. payment_provider는 대부분의
    //     실결제에서 NULL이라(직접 확인) 단순 .neq()를 쓰면 SQL 3치 논리상
    //     "NULL <> 'mock'"이 NULL로 평가돼 정상 결제 행까지 전부 걸러진다
    //     (실제로 이 버그로 결제 내역이 통째로 사라지는 걸 재현·확인함) — RPC의
    //     "is distinct from" 의미를 PostgREST에서 그대로 살리려면 NULL 허용을
    //     명시해야 한다.
    .or("payment_provider.is.null,payment_provider.neq.mock")
    // (2) 하한을 KST 자정 기준으로 명시 — 기존엔 순수 날짜 문자열이라 timestamptz
    //     비교 시 UTC 자정으로 해석돼, KST 00:00~09:00 사이에 발생한 결제가 하루
    //     앞당겨져(그 날짜 조회에서 누락) 집계됐다. 상한은 원래부터 "+09:00"이
    //     붙어 있어 문제없었다(하한만 짝이 안 맞았음).
    .gte("paid_at", fromDate + "T00:00:00+09:00")
    .lte("paid_at", toDate + "T23:59:59+09:00")
    .order("paid_at", { ascending: false })
    .order("id", { ascending: false })
    .range(start, start + PAGE_SIZE - 1);
  if (error) throw new Error("매출 내역을 불러오지 못했어요: " + error.message);
  data.push(...rowsOf<PaymentDbRow>(page));
  if (!page || page.length < PAGE_SIZE) break;
  }

  return data.map((r) => ({
    id: r.id,
    profileName: r.profiles?.name ?? "(회원)",
    saleType: r.sale_type,
    productName: r.memberships?.product_name ?? null,
    cardAmount: r.card_amount,
    cashAmount: r.cash_amount,
    transferAmount: r.transfer_amount,
    pointAmount: r.point_amount,
    directAmount: r.direct_amount ?? 0,
    totalAmount: r.total_amount,
    unpaidAmount: r.unpaid_amount,
    trainerName: r.accounts?.name ?? null,
    paidAt: KST_DATE.format(new Date(r.paid_at)),
    paidAtFull: KST_DATETIME.format(new Date(r.paid_at)),
    memo: r.memo,
  }));
}

// 집계 (목록에서 계산 — 별도 쿼리 없이)
export function summarize(rows: PaymentRow[]): RevenueSummary {
  const s: RevenueSummary = {
    totalSales: 0, totalUnpaid: 0, byMethod: {}, bySaleType: {}, bySaleTypeCount: {}, count: rows.length,
  };
  for (const r of rows) {
    s.totalSales += r.totalAmount;
    s.totalUnpaid += r.unpaidAmount;
    s.byMethod.card = (s.byMethod.card ?? 0) + r.cardAmount;
    s.byMethod.cash = (s.byMethod.cash ?? 0) + r.cashAmount;
    s.byMethod.transfer = (s.byMethod.transfer ?? 0) + r.transferAmount;
    s.byMethod.point = (s.byMethod.point ?? 0) + r.pointAmount;
    s.byMethod.direct = (s.byMethod.direct ?? 0) + (r.directAmount ?? 0);
    s.bySaleType[r.saleType] = (s.bySaleType[r.saleType] ?? 0) + r.totalAmount;
    s.bySaleTypeCount[r.saleType] = (s.bySaleTypeCount[r.saleType] ?? 0) + 1;
  }
  return s;
}

// 결제 등록 화면용: 센터 회원 목록 (이름/프로필)
export async function fetchCenterMembersForPayment(
  centerId: string
): Promise<{ profileId: string; name: string }[]> {
  const { data, error } = await supabase
    .from("center_members")
    .select("profile_id, profiles(name)")
    .eq("center_id", centerId);
  if (error) throw new Error("회원 목록을 불러오지 못했어요: " + error.message);
  return (data ?? []).map((r) => ({
    profileId: r.profile_id,
    name: one<{ name: string }>(r.profiles)?.name ?? "(이름 없음)",
  }));
}

// 담당 강사 선택용: 센터 스태프 목록
export async function fetchCenterStaffForPayment(
  centerId: string
): Promise<{ accountId: string; name: string }[]> {
  const { data, error } = await supabase
    .from("manager_centers")
    .select("account_id, accounts(name)")
    .eq("center_id", centerId)
    .eq("status", "active");
  if (error) throw new Error("강사 목록을 불러오지 못했어요: " + error.message);
  return (data ?? []).map((r) => ({
    accountId: r.account_id,
    name: one<{ name: string }>(r.accounts)?.name ?? "(이름 없음)",
  }));
}

export function won(n: number): string {
  return n.toLocaleString("ko-KR") + "원";
}

/* ============================================================
   지출 (expenses)
   ============================================================ */

export const EXPENSE_CATEGORIES = ["임대료", "강사료", "인건비", "비품", "마케팅", "공과금", "기타"];

export type ExpenseInput = {
  centerId: string;
  category: string;
  amount: number;
  spentAt: string;   // "2026-07-18"
  memo?: string;
};

export type ExpenseRow = {
  id: string;
  category: string;
  amount: number;
  spentAt: string;
  memo: string | null;
};

export async function registerExpense(e: ExpenseInput): Promise<void> {
  const { error } = await supabase.from("expenses").insert({
    center_id: e.centerId,
    category: e.category,
    amount: e.amount,
    spent_at: e.spentAt,
    memo: e.memo ?? null,
  });
  if (error) throw new Error("지출 등록에 실패했어요: " + error.message);
}

export async function fetchExpenses(centerId: string, fromDate: string, toDate: string): Promise<ExpenseRow[]> {
  const { data, error } = await supabase
    .from("expenses")
    .select("id, category, amount, spent_at, memo")
    .eq("center_id", centerId)
    .gte("spent_at", fromDate)
    .lte("spent_at", toDate)
    .order("spent_at", { ascending: false });
  if (error) throw new Error("지출 내역을 불러오지 못했어요: " + error.message);
  return (data ?? []).map((r) => ({
    id: r.id, category: r.category, amount: r.amount,
    spentAt: r.spent_at, memo: r.memo,
  }));
}

export async function deleteExpense(id: string): Promise<void> {
  const { error } = await supabase.from("expenses").delete().eq("id", id);
  if (error) throw new Error("지출 삭제에 실패했어요: " + error.message);
}

// 지출 합계 + 카테고리별
export function summarizeExpenses(rows: ExpenseRow[]): { total: number; byCategory: Record<string, number> } {
  const r = { total: 0, byCategory: {} as Record<string, number> };
  for (const e of rows) {
    r.total += e.amount;
    r.byCategory[e.category] = (r.byCategory[e.category] ?? 0) + e.amount;
  }
  return r;
}

/* ============================================================
   포인트 (point_transactions)
   ============================================================ */

export type PointInput = {
  centerId: string;
  profileId: string;
  amount: number;    // 적립 +, 사용 -
  reason?: string;
};

export type PointRow = {
  id: string;
  profileId: string;
  profileName: string;
  amount: number;
  balanceAfter: number;   // 이 거래 직후 그 회원의 잔여 포인트
  reason: string | null;
  createdAt: string;
};

export async function registerPoint(p: PointInput): Promise<void> {
  const { error } = await supabase.from("point_transactions").insert({
    center_id: p.centerId,
    profile_id: p.profileId,
    amount: p.amount,
    reason: p.reason ?? null,
  });
  if (error) throw new Error("포인트 등록에 실패했어요: " + error.message);
}

export async function fetchPoints(centerId: string): Promise<PointRow[]> {
  // 버그 수정(2026-09-19) — 예전엔 .limit(300)만 걸어서, 센터의 누적 포인트 거래가
  // 300건을 넘으면 오래된 300건만 가져오고 그 뒤 모든 거래(최신 거래 포함)가 조회
  // 자체에서 통째로 빠졌다 — 화면에 최신 내역이 안 보이는 것은 물론, 남아있는
  // 300건만으로 누적 잔액(balanceAfter)을 계산해 잔액 자체도 틀리게 나왔다.
  // lib/classes.ts의 fetchClasses()/lib/reservations.ts와 동일한 .range() 페이지
  // 단위 반복 조회로 바꿔 전체 거래를 빠짐없이 가져온다.
  const rows: PointTxDbRow[] = [];
  const PAGE_SIZE = 1000;
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data: page, error } = await supabase
      .from("point_transactions")
      .select("id, profile_id, amount, reason, created_at, profiles(name)")
      .eq("center_id", centerId)
      .order("created_at", { ascending: true })   // 오래된 것부터 → 누적 잔액 계산
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error("포인트 내역을 불러오지 못했어요: " + error.message);
    rows.push(...rowsOf<PointTxDbRow>(page));
    if (!page || page.length < PAGE_SIZE) break;
  }

  // 회원별로 누적 잔액을 계산하면서 각 거래 직후 잔액을 기록
  const running: Record<string, number> = {};
  const asc: PointRow[] = rows.map((r) => {
    const pid = r.profile_id;
    running[pid] = (running[pid] ?? 0) + r.amount;
    return {
      id: r.id,
      profileId: pid,
      profileName: r.profiles?.name ?? "(회원)",
      amount: r.amount,
      balanceAfter: running[pid],
      reason: r.reason,
      createdAt: KST_DATE.format(new Date(r.created_at)),
    };
  });
  // 화면에는 최근 거래부터 보여줌
  return asc.reverse();
}

// 운영설정 "미수금 자동입력" 계산식(상품가 - 입력된 결제수단 합계, 0 미만이면 0) — 순수
// 함수로 분리해 단위 테스트로 검증한다.
export function computeAutoUnpaid(productPrice: number, paidAmount: number): number {
  return Math.max(0, productPrice - paidAmount);
}

// 결제 등록 시 선택할 수강권 상품 목록
export type SaleProduct = {
  id: string; name: string; price: number; totalCount: number | null; kind: "pass" | "goods"; unlimited: boolean;
  weekdaySelectable: boolean; timeSelectable: boolean; // Batch C, C-10 — 관리자 수동 발급에서도 선택을 받아야 함
  sizes: string[]; onSale: boolean;                     // 2026-10-01 — 상품 지급 시트의 사이즈 선택/판매중지 표시
  // 구매 횟수 선택형(add_selectable_count_pricing.sql): true면 countPrices(회차별 가격표)에 있는 회차만 지급할 수 있다.
  countSelectable: boolean; countPrices: CountTier[];
};

// 관리자 회원 상세 지급 시트용 상품 목록(2026-10-01). 수강권 지급은 판매중인 수강권(기존 정책 유지),
// 상품(goods) 지급은 활성 상품이면 판매중지여도 지급 가능(보상/서비스 목적).
export async function fetchGrantableProducts(centerId: string, kind: "pass" | "goods"): Promise<SaleProduct[]> {
  const base = "id, name, price, total_count, product_kind, unlimited, sizes, is_on_sale";
  const run = (cols: string) => {
    let q = supabase.from("products").select(cols).eq("center_id", centerId).eq("is_active", true);
    q = kind === "goods" ? q.eq("product_kind", "goods") : q.neq("product_kind", "goods").eq("is_on_sale", true);
    return q.order("created_at", { ascending: false });
  };
  // 컬럼 세트를 좁혀 가며 재시도(42703 = 미적용 SQL): 전체(선택형 포함) → 요일/시간 → 기본
  let data: SaleProductDbRow[] | null = null;
  let error: { code?: string; message: string } | null = null;
  for (const cols of [
    `${base}, weekday_selectable, time_selectable, purchase_count_selectable`,
    `${base}, weekday_selectable, time_selectable`,
    base,
  ]) {
    const res = await run(cols);
    ({ data, error } = queryOf<SaleProductDbRow>(res));
    if (error?.code !== "42703") break;
  }
  if (error) throw new Error("상품을 불러오지 못했어요: " + error.message);
  // 선택형 상품의 회차별 가격표를 한 번에 조회(테이블이 없거나 실패하면 빈 가격표 — 선택형은 지급 횟수 후보가 없어 지급이 막힌다)
  const tiersByProduct: Record<string, CountTier[]> = {};
  const selectableIds = (data ?? []).filter((p) => p.purchase_count_selectable).map((p) => p.id);
  if (selectableIds.length > 0) {
    const { data: tierRows, error: tierErr } = await supabase
      .from("product_count_prices").select("product_id, count, price").in("product_id", selectableIds);
    if (!tierErr) {
      for (const t of tierRows ?? []) (tiersByProduct[t.product_id] ??= []).push({ count: t.count, price: t.price });
      for (const id of Object.keys(tiersByProduct)) tiersByProduct[id].sort((a, b) => a.count - b.count);
    }
  }
  return (data ?? []).map((p) => ({
    id: p.id, name: p.name, price: p.price, totalCount: p.total_count,
    kind: p.product_kind === "goods" ? "goods" : "pass",
    unlimited: p.unlimited ?? false,
    weekdaySelectable: p.weekday_selectable ?? false,
    timeSelectable: p.time_selectable ?? false,
    sizes: Array.isArray(p.sizes) ? p.sizes : [],
    onSale: p.is_on_sale ?? true,
    countSelectable: p.purchase_count_selectable ?? false,
    countPrices: tiersByProduct[p.id] ?? [],
  }));
}

export async function fetchSaleProducts(centerId: string): Promise<SaleProduct[]> {
  const base = "id, name, price, total_count, product_kind, unlimited";
  const first = await supabase
    .from("products")
    .select(`${base}, weekday_selectable, time_selectable`)
    .eq("center_id", centerId)
    .eq("is_active", true)
    .eq("is_on_sale", true)
    .order("created_at", { ascending: false });
  let { data, error } = queryOf<SaleProductDbRow>(first);
  if (error?.code === "42703") {
    const fallback = await supabase
      .from("products")
      .select(base)
      .eq("center_id", centerId)
      .eq("is_active", true)
      .eq("is_on_sale", true)
      .order("created_at", { ascending: false });
    ({ data, error } = queryOf<SaleProductDbRow>(fallback));
  }
  if (error) throw new Error("상품을 불러오지 못했어요: " + error.message);
  return (data ?? []).map((p) => ({
    id: p.id, name: p.name, price: p.price, totalCount: p.total_count,
    kind: p.product_kind === "goods" ? "goods" : "pass",
    unlimited: p.unlimited ?? false,
    weekdaySelectable: p.weekday_selectable ?? false,
    timeSelectable: p.time_selectable ?? false,
    sizes: [], onSale: true,
    countSelectable: false, countPrices: [],
  }));
}

// 매출 CSV 내보내기 (항목 선택)
export function paymentsToCsv(rows: PaymentRow[], columns: string[]): string {
  const SALE_LABEL: Record<string, string> = { new: "신규", renew: "재등록", refund: "환불", extra: "추가" };
  const ALL: Record<string, { label: string; get: (r: PaymentRow) => string }> = {
    profileName: { label: "회원", get: (r) => r.profileName },
    saleType: { label: "구분", get: (r) => SALE_LABEL[r.saleType] ?? r.saleType },
    productName: { label: "상품/수강권", get: (r) => r.productName ?? "" },
    paidAt: { label: "결제일", get: (r) => r.paidAt },
    trainerName: { label: "담당", get: (r) => r.trainerName ?? "" },
    cardAmount: { label: "카드", get: (r) => String(r.cardAmount) },
    cashAmount: { label: "현금", get: (r) => String(r.cashAmount) },
    transferAmount: { label: "계좌이체", get: (r) => String(r.transferAmount) },
    pointAmount: { label: "포인트", get: (r) => String(r.pointAmount) },
    totalAmount: { label: "합계", get: (r) => String(r.totalAmount) },
    unpaidAmount: { label: "미수금", get: (r) => String(r.unpaidAmount) },
    memo: { label: "메모", get: (r) => r.memo ?? "" },
  };
  const cols = columns.filter((c) => ALL[c]);
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const header = cols.map((c) => esc(ALL[c].label)).join(",");
  const body = rows.map((r) => cols.map((c) => esc(ALL[c].get(r))).join(",")).join("\n");
  return "\uFEFF" + header + "\n" + body;
}

/*
  \uB9E4\uB2C8\uC800 \uB300\uC2DC\uBCF4\uB4DC \uC694\uC57D(P4) \u2014 manager_dashboard_summary() RPC \uD558\uB098\uB85C \uC11C\uBC84(SQL)\uC5D0\uC11C \uC9C1\uC811
  \uD569\uC0B0\uD55C\uB2E4. summarize()(\uC704)\uCC98\uB7FC \uD074\uB77C\uC774\uC5B8\uD2B8\uC5D0\uC11C fetch\uD55C \uD589\uC744 reduce\uD558\uC9C0 \uC54A\uB294 \uC774\uC720: \uACB0\uC81C
  \uAC74\uC218\uAC00 \uB9CE\uC740 \uC13C\uD130/\uAE30\uAC04\uC5D0\uC11C\uB294 PostgREST \uAE30\uBCF8 1000\uD589 \uC751\uB2F5 \uC81C\uD55C\uC5D0 \uAC78\uB9B4 \uC218 \uC788\uB2E4(\uC774 \uC800\uC7A5\uC18C\uAC00
  fetchClasses/fetchUsableMembershipsByClass\uC5D0\uC11C \uC774\uBBF8 \uC2E4\uC81C\uB85C \uACAA\uC740 \uAC83\uACFC \uAC19\uC740 \uC885\uB958\uC758 \uBB38\uC81C,
  \uC774\uBC88 \uC138\uC158\uC5D0\uC11C \uBC1C\uACAC\u00B7\uC218\uC815\uB428) \u2014 RPC \uC9D1\uACC4\uB294 \uC774 \uC704\uD5D8 \uC790\uCCB4\uAC00 \uC5C6\uB2E4.
  Mock(\uD14C\uC2A4\uD2B8) \uACB0\uC81C\uB294 RPC \uC548\uC5D0\uC11C payment_provider='mock' \uC870\uAC74\uC73C\uB85C \uD56D\uC0C1 \uC81C\uC678\uB41C\uB2E4(\uC2E4\uC81C
  \uB9E4\uCD9C\uACFC \uD63C\uB3D9 \uAE08\uC9C0 \uC694\uAD6C\uC0AC\uD56D).
*/
export type DashboardSummary = {
  todayRevenue: number;
  monthRevenue: number;
  periodRevenue: number;
  periodPaymentCount: number;
  periodMembershipRevenue: number;
  periodGoodsRevenue: number;
  unpaidTotal: number;
  byMethod: { card: number; cash: number; transfer: number; point: number };
  daily: { date: string; revenue: number }[];
};

export async function fetchDashboardSummary(
  centerId: string, fromDate: string, toDate: string
): Promise<DashboardSummary> {
  const { data, error } = await supabase.rpc("manager_dashboard_summary", {
    p_center_id: centerId, p_from: fromDate, p_to: toDate,
  });
  if (error) throw new Error("\uB9E4\uCD9C \uD1B5\uACC4\uB97C \uBD88\uB7EC\uC624\uC9C0 \uBABB\uD588\uC5B4\uC694: " + error.message);
  return data as DashboardSummary;
}
