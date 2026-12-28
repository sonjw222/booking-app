# QA 자동화 점검 보고서 (Sprint D, 2026-12-24)

범위: D-1 병렬 세션 안전(→ `PARALLEL_WORKTREE_GUIDE.md`), D-2 CI 실패 분류(→ `CI_FAILURE_CLASSIFICATION.md`), D-3 GitHub 접근 실패·#221 QA 워커·ntfy, D-4 preflight 스크립트.
이 작업에서 **실제 ntfy 메시지를 보내지 않았고**, LaunchAgent·락·kill switch·설정을 바꾸지 않았고, 워커를 실행하지 않았다. 호스트 자동화 폴더(`~/Documents/mwhabit-automation`)는 읽기 전용으로만 열람했다. 로그의 토픽/토큰은 복사하지 않았다. GitHub Issue 본문은 읽지 않았고 어떤 명령으로도 취급하지 않았다.

## 1. 확인한 현재 상태 (D-3)
- QA 워커: `qa_agent.config.json` 에서 `enabled=false`, `publish_enabled=false`(문서 `docs/BROWSER_QA_WORKER.md` 와 일치). `QA_AGENT_DISABLED`(kill switch) 파일 없음, `CLAUDE_AUTO_DISABLED` 있음. 마지막 QA 실행 기록 2026-10-12(Issue #202/#204/#207). 레거시 개발 에이전트 로그도 2026-10-15 이후 갱신 없음.
- LaunchAgent: `com.mwhabit.qa-notify`, `com.mwhabit.dev-notify` 가 **로드되어 15초 간격으로 계속 실행 중**(`run interval = 15 seconds`, last exit 0). 워커 본체 plist 들은 로드되지 않음.
- 안전 경계(시간 2700초·비용 $3·하루 3회·승인 라벨·작성자 allowlist·단일 락·Issue 본문은 화이트리스트 지시어만 해석·운영 URL 차단·Bash 도구 거부·실패 후 자동 재시도 없음)는 코드와 기존 문서에서 일치함을 다시 확인했다. 이번에 56건 파이썬 단위 테스트는 재실행하지 않았다(NOT_MEASURED, 문서 기록 의존).

## 2. 발견 사항 (우선순위)

### P1-1. 묵은 시스템 경고가 70일째 6시간마다 실제 ntfy 로 재발송됨 (알림 스팸)
- 증거: `agent/qa_state/system-alert.json` 은 2026-10-14 에 기록된 `github-access`("GitHub Issue 조회 실패 … gh issue list 실패(코드 1)") 단 1건. `notify/qa_monitor.py::process_alert` 는 이 파일을 **삭제·소비 표시 없이** 읽고, 종류(kind)별 6시간(`ALERT_INTERVAL_SEC`) 쓰로틀만 건다. 알림 상태 파일의 마지막 발송 시각이 현재로부터 약 40분 전. `logs/qa/notify.stdout.log` 에 `알림 전송: 시스템 경고 github-access` 272줄.
- 영향: 워커가 꺼져 있어(`enabled=false`) 경고가 영영 해소되지 않으므로 사용자 휴대폰에 같은 낡은 경고가 하루 4회 이상 계속 발송(경고 피로 → 진짜 경고 무시 위험). 이 작업 중에도 이 발송은 진행 중이며 내가 일으킨 것이 아니다.
- 원인: (a) 경고 id/타임스탬프로 "이미 보낸 경고" 를 구분하지 않음, (b) 성공적인 후속 조회로 경고를 해제하는 경로 없음, (c) 경고 만료 없음.
- 제안(호스트 자동화 변경 → **NEED_APPROVAL**, 이 PR 에서 미적용):
  1. `sent[alert["id"]]` 로 같은 id 는 1회만 발송(+ 최대 1회 24시간 후 리마인더).
  2. 경고 `ts` 가 7일 초과면 무시하고 파일을 `archive/` 로 이동.
  3. 워커의 `fetch_open_labeled` 성공 시 `system-alert.json` 의 `github-access` 를 제거(복구 확인).
  4. 즉시 완화(사용자 결정): `agent/qa_state/system-alert.json` 을 archive 로 이동하면 스팸이 멈춘다. 이 작업에서는 이동하지 않았다.
  - 검증 설계(모의만): 가짜 sender 로 `process_alert` 를 `now` 를 바꿔가며 호출 → 같은 id 2회차 미발송, 7일 후 미발송, 후속 경고 id 가 다르면 발송.

### P1-2. 알림 전송 실패 시 15초마다 무한 재시도 — 백오프 없음 (`URLError` 반복)
- 증거: `notify.stdout.log` 에 `경고 알림 실패: URLError` 128줄. `process_alert` 는 전송에 실패하면 `sent[kind]` 를 갱신하지 않으므로 **다음 15초 주기에 다시 시도**한다(네트워크 단절 시 분당 4회). 이슈 알림 경로(`main`)는 실패 시 커서를 유지하고 return 하는데 이쪽도 백오프가 없다. 오류 종류만 출력하는 점(URL 비노출)은 좋다.
- 영향: 네트워크 장애 동안 로그 폭증, 복구 직후 밀린 알림이 한꺼번에 발송, 일시 장애와 영구 장애 구분 불가.
- 제안(NEED_APPROVAL): 실패 시 `retry_after = now + min(2^n × 30s, 30분)` 을 커서 파일에 기록, 연속 실패 N회는 로그 1줄로 합침, 로그에 타임스탬프 추가(현재 로그에 시각이 없어 사후 분석이 어려움).

### P2-1. 알림 로그에 타임스탬프 없음
`qa_monitor.py` 는 `print` 만 사용(시각 없음). 반복 시점을 로그만으로 복원할 수 없다. 위 제안에 포함.

### P2-2. GitHub 접근 실패 원인 구분 불가
`issues.fetch_open_labeled` 가 `gh issue list 실패(코드 1)` 만 남기고 stderr 를 버린다 → 인증 만료/네트워크/레이트리밋 구분 불가. 과거 레거시 `run_tasks.py` 는 `check=True` 로 `CalledProcessError` 트레이스백을 `agent.stderr.log` 에 5회 남기고 종료(재시도·알림 없음). 제안: stderr 를 redact 후 요약 코드로 분류(`auth`/`network`/`rate_limit`/`unknown`) — `auth` 는 `notify 권한 문제` 경로(이미 `is_permission` 있음), `network` 는 지수 백오프로 재시도 후 N회 연속일 때만 경고.

### P2-3. 알림 전송 실패와 이슈 이벤트의 장기 정체
이슈 이벤트는 커서로 "한 번만, 실패 시 재시도" 보장(테스트로 문서화됨). 단 영구 실패(토픽 폐기 등) 시 해당 이슈 이후의 모든 이벤트가 막힘 → 제안: 연속 실패 임계 후 상태 파일에 `notify_blocked` 표시, 시스템 경고 1회(단, 경고 자체가 실패하는 경우를 위해 macOS 알림 센터 폴백 검토).

### P3. 저장소 밖에 있는 QA 워커
소스가 저장소 밖(홈 폴더)이라 PR 리뷰·CI 대상이 아니고, 버전 관리가 없다(`*.backup` 파일로 대체됨). `docs/BROWSER_QA_WORKER.md` 의 "소스를 저장소로 이전할지 미결정" 항목과 동일. 이전 시 호스트 경로/설정 분리가 선행.

## 3. 동시 실행·중복 실행·중단 복구 (코드 확인)
| 항목 | 상태 |
|---|---|
| 중복 실행 방지 | `qa_agent.lock`(파일 락) + 개발 에이전트 실행 중이면 상태 변경 없이 건너뜀 — 확인(문서의 테스트 근거) |
| 중단 복구 | `recover_interrupted`: 실행 중으로 남은 작업은 `failed(interrupted)` 처리, **자동 재개 없음** — 코드 확인 |
| 실패 후 정지 | `halt_on_unacked_failure`: ack/reset 전 새 작업 시작 안 함 — 코드 확인 |
| 시간/비용 | `max_run_seconds=2700`, Playwright/Claude 각 900s, 예산 $3(검증 0~20), 수정 1회 — 설정 확인(실행 미검증) |
| 비밀 출력 방지 | `redact()` 적용, service role 미전달, 알림 본문에 토픽 미포함 — 코드 확인(전 경로 감사는 미수행) |
| 승인 정책 | 라벨 `ai-qa-approved` + 작성자 allowlist + 라벨 부착자 확인. 이슈 본문 임의 텍스트는 실행에 쓰지 않음 — 확인 |
| kill switch | `QA_AGENT_DISABLED` 파일, `enabled=false` 기본 — 확인(현재 enabled=false) |
| 알림 중복 | 이슈 이벤트는 1회 보장. **시스템 경고는 위 P1-1 결함** |

## 4. D-4 preflight 스크립트 요약
`scripts/qa/parallelSessionPreflight.mjs` + `tests/unit/parallelSessionPreflight.test.ts`(24건). 사용법·판정은 `PARALLEL_WORKTREE_GUIDE.md` §3. 검증한 동작(전부 가짜 deps, 실제 네트워크·컨테이너·프로세스 접근 없음): Production/공유 DEV URL·키 거부, 분류 불가 호스팅 대상 거부, env 없음 거부, 포트 점유 거부, 고정 이름 컨테이너 충돌 거부(삭제 안 함), git 판독 불가 시 exit 2, 대상이 안전하지 않으면 DB 접속 자체를 시도하지 않음, 출력에 env 값 미포함, lease 정리는 표식이 일치하는 자기 폴더만.
기존 `scripts/ci/liveEnvPreflight.mjs`·`isolatedTargetGuard.mjs` 의 Production/DEV ref 상수를 **재사용**(복제 안 함)하므로 ref 갱신 시 한 곳만 바꾸면 된다. 한계: 로컬에서 hosted 격리 프로젝트를 쓸 때는 `--allow-ref` 로 명시해야 하며, 연결 확인은 TCP 수준(인증/스키마 확인 안 함).

## 5. 이 PR 에서 하지 않은 것
package.json·워크플로·`run.sh`·lint baseline·#292 날짜 경계 테스트·공용 baseline·docs/CHANGELOG·TODO 미수정. preflight 를 `npm run` 스크립트/CI 에 연결하는 것, `run.sh` 컨테이너 이름 파라미터화, 호스트 알림 모니터 패치는 모두 제안(NEED_APPROVAL).
