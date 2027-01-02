#!/usr/bin/env bash
# 파일럿 QA 전용 격리 DB + PostgREST. 사용: scripts/pilot-qa/stack.sh up|down
#  · DB 데이터는 tmpfs(메모리) — Docker 볼륨을 만들지 않는다.
#  · down 은 이 스크립트가 붙인 라벨을 가진 컨테이너/네트워크만 이름으로 지운다(prune 금지).
#  · MIGRATIONS_DIR: 격리 baseline 마이그레이션 폴더. 지정하지 않으면 운영 동기화 델타(*_sync_*.sql)가
#    체크아웃에 있으면 그대로, 없으면 SCHEMA_REF(기본 origin/feat/schema-sync-s2-20270102, PR #349)에서 꺼내 쓴다.
#    델타 없는 옛 baseline 은 운영과 다르므로 결과를 운영 판단 근거로 쓸 수 없다 → 조용히 대체하지 않고 실패한다.
set -euo pipefail
cd "$(dirname "$0")/../.."
SCHEMA_REF="${SCHEMA_REF:-origin/feat/schema-sync-s2-20270102}"
MIG="${MIGRATIONS_DIR:-}"
if [ -z "$MIG" ]; then
  MIG=isolated-supabase/supabase/migrations
  if ! ls "$MIG"/*_sync_*.sql >/dev/null 2>&1; then
    MIG=test-results/pilot/migrations; rm -rf "$MIG"; mkdir -p "$MIG"
    for f in $(git ls-tree --name-only "$SCHEMA_REF" isolated-supabase/supabase/migrations/); do git show "$SCHEMA_REF:$f" > "$MIG/$(basename "$f")"; done
    ls "$MIG"/*_sync_*.sql >/dev/null 2>&1 || { echo "운영 동기화 델타를 찾지 못했어요: $SCHEMA_REF" >&2; exit 1; }
  fi
fi
SEED="${SEED_SQL:-isolated-supabase/supabase/seed.sql}"
LABEL=mwhabit.session=pilot0102
PW=pilot-local-only
SECRET=pilot-local-only-jwt-secret-0123456789abcdef

own() { [ "$(docker inspect -f '{{index .Config.Labels "mwhabit.session"}}' "$1" 2>/dev/null)" = "pilot0102" ]; }
psqlc() { docker exec -i pilotqa-db psql -U "$1" -d postgres -h 127.0.0.1 -v ON_ERROR_STOP=1 -q "${@:2}"; }

case "${1:-}" in
down)
  for c in pilotqa-rest pilotqa-db; do if own "$c"; then docker rm -fv "$c" >/dev/null && echo "removed $c"; fi; done
  if [ "$(docker network inspect -f '{{index .Labels "mwhabit.session"}}' pilotqa-net 2>/dev/null)" = "pilot0102" ]; then docker network rm pilotqa-net >/dev/null && echo "removed pilotqa-net"; fi
  ;;
up)
  docker network create --label "$LABEL" pilotqa-net >/dev/null
  docker run -d --name pilotqa-db --label "$LABEL" --network pilotqa-net --tmpfs /var/lib/postgresql/data:rw,size=600m \
    --log-opt max-size=5m -e POSTGRES_PASSWORD=$PW -p 127.0.0.1:54722:5432 public.ecr.aws/supabase/postgres:17.6.1.165 >/dev/null
  for _ in $(seq 1 60); do docker exec pilotqa-db pg_isready -U postgres -h 127.0.0.1 >/dev/null 2>&1 && break; sleep 2; done
  sleep 5
  psqlc supabase_admin < scripts/pilot-qa/stub.sql
  for f in "$MIG"/*.sql; do psqlc postgres < "$f" >/dev/null; echo "applied $(basename "$f")"; done
  psqlc postgres < "$SEED" >/dev/null
  # PILOT_EXTRA_SQL: 승인 전 제안 SQL 을 격리 DB 에만 덧씌워 수정 전/후를 비교한다(공백 구분).
  for f in ${PILOT_EXTRA_SQL:-}; do psqlc postgres < "$f" >/dev/null; echo "extra $f"; done
  psqlc supabase_admin -c "alter role authenticator with login password '$PW'"
  docker run -d --name pilotqa-rest --label "$LABEL" --network pilotqa-net --log-opt max-size=5m -p 127.0.0.1:54723:3000 \
    -e PGRST_DB_URI=postgres://authenticator:$PW@pilotqa-db:5432/postgres -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon \
    -e PGRST_JWT_SECRET=$SECRET -e PGRST_DB_MAX_ROWS=1000 -e PGRST_DB_POOL=10 public.ecr.aws/supabase/postgrest:v16.1 >/dev/null
  echo "up: db 54722, postgrest 54723 — 게이트웨이는 node scripts/pilot-qa/gateway.mjs"
  ;;
*) echo "usage: $0 up|down" >&2; exit 2 ;;
esac
