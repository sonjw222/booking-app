/*
  통합 테스트 공용 헬퍼.
  - app이 실제로 쓰는 lib/supabaseClient.ts의 싱글턴 클라이언트를 그대로 재사용한다.
    (lib/orders.ts, lib/payments/*가 전부 이 싱글턴에 하드와이어링돼 있어서, 실제 코드를
    그대로 통합 테스트하려면 이 클라이언트로 로그인 상태를 만들어야 한다.)
  - 계정 A/B는 매번 새로 만들지 않고 get-or-create: 로그인 시도 → 실패하면 가입 → 그래도
    accounts/profiles 행이 없으면 그때 채워 넣는다.
  - 싱글턴이 하나뿐이라 동시에 두 계정 세션을 들고 있을 수 없으므로, 두 사용자가 필요한
    테스트(본인 소유 검증)는 signOut → signIn으로 "순서대로 전환"하는 방식을 쓴다.
*/

import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "../../lib/supabaseClient";
import { testMembershipExpiryDate } from "../helpers/fixtureDates";

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `통합 테스트에 필요한 환경변수 ${name}가 없습니다. .env.test.local(로컬) 또는 ` +
        `GitHub Actions Secrets(CI)에 설정해주세요 — 템플릿: .env.test.local.example`
    );
  }
  return value;
}

export const TEST_CENTER_ID = requireEnv("TEST_CENTER_ID");
export const TEST_PRODUCT_ID = requireEnv("TEST_PRODUCT_ID");

export type TestUser = {
  accountId: string;
  profileId: string;
};

type AccountRow = { id: string };
type ProfileRow = { id: string };

/*
  supabase-js의 GoTrueClient는 signOut()이 signInWithPassword()의 세션 저장(_saveSession)
  중간에 끼어들면 "commit guard"로 그 저장을 되돌리는 로직이 내부에 있다(auth-js 소스의
  _saveSession/_removeSession 주석 참고) — 즉 같은 client 인스턴스에서 signOut/signIn이
  겹쳐 호출되면 "방금 로그인했는데 세션이 없다"는 상태가 실제로 발생할 수 있다. 이 저장소의
  모든 통합 테스트 파일이 하나의 supabase 싱글턴(lib/supabaseClient.ts)을 공유하는 구조상
  (그래야 lib/orders.ts 등 실제 앱 코드를 그대로 테스트할 수 있음 — 위 파일 상단 설명 참고),
  파일 간 완전한 격리 대신 "auth를 바꾸는 모든 호출을 한 번에 하나씩만 실행되게" 직렬화해
  이 race 자체를 원천 차단한다.
*/
let authMutex: Promise<unknown> = Promise.resolve();
function withAuthLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = authMutex.then(fn, fn);
  authMutex = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

// ---- 테스트 계정 세션 캐시(파일 간 공유) -------------------------------------------------------------
// 통합 테스트 파일은 각자 모듈 인스턴스(= 별도 supabase 싱글턴)를 가지므로, 로그인 결과를 파일 간에 재사용하려면 프로세스 밖 저장소가 필요하다.
// 토큰은 테스트 전용 dev 계정의 것이며 OS 임시 폴더(0600)에만 쓰고 저장소에는 절대 들어가지 않는다. 대상 project ref별로 파일을 분리한다.
const SESSION_REUSE_MIN_TTL_S = 120;
type CachedSession = { access_token: string; refresh_token: string; expires_at: number };
function sessionCachePath(): string {
  const ref = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").match(/^https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1] ?? "unknown";
  return path.join(tmpdir(), `mwhabit-integration-sessions-${ref}.json`);
}
function readSessionCache(): Record<string, CachedSession> {
  try { const f = sessionCachePath(); return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {}; } catch { return {}; }
}
function writeSessionCache(key: string, session: { access_token: string; refresh_token: string; expires_at?: number }): void {
  try {
    const f = sessionCachePath(); const all = readSessionCache();
    all[key] = { access_token: session.access_token, refresh_token: session.refresh_token, expires_at: session.expires_at ?? Math.floor(Date.now() / 1000) + 3000 };
    writeFileSync(f, JSON.stringify(all), { mode: 0o600 }); chmodSync(f, 0o600);
  } catch { /* 캐시는 최적화일 뿐 — 실패해도 다음 호출이 password 로그인으로 폴백한다 */ }
}

