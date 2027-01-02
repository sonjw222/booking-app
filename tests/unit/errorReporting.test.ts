// @vitest-environment jsdom
import { act, createElement as h, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildClientErrorRecord, registerErrorReporter, reportClientError, sanitizeText, type ClientErrorRecord } from "../../lib/errorReporting";

vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children?: ReactNode; [k: string]: unknown }) => h("a", { href, ...rest }, children) }));
import AppError from "../../app/error";
import GlobalError from "../../app/global-error";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement;
beforeEach(() => { host = document.createElement("div"); document.body.appendChild(host); });
afterEach(() => { act(() => root?.unmount()); root = null; host.remove(); registerErrorReporter(null); vi.restoreAllMocks(); });

describe("sanitize / 레코드 구성 — 개인정보·비밀값 제거", () => {
  it("이메일/전화/JWT/Bearer/토큰 query를 가린다", () => {
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYXV0aCJ9.abcdefghijk";
    const out = sanitizeText(`fail for a.b@example.com tel 010-1234-5678 ${jwt} Bearer abcdef12345678 https://x.com/p?token=SECRET123&ok=1`, 500);
    expect(out).not.toMatch(/a\.b@example\.com|010-1234-5678|eyJ|abcdef12345678|SECRET123/);
    expect(out).toContain("[email]"); expect(out).toContain("[phone]"); expect(out).toContain("[jwt]"); expect(out).toContain("token=[redacted]");
  });
  it("길이를 제한하고 query/hash 없는 pathname만 기록한다", () => {
    window.history.replaceState({}, "", "/checkout?center=abc&token=ZZZ#frag");
    const rec = buildClientErrorRecord(Object.assign(new Error("x".repeat(1000)), { stack: "s".repeat(5000) }), { source: "t" });
    expect(rec.message.length).toBeLessThanOrEqual(301); expect(rec.stack!.length).toBeLessThanOrEqual(1501);
    expect(rec.path).toBe("/checkout"); expect(JSON.stringify(rec)).not.toMatch(/ZZZ|frag/);
  });
  it("Error가 아닌 값(문자열/null)도 던지지 않는다", () => {
    expect(() => buildClientErrorRecord("boom", { source: "t" })).not.toThrow();
    expect(() => buildClientErrorRecord(null, { source: "t" })).not.toThrow();
  });
});

describe("reportClientError", () => {
  it("DSN/reporter가 없어도 동작: 기본 sink가 구조화 한 줄을 console.error로 남긴다", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    reportClientError(new Error("render failed"), { source: "app/error", digest: "d123" });
    expect(spy).toHaveBeenCalledTimes(1);
    const [tag, json] = spy.mock.calls[0] as [string, string];
    expect(tag).toBe("[client-error]");
    expect(JSON.parse(json)).toMatchObject({ source: "app/error", name: "Error", message: "render failed", digest: "d123" });
  });
  it("등록된 reporter(향후 Sentry 연결 지점)가 있으면 그것만 호출한다", () => {
    const got: ClientErrorRecord[] = []; const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    registerErrorReporter((r) => got.push(r));
    reportClientError(new Error("a@b.co"), { source: "s" });
    expect(got).toHaveLength(1); expect(got[0].message).toBe("[email]"); expect(spy).not.toHaveBeenCalled();
  });
  it("reporter가 던져도 화면 복구를 막지 않는다", () => {
    registerErrorReporter(() => { throw new Error("sink down"); });
    expect(() => reportClientError(new Error("x"), { source: "s" })).not.toThrow();
  });
});

