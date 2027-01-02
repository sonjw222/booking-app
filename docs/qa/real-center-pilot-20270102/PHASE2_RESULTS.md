# Phase 2 결과 (2027-01-02)

상태: DONE / FIXED—배포 전 / FIXED—운영 반영 완료(해당 없음) / IN PROGRESS / BLOCKED / NOT TESTED / APPROVAL REQUIRED. **CI 통과는 운영 준비 완료가 아니다.**

| 항목 | 상태 | 비고 |
|---|---|---|
| A 기존 PR 재검토(#358·#360·#362) | DONE | 센터 전환 stale 목록 수정, 300~2,500명 페이지 테스트 |
| B 예약·출석·대리예약 SQL 후보 | FIXED—배포 전 · APPROVAL REQUIRED | SQL 4건(#358). 병렬 세션 30회씩 통과 |
| C 직접결제 환불 | FIXED—배포 전 · APPROVAL REQUIRED | #369, SQL 2건. 화면 브라우저 QA NOT TESTED |
| D 운영 기능 조사 | DONE | OPERATIONS_FEATURE_SURVEY.md |
| E 오프라인·응답 유실·처리 중 새로고침(예약), 320px 다크(4화면) | DONE | browserResilience.mjs, 수정 전 앱(main+QA) 기준 |
| E 지급 응답 유실 | FIXED—배포 전 (안내만) | #370. 중복 방지 멱등 키는 APPROVAL REQUIRED |
| E 이미지 업로드, 반복 수업 일괄 수정, 정지·만료, 쿠폰·포인트 화면, Realtime, 백그라운드 복귀, 주문·취소 중 새로고침 | NOT TESTED | |
| E 알림 실패의 트랜잭션 영향 | 코드 확인만 | 앱 내 알림 INSERT 가 예약 트랜잭션 안에 있어 INSERT 가 실패하면 예약도 롤백(push_notification 에 예외 처리 없음) |
| F 실기기 | NOT TESTED | DEVICE_QA_CHECKLIST.md |

판정: **NO GO** — SQL 승인·적용, PR 병합·배포, 실기기 QA 가 남아 있다.
