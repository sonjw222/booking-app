-- 보강 예약(manager_book_member)에 권한 키·센터 회원 확인이 없음
-- 실행 전 확인(읽기 전용) · 2027-01-02 파일럿 QA · **승인 전 운영 적용 금지**
-- 기대 md5: manager_book_member=e134daf22df4d004918b4f725ccbbfb8
select proname, md5(prosrc) from pg_proc where pronamespace='public'::regnamespace and proname in ('manager_book_member') order by 1;
-- 적용 후 '회원 추가(보강 예약)'를 못 쓰게 되는 스태프 수(오너 제외, schedule.makeup 미보유)를 확인해 필요하면 역할에 권한을 부여한다.
select count(*) from public.manager_centers mc join public.center_roles r on r.id=mc.role_id where mc.status='active' and not r.is_owner and not exists (select 1 from public.role_permissions p where p.role_id=r.id and p.permission_key='schedule.makeup');