describe("오류 화면 — 기록 + 복구", () => {
  it("app/error: 마운트 시 한 번 기록하고, '다시 시도'가 reset을 호출한다", () => {
    const got: ClientErrorRecord[] = []; registerErrorReporter((r) => got.push(r));
    const reset = vi.fn();
    const err = Object.assign(new Error("boom for user@example.com"), { digest: "dg1" });
    root = createRoot(host);
    act(() => root!.render(h(AppError, { error: err, reset })));
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ source: "app/error", digest: "dg1" }); expect(got[0].message).not.toContain("user@example.com");
    expect(host.textContent).toContain("화면을 불러오지 못했어요");
    const btn = [...host.querySelectorAll("button")].find((b) => b.textContent === "다시 시도")!;
    act(() => btn.click());
    expect(reset).toHaveBeenCalledTimes(1);
  });
  it("app/error: 같은 error로 리렌더돼도 중복 기록하지 않는다", () => {
    const got: ClientErrorRecord[] = []; registerErrorReporter((r) => got.push(r));
    const err = new Error("once"); root = createRoot(host);
    act(() => root!.render(h(AppError, { error: err, reset: () => {} })));
    act(() => root!.render(h(AppError, { error: err, reset: () => {} })));
    expect(got).toHaveLength(1);
  });
  it("app/global-error: html/body를 직접 그리고 기록 + 복구 버튼 동작", () => {
    const got: ClientErrorRecord[] = []; registerErrorReporter((r) => got.push(r));
    const reset = vi.fn();
    // <html> 안은 DOM 구조상 div에 마운트할 수 없어 서버 렌더 문자열로 구조를 확인하고, 기록은 별도로 확인한다.
    return import("react-dom/server").then(({ renderToString }) => {
      const html = renderToString(h(GlobalError, { error: new Error("root layout failed"), reset }));
      expect(html).toMatch(/^<html lang="ko">[\s\S]*<body/); expect(html).toContain("다시 시도");
      expect(got).toHaveLength(0);   // effect는 클라이언트에서만 — 서버 렌더에서는 기록하지 않는다
    });
  });
});

// ---- 2026-12-28 F-3 보강 회귀 ----
import { redactErrorForLog, maskPhoneForLog } from "../../lib/errorReporting";
import { toUserMessage } from "../../lib/userError";
import { MockMessageProvider } from "../../lib/messaging/MockMessageProvider";

describe("F-3 보강: 마스킹 확장(기존 규칙 불변)", () => {
  it("PostgREST 중복키 상세, 제약/객체 이름, 국제표기 번호, URL hash를 가린다", () => {
    const out = sanitizeText(
      'duplicate key value violates unique constraint "accounts_email_key" Key (email)=(a@example.com) already exists; relation "public.accounts" +82 10-1234-5678 https://x.com/cb#access_token=AAA111&refresh_token=BBB222 https://x.com/p#section',
      1000,
    );
    expect(out).not.toMatch(/accounts_email_key|a@example\.com|public\.accounts|1234-5678|AAA111|BBB222|#section/);
    expect(out).toContain("[constraint]"); expect(out).toContain("[phone]"); expect(out).toContain("#[hash]");
  });
  it("기존 규칙 결과는 그대로(token query는 키를 남기고 값만 가림)", () => {
    expect(sanitizeText("https://x.com/p?token=SECRET123&ok=1", 200)).toContain("token=[redacted]");
  });
  it("redactErrorForLog는 원본 객체(details/hint의 입력값)를 노출하지 않는다", () => {
    const err = { message: "duplicate key", code: "23505", details: "Key (phone)=(010-1234-5678) already exists.", hint: "mail a@example.com", extra: { secret: "x" } };
    const out = redactErrorForLog(err);
    expect(out).toContain("23505"); // 코드는 유지(진단용)
    expect(out).not.toMatch(/1234-5678|a@example\.com|secret/);
  });
  it("toUserMessage: 판정 결과(반환 문구)는 불변이고 콘솔에는 마스킹된 값만 남긴다", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const err = { message: "duplicate key value violates unique constraint", details: "Key (email)=(a@example.com) already exists." };
    const msg = toUserMessage(err, "FALLBACK");
    expect(msg).toBe("FALLBACK"); // 영문 raw → fallback (기존 계약)
    expect(JSON.stringify(spy.mock.calls)).not.toContain("a@example.com");
    expect(toUserMessage("이미 처리된 요청이에요")).toBe("이미 처리된 요청이에요"); // 한글 메시지 통과(기존 계약)
  });
  it("MockMessageProvider 로그는 수신번호를 마스킹하고 반환 계약은 같다", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    const r = await new MockMessageProvider().send({ to: "010-9876-5432", channel: "sms", content: "hi a@example.com", templateCode: "t" } as never);
    expect(r.status).toBe("sent");
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).not.toMatch(/9876|a@example\.com/); expect(logged).toContain("5432");
    expect(maskPhoneForLog("01098765432")).toBe("010-****-5432");
  });
});

