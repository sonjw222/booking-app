# E_STATUS: Batch E (의존성 및 개인정보 노출 점검)

- 브랜치: `docs/dependency-privacy-audit-20261224` (base: origin/main `2e539076`)
- 성격: 문서 전용(감사 및 설계). 코드, `package.json`, lockfile, SQL, 환경변수, 운영 데이터 변경 없음.
- 상태 정의: TODO / IN_PROGRESS / PASS / BLOCKED / NOT_MEASURED / NEED_APPROVAL. PASS는 실제 검증한 경우에만 사용한다.

| ID | 항목 | 상태 | 근거 / 비고 |
|---|---|---|---|
| E-1a | npm 직접/전이 의존성 audit | PASS | `npm ci --ignore-scripts` 후 읽기 전용 `npm audit --json`, `npm outdated`, `npm ls` 실행. 35건(critical 4, high 14, moderate 17) 집계. 네트워크 가능 |
| E-1b | next/dompurify 사용 경로 및 운영 영향 평가 | PASS | 코드 grep으로 Server Actions, next/image, next/og, use cache, middleware, edge, rewrites 미사용 확인. DOMPurify 호출 옵션 확인 |
| E-1c | 의존성 업그레이드 실행 | NEED_APPROVAL | 이 배치는 package.json/lockfile 변경 금지. next 16.5.3, dompurify 3.5.2는 별도 PR 권고 |
| E-1d | 벤더 공식 권고 페이지와 1:1 대조 | NOT_MEASURED | npm advisory DB 기준만 수행 |
| E-1e | Android/iOS 네이티브 패키지 공식 보안 공지 대조 | NOT_MEASURED | 버전 목록과 설정만 확인(variables.gradle, Package.swift, 매니페스트) |
| E-1f | Edge Function(Deno/jsr/npm) 의존성 취약점 | NOT_MEASURED | npm audit 대상 아님 |
| E-1g | 운영 배포본의 실제 Next.js 버전 | NOT_MEASURED | 운영 배포 메타 미조회 |
| E-2a | 저장소 정적 패턴 점검(토큰, 키, 연결 문자열, 전화, 이메일) | PASS | git grep 패턴 집계. 실값 비기재 |
| E-2b | 빌드 산출물 점검(카나리 방식) | PASS | 로컬 `npm run build`(성공), 더미 카나리 서버 비밀 5종 `.next/static`과 `.next/server`에서 0건. 로컬 한정 |
| E-2c | 공개 환경변수 이름 점검 | PASS | 코드 기준. 운영 환경변수 값은 미조회(NOT_MEASURED) |
| E-2d | 콘솔, API 에러 응답, URL, Web Storage 점검 | PASS | 코드 검토. 결함 후보 F-3~F-9 기록 |
| E-2e | 서버 로그 필드 전수 검증 | NOT_MEASURED | `[PG_*]` 로그 호출부별 필드 검증 미실시, Vercel/Supabase 로그 미조회 |
| E-2f | 공개 저장소 내 개인 이메일/운영 구조 노출 대응 | NEED_APPROVAL | F-1, F-2. 이력 재작성, 저장소 가시성은 사용자 결정 |
| E-2g | 시크릿 폐기/재발급/환경변수 변경 | NEED_APPROVAL | 실행하지 않음. 현재까지 폐기가 필요한 실제 유출은 확인하지 못함 |
| E-2h | 운영의 `NEXT_PUBLIC_ALLOW_MOCK_PAYMENT`, `MESSAGE_PROVIDER` 값 확인 | NEED_APPROVAL | 환경변수 조회는 사용자 확인 필요 |
| E-3a | 외부 서비스 목록과 역할, 영향, 재시도, 감지 방식 | PASS | 코드/SQL/설정 기반 21개 항목 정리. 일부는 "추정"으로 표기 |
| E-3b | 자격증명 만료, 교체 주기, 요금제, 한도 | NOT_MEASURED | 대시보드 접근 필요 |
| E-3c | 개선안 우선순위화 | PASS | EXTERNAL_SERVICE_INVENTORY.md 4절 |

## 산출물
- DEPENDENCY_SECURITY_REPORT.md
- DATA_EXPOSURE_AUDIT.md
- EXTERNAL_SERVICE_INVENTORY.md
- E_STATUS.md

## 다른 세션과의 충돌
- 변경 파일은 `docs/qa/production-reliability-20261224/` 아래 신규 4개뿐이며, docs/CHANGELOG.md, docs/TODO.md, SPRINT_TRACKER.md는 수정하지 않았다(통합 시 반영 필요).
- 같은 디렉터리를 쓰는 다른 배치 문서(MONITORING.md 등)와 파일명이 겹치지 않는다.
