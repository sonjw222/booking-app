-- 미차감 예약 취소 시 횟수 증가 + 스태프 취소 시 대기자 미승격
-- 실행 후 확인(읽기 전용) · 2027-01-02 파일럿 QA · **승인 전 운영 적용 금지**
select proname, prosrc like '%membership_consumed then%' as guards_refund, prosrc like '%waitlist_promoted%' as promotes from pg_proc where pronamespace='public'::regnamespace and proname in ('manager_set_attendance','cancel_reservation') order by 1;  -- 둘 다 t, t
select prosrc like '%이미 출결 처리된 예약은 취소할 수 없어요%' as blocks_attended_cancel from pg_proc where proname='cancel_reservation' and pronamespace='public'::regnamespace;  -- t
