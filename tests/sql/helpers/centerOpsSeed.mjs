// 센터 운영 SQL 테스트의 합성 데이터(센터 2곳, 오너·직원, 회원 1명). 실제 개인정보 없음.
import { id } from './baselineWorld.mjs';

export const CENTER = id(1, 1), OTHER_CENTER = id(1, 2);
const actor = (n, mc) => ({ uid: id(9, n), account: id(2, n), mc: id(8, mc) });
export const OWNER = actor(1, 1), STAFF = actor(2, 2), OTHER_OWNER = actor(3, 3), MEMBER = actor(4, 4);
export const MEMBER_PROFILE = id(3, 4), PRODUCT = id(4, 1);

export const one = async (db, sql) => (await db.query(sql)).rows[0];

export async function as(db, who, fn) {
  await db.exec(`select set_config('app.uid', '${who.uid}', false); set role authenticated;`);
  try { return await fn(); }
  finally { await db.exec(`reset role; select set_config('app.uid', '', false);`); }
}

export async function seedCenters(db) {
  const account = (a, name, phone) => `insert into accounts(id, auth_id, name, phone) values ('${a.account}','${a.uid}','${name}',${phone ? `'${phone}'` : 'null'});`;
  await db.exec(`
    ${account(OWNER, '오너', '01000000001')} ${account(STAFF, '직원', '01000000002')}
    ${account(OTHER_OWNER, '타센터오너', '01000000003')} ${account(MEMBER, '회원계정', '01000000004')}
    insert into centers(id, name, status) values ('${CENTER}','A센터','approved'), ('${OTHER_CENTER}','B센터','approved');
    insert into center_roles(id, center_id, name, is_owner) values ('${id(7, 1)}','${CENTER}','오너',true), ('${id(7, 2)}','${CENTER}','직원',false), ('${id(7, 3)}','${OTHER_CENTER}','오너',true)
      on conflict do nothing;
    insert into manager_centers(id, account_id, center_id, role_id, status) values
      ('${OWNER.mc}','${OWNER.account}','${CENTER}','${id(7, 1)}','active'),
      ('${STAFF.mc}','${STAFF.account}','${CENTER}','${id(7, 2)}','active'),
      ('${OTHER_OWNER.mc}','${OTHER_OWNER.account}','${OTHER_CENTER}','${id(7, 3)}','active');
    insert into profiles(id, account_id, name, is_primary) values ('${MEMBER_PROFILE}','${MEMBER.account}','회원가',true);
    insert into center_members(center_id, profile_id, app_linked) values ('${CENTER}','${MEMBER_PROFILE}',true);
    insert into products(id, center_id, name, price, total_count, pass_type) values ('${PRODUCT}','${CENTER}','10회권',100000,10,'count');
  `);
}

let seq = 100;
export async function newPass(db, { total = 10, remaining = 5, expires = 30, profile = MEMBER_PROFILE } = {}) {
  const mid = id(5, ++seq);
  await db.exec(`insert into memberships(id, profile_id, center_id, product_id, product_name, total_count, remaining_count, expires_at)
    values ('${mid}','${profile}','${CENTER}','${PRODUCT}','10회권',${total},${remaining},(now() at time zone 'Asia/Seoul')::date + ${expires})`);
  return mid;
}
export async function newClass(db, hoursFromNow) {
  const cid = id(6, ++seq);
  await db.exec(`insert into classes(id, center_id, title, start_time, end_time, capacity) values ('${cid}','${CENTER}','수업',now() + interval '${hoursFromNow} hours', now() + interval '${hoursFromNow + 1} hours', 10)`);
  return cid;
}
