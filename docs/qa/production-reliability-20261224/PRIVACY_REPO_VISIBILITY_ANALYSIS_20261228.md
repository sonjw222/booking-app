# 개인정보·공개 저장소 분석 및 비공개 전환 영향 (F-1)

- 기준일: 2026-12-28, 기준 커밋: origin/main `cdf2acbf`
- 범위: 읽기 전용 분석 문서. **저장소 비공개 전환은 실행하지 않았다.** 설정 변경, 시크릿 교체·폐기, Git 이력 재작성, force push 없음.
- 원칙: 실제 노출된 값(이메일 등)은 이 문서에 재기재하지 않는다. 경로, 유형, 건수만 기록한다.
- 근거: DATA_EXPOSURE_AUDIT.md(PR #325, F-1~F-10)를 현재 main에서 재검증했다.

## 1. 현재 상태 (gh 읽기 전용 조회)

| 항목 | 값 |
|---|---|
| 가시성 | PUBLIC (`gh repo view`, 2026-12-28 재확인) |
| fork 수 | 0 (전체 복제본 fork 없음. 단 clone/미러/캐시 수는 GitHub가 알려주지 않음) |
| allow_forking | true |
| GitHub Pages | 없음 |
| 브랜치 보호(main) | 없음(404 Branch not protected) |
| collaborators | 1명 (소유자) |
| webhooks | 0 |
| secret scanning / push protection | enabled / enabled |
| secret scanning non-provider patterns, validity checks, Dependabot security updates | disabled |
| Actions | enabled, allowed_actions=all, workflow 6개 active |

## 2. 분류 결과 (유형·건수만)

현재 main 추적 파일 기준 정규식 재검색 결과이다. 값은 기록하지 않는다.

| 분류 | 건수/범위 | 설명 | 조치 |
|---|---|---|---|
| 비공개 운영 계정 이메일 (개인 도메인 2종) | 10개 파일, 개인 도메인 이메일 총 16건 출현 (네이버 계열 11건, 지메일 계열 5건) | 운영 테스트 계정 1개, 심사관/대표 개인 메일 1개. 심사관 메일은 앱의 법적 고지에서 이미 사업자 공용 연락처(`lib/businessInfo.ts`)로 교체되어 있어 개인 메일을 공개할 필요 없음 | 본 PR 분리(F-2): 문서 5개와 테스트 1개 치환. 나머지는 아래 3절 |
| 의도적 공개 사업자 연락처 | `@mwhabit.com` 25건 (고객 문의/심사용 도메인 주소), 앱의 사업자 정보·약관·방침 문구 | 법적 고지 공개 의무 또는 서비스 공식 주소 | 변경 금지, 변경 안 함 |
| 실제 비밀값 | 0건 | JWT/`sb_secret`/PEM 형태는 모두 테스트의 더미 입력(DATA_EXPOSURE_AUDIT 1절) | 해당 없음 |
| 공개 식별자 | Supabase 프로젝트 ref 약 30개 파일, anon key 설계상 공개, NEXT_PUBLIC_* | 클라이언트에 원래 노출되는 값 | 해당 없음 |
| 테스트 더미 | `example.com` 42건, 반복 숫자 전화번호 패턴, 로컬 컨테이너 DB 자격증명 4개 파일 | 로컬/CI 컨테이너용(127.0.0.1, qa-*-pg) | 해당 없음 |
| 내부 운영 구조 | 루트 SQL 630개, `docs/payments`, `docs/security`, `docs/qa/applied-sql-*` | 스키마·RLS·cron·Vault 이름 등 정찰 정보(비밀값 없음) | 비공개 전환 외에는 제거 불가. RLS/RPC 권한 점검이 본질적 대응 |

## 3. F-2 처리 범위와 수정 불가 항목

본 문서와 별도 브랜치 `fix/redact-operator-contacts-20261228`(Draft PR)에서 처리한 것:
- `docs/payments/NICEPAY_*` 5개 파일의 개인 이메일 6건을 `reviewer@example.com`으로 치환(서술의 의미는 유지).
- `tests/unit/schemaDumpCheck.test.ts`의 PII 탐지 시험 입력을 더미 주소로 치환. 시험 의도(개인 도메인 이메일은 덤프 검사에서 실패)는 그대로이고 테스트 완화 없음. 로컬 vitest 통과.

수정하지 않은 항목(목록만 기록, "수정 불가, 이력 잔존"):
1. `add_qa_center_alimtalk_test.sql` (4곳): 운영 적용 이력이 있는 SQL 본문이므로 변경 금지.
2. `tests/unit/qaCenterSql.staticCheck.test.ts` (1곳): 위 SQL 본문의 문자열을 기대값으로 검사하므로, SQL을 못 바꾸는 한 함께 유지.
3. `docs/CHANGELOG.md` (2곳), `docs/TODO.md` (1곳): 작업 규칙상 본 세션은 두 파일을 수정하지 않음. 코디네이터 통합 시 치환 후보로 넘김(CHANGELOG 3946행 부근, 1004행 부근, TODO 951행 부근).
4. NICEPAY Draft #254/#260/#263은 위 치환 대상 파일과 겹치지 않음을 `gh pr diff`로 확인했다. 해당 PR의 브랜치가 이후 같은 줄을 건드리면 병합 시 충돌 가능.

**중요(이력 잔존)**: 위 파일을 수정하거나 PR을 병합해도 기존 커밋, 기존 Draft PR diff, 이미 clone/캐시된 사본에는 값이 그대로 남는다. 이력 재작성(filter-repo 등)과 force push는 하지 않았고 별도 승인이 필요하다.

## 4. 비공개 전환 영향 분석 (실행 금지, 사용자 결정용)

### 4.1 먼저 알아야 할 사실
- **공개 → 비공개 전환해도 이미 복제·캐시된 정보는 사라지지 않는다.** 검색엔진 캐시, 제3자 clone/미러, 아카이브, 이미 받은 사본은 회수할 수 없다. fork가 0개라 GitHub 내부 fork 잔존 위험은 현재 낮지만, 전환은 "이후 노출 차단"일 뿐 "과거 노출 회수"가 아니다.
- 비공개로 바꾸면 공개 fork가 있다면 분리된 비공개 네트워크가 되고, 스타·워치 수가 사라진다. 현재 fork 0, collaborator 1명이라 이 영향은 작다.
- 진짜 비밀(키, 토큰)이 이력에 있었다면 비공개 전환이 아니라 **폐기·재발급**이 정답이다. 이번 재검증에서 실제 비밀값 0건이므로 해당 조치는 필요하지 않다(운영 환경변수 값은 조회하지 않았으므로 NOT_MEASURED).

### 4.2 GitHub Actions 비용·조건
- 공개 저장소의 표준 hosted runner는 무료. 비공개로 바뀌면 플랜별 월 무료 분량(Free 2,000분, Pro 3,000분, 운영 플랜은 NOT_MEASURED)을 초과하는 분부터 분 단위 과금. macOS runner는 Linux 대비 10배 소진, Windows 2배.
- 측정(읽기 전용, `gh api`): 최근 200개 run 중 Test 워크플로 176개, 2026-12월 Test run 129개. 표본 11개 run의 job 소요 합계는 run당 약 14~45분(평균 약 28분, 올림 계산 기준 근사). 12월 기준 단순 추정은 약 3,600분 수준으로 무료 한도를 넘을 가능성이 크다. 이는 표본 추정이며 실제 청구 분은 아님(NOT_MEASURED).
- 워크플로 6개: Test, Expired order QA, Admin pagination, Dev agent offline regression, Mobile UI QA(macos-latest 포함, 10배 계수), TEMP DEBUG. `mobile-ui-qa`의 macOS job을 비공개에서 돌리면 비용이 급증하므로 수동 실행 조건 유지 필요.
- 비공개 전환 시 대비: 불필요한 push 트리거 축소, `paths` 필터, `concurrency` 정리, 캐시 활용, self-hosted runner 검토. 지출 한도(spending limit)를 0으로 두면 한도 소진 시 CI가 멈춰 PR 검증이 불가능해진다.
- 공개 저장소에서는 fork PR의 workflow 승인 정책이 적용되며, 비공개에서는 별도 설정이 없다(현재 fork 0이라 영향 없음).

### 4.3 외부 연동
| 항목 | 영향 |
|---|---|
| Vercel Git 연동 | GitHub 앱 권한이 저장소 접근을 가지고 있으면 비공개에서도 동작. Hobby 플랜은 비공개 저장소의 협업(팀) 배포 제한이 있을 수 있음 — 플랜 확인 필요(NOT_MEASURED). 전환 직후 preview/production 배포 정상 여부 확인 필요 |
| Claude Code / MCP / `gh` | 인증된 소유자 토큰으로는 계속 접근 가능. 토큰 없이 공개 URL로 읽던 자동화(raw.githubusercontent.com, 익명 clone, 문서 링크)는 깨짐 |
| GitHub Apps / secret scanning | 비공개에서 secret scanning, push protection은 GitHub Advanced Security 유료 기능으로 바뀔 수 있음 — 플랜 확인 필요. 현재 무료로 켜져 있는 보호가 사라지는지가 핵심 확인 항목 |
| 외부 링크 | 문서·이슈·PR을 가리키는 공개 링크(심사 제출 자료, 스토어 설명 등)가 404로 바뀜. 심사 자료에서 저장소 링크를 쓰는지 사전 확인 필요(NOT_MEASURED) |
| Webhook / 배포 훅 | 현재 webhook 0 |
| 협업자·브랜치 보호 | collaborator 1명, 브랜치 보호 없음. 비공개 전환과 무관하게 main 브랜치 보호(필수 CI, 리뷰) 도입을 권장. 비공개에서는 플랜에 따라 보호 규칙 가능 범위가 달라진다 |
| Git 이력 | 전환으로 제거되지 않음 |

### 4.4 전환 절차(사용자 수행용, 본 세션은 미실행)
1. 소유자가 플랜(Free/Pro/Team)과 Actions 분 사용량(Settings > Billing)을 확인하고 지출 한도 정책 결정.
2. Vercel 프로젝트가 Git 연동 계정으로 비공개 저장소를 배포 가능한지 확인(플랜).
3. 스토어/심사 제출 자료의 저장소 링크 점검.
4. CI 최적화(트리거 축소)를 먼저 적용해 예상 분량 산출.
5. Settings > General > Danger Zone > Change visibility로 전환(소유자 인증 필요).
6. 전환 직후: Vercel 배포 1회, CI 1회, secret scanning/push protection 상태, 익명 접근 404 확인.
7. 롤백: 같은 메뉴에서 공개로 되돌릴 수 있으나, 비공개 구간에도 이미 공개된 정보 문제는 그대로.

### 4.5 권장안
1. **즉시(저위험)**: F-2 문서·테스트 치환 PR 병합(이 이력 잔존 한계를 인지한 상태로). 개인 이메일이 심사관/대표 개인 계정이므로 해당 계정은 MFA, 강한 비밀번호를 사용자가 확인하고, 심사/QA는 별도 전용 계정으로 분리(NICEPAY_REVIEW_CENTER 문서의 권고와 동일).
2. **단기**: 저장소 비공개 전환의 실익은 "내부 운영 구조(루트 SQL 630개, 결제 흐름 문서) 정찰 차단"이다. 비용(Actions 분 과금 추정치, secret scanning 정책)과 비교해 결정. 무료 한도 초과가 확실하므로 전환 전 CI 최적화 또는 플랜 결정이 선행되어야 한다. 전환은 사용자 승인 사항이다.
3. 비공개 전환 여부와 무관하게 RLS/RPC 권한 점검과 `charge-due` 서버측 시크릿 검증 유지가 실제 방어선이다(구조 은닉에 의존 금지).
4. 이력 재작성은 실제 비밀값이 아닌 개인 이메일 1~2개만을 위해서는 비용 대비 효과가 낮다. 하더라도 모든 PR/브랜치/clone 재동기화가 필요하므로 별도 승인.
5. secret scanning non-provider patterns, Dependabot security updates 활성화(무료, 공개 저장소 기준)는 사용자 승인 후 설정.

## 5. 승인 필요(NEED_APPROVAL) 목록
- 저장소 비공개 전환 여부
- Git 이력 재작성 여부(개인 이메일 제거 목적)
- 해당 개인 계정 MFA/비밀번호 점검, 심사/QA 전용 계정 분리
- 운영 Vercel 환경변수 값(`NEXT_PUBLIC_ALLOW_MOCK_PAYMENT`, `NEXT_PUBLIC_MESSAGE_PROVIDER`) 확인
- GitHub secret scanning 추가 옵션, Dependabot, main 브랜치 보호 설정

## 6. NOT_MEASURED
- GitHub 플랜, 실제 Actions 청구 분, Vercel 플랜, 외부 clone/캐시 수, 운영 환경변수, 스토어/심사 자료의 저장소 링크 사용 여부.