// 계정이 없으면 생성하고, 있으면 재사용(get-or-create).
// 반환 후에는 supabase 싱글턴이 이 사용자로 로그인된 상태가 된다.
export async function switchToTestUser(emailEnvName: string, passwordEnvName: string): Promise<TestUser> {
  return withAuthLock(async () => {
    const email = requireEnv(emailEnvName);
    const password = requireEnv(passwordEnvName);

    // [2026-10-07 auth 호출 정상화] 예전에는 호출마다 signOut({scope:'local'}) + signInWithPassword를 했다. signOut은 scope가 local이어도
    // 서버의 해당 session을 폐기하고(/auth/v1/logout), 매번의 password 로그인은 /auth/v1/token?grant_type=password
    // (기본 150회/5분, burst ≈30)를 소모해 통합 스위트 한 번에 ~250회 → 429(over_request_rate_limit)가 났다.
    // 이제: ① 같은 계정의 유효한 세션이 있으면(프로세스·파일 간 공유 캐시) setSession으로 싱글턴에 장착하고 /token을 호출하지 않는다
    //       ② 없거나 만료 임박/폐기됐으면 그때만 password 로그인 ③ 로그인 전 서버 logout은 하지 않는다(공유 세션을 죽이지 않음).
    // 실제 사용자 JWT를 그대로 쓰므로 authenticated/anon 경계(RLS) 검증은 그대로다.
    let userId: string | null = null;
    const cacheKey = email.toLowerCase();
    const cached = readSessionCache()[cacheKey];
    if (cached && cached.expires_at - Date.now() / 1000 > SESSION_REUSE_MIN_TTL_S) {
      const set = await supabase.auth.setSession({ access_token: cached.access_token, refresh_token: cached.refresh_token });
      if (!set.error && set.data.user && set.data.session) userId = set.data.user.id;
    }
    if (!userId) {
      const signIn = await supabase.auth.signInWithPassword({ email, password });
      if (!signIn.error && signIn.data.user && signIn.data.session) {
        userId = signIn.data.user.id;
        writeSessionCache(cacheKey, signIn.data.session);
      } else if (signIn.error && (signIn.error.status === 429 || (signIn.error as { code?: string }).code === "over_request_rate_limit")) {
        // rate limit이면 signUp 폴백은 의미가 없고(같은 제한/422로 원인을 가린다) 원인만 명확히 알린다.
        throw new Error(`테스트 계정(${email}) 로그인 실패: Auth rate limit(${(signIn.error as { code?: string }).code ?? signIn.error.status}) — 세션 캐시를 쓰는데도 발생하면 호출 패턴을 점검하세요`);
      } else {
        const signUp = await supabase.auth.signUp({ email, password });
        if (signUp.error) {
          throw new Error(`테스트 계정(${email}) 준비 실패(signUp): ${signUp.error.message}`);
        }
        if (!signUp.data.user || !signUp.data.session) {
          throw new Error(
            `테스트 계정(${email})이 생성됐지만 로그인 세션이 없습니다. Supabase Auth의 ` +
              `"Confirm email"이 켜져 있으면 가입 직후 바로 로그인할 수 없습니다. 개발 프로젝트에서 ` +
              `이 옵션을 끄거나, 이미 이메일 인증이 끝난 계정 정보를 ${emailEnvName}/${passwordEnvName}에 지정해주세요.`
          );
        }
        userId = signUp.data.user.id;
        writeSessionCache(cacheKey, signUp.data.session);
      }
    }

    // signIn/signUp 응답의 user/session 필드로 로그인 결과를 이미 검사했다(위 if문).
    // 여기서 추가로 supabase.auth.getUser()를 다시 호출해 재검증하는 방식은 시도해봤지만,
    // 그 호출이 내부적으로 클라이언트의 "현재 세션" 상태를 다시 읽어오는 과정에서 방금 끝난
    // signIn의 내부 상태 반영과 타이밍이 어긋나 "Auth session missing!"을 던지는 새로운
    // flake를 만들어냈다(admin-assignment-security.test.ts에서 재현 확인). signIn/signUp이
    // 이미 반환한 session이 신뢰 가능한 결과이므로 추가 네트워크 재검증 없이 그대로 사용한다.

    const accountRes = await supabase.from("accounts").select("id").eq("auth_id", userId).maybeSingle();
    if (accountRes.error) throw new Error(`accounts 조회 실패: ${accountRes.error.message}`);
    let account = accountRes.data as AccountRow | null;
    if (!account) {
      const inserted = await supabase
        .from("accounts")
        .insert({ auth_id: userId, name: "통합테스트계정", is_member: true })
        .select("id")
        .single();
      if (inserted.error) throw new Error(`accounts 생성 실패: ${inserted.error.message}`);
      account = inserted.data as AccountRow;
    }

    // is_primary=true로 좁혀서 조회한다 — 계정 하나에 여러 profiles가 있을 수 있는데(회원이
    // 추가 프로필을 만들거나, 테스트가 "수강권 0건 상태"를 만들려고 추가 프로필을 임시로
    // 만드는 경우 등), account_id만으로 조회하면 행이 2개 이상일 때 .maybeSingle()이 예외를
    // 던져 이 계정으로 로그인하는 모든 테스트/E2E setup이 통째로 깨진다(실제로 재현됨 — 다른
    // 테스트가 만든 추가 프로필이 정리되기 전에 남아있던 상태에서). is_primary가 대표 프로필을
    // 가리키는 유일한 방법이라 이걸로 좁힌다.
    const profileRes = await supabase.from("profiles").select("id").eq("account_id", account.id).eq("is_primary", true).maybeSingle();
    if (profileRes.error) throw new Error(`profiles 조회 실패: ${profileRes.error.message}`);
    let profile = profileRes.data as ProfileRow | null;
    if (!profile) {
      const inserted = await supabase
        .from("profiles")
        .insert({ account_id: account.id, name: "통합테스트", is_primary: true })
        .select("id")
        .single();
      if (inserted.error) throw new Error(`profiles 생성 실패: ${inserted.error.message}`);
      profile = inserted.data as ProfileRow;
    }

    return { accountId: account.id, profileId: profile.id };
  });
}

// afterAll 등에서 세션을 정리할 때도 signOut()이 다른 곳에서 진행 중인 switchToTestUser()의
// signIn과 겹치지 않도록 같은 잠금을 통해 실행한다(위 withAuthLock 설명 참고).
export async function signOutTestSession(): Promise<void> {
  await withAuthLock(async () => {
    // 서버 logout(/auth/v1/logout)은 scope가 local이어도 이 계정의 session을 폐기해, 파일 간에 공유하는 세션 캐시(위 switchToTestUser 주석)를 죽인다.
    // 그래서 "이 Node 클라이언트의 로컬 세션만" 지운다(auth-js의 _removeSession; 없는 버전이면 기존 signOut local로 폴백).
    const auth = supabase.auth as unknown as { _removeSession?: () => Promise<void> };
    if (typeof auth._removeSession === "function") await auth._removeSession();
    else await supabase.auth.signOut({ scope: "local" });
  });
}

export type OrderRow = {
  id: string;
  status: "pending" | "paid" | "cancelled" | "done";
  payment_provider: string | null;
  pay_method: string | null;
  amount: number;
  profile_id: string;
  product_id: string | null;
  paid_at: string | null;
};

export async function fetchOrderRow(orderId: string): Promise<OrderRow> {
  const { data, error } = await supabase
    .from("orders")
    .select("id, status, payment_provider, pay_method, amount, profile_id, product_id, paid_at")
    .eq("id", orderId)
    .single();
  if (error) throw new Error(`주문 조회 실패: ${error.message}`);
  return data as OrderRow;
}

export async function countMembershipsFor(profileId: string, productId: string): Promise<number> {
  const { count, error } = await supabase
    .from("memberships")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", profileId)
    .eq("product_id", productId);
  if (error) throw new Error(`memberships 카운트 실패: ${error.message}`);
  return count ?? 0;
}

export type MembershipRow = {
  id: string;
  status: string;
  total_count: number | null;
  remaining_count: number | null;
};

export async function fetchLatestMembership(profileId: string, productId: string): Promise<MembershipRow | null> {
  const { data, error } = await supabase
    .from("memberships")
    .select("id, status, total_count, remaining_count")
    .eq("profile_id", profileId)
    .eq("product_id", productId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`memberships 조회 실패: ${error.message}`);
  return data as MembershipRow | null;
}

export type PaymentRow = {
  id: string;
  membership_id: string | null;
  total_amount: number;
  status: string;
  pg_transaction_id: string | null;
};

