// 격리 PostgreSQL(PGlite)에 공유 DEV public 스키마 baseline(isolated-supabase/…/baseline_public_schema.sql)을 그대로 올린다.
// Supabase 가 제공하는 것(auth 스키마·역할·확장)만 최소 stub. 네트워크·운영 DB 에는 접속하지 않는다.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE + '/dist/index.js').href : '@electric-sql/pglite');

export const read = (f) => readFileSync(new URL('../../../' + f, import.meta.url), 'utf8');
export const id = (k, n) => `${String(k).padStart(8, '0')}-0000-0000-0000-${String(n).padStart(12, '0')}`;

const STUB = `
  create role anon; create role authenticated; create role service_role bypassrls; create role supabase_admin;
  create schema auth; create schema extensions; create schema storage; create schema vault; create schema net; create schema cron;
  create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb, raw_app_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select current_user::text $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on all functions in schema auth to anon, authenticated, service_role;
  create publication supabase_realtime;
`;

export async function baselineWorld() {
  const db = new PGlite();
  await db.exec(STUB);
  const sql = read('isolated-supabase/supabase/migrations/20261027000000_baseline_public_schema.sql')
    .replace(/^CREATE EXTENSION[^;]*;$/gm, '')
    .replace(/^COMMENT ON EXTENSION[^;]*;$/gm, '');
  await db.exec(sql);
  await db.exec(`set search_path = public; set row_security = on;`);   // 덤프가 남긴 row_security=off 를 되돌려 RLS 를 실제처럼 검증
  return db;
}
