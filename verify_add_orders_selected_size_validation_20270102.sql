-- VERIFY (읽기 전용) — 적용 후
begin read only;
select count(*) as trg_count, bool_or(tgenabled = 'O') as enabled from pg_trigger where tgname='orders_validate_selected_size' and tgrelid='public.orders'::regclass and not tgisinternal;   -- 1 / t
select p.prosecdef as security_definer, p.proconfig as config from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='orders_validate_selected_size';   -- t / {search_path=public, pg_temp}
select has_function_privilege('anon','public.orders_validate_selected_size()','execute') as anon_exec, has_function_privilege('authenticated','public.orders_validate_selected_size()','execute') as auth_exec;   -- f / f
select tgname from pg_trigger where tgrelid='public.orders'::regclass and not tgisinternal order by tgname;   -- preflight P3 + orders_validate_selected_size
-- 기능 확인(쓰기 없음 — 실제 INSERT 시험은 격리 DB 에서만 했다): 앱에서 사이즈 상품 주문 1건이 정상 생성되는지 관찰.
rollback;
