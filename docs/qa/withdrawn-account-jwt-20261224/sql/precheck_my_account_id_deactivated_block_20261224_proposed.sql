-- [DRAFT · 미적용 · 별도 승인 전 운영 실행 금지]
-- 변경 대상: public.my_account_id() 한 함수(시그니처·반환형 불변). 데이터 변경 없음.
-- 같은 트랜잭션에서 (1) 드리프트 가드 (2) 적용 (3) 사후 검증을 수행한다. 어느 단계든 예외가 나면 트랜잭션 전체가 롤백되어 운영은 원래 상태로 남는다.
-- PRECHECK (읽기 전용). 모든 행 ok = true 여야 적용 진행. detail 은 참고값.
select 'my_account_id 본문 해시 = 기대(드리프트 없음)' as check_name,
       (select md5(p.prosrc) = 'e10c7cecc10035e4308b94f0899bb534' from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'my_account_id' and p.pronargs = 0) as ok, null::text as detail
union all select 'SECURITY DEFINER + search_path=public + 소유자 postgres + 반환형 uuid',
       (select p.prosecdef and coalesce(p.proconfig::text,'') like '%search_path=public%' and pg_get_userbyid(p.proowner)='postgres' and p.prorettype='uuid'::regtype from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'my_account_id' and p.pronargs = 0), null
union all select 'ACL = PUBLIC/anon/authenticated/postgres 실행(적용 후에도 같아야 함)',
       (select (select array_agg(x::text order by x::text) from unnest(p.proacl) x) = array['=X/postgres','anon=X/postgres','authenticated=X/postgres','postgres=X/postgres'] from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'my_account_id' and p.pronargs = 0), (select (select array_agg(x::text order by x::text) from unnest(p.proacl) x)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'my_account_id' and p.pronargs = 0)
union all select 'accounts.deactivated_at 컬럼 존재',
       exists (select 1 from information_schema.columns where table_schema='public' and table_name='accounts' and column_name='deactivated_at'), null
union all select '참고: 탈퇴 계정 수',
       true, (select count(*)::text from public.accounts where deactivated_at is not null)
union all select '참고: 권한 흔적(플랫폼관리자/매니저 플래그/센터 역할)을 가진 탈퇴 계정 수(0 이면 현재 실제 잔여 권한 없음)',
       true, (select count(*)::text from public.accounts a where a.deactivated_at is not null
              and (a.is_platform_admin or a.is_manager or exists (select 1 from public.manager_centers mc where mc.account_id = a.id)));
