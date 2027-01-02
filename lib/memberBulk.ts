/* 회원 일괄 변경 — 기존 한 명용 저장 함수를 차례로 호출한다(서버 권한·휴면 연장 규칙을 그대로 따른다). */
export const MEMBER_BULK_EDIT_ENABLED = process.env.NEXT_PUBLIC_MEMBER_BULK_EDIT_ENABLED === "true";

export type BulkFailure<T> = { item: T; message: string };

/** 하나가 실패해도 나머지는 계속한다. 순서대로 실행해 서버에 동시 요청을 몰지 않는다. */
export async function runBulk<T>(items: T[], apply: (item: T) => Promise<unknown>): Promise<{ done: T[]; failed: BulkFailure<T>[] }> {
  const done: T[] = [], failed: BulkFailure<T>[] = [];
  for (const item of items) {
    try { await apply(item); done.push(item); }
    catch (e) { failed.push({ item, message: e instanceof Error ? e.message : "알 수 없는 오류" }); }
  }
  return { done, failed };
}
