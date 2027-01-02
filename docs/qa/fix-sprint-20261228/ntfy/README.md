# ntfy 반복 알림 해결안 (2026-12-28, 조사 + 패치 준비)

상태: **패치 준비 완료 / 호스트 미적용.** LaunchAgent, 경고 파일, 모니터 프로세스, 실제 ntfy 발송은 건드리지 않았다.
적용은 사용자 승인 후 아래 절차로 수행한다. 문서에는 토픽·URL·토큰을 적지 않는다(`<topic>`).
호스트 자동화 디렉터리는 `$AUTO`(= `$HOME/Documents/mwhabit-automation`)로 표기한다.

## 1. 현재 상태 (읽기 전용 확인, 2026-12-28 22시경)

| 항목 | 확인 결과 |
|---|---|
| 알림 모니터 | LaunchAgent `com.mwhabit.qa-notify`, `com.mwhabit.dev-notify` 로드됨(StartInterval 15초, 매번 스크립트 1회 실행 후 종료). 스크립트는 저장소 밖(`$AUTO/notify/`)이라 이 저장소에서 직접 수정 불가 |
| 워커 | `claude-qa-agent`, `claude-dev-agent`, `claude-readonly-agent` 모두 launchctl disabled, 프로세스 없음. `$AUTO/agent/CLAUDE_AUTO_DISABLED` 존재(2026-10-15 수동 핸드오프 전환) |
| 오래된 경고 파일 | `$AUTO/agent/qa_state/system-alert.json`: kind=`github-access`, id=`github-access-1791943207`, ts=2026-10-14T11:00:07+0900, mtime 2026-10-14 11:00:07 (약 75일 경과), 크기 202B. 메시지는 GitHub Issue 조회 실패(권한/네트워크 확인 필요) 1건 |
| 경고를 쓰는 곳 | `qa_agent/orchestrator.py`가 GitHub 조회 실패 시 `write_system_alert`로 기록. **경고를 지우거나 해제하는 코드는 없음** -> 원인이 사라져도 파일이 영구히 남음 |
| 재발송 기록 | `qa_notification_state.json`의 `_alerts.github-access` 마지막 발송 2026-12-28 20:28:15. `notify.stdout.log`에 "시스템 경고 발송" 290회(이전 보고 272회에서 계속 증가: 6시간마다 1회) |
| 발송 실패 | 같은 로그에 `URLError` 128회 + `TimeoutError` 2회. 최대 연속 20줄(15초 간격 재시도, 백오프 없음). 원인은 `sent[kind]`를 성공했을 때만 갱신하는 구조 |
| 로그 | 줄마다 시각이 없어 실패 시각 특정 불가. stderr 로그 비어 있음 |
| 다른 세션/자동화 충돌 | `run_*`/`qa_monitor`/`monitor.py` 상주 프로세스 없음(launchd가 15초마다 단발 실행). Claude 세션 1개(`claude --resume`)가 실행 중이나 notify 파일을 쓰지 않음. 패치 적용 시 notify 스크립트 단발 실행과 순간적으로 겹칠 수 있어 파일 교체는 원자적 `mv`로 한다 |

### 원인 정리
1. 경고에 만료(TTL)·해제가 없어 75일 전 경고가 계속 "현재 경고"로 취급됨.
2. 6시간 간격은 있으나 횟수 상한이 없어 영구 반복(하루 4회).
3. 식별을 `kind`만으로 해서 같은 종류의 새 사건/옛 사건을 구분하지 못함. 반대로 워커가 `id`에 epoch를 넣어 재기록하므로 `id`로 식별하면 dedupe가 무력화됨 -> 설계에서는 `kind + 메시지 해시`를 식별자로 사용.
4. 발송 실패는 기록 없이 매 15초 재시도(백오프·분류 없음). 이벤트 경로(`monitor.py`, `qa_monitor.py` 본문)도 동일.
5. 토픽 문자열이 `monitor.py`에 하드코딩되고 `qa_monitor.py`가 이를 정규식으로 읽어 재사용(결합). 이번 패치는 변경하지 않음(후속 권고: 파일 권한 600의 별도 설정 파일).

## 2. 설계 (`scripts/ops/ntfy_guard/ntfy_alert_guard.py`)

