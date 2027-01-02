#!/usr/bin/env bash
# #323 탈퇴 권한 차단 SQL(SQL-2 → SQL-3 → SQL-1)을 "이 러너 안의 일회용 로컬 컨테이너"에만 적용한다. 운영·공유 DEV 로 가는 경로 없음(DB 접속 문자열·비밀값 없음).
# 왜 필요한가: delete-account Edge 는 fail-closed(권한 회수 RPC 가 없으면 503)라, 이 SQL 없이 CI 스택에서 탈퇴 테스트를 돌리면 실패한다.
# 주의: 이 SQL 은 운영에 아직 적용되지 않았다(승인 대기). 운영 적용 후에는 baseline 동기화 절차(docs/qa/schema-sync-s2-20270102/REPORT.md §6)로 마이그레이션에 옮기고 이 단계를 없앤다.
# 각 fix 파일은 가드(이미 있으면 중단)·트랜잭션·내부 verify 를 갖는다. 어느 단계든 실패하면 즉시 중단한다.
set -euo pipefail
cd "$(dirname "$0")/../../.."
DB_CONTAINER="supabase_db_mwhabit-isolated"
node scripts/ci/isolatedTargetGuard.mjs
if ! docker ps --format '{{.Names}}' | grep -qx "$DB_CONTAINER"; then echo "ABORT: 로컬 격리 DB 컨테이너($DB_CONTAINER)가 없어요 — SQL 을 실행하지 않고 중단" >&2; exit 1; fi
D=docs/qa/withdrawn-account-jwt-20261224/sql
ORDER=(
  "$D/fix_accounts_deactivation_immutable_20270102_proposed.sql"
  "$D/fix_withdraw_account_revoke_access_20270102_proposed.sql"
  "$D/fix_my_account_id_deactivated_block_20261224_proposed.sql"
)
for f in "${ORDER[@]}"; do echo "apply: $f"; docker exec -i "$DB_CONTAINER" psql -U postgres -v ON_ERROR_STOP=1 -q < "$f"; done
echo "OK: #323 SQL 3종을 일회용 스택에만 적용(운영 미적용)"
