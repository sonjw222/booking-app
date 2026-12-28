# 병렬 세션·워크트리 안전 가이드 (Sprint D-1, 2026-12-24)

기준: origin/main `2e539076`. 이 문서는 코드/설정을 읽어 확인한 사실과 제안을 구분한다. 실행 중인 프로세스·컨테이너·공유 환경은 어느 것도 중지·초기화하지 않았다.

## 1. 충돌 지점 인벤토리 (코드로 확인)

| # | 자원 | 현재 방식 | 충돌 시나리오 | 위험 |
|---|---|---|---|---|
| 1 | Docker 컨테이너 `qa-rls-pg`, `qa-rls-rest`, 네트워크 `qa-rls-net` (`tests/rls-real/run.sh`) | **고정 이름**. `up` 은 시작 때 `docker rm -f qa-rls-pg qa-rls-rest` 실행, `down` 도 동일 | 세션 B 가 `up`/`test:rls-real:fresh` 를 실행하면 세션 A 가 쓰던 DB 가 즉시 삭제됨. 실행 중 테스트는 원인 불명의 연결 오류로 실패 | **높음** |
| 2 | 컨테이너 `qa-ui-pg`, `qa-ui-rest`, `qa-ui-net` (`tests/ui-real/run.sh`) | 고정 이름 + 같은 `rm -f` 패턴 | 위와 동일 | **높음** |
| 3 | 호스트 포트 `55433`(PG), `3203`(PostgREST), `3202`(ui-real), `55432`(nicepay real-pg 문서) | 고정 | 두 번째 `up` 은 이미 점유된 포트 때문에 실패하거나(컨테이너가 먼저 지워진 뒤라면 더 혼란) 서로 다른 DB 를 같은 URL 로 오인 | 높음 |
| 4 | 앱 서버 `:3000` (`playwright.config.ts`) | `reuseExistingServer: !CI && !RUN_ADMIN_PAGINATION` | 다른 워크트리/브랜치의 `next dev` 가 이미 :3000 에 있으면 **그 서버를 재사용** → 다른 브랜치 코드를 검증하고 PASS 로 오인. 실측: 이 머신에서 현재 127.0.0.1:3000 이 이미 LISTEN 중(다른 프로세스, 이 작업에서 건드리지 않음) | **높음**(거짓 PASS) |
| 5 | 그 밖의 QA 설정 포트: 3020/3021(expired-order), 3100, 3201, 3211, 3216, 3217, 3402 (playwright.*.config.ts, scripts/) | 설정마다 고정 | 같은 QA 를 두 세션이 동시에 돌리면 충돌. 서로 다른 QA 끼리는 대역이 달라 대체로 안전 | 중간 |
| 6 | Playwright 산출물 `playwright-report/`, `test-results/`, `.auth` storageState | 워크트리 상대 경로 | 워크트리가 다르면 분리됨 → **안전**. 같은 워크트리에서 병렬 실행 시 덮어씀 | 낮음(워크트리 분리 시) |
| 7 | QA 산출물 폴더(`*_OUT` 환경변수) | 기본값은 `test-results-*` 상대 경로, 지정 시 사용자 경로 | 두 세션이 같은 `*_OUT` 을 지정하면 JSON/스크린샷 덮어쓰기 | 낮음 |
| 8 | 공유 DEV Supabase fixture | **이미 해소됨**: test.yml 은 실행마다 러너 내부 일회용 스택을 사용(공유 DEV·Secrets 없음). concurrency 그룹도 PR 별(`test-${PR번호}`) | 로컬 수동 실행에서 `.env.test.local` 이 공유 DEV(`jdglf…`)를 가리키면 여전히 fixture 오염 가능 | 중간(로컬 한정) |
| 9 | `docs/CHANGELOG.md` / `docs/TODO.md` | 모든 PR 이 같은 파일 상단/동일 구역에 추가 | 현재 열린 PR 11개 중 CHANGELOG 수정 7개, TODO 수정 5개. 2026-12-20 이후 main 커밋 48개 중 27개가 둘 중 하나를 수정 → 병합마다 충돌 재발 | 중간(시간 손실) |
| 10 | `scripts/lint/baseline.json` | 줄 내용 기준 키, 공유 파일 | 두 PR 이 동시에 갱신하면 충돌/누락. 제안: baseline 갱신은 전용 PR 하나에서만 | 중간 |
| 11 | 브랜치명 | 날짜 접미사 규칙(`…-20261224`) | 같은 접미사/주제 재사용 시 `git worktree add -b` 가 "already exists" 로 실패. 이번 세션에서도 브랜치가 먼저 생성되고 워크트리 생성이 실패하는 상태가 있었음(워크트리 추가 실패 후 브랜치만 남음) | 낮음 |
| 12 | 로컬 QA 워커(Issue #221) 로그·락 (`~/Documents/mwhabit-automation/…`) | 홈 디렉터리 고정 경로, 단일 `qa_agent.lock` | 저장소 워크트리와 무관한 단일 인스턴스. 동시 실행은 락이 방지(코드 확인). 로그는 append | 낮음 |

## 2. 세션별 규칙(제안, 즉시 적용 가능)

1. **워크트리 1세션 1개**: `git worktree add ../booking-app-<세션> -b <타입>/<주제>-<날짜> origin/main`. `-b` 가 "already exists" 로 실패하면 기존 브랜치를 덮어쓰지 말고 `git worktree add <경로> <기존브랜치>`(해당 브랜치를 다른 세션이 쓰지 않는지 `git worktree list` 로 확인 후).
2. **run-id**: 세션 시작 시 `RUN_ID=$(node -e 'console.log(Date.now().toString(36)+"-"+process.pid.toString(36))')`. 컨테이너 이름·`*_OUT`·임시 폴더에 접미사로 붙인다(`qa-rls-pg-$RUN_ID`).
3. **포트**: `derivePorts(runId)`(스크립트 제공)로 3100~3999 대역에서 결정적으로 파생하고 사용 전 probe. :3000 은 기본 포트라 **재사용 금지**(Playwright 는 `PLAYWRIGHT_BASE_URL` 과 서버를 직접 지정해 `reuseExistingServer` 를 쓰지 않는 구성으로).
4. **로컬 DB/컨테이너**: 고정 이름 `run.sh up` 은 다른 세션 컨테이너가 있으면 **실행 금지**(preflight 가 FAIL 로 막음). 컨테이너 이름·포트를 환경변수로 받게 `run.sh` 를 고치는 것은 별도 PR 로 제안(이번 범위에서 수정하지 않음).
5. **공유 환경 금지**: 공유 DEV(`jdglf…`)·Production 을 가리키는 `.env.test.local` 로 로컬 테스트 금지. 로컬은 로컬 스택(127.0.0.1) 또는 일회용 스택만.
6. **정리는 자기 것만**: 자신이 만든 컨테이너/임시 폴더(run-id 접미사)만 정리. `docker rm -f` 와일드카드, `prune`, 타 프로세스 `kill` 금지.
7. **문서 충돌 최소화**: CHANGELOG/TODO 는 병합 직전(rebase 후) 한 번만 수정하고, 세션 중에는 PR 전용 보고서(`docs/qa/<sprint>/…`)에 기록한다. 장기 제안: 항목별 조각 파일(`docs/changelog.d/<PR>.md`)을 두고 릴리스 시 합치기(대규모 문서 구조 변경이므로 승인 필요).
8. **CI 동시성**: test.yml 은 PR 별 그룹 + PR 이벤트만 cancel-in-progress, 실행마다 일회용 스택이라 서로 간섭하지 않음(코드 확인). 따라서 이전에 알려진 "공유 그룹 기아(starvation)" 우려는 현재 설정에는 해당하지 않는다(과거 메모는 최신 아님).

## 3. preflight 스크립트 (D-4)
`scripts/qa/parallelSessionPreflight.mjs` — fail-closed, 읽기 전용.
```
node scripts/qa/parallelSessionPreflight.mjs [--run-id ID] [--env-path .env.test.local] [--ports 3100,3101] [--allow-ref <ref>] [--require-docker] [--strict] [--json] [--lease]
```
종료 코드: 0 시작 가능 / 1 FAIL 있음 / 2 판정 불가(필수 항목 NOT_MEASURED). 점검: 브랜치(main·detached 금지)·linked worktree·clean·origin/main 대비, env 파일 존재, **Production/공유 DEV ref·키 거부 및 분류 불가 대상 거부**, 포트 사용 여부, 남은 test 프로세스(WARN, 종료 안 함), 고정 이름 컨테이너 충돌(FAIL, 삭제 안 함), 대상 TCP 접속(대상이 안전하다고 확인된 뒤에만). `--lease` 는 통과 시 `os.tmpdir()/mwhabit-qa-<runId>/` 를 만들고, `cleanupLease` 는 lease 표식이 일치하는 그 폴더만 삭제한다. 비밀 값은 출력하지 않는다(테스트로 확인).
실행 예(이 워크트리, `.env.test.local` 없음): `[FAIL] env.file …`, :3000 은 `[FAIL] port.3000 사용 중`, docker 데몬 없음은 `[WARN]`, exit 1 — 의도한 차단 동작.
