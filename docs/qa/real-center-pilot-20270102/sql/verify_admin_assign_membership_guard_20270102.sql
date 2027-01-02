-- 직접배치(admin_assign_reservation)가 수강권의 센터·환불 상태를 함수에서 확인하지 않음
-- 실행 후 확인(읽기 전용) — 기대: t, t
select prosrc like '%수업과 수강권의 센터가 일치하지 않아요%' as center_check, prosrc like '%환불·양도된 수강권%' as status_check from pg_proc where proname='admin_assign_reservation' and pronamespace='public'::regnamespace;
