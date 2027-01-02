# 운영 대상 정기 드리프트 점검 — 설계안 (2027-01-02, 설계만 · 자동 실행 없음)
상태: **DRAFT · 미구현 · 승인 전 어떤 workflow 도 만들지 않는다.** 이 저장소는 PUBLIC 이므로 운영 접근 자격증명을 GitHub Secrets 에 두는 것 자체가 위험 결정이다.

## 무엇을 점검하나
`scripts/schema-drift/drift.mjs`(운영 **읽기 전용** 스냅샷 vs 저장소 baseline). 보고서는 키와 개수만(본문·정책식·값 없음). 기대 상태: 새 차이 0, 알려진 차이 = 확장 6.
2027-01-02 수동 실행 결과: 운영 2648행 vs baseline 2642행, 새 차이 0·알려진 차이 6(확장 only).

## 선택지
| 안 | 실행 주체 | 자격증명 위치 | 장점 | 위험 |
|---|---|---|---|---|
| A. 수동(현행) | 사람이 로컬에서 | 사람의 CLI 로그인 | 자격증명이 저장소·CI 에 없음 | 잊히면 드리프트가 쌓임 |
| B. 운영자 PC cron/launchd | 운영자 Mac | 로컬 keychain | CI 노출 없음, 주기 실행 | PC 가 꺼지면 누락, 알림은 로컬 |
| C. GitHub Actions schedule | GitHub 러너 | GitHub Secrets(운영 DB 읽기 전용 롤) | 자동·중앙 | **PUBLIC 저장소의 Secrets 를 운영에 연결**, 포크 PR·워크플로 변조 위험, 러너에 운영 스냅샷 잔류 가능 |
| D. Supabase 쪽 스케줄(pg_cron) | 운영 DB 안 | 없음(DB 내부) | 자격증명 이동 없음 | 운영 DB 에 객체 추가 = 별도 승인, 비교 대상(저장소)에 접근 불가 |
**권장: A 를 기본으로 하고, 자동화가 필요하면 B.** C 는 아래 통제 없이는 권장하지 않는다.

## C 를 꼭 해야 한다면 필요한 통제(모두 충족해야 승인 대상)
1. **전용 읽기 전용 DB 롤**: `snapshot.sql` 이 읽는 카탈로그(pg_proc·pg_policies·information_schema 등)만 SELECT 가능, 행 데이터 접근 권한 없음, 연결 제한. 운영 service_role 키는 쓰지 않는다.
2. **Environment 보호**: `production-readonly` environment + 필수 리뷰어. 포크·외부 PR 에서는 접근 불가, `pull_request` 트리거 금지(`schedule`·`workflow_dispatch` 만), 워크플로 파일 변경은 CODEOWNERS 승인.
3. **주기**: 주 1회(월 08:00 KST) + 운영 SQL 적용 직후 수동. 더 잦은 실행은 이득이 없다(드리프트는 사람의 변경에서만 생긴다).
4. **출력 최소화**: 스냅샷 원본은 러너 임시 디렉터리에만 두고 artifact 로 올리지 않는다. 올리는 것은 보고서(키·개수) 뿐, 보존 3일. 로그에는 개수만.
5. **실패 알림**: 새 차이 ≥ 1 이면 job 실패 → GitHub 알림(저장소 watchers) + 필요 시 운영자 이메일. 실패 메시지에 정의 본문을 넣지 않는다. 연속 실패 중복 알림은 같은 Issue 코멘트로 합친다.
6. **롤 자격증명 회전**: 90일. 유출 의심 시 즉시 폐기 — 폐기해도 서비스에 영향 없음(읽기 전용 전용 롤).
7. **감사**: 실행 로그·누가 승인했는지 GitHub 에 남는다. 운영 쪽은 롤의 접속 로그로 확인.

## 승인 필요
- 전용 읽기 전용 롤 생성(운영 DB 변경) — 별도 승인.
- GitHub Secrets/Environment 생성 — 별도 승인.
- 위 둘이 없으면 자동 실행을 만들지 않는다(현재 상태 유지).

## baseline 을 운영과 맞춘 뒤 갱신하는 절차(요약)
운영에 SQL 이 **적용된 것이 확인된 뒤에만**: 읽기 전용 재조회 → `generateSyncMigrations.mjs` 로 새 날짜 마이그레이션 추가(기존 파일 수정 금지) → 고정 해시 갱신(`isolated-baseline-sync.test.mjs`, `kst-rpc-boundaries.test.mjs` 의 PROD_MD5, fixtures) → `drift.mjs` 로 새 차이 0 확인. 자세한 단계: `docs/qa/schema-sync-s2-20270102/REPORT.md` §6. 미적용 SQL 은 baseline 에 넣지 않는다(테스트 안에서 트랜잭션 롤백으로만 검증).
