#!/usr/bin/env node
// 읽기 전용 운영 상태 점검(후보) — Production Reliability Sprint A-3.
//
// 하는 일: 공개 URL에 GET, TLS 인증서 만료일 확인, (선택) 주입된 읽기 전용 조회 함수 호출.
// 하지 않는 일: 로그인/구매/예약/알림 발송, 쓰기 요청(GET/HEAD 외 메서드 금지), 스케줄 등록, 환경변수·시크릿 변경.
// 기본 실행은 외부 네트워크 접근이 필요하지만 모든 호출에 타임아웃과 제한된 재시도가 있다.
//
//   node scripts/ops/statusCheck.mjs [--base https://mwhabit.com] [--json]
//
// 종료 코드: 0 = 모두 ok, 1 = 하나 이상 fail, 2 = 인자 오류. NOT_MEASURED는 fail로 세지 않는다.

import tls from "node:tls";
import { pathToFileURL } from "node:url";

export const DEFAULTS = Object.freeze({
  timeoutMs: 8000,
  retries: 2, // 최초 시도 + 최대 2회 재시도(총 3회)
  backoffMs: 500,
  tlsWarnDays: 21,
  paths: ["/", "/login", "/products"],
});

// 오류 분류. retryable 은 "같은 요청을 다시 보내볼 가치가 있는가".
export const ERROR_CLASSES = Object.freeze({
  timeout: { retryable: true },
  dns: { retryable: true },
  tls: { retryable: false },
  connection: { retryable: true },
  http_5xx: { retryable: true },
  http_429: { retryable: true },
  auth: { retryable: false }, // 401/403
  http_4xx: { retryable: false },
  unknown: { retryable: false },
});

