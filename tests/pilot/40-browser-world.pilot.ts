// 브라우저 QA 용 월드: 오늘·내일 수업을 만든다(PILOT_BROWSER_WORLD=1 일 때만).
import { it } from "vitest";
import { createClass } from "../../lib/classes";
import { writeFileSync } from "node:fs";
import { ensureSeed } from "./seed";
import { as, kstDate, slot, sql } from "./harness";

it.runIf(process.env.PILOT_BROWSER_WORLD === "1")("browser world", async () => {
  const s = await ensureSeed();
  await as(s.ownerA.email);
  const today = await createClass(s.centerA, { title: "오늘 필라테스", date: kstDate(), start: "23:00", end: "23:50", capacity: 8, allowGoods: true });
  const tomorrow = await createClass(s.centerA, { title: "내일 요가", ...slot(26), capacity: 2, allowGoods: true });
  sql(`update center_settings set waitlist_weekly_limit=5 where center_id='${s.centerA}'`);
  writeFileSync("test-results/pilot/world.json", JSON.stringify({ ...s, today, tomorrow }));
});
