// 파일럿 QA 격리 환경 상수. 전부 로컬 일회용 값이며 비밀이 아니다(127.0.0.1 컨테이너에서만 유효).
import { createHmac } from "node:crypto";

export const CFG = {
  dbContainer: "pilotqa-db",
  restContainer: "pilotqa-rest",
  network: "pilotqa-net",
  sessionLabel: "pilot0102",
  dbPort: 54722,
  restPort: 54723,
  gatewayPort: 54721,
  jwtSecret: "pilot-local-only-jwt-secret-0123456789abcdef",
  dbPassword: "pilot-local-only",
  password: "pilot-local-only",
};

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
export function jwt(payload) {
  const head = `${b64({ alg: "HS256", typ: "JWT" })}.${b64(payload)}`;
  return `${head}.${createHmac("sha256", CFG.jwtSecret).update(head).digest("base64url")}`;
}
export const ANON_KEY = jwt({ role: "anon", exp: 2_000_000_000 });
export const SERVICE_KEY = jwt({ role: "service_role", exp: 2_000_000_000 });
export const SUPABASE_URL = `http://127.0.0.1:${CFG.gatewayPort}`;