const MASK_RULES = [
  [/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/g, "[jwt]"],
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer [token]"],
  [/\bsb_(?:secret|publishable)_[A-Za-z0-9_-]{6,}/g, "[key]"],
  [/\b(?:test|live)_(?:sk|ck|gsk|gck)_[A-Za-z0-9]{6,}/g, "[key]"],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]"],
  [/\b01[016789][-\s]?\d{3,4}[-\s]?\d{4}\b/g, "[phone]"],
  [/postgres(?:ql)?:\/\/[^\s"']+/gi, "[db-url]"],
  [/([?&#](?:token|access_token|refresh_token|code|key|apikey|authKey|paymentKey|secret)=)[^&\s)]+/gi, "$1[redacted]"],
  [/\b[A-Fa-f0-9]{32,}\b/g, "[hex]"],
];

export function maskSecrets(input, max = 300) {
  let s = typeof input === "string" ? input : String(input ?? "");
  for (const [re, rep] of MASK_RULES) s = s.replace(re, rep);
  return s.length > max ? `${s.slice(0, max)}...` : s;
}

// 로그에 URL을 남길 때 query/hash 는 제거(토큰이 들어갈 수 있음).
export function safeUrl(url) {
  try {
    const u = new URL(url);
    return `${u.origin}${u.pathname}`;
  } catch {
    return "[invalid-url]";
  }
}

export function classifyError(err) {
  const code = err && typeof err === "object" ? err.code ?? err.cause?.code : undefined;
  const name = err && typeof err === "object" ? err.name : undefined;
  if (name === "AbortError" || name === "TimeoutError" || code === "ETIMEDOUT" || code === "UND_ERR_CONNECT_TIMEOUT") return "timeout";
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "dns";
  if (typeof code === "string" && (code.startsWith("ERR_TLS") || code.startsWith("CERT_") || code === "DEPTH_ZERO_SELF_SIGNED_CERT" || code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" || code === "ERR_SSL_PROTOCOL_ERROR")) return "tls";
  if (code === "ECONNREFUSED" || code === "ECONNRESET" || code === "EHOSTUNREACH" || code === "ENETUNREACH") return "connection";
  return "unknown";
}

export function classifyStatus(status) {
  if (status >= 200 && status < 400) return null;
  if (status === 401 || status === 403) return "auth";
  if (status === 429) return "http_429";
  if (status >= 500) return "http_5xx";
  return "http_4xx";
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 한 URL에 대한 점검. fetchImpl/sleepImpl 주입으로 네트워크 없이 테스트한다.
export async function checkHttp(url, opts = {}) {
  const { timeoutMs = DEFAULTS.timeoutMs, retries = DEFAULTS.retries, backoffMs = DEFAULTS.backoffMs, fetchImpl = fetch, sleepImpl = sleep, now = () => Date.now() } = opts;
  const target = safeUrl(url);
  let last;
  const maxAttempts = Math.max(1, Math.min(retries, 5) + 1);
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const started = now();
    try {
      const res = await fetchImpl(url, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(timeoutMs), headers: { "user-agent": "mwhabit-status-check/1 (read-only)" } });
      const elapsedMs = now() - started;
      const cls = classifyStatus(res.status);
      if (!cls) return { check: `http ${target}`, status: "ok", httpStatus: res.status, elapsedMs, attempts: attempt };
      last = { check: `http ${target}`, status: "fail", errorClass: cls, httpStatus: res.status, elapsedMs, attempts: attempt };
    } catch (e) {
      const cls = classifyError(e);
      last = { check: `http ${target}`, status: "fail", errorClass: cls, detail: maskSecrets(e?.message ?? e, 160), attempts: attempt };
    }
    if (!ERROR_CLASSES[last.errorClass].retryable || attempt === maxAttempts) break;
    await sleepImpl(backoffMs * attempt);
  }
  return { ...last, retryable: ERROR_CLASSES[last.errorClass].retryable };
}

export function daysUntil(date, nowMs = Date.now()) {
  return Math.floor((date.getTime() - nowMs) / 86400000);
}

export function evaluateTlsExpiry(validToIso, warnDays = DEFAULTS.tlsWarnDays, nowMs = Date.now()) {
  const days = daysUntil(new Date(validToIso), nowMs);
  if (Number.isNaN(days)) return { status: "fail", errorClass: "tls", detail: "invalid expiry" };
  if (days < 0) return { status: "fail", errorClass: "tls", daysLeft: days, detail: "expired" };
  if (days < warnDays) return { status: "warn", daysLeft: days };
  return { status: "ok", daysLeft: days };
}

function defaultTlsProbe(host, timeoutMs) {
  return new Promise((resolve, reject) => {
    const sock = tls.connect({ host, port: 443, servername: host, timeout: timeoutMs }, () => {
      const cert = sock.getPeerCertificate();
      sock.end();
      resolve({ validTo: cert.valid_to, authorized: sock.authorized });
    });
    sock.on("timeout", () => { sock.destroy(); reject(Object.assign(new Error("tls timeout"), { code: "ETIMEDOUT" })); });
    sock.on("error", reject);
  });
}

export async function checkTls(host, opts = {}) {
  const { timeoutMs = DEFAULTS.timeoutMs, warnDays = DEFAULTS.tlsWarnDays, probe = defaultTlsProbe, nowMs = Date.now() } = opts;
  try {
    const { validTo, authorized } = await probe(host, timeoutMs);
    if (authorized === false) return { check: `tls ${host}`, status: "fail", errorClass: "tls", detail: "certificate not trusted", retryable: false };
    return { check: `tls ${host}`, ...evaluateTlsExpiry(new Date(validTo).toISOString(), warnDays, nowMs) };
  } catch (e) {
    const cls = classifyError(e);
    return { check: `tls ${host}`, status: "fail", errorClass: cls === "unknown" ? "tls" : cls, detail: maskSecrets(e?.message ?? e, 160), retryable: ERROR_CLASSES[cls === "unknown" ? "tls" : cls].retryable };
  }
}

// 선택 항목: 호출부가 읽기 전용 조회 함수를 주입한다(예: GitHub CI 상태, cron 최근 성공 시각). 없으면 NOT_MEASURED.
export async function checkOptional(name, fn, timeoutMs = DEFAULTS.timeoutMs) {
  if (typeof fn !== "function") return { check: name, status: "not_measured", detail: "no read-only provider injected" };
  try {
    const out = await Promise.race([
      Promise.resolve().then(fn),
      new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error("provider timeout"), { name: "TimeoutError" })), timeoutMs)),
    ]);
    return { check: name, status: out?.ok === false ? "fail" : "ok", detail: maskSecrets(out?.detail ?? "", 200) };
  } catch (e) {
    return { check: name, status: "fail", errorClass: classifyError(e), detail: maskSecrets(e?.message ?? e, 160) };
  }
}

export async function runStatusCheck({ base = "https://mwhabit.com", paths = DEFAULTS.paths, providers = {}, ...opts } = {}) {
  const u = new URL(base);
  if (u.protocol !== "https:") throw new Error("base must be https");
  const results = [];
  for (const p of paths) results.push(await checkHttp(new URL(p, u).toString(), opts));
  results.push(await checkTls(u.hostname, opts));
  for (const [name, fn] of Object.entries({ "github-ci": providers.githubCi, "vercel-latest-deploy": providers.vercelLatest, "cron-last-success": providers.cronLastSuccess })) {
    results.push(await checkOptional(name, fn, opts.timeoutMs));
  }
  const failed = results.filter((r) => r.status === "fail").length;
  return { base: u.origin, checkedAt: new Date().toISOString(), failed, results };
}

async function main(argv) {
  let base = "https://mwhabit.com";
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--base") base = argv[++i];
    else if (argv[i] === "--json") json = true;
    else { console.error(`unknown argument: ${maskSecrets(argv[i], 40)}`); return 2; }
  }
  let report;
  try { report = await runStatusCheck({ base }); } catch (e) { console.error(maskSecrets(e?.message ?? e)); return 2; }
  if (json) console.log(JSON.stringify(report, null, 2));
  else for (const r of report.results) console.log(`${r.status.toUpperCase().padEnd(12)} ${r.check}${r.httpStatus ? ` ${r.httpStatus}` : ""}${r.errorClass ? ` [${r.errorClass}]` : ""}${r.daysLeft !== undefined ? ` (${r.daysLeft}d left)` : ""}${r.detail ? ` - ${r.detail}` : ""}`);
  return report.failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((c) => process.exit(c));
}