| 항목 | 정책 |
|---|---|
| 식별자 | `kind:sha256(message)[:12]`. id/ts는 식별에 사용하지 않음 |
| 신규 경고 | 즉시 발송 |
| 중복 | 같은 식별자는 심각도별 재알림 간격·횟수 상한 내에서만 재발송: warning 24시간/최대 재알림 1회, critical 1시간/최대 12회, info 재알림 없음 |
| 긴급 경고 | `severity=critical`은 무시하지 않고 간격 1시간, 횟수 12회, TTL 7일. 기존 경고 파일에는 severity가 없으므로 warning으로 취급 |
| 만료(TTL) | 경고 `ts`(없으면 파일 mtime) 기준 warning 72시간, critical 7일, info 24시간 초과 + 미발송이면 발송하지 않고 "만료" 1줄만 기록 |
| 해제 | 경고 파일이 사라지면 상태를 resolved 처리, 이후 같은 경고가 다시 생기면 새 경고로 즉시 발송. 7일 후 상태 정리 |
| 실패 분류 | 영구: HTTP 4xx(408/429 제외) -> 6시간 일시정지 후 1회 재시도. 일시: URLError/Timeout/ConnectionError/408/429/5xx -> 지수 백오프(30초 x 2^n, 상한 1시간, jitter +-20%), `Retry-After` 존중 |
| 반복 로그 | 백오프 중에는 로그 없음. 실제 시도 실패 시 1줄(분류·연속 횟수·다음 재시도), 복구 시 "연속 실패 N회 후 복구" 1줄 |
| 이벤트 경로 | `guarded_send`: 백오프 중이면 `GuardedSkip`을 던져 **커서를 전진시키지 않고** 다음 주기에 재시도(이벤트 유실 없음). 성공/실패는 같은 백오프 상태에 반영 |
| 동시성/영속 | `flock(LOCK_NB)`: 다른 프로세스가 처리 중이면 이번 주기 건너뜀. 상태는 temp+fsync+`os.replace` 원자적 저장(권한 600). 재시작해도 유지. 손상 시 빈 상태로 복구(알림 유실보다 중복을 택함) |
| 상태 파일 | 기존 커서 파일과 분리: `qa_alert_guard_state.json`, `dev_alert_guard_state.json` (롤백 시 삭제만 하면 됨) |
| 권한 | 새 권한/새 네트워크 대상 없음. 모듈은 토픽·URL을 모르고 sender 콜백만 호출 |

### 기존 경고 파일 보존·아카이브 제안
TTL로 더 이상 발송되지 않으므로 **이동·삭제 불필요**(증거 보존). 정리를 원하면 승인 후 `agent/qa_state/archive/`로 `mv`(복사본 sha256 기록). 이동 시 모니터는 "해제"로 인식한다. 다음 QA 워커 가동 시 새 경고는 정상 발송된다.

## 3. 검증 (mock 공급자, localhost)
`python3 -I -m unittest discover -s scripts/ops/ntfy_guard -p 'test_*.py' -v` -> **16 tests OK** (약 43초, 실제 네트워크 없음, ntfy 발송 없음).

| 시나리오 | 테스트 | 결과 |
|---|---|---|
| 동일 경고 반복(id/ts 재기록 포함 50회) | test_same_alert_repeated_sends_once | PASS: 수신 1건 |
| 재알림 상한 | test_warning_reminders_capped | PASS: 10일간 1+1건 |
| 신규 경고 | test_new_alert_sent_immediately | PASS |
| 오래된 경고(75일) | test_stale_alert_not_sent | PASS: 네트워크 시도 0 |
| critical 무시 안 함 | test_critical_not_ignored_and_reminds_faster | PASS: 1시간 후 재알림, 5일 된 critical도 발송 |
| 해제 후 재발생 | test_resolved_then_recurs_sends_again | PASS |
| 네트워크 장애 + 백오프 + 복구 | test_network_failure_backoff_and_recovery, test_backoff_capped | PASS: 30/60/120초…, 상한 30분, 백오프 중 시도 0, 복구 로그 |
| GitHub/ntfy 인증 오류(403) | test_auth_error_is_permanent_pause | PASS: 영구 분류, 6시간 정지 후 재시도 |
| rate limit(429 Retry-After) | test_rate_limit_honors_retry_after | PASS |
| 5xx | test_server_error_transient | PASS |
| 모니터 재시작(상태 영속), 손상 상태, 파일 권한 | test_restart_persists_state 외 2건 | PASS |
| 이벤트 경로 커서 보존 | test_event_path_guarded_send_keeps_cursor | PASS |
| 8개 프로세스 동시 실행(spawn) | test_parallel_processes_send_once | PASS: 정확히 1회 발송 |

