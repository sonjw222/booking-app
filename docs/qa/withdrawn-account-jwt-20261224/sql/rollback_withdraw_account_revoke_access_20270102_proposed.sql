-- [DRAFT · 미적용] SQL-3 ROLLBACK. 함수만 제거한다(이미 suspended 로 바뀐 권한행·해제된 플래그는 되돌리지 않는다 — 탈퇴자의 권한이므로 되살리지 않는 것이 맞다).
-- 주의: Edge Function 이 이 함수를 호출하도록 배포돼 있으면, 먼저 함수를 이전 버전으로 되돌려야 한다(함수가 없으면 Edge 코드는 "함수 없음" 오류를 받아 기존 동작으로 계속한다 — 코드의 42883/PGRST202 처리).
begin;
drop function if exists public.withdraw_account_revoke_access(uuid);
do $v$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'withdraw_account_revoke_access') then
    raise exception '롤백 검증 실패: 함수가 남아 있음'; end if;
end $v$;
commit;
