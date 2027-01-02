/*
  운영 장부 CSV(예약·출석, 수강권 현황). 읽기 전용 — 접근 통제는 RLS, 화면 권한 게이트는 안내용.
  전화번호 등 연락처는 넣지 않는다. 일부만 받아오면 파일을 만들지 않는다(fetchAllPages 가 오류를 던짐).
*/
import { supabase } from "./supabaseClient";
import { fetchAllPages } from "./memberList";
import { one, pageOf } from "./embed";
import { toCsv } from "./csv";

export const LEDGER_EXPORT_ENABLED = process.env.NEXT_PUBLIC_LEDGER_EXPORT_ENABLED === "true";
export const MAX_LEDGER_DAYS = 366;

const STATUS_LABEL: Record<string, string> = {
  confirmed: "예약", waitlisted: "대기", cancelled: "취소", attended: "출석", no_show: "노쇼",
};
const PASS_STATUS_LABEL: Record<string, string> = {
  active: "사용 중", expired: "만료", paused: "정지", refunded: "환불", transferred: "양도", revoked: "회수",
};

const kst = (iso: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" }).format(new Date(iso));

/** from~to(KST 날짜, 양끝 포함)를 조회용 [시작, 다음날 0시) 로 바꾼다. */
export function kstRange(from: string, to: string): { start: string; end: string } {
  const a = Date.parse(`${from}T00:00:00+09:00`), b = Date.parse(`${to}T00:00:00+09:00`);
  if (Number.isNaN(a) || Number.isNaN(b)) throw new Error("기간을 선택해주세요");
  if (b < a) throw new Error("끝 날짜가 시작 날짜보다 빨라요");
  if ((b - a) / 86_400_000 + 1 > MAX_LEDGER_DAYS) throw new Error("한 번에 1년까지 내보낼 수 있어요");
  return { start: new Date(a).toISOString(), end: new Date(b + 86_400_000).toISOString() };
}

export type ReservationRow = {
  id: string; status: string;
  classes: unknown; profiles: unknown; memberships: unknown;
};
export type PassRow = {
  id: string; product_name: string | null; total_count: number | null; remaining_count: number | null;
  starts_at: string | null; expires_at: string | null; status: string; profiles: unknown;
};
export type Ledger = { csv: string; count: number; summary: string };

export function reservationsLedger(rows: ReservationRow[]): Ledger {
  const items = rows.map((r) => {
    const c = one<{ title: string; start_time: string }>(r.classes);
    return {
      at: c?.start_time ?? "", title: c?.title ?? "", status: STATUS_LABEL[r.status] ?? r.status,
      name: one<{ name: string }>(r.profiles)?.name ?? "", pass: one<{ product_name: string }>(r.memberships)?.product_name ?? "",
    };
  }).sort((a, b) => a.at.localeCompare(b.at) || a.title.localeCompare(b.title) || a.name.localeCompare(b.name));
  const totals = new Map<string, number>();
  for (const i of items) totals.set(i.status, (totals.get(i.status) ?? 0) + 1);
  return {
    csv: toCsv(["수업 일시", "수업", "회원", "상태", "사용 수강권"], items.map((i) => [i.at ? kst(i.at) : "", i.title, i.name, i.status, i.pass])),
    count: items.length,
    summary: [...totals].map(([k, v]) => `${k} ${v}`).join(" · "),
  };
}

export function passesLedger(rows: PassRow[], today: string): Ledger {
  const items = rows.map((r) => ({
    name: one<{ name: string }>(r.profiles)?.name ?? "", r,
    daysLeft: r.expires_at ? Math.round((Date.parse(r.expires_at) - Date.parse(today)) / 86_400_000) : null,
  })).sort((a, b) => a.name.localeCompare(b.name) || String(a.r.expires_at).localeCompare(String(b.r.expires_at)));
  return {
    csv: toCsv(["회원", "수강권", "전체 횟수", "남은 횟수", "시작일", "만료일", "만료까지(일)", "상태"],
      items.map(({ name, r, daysLeft }) => [name, r.product_name, r.total_count, r.remaining_count, r.starts_at, r.expires_at, daysLeft, PASS_STATUS_LABEL[r.status] ?? r.status])),
    count: items.length,
    summary: `사용 중 ${items.filter((i) => i.r.status === "active").length}`,
  };
}

export async function buildReservationsLedger(centerId: string, from: string, to: string): Promise<Ledger> {
  const { start, end } = kstRange(from, to);
  const rows = await fetchAllPages<ReservationRow>(
    (a, b, wantCount) => pageOf<ReservationRow>(supabase.from("reservations")
      .select("id, status, classes!inner(title, start_time, center_id), profiles(name), memberships(product_name)", wantCount ? { count: "exact" } : undefined)
      .eq("classes.center_id", centerId).gte("classes.start_time", start).lt("classes.start_time", end)
      .order("id").range(a, b)),
    { key: (r) => r.id, errorLabel: "예약 장부를 불러오지 못했어요" },
  );
  return reservationsLedger(rows);
}

export async function buildPassesLedger(centerId: string, today: string): Promise<Ledger> {
  const rows = await fetchAllPages<PassRow>(
    (a, b, wantCount) => pageOf<PassRow>(supabase.from("memberships")
      .select("id, product_name, total_count, remaining_count, starts_at, expires_at, status, profiles(name)", wantCount ? { count: "exact" } : undefined)
      .eq("center_id", centerId).order("id").range(a, b)),
    { key: (r) => r.id, errorLabel: "수강권 현황을 불러오지 못했어요" },
  );
  return passesLedger(rows, today);
}
