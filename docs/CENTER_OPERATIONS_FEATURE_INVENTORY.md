# 센터 운영 기능 인벤토리 (OPS-001 / OPS-002)

기준 main `89043330`. 코드와 `isolated-supabase` baseline(공유 DEV public 스키마 덤프)으로 확인했다. **운영 DB 의 실제 함수·트리거 정의는 읽지 않았다.**

분류: `EXISTING` · `EXISTING_NEEDS_OPTIMIZATION` · `PARTIAL` · `MISSING` · `IN_PROGRESS_OTHER_SESSION` · `POLICY_APPROVAL_REQUIRED`

## 1. 도메인별

| 도메인 | 기능 | 분류 | 근거 / 비고 |
|---|---|---|---|
| 센터 정보 | 정보 편집, 룸, 휴무일, 운영 설정 17항목 | EXISTING | `manager/center-info·rooms·holidays·settings` |
| 회원 | 앱 가입자 등록, 검색·상태·등급 필터, 메모 | EXISTING_NEEDS_OPTIMIZATION | Batch A(#364) |
| 회원 | 휴면·복귀(기간권 연장) | EXISTING | `set_center_member_status`, `extend_passes_after_dormant` |
| 회원 | 앱 미가입 정식 회원 | MISSING | `profiles.account_id`·`accounts.auth_id` NOT NULL |
| 회원 | CSV 일괄 가져오기 | MISSING | |
| 잠재고객 | 등록·상태 관리 | EXISTING | 상한 1000건 |
| 잠재고객 | 정식 회원 전환 | PARTIAL | 상태만 바뀜 |
| 수강권 | 상품·예약 조건, 지급, 만료일 연장 | EXISTING | `membership-rules`, `manager_grant_product`, `manager_extend_membership_expiry` |
| 수강권 | 잔여 횟수 조정·변경 이력 | MISSING | 연장 이력만 존재 |
| 수강권 | 잘못 지급 회수 | MISSING | 환불(`refund_membership`)은 별개 — 파일럿 QA 세션 영역 |
| 수강권 | 개별 정지·재개 | PARTIAL | `paused_from/until`, `status='paused'` 컬럼과 알림 규칙만 있고 UI·RPC 없음 |
| 수강권 | 기존 보유분 이전 | MISSING | 지급 RPC 는 결제 행을 만들어 재사용 불가 |
| 수업 | 생성·반복·일괄 수정·복사 | EXISTING | `manager/classes` |
| 수업 | 변경 알림 | MISSING(baseline 기준) | `update_class_safe` 에 알림 없음, `classes` 트리거 없음 |
| 예약·대기 | 예약, 대리 예약, 고정반 자동 예약 | IN_PROGRESS_OTHER_SESSION | #358·#360·#362 |
| 출석·노쇼 | 건별 처리·정정 | IN_PROGRESS_OTHER_SESSION | #358. 일괄 처리·미처리 표시는 없음 |
| 매출 | 등록, 조회, 미수금 회수, 지출, 포인트, 수업매출 | EXISTING_NEEDS_OPTIMIZATION | Batch B(#365), #356 |
| 주문 | 확인·취소·만료 주문 처리 | EXISTING | `manager/orders` |
| 쿠폰·포인트 | 정의·일괄 지급·회수 | EXISTING | |
| 직원·권한 | 초대·역할·개인 예외 권한 | EXISTING | 직원 변경 감사 화면 없음 |
| 공지·알림 | 공지, 앱 내 알림, 푸시 | EXISTING | push claim 은 #343 |
| 알림톡·구독·카드·계좌이체 | — | POLICY_APPROVAL_REQUIRED | OFF 유지, 이번 범위 제외 |
| 진도 | 기술 트리·기록 | EXISTING | |
| 통계 | 홈 오늘 수업·매출 요약, 수업매출 | PARTIAL | 회원·출석 통계 없음 |
| 내보내기 | 회원·매출·정산 CSV | EXISTING_NEEDS_OPTIMIZATION | #365 |
| 내보내기 | 예약·출석·수강권·이력 장부 | MISSING | |
| 관리자 배치 로그 | 조회 | EXISTING | `manager/admin-assignments` |

## 2. 업무 흐름 공백 (OPS-002, 코드 기준 — 현장 관찰 아님)

| 단계 | 지금 가능한 것 | 막히거나 중복되는 지점 |
|---|---|---|
| 1 센터 등록 | `mypage/register-center` | — |
| 2 기존 회원 등록 | 앱 가입자를 전체 번호로 한 명씩 검색·등록 | 미가입자 등록 불가, 일괄 등록 없음 |
| 3 기존 수강권 이전 | 한 명씩 지급 | 결제가 생겨 매출이 부풀고, 잔여 횟수를 원하는 값으로 못 맞춤 |
| 4 시간표 | 반복 생성·복사 | — |
| 5 직원 권한 | 역할 + 개인 예외 | — |
| 6 예약 접수 | 회원 직접 예약, 관리자 대리 예약 | 미가입 회원 대리 예약 불가 |
| 7 출석 | 수업별 건별 처리 | 미처리 수업을 찾는 화면 없음 |
| 8 수강권 관리 | 지급·연장 | 조정·정지·회수 없음, 만료·잔여 부족 목록 없음 |
| 9 매출 | 기간 조회·미수금 | 상품별 합계 없음, 오입력 정정 화면 없음 |
| 10 월말 장부 | 회원·매출 CSV | 예약·출석·수강권 장부 없음 |
