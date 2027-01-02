-- 미차감 예약 취소 시 횟수 증가 + 스태프 취소 시 대기자 미승격
-- 실행 전 확인(읽기 전용) · 2027-01-02 파일럿 QA · **승인 전 운영 적용 금지**
-- 기대 md5: manager_set_attendance=1a4db4d7e38167749eecdd018bdae937, cancel_reservation=7f92d21c98f7cbf0927311f240b5d63d
select proname, md5(prosrc) from pg_proc where pronamespace='public'::regnamespace and proname in ('manager_set_attendance','cancel_reservation') order by 1;
-- 영향 범위(건수만): 차감 안 한 관리자 예약이 취소된 수(과거에 횟수가 늘었을 수 있는 후보)
select count(*) from public.reservations where status='cancelled' and membership_id is not null and not membership_consumed and reservation_source='ADMIN';
-- 확정인데 consumed=false 인 일반 예약(있으면 적용 후 취소 시 복구가 안 되므로 0 이어야 함)
select count(*) from public.reservations where status in ('confirmed','attended','no_show') and membership_id is not null and not membership_consumed and reservation_type <> 'ADMIN_FREE';
