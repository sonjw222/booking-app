# 운영 백업·복구 가능성 확인 (읽기 전용) — 2026-12-28

> 원칙: "백업 목록을 못 읽었다"는 "백업이 없다"가 아니다. 이 문서는 직접 확인한 사실과 확인하지 못한 사실을 구분한다.
> 프로젝트 ref·URL·토큰은 `<project-ref>`로 표기한다. 운영 쓰기·dump·백업 파일 생성·restore는 하지 않았다.

## 1. 직접 확인한 사실 (Supabase CLI, 읽기 전용)

| 항목 | 결과 | 상태 |
|---|---|---|
| 프로젝트 | 운영 프로젝트 `<project-ref>` (ap-south-1, Postgres 17, ACTIVE_HEALTHY). 별도 CI 개발 프로젝트는 INACTIVE | 확인 |
| `supabase backups list --project-ref <project-ref>` | HTTP 오류 없이 정상 응답: `backups: null`, `physical_backup_data: {}`, `pitr_enabled: false`, `walg_enabled: true` | 확인 |
| DB `archive_mode` / `wal_level` | `on` / `logical` (읽기 전용 SELECT) | 확인 |
| DB 크기 | 약 502MB (`pg_database_size`). 이전 보고상 `cron.job_run_details`가 약 423MB로 대부분 차지 | 확인 |
| Storage 객체 | `storage.objects` 메타데이터 기준 1건, 약 3.5MB (이 값은 DB 메타데이터이며 버킷 실제 파일을 대체 검증한 것이 아님) | 확인(메타데이터) |
| 요금제(Free/Pro/Team) | 알 수 없음 | **BLOCKED** |
| 백업 조회 권한 | 로그인 토큰으로 목록 API가 오류 없이 응답 → 조회 권한 문제일 가능성은 낮음(단, 응답 코드를 직접 보지는 못함) | 추정 |
| 최근 백업 존재·시각, 보존 기간 실제값 | 목록이 null이라 확인 불가 | **NOT_MEASURED** |
| 복구 가능 시점 | PITR 비활성 → PITR 기준 복구 시점 없음. 일일 백업은 확인 불가 | NOT_MEASURED |

### 해석 (원인 후보, 미확정)
`backups: null` + `pitr_enabled: false`는 다음 중 하나와 모두 부합한다.
1. **Free 플랜**: 공식 문서상 Free는 자동 백업 미제공. 이 경우 "백업이 실제로 없다"가 맞다. DB 502MB는 Free 한도(500MB)를 넘는 값이라 Free에서는 이례적이지만, 한도 계산 기준(시스템 스키마 포함 여부)이 달라 이것만으로 배제할 수 없다.
2. **유료 플랜인데 아직 첫 일일 백업이 없거나 API가 빈 값을 반환** (신규 승급 직후 등).
3. CLI/API 응답 형식상 일일 논리 백업이 이 엔드포인트에 노출되지 않는 경우(CLI 설명은 "physical backups" 목록으로 표기).

세 가설을 구분하려면 요금제 화면과 Database > Backups 화면 확인이 필요하다(아래 체크리스트). 이 에이전트 환경에서는:
- 대시보드용 Chrome 확장이 연결되지 않음 → **BLOCKED**
- Management API를 CLI 토큰(키체인)으로 직접 호출하는 시도는 자동 권한 분류기가 차단함 → 요금제 조회 **BLOCKED**. 사용자가 직접 승인하는 경우에만 `GET /v1/organizations/<org>` 등을 시도할 수 있다.
- 참고: CLI(`supabase db query --linked`)는 실행 시 임시 login role을 초기화한다("Initialising login role..."). 데이터 쓰기는 없었으나 인지해 둘 것.

