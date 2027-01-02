#!/usr/bin/env bash
# 격리 DB 를 처음 상태로(내 컨테이너를 지우고 다시 만듦). 시나리오 상태 파일도 지운다.
set -euo pipefail
cd "$(dirname "$0")/../.."
scripts/pilot-qa/stack.sh down >/dev/null
scripts/pilot-qa/stack.sh up >/dev/null 2>&1
rm -f test-results/pilot/state.json
