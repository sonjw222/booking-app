# #292 실제 예약·취소 RPC 의 KST 날짜 경계 결정론적 테스트 (2026-12-23)

## 방법
- 격리 PGlite 에서 **운영 `reserve_class`·`cancel_reservation` 본문**(2026-12-23 읽기 전용 `pg_get_functiondef` 스냅샷 → `tests/sql/fixtures/prod-rpc-20261223/`)과 운영 md5 일치 `calc_deadline`(`fix_calc_deadline_open_kind_draft_proposed.sql`)을 설치한다. 저장소 SQL 파일 중 운영 본문과 일치하는 `reserve_class`/`cancel_reservation` 은 없었다(md5 대조) — 그래서 스냅샷을 사용.
- 시계: `public.now()` 가 세션 설정 `app.now` 를 반환. 함수의 `SET search_path TO 'public'` 를 `'public','pg_catalog'` 로 **그 한 절만** 치환(함수 본문은 불변).
- 동일성 검증(테스트 1): 설치 후 `prosrc` md5 == 운영 md5(reserve_class `4659d564…`, cancel_reservation `7f92d21c…`, calc_deadline `1ad88721…`), 치환 전후 텍스트 차이가 SET 절뿐임을 단언.
- 치환/스텁: `is_membership_eligible_for_class` 는 날짜와 무관한 자격 검사라 `true` 스텁. 나머지 로직은 운영 그대로.

## 검증한 경계(17건 통과, 반복 4회 동일)
KST 23:59:59→00:00:00 / UTC≠KST 날짜 구간 / 월말·월초 / 연말·연초 / 윤년(2/28→2/29, 2/29→3/1)·평년 / 예약 마감 21:59:59·22:00:00(정각 허용, `>` 비교)·22:00:01 / 당일 예약 불허 센터의 날짜 전환 / 수강권 시작·만료일(KST 날짜) / 일일 예약 한도의 KST 날짜(UTC 날짜가 같아도 KST 가 다르면 별개) / 취소 마감 전·정각·후 / 수업 개별 취소 마감(분 단위) / 마감이 자정을 넘는 수업 / 늦은 취소 차감 / 대기 승급 시 수강권 만료(KST 날짜) / 새 DB 두 번 실행 결과 동일.
- **변이 검증**: 운영 본문의 `(now() at time zone 'Asia/Seoul')::date` 를 `now()::date`(UTC 날짜)로 바꿔 임시 실행하면 **8건이 실패**(자정·UTC≠KST·월말·연말·윤년·수강권 경계) — 테스트가 날짜 버그를 실제로 잡는다. (임시 파일은 삭제, 운영 정의 수정 아님)

## 결론 (정직한 기록)
- **현재 운영 RPC 는 위 모든 경계에서 KST 기준으로 올바르게 동작**한다. 그러나 이슈 #292 의 간헐 실패(12-06 Integration)는 **원인이 확정되지 않았고 이 테스트로 재현되지 않았다** → 해결로 보고하지 않는다. 이슈 OPEN 유지.
- 남은 가설: ① Integration 의 실제 DB 시계·`Date.now()` 사용 fixture 가 자정 부근에서 만드는 수업 시각(테스트 쪽 문제) ② 운영 DB 와 격리 baseline(DEV 10/27 덤프)의 RPC 본문 차이 — baseline 의 `reserve_class` 본문은 현재 운영과 다르다(md5 불일치). 이 차이는 `docs/qa/applied-sql-20261223/SCHEMA_REPRODUCIBILITY_PLAN.md` 의 S1 에서 대조 필요.
- skip·timeout 증가 없음. 테스트 전용 변경(운영 SQL/앱 코드 변경 없음).
