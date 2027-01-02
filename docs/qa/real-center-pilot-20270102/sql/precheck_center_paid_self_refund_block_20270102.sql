-- 직접결제 수강권의 회원 셀프 환불 차단(RPC 직접 호출 포함)
-- 실행 전 확인(읽기 전용) · 2027-01-02 파일럿 QA Phase 2 · **승인 전 운영 적용 금지**
-- 함수 본문만 교체(시그니처·GRANT 유지). 테이블·데이터 변경 없음. 과거 환불 이력은 바꾸지 않는다.
-- 기대 md5: _refund_membership_core=a43a5c55167250396c4479fb185b200b
select md5(prosrc) from pg_proc where proname='_refund_membership_core' and pronamespace='public'::regnamespace;
-- 참고(건수만): 이미 '앱 셀프 환불'로 기록된 센터 결제 환불 — 실제 반환 여부를 센터와 확인할 대상
select count(*), coalesce(sum(-r.total_amount),0) as amount from public.payments r where r.sale_type='refund' and r.memo='앱 셀프 환불'
  and exists (select 1 from public.payments p left join public.orders o on o.id=p.order_id where p.membership_id=r.membership_id and p.sale_type is distinct from 'refund' and p.total_amount>0 and p.payment_provider is null and p.pg_transaction_id is null and o.payment_provider is null);