추가로 호스트 파일 사본에 패치를 `patch -p1`로 적용해(임시 디렉터리, 실제 호스트 미변경) 실제 사례(75일 된 경고)는 발송 0건, 새 경고는 5회 호출에 1건만 발송됨을 smoke 확인.
한계(NOT_TESTED): 실제 ntfy.sh 서버 응답 형식, macOS launchd 환경에서의 실제 실행, 패치 후 며칠간의 운영 관측.

## 4. 적용 절차 (승인 후 실행 — 지금은 실행하지 않음)
사전 조건: 해당 시각에 모니터가 단발 실행 중이어도 무방(원자적 교체). launchctl 변경/재시작 불필요(15초마다 스크립트를 새로 읽음).

```bash
AUTO="$HOME/Documents/mwhabit-automation"; REPO=<repo 체크아웃 경로>; D="$REPO/docs/qa/fix-sprint-20261228/ntfy"
# 0) 사전 확인: 원본 해시(조사 시점 값)
shasum -a 256 "$AUTO/notify/qa_monitor.py" "$AUTO/notify/monitor.py"
#   qa_monitor.py 4cd32f3f6c4b65544f238b2e2c732d93618b247a694377ec1c6e36f81797b08c
#   monitor.py    7c12f0ee3738a0807972c7d1921997e29c52f279e2c6c697cf3c49d3e42ec14f
# 1) 백업
STAMP=$(date +%Y%m%d-%H%M%S); mkdir -p "$AUTO/notify/backup-$STAMP"
cp -p "$AUTO/notify/qa_monitor.py" "$AUTO/notify/monitor.py" "$AUTO/notify/backup-$STAMP/"
cp -p "$AUTO/notify/qa_notification_state.json" "$AUTO/notify/notification_state.json" "$AUTO/notify/backup-$STAMP/"
# 2) 모듈 배치 + dry-run
cp "$REPO/scripts/ops/ntfy_guard/ntfy_alert_guard.py" "$AUTO/notify/ntfy_alert_guard.py.new"
( cd "$AUTO" && patch -p1 --dry-run < "$D/qa_monitor.patch" && patch -p1 --dry-run < "$D/monitor.patch" )
# 3) 실제 적용: 모듈을 먼저 원자적으로 배치한 뒤 패치(모니터가 import 실패하지 않도록)
mv "$AUTO/notify/ntfy_alert_guard.py.new" "$AUTO/notify/ntfy_alert_guard.py"
( cd "$AUTO" && patch -p1 < "$D/qa_monitor.patch" && patch -p1 < "$D/monitor.patch" )
```
검증(읽기 전용/로컬):
```bash
python3 -m py_compile "$AUTO/notify/qa_monitor.py" "$AUTO/notify/monitor.py" "$AUTO/notify/ntfy_alert_guard.py"
sleep 40; tail -n 5 "$AUTO/logs/qa/notify.stdout.log"      # "만료된 경고 건너뜀: github-access" 1줄 이후 "시스템 경고 발송" 없음
cat "$AUTO/logs/qa/notify.stderr.log"                       # 비어 있어야 함(ImportError 등 없음)
ls -l "$AUTO/notify/qa_alert_guard_state.json"              # 권한 -rw------- 
```
6시간 이상(예: 다음 날) 지난 뒤 `grep -c '시스템 경고 발송' notify.stdout.log` 값이 증가하지 않는지 확인.

롤백(즉시 가능):
```bash
cp -p "$AUTO/notify/backup-$STAMP/qa_monitor.py" "$AUTO/notify/backup-$STAMP/monitor.py" "$AUTO/notify/"
cp -p "$AUTO/notify/backup-$STAMP/qa_notification_state.json" "$AUTO/notify/backup-$STAMP/notification_state.json" "$AUTO/notify/"
rm -f "$AUTO/notify/ntfy_alert_guard.py" "$AUTO/notify/qa_alert_guard_state.json" "$AUTO/notify/qa_alert_guard_state.json.lock" \
      "$AUTO/notify/dev_alert_guard_state.json" "$AUTO/notify/dev_alert_guard_state.json.lock"
```
(롤백하면 6시간 재발송 동작이 복귀한다. 임시 중단만 원하면 롤백 대신 패치 유지 + 경고 파일 아카이브.)

