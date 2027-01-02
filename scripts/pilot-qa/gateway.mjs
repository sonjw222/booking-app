// 파일럿 QA 전용 "Supabase 대용" 게이트웨이(127.0.0.1 전용).
//  · /rest/v1/*  → 격리 PostgREST (실제 RLS·RPC 가 그대로 동작한다)
//  · /auth/v1/*  → 최소 GoTrue 대용(비밀번호 로그인·가입·갱신). 실제 GoTrue 가 아니므로 인증 자체는 이 하네스의 검증 대상이 아니다.
//  · 그 외(functions/storage/realtime) → 404
import http from "node:http";
import { createHmac, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { CFG, jwt, ANON_KEY } from "./env.mjs";

const psql = (sql) =>
  execFileSync("docker", ["exec", "-i", CFG.dbContainer, "psql", "-U", "postgres", "-h", "127.0.0.1", "-At", "-v", "ON_ERROR_STOP=1"], { input: sql }).toString().trim();
const lit = (v) => `'${String(v).replaceAll("'", "''")}'`;

const userByEmail = (email) => psql(`select id from auth.users where lower(email)=lower(${lit(email)}) limit 1`) || null;
const userById = (id) => psql(`select email from auth.users where id=${lit(id)}`) || null;

const userDto = (id, email) => ({ id, aud: "authenticated", role: "authenticated", email, app_metadata: { provider: "email" }, user_metadata: {}, created_at: "2027-01-01T00:00:00Z" });
const session = (id, email) => {
  const exp = Math.floor(Date.now() / 1000) + 3600 * 8;
  return { access_token: jwt({ sub: id, email, role: "authenticated", aud: "authenticated", exp }), token_type: "bearer", expires_in: 3600 * 8, expires_at: exp, refresh_token: `rt.${id}`, user: userDto(id, email) };
};
const verify = (token) => {
  const [h, p, s] = String(token).split(".");
  if (!s || createHmac("sha256", CFG.jwtSecret).update(`${h}.${p}`).digest("base64url") !== s) return null;
  return JSON.parse(Buffer.from(p, "base64url").toString());
};

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS,HEAD", "access-control-expose-headers": "content-range,content-profile" };
const send = (res, status, body) => { res.writeHead(status, { ...CORS, "content-type": "application/json" }); res.end(body === undefined ? "" : JSON.stringify(body)); };
const readBody = (req) => new Promise((ok) => { const chunks = []; req.on("data", (c) => chunks.push(c)); req.on("end", () => ok(Buffer.concat(chunks))); });

export function startGateway(port = CFG.gatewayPort) {
  const stats = { rest: 0, restErrors: 0, bySignature: new Map() };
  const server = http.createServer(async (req, res) => {
    if (req.method === "OPTIONS") return send(res, 204);
    const url = new URL(req.url, "http://x");
    const body = await readBody(req);
    try {
      if (url.pathname === "/__stats") return send(res, 200, { rest: stats.rest, restErrors: stats.restErrors });
      if (url.pathname.startsWith("/rest/v1/")) {
        stats.rest++;
        const headers = { ...req.headers };
        delete headers.host; delete headers.connection; delete headers["content-length"];
        // supabase-js 는 apikey 헤더를 함께 보낸다. Authorization 이 없으면 anon 키를 쓴다(Kong 동작과 동일).
        headers.authorization ||= `Bearer ${headers.apikey || ANON_KEY}`;
        const up = http.request({ host: "127.0.0.1", port: CFG.restPort, method: req.method, path: url.pathname.slice("/rest/v1".length) + url.search, headers: { ...headers, "content-length": body.length } }, (r) => {
          if (r.statusCode >= 400) stats.restErrors++;
          res.writeHead(r.statusCode, { ...r.headers, ...CORS });
          r.pipe(res);
        });
        up.on("error", (e) => send(res, 502, { message: e.message }));
        return up.end(body);
      }
      if (url.pathname.startsWith("/auth/v1/")) {
        const path = url.pathname.slice("/auth/v1".length);
        const json = body.length ? JSON.parse(body.toString()) : {};
        if (path === "/token" && url.searchParams.get("grant_type") === "password") {
          const id = userByEmail(json.email || "");
          if (!id || json.password !== CFG.password) return send(res, 400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
          return send(res, 200, session(id, json.email));
        }
        if (path === "/token" && url.searchParams.get("grant_type") === "refresh_token") {
          const id = String(json.refresh_token || "").slice(3);
          const email = id && userById(id);
          return email ? send(res, 200, session(id, email)) : send(res, 400, { error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" });
        }
        if (path === "/signup") {
          if (userByEmail(json.email)) return send(res, 422, { code: 422, error_code: "user_already_exists", msg: "User already registered" });
          const id = randomUUID();
          psql(`insert into auth.users (id, email, aud, role) values (${lit(id)}, ${lit(json.email)}, 'authenticated', 'authenticated')`);
          return send(res, 200, session(id, json.email));
        }
        const claims = verify((req.headers.authorization || "").replace(/^Bearer /i, ""));
        if (path === "/user") return claims?.sub ? send(res, 200, userDto(claims.sub, claims.email)) : send(res, 401, { msg: "no session" });
        if (path === "/logout") return send(res, 204);
      }
      return send(res, 404, { message: "pilot gateway: not implemented" });
    } catch (e) {
      return send(res, 500, { message: String(e.message).slice(0, 200) });
    }
  });
  return new Promise((ok, fail) => { server.once("error", fail); server.listen(port, "127.0.0.1", () => ok(server)); });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await startGateway();
  console.log(`pilot gateway http://127.0.0.1:${CFG.gatewayPort}`);
}