export async function fetchPaymentByMembership(membershipId: string): Promise<PaymentRow | null> {
  const { data, error } = await supabase
    .from("payments")
    .select("id, membership_id, total_amount, status, pg_transaction_id")
    .eq("membership_id", membershipId)
    .maybeSingle();
  if (error) throw new Error(`payments 조회 실패: ${error.message}`);
  return data as PaymentRow | null;
}

/* ============================================================
   관리자 직접배치/무료 추가 배치 통합 테스트 전용 fixture 헬퍼
   - 테스트 센터 생성 → 그 센터에 로그인 사용자를 오너로 연결하는 과정은 "아직 그 센터의
     매니저가 아닌 계정"이 스스로를 매니저로 만드는 닭-달걀 문제라, 일반 로그인 사용자 client로는
     (운영 RLS 정책이 실제로 무엇이든) 안전하게 보장할 수 없다. centers RLS를 테스트 통과를 위해
     느슨하게 바꾸는 대신, 이 fixture 준비 단계만 서비스 역할 키를 쓰는 별도 관리자 client로
     RLS를 우회해서 처리한다 — 운영 RLS 정책 자체는 전혀 건드리지 않는다.
   - 서비스 역할 client는 아래 fixture 준비에만 쓴다: 테스트 센터 조회/생성,
     manager_centers 오너 역할 조회/생성. 그 외 실제로 검증 대상인 admin_assign_reservation/
     admin_cancel_reservation RPC 호출과 권한 테스트는 전부 로그인 사용자별 일반 client(위 supabase
     싱글턴, switchToTestUser가 세션을 바꿔가며 사용)로 실행한다 — 그래야 실제 RLS/권한 검증이
     의미가 있다.
   ============================================================ */

let adminClient: SupabaseClient | null = null;

// SUPABASE_SERVICE_ROLE_KEY(JWT)의 role claim만 읽어본다(서명 검증 없음 — 여기서는 "anon 키를
// 잘못 넣지 않았는지"를 가려내기 위한 진단 목적일 뿐, 실제 인증/보안 검증이 아니다. 실제 권한
// 경계는 항상 Supabase 서버가 그 키로 검증한다).
function decodeJwtRoleClaim(token: string): string | null {
  try {
    const payloadB64 = token.split(".")[1];
    if (!payloadB64) return null;
    const json = Buffer.from(payloadB64, "base64").toString("utf-8");
    const payload = JSON.parse(json);
    return typeof payload.role === "string" ? payload.role : null;
  } catch {
    return null;
  }
}

// 서비스 역할 키를 쓰는 fixture 전용 관리자 client (지연 생성).
// SUPABASE_SERVICE_ROLE_KEY가 없는 파일(예: 기존 결제 통합 테스트)은 이 함수를 아예 호출하지
// 않으므로 영향받지 않는다 — setup.ts 최상단에서 미리 requireEnv하지 않는 이유.
export function getFixtureAdminClient(): SupabaseClient {
  if (adminClient) return adminClient;
  const url = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
  const serviceRoleKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");

  // "centers new row violates row-level security policy" 같은 에러가 서비스 역할 client에서도
  // 계속 발생한다면, 코드가 일반 client로 새는 것이 아니라 이 값 자체가 진짜 service_role 키가
  // 아닐 가능성이 가장 크다(anon 키를 잘못 넣었거나, 다른 프로젝트의 키이거나). 여기서 role claim을
  // 먼저 확인해 그 경우 즉시 명확한 에러로 알려준다 — RLS 위반이라는 애매한 에러로 새지 않도록.
  const roleClaim = decodeJwtRoleClaim(serviceRoleKey);
  if (roleClaim !== "service_role") {
    throw new Error(
      `SUPABASE_SERVICE_ROLE_KEY 값이 service_role 키가 아닌 것 같습니다 ` +
        `(JWT의 role claim: ${roleClaim ?? "확인 불가(JWT 형식이 아님)"}). ` +
        `Supabase 대시보드 → Project Settings → API → "service_role secret"에서 정확한 값을 ` +
        `다시 복사해 등록해주세요(anon key와 혼동하기 쉽습니다). ` +
        `이 검사를 통과하지 못하면 fixture용 관리자 client를 만들지 않고 여기서 즉시 중단합니다.`
    );
  }

  adminClient = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return adminClient;
}

// service_role로 실행했는데도 실패하면 원인이 크게 둘로 갈린다:
//   1) "permission denied for table X" (Postgres 42501) — RLS가 아니라 그 테이블에 대한 SQL
//      GRANT 자체가 service_role에 없는 것. service_role은 RLS를 항상 우회하지만 GRANT는 별개다.
//   2) 그 외(RLS 관련 메시지 등) — 실제 에러 메시지를 그대로 보여준다.
// 여기서 바로 실행 가능한 GRANT 문을 안내해, "코드가 일반 client로 새는 건지" 다시 의심하지 않고
// 바로 원인(운영 Supabase 쪽 권한 설정)을 확인할 수 있게 한다.
export function describeAdminQueryError(table: string, error: { message: string; code?: string } | null | undefined): string {
  if (!error) return "원인 불명 (data 없음)";
  const isPermissionDenied = error.code === "42501" || /permission denied/i.test(error.message);
  if (isPermissionDenied) {
    return (
      `${error.message} — service_role이 "${table}" 테이블에 대한 SQL GRANT 자체가 없는 것으로 ` +
      `보입니다(RLS 문제 아님 — RLS는 service_role이 항상 우회하지만 테이블 GRANT는 별개입니다). ` +
      `Supabase SQL Editor에서 다음을 실행해 확인/복구해주세요: ` +
      `GRANT ALL ON TABLE ${table} TO service_role;`
    );
  }
  return error.message;
}

