# 모의 발송 테스트 보고서 (Batch C-2/C-3)

## 안전 보장
- 테스트 대상은 실제 `supabase/functions/send-web-push/index.ts`(수정 없음). Deno 전역, `jsr:@supabase/supabase-js`, `npm:web-push`, `npm:jose`는 vitest 모의로 대체, DB는 메모리 구현.
- `globalThis.fetch`는 모의이며 허용 호스트(`oauth2.googleapis.com`, `fcm.googleapis.com`) 외 URL은 즉시 예외. 이 호스트들도 실제로는 나가지 않고 모의 응답만 반환한다(테스트 안에서 `ALLOWED_HOSTS`는 "어떤 호출 시도가 있었는지" 검증용).
- 토큰/키/계정 값은 전부 더미 문자열. 실제 FCM·웹푸시·알림톡·SMS 발송 0건, 운영 DB/Storage/환경변수 접근 0건. `supabase db query`는 CRON_HEALTH_REPORT.md의 읽기 전용 집계 SELECT에만 사용.

## 파일
| 파일 | 케이스 |
|---|---|
| `tests/unit/notificationReliability/sendWebPush.mockSend.test.ts` | 27 |
| `tests/unit/notificationReliability/nativePushTokenLifecycle.contract.test.ts` | 10 |

실행: `npx vitest run tests/unit/notificationReliability` -> 2 files, 37 tests, 통과. (`vitest.config.ts`의 `tests/unit/**` 패턴에 포함 -> 기존 CI unit 단계에서 자동 실행.)

## 요청 시나리오 대응표
| 요청 항목 | 테스트 | 결과 |
|---|---|---|
| 이벤트 중복 | 같은 내용 알림 2행 / 이미 pushed_at 행 재실행 | 발송 단계는 행 단위(중복 방지는 생성 단계), 순차 재실행은 멱등 |
| cron 이중 실행 | 동시 2실행 | **중복 전송 재현 (NOTIF-R1)** |
| 타임아웃 | fetch reject | 재시도 |
| HTTP 429/500 | 429, 500, 503, 502 | 재시도 후 1회 전달 |
| 네트워크 오류 | fetch reject / OAuth reject | 재시도 / 설정 오류 500 |
| 잘못된 payload | INVALID_ARGUMENT | 토큰 유지, 재시도 없음 (#172 회귀) |
| 폐기 토큰 | UNREGISTERED/NOT_FOUND, 웹 410 | 해당 행만 삭제 |
| 부분 성공 | 기기 2대 중 1대 실패 / 배치 내 일부 알림 실패 | 알림별 독립 판정; 다기기는 NOTIF-R2 재현 |
| 응답 유실 | 서버 수락 후 응답 reject | 재시도 대기(단정 안 함), 2회 전달 가능 (NOTIF-R3) |
| 재시도 중단 | 1차 실패 후 재호출 / pushed_at 기록 실패 | 행이 남아 다음 분 재처리, 기록 실패 시 재발송 (NOTIF-R4) |
| 권한 없는 사용자 | 토큰·구독 0건 / OS 권한 거부(클라이언트) | 완료 처리, 재요청 팝업 없음 |
| 토큰 수명주기 | 중복 upsert, upsert 실패 시 플래그, 다기기 삭제 범위, 계정 전환, 갱신, 설정 변경 | NOTIF-R5/R5b/R5c/R6/R7 characterization |

`[KNOWN_GAP ...]` 표시 케이스는 결함을 정상이라고 선언하는 것이 아니라 현재 동작을 고정한 characterization 이다. 해당 결함을 수정하는 PR은 이 케이스의 기대값을 의도적으로 갱신해야 한다(수정 여부는 NEED_APPROVAL).

## 기존 테스트 삭제·완화·skip
없음. 기존 파일 수정 없음.

## 미검증(NOT_MEASURED)
실기기 푸시 수신, 실제 FCM 응답 형식 변화, Edge 런타임(Deno) 상의 실제 동시성, 대량 fan-out 시 1분 초과 여부, FCM 토큰 갱신 빈도.
