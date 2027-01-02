-- 휴면 전에 이미 만료된 수강권이 휴면 복귀로 되살아나는 문제
-- 실행 전 확인(읽기 전용) · 2027-01-02 파일럿 QA Phase 3 · **승인 전 운영 적용 금지**
-- 함수 본문만 교체(시그니처·GRANT 유지). 이미 늘어난 만료일은 바꾸지 않는다.
-- 기대 md5: e8316c763be6a5572a08a33248fffa4b
select md5(prosrc) from pg_proc where proname='set_center_member_status' and pronamespace='public'::regnamespace;
-- 기대 md5: 2955faacaa82be3e09f55e33f075f7f8
select md5(prosrc) from pg_proc where proname='extend_passes_after_dormant' and pronamespace='public'::regnamespace;
-- 참고(건수만): 지금 휴면 중이고, 휴면 시작 때 이미 만료된 수강권(적용 전 복귀하면 되살아나는 대상)
select count(*) from public.center_members cm join public.memberships m on m.profile_id=cm.profile_id and m.center_id=cm.center_id
 where cm.status='dormant' and cm.dormant_since is not null and m.status='active' and m.expires_at < (cm.dormant_since at time zone 'Asia/Seoul')::date;
