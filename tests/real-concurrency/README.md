# 실제 동시성 검증 (opt-in)

PR #327 의 `tests/sql/business-integrity-*` 는 PGlite **단일 연결 직렬** 실행이라 동시성 검증이 아니다. 이 디렉터리는 격리 Postgres 컨테이너에
저장소 SQL(`tests/rls-real/run.sh` 와 같은 적용 순서)을 적용하고, **독립 DB 세션(백엔드) N개**가 advisory-lock barrier 에서 동시에 출발해
실제 예약/결제 RPC 를 호출한 뒤 SQL 불변식을 검사한다.

## 실행
```bash
# Docker(Colima) 필요. 이미지는 public.ecr.aws/supabase/postgres (로컬에 없으면 pull).
node tests/real-concurrency/scenarios.mjs
RACE_CONNS=8 RACE_REPS=30 node tests/real-concurrency/scenarios.mjs     # 기본값
RACE_ONLY=S1,S4 RACE_REPS=5 node tests/real-concurrency/scenarios.mjs   # 일부만
RACE_PRE=fix_payments_order_new_paid_unique_20261228_proposed.sql node tests/real-concurrency/scenarios.mjs   # 후보 SQL 적용 후 재검증(격리 DB 한정)
```
환경변수: `RACE_CONTAINER`(기본 `fixsprint-race-pg`), `RACE_PORT`(기본 54720), `RACE_IMAGE`, `RACE_KEEP=1`(컨테이너 유지), `RACE_REUSE=1`(기존 컨테이너 재사용),
`RACE_JSON=<파일>`(결과 JSON). 컨테이너는 실행 시작 시 같은 이름의 **본인 컨테이너만** 제거·재생성하고 종료 시 `rm -f -v` 로 정리한다. 다른 컨테이너·볼륨은 건드리지 않는다.

## 왜 CI 에 넣지 않았나
- 약 4분(30회×11 시나리오) + Docker 이미지(수백 MB) 필요, 공유 `test.yml` concurrency 그룹 점유 시간이 늘어난다.
- 세션을 `docker exec psql` 로 띄워 package.json(의존성)을 바꾸지 않는다. CI 편입은 별도 결정(워크플로 추가 + 고유 포트)으로 남긴다.

## 주의
- S10 은 "수정 전" 기준선이므로 **새 컨테이너**에서 실행해야 한다(`RACE_REUSE` 로 S11 이후 재실행하면 이미 fix 가 적용되어 S10 이 위반 0 으로 나온다).
- 결과는 "해당 연결 수·반복 횟수에서 위반 없음"이며 **완전 증명이 아니다**(경합은 확률적).
- 격리 DB 의 함수 본문은 저장소 SQL 기준이다. 운영 `reserve_class`/`cancel_reservation` 은 어떤 저장소 파일과도 md5 가 달라(#324) 운영과 동일하다고 볼 수 없다.
