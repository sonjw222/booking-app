# Cron 상태 보고서 (Batch C-4)

조회 방식: `supabase db query --linked --project-ref <운영 ref>`로 **SELECT만** 실행. 대상은 `cron.job`, `cron.job_run_details`, `net._http_response`, `notifications`/`messages`의 **건수·상태·시각 집계뿐**(식별자/PII/URL/토큰 미조회). job 실행·등록·수정·삭제 없음. 조회 기준 시각(DB now) = 2026-12-23 18:50 UTC. 기간 = 최근 14일.

## 1. 결과 요약

| job | schedule(UTC) | KST 환산 | active | 14일 실행 | succeeded | failed | 마지막 성공(UTC) | 평균/최대 소요 |
|---|---|---|---|---|---|---|---|---|
| dispatch-web-push | `* * * * *` | 매분 | true | 20160 | 20160 | 0 | 2026-12-23 18:49:00 | 0.024s / 0.853s |
| dispatch-alimtalk | `* * * * *` | 매분 | true | 20160 | 20160 | 0 | 2026-12-23 18:49:00 | 0.011s / 0.273s |
| dispatch-autocancel | `* * * * *` | 매분 | true | 20160 | 20160 | 0 | 2026-12-23 18:49:00 | 0.025s / 0.831s |
| daily-notifications | `0 0 * * *` | 매일 09:00 | true | 14 | 14 | 0 | 2026-12-23 00:00:00 | 0.149s / 0.160s |
| dispatch-center-billing | `0 1 * * *` | 매일 10:00 | true | 14 | 14 | 0 | 2026-12-23 01:00:00 | 0.013s / 0.029s |

- 14일 20160 = 14*1440 이므로 **누락 분 없음**. 매분 job의 최대 실행 간격 64초, 2분 초과 간격 0건. 일 단위 job은 간격 86400초(정상).
- 실행 겹침/소요 증가: 소요 시간 모두 1초 미만, 증가 추세 징후 없음(14일 평균/최대만 확인, 일별 추이는 미조회).
- UTC/KST: 모든 schedule은 UTC 기준 cron. 알림 규칙 평가(`daily-notifications`)는 UTC 00:00 = KST 09:00에 실행되며 `notify_*`의 `current_date`/KST 날짜 비교는 기존 검토(docs/TODO.md 2026-10-04)와 일치.
- 보존 기간: `cron.job_run_details` 가장 오래된 행 2026-07-27 -> 장기간 보존 중.

## 2. 중요한 발견: "succeeded"는 "발송 성공"이 아니다
매분 job 3종은 `net.http_post(...)`를 **큐에 넣는 SQL**이라 `cron.job_run_details.status='succeeded'`는 HTTP 요청 등록 성공만 뜻한다. 실제 Edge Function 응답은 `net._http_response`에만 남는다.

`net._http_response`(약 6시간 분량: 2026-12-23 12:51 ~ 18:50 UTC, 720건):
- HTTP 200: 716건
- **클라이언트 타임아웃 "Timeout of 5000 ms reached": 4건(0.56%)** — pg_net 기본 타임아웃 5초. 어느 job인지는 URL을 조회하지 않아 식별하지 않았다.
- 4xx/5xx: 0건

의미: 5초를 넘긴 호출은 pg_net이 응답 대기를 포기하지만 Edge Function은 계속 실행될 수 있다. send-web-push는 행 선점이 없어(NOTIF-R1) 이런 호출과 다음 분 호출이 겹치면 같은 알림이 중복 전송될 수 있다. 응답이 유실되므로 그 호출이 성공했는지 실패했는지는 이 데이터로 **판단할 수 없다(모호)**.

## 3. 큐 적체 상태 (집계만)
- `notifications` 중 `pushed_at IS NULL`: 0건 (정상, 적체 없음)
- 최근 24시간 생성된 notifications: 0건 / 최근 7일 push 지연 p95 표본: 0건 -> **지연 시간은 NOT_MEASURED**(표본 없음)
- 최근 14일 `messages`: 0건 -> 알림톡 경로 실사용 흔적 없음(알림톡 지연/실패율 NOT_MEASURED)

## 4. 감지 가능성(detectability) 평가
| 장애 유형 | 현재 감지 수단 | 공백 |
|---|---|---|
| cron 미실행/정지 | `cron.job_run_details` 수동 조회 | 알림/자동 점검 없음 |
| Edge Function 5xx(설정 오류 포함) | `net._http_response`(약 6시간만 보존) + Edge 로그 | 6시간 지난 실패는 사라짐. 모니터링 연동 없음 |
| pg_net 5초 타임아웃 | 위 동일 | 0.56% 발생 중이나 원인 job 구분 안 됨 |
| 푸시가 실제로 안 나감(전달 0) | 없음(알림함 기록은 남음) | `pushed_at` 적체 건수 집계를 상태 점검 스크립트에 추가 권장 |
| daily 규칙 미실행 | `cron.job_run_details` | 하루 1회라 하루 늦게 발견 |

## 5. 권장(모두 NEED_APPROVAL 또는 운영 변경 필요, 이번에 적용하지 않음)
1. (읽기 전용 점검) Batch A 상태 점검 스크립트에 위 집계 쿼리 5종(job 상태/최근 성공/미푸시 적체/pg_net 타임아웃·5xx 비율) 추가 — 승인된 읽기 전용 DB 계정 필요.
2. `net.http_post(..., timeout_milliseconds := ...)` 명시 — cron 정의 변경(SQL 운영 적용) 필요 -> 승인.
3. send-web-push 선점/중복 방지(NOTIF-R1) — 설계는 NOTIFICATION_RELIABILITY_REPORT.md.
