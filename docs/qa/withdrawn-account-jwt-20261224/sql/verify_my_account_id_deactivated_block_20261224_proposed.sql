-- [DRAFT · 미적용 · 별도 승인 전 운영 실행 금지]
-- 변경 대상: public.my_account_id() 한 함수(시그니처·반환형 불변). 데이터 변경 없음.
-- 같은 트랜잭션에서 (1) 드리프트 가드 (2) 적용 (3) 사후 검증을 수행한다. 어느 단계든 예외가 나면 트랜잭션 전체가 롤백되어 운영은 원래 상태로 남는다.
-- VERIFY (읽기 전용, 적용 후). 모든 행 ok = true 여야 한다. (동작 스모크는 fix 파일의 같은 트랜잭션 검증이 이미 수행)
select '새 본문 해시 = 기대' as check_name, (select md5(replace(p.prosrc, E'\r', '')) = '6ad0a62e4b875f02fc1ac6398da0f136' from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'my_account_id' and p.pronargs = 0) as ok
union all select 'SECURITY DEFINER + search_path=public + 소유자 postgres + 반환형 uuid 유지',
       (select p.prosecdef and coalesce(p.proconfig::text,'') like '%search_path=public%' and pg_get_userbyid(p.proowner)='postgres' and p.prorettype='uuid'::regtype from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'my_account_id' and p.pronargs = 0)
union all select 'ACL 유지(PUBLIC/anon/authenticated/postgres 실행)', (select (select array_agg(x::text order by x::text) from unnest(p.proacl) x) = array['=X/postgres','anon=X/postgres','authenticated=X/postgres','postgres=X/postgres'] from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'my_account_id' and p.pronargs = 0)
union all select '인자 0개', (select p.pronargs = 0 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'my_account_id' and p.pronargs = 0);
-- 수동 점검: 일반 계정으로 로그인해 마이페이지·예약 목록·센터 관리자 화면이 정상 로드되는지 확인.
-- 성능(선택, 읽기 전용): explain (analyze) select public.my_account_id() from generate_series(1, 2000);  -- 적용 전후 실행 시간 비교
