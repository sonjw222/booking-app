# F2 — 알림톡 규칙·템플릿 쓰기 권한 강화 (2026-12-22)

> ✅ **F2 알림톡 쓰기 권한 강화는 2026-12-23 운영 적용 완료(순서 6/6).** 사용자 승인 후 ChatGPT 가 실행, 재실행 금지. 적용 순서·Verify 결과·migration 이력·롤백 조건: `docs/qa/applied-sql-20261223/APPLIED.md`. 아래 본문은 적용 전 감사·초안 원문(이력 보존).

**운영 SQL 미실행.** 초안: `sql/fix_alimtalk_rules_templates_write_permission_20261222_proposed.{sql,precheck,verify,rollback}.sql`. 운영 읽기 전용 Precheck 는 7개 모두 true(적용 전 상태가 감사 시점과 같음).

## 1. 권한 체계 전수 조사
| 채널 | 키(운영 role_permissions 보유 역할 수) | 서버 강제 위치 | 비고 |
|---|---|---|---|
| 알림톡 | `message.alimtalk.view`(1) **단 하나** — 설명: "알림톡 발송·자동 발송 규칙·템플릿·발신 설정 관리" | 화면 5곳(메뉴·발송·규칙·템플릿·설정)·`send-alimtalk` Edge Function(+애드온 확인)은 이 키를 요구. **DB 정책은 요구하지 않음(결함)** | `messages` 에 알림톡 INSERT 정책 없음(클라이언트 큐잉 불가) |
| SMS/LMS | `message.sms.{view,send,update,delete}` | `messages` RLS 4종 정책이 키별로 강제 | 정상 |
| 푸시 | `message.push.{view,send,update,delete}` | `messages` RLS 4종 정책이 키별로 강제 | 정상 |
- 알림톡 쓰기 테이블(`notification_rules` ALL 정책 2개, `alimtalk_templates` INSERT/UPDATE/DELETE)은 **센터 활성 매니저이기만 하면** 허용 → 권한 없는 스태프가 REST 로 자동 규칙·템플릿 변경 가능(재현: 격리 DB). 규칙은 크론 `evaluate_notification_rules()`(SECURITY DEFINER)가 `messages(alimtalk)` 로 큐잉하고, 실제 발송은 `send-alimtalk` 이 애드온·템플릿 상태를 다시 확인 → **유료 발송은 애드온 OFF 센터에서 불가**하나, 애드온 ON 센터에서는 권한 없는 스태프가 발송 대상을 만들 수 있음.
- 다른 센터 변경: 불가(수정 전에도 `center_id IN my_managed_center_ids()`, 격리 DB 확인). 공통 템플릿(center_id NULL) 쓰기는 플랫폼 관리자만.
- 운영 현황: `notification_rules` 0행, 템플릿 1개(센터 소유) — **현재 영향 데이터 없음**. 기존 예약 자동 알림(`notify_upcoming_reservations`/`notify_expiring_passes`)은 이 두 테이블을 쓰지 않아 영향 없음.

## 2. 제안(이 PR 의 SQL) — 새 키 없이 서버를 UI/Edge 와 정렬
쓰기 6개 정책을 `has_permission(center_id,'message.alimtalk.view') OR is_platform_admin()` 으로 교체. 화면에 접근 가능한 사용자는 이미 이 키를 가졌으므로 **보이는 변화 없음**, 권한 없는 스태프만 차단. 조회 정책·크론·Edge Function·다른 채널 불변.

## 3. 격리 DB 결과(9건)
| 주체 | 수정 전 | 수정 후 |
|---|---|---|
| 오너 | 규칙·템플릿 쓰기 가능 | 가능 |
| `message.alimtalk.view` allow 스태프 | 가능 | 가능 |
| 플랫폼 관리자 | 가능 | 가능(공통 템플릿 포함) |
| 권한 없는 스태프 | **가능(결함)** | 거부 |
| deny 스태프 | **가능(결함)** | 거부 |
| 비활성 스태프(권한 보유였어도) | 이미 불가 | 거부 |
| 타 센터 오너·비로그인 | 거부 | 거부 |
| 다른 센터로 이동(UPDATE center_id) | 거부 | 거부(WITH CHECK) |
| 템플릿 조회(권한 없는 스태프, 공통 포함) | 가능 | 가능(유지) |
| 크론 평가 함수(DEFINER) | 큐잉 | 동일하게 큐잉 |
안전장치: 정책 구성이 감사 시점과 다르면 트랜잭션이 중단되고 아무것도 바뀌지 않음. 롤백 검증 완료.

## 4. 제품 결정이 필요한 부분(적용 대상 아님)
`message.alimtalk.view` 하나가 "조회+관리+발송"을 겸한다. 조회 전용 직원을 만들려면 키 분리가 필요:
- 옵션 B(권장 아님/결정 대기): `message.alimtalk.manage`(템플릿·규칙·설정), `message.alimtalk.send`(수동 발송)를 `permissions` 에 추가하고 기존 보유 역할에 자동 부여(회귀 방지) 후, 이 PR 의 정책을 `manage` 로, Edge Function 수동 발송 경로를 `send` 로 전환. 화면 5곳의 게이트 키·역할 편집 화면 문구·기존 역할 백필·테스트 변경이 따르므로 **정책 확정 전에는 작성·적용하지 않는다**.
- 이 PR(옵션 A)은 옵션 B 로 가는 데 방해되지 않는다(정책 교체만).

## 5. 적용 순서(승인 후 ChatGPT)
Precheck(7개 true) → SQL(트랜잭션+안전장치) → Verify(6개 true) → 문제 시 Rollback. 앱 코드 변경 없음(배포와 순서 무관).

## BLOCKED
권한 없는 스태프 계정으로 한 실제 REST 호출, 애드온 ON 센터에서의 실발송(금지)은 수행하지 않음.