// 현재 로그인된 계정이 오너로 있는 센터를 재사용하거나, 없으면 새로 만들어 오너로 연결한다.
// RLS를 우회하는 서비스 역할 client로만 동작 — 일반 client는 전혀 쓰지 않는다.
// TEST-004(#45) 자기치유 스윕 — 공유 통합/E2E 테스트센터에 지나간(start_time이 과거인)
// classes가 계속 쌓이는 문제(근본 원인: CI가 테스트 도중 취소되면 그 파일의 afterAll이
// 실행되지 않아 만들어둔 class/reservation이 영구히 남음 — docs/TODO.md TEST-004 참고)를
// "한 곳"에서 방지한다. getOrCreateOwnedTestCenter()는 사실상 모든 통합 테스트 파일이
// beforeAll에서 정확히 한 번씩 호출하므로, 여기 붙여두면 파일마다 따로 정리 로직을 짤
// 필요 없이 스위트 전체가 자동으로 self-healing된다.
//
// 안전 근거:
//   1) 이 함수가 반환하는 센터는 전부 이름이 "통합테스트센터-%"인, 이 헬퍼 자신이 관리하는
//      전용 테스트 센터뿐이다(실제 운영 센터는 이 이름 패턴을 쓰지 않음) — 아래 sweep 함수
//      자체도 이 패턴과 일치하는 센터만 대상으로 삼도록 다시 한번 방어적으로 확인한다.
//   2) vitest.integration.config.ts가 fileParallelism:false라 테스트 파일이 항상 순차
//      실행된다 — 어떤 파일의 beforeAll(sweep 포함)이 실행되는 시점엔, 그 이전 파일은
//      이미 완전히 끝났거나(자기 정리 완료) CI 취소로 중간에 끊긴 상태(=지금 지워도 되는
//      상태)뿐이다. 같은 실행 안에서 "아직 진행 중인 다른 파일의 미래 class"를 실수로
//      지울 수 없는 구조.
//   3) start_time이 "지금부터 1시간 이상 과거"인 class만 대상으로 한다 — 이 스위트의 모든
//      테스트는 항상 가까운 미래 시각으로 class를 만들고 그 자리에서 바로 쓰므로, 정상
//      진행 중인 테스트의 class가 이 조건에 걸릴 일은 없다.
async function sweepStaleTestClasses(centerId: string, centerName: string): Promise<void> {
  if (!centerName.startsWith("통합테스트센터-")) return; // 방어적 재확인
  const admin = getFixtureAdminClient();
  const staleBefore = new Date(Date.now() - 3600 * 1000).toISOString();

  // Low-Egress Fix Batch(2026-09-11) — 방어적 상한. 정상 상태에선 이 헬퍼가 파일마다
  // 계속 스윕해 밀린 건이 거의 없지만(자기치유), 혹시 대량 backlog가 생겨도 한 번의
  // 호출이 그걸 전부 읽어오지 않게 한다 — 못 지운 나머지는 다음 호출(다음 테스트
  // 파일)에서 마저 처리된다(이미 "결국 다 지워진다"는 기존 전제 그대로, 한 번에
  // 처리하는 양만 상한을 둔 것).
  const { data: staleClasses, error: findErr } = await admin
    .from("classes")
    .select("id")
    .eq("center_id", centerId)
    .lt("start_time", staleBefore)
    .limit(1000);
  if (findErr) {
    // 스윕 실패는 이 테스트 실행 자체를 막을 이유가 아니다 — 다음 실행에서 다시 시도된다.
    return;
  }
  const ids = (staleClasses ?? []).map((c) => c.id as string);
  if (ids.length === 0) return;

  // PostgREST 요청 URL 길이 제한(실측 확인된 패턴, lib/reservations.ts와 동일 관례)을
  // 피하기 위해 청크 단위로 나눠 지운다.
  const CHUNK_SIZE = 150;
  for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
    const chunk = ids.slice(i, i + CHUNK_SIZE);
    await admin.from("reservations").delete().in("class_id", chunk);
    await admin.from("classes").delete().in("id", chunk);
  }
}

// P0-7 대응(docs/TODO.md) — 공유 통합테스트센터의 center_settings가 daily_book_limit_enabled
// 같은 값이 켜진 채로 반복 오염되는 문제. classes와 달리 center_settings는 "언제 바뀌었는지"를
// 알려주는 타임스탬프가 없어(단일 updated_at은 최근 정상 저장과 크래시로 인한 leftover를
// 구분 못함) sweepStaleTestClasses처럼 "오래된 것만" 골라 지울 수 없다 — 대신 이 함수가
// 호출되는 시점(각 통합 테스트 파일의 beforeAll)마다 매번 schema.sql 기본값으로 무조건
// 되돌린다. sweepStaleTestClasses와 동일한 안전 근거(이름 패턴 방어 확인 + vitest.integration.
// config.ts의 fileParallelism:false로 항상 순차 실행이라 이전 파일은 이미 끝났거나 CI 취소로
// 죽은 상태뿐)가 그대로 적용된다. 각 파일은 이 함수가 끝난 뒤 자신의 beforeAll에서
// fetchSettings()로 "원복할 기준값"을 다시 캡처하므로, 그 기준값 자체가 항상 기본값이 되어
// 이전 실행의 leftover가 다음 실행의 기준값으로 섞여 들어갈 일이 없다.
async function resetStaleTestCenterSettings(centerId: string, centerName: string): Promise<void> {
  if (!centerName.startsWith("통합테스트센터-")) return; // 방어적 재확인
  const admin = getFixtureAdminClient();
  // 스윕 실패(에러 반환이든 예외든)는 이 테스트 실행 자체를 막을 이유가 아니다 — 다음
  // 실행에서 다시 시도된다(sweepStaleTestClasses와 동일한 정책).
  try {
    await admin.from("center_settings").upsert({
      center_id: centerId,
      private_book_days_before: 1, private_book_time: "22:00",
      group_book_days_before: 1, group_book_time: "22:00",
      private_cancel_days_before: 1, private_cancel_time: "22:00",
      group_cancel_days_before: 1, group_cancel_time: "22:00",
      allow_same_day_booking: true, same_day_change_hours: 24, same_day_change_minutes: 0,
      autocancel_hours: 0, autocancel_minutes: 0,
      waitlist_auto_hours: 0, waitlist_auto_minutes: 0,
      waitlist_weekly_limit: 0,
      daily_book_limit_enabled: false, daily_book_limit: null,
      private_open_days_before: 60, private_open_time: "15:00",
      group_open_days_before: 60, group_open_time: "15:00",
      private_slot_unit: "30min",
      private_max_concurrent_enabled: false, private_max_concurrent: null,
      show_group_reserved_count: true, show_group_waitlist_count: true,
      use_inquiry_board: true, show_all_classes: true, use_locker: false,
      deduct_on_late_cancel: false, auto_unpaid_input: false, use_lounge: true,
      show_point_history: true,
    }, { onConflict: "center_id" });
  } catch {
    /* 무시 — 위 주석 참고 */
  }
}