## 2. 공식 문서 근거 (supabase.com/docs/guides/platform/backups, 확인일 2026-12-28)
- 일일 백업: Pro 7일, Team 14일, Enterprise 최대 30일 보존. Free는 자동 백업 문서화 없음(정기 `db dump` + 외부 보관 권장).
- PITR: 유료 플랜의 add-on. 물리 백업 + WAL 아카이빙, RPO 최악 약 2분. **PITR 활성화 시 일일 백업은 중단**된다.
- Storage: 공식 문구 요지 — "데이터베이스 백업은 Storage API로 저장한 객체를 포함하지 않는다"(DB에는 메타데이터만). 따라서 DB를 복원해도 삭제된 Storage 파일은 돌아오지 않는다.
- 복원 중 프로젝트 접근 불가, 다운타임은 DB 크기에 비례(고정값 문서 없음). 일일 백업은 커스텀 role 비밀번호를 저장하지 않아 복원 후 재설정 필요. 복제 슬롯/구독은 복원 전 제거.
- 새 프로젝트로 복원(Duplicate/Restore to new project)하면 기존 데이터를 건드리지 않는다.
- 문서가 명시하지 않은 항목(자체 검증 필요): Edge Function 소스/시크릿, Auth 설정(SMTP·OAuth 등), API 키, Realtime 설정의 복원 여부, pg_cron 잡 복원 여부.
- 가격(supabase.com/pricing, PITR 문서): Pro $25/월부터(컴퓨트 크레딧 $10 포함), PITR 7일 ≈ $100/월, 14일 ≈ $200, 28일 ≈ $400 (시간 단위 과금, Spend Cap 미적용). 가격 페이지 값은 요약 도구를 통해 읽었으므로 결제 전 원문 재확인 필요.
- (참고) 조회한 문서 페이지 본문에 AI 에이전트에게 피드백 보고서 제출을 유도하는 문구가 있었으나 사용자 요청이 아니므로 따르지 않았다.

## 3. 복구 범위 구분

