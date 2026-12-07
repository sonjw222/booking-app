/*
  통합 테스트 fixture 의 날짜 계산 헬퍼 — 테스트 전용(앱 코드 아님), 머신 시간대·현재 시각에 의존하지 않도록 now 를 주입할 수 있다(Issue #289).
  tests/integration/setup.ts 의 createTestMembership 이 쓰던 인라인 계산을 그대로 옮긴 것(동작 동일): 활성 수강권은 지금 + 60일, 만료 수강권은 지금 - 24시간의 날짜(UTC 달력 YYYY-MM-DD).
  UTC/KST 날짜가 다른 시각(KST 00:00~08:59)에도 활성은 KST 오늘보다 59일 이상 뒤, 만료는 KST 오늘보다 앞이다 — tests/unit/integrationFixtureDates.test.ts 가 고정 시각으로 검증한다.
*/
const DAY_MS = 24 * 3600 * 1000;

export function testMembershipExpiryDate(expired: boolean, nowMs: number = Date.now()): string {
  return new Date(expired ? nowMs - DAY_MS : nowMs + 60 * DAY_MS).toISOString().slice(0, 10);
}
