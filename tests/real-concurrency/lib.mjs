// 실제 동시성 검증 공용 헬퍼. 격리 Postgres 컨테이너(고유 이름/포트)를 만들고 저장소 SQL을 적용한다.
// 연결 방식: 시나리오마다 `docker exec psql` 프로세스를 N개 동시에 띄운다 = 서로 독립된 Postgres 백엔드(세션) N개.
// (package.json 변경 없이 쓰려고 node-postgres 대신 psql 사용. 경합 창은 advisory lock barrier 로 맞춘다.)
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadOrCreateManifest, register, removeIfOwned } from '../../scripts/qa/dockerSafeStack.mjs';
import { sessionLabels } from '../../scripts/qa/dockerResourceGuard.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const CONTAINER = process.env.RACE_CONTAINER || 'fixsprint-race-pg';
export const PORT = process.env.RACE_PORT || '54720';
export const IMAGE = process.env.RACE_IMAGE || 'public.ecr.aws/supabase/postgres:17.6.1.165';
const DB = 'qa';
const STACK = `race-${CONTAINER}`;
const dk = (args, opts = {}) => execFileSync('docker', args, { encoding: 'utf8', ...opts });

export function psqlOnce(sql, { user = 'supabase_admin', check = true, stop = true } = {}) {
  try {
    return dk(['exec', '-i', CONTAINER, 'psql', '-X', '-q', '-At', '-U', user, '-d', DB, '-v', `ON_ERROR_STOP=${stop ? 1 : 0}`], { input: sql, stdio: ['pipe', 'pipe', 'pipe'] }).trim();
  } catch (e) { if (check) throw new Error(`psql 실패: ${(e.stderr || e.message).toString().slice(0, 600)}`); return null; }
}
export const q1 = sql => psqlOnce(sql);

export function startContainer() {
  // 같은 이름의 컨테이너가 있으면 "소유 입증된 경우에만" 지운다(라벨+manifest). 남의 것이면 삭제하지 않고 중단.
  const pre = removeIfOwned(STACK, 'container', CONTAINER);
  if (!pre.ok) throw new Error(`기존 ${CONTAINER} 컨테이너를 이 스택 소유로 입증하지 못해 삭제하지 않습니다: ${pre.msg}`);
  register(STACK, 'container', CONTAINER);
  dk(['run', '-d', ...sessionLabels(loadOrCreateManifest(STACK).runId), '--name', CONTAINER, '-e', 'POSTGRES_PASSWORD=race_local_only', '-e', `POSTGRES_DB=${DB}`, '-p', `127.0.0.1:${PORT}:5432`, IMAGE]);
  // supabase 이미지는 init 중 postgres 를 한 번 재시작한다 → 연속 3회(1초 간격) 접속 성공을 확인한 뒤에만 진행
  let okRun = 0;
  for (let i = 0; i < 180 && okRun < 3; i++) {
    try { dk(['exec', CONTAINER, 'psql', '-X', '-U', 'supabase_admin', '-d', DB, '-Atc', 'select 1'], { stdio: 'ignore' }); okRun++; } catch { okRun = 0; }
    execFileSync('sleep', ['1']);
  }
  if (okRun < 3) throw new Error('컨테이너 준비 시간 초과');
}
export function stopContainer() { const r = removeIfOwned(STACK, 'container', CONTAINER); if (!r.ok) console.error(`[docker-safe] ${CONTAINER} 정리 거부: ${r.msg}`); }

// tests/rls-real/run.sh 의 적용 순서(저장소 SQL 그대로)를 파싱해 재사용한다. 오류는 run.sh 와 같이 무시(구버전 파일 재적용 실패 허용).
export function applyRepoSchema() {
  const run = readFileSync(path.join(ROOT, 'tests/rls-real/run.sh'), 'utf8');
  const lists = [...run.matchAll(/for f in ((?:[^;]|\\\n)+?); do/g)].map(m => m[1].replace(/\\\n/g, ' ').split(/\s+/).filter(Boolean));
  if (lists.length !== 3) throw new Error(`run.sh 파일 목록 파싱 실패(${lists.length})`);
  psqlOnce(`
    do $$ begin
      if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
      if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
      if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
    end $$;
    create schema if not exists auth;
    create table if not exists auth.users(id uuid primary key default gen_random_uuid(), email text);
    create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claims', true)::json->>'sub','')::uuid $$;
    create or replace function auth.role() returns text language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true)::json->>'role',''),'anon') $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;`);
  const failed = [];
  const each = (files) => files.forEach(f => { if (psqlOnce(readFileSync(path.join(ROOT, f), 'utf8'), { check: false, stop: false }) === null) failed.push(f); });
  each(lists[0]);
  psqlOnce('drop function if exists usable_memberships_for_classes(uuid[], uuid)');
  each(lists[1]);
  psqlOnce(readFileSync(path.join(ROOT, 'tests/rls-real/05_shims.sql'), 'utf8'));
  each(lists[2]);
  return failed;
}

/** 서로 독립된 psql 세션 N개를 만들고 barrier(advisory lock)로 동시에 풀어준다. work[i] = 각 세션이 실행할 SQL(트랜잭션 포함 가능).
 *  각 세션 출력(stdout)과 종료코드를 돌려준다. 세션 SQL 안에서 던진 예외는 psql 오류 출력으로 수집한다(ON_ERROR_STOP 없음 → 한 문장 실패해도 계속). */
export async function race(works, { barrierKey = 777001 } = {}) {
  const n = works.length;
  const holder = spawn('docker', ['exec', '-i', CONTAINER, 'psql', '-X', '-q', '-At', '-U', 'supabase_admin', '-d', DB], { stdio: ['pipe', 'pipe', 'pipe'] });
  const holderClosed = new Promise(r => holder.on('close', r));
  holder.stdin.write(`select pg_advisory_lock(${barrierKey});\n`);
  await new Promise(r => holder.stdout.once('data', r));
  const sessions = works.map(sql => new Promise(resolve => {
    const p = spawn('docker', ['exec', '-i', CONTAINER, 'psql', '-X', '-q', '-At', '-U', 'supabase_admin', '-d', DB], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d);
    p.on('close', code => resolve({ out: out.trim(), err: err.trim(), code }));
    p.stdin.end(`select pg_advisory_lock_shared(${barrierKey});\nselect pg_advisory_unlock_shared(${barrierKey});\n${sql}\n`);
  }));
  // 모든 세션이 barrier 에서 대기 중일 때(= n개의 독립 백엔드가 접속·대기) 한꺼번에 해제
  for (let i = 0; i < 200; i++) {
    const w = Number(psqlOnce(`select count(*) from pg_locks where locktype='advisory' and not granted and classid=0 and objid=${barrierKey}`));
    if (w >= n) break;
    await new Promise(r => setTimeout(r, 50));
  }
  holder.stdin.end(`select pg_advisory_unlock(${barrierKey});\n`);
  const res = await Promise.all(sessions);
  await holderClosed;
  return res;
}