// 테스트 전용 센터("통합테스트센터-*")는 승인(approved) + 내부 QA(is_internal) 상태여야 한다:
//  - reserve_class() 등이 승인되지 않은 센터를 거부("아직 승인되지 않은 센터예요"),
//  - confirm_test_payment(mock 결제)는 내부 QA 센터에서만 허용된다.
// 예전에는 오래 쓰던 공유 DB의 센터가 수동으로 승인돼 있어 드러나지 않았고, 새 dev 프로젝트(빈 DB)에서 처음 드러났다.
// 운영 정책/RLS는 바꾸지 않고 "테스트가 만든 센터의 fixture 상태"만 맞춘다.
async function ensureTestCenterIsInternal(admin: SupabaseClient, centerId: string): Promise<void> {
  const { data, error } = await admin.from("centers").select("is_internal").eq("id", centerId).single();
  if (error) throw new Error(`테스트 센터 상태 조회 실패: ${describeAdminQueryError("centers", error)}`);
  if (data.is_internal === true) return;
  // status는 건드리지 않는다(위 주석: 플랫폼 운영자 전용). is_internal만 보정한다.
  const { error: updErr } = await admin.from("centers").update({ is_internal: true }).eq("id", centerId);
  if (updErr) throw new Error(`테스트 센터 is_internal 보정 실패: ${describeAdminQueryError("centers", updErr)}`);
}

// 예전 형식 이름("통합테스트센터-<acct8>", id 접미사 없음)이면 센터 id 접미사를 붙여 유일하게 만든다(이름은 보호 필드가 아니다). status는 건드리지 않는다.
async function ensureTestCenterNameIsUnique(admin: SupabaseClient, centerId: string, currentName: string, accountId: string): Promise<void> {
  if (currentName !== `통합테스트센터-${accountId.slice(0, 8)}`) return;
  const { error } = await admin.from("centers").update({ name: `${currentName}-${centerId.slice(0, 8)}` }).eq("id", centerId);
  if (error) throw new Error(`테스트 센터 이름 보정 실패: ${describeAdminQueryError("centers", error)}`);
}

export async function getOrCreateOwnedTestCenter(manager: TestUser): Promise<string> {
  const admin = getFixtureAdminClient();

  // Low-Egress Fix Batch(2026-09-11) — manager_centers/center_roles/centers를 각각
  // 따로 조회하던 걸(요청 3번) PostgREST embedded select 하나로 합쳤다(요청 1번).
  // manager_centers.role_id → center_roles(id)와 manager_centers.center_id →
  // centers(id) FK가 둘 다 유일한 경로라 embed가 모호하지 않음. 이 헬퍼가 56개
  // 호출부에서 파일마다 최소 1번씩 불리므로, 왕복 1회를 줄이면 스위트 전체에서
  // 그대로 쿼리 수가 1/3로 줄어든다(정렬/필터 로직은 완전히 동일 — 이제 각 행에
  // center_roles/centers가 내장된 형태로 와서 JS에서 같은 순서로 다시 정렬·필터할
  // 뿐, 결과가 달라지지 않는다).
  const { data: rows, error: mcErr } = await admin
    .from("manager_centers")
    .select("center_id, role_id, center_roles(is_owner), centers(id, name, created_at, status)")
    .eq("account_id", manager.accountId)
    .eq("status", "active")
    .overrideTypes<
      {
        center_id: string | null;
        role_id: string | null;
        center_roles: { is_owner: boolean } | null;
        centers: { id: string; name: string; created_at: string; status: string } | null;
      }[],
      { merge: false }
    >();
  if (mcErr) throw new Error(`manager_centers 조회 실패: ${describeAdminQueryError("manager_centers", mcErr)}`);

  // created_at 오름차순(+id를 동률 방지용 2차 정렬) — PostgREST의 기본 행 순서는
  // 보장되지 않는데, 과거 실행에서 정리되지 않고 남은 중복 "통합테스트센터-%"가
  // 이 매니저 앞으로 여러 개 있으면(라이브 dev DB를 여러 PR이 동시에 공유해서 생기는
  // 픽스처 오염) 매 실행마다 다른 센터를 고를 수 있었다 — E2E CI가 간헐적으로 실패하던
  // 원인. 항상 "가장 먼저 만들어진 것" 하나로 고정해 실행마다 결과가 달라지지 않게 한다.
  const candidates = (rows ?? [])
    .map((r) => ({
      centerId: r.center_id as string | null,
      isOwner: !!r.center_roles?.is_owner,
      centerName: String(r.centers?.name ?? ""),
      createdAt: r.centers?.created_at as string | undefined,
      status: String(r.centers?.status ?? ""),
    }))
    // approved만 재사용한다: 센터 status 변경은 guard_center_status_change 트리거 때문에 플랫폼 운영자만 가능(service_role도 불가)해서
    // pending 잔여 센터를 "승인으로 고쳐 쓸" 수 없다. 새 센터는 INSERT 시 approved로 만든다(INSERT에는 이 트리거가 없다).
    .filter((c) => c.centerId && c.isOwner && c.status === "approved" && c.centerName.startsWith("통합테스트센터-"))
    .sort((a, b) => {
      const byCreatedAt = (a.createdAt ?? "").localeCompare(b.createdAt ?? "");
      return byCreatedAt !== 0 ? byCreatedAt : (a.centerId as string).localeCompare(b.centerId as string);
    });

  if (candidates.length > 0) {
    const owned = candidates[0];
    const centerId = owned.centerId as string;
    await ensureTestCenterIsInternal(admin, centerId);
    await ensureTestCenterNameIsUnique(admin, centerId, owned.centerName, manager.accountId);
    await sweepStaleTestClasses(centerId, owned.centerName);
    await resetStaleTestCenterSettings(centerId, owned.centerName);
    return centerId;
  }

  const newCenterId = crypto.randomUUID();
  const { data: center, error: centerErr } = await admin
    .from("centers")
    // 이름에 센터 자신의 id 앞 8자를 붙여 같은 매니저의 다른 테스트 센터와 이름이 절대 겹치지 않게 한다 — 관리자 UI의 센터 칩/선택기는 이름으로 구분되므로
    // (이름이 같으면 E2E가 센터를 모호하게 골라 엉뚱한 센터의 데이터를 조작/조회한다, 2026-10-07 dev에서 확인).
    .insert({ id: newCenterId, name: `통합테스트센터-${manager.accountId.slice(0, 8)}-${newCenterId.slice(0, 8)}`, status: "approved", is_internal: true })
    .select("id")
    .single();
  if (centerErr || !center) throw new Error(`테스트 센터 생성 실패: ${describeAdminQueryError("centers", centerErr)}`);

  const { data: role, error: roleErr2 } = await admin
    .from("center_roles")
    .select("id")
    .eq("center_id", center.id)
    .eq("is_owner", true)
    .single();
  if (roleErr2 || !role) throw new Error(`오너 역할을 찾지 못했습니다: ${describeAdminQueryError("center_roles", roleErr2)}`);

  const { error: linkErr } = await admin
    .from("manager_centers")
    .insert({ account_id: manager.accountId, center_id: center.id, role_id: role.id, status: "active" });
  if (linkErr) throw new Error(`manager_centers 생성 실패: ${describeAdminQueryError("manager_centers", linkErr)}`);

  return center.id as string;
}

