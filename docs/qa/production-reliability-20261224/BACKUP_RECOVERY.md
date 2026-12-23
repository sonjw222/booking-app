# 백업 및 복구 현황 (A-4)

원칙: 요금제, 실제 백업 보존 기간, 복구 가능성을 확인하지 못한 채 보장하지 않는다. 복원/장애 유발 시험은 하지 않았다. 아래 "실측" 과 "제안" 을 구분한다.

## 1. 실측 (2026-12-23 읽기 전용 조회)
| 항목 | 값 | 출처 |
|---|---|---|
| Production 프로젝트 상태 | ACTIVE_HEALTHY, ap-south-1 | `supabase projects list` |
| WAL-G | enabled = true | Supabase Management API(`supabase backups list`) |
| PITR(시점 복구) | enabled = false | 동일 |
| 일일 백업 목록 | 빈 배열(조회 시점에 복원 가능한 백업 항목이 보이지 않음) | 동일 |
| 요금제 | NOT_MEASURED | 결제/조직 정보 미접근 |
| 백업 보존 일수 | NOT_MEASURED | 요금제 의존 |
| Storage 객체 백업 | NOT_MEASURED (Supabase DB 백업에는 Storage 파일 본문이 포함되지 않는다는 점을 전제로 별도 확인 필요) | - |
| 저장소 내 스키마 재현 | `schema.sql` + 루트 migration SQL 다수 + `supabase/migrations/`. 재현성은 #324 에서 진행 중이므로 이 문서는 평가하지 않는다 | 저장소 |
| 코드/배포 롤백 | Git 이력 + Vercel 이전 배포 | STATUS_CHECK_REPORT |

해석: 빈 백업 목록과 PITR 비활성은 "복구할 DB 백업이 없을 수 있다" 는 신호이지만, 목록이 비는 원인(요금제 제한, 갓 생성, 관리 API 응답 범위)은 확인하지 못했다. 단정하지 말고 대시보드 Database > Backups 에서 사람이 확인해야 한다(P1).

## 2. 복구 가능 범위 (확인된 것만)
- 애플리케이션 코드: 가능. Vercel 이전 Ready 배포로 Instant Rollback, 또는 Git revert(INCIDENT_RUNBOOK 1장).
- Edge Function: 소스는 저장소에 있으나 운영 배포 버전과 일치하는지 SHA 로는 확인 불가(`send-alimtalk` 은 로컬 경로에서 배포됨). 복구 = 저장소 소스 재배포(승인 필요).
- DB 데이터: 확인 불가(위 1장).
- Storage 파일: 확인 불가.
- 시크릿: 저장소에 없음(의도된 설계). 분실 시 각 제공자 콘솔에서 재발급 필요. 보관 위치는 NOT_MEASURED.

## 3. RTO / RPO
| 대상 | 실측 | 제안값(목표, 미검증) |
|---|---|---|
| 웹 코드 롤백 RTO | 미측정(롤백 시험 없음). 최근 Production 빌드 소요 약 1분(Vercel ls 실측) | 15분 이내 |
| 웹 코드 RPO | 0(Git 이력) | 0 |
| DB RTO | NOT_MEASURED | 4시간(백업 존재 확인 후 재설정) |
| DB RPO | NOT_MEASURED. PITR 비활성이므로 일일 백업 존재 시 최대 24시간 손실 가능성(미검증) | 24시간 이내(현 구성), PITR 도입 시 분 단위 |
| Storage RPO | NOT_MEASURED | 별도 백업 정책 필요 |

## 4. 권고 (우선순위)
1. P1: 대시보드에서 요금제, Backups 목록, 보관 일수를 사람이 확인하고 이 문서 1장에 날짜와 함께 기입.
2. P1: 비운영(격리) 프로젝트에서 복원 리허설 1회 수행 후 실측 RTO 기록(운영 복원 금지).
3. P2: 운영 DB 정기 논리 백업(pg_dump)의 보관 위치/주기 결정(비용·보안 승인 필요). 덤프에는 PII 가 포함되므로 암호화·접근통제 필수.
4. P2: Storage 버킷 사본 정책 결정.
5. P3: PITR 도입 비용 검토(승인 필요).

## 5. 하지 않은 일
운영 복원, 백업 생성/삭제, 요금제 변경, 신규 백업 서비스 결제, pg_dump 실행(PII 반출 위험).
