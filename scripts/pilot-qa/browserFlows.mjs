// 파일럿 브라우저 E2E — 회원 예약/취소/직접결제 주문 ↔ 관리자 확정/출석/지급 ↔ DB 원본 대조. 실행 전: 40-browser-world 시드.
import { writeFileSync } from "node:fs";
import { chromium, session, visit, text, world, psql, OUT, pageErrors, external } from "./browserLib.mjs";

const results = [];
const check = (id, name, ok, detail = "") => { results.push({ id, name, status: ok ? "PASS" : "FAIL", detail: String(detail).slice(0, 300) }); console.log(`${ok ? "PASS" : "FAIL"} ${id} ${name}${detail ? " — " + String(detail).slice(0, 200) : ""}`); };
const s = world;
const member = (i) => s.members[i - 1];
const one = (q) => psql(q);
const passLeft = (i) => one(`select remaining_count from memberships where profile_id='${member(i).profileId}' and center_id='${s.centerA}' and status='active' order by issued_at limit 1`);
const resv = (i, cls) => one(`select count(*)||':'||coalesce(max(status),'-') from reservations where profile_id='${member(i).profileId}' and class_id='${cls}' and status<>'cancelled'`);
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
const confirmDialog = async (page) => { const b = page.locator(".confirm-overlay button").last(); await b.waitFor({ timeout: 8000 }); await b.click(); };
async function step(id, name, fn) { try { await fn(); } catch (e) { check(id, name, false, "예외: " + String(e.message).split("\n")[0]); } }

const browser = await chromium.launch();
const m = await session(browser, member(1).email);

await step("E1", "회원: 수업 예약(예약 버튼 연타) → 1건·1회 차감", async () => {
  await visit(m.page, `/reservation?center=${s.centerA}`);
  await shot(m.page, "E1-list");
  await m.page.locator(".class-right .mini-btn").first().click();
  await m.page.waitForTimeout(1500);
  await shot(m.page, "E1-sheet");
  await m.page.getByRole("button", { name: "예약하기", exact: true }).last().dblclick();
  await m.page.waitForTimeout(2500);
  await shot(m.page, "E1-done");
  check("E1", "회원: 수업 예약(예약 버튼 연타) → 1건·1회 차감", resv(1, s.today) === "1:confirmed" && passLeft(1) === "9", `resv=${resv(1, s.today)} left=${passLeft(1)}`);
});
await step("E2", "회원: 새로고침 후 '취소' 상태와 내 예약에 표시", async () => {
  await visit(m.page, `/reservation?center=${s.centerA}`);
  const btn = await m.page.locator(".class-right .mini-btn").first().innerText();
  await visit(m.page, "/my-reservations");
  const body = await text(m.page);
  await shot(m.page, "E2-my");
  check("E2", "회원: 새로고침 후 '취소' 상태와 내 예약에 표시", /취소/.test(btn) && body.includes("오늘 필라테스"), `btn=${btn}`);
});
await step("E3", "회원: 취소 → 횟수 복구, 화면 갱신", async () => {
  await visit(m.page, `/reservation?center=${s.centerA}`);
  await m.page.locator(".class-right .mini-btn.done").first().click();
  await confirmDialog(m.page);
  await m.page.waitForTimeout(2500);
  const btn = await m.page.locator(".class-right .mini-btn").first().innerText();
  check("E3", "회원: 취소 → 횟수 복구, 화면 갱신", resv(1, s.today).startsWith("0:") && passLeft(1) === "10" && /예약/.test(btn), `resv=${resv(1, s.today)} left=${passLeft(1)} btn=${btn}`);
});
await step("E4", "회원: 마이페이지 잔여 횟수·만료일 표시", async () => {
  await visit(m.page, "/mypage");
  const body = await text(m.page);
  check("E4", "회원: 마이페이지 잔여 횟수·만료일 표시", /10회 \/ 10회 남음/.test(body) && /까지/.test(body));
});

