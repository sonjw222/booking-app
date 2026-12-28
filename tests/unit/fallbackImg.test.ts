import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { freshState, onImgError, onOnline, syncState } from "../../app/components/fallbackImgState";

const A = "https://x.supabase.co/storage/v1/object/public/avatars/a.jpg";
const B = "https://x.supabase.co/storage/v1/object/public/avatars/b.jpg";

describe("fallbackImgState (순수 상태 전이)", () => {
  it("정상 이미지: 실패 없음", () => {
    expect(freshState(A).failed).toBe(false);
  });
  it("404: 같은 src 의 오류는 실패로 기록", () => {
    expect(onImgError(freshState(A), A, A).failed).toBe(true);
  });
  it("src A→B: 이전 src 의 실패는 새 src 에 이어지지 않는다", () => {
    const failedA = onImgError(freshState(A), A, A);
    expect(syncState(failedA, B)).toEqual(freshState(B));
  });
  it("src A→B→A: A 로 돌아오면 이전 실패를 버리고 다시 시도한다", () => {
    let s = onImgError(freshState(A), A, A);
    s = syncState(s, B);
    s = syncState(s, A);
    expect(s.failed).toBe(false);
    expect(s.retried).toBe(false);
  });
  it("지연된 이전 src 오류: 현재 src 가 B 일 때 A 의 오류 이벤트는 무시", () => {
    const s = onImgError(freshState(B), B, A);
    expect(s.failed).toBe(false);
    expect(s.src).toBe(B);
  });
  it("지연된 이전 src 오류가 늦게 와도(상태가 아직 A) 현재 src B 기준으로 정렬 후 무시", () => {
    const failedA = onImgError(freshState(A), A, A);
    const s = onImgError(failedA, B, A);
    expect(s).toEqual(freshState(B));
  });
  it("오류 이벤트의 src 를 알 수 없으면(null) 현재 src 의 오류로 본다", () => {
    expect(onImgError(freshState(A), A, null).failed).toBe(true);
  });
  it("네트워크 복구: 실패한 src 는 1회만 재시도(nonce 증가, retried 표시)", () => {
    const failed = onImgError(freshState(A), A, A);
    const retry = onOnline(failed, A);
    expect(retry).toMatchObject({ failed: false, retried: true, nonce: 1 });
  });
  it("재시도 후 다시 실패하면 더 이상 재시도하지 않는다(무한 재요청 없음)", () => {
    let s = onOnline(onImgError(freshState(A), A, A), A);
    s = onImgError(s, A, A);
    expect(s.failed).toBe(true);
    const again = onOnline(s, A);
    expect(again).toBe(s);
    expect(again.nonce).toBe(1);
  });
  it("실패하지 않은 이미지는 online 이벤트에 영향 없음", () => {
    const s = freshState(A);
    expect(onOnline(s, A)).toBe(s);
  });
  it("오류가 중복 발생해도 상태는 한 번만 실패로 바뀐다", () => {
    const once = onImgError(freshState(A), A, A);
    expect(onImgError(once, A, A)).toBe(once);
  });
});

// 컴포넌트 렌더는 jsdom 이 없는 node 환경이라 소스 계약만 고정한다. 실제 브라우저 동작은 images_fallback.perf.ts 로 검증.
const src = readFileSync("app/components/FallbackImg.tsx", "utf8");
describe("FallbackImg 계약", () => {
  it("오류 이벤트를 낸 img 의 src 를 현재 src 와 비교해 반영한다", () => {
    expect(src).toContain('const evSrc = e.currentTarget.getAttribute("src")');
    // setState 업데이터 안에서 e.currentTarget 을 읽으면 null 이다(브라우저 QA 에서 재시도 후 2번째 오류 때 앱 오류 화면 발생) — 반드시 이벤트 시점에 먼저 읽는다.
    expect(src).not.toMatch(/setState\(\(prev\) => [^;]*e\.currentTarget/);
    expect(src).toContain("onImgError");
  });
  it("img 는 src+재시도 횟수로 key 를 줘 src 변경 시 새 요소로 교체한다", () => {
    expect(src).toContain("key={`${src}#${cur.nonce}`}");
  });
  it("빈 src 는 요청 없이 fallback", () => {
    expect(src).toContain('src === "" || cur.failed');
  });
  it("alt 기본값은 빈 문자열(장식 이미지) 이고 className 등 나머지 속성은 그대로 전달한다", () => {
    expect(src).toContain('alt={img.alt ?? ""}');
    expect(src).toContain("{...img}");
  });
  it("online 재시도 리스너는 실패+미재시도 상태에서만 등록하고 정리한다", () => {
    expect(src).toContain('addEventListener("online"');
    expect(src).toContain('removeEventListener("online"');
    expect(src).toContain("waitingForOnline");
  });
});