| 항목 | DB 백업/PITR로 복구 | 비고 |
|---|---|---|
| public 테이블 데이터(예약·수강권·주문·결제) | 예(백업 존재 시) | 백업 시점 이후 데이터는 손실 |
| auth.users 등 Auth 스키마 데이터 | 예(DB 내 데이터) | 이메일 템플릿·OAuth/SMTP 설정은 프로젝트 설정으로 DB 밖 → 문서 미명시, 수동 재설정 가정 |
| RLS 정책·함수·트리거 | 예 | 저장소 SQL과 대조 가능(#324 재현성 작업 참고) |
| pg_cron 잡 | 미확인 | 복원 후 `cron.job` 대조 필요 |
| Storage 파일 | **아니오** | 별도 백업 필수 |
| Edge Function 소스·시크릿·환경변수 | **아니오(미명시)** | 소스는 Git, 시크릿은 별도 안전 보관 필요 |
| Vercel 환경변수·도메인 | 아니오 | Supabase 범위 밖 |

현재 상태 요약: 확인된 백업 없음 / PITR 꺼짐 → **복구 가능성이 보장되지 않는 상태**로 간주하고 대응하되, "백업이 없다"는 단정은 요금제 확인 후에 한다.

## 4. 추가 백업 제안 비교 (비용은 공식 가격 기준, 나머지는 설계안)

| 안 | 예상 비용 | 저장 위치 | 암호화 | 보존 | 접근 권한 | RPO / RTO | 비고 |
|---|---|---|---|---|---|---|---|
| A. Pro 일일 백업(플랜 확인 후 필요시 승급) | Pro $25/월~ (컴퓨트 크레딧 포함, 실제 청구는 NOT_MEASURED) | Supabase 관리 | Supabase 관리(세부 NOT_MEASURED) | 7일 | 프로젝트 Owner/Admin | RPO ≤24h / RTO: DB 크기 비례(502MB 규모면 짧을 것으로 추정, NOT_MEASURED) | 이미 Pro면 목록 null 원인 추가 조사 |
| B. PITR add-on 7일 | +약 $100/월 | Supabase 관리 | 동일 | 7일 | 동일 | RPO ~2분 / RTO 분~수십 분(추정) | 활성화 시 일일 백업 중단. 데이터 크기 대비 고비용 |
| C. 자체 논리 백업(`pg_dump` 일 1회, 별도 사용자 승인 후) | 저장소 비용만(수 MB~수백 MB, 월 $1 미만 추정, NOT_MEASURED) | 사용자 소유 비공개 객체 저장소(예: 별도 계정 버킷) — **공개 저장소·Git 금지** | 저장 전 `age`/GPG 암호화 + 저장소 서버측 암호화 | 일 30 + 월 12 등 | 읽기 전용 DB 계정 + 쓰기 전용 업로드 키 분리 | RPO ≤24h / RTO 수십 분(새 프로젝트에 restore) | 개인정보 포함 → 암호화·접근 로그 필수. cron.job_run_details 제외 권장 |
| D. Storage 객체 백업(주기 sync) | 객체 3.5MB 수준이라 거의 0(메타데이터 기준, 버킷 전체 실측 NOT_MEASURED) | 별도 비공개 버킷 | 서버측 | 30일 | 읽기 전용 키 | RPO 24h | Storage는 DB 백업에 불포함 |
| E. `cron.job_run_details` 보존 정책 선행 | 0원 | — | — | — | — | — | 502MB 중 423MB가 이 테이블이라 백업·복구 시간/비용을 크게 줄임. 정리 SQL은 별도 승인 PR 대상 |

추천(승인 필요): 요금제 확인 → Free면 C+D 즉시 도입 또는 Pro 승급(A) 검토, 유료면 일일 백업 존재 확인 후 C 병행. PITR(B)은 RPO 요구가 분 단위일 때만.

## 5. 독립 테스트 환경 복원 테스트 설계 (운영 DB 복원 금지)
1. 대상: 로컬 Docker(Colima) 고유 이름 `restoretest-*` 컨테이너, 고유 포트. 기존 볼륨·컨테이너는 삭제/재사용하지 않고 종료 시 본인 것만 정리. 운영 프로젝트에 어떤 restore도 실행하지 않는다.
2. 입력: (C안 승인 후) 암호화된 dump를 테스트 머신에서 복호화, 또는 Supabase "새 프로젝트로 복원"(별도 테스트 프로젝트, 유료 비용 승인 필요).
3. 절차: 빈 Postgres 17 기동 → Supabase 기본 role/extension 준비 → dump restore → 오류 로그 확인.
4. 검증(읽기 전용 SQL): 주요 테이블 행 수 대조, RLS 활성·정책 수 대조, 함수/트리거 수, `auth.users` 건수, FK/제약 무결성, 샘플 예약→수강권 정합성 쿼리.
5. 측정: 복원 소요 시간(RTO), dump 시점과 현재의 차이(RPO), 복원 후 누락 항목 목록(cron, role 비밀번호, Storage).
6. 주기: 최초 1회 + 분기 1회. 결과는 PASS/FAIL로 문서화(실행 전까지 NOT_TESTED).
7. 개인정보: 테스트 환경 dump는 사용 후 안전 삭제, 결과 문서에 식별정보 금지.

## 6. 사용자용 대시보드 확인 체크리스트 (클릭 경로)
1. Supabase Dashboard 로그인 → 좌측 상단 조직 선택 → **Organization settings → Billing**: 현재 Plan(Free/Pro/Team), 월 사용량, Spend Cap 확인 → 기록.
2. 운영 프로젝트 선택 → **Database → Backups → Scheduled backups**: 백업 목록·최근 시각·보존 일수 확인(비어 있으면 화면 문구 그대로 기록).
3. 같은 화면 **Point in time** 탭: 활성 여부, 복구 가능 최초/최근 시점, "Upgrade/Enable" 안내 문구 기록.
4. **Project settings → Add-ons**: PITR/컴퓨트 add-on 상태.
5. **Storage**: 버킷 목록과 객체 수·용량(DB 메타데이터와 일치하는지).
6. **Edge Functions → Secrets**: 시크릿 이름 목록만 확인(값은 열람·기록 금지), 별도 보관 여부 점검.
7. 확인 결과(플랜명, 백업 최근 시각, PITR 여부)만 코디네이터에 전달. 복원("Restore") 버튼은 누르지 말 것.

## 7. 요약 상태
- BLOCKED: 요금제, 대시보드 백업 화면(Chrome 미연결·토큰 직접 사용 차단).
- NOT_MEASURED: 실제 최근 백업 시각·보존일, 복구 시점, 복원 소요시간, 실제 비용.
- 운영 DB·Storage·환경변수 변경: 없음(SELECT만).
- 공개 저장소: 이 문서에 ref·토큰·로컬 경로·계정 식별정보 없음.

## CHANGELOG 항목 초안
- 2026-12-28 docs: 운영 백업·복구 가능성 확인 보고서 추가(읽기 전용, 요금제·백업 목록은 BLOCKED/NOT_MEASURED).

## TODO 후보
- P1: 대시보드에서 요금제·백업 목록 확인 후 이 문서 갱신, 결과에 따라 Pro 승급 또는 자체 백업(C+D) 승인.
- P1: 독립 환경 복원 테스트 최초 1회 실행.
- P2: `cron.job_run_details` 보존 정책 SQL(별도 승인 PR).
