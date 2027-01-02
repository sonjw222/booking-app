# 잘못 기록한 센터 환불의 보정 (승인 후 운영자가 건별로)

"환불 기록"에는 앱에서 되돌리는 기능이 없다. rollback SQL 은 기능만 없애며 데이터는 바꾸지 않는다.

1. 읽기: `membership_refund_records` 에서 해당 건의 `status_before`, `remaining_before`, 수단별 금액, `benefits_restored` 를 확인하고 센터와 실제 돈의 이동을 대조한다.
2. 돈이 실제로 나가지 않았다면: 매출 화면에서 지우지 말고, 같은 수단·같은 금액의 **양수 정정 매출**을 사유와 함께 등록할지 센터와 정한다(회계 정책 승인 필요).
3. 수강권 복원: `memberships` 의 status/remaining_count 를 `status_before`/`remaining_before` 로 되돌린다. 그 사이 다른 지급·예약이 있었는지 먼저 확인한다.
4. `benefits_restored = true` 면 쿠폰·포인트가 이미 돌아갔으므로 사용 여부를 확인한 뒤 별도로 회수한다.
5. 감사 기록 행은 지우지 않는다. `membership_id` 가 unique 라 같은 수강권을 다시 기록하려면 별도 검토가 필요하다.

각 단계의 실행 SQL 은 해당 건의 id 가 정해진 뒤 작성해 승인받는다. 여기에는 일괄 UPDATE 를 두지 않는다.
