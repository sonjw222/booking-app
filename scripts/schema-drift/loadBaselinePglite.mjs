// 격리 baseline(마이그레이션 4개 + 선택적 델타 마이그레이션)을 PGlite(인메모리, Docker 불필요)에 적재한다.
// 목적: Colima/Docker 없이 "baseline 이 로드되는가 · 델타가 적용되는가 · 멱등인가"를 빠르게 확인.
// 한계: Supabase 전체 스택(GoTrue/PostgREST/Storage)은 아님 — auth/storage 는 최소 스텁. 최종 검증은 CI 격리 스택.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const STUB = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create role authenticator nologin; create role supabase_admin nologin; create role supabase_auth_admin nologin;
create schema if not exists auth; create schema if not exists extensions; create schema if not exists storage;
create table if not exists auth.users (id uuid primary key, email text, phone text, raw_user_meta_data jsonb default '{}', created_at timestamptz default now());
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create or replace function auth.role() returns text language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon') $$;
create or replace function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
create table if not exists storage.objects (id uuid default gen_random_uuid() primary key, bucket_id text, name text, owner uuid, metadata jsonb);
create table if not exists storage.buckets (id text primary key, name text, public boolean default false);
alter table storage.objects enable row level security;
grant usage on schema auth, extensions, storage to anon, authenticated, service_role;
`;

export async function loadBaseline({ dir = "isolated-supabase/supabase/migrations", extra = [], dirExtra = [] } = {}) {
  const db = new PGlite();
  await db.exec(STUB);
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  void dirExtra;
  const report = [];
  for (const f of [...files.map((x) => join(dir, x)), ...extra]) {
    try { await db.exec("reset search_path; set search_path to public, extensions, auth;"); await db.exec(readFileSync(f, "utf8")); report.push({ file: f, ok: true }); }
    catch (e) { report.push({ file: f, ok: false, error: String(e.message).slice(0, 300) }); }
  }
  return { db, report };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { db, report } = await loadBaseline({ extra: process.argv.slice(2) });
  console.log(JSON.stringify(report, null, 1));
  const r = await db.query("select (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public') fn,(select count(*) from pg_tables where schemaname='public') tb");
  console.log(r.rows[0]);
}
