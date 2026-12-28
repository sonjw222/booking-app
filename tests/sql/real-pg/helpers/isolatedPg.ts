// 격리 PostgreSQL 컨테이너 헬퍼 — 고유 이름 + 동적 loopback 포트(포트 충돌 없음), 종료 시 본인 컨테이너만 제거.
// REAL_PG_URL 을 주면 컨테이너를 띄우지 않고 그 loopback 서버를 쓴다(비-loopback 은 거부).
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { Client } from "pg";

export type Isolated = { adminUrl: string; name: string | null; stop: () => void };

export async function startIsolatedPg(label: string): Promise<Isolated> {
  const given = process.env.REAL_PG_URL;
  if (given) {
    const host = new URL(given).hostname;
    if (!["127.0.0.1", "localhost", "::1", "[::1]"].includes(host)) throw new Error(`REFUSED: non-loopback host ${host}`);
    return { adminUrl: given, name: null, stop: () => {} };
  }
  const name = `fixsprint-${label}-${randomBytes(4).toString("hex")}`;
  const password = randomBytes(12).toString("hex");
  const image = process.env.REAL_PG_IMAGE ?? "postgres:16-alpine";
  execFileSync("docker", ["run", "-d", "--rm", "--name", name, "-e", `POSTGRES_PASSWORD=${password}`, "--tmpfs", "/var/lib/postgresql/data:rw,size=512m", "-p", "127.0.0.1::5432", image, "-c", "max_connections=200", "-c", "fsync=off"], { stdio: "pipe" });
  const stop = () => { try { execFileSync("docker", ["rm", "-fv", name], { stdio: "pipe" }); } catch { /* already gone */ } };
  try {
    const portLine = execFileSync("docker", ["port", name, "5432/tcp"], { encoding: "utf8" }).split("\n")[0];
    const port = portLine.trim().split(":").pop();
    const adminUrl = `postgres://postgres:${password}@127.0.0.1:${port}/postgres`;
    for (let i = 0; i < 90; i++) {
      try { const c = new Client({ connectionString: adminUrl }); await c.connect(); await c.query("select 1"); await c.end(); return { adminUrl, name, stop }; }
      catch { await new Promise((r) => setTimeout(r, 1000)); }
    }
    throw new Error("postgres did not become ready");
  } catch (e) { stop(); throw e; }
}

export async function connect(url: string): Promise<Client> { const c = new Client({ connectionString: url }); await c.connect(); return c; }
export function dbUrl(adminUrl: string, db: string): string { const u = new URL(adminUrl); u.pathname = "/" + db; return u.toString(); }
