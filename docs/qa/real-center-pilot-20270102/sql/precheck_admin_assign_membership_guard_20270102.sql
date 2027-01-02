-- 직접배치(admin_assign_reservation)가 수강권의 센터·환불 상태를 함수에서 확인하지 않음
-- 실행 전 확인(읽기 전용)
-- 기대 md5: admin_assign_reservation=e2d02903841285e022debc60a87ea002  (다르면 적용하지 말 것)
select md5(prosrc) from pg_proc where proname='admin_assign_reservation' and pronamespace='public'::regnamespace;
-- 영향 범위(건수만): 다른 센터 수강권 또는 환불·양도 수강권에 연결된 예약
select count(*) filter (where m.center_id <> c.center_id) as cross_center, count(*) filter (where m.status in ('refunded','transferred') and r.status in ('confirmed','waitlisted')) as refunded_active
  from public.reservations r join public.classes c on c.id=r.class_id join public.memberships m on m.id=r.membership_id;
