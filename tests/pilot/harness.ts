// 파일럿 시나리오 공용 도구. db() = service_role(픽스처 준비·원본 대조 전용), as() = 실제 로그인 사용자(앱 lib 가 쓰는 세션).
import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { CFG, SERVICE_KEY, SUPABASE_URL } from "../../scripts/pilot-qa/env.mjs";
import { supabase } from "../../lib/supabaseClient";
import { invalidateMyAccountIdCache } from "../../lib/authAccount";

export const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

export function sql(q: string): string {
  return execFileSync("docker", ["exec", "-i", CFG.dbContainer, "psql", "-U", "postgres", "-h", "127.0.0.1", "-At", "-F", "|", "-v", "ON_ERROR_STOP=1"], { input: q }).toString().trim();
}

export async function as(email: string) {
  const { error } = await supabase.auth.signInWithPassword({ email, password: CFG.password });
  if (error) throw new Error(`login ${email}: ${error.message}`);
  invalidateMyAccountIdCache();
}

export async function must<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<NonNullable<T>> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as NonNullable<T>;
}

// 실패해야 하는 호출: 오류 메시지를 돌려주고, 성공하면 null.
export async function errorOf(p: Promise<unknown>): Promise<string | null> {
  try { await p; return null; } catch (e) { return e instanceof Error ? e.message : String(e); }
}

const STATE = "test-results/pilot/state.json";
export const saveState = (s: unknown) => { mkdirSync("test-results/pilot", { recursive: true }); writeFileSync(STATE, JSON.stringify(s, null, 1)); };
export const loadState = <T,>(): T | null => (existsSync(STATE) ? (JSON.parse(readFileSync(STATE, "utf8")) as T) : null);

export const kstDate = (offsetDays = 0) => new Date(Date.now() + 9 * 3600_000 + offsetDays * 86400_000).toISOString().slice(0, 10);

// 지금부터 hoursAhead 시간 뒤 시작하는 1시간 수업의 KST 날짜/시각(ClassInput 형식).
export function slot(hoursAhead: number) {
  const s = new Date(Date.now() + 9 * 3600_000 + hoursAhead * 3600_000);
  const e = new Date(s.getTime() + 50 * 60_000);
  return { date: s.toISOString().slice(0, 10), start: s.toISOString().slice(11, 16), end: e.toISOString().slice(11, 16) };
}
export const remaining = (membershipId: string) => sql(`select coalesce(remaining_count::text,'null') from memberships where id='${membershipId}'`);
export const membershipOf = (profileId: string, centerId: string) =>
  sql(`select id from memberships where profile_id='${profileId}' and center_id='${centerId}' and status='active' order by issued_at limit 1`);
export const reservationOf = (classId: string, profileId: string) =>
  sql(`select id from reservations where class_id='${classId}' and profile_id='${profileId}' order by created_at desc limit 1`);