// 미래 시각에 시작하는 테스트 전용 수업 생성 (기본 48시간 뒤, 1시간짜리)
export async function createFutureTestClass(
  centerId: string,
  opts?: {
    capacity?: number; hoursFromNow?: number; startAt?: Date; title?: string; classFormat?: "group" | "private"; durationMinutes?: number;
    // add_class_trainers_pass_selection_mode_draft_proposed.sql이 아직 적용되지 않은 환경에서도
    // 이 함수를 쓰는 기존 테스트 전부가 깨지지 않도록, 값을 명시적으로 넘길 때만 insert payload에
    // pass_selection_mode 키를 포함한다(컬럼이 없는 DB에서는 아예 이 키를 보내지 않음).
    passSelectionMode?: "all" | "selected";
  }
): Promise<{ id: string; startTime: string; endTime: string }> {
  const hours = opts?.hoursFromNow ?? 48;
  // startAt 이 있으면 그 시각(월 경계 같은 날짜 의미가 필요한 테스트용 — tests/helpers/kstMonth.ts), 없으면 기존처럼 지금 + hoursFromNow.
  const start = opts?.startAt ?? new Date(Date.now() + hours * 3600 * 1000);
  const end = new Date(start.getTime() + (opts?.durationMinutes ?? 60) * 60 * 1000);
  const row: Record<string, unknown> = {
    center_id: centerId,
    title: opts?.title ?? "통합테스트 수업",
    start_time: start.toISOString(),
    end_time: end.toISOString(),
    // classes_private_capacity_check(fix_private_class_capacity_constraint_draft_proposed.sql)가
    // class_format='private'이면 capacity=1을 DB에서 강제한다 — private일 때 capacity 옵션은 무시.
    capacity: opts?.classFormat === "private" ? 1 : opts?.capacity ?? 8,
    class_format: opts?.classFormat ?? "group",
  };
  if (opts?.passSelectionMode) row.pass_selection_mode = opts.passSelectionMode;
  const { data, error } = await supabase
    .from("classes")
    .insert(row)
    .select("id, start_time, end_time")
    .single();
  if (error || !data) throw new Error(`테스트 수업 생성 실패: ${error?.message ?? "no data"}`);
  return { id: data.id, startTime: data.start_time, endTime: data.end_time };
}

// [OPS-BOUNDARY] "당일예약" 검증 전용 시각 계산.
// createFutureTestClass(hoursFromNow)는 Date.now() + N시간을 절대시간으로 더할 뿐이라,
// CI가 KST 21:00~23:59 사이에 시작되면 "+3시간"이 KST 자정을 넘겨 버려 만들어진 수업이
// "오늘"이 아닌 "내일" 수업이 된다 — reserve_class()의 당일예약 체크는
// (수업의 KST 날짜 = 오늘의 KST 날짜)로 판정하므로, 이 경우 체크 자체가 발동하지 않아
// 당일예약 OFF/ON 테스트의 전제가 CI 실행 시각에 따라 깨진다(실제로 재현 확인됨).
// 이 함수는 항상 "지금(KST)과 같은 달력 날짜 안"에서, now보다 충분히 뒤인 시각을 반환한다 —
// 선호 시간(preferredMinutesFromNow)이 KST 자정을 넘기면 자정 직전(minRunwayMinutes 여유)
// 까지로 줄인다. 열림/마감 판정은 수업의 KST "날짜"만 보고 시각 자체는 보지 않으므로
// (calc_deadline은 날짜 단위 오프셋), 이렇게 시간을 줄여도 다른 마감/오픈 조건에는
// 영향이 없다.
export function kstSafeSameDayFutureTime(preferredMinutesFromNow = 180, minRunwayMinutes = 2): Date {
  const now = new Date();
  const kstParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const y = Number(kstParts.find((p) => p.type === "year")!.value);
  const m = Number(kstParts.find((p) => p.type === "month")!.value);
  const d = Number(kstParts.find((p) => p.type === "day")!.value);

  // 달력 날짜(년/월/일 숫자)만 계산하는 용도로만 UTC 산술을 쓴다 — 실제 시각(instant)을
  // 만드는 게 아니라 "다음 날짜가 몇 년/몇 월/며칠인지"만 구하는 것이라 호스트 타임존과
  // 무관하다. 실제 시각은 항상 아래에서 명시적 +09:00 오프셋 문자열로만 만든다.
  const nextCalendarDayUtc = new Date(Date.UTC(y, m - 1, d + 1));
  const nextY = nextCalendarDayUtc.getUTCFullYear();
  const nextM = String(nextCalendarDayUtc.getUTCMonth() + 1).padStart(2, "0");
  const nextD = String(nextCalendarDayUtc.getUTCDate()).padStart(2, "0");
  const kstMidnightUtc = new Date(`${nextY}-${nextM}-${nextD}T00:00:00+09:00`);

  const latestSafe = new Date(kstMidnightUtc.getTime() - minRunwayMinutes * 60 * 1000);
  const preferred = new Date(now.getTime() + preferredMinutesFromNow * 60 * 1000);
  const target = preferred.getTime() < latestSafe.getTime() ? preferred : latestSafe;

  if (target.getTime() <= now.getTime()) {
    throw new Error(
      `kstSafeSameDayFutureTime: KST 자정까지 ${minRunwayMinutes}분의 여유도 없어 "오늘 안의 미래 시각"을 ` +
      `만들 수 없습니다. 잠시 후(KST 자정 이후) 다시 실행해주세요.`
    );
  }
  return target;
}

