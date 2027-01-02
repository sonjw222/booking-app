-- 실행 전 확인(읽기 전용)
-- 1) 기대: null, null, null, 0
select to_regclass('public.membership_refund_records') as table_must_be_null,
       to_regprocedure('public.center_refund_membership(uuid,integer,integer,integer,integer,text,uuid,boolean)') as function_must_be_null,
       to_regprocedure('public.center_refund_preview(uuid)') as preview_must_be_null,
       (select count(*) from public.permissions where key = 'pass.refund.record') as permission_must_be_0;
-- 2) 기대: 5행
select proname from pg_proc where pronamespace='public'::regnamespace and proname in ('_refund_block_reason','_restore_order_points','has_permission','is_platform_admin','my_account_id');
-- 3) 기대: payments 컬럼 7행
select column_name from information_schema.columns where table_schema='public' and table_name='payments'
   and column_name in ('direct_amount','point_amount','unpaid_amount','order_id','payment_provider','pg_transaction_id','revenue_category');
-- 4) 참고(건수만): 이미 환불된 수강권에 남은 예정 예약·대기. 0 이 아니면 적용 후에도 남는다(트리거는 새 예약만 막는다).
select count(*) from public.reservations r join public.memberships m on m.id = r.membership_id join public.classes c on c.id = r.class_id
 where m.status = 'refunded' and r.status in ('confirmed','waitlisted') and c.end_time > now();
