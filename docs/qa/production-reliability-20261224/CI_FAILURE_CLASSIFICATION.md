# CI 실패 분류 (Sprint D-2, 2026-12-24)

방법: `gh run list --limit 300`(워크플로 `Test`, 2026-10-12 ~ 2026-12-23) → 실패 23건 중 대표 12건의 실패 job·step·로그 핵심 줄을 `gh run view --log-failed` 로 읽기 전용 확인. 재실행·취소·설정 변경 없음. 같은 SHA 재실행 증거가 없으면 "flaky" 로 단정하지 않는다.

## 1. 집계 (최근 300 실행)
| 결과 | 건수 | 비고 |
|---|---|---|
| success | 230 | |
| failure | 23 | 아래 분류 |
| cancelled | 41 | 같은 PR 에 새 push 가 오면 `cancel-in-progress`(PR 이벤트 한정)로 취소 — 실패 아님 |
| queued/in_progress | 6 | 조회 시점 |

최근 14일(2026-12-10~) 실패는 3건뿐(아래 R1, R2, I1), 12-23 이후 main 은 연속 success. 과거 실패 다수는 공유 DEV 시절(10월) 것이다.

## 2. 분류 체계와 대응
| 유형 | 판별 신호 | 재현 방법 | 대응(재실행으로 통과시키지 않음) |
|---|---|---|---|
| R 실제 코드/테스트 실패 | 단위 assertion·lint 신규 진단·tsc 오류가 로그에 명시, 같은 SHA 에서 결정적 | 로컬 `npm run test` / `npm run lint` | 코드 수정. 기준선(baseline) 갱신으로 덮지 않음 |
| F fixture 오염 | live DEV 의 "이미 있는데 이 실행이 만든 것으로 증명되지 않음" BLOCKED, 이전 실행 잔여 데이터 | 공유 DEV 에서 이전 실행 직후 재실행 | 일회용 스택 사용(현 CI 는 이미 적용). 잔여 정리는 소유 증명 기반 스크립트로만 |
| O 순서/시간 의존 | 단독 실행은 통과, 시간대·수업 시작 시각·테스트 순서에 따라 실패 | 시계/날짜 고정(#292 영역은 이 PR 에서 수정 안 함) | 시간 주입·fixture 상대 시각화 제안 |
| D Docker 네트워크 | `supabase start` 중 `driver failed programming external connectivity`, 컨테이너 기동 실패 | 러너 재현 어려움(러너 상태) | 원인 로그를 분류해 보고. 재시도는 설정 변경 사안 → 제안만 |
| P Playwright 설치 | `playwright install` 다운로드 실패 | — | 이번 표본에서 해당 없음(0건 확인) |
| N 외부 네트워크/레지스트리 | `error from registry: Rate exceeded` / `Data limit exceeded`, npm/apt 404·타임아웃 | 이미지 pull 시점 | 레지스트리 인증(또는 미러/캐시) 제안 |
| X 자원 | OOM·디스크 부족·러너 강제 종료 | — | 이번 표본에서 해당 없음 |
| T timeout | job `timeout-minutes` 초과로 cancelled/failed | — | 시간 늘리기 금지. 병목 구간 분리·샤딩 제안 |

## 3. 표본 판정 (12건)
| 실행 ID | 날짜 | 브랜치 | 실패 job → step | 판정 | 근거(비밀 없음) |
|---|---|---|---|---|---|
| 51266778971 | 12-23 | docs/auth-paths-audit | Unit → `npm run test` | **R** | `tests/qa/authPaths/resetConfirm.mjs` 에 이메일 형태 리터럴 → "tests/qa 에 리터럴 없음" 가드 테스트가 정상 동작. 이후 SHA 변경(수정) 뒤 success |
| 51021389931 | 12-22 | test/reservation-rule-matrix | Lint → `npm run lint` | **R** | `Lint: 33 new errors; 104 existing` — baseline 대비 신규 진단. 이후 success |
| 42265689622 | 11-06 | integration/nicepay-review-path | Lint | **R** | `3 new errors; 1486 existing` |
| 45303809321 | 11-24 | test/regression-qa | Integration(일회용 스택) | **R 추정** | `instructorNames` 가 undefined(2건). 다음 SHA 에서 success — 수정 커밋 때문인지 단순 flake 인지 같은 SHA 재실행 증거 없음 → 확정 불가 |
| 51002713182 | 12-22 | feat/bank-transfer-implementation | E2E 4/4 → `supabase start` | **D** | `failed to start docker container "supabase_inbucket_…": failed to set up container networking: driver failed programming external connectivity`. 이후 push(다른 SHA)에서 success — 같은 SHA 재실행 증거 없음 |
| 41409971710 | 11-02 | docs/nicepay-review-readiness | E2E 3/4 → `supabase start` | **N→D** | `error from registry: Rate exceeded` 후 `supabase_db_…` 네트워크 기동 실패 |
| 41080451579 | 10-30 | 동일 | E2E 4/4 → `supabase start` | **N/D** | 동일 step 실패(로그 유형 동일, 세부 미확인) |
| 41073390215 | 10-30 | 동일 | Integration → `supabase start` | **N** | `error from registry: Data limit exceeded`(이미지 pull 한도) |
| 40300257985 | 10-26 | test/qa-cleanup-safety | E2E 1~4/4 (live dev) | **F** | `BLOCKED: 센터 … 제목 "P3 출결-대기" 수업 1건이 이미 있고 이 실행이 만든 것으로 증명되지 않음` — 공유 DEV 잔여 데이터. 가드가 의도대로 차단 |
| 40297920813 | 10-26 | 동일 | Lint + E2E 1~3/4 | **F + R** | E2E 는 F, lint 는 별도 신규 진단 |
| 40357402084 | 10-26 | 동일 | E2E 4/4 (live dev) | **F 추정** | 같은 브랜치·같은 시기, 로그 세부 미확인 |
| 39922532319 | 10-23 | fix/lifecycle-audit-fixes | E2E 3/4·4/4 (live dev) | **O 추정** | 로그에 "수업이 이미 시작되어 취소할 수 없어요" — 수업 시작 시각 대비 실행 시각 의존. `toBeVisible` 실패. 미확정 |

**미확인(NOT_MEASURED)**: 나머지 11건(10-12 ~ 10-18 의 qa/member-retry-regression, ai-dev/issue-212-a1, admin-pagination 계열, ux-audit 등)은 개별 로그를 읽지 않았다. 집계상 모두 live DEV 시절이다.

## 4. 표본에서 읽은 경향
1. 최근 실패는 대부분 **R(가드가 정상 동작)** — 테스트를 완화하지 않고 코드를 고쳐 통과한 이력과 일치.
2. 일회용 스택 도입(공유 DEV 폐지) 후 **F 유형은 재발하지 않음**. 단, 로컬에서 공유 DEV 를 가리키면 재발 가능 → preflight 가 차단.
3. 일회용 스택 이후의 외부/인프라 실패는 `supabase start` 이미지 pull·컨테이너 네트워킹(N, D). 같은 SHA 로 다시 돌려 통과시키는 방식은 원인을 숨기므로 사용하지 않았다.
4. 취소(41건)는 실패 통계에서 제외하고 cancel-in-progress 동작으로 본다.

## 5. 제안(변경하지 않음, 광범위 CI 설정 → 승인 필요)
- P1: `supabase start` 실패 시 어떤 이미지 pull/포트 단계인지 구조화해 요약 출력(현재는 로그 원문에서 찾아야 함) + Docker Hub 인증 pull 로 N 유형 제거.
- P2: Lint baseline 갱신은 전용 PR 로 한정(공유 파일 충돌 방지). 신규 진단은 PR 코멘트에 파일:줄 요약.
- P2: 실패 job 마다 "분류 코드(R/F/O/D/N/T)" 를 요약 단계에 쓰는 스크립트(로그 정규식 기반) — 아래 규칙으로 자동 1차 분류 가능:
  `Rate exceeded|Data limit exceeded` → N, `driver failed programming|failed to set up container networking` → D, `이미 있고 이 실행이 만든 것으로 증명되지 않음` → F, `new errors; ` → R(lint), `AssertionError` → R 후보, `timeout-minutes|The job running on runner … has exceeded` → T.
- 금지 유지: timeout 연장, `continue-on-error`, 테스트 skip, 실패 시 자동 재실행.