const buyer = await session(browser, member(36).email);
await step("G1", "회원: 직접결제 주문(버튼 연타) → pending 1건, 수강권 없음", async () => {
  await visit(buyer.page, `/checkout?center=${s.centerA}&product=${s.products.ten}`, 3500);
  await shot(buyer.page, "G1-checkout");
  const body = await text(buyer.page);
  check("G0", "주문 화면에 카드/간편결제·계좌이체 선택지가 없다", !/카카오페이|토스페이|신용카드|계좌이체 \(/.test(body), "");
  await buyer.page.locator(".checkout-pay-btn").dblclick();
  await buyer.page.waitForTimeout(3000);
  await shot(buyer.page, "G1-done");
  const orders = one(`select count(*)||':'||coalesce(max(status),'-') from orders where profile_id='${member(36).profileId}'`);
  const mems = one(`select count(*) from memberships where profile_id='${member(36).profileId}'`);
  check("G1", "회원: 직접결제 주문(버튼 연타) → pending 1건, 수강권 없음", orders === "1:pending" && mems === "0", `orders=${orders} mems=${mems} screen=${(await text(buyer.page)).slice(0, 80)}`);
});

const o = await session(browser, s.ownerA.email);
await step("G2", "관리자: 주문 확정·발급(연타) → 수강권 1·매출 1", async () => {
  await visit(o.page, "/manager/orders", 3500);
  await shot(o.page, "G2-orders");
  await o.page.locator("button.order-done-btn").first().click();
  await confirmDialog(o.page);
  await o.page.waitForTimeout(3000);
  await shot(o.page, "G2-done");
  const st = one(`select o.status||':'||(select count(*) from memberships where profile_id=o.profile_id)||':'||(select count(*) from payments where order_id=o.id) from orders o where o.profile_id='${member(36).profileId}'`);
  check("G2", "관리자: 주문 확정·발급(연타) → 수강권 1·매출 1", st === "done:1:1", st);
});
await step("G3", "회원: 발급 후 구매 내역·예약 가능 반영", async () => {
  await visit(buyer.page, "/mypage");
  const body = await text(buyer.page);
  check("G3", "회원: 발급 후 구매 내역·예약 가능 반영", /그룹 10회권/.test(body) && /10회 \/ 10회 남음/.test(body));
});

await step("F1", "관리자: 오늘 수업 명단에서 출석 → 정정(결석 노쇼) → 새로고침 유지", async () => {
  await visit(m.page, `/reservation?center=${s.centerA}`);
  await m.page.locator(".class-right .mini-btn").first().click();
  await m.page.waitForTimeout(1200);
  await m.page.getByRole("button", { name: "예약하기", exact: true }).last().click();
  await m.page.waitForTimeout(2000);
  await visit(o.page, "/manager", 3500);
  await o.page.getByText(/예약 \d+\/\d+/).first().click();
  await o.page.waitForTimeout(2000);
  await shot(o.page, "F1-roster");
  // 시작 전 수업: 확인창이 떠야 하고, 취소하면 아무것도 바뀌지 않아야 한다.
  await o.page.locator("button.att-btn", { hasText: /^출석$/ }).first().click();
  await o.page.locator(".confirm-overlay button").first().waitFor({ timeout: 8000 });
  await shot(o.page, "F1-before-start");
  await o.page.locator(".confirm-overlay button").first().click(); await o.page.waitForTimeout(1500);
  check("F0", "시작 전 수업의 출석은 확인창을 거치고, 취소하면 변화가 없다(관리 홈)", resv(1, s.today) === "1:confirmed", resv(1, s.today));
  psql(`update classes set start_time = now() - interval '1 hour', end_time = now() - interval '10 minutes' where id='${s.today}'`);
  await visit(o.page, "/manager", 3500);
  await o.page.getByText(/예약 \d+\/\d+/).first().click();
  await o.page.waitForTimeout(2000);
  const handleDialog = async () => { if (await o.page.locator(".confirm-overlay button").count()) await confirmDialog(o.page); };
  await o.page.locator("button.att-btn", { hasText: /^출석$/ }).first().dblclick(); await handleDialog(); await o.page.waitForTimeout(2000);
  const a1 = resv(1, s.today), l1 = passLeft(1);
  await o.page.locator("button.att-btn", { hasText: "노쇼" }).first().click(); await handleDialog(); await o.page.waitForTimeout(2000);
  const a2 = resv(1, s.today), l2 = passLeft(1);
  await shot(o.page, "F1-after");
  check("F1", "관리자: 오늘 수업 명단에서 출석 → 정정(결석 노쇼) → 새로고침 유지", a1 === "1:attended" && a2 === "1:no_show" && l1 === "9" && l2 === "9", `${a1}/${l1} → ${a2}/${l2}`);
});

await step("D1", "관리자: 회원 상세에서 수강권 지급(연타) → 1건만", async () => {
  await visit(o.page, "/manager/members", 3500);
  await o.page.getByText(member(37).name, { exact: true }).first().click();
  await o.page.waitForTimeout(2000);
  await o.page.getByRole("button", { name: "+ 수강권 지급" }).click();
  await o.page.waitForTimeout(2000);
  await shot(o.page, "D1-sheet");
  const select = o.page.locator("select").filter({ hasText: "그룹 10회권" }).first();
  if (await select.count()) await select.selectOption({ value: s.products.ten });
  else await o.page.getByText("그룹 10회권", { exact: false }).last().click();
  await o.page.waitForTimeout(800);
  await shot(o.page, "D1-filled");
  await o.page.getByRole("button", { name: "지급하기" }).dblclick();
  await o.page.waitForTimeout(3000);
  await shot(o.page, "D1-done");
  const n = one(`select count(*) from memberships where profile_id='${member(37).profileId}'`);
  check("D1", "관리자: 회원 상세에서 수강권 지급(연타) → 1건만", n === "1", `memberships=${n} pay=${one(`select coalesce(string_agg(total_amount||'/'||cash_amount||'/'||card_amount,','),'-') from payments where profile_id='${member(37).profileId}'`)}`);
});

await step("H1", "관리자: 매출 화면 금액 = DB 합계", async () => {
  await visit(o.page, "/manager", 3500);
  const body = await text(o.page);
  const total = Number(one(`select coalesce(sum(total_amount),0) from payments where center_id='${s.centerA}' and status='paid'`));
  await shot(o.page, "H1-home");
  check("H1", "관리자: 매출 화면 금액 = DB 합계", body.includes(total.toLocaleString("ko-KR") + "원"), `db=${total}`);
});

// 작은 화면·다크 모드: 가로 넘침과 렌더 오류
for (const [who, email, paths] of [["member", member(2).email, [`/center/${s.centerA}`, `/reservation?center=${s.centerA}`, "/mypage", "/my-reservations", "/purchases", "/notifications"]], ["owner", s.ownerA.email, ["/manager", "/manager/members", "/manager/classes", "/manager/orders", "/manager/sales", "/manager/settings", "/manager/staff", "/manager/membership-rules", "/manager/holidays", "/manager/center-info", "/manager/rooms"]]]) {
  for (const colorScheme of ["light", "dark"]) {
    const v = await session(browser, email, { viewport: { width: 320, height: 700 }, colorScheme });
    const bad = [];
    for (const p of paths) {
      await visit(v.page, p, 2000);
      const over = await v.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      const body = await text(v.page);
      if (over > 1 || /Application error|예기치 못한 오류/.test(body) || body.trim().length < 10 || /불러오는 중/.test(body)) bad.push(`${p.split("?")[0]}(overflow=${over}${/불러오는 중/.test(body) ? ",loading" : ""})`);
      await shot(v.page, `J-${who}-${colorScheme}-${p.split("?")[0].replaceAll("/", "_").slice(1, 40)}`);
    }
    check(`J-${who}-${colorScheme}`, `320px ${colorScheme}: ${paths.length}개 화면 가로 넘침·오류·무한 로딩 없음`, bad.length === 0, bad.join(" "));
    await v.ctx.close();
  }
}

check("Z", "브라우저 pageerror 없음", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
writeFileSync(`${OUT}/results.json`, JSON.stringify({ results, blockedExternalHosts: [...external] }, null, 1));
console.log(`${results.filter((r) => r.status === "PASS").length}/${results.length} PASS; 차단한 외부 호스트: ${[...external].join(",") || "없음"}`);
await browser.close();
