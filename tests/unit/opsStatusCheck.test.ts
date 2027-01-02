import { describe, expect, it, vi } from "vitest";
import * as statusCheck from "../../scripts/ops/statusCheck.mjs";

// .mjs 스크립트는 JSDoc 타입이 없어 추론 타입이 좁다 — 테스트용 명시 인터페이스로 본다.
type Rec = Record<string, unknown>;
interface StatusCheckApi {
  classifyError(e: unknown): string;
  classifyStatus(n: number): string | null;
  checkHttp(url: string, o?: Rec): Promise<Rec>;
  evaluateTlsExpiry(iso: string, warn: number, now: number): Rec;
  checkTls(host: string, o?: Rec): Promise<Rec>;
  checkOptional(name: string, fn?: () => unknown, ms?: number): Promise<Rec>;
  runStatusCheck(o?: Rec): Promise<{ failed: number; results: Rec[] }>;
}
const sc = statusCheck as unknown as StatusCheckApi;

const res = (status: number) => ({ status }) as Response;
const noSleep = async () => {};

describe("ops statusCheck (mock HTTP only)", () => {
  it("classifies network errors", () => {
    expect(sc.classifyError({ name: "TimeoutError" })).toBe("timeout");
    expect(sc.classifyError({ code: "ENOTFOUND" })).toBe("dns");
    expect(sc.classifyError({ cause: { code: "ENOTFOUND" } })).toBe("dns");
    expect(sc.classifyError({ code: "CERT_HAS_EXPIRED" })).toBe("tls");
    expect(sc.classifyError({ code: "ECONNREFUSED" })).toBe("connection");
    expect(sc.classifyError(new Error("x"))).toBe("unknown");
  });

  it("classifies HTTP status", () => {
    expect(sc.classifyStatus(200)).toBeNull();
    expect(sc.classifyStatus(307)).toBeNull();
    expect(sc.classifyStatus(401)).toBe("auth");
    expect(sc.classifyStatus(403)).toBe("auth");
    expect(sc.classifyStatus(404)).toBe("http_4xx");
    expect(sc.classifyStatus(429)).toBe("http_429");
    expect(sc.classifyStatus(503)).toBe("http_5xx");
  });

  it("retries 5xx a bounded number of times then fails", async () => {
    const fetchImpl = vi.fn(async () => res(503));
    const r = await sc.checkHttp("https://x.test/?token=abc123456789", { fetchImpl, sleepImpl: noSleep, retries: 2 });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(r).toMatchObject({ status: "fail", errorClass: "http_5xx", attempts: 3, retryable: true });
    expect(String(r.check)).not.toContain("token");
  });

  it("recovers when a retry succeeds", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(res(502)).mockResolvedValueOnce(res(200));
    const r = await sc.checkHttp("https://x.test/", { fetchImpl, sleepImpl: noSleep });
    expect(r).toMatchObject({ status: "ok", attempts: 2 });
  });

  it("does not retry auth or 4xx", async () => {
    const fetchImpl = vi.fn(async () => res(403));
    const r = await sc.checkHttp("https://x.test/", { fetchImpl, sleepImpl: noSleep });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ errorClass: "auth", retryable: false });
  });

  it("never retries tls errors; dns/timeouts are retried", async () => {
    const tlsFetch = vi.fn(async () => { throw Object.assign(new Error("bad"), { code: "CERT_HAS_EXPIRED" }); });
    expect((await sc.checkHttp("https://x.test/", { fetchImpl: tlsFetch, sleepImpl: noSleep })).errorClass).toBe("tls");
    expect(tlsFetch).toHaveBeenCalledTimes(1);
    const dnsFetch = vi.fn(async () => { throw Object.assign(new Error("nx"), { code: "ENOTFOUND" }); });
    await sc.checkHttp("https://x.test/", { fetchImpl: dnsFetch, sleepImpl: noSleep, retries: 1 });
    expect(dnsFetch).toHaveBeenCalledTimes(2);
  });

  it("passes an abort signal (timeout) and only uses GET", async () => {
    const fetchImpl = vi.fn(async (_u: string, init: RequestInit) => { expect(init.signal).toBeInstanceOf(AbortSignal); expect(init.method).toBe("GET"); return res(200); });
    await sc.checkHttp("https://x.test/", { fetchImpl, timeoutMs: 1000 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("masks secrets in error details", async () => {
    const fetchImpl = vi.fn(async () => { throw new Error("fail Bearer abcdefghijklmnop user@example.com postgresql://u:p@h/db 010-1234-5678"); });
    const r = await sc.checkHttp("https://x.test/", { fetchImpl, sleepImpl: noSleep, retries: 0 });
    expect(String(r.detail)).not.toMatch(/abcdefghijklmnop|user@example|postgresql:|1234-5678/);
  });

  it("evaluates TLS expiry", () => {
    const now = Date.parse("2026-12-24T00:00:00Z");
    expect(sc.evaluateTlsExpiry("2027-02-04T00:00:00Z", 21, now).status).toBe("ok");
    expect(sc.evaluateTlsExpiry("2027-01-05T00:00:00Z", 21, now).status).toBe("warn");
    expect(sc.evaluateTlsExpiry("2026-12-01T00:00:00Z", 21, now).status).toBe("fail");
  });

  it("checkTls uses injected probe; untrusted cert fails", async () => {
    const ok = await sc.checkTls("x.test", { probe: async () => ({ validTo: "2099-01-01", authorized: true }) });
    expect(ok.status).toBe("ok");
    const bad = await sc.checkTls("x.test", { probe: async () => ({ validTo: "2099-01-01", authorized: false }) });
    expect(bad).toMatchObject({ status: "fail", errorClass: "tls" });
  });

  it("optional providers: not_measured when absent, timeout when hanging", async () => {
    expect((await sc.checkOptional("a", undefined)).status).toBe("not_measured");
    const r = await sc.checkOptional("a", () => new Promise(() => {}), 20);
    expect(r).toMatchObject({ status: "fail", errorClass: "timeout" });
  });

  it("runStatusCheck rejects non-https base and counts failures", async () => {
    await expect(sc.runStatusCheck({ base: "http://x.test" })).rejects.toThrow();
    const fetchImpl = vi.fn(async () => res(200));
    const rep = await sc.runStatusCheck({ base: "https://x.test", fetchImpl, probe: async () => ({ validTo: "2099-01-01", authorized: true }) });
    expect(rep.failed).toBe(0);
    expect(rep.results.filter((r) => r.status === "not_measured")).toHaveLength(3);
  });
});