## 5. 승인 필요 항목
1. `$AUTO/notify/` 스크립트 2개 수정 및 모듈 1개 추가(저장소 밖 호스트 파일 변경).
2. (선택) 오래된 `system-alert.json` 아카이브 이동.
3. 정책값 확정: warning 재알림 24시간 x1, critical 1시간 x12, TTL 72시간/7일 — 기본값은 보수적 추정이며 조정 가능(`Policy`).
4. 후속(이번 범위 밖): 토픽을 하드코딩에서 별도 600 권한 설정 파일로 분리; 워커가 critical 경고에 `severity`를 쓰도록 변경; 로그 줄에 타임스탬프 추가; 로그 로테이션.

## 6. 공개 저장소 주의
토픽 이름은 ntfy에서 사실상 비밀번호 역할이다. 이 문서·패치·테스트에는 포함하지 않았다(패치 컨텍스트에 토픽 행이 들어가지 않는 것을 확인). 조사 과정에서 호스트 스크립트를 읽는 도중 토픽이 에이전트 출력 로그에 한 번 노출되었다(저장소에는 없음). 토픽이 이미 외부에 공유됐을 가능성이 있다면 승인 후 토픽 교체를 별도 작업으로 권고한다. Git 이력에 이미 들어간 정보는 파일 수정으로 지워지지 않는다.

## 2027-01-02 보완 (Production Readiness Sprint F-1)
- **정책 기본값을 후보 정책에 맞춤**: 같은 경고 ID 는 최초 1회, 해결되지 않은 활성 warning 은 24시간 뒤 **최대 1회** 추가(`max_reminders.warning=1`), 실패 백오프 30초×2ⁿ 상한 **30분**(`backoff_cap=1800`, Retry-After·지터 포함). 새 경고는 즉시 발송, TTL 이 지난 종료 경고는 반복하지 않음. 해결(`resolved_at`: 경고 파일이 사라짐)과 단순 만료(`expired_at`: TTL 초과)는 상태로 구분해 기록한다. critical 은 후보 정책에 없어 별도 판단 — 현재 1시간×12회/TTL 7일(**사용자 확정 필요**, 더 보수적으로 24시간×1 로도 바꿀 수 있음).
- 테스트: mock 서버 16개 통과(기존 기대값을 새 기본값으로 갱신: 재알림 상한 1+1).
- **토픽 비밀성**: ntfy.sh 의 공개 서버 토픽은 **이름을 아는 사람 누구나 구독·발행**할 수 있다(이름이 곧 비밀번호). 이전 에이전트 출력에 토픽 문자열이 한 번 노출됐다(저장소 파일·커밋에는 없음 — `origin/main` 에서 `ntfy.sh/<토픽>` 패턴 0건 확인). 이번 조사에서 호스트 설정 파일에서 토픽 값을 찾지 못해(환경변수/다른 위치로 추정) 토픽의 길이·무작위성은 **NOT_MEASURED**. 노출 이력이 있으므로 **교체를 권장**한다.
- **안전한 교체 절차(승인 후 사용자가 실행, 이번에 실행 안 함)**:
  1. 새 토픽 생성: `python3 -c "import secrets; print(secrets.token_urlsafe(24))"` (24바이트 ≈ 192비트). 화면/로그/채팅에 붙여넣지 않는다.
  2. 호스트 설정에만 반영(저장소·문서·테스트·커밋에 넣지 않음). 수신 기기의 ntfy 앱에서 새 토픽 구독.
  3. 가드 스크립트의 mock 이 아닌 **실제 1건 시험 발송은 사용자 승인 후**에만.
  4. 새 토픽 수신 확인 후 옛 토픽 구독 해제, 옛 토픽으로 더는 발행하지 않음(ntfy.sh 는 토픽 삭제가 없으므로 이름을 폐기).
  5. 더 강한 통제가 필요하면 접근 제어(인증 토큰)가 되는 자체 호스팅 또는 유료 예약 토픽을 검토(비용·운영 부담 비교는 별도 승인).
- 적용·롤백 명령은 위 본문(`qa_monitor.patch`/`monitor.patch` 절)과 동일하며 LaunchAgent 는 변경하지 않았다.
