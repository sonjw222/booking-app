/*
  KST "오늘 안의 미래 시각" 계산 — 테스트 전용. tests/integration/setup.ts 에서 옮겼다(동작 동일, now 주입만 추가: 2027-01-02, Issue #292 경계 검증).
  머신 시간대를 쓰지 않는다(UTC 산술은 달력 숫자 계산에만, 실제 시각은 명시적 +09:00 오프셋으로만 만든다).
  KST 자정까지 minRunwayMinutes 의 여유도 없으면(기본 23:58~24:00) 의도적으로 throw 한다 — 이 창에 시작한 통합 테스트는 실패가 아니라 "자정 이후 재실행" 안내다.
*/
export function kstSafeSameDayFutureTime(preferredMinutesFromNow = 180, minRunwayMinutes = 2, now: Date = new Date()): Date {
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
