// 파일럿 브라우저 회복성 — 오프라인 / 응답 유실 후 재시도 / 처리 중 새로고침 / 320px 다크. 실행 전: 40-browser-world 시드.
import { chromium, session, visit, text, world as s, psql, OUT } from "./browserLib.mjs";

const out = (id, ok, detail) => console.log(`${ok ? "PASS" : "FAIL"} ${id} — ${String(detail).replace(/\s+/g, " ").slice(0, 220)}`);
const member = (i) => s.members[i - 1];
const active = (i) => psql(`select count(*) from reservations where profile_id='${member(i).profileId}' and class_id='${s.today}' and status<>'cancelled'`);
const left = (i) => psql(`select remaining_count from memberships where profile_id='${member(i).profileId}' and center_id='${s.centerA}' and status='active' order by issued_at limit 1`);
const BOOK = /\/rest\/v1\/rpc\/book_/;
const openSheet = async (page) => {
  await visit(page, `/reservation?center=${s.centerA}`);
  await page.locator(".class-right .mini-btn").first().click();
  await page.waitForTimeout(1500);
};
const submit = async (page) => { await page.getByRole("button", { name: "예약하기", exact: true }).last().click(); await page.waitForTimeout(3000); };

const browser = await chromium.launch();

const a = await session(browser, member(2).email);
await openSheet(a.page);
await a.ctx.setOffline(true);
await submit(a.page);
out("R1 오프라인 예약: 데이터 변화 없음", active(2) === "0" && left(2) === "10", `resv=${active(2)} left=${left(2)}`);
out("R1-msg 화면 문구(사람 확인용)", true, (await text(a.page)).slice(-220));
await a.page.screenshot({ path: `${OUT}/R1-offline.png` });
await a.ctx.setOffline(false);
await submit(a.page).catch(() => {});
out("R2 재연결 후 같은 화면에서 재시도: 1건·1회 차감", active(2) === "1" && left(2) === "9", `resv=${active(2)} left=${left(2)}`);

const b = await session(browser, member(3).email);
await openSheet(b.page);
await b.page.route(BOOK, async (r) => { await r.fetch(); await r.abort(); });
await submit(b.page);
out("R3 서버 처리 후 응답 유실: 1건·1회 차감", active(3) === "1" && left(3) === "9", `resv=${active(3)} left=${left(3)}`);
out("R3-msg 화면 문구(사람 확인용)", true, (await text(b.page)).slice(-220));
await b.page.screenshot({ path: `${OUT}/R3-lost.png` });
await b.page.unroute(BOOK);
await submit(b.page).catch(() => {});
out("R4 유실 후 재시도: 중복 예약·추가 차감 없음", active(3) === "1" && left(3) === "9", `resv=${active(3)} left=${left(3)}`);

const c = await session(browser, member(4).email);
await openSheet(c.page);
await c.page.route(BOOK, async (r) => { const res = await r.fetch(); await new Promise((z) => setTimeout(z, 2000)); await r.fulfill({ response: res }).catch(() => {}); });
await c.page.getByRole("button", { name: "예약하기", exact: true }).last().click();
await c.page.waitForTimeout(700);
await c.page.reload(); await c.page.waitForTimeout(3500);
const btn = await c.page.locator(".class-right .mini-btn").first().innerText();
out("R5 처리 중 새로고침: 1건·1회 차감, 화면은 '취소' 상태", active(4) === "1" && left(4) === "9" && /취소/.test(btn), `resv=${active(4)} left=${left(4)} btn=${btn}`);

const d = await session(browser, member(5).email);
await d.page.setViewportSize({ width: 320, height: 640 });
await d.page.emulateMedia({ colorScheme: "dark" });
await d.page.addInitScript(() => localStorage.setItem("theme", "dark"));
for (const [name, path] of [["mypage", "/mypage"], ["reservation", `/reservation?center=${s.centerA}`], ["purchases", "/purchases"], ["checkout", `/checkout?center=${s.centerA}&product=${s.products.ten}`]]) {
  await visit(d.page, path, 3000);
  const over = await d.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  out(`R6 320px 다크 ${name}: 가로 넘침 없음`, over <= 1, `overflow=${over}px`);
  await d.page.screenshot({ path: `${OUT}/R6-${name}.png`, fullPage: true });
}
await browser.close();
