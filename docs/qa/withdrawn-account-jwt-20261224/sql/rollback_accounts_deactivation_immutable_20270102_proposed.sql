-- [DRAFT · 미적용] SQL-2 ROLLBACK. 적용 후 일반 계정의 프로필/마이페이지 수정이 막히는 등 회귀가 확인될 때만 실행.
-- 데이터 변경 없음(트리거·함수만 제거). 없으면 중단하지 않고 NOTICE 만 낸다(재실행 안전).
begin;
drop trigger if exists trg_accounts_deactivation_immutable on public.accounts;
drop function if exists public.enforce_accounts_deactivation_immutable();
do $v$ begin
  if exists (select 1 from pg_trigger t where t.tgrelid = 'public.accounts'::regclass and t.tgname = 'trg_accounts_deactivation_immutable')
     or exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'enforce_accounts_deactivation_immutable') then
    raise exception '롤백 검증 실패: 트리거/함수가 남아 있음'; end if;
end $v$;
commit;
-- 주의: 롤백하면 탈퇴 JWT 우회(deactivated_at 되돌리기)가 다시 열린다. 롤백 후에는 SQL-1(my_account_id) 의 효과도 우회 가능 상태가 된다.