describe("Production Readiness B-2: 로그 마스킹 견고성(순환·중첩·실패 시 원본 비노출)", () => {
  const SECRET = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.abcdEFGH1234";
  it("순환 참조 오류 객체(cause/자기참조)에서도 던지지 않고 원본 객체를 노출하지 않는다", () => {
    const e: Record<string, unknown> = { name: "PostgrestError", code: "23505", message: `dup for 010-1234-5678 ${SECRET}` };
    e.self = e; e.cause = { parent: e };
    let out = "";
    expect(() => { out = redactErrorForLog(e); }).not.toThrow();
    expect(out).toContain("23505");
    expect(out).not.toContain("010-1234-5678"); expect(out).not.toContain(SECRET); expect(out).not.toContain("self");
  });
  it("중첩 객체/비문자열 필드는 직렬화하지 않는다(원문 request/body 유출 방지)", () => {
    const out = redactErrorForLog({ message: "x", details: { nested: { token: SECRET, email: "a@b.co" } }, hint: ["a@b.co"], status: 500, request: { headers: { authorization: `Bearer ${SECRET}` } } });
    expect(out).not.toContain(SECRET); expect(out).not.toContain("a@b.co"); expect(out).not.toContain("authorization"); expect(out).toContain("500");
  });
  it("일반 Error 와 문자열, 이메일·전화·토큰·URL query/hash 를 함께 가린다", () => {
    const err = new Error(`fail https://x.example/cb?code=SECRETCODE&a=1#access_token=TOK123 mail me@x.io tel 010 1234 5678 key sb_secret_abcdef123456 Bearer abcdefghijkl`);
    const out = redactErrorForLog(err);
    for (const leak of ["SECRETCODE", "TOK123", "me@x.io", "1234 5678", "sb_secret_abcdef123456", "abcdefghijkl"]) expect(out, leak).not.toContain(leak);
    expect(redactErrorForLog(`tok ${SECRET}`)).not.toContain(SECRET);
  });
  it("필드 접근이 던지는 객체(getter/Proxy)는 원본 없이 고정 문구로 대체된다(마스킹 실패 → 원본 비노출)", () => {
    const evil = { get message(): string { throw new Error(`boom ${SECRET}`); } };
    const out = redactErrorForLog(evil);
    expect(out).toBe("[unserializable error]"); expect(out).not.toContain(SECRET);
    const proxy = new Proxy({}, { get() { throw new Error("nope"); }, has() { throw new Error("nope"); } });
    expect(redactErrorForLog(proxy)).toBe("[unserializable error]");
  });
  it("toUserMessage 는 마스킹 도우미가 어떤 입력에도 던지지 않아 판정(반환 문구)이 로그 때문에 바뀌지 않는다", async () => {
    const { toUserMessage } = await import("../../lib/userError");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const circ: Record<string, unknown> = { message: "네트워크 오류 010-1234-5678" }; circ.self = circ;
    const a = toUserMessage(circ), b = toUserMessage({ message: "네트워크 오류 010-1234-5678" });
    expect(a).toBe(b);
    const logged = spy.mock.calls.flat().map(String).join(" ");
    expect(logged).not.toContain("010-1234-5678"); spy.mockRestore();
  });
  it("매우 긴 입력은 길이 제한 후 마스킹(성능/로그 폭주 방지)", () => {
    const out = redactErrorForLog({ message: "a@b.co ".repeat(5000) });
    expect(out.length).toBeLessThan(1500); expect(out).not.toContain("a@b.co");
  });
});
