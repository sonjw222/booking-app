// 합성 센터 데이터(실제 개인정보 없음). 가입·센터 등록·승인·룸·스태프·상품·회원·수강권은 가능한 한 앱의 실제 경로를 사용한다.
import { supabase } from "../../lib/supabaseClient";
import { CFG } from "../../scripts/pilot-qa/env.mjs";
import { registerCenterForAccount } from "../../lib/centers";
import { approveCenter } from "../../lib/admin";
import { addRoom, fetchRooms } from "../../lib/rooms";
import { createRole, fetchRoles, inviteStaff, saveRolePermissions } from "../../lib/roles";
import { createProduct } from "../../lib/passes";
import { addMemberToCenter } from "../../lib/members";
import { grantProductToMember } from "../../lib/sales";
import { as, must, sql, loadState, saveState, admin } from "./harness";

export type Person = { email: string; name: string; phone: string; accountId: string; profileId: string };
export type Seed = {
  centerA: string; centerB: string;
  platform: Person; ownerA: Person; ownerB: Person;
  staff: Record<"manager" | "desk" | "attendance" | "noperm" | "trainer1" | "trainer2", Person>;
  members: Person[];
  rooms: string[];
  products: Record<"ten" | "one" | "month" | "unlimited" | "goods" | "bTen", string>;
};

const STAFF_PERMS = {
  manager: ["customer.member.view", "customer.member.create", "customer.member.phone", "customer.member.issue_pass", "customer.member.pass_detail", "customer.member.pass_expiry.update", "pass.payment.create", "pass.order.view", "pass.create", "pass.update", "facility.room.view", "facility.room.manage", "schedule.attendance", "schedule.own.group.create", "schedule.own.group.update", "schedule.own.group.delete", "schedule.own.group.booking", "schedule.own.group.cancel", "schedule.other.group.update", "schedule.other.group.booking", "schedule.other.group.cancel"],
  desk: ["customer.member.view", "customer.member.create", "customer.member.issue_pass", "pass.payment.create", "pass.order.view"],
  attendance: ["schedule.attendance"],
  noperm: [],
  trainer1: ["schedule.attendance"],
  trainer2: ["schedule.attendance"],
} as const;

let phoneSeq = 0;
async function signUp(email: string, name: string): Promise<Person> {
  phoneSeq += 1;
  const phone = `0100000${String(phoneSeq).padStart(4, "0")}`;
  const { data, error } = await supabase.auth.signUp({ email, password: CFG.password });
  if (error || !data.user) throw new Error(`signup ${email}: ${error?.message}`);
  // 실제 앱은 SMS OTP 인증 후 가입한다 — 격리 DB 에는 "방금 인증함" 기록만 만든다(SMS 미발송).
  sql(`insert into phone_verifications (phone, code_hash, expires_at, verified_at) values ('${phone}', 'pilot', now() + interval '5 min', now())`);
  const account = await must(supabase.from("accounts").insert({ auth_id: data.user.id, name, phone, is_member: true, is_manager: false }).select("id").single());
  const profile = await must(supabase.from("profiles").insert({ account_id: account.id, name, is_primary: true }).select("id").single());
  return { email, name, phone, accountId: account.id, profileId: profile.id };
}

