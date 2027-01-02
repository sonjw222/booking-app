// 환불 화면 브라우저 QA(#369). 실행 전: 40-browser-world 시드(+환불 SQL 적용 여부는 MODE). 앱은 #369 브랜치 빌드.
import { chromium, session, visit, text, world as s, psql, OUT, pageErrors } from "./browserLib.mjs";

const MODE = process.env.MODE ?? "applied";
const out = (id, ok, detail = "") => console.log(`${ok ? "PASS" : "FAIL"} ${id} — ${String(detail).replace(/\s+/g, " ").slice(0, 200)}`);
const m = s.members[39];
const mk = (name, sale, amount, status = "active", remaining = 10) => {
  const id = psql(`insert into memberships (profile_id,center_id,product_name,pass_type,total_count,remaining_count,status,expires_at) values ('${m.profileId}','${s.centerA}','${name}','count',10,${remaining},'${status}',current_date+60) returning id`).split("\n")[0];
  psql(`insert into payments (center_id,profile_id,membership_id,sale_type,revenue_category,cash_amount,total_amount,status) values ('${s.centerA}','${m.profileId}','${id}','${sale}','membership',${amount},${amount},'paid')`);
  return id;
};
psql(`delete from payments where profile_id='${m.profileId}'; delete from memberships where profile_id='${m.profileId}' and center_id='${s.centerA}';`);
const paid = mk("현금 10회권", "new", 100000);
mk("무료 체험권", "service", 0);
mk("지난 환불권", "new", 50000, "refunded", 0);
psql(`update center_members set status='active' where profile_id='${m.profileId}' and center_id='${s.centerA}'`);
if (MODE === "applied") psql(`insert into account_center_permissions (manager_center_id, permission_key, grant_type)
  select id,'pass.refund.record','allow' from manager_centers where account_id='${s.staff.manager.accountId}' and center_id='${s.centerA}' on conflict do nothing`);

const browser = await chromium.launch();
const openMember = async (page) => {
  await visit(page, "/manager/members", 3500);
  await page.locator('input[placeholder*="검색"]').first().fill(m.name);
  await page.waitForTimeout(1200);
  await page.getByText(m.name, { exact: false }).first().click();
  await page.waitForTimeout(2500);
};
const chipButton = (page) => page.locator(".mem-pass-chip", { hasText: "현금 10회권" }).getByRole("button", { name: "환불 기록" });

if (MODE === "applied") {
  const mem = await session(browser, m.email);
  await visit(mem.page, "/mypage", 3500);
  let body = await text(mem.page);
  out("F1 회원 마이: 직접결제는 센터 문의 안내, 환불 버튼 없음", /환불은 센터에 문의해주세요/.test(body) && !/환불하기/.test(body), body.match(/.{0,40}환불.{0,40}/g)?.join(" | "));
  await mem.page.screenshot({ path: `${OUT}/F1-mypage.png`, fullPage: true });
  await visit(mem.page, "/purchases", 3500);
  body = await text(mem.page);
  out("F2 회원 구매내역: 센터 문의·무료 지급·환불 완료 구분", /센터에 문의/.test(body) && /환불 완료/.test(body) && /무료/.test(body) && !/환불하기/.test(body), body.match(/.{0,30}환불.{0,30}/g)?.join(" | "));
  await mem.page.screenshot({ path: `${OUT}/F2-purchases.png`, fullPage: true });
  await visit(mem.page, `/checkout?center=${s.centerA}&product=${s.products.ten}`, 3500);
  body = await text(mem.page);
  out("F3 주문 화면: 카드·간편결제·계좌이체 선택지 없음", !/카카오페이|토스페이|신용카드|계좌이체/.test(body));

  const desk = await session(browser, s.staff.desk.email);
  await openMember(desk.page);
  out("F4 환불 권한 없는 직원: 버튼 없음", (await chipButton(desk.page).count()) === 0, (await text(desk.page)).includes("현금 10회권") ? "상세 열림" : "상세에 수강권 안 보임");

  const mgr = await session(browser, s.staff.manager.email);
  await openMember(mgr.page);
  await chipButton(mgr.page).click();
  await mgr.page.waitForTimeout(1500);
  const sheet = mgr.page.locator(".sheet").last();
  out("F5 권한 직원: 받은 금액 표시", /100,000원/.test(await sheet.innerText()), await sheet.innerText());
  const submit = sheet.getByRole("button", { name: "환불 기록", exact: true });
  await sheet.getByLabel("계좌이체 환불 금액").fill("100001");
  await sheet.getByLabel("환불 사유").fill("회원 요청");
  out("F6 받은 금액 초과 입력 차단", await submit.isDisabled());
  await sheet.getByLabel("계좌이체 환불 금액").fill("60000");
  await mgr.page.screenshot({ path: `${OUT}/F6-sheet.png` });
  let calls = 0;
  await mgr.page.route(/rpc\/center_refund_membership/, async (r) => { calls++; if (calls === 1) { await r.fetch(); await r.abort(); } else await r.continue(); });
  await submit.dblclick();
  await mgr.page.waitForTimeout(800);
  out("F7 연속 클릭: 확인창 1개", (await mgr.page.locator(".confirm-overlay").count()) === 1);
  await mgr.page.locator(".confirm-overlay button").last().click();
  await mgr.page.waitForTimeout(2500);
  out("F8 응답 유실: 결과 불명 안내, 서버 기록 1건", /응답을 받지 못했어요/.test(await sheet.innerText()) && psql(`select count(*) from membership_refund_records where membership_id='${paid}'`) === "1", await sheet.innerText());
  await mgr.page.screenshot({ path: `${OUT}/F8-lost.png` });
  await submit.click();
  await mgr.page.locator(".confirm-overlay button").last().click();
  await mgr.page.waitForTimeout(3500);
  const body2 = await text(mgr.page);
  out("F9 같은 화면 재시도: 성공 처리, 기록·환불 행 1건", (await mgr.page.locator(".sheet-title", { hasText: "센터 환불 기록" }).count()) === 0 && psql(`select count(*) from payments where membership_id='${paid}' and sale_type='refund'`) === "1", `calls=${calls}`);
  out("F10 회원 상세 갱신: 환불한 수강권이 보유 목록에서 빠짐", (await chipButton(mgr.page).count()) === 0, body2.match(/보유 수강권.{0,60}/)?.[0]);
  const owner = await session(browser, s.ownerA.email);
  await visit(owner.page, "/manager/sales", 4000);
  body = await text(owner.page);
  out("F11 매출 화면에 환불 -60,000 반영", /-60,000원/.test(body), body.match(/.{0,30}60,000.{0,30}/g)?.join(" | "));
  await owner.page.screenshot({ path: `${OUT}/F11-sales.png`, fullPage: true });
} else {
  const owner = await session(browser, s.ownerA.email);
  await openMember(owner.page);
  await chipButton(owner.page).click();
  await owner.page.waitForTimeout(2500);
  const sheet = owner.page.locator(".sheet").last();
  const t = await sheet.innerText();
  out("N1 SQL 미적용 DB: 준비 중 안내, 기록 버튼 비활성", /아직 사용할 수 없어요/.test(t) && await sheet.getByRole("button", { name: "환불 기록", exact: true }).isDisabled(), t);
  await owner.page.screenshot({ path: `${OUT}/N1.png` });
}
out("PAGEERR 없음", pageErrors.length === 0, pageErrors.join(" / "));
await browser.close();
