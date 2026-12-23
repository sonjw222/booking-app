# 운영 적용 상태 대조 (2026-12-22)

| SQL | 운영 상태 | Git 기록 | 근거 |
|---|---|---|---|
| `sql/fix_owner_subscription_rpc_launch_gate_20261222_proposed.*` | **적용 완료**(승인 후 ChatGPT 실행) — 재실행 금지 | 이 PR 로 main 에 기록 | 운영 `center_change_own_subscription_plan`·`center_cancel_own_subscription` 의 함수 본문이 이 SQL 의 본문과 공백·주석 정규화 후 동일(읽기 전용 비교, 2회) |
| `sql/harden_is_owner_of_center_search_path_20261222_proposed.sql` | **미적용 초안** — 별도 승인 필요(`HELPER_HARDENING_DESIGN.md`) | 동일 | 운영은 `_is_owner_of_center` search_path 미고정(P3) |
| 계좌이체 SQL 1~4 (`docs/qa/bank-transfer-implementation-20261222/sql/`) | **전부 적용 완료**, 서버 스위치 `enabled=false` | PR #300·#301 | 2026-12-22 읽기 전용 Verify 4개 파일 재실행: FAIL 0 |

운영 SQL 은 이 PR 의 어떤 단계에서도 실행하지 않았다. 이 폴더의 SQL 은 `supabase/migrations` 대상이 아니라 문서이며 자동 적용되지 않는다. 민감정보(키·토큰·실제 이메일·UUID) 없음.

## 2026-12-23 추가
- F1·F2·F3·B1·B2·B3(6건)도 운영 적용 완료 — `docs/qa/applied-sql-20261223/APPLIED.md`. `_is_owner_of_center` search_path 초안(`sql/harden_is_owner_of_center_search_path_20261222_proposed.sql`)은 **여전히 미적용**(B1 은 SECURITY DEFINER 14개만 대상).