export async function ensureSeed(memberCount = 50): Promise<Seed> {
  const cached = loadState<Seed>();
  if (cached && sql(`select count(*) from centers where id='${cached.centerA}'`) === "1") return cached;

  const platform = await signUp("platform@pilot.test", "플랫폼 운영자");
  sql(`set session_replication_role = replica; update accounts set is_platform_admin = true where id='${platform.accountId}';`);
  const ownerA = await signUp("owner.a@pilot.test", "김오너");
  const ownerB = await signUp("owner.b@pilot.test", "박오너");

  await as(ownerA.email);
  const { centerId: centerA } = await registerCenterForAccount({ name: "파일럿 스튜디오 A", address: "서울시 테스트구 1", phone: "0212345678", businessNumber: "1000000001", licenseFileName: "synthetic.pdf", licenseFile: null });
  await as(ownerB.email);
  const { centerId: centerB } = await registerCenterForAccount({ name: "파일럿 짐 B", address: "서울시 테스트구 2", phone: "0212345679", businessNumber: "1000000002", licenseFileName: "synthetic.pdf", licenseFile: null });
  await as(platform.email);
  await approveCenter(centerA);
  await approveCenter(centerB);

  const staff = {} as Seed["staff"];
  const staffNames = { manager: "이매니저", desk: "최데스크", attendance: "정출석", noperm: "한무권", trainer1: "강사 하나", trainer2: "강사 둘" } as const;
  for (const key of Object.keys(staffNames) as (keyof Seed["staff"])[]) staff[key] = await signUp(`${key}@pilot.test`, staffNames[key]);

  await as(ownerA.email);
  await addRoom(centerA, { name: "A룸", capacity: 10, address: "", latitude: null, longitude: null } as never);
  await addRoom(centerA, { name: "B룸", capacity: 4, address: "", latitude: null, longitude: null } as never);
  const rooms = (await fetchRooms(centerA)).map((r) => r.id);
  for (const key of Object.keys(staffNames) as (keyof Seed["staff"])[]) {
    await createRole(centerA, `파일럿-${key}`);
    const role = (await fetchRoles(centerA)).find((r) => r.name === `파일럿-${key}`)!;
    await saveRolePermissions(role.id, [...STAFF_PERMS[key]]);
    await inviteStaff(centerA, staff[key].accountId, role.id);
  }

  const products = {
    ten: await createProduct(centerA, "그룹 10회권", 200000, 10, "pass", false, { expiry: { mode: "days", days: 90, date: "", cutoffDay: 20, allowEarlyUse: false } }),
    one: await createProduct(centerA, "체험 1회권", 20000, 1),
    month: await createProduct(centerA, "1개월 20회", 150000, 20, "pass", false, { expiry: { mode: "days", days: 30, date: "", cutoffDay: 20, allowEarlyUse: false } }),
    unlimited: await createProduct(centerA, "기간 무제한", 300000, 0, "pass", false, { unlimitedPass: true, expiry: { mode: "days", days: 60, date: "", cutoffDay: 20, allowEarlyUse: false } }),
    goods: await createProduct(centerA, "대여 운동화", 3000, 5, "goods"),
    bTen: "",
  };
  await as(ownerB.email);
  products.bTen = await createProduct(centerB, "B 10회권", 100000, 10);

  const members: Person[] = [];
  for (let i = 1; i <= memberCount; i++) {
    // 7·8번은 동명이인.
    const name = i === 7 || i === 8 ? "김동명" : `회원${String(i).padStart(2, "0")}`;
    members.push(await signUp(`member${String(i).padStart(2, "0")}@pilot.test`, name));
  }
  await as(ownerA.email);
  for (const m of members.slice(0, memberCount - 2)) await addMemberToCenter(centerA, m.profileId); // 마지막 2명은 "아직 센터에 연결 안 된 신규 회원"
  await as(ownerB.email);
  for (const m of members.slice(0, 5)) await addMemberToCenter(centerB, m.profileId);   // 두 센터 이용 회원

  // 수강권: 1~30 10회권, 31 체험 1회, 32 무제한, 33 두 개 보유, 34 만료
  await as(ownerA.email);
  const give = (i: number, productId: string, price: number) => grantProductToMember({ centerId: centerA, profileId: members[i - 1].profileId, productId, productName: "x", price, payMethod: price ? "cash" : "service", paidAt: new Date().toISOString() } as never);
  for (let i = 1; i <= 30; i++) await give(i, products.ten, 200000);
  await give(31, products.one, 20000);
  await give(32, products.unlimited, 300000);
  await give(33, products.ten, 200000);
  await give(33, products.month, 150000);
  await give(34, products.month, 150000);
  await must(admin.from("memberships").update({ expires_at: "2026-12-01", starts_at: "2026-11-01" }).eq("profile_id", members[33].profileId).select("id"));

  const seed: Seed = { centerA, centerB, platform, ownerA, ownerB, staff, members, rooms, products };
  saveState(seed);
  return seed;
}
