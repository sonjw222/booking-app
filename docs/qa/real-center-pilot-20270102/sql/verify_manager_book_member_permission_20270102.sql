-- 보강 예약(manager_book_member)에 권한 키·센터 회원 확인이 없음
-- 실행 후 확인(읽기 전용) · 2027-01-02 파일럿 QA · **승인 전 운영 적용 금지**
select prosrc like '%can_manage_center_reservations%' as has_permission_check, prosrc like '%이 센터의 회원이 아니에요%' as has_member_check from pg_proc where pronamespace='public'::regnamespace and proname='manager_book_member';  -- t, t
select prosrc like '%수업과 수강권의 센터가 일치하지 않아요%' as center_check, prosrc like '%환불·양도된 수강권%' as status_check, prosrc like '%assign_any_status%' as dormant_check from pg_proc where proname='manager_book_member' and pronamespace='public'::regnamespace;  -- t, t, t