// 당일예약(same-day) 검증 전용 — 항상 KST 기준 "오늘" 안의 미래 시각으로 수업을 만든다.
// createFutureTestClass와 달리 CI 실행 시각(특히 KST 21~24시)과 무관하게 항상 오늘 날짜의
// 수업을 만들도록 보장한다. capacity/title 기본값 및 반환 형태는 createFutureTestClass와 동일.
export async function createKstSameDayFutureClass(
  centerId: string,
  opts?: { capacity?: number; title?: string; preferredMinutesFromNow?: number }
): Promise<{ id: string; startTime: string }> {
  const start = kstSafeSameDayFutureTime(opts?.preferredMinutesFromNow ?? 180);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const { data, error } = await supabase
    .from("classes")
    .insert({
      center_id: centerId,
      title: opts?.title ?? "통합테스트 수업(당일 경계)",
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      capacity: opts?.capacity ?? 8,
    })
    .select("id, start_time")
    .single();
  if (error || !data) throw new Error(`테스트 수업 생성 실패: ${error?.message ?? "no data"}`);
  return { id: data.id, startTime: data.start_time };
}

// 테스트용 수강권(횟수권) 생성. expired:true면 만료된 수강권(과거 만료일 + status='expired')을 만든다.
// get-or-create + self-healing refresh(2026-08 오염 진단 후 도입) — 예전엔 호출마다 무조건
// insert해서, 이 헬퍼를 쓰는 15개 넘는 통합테스트 파일이 매 CI 실행마다 같은 (profile,
// center) 조합에 새 "통합테스트 수강권" 행을 계속 쌓았다(afterAll 정리가 있는 파일도 CI가
// 중간 취소되면 실행 자체가 안 됨 — GitHub Actions concurrency.cancel-in-progress나 사람이
// 새 실행을 다시 트리거하면 이전 실행이 그대로 죽는다). 실측 진단에서 이 문자열 하나로
// centerA에 979건 이상(PostgREST 1000행 응답 캡에 걸릴 정도) 쌓여 있는 것을 확인했고, 이게
// class-allowed-products.spec.ts 등 "이 프로필의 사용 가능한 수강권 전체"를 나열하는 화면이
// 간헐적으로 타임아웃/오염되던 진짜 원인이었다. createTestMembershipForProduct()가 이미
// 증명한 것과 같은 패턴 — (profile, center, product_id is null) 조합을 재사용하고 매번
// 요청받은 상태로 덮어쓴다. 상태(active/expired)가 달라도 같은 행을 재사용해 그 상태로
// 되돌린다 — 이 헬퍼를 쓰는 테스트들은 "정확히 이 속성을 가진 나만의 수강권 1개"만 필요로
// 하지, 과거 호출과 동시에 여러 개 공존해야 하는 케이스는 없다(파일별 감사로 확인).
//
// [Issue #289] fixtureAdmin:true 면 "행이 이미 있는지 찾기 + 없을 때 만들기"까지 fixture admin(service_role)으로 한다. 기본값(false)은 예전처럼 현재 세션(supabase 싱글턴)으로 찾고 만든다 —
// 매니저 세션 호출부(이 헬퍼를 쓰는 거의 모든 파일)는 그대로다. 회원(userB) 세션에서 이 헬퍼를 부르면 회원에게는 memberships INSERT RLS 가 없어서, 다른 파일이 같은 행을 미리 만들어 둔 경우에만 통과하고
// 새 DB 에서 단독 실행하면 RLS 로 실패했다(파일 실행 순서 의존). 그 세션에서 호출하는 파일은 fixtureAdmin:true 를 넘겨 다른 파일에 기대지 않고 직접 준비한다(앱 RLS 정책은 그대로 — 테스트 fixture 만 admin).
// 반환값의 created 는 이 호출이 행을 새로 만들었는지(true) 이미 있던 행을 갱신했는지(false) — 호출 파일이 "자기가 만든 행만" 정리할 때 쓴다.
export async function createTestMembership(
  centerId: string,
  profileId: string,
  opts?: { remainingCount?: number; expired?: boolean; fixtureAdmin?: boolean }
): Promise<{ id: string; remainingCount: number | null; created: boolean }> {
  const db = opts?.fixtureAdmin ? getFixtureAdminClient() : supabase;
  const expired = opts?.expired ?? false;
  const remaining = opts?.remainingCount ?? 5;
  const expiresAt = testMembershipExpiryDate(expired);

  const { data: existing, error: findErr } = await db
    .from("memberships")
    .select("id")
    .eq("profile_id", profileId)
    .eq("center_id", centerId)
    .is("product_id", null)
    .eq("product_name", "통합테스트 수강권")
    .limit(1);
  if (findErr) throw new Error(`테스트 수강권 조회 실패: ${findErr.message}`);

  if (existing && existing.length > 0) {
    // remaining_count 등 수강권 필드는 회원 본인이 직접 UPDATE할 수 없다(RLS로 막혀야
    // 정상 — 그렇지 않으면 회원이 자기 잔여횟수를 마음대로 조작할 수 있는 진짜 보안
    // 구멍이 된다). 여기는 순수 fixture 준비 목적이라 admin(service_role)으로 갱신한다.
    const admin = getFixtureAdminClient();
    const { data, error } = await admin
      .from("memberships")
      .update({
        total_count: remaining,
        remaining_count: expired ? 0 : remaining,
        expires_at: expiresAt,
        status: expired ? "expired" : "active",
      })
      .eq("id", existing[0].id)
      .select("id, remaining_count")
      .single();
    if (error || !data) throw new Error(`테스트 수강권 갱신 실패: ${error?.message ?? "no data"}`);
    return { id: data.id, remainingCount: data.remaining_count, created: false };
  }

  const { data, error } = await db
    .from("memberships")
    .insert({
      profile_id: profileId,
      center_id: centerId,
      product_name: "통합테스트 수강권",
      pass_type: "count",
      total_count: remaining,
      remaining_count: expired ? 0 : remaining,
      expires_at: expiresAt,
      status: expired ? "expired" : "active",
    })
    .select("id, remaining_count")
    .single();
  if (error || !data) throw new Error(`테스트 수강권 생성 실패: ${error?.message ?? "no data"}`);
  return { id: data.id, remainingCount: data.remaining_count, created: true };
}

export async function fetchMembershipRemaining(membershipId: string): Promise<number | null> {
  const { data, error } = await supabase
    .from("memberships")
    .select("remaining_count")
    .eq("id", membershipId)
    .single();
  if (error) throw new Error(`수강권 조회 실패: ${error.message}`);
  return data.remaining_count;
}

