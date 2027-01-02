# Colima anonymous 볼륨 삭제 사고 — 조사와 재발 방지 (2027-01-02)

읽기 전용 조사 결과다. 이 조사에서 볼륨·컨테이너·VM·호스트 설정은 바꾸지 않았다.

## 1. 확인된 사실
| 항목 | 내용 | 근거 |
|---|---|---|
| 삭제 명령 | `docker volume rm <64자 hex 볼륨 7개>` 1회 | 푸시 claim 작업 에이전트의 도구 호출 기록 |
| 삭제 시각 | 2026-12-28 22:36 KST 직후(같은 호출 안에서 `rm -fv` 수정 동반) | 호출 타임스탬프 13:36:39Z |
| 대상 | dangling anonymous 볼륨 7개. 생성 22:28:25~22:36:10 KST, 내용 PostgreSQL 16 데이터(42~89 MB) | 삭제 전 `docker run --rm -v <vol>:/d:ro` 로 PG_VERSION·크기 조회 |
| 삭제 근거 | "dangling 이고 생성 시각이 내 테스트 시간대와 같다" — **소유권 직접 증거 아님** | 같은 기록 |
| 직접 원인 | 에이전트의 real-PG 테스트 헬퍼가 컨테이너를 `docker rm -f`(볼륨 미삭제)로 지워 anonymous 볼륨이 남았고, 디스크(/var/lib/docker)가 100% 차서 테스트가 `No space left on device` 로 실패하자 그 볼륨을 직접 삭제했다 | 같은 기록(헬퍼는 이후 `rm -fv` 로 수정됨) |

## 2. 소유 관계 — 추정이지 입증이 아니다
- 같은 시간대(13:23~13:56Z)에 다른 에이전트(동시성 검증)도 docker 컨테이너를 만들었다. 다만 그쪽은 supabase/postgres 17 이미지를 썼고 PG_VERSION 이 17 이어야 하는데, 삭제된 볼륨은 모두 **16** 이고 생성 시각이 푸시 테스트 실행 시각(22:36:10 시작)과 맞는다. → "푸시 에이전트 테스트가 만든 볼륨일 가능성이 높다"는 **정황**이다.
- 사람·다른 세션·이전 QA 스택이 같은 시각에 만든 볼륨이었는지는 **확인 불가**다. 그래서 "영향이 없었다"고 단정하지 않는다.

## 3. 영향 범위
- 기존 QA/개발 스택 `mwhabit-isolated` 8개 컨테이너는 현재도 동작 중(7 Up, `edge_runtime` 1개 Exited(255)는 삭제 사고 이전부터의 상태: 사고 직전 출력에도 동일). 이 스택의 볼륨 3개(`supabase_db_mwhabit-isolated`, `supabase_storage_…`, `supabase_edge_runtime_…`)는 **이름이 있는 볼륨**이고 현재 존재·마운트 중 → 삭제 대상이 아니었다.
- Docker 는 컨테이너가 쓰는 볼륨의 `rm` 을 거부하므로 **사용 중 볼륨은 지워질 수 없다**. 삭제된 7개는 삭제 시점에 참조 컨테이너가 없었다.
- 현재 볼륨 68개 = 이름 있는 3개 + dangling anonymous 65개(2026-10-17~10-28 생성, 3.68 GB). 사고 때 삭제하지 않았고 이번에도 **건드리지 않았다**.
- 영향 평가: 삭제된 7개가 "이름 있는 자원"이 아니고 사용 중이 아니었다는 것까지만 확인된다. 내용이 재생성 가능한 테스트 데이터였는지는 **추정**(푸시 real-PG 테스트는 매 실행 새 컨테이너에 스키마를 적용하는 구조) 이다.

## 4. 복구 가능성
- Docker 볼륨 삭제는 휴지통이 없다. Colima VM 디스크 스냅샷/Time Machine 백업 여부는 이 조사로 확인하지 않았다(확인 불가). 복구 시도는 하지 않는다.
- 푸시 테스트 데이터라면 `npx vitest run --config vitest.realpg.config.ts` 로 재생성된다(추정).

## 5. 현재 상태(2027-01-02 읽기 전용 조회)
- Colima 프로필: `default` Running(2 CPU/3 GiB/10 GiB), `mwhabit-qa` Stopped(30 GiB).
- 컨테이너 8개(전부 `mwhabit-isolated`), 볼륨 68개, `/var/lib/docker` 96%(여유 ≈453 MB).
- 디스크 압박의 실제 원인은 dangling 볼륨 65개(≈3.7 GB)다. 이것을 지우는 것은 **소유자가 확인한 뒤 사람이 개별로** 해야 한다.

## 6. 재발 방지 (이 PR)
- `scripts/qa/dockerResourceGuard.mjs` + `tests/unit/dockerResourceGuard.test.ts`(22개):
  - `system/volume/container/image/network/builder prune`, `compose down -v`, `colima delete|prune|stop --force`, 치환·와일드카드 인자를 **무조건 거부**.
  - 삭제(`rm`, `volume rm`)는 **이 세션 manifest 에 등록된 자원 + 실제 라벨 `mwhabit.session=<runId>` 일치**일 때만 허용. 생성 시각·dangling·볼륨 내용은 증거로 쓰지 않는다. inspect 실패 등 판정 불가는 거부.
  - anonymous 볼륨은 라벨이 없으므로 "소유 컨테이너가 마운트한 볼륨"을 컨테이너 삭제 직전에 파생 등록했을 때만 허용.
  - 이미지 삭제는 에이전트 자동 삭제 금지.
  - 사고 재현 테스트: 같은 모양의 anonymous 볼륨 7개 `volume rm` 이 거부되고 실제 실행 0회.
- 이 모듈은 docker 를 직접 실행하지 않는다(실행 함수를 주입). 기존 테스트 헬퍼·`run.sh` 가 이 가드를 쓰도록 바꾸는 것은 **이번 범위 밖**(호스트/기존 스크립트 변경)이며 TODO 로 남긴다.
- 규칙 문서: `CLAUDE.md` 에 "자원 보호" 항목(14번)을 추가. 별도 `AGENTS.md` 는 저장소에 없다.

## 7. 하지 않은 것
실제 볼륨·컨테이너·VM 삭제, prune, 호스트 설정 변경, 복구 시도.
