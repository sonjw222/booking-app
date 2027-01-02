# D 배치 상태 (개발·QA 자동화) — 2026-12-24

PASS 는 이 세션에서 실제로 실행·확인한 항목만 표시한다.

| ID | 항목 | 상태 | 근거 / 비고 |
|---|---|---|---|
| D-1 | 병렬 세션 안전성 조사 | PASS(조사) | 코드·설정 직접 확인, `PARALLEL_WORKTREE_GUIDE.md`. 개선 구현(run.sh 파라미터화 등)은 NEED_APPROVAL |
| D-1a | `tests/rls-real/run.sh`·`ui-real/run.sh` 고정 컨테이너명/`rm -f` 충돌 해소 | NEED_APPROVAL | 공용 테스트 인프라 변경 — 별도 PR 제안만 |
| D-1b | CHANGELOG/TODO 조각 파일화 | NEED_APPROVAL | 문서 구조 변경 |
| D-2 | 최근 CI 실패 분류 | PASS(분류 12건 상세 + 집계) / NOT_MEASURED(나머지 11건 개별 로그) | `CI_FAILURE_CLASSIFICATION.md` (gh 읽기 전용) |
| D-3 | #221 QA 워커·ntfy 점검 | PASS(코드/로그 읽기) | 알림 반복 발송·재시도 결함 확인. 수정은 저장소 밖 호스트 자동화 → NEED_APPROVAL |
| D-3a | 호스트 알림 모니터(`qa_monitor.py`) 패치 | NEED_APPROVAL | 호스트 자동화 설정 변경 금지 규칙 |
| D-3b | ntfy 수신 실검증 | NOT_MEASURED | 실제 메시지 전송 금지 |
| D-3c | 워커 실제 end-to-end 실행 | NOT_MEASURED | `enabled=false` 상태 유지, 실행 안 함 |
| D-4 | fail-closed preflight 스크립트 + 테스트 | PASS | `tests/unit/parallelSessionPreflight.test.ts` 24건 통과, tsc 오류 0, lint 신규 0. 실제 CLI 를 이 워크트리에서 실행해 FAIL/WARN 동작 확인 |
| D-4a | preflight 의 Docker 경로(컨테이너 충돌) 실환경 검증 | NOT_MEASURED | 이 머신 Colima 정지 상태(`docker` 데몬 연결 실패) — 가짜 deps 단위 테스트만 |
| D-4b | preflight 를 package.json/CI 에 연결 | NEED_APPROVAL | 광범위 CI/스크립트 설정 변경 — 제안만 |
| — | 로컬 `.env.test.local` 기반 PASS 경로 실행 | NOT_MEASURED | 이 워크트리에 env 파일 없음(비밀 복사 금지) |