// 정리(best-effort): admin_cancel_reservation으로 취소 → 취소된 예약만 삭제 가능한 RLS를 만족시킨 뒤
// class_id로 남은 예약과 수업 자체를 지운다. memberships는 매니저 delete RLS 정책이 없어 지우지 못하고
// 남는다(payments/orders와 동일한 기존 제약 — reset_test_data.sql로 주기적으로 정리).
export async function cleanupTestClass(classId: string, reservationIds: string[]): Promise<void> {
  for (const id of reservationIds) {
    try {
      await supabase.rpc("admin_cancel_reservation", { p_reservation_id: id, p_cancel_reason: "integration test cleanup" });
    } catch {
      // 이미 취소됐거나 대상이 아니면 무시 (best-effort 정리)
    }
  }
  try {
    // reservations 직접 DELETE 권한은 authenticated에서 회수됨(fix_reservations_remaining_privileges_20261004) — fixture 정리는 service_role로.
    await getFixtureAdminClient().from("reservations").delete().eq("class_id", classId);
  } catch { /* 무시 */ }
  try {
    await supabase.from("classes").delete().eq("id", classId);
  } catch { /* 무시 */ }
}

// cleanupTestClass()의 raw delete는 매니저 세션(RLS) 기준이라 "매니저 취소예약 정리" 정책
// (reservation_functions.sql, status in ('cancelled','no_show')만 허용)에 걸려 waitlisted/
// confirmed/attended 상태로 남은 예약은 에러 없이 조용히 삭제되지 않는다(0건 삭제, 예외 아님)
// — private-class-capacity.test.ts에서 이미 한 번 발견/우회된 것과 동일한 원인이며,
// attendance-policy.test.ts가 이 패턴으로 매 실행 waitlisted 예약을 남겨 실제로 3일간 13건
// 누적된 것을 실측 확인했다(docs/TODO.md P1-14). admin(service_role)은 RLS를 우회하므로
// 예약 상태와 무관하게 확실히 지운다 — 테스트가 끝난 뒤 non-terminal 상태로 남을 수 있는
// 예약을 만드는 파일은 cleanupTestClass 대신 이 함수를 쓴다.
// id 기반(호출한 테스트가 직접 만든 수업 id)이며 오류를 무시하지 않는다(Q01): 예약 삭제가 실패하면 수업은 지우지 않고,
// 실패는 console.error 로 남기며 false 를 돌려준다. 호출부(afterEach)는 뒤따르는 수강권 정리를 계속해야 하므로 throw 하지 않는다.
export async function cleanupTestClassAdmin(classId: string): Promise<boolean> {
  const admin = getFixtureAdminClient();
  const { error: rErr } = await admin.from("reservations").delete().eq("class_id", classId);
  if (rErr) { console.error(`[integration cleanup] 수업 ${classId} 예약 정리 실패(수업은 지우지 않음): ${rErr.message}`); return false; }
  const { error: cErr } = await admin.from("classes").delete().eq("id", classId);
  if (cErr) { console.error(`[integration cleanup] 수업 ${classId} 정리 실패: ${cErr.message}`); return false; }
  return true;
}

// KST(Asia/Seoul) 기준 캘린더 날짜 문자열("YYYY-MM-DD")로 변환. 여러 통합 테스트 파일이
// 각자 로컬로 재구현하던 걸 하나로 통합(P2-22, 2026-08-21) — extract(dow from ... at time
// zone 'Asia/Seoul')과 같은 규칙으로 날짜를 계산해야 하는 모든 곳에서 이 함수를 쓴다.
export function kstDateStr(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(iso));
}

/*
  [P2-22 근본 수정, 2026-08-21] 공유 dev Supabase에서 여러 통합 테스트 파일/세션이 같은
  테스트 계정(USER_A/USER_B/MANAGER_A/MANAGER_B)을 함께 쓰다 보니, 특정 날짜에 예약 개수를
  정확히 세는 테스트(auto_book_membership()의 "하루 1건" 체크, reserve_class()의
  daily_book_limit 등)가 전혀 무관한 다른 파일/세션이 남긴 leftover 확정/대기 예약과 날짜만
  겹쳐도 실패한다 — 실제로 하루에 두 번(auto-book-membership-security.test.ts의 AUTO-SEC-I,
  daily-book-limit-wiring.test.ts) 재현됨. 두 파일이 각자 거의 같은 정리 코드를 만들었던 걸
  여기 하나로 합친다.

  이 함수는 sweep이 아니라 "이 테스트가 실제로 쓸 날짜만" 정확히 겨냥해 정리한다 — 넓게
  훑는 sweep(P2-22 완료 조건 (a))은 다른 세션이 지금 막 만든 진짜 데이터를 지울 위험이 있어
  의도적으로 채택하지 않았다. 새로 날짜 기반 검증(하루 몇 건 예약되는지, 특정 날짜에 이미
  예약이 있는지)을 테스트할 때는 예약을 만들기 직전에 이 함수로 대상 계정의 그 날짜(들)
  예약을 먼저 정리하는 걸 관례로 삼는다.

  p_centerId를 주면 그 센터의 클래스에 걸린 예약만, 안 주면 이 profile의 모든 센터를
  통틀어 그 날짜의 예약을 정리한다(auto_book_membership()처럼 체크 자체가 센터 스코프가
  아닌 경우 대비 — profile 전체로 정리해야 실제로 막힌다).
*/
export async function clearProfileReservationsOnKstDates(
  profileId: string,
  kstDates: string[],
  centerId?: string
): Promise<void> {
  if (kstDates.length === 0) return;
  const admin = getFixtureAdminClient();
  let query = admin
    .from("reservations")
    .select(centerId ? "id, status, classes!inner(start_time, center_id)" : "id, status, classes(start_time)")
    .eq("profile_id", profileId)
    .in("status", ["confirmed", "waitlisted", "attended"]);
  if (centerId) query = query.eq("classes.center_id", centerId);
  const { data, error } = await query.overrideTypes<
    { id: string; status: string; classes: { start_time: string } | null }[],
    { merge: false }
  >();
  if (error) throw new Error(`leftover 예약 조회 실패(profile=${profileId}): ${error.message}`);
  const target = (data ?? []).filter((r) => r.classes && kstDates.includes(kstDateStr(r.classes.start_time)));
  if (target.length === 0) return;
  const { error: delErr } = await admin.from("reservations").delete().in("id", target.map((r) => r.id));
  if (delErr) throw new Error(`leftover 예약 정리 실패(profile=${profileId}): ${delErr.message}`);
}
