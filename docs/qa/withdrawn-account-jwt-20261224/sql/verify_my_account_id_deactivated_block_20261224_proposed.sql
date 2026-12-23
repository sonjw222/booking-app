-- [읽기 전용] 적용 후 확인 — 모든 행 ok=true 여야 정상. (조회만)
select 'deactivated_at 차단이 본문에 존재' as check_name,
       exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='my_account_id' and p.prosrc ilike '%deactivated_at%') as ok
union all select 'SECURITY DEFINER 유지', (select p.prosecdef from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='my_account_id')
union all select 'search_path=public 유지', (select coalesce(p.proconfig::text,'') like '%search_path=public%' from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='my_account_id')
union all select 'authenticated 실행 권한 유지', has_function_privilege('authenticated','public.my_account_id()','execute')
union all select '반환형 uuid·인자 0개 유지', exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='my_account_id' and p.pronargs=0 and p.prorettype='uuid'::regtype);
-- 동작 확인(운영 데이터 변경 없이, 읽기 전용 수동 점검 방법):
--  1) 평소 로그인 중인 일반 계정으로 앱의 마이페이지·예약 목록이 정상 로드되는지(서비스 영향 없음).
--  2) 탈퇴 계정은 로그인 자체가 불가하므로 운영에서 직접 재현하지 않는다(격리 DB 테스트 tests/sql/withdrawn-account-jwt.test.mjs 로 검증).
