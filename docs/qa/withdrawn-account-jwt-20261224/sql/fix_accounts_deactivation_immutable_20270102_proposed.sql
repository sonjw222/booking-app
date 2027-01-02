-- [DRAFT · 미적용 · 별도 승인 전 운영 실행 금지]
-- SQL-2: 탈퇴(deactivated_at) 계정을 사용자 JWT 로 되살리거나 수정하지 못하게 막는 트리거. 데이터 변경 없음.
-- 왜 필요한가: #323 의 my_account_id() 차단만으로는 우회된다 — 정책 "본인 계정 수정"(auth_id = auth.uid())에
--   deactivated_at 보호가 없어서, 탈퇴 후에도 유효한 JWT 로 `update accounts set deactivated_at = null` 을 하면 차단이 풀린다(S2 baseline 실제 RLS 로 재현).
-- 대상: 신규 함수 public.enforce_accounts_deactivation_immutable() + 트리거 trg_accounts_deactivation_immutable(accounts BEFORE UPDATE).
--   서비스 롤·SQL Editor(postgres)는 auth.uid() 가 NULL 이라 영향 없음 → delete-account Edge Function 의 탈퇴 처리(service role)는 그대로 동작.
-- 실행 위치: Supabase SQL Editor(postgres). 전체를 한 번에(begin ... commit). 어느 단계든 예외 → 전체 롤백.
begin;

-- 1) 드리프트 가드: 같은 이름의 객체가 이미 있으면 중단(덮어쓰지 않는다)
do $guard$
begin
  if exists (select 1 from pg_trigger t where t.tgrelid = 'public.accounts'::regclass and t.tgname = 'trg_accounts_deactivation_immutable') then
    raise exception '중단: trg_accounts_deactivation_immutable 이 이미 있음'; end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'enforce_accounts_deactivation_immutable') then
    raise exception '중단: enforce_accounts_deactivation_immutable 이 이미 있음'; end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'deactivated_at') then
    raise exception '중단: accounts.deactivated_at 없음'; end if;
end $guard$;

-- 2) 적용
create function public.enforce_accounts_deactivation_immutable()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  -- 사용자 JWT 경로(auth.uid() 가 있음)만 막는다. 서비스 롤·SQL Editor 는 auth.uid() 가 NULL.
  if auth.uid() is not null then
    if old.deactivated_at is not null then
      raise exception '탈퇴한 계정은 수정할 수 없어요' using errcode = '42501';
    end if;
    if new.deactivated_at is distinct from old.deactivated_at then
      raise exception '이 값은 서버만 변경할 수 있어요' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$function$;

revoke all on function public.enforce_accounts_deactivation_immutable() from public, anon, authenticated;

create trigger trg_accounts_deactivation_immutable
  before update on public.accounts
  for each row execute function public.enforce_accounts_deactivation_immutable();

-- 3) 같은 트랜잭션 사후 검증
do $verify$
declare v record;
begin
  select p.prosecdef, coalesce(p.proconfig::text, '') cfg, pg_get_userbyid(p.proowner) own into v
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'enforce_accounts_deactivation_immutable';
  if not found or not v.prosecdef or v.cfg not like '%search_path=public%' or v.own <> 'postgres' then
    raise exception '검증 실패: 함수 속성(SECURITY DEFINER/search_path/소유자)'; end if;
  if not exists (select 1 from pg_trigger t where t.tgrelid = 'public.accounts'::regclass and t.tgname = 'trg_accounts_deactivation_immutable' and t.tgenabled = 'O') then
    raise exception '검증 실패: 트리거가 없거나 비활성'; end if;
  if has_function_privilege('authenticated', 'public.enforce_accounts_deactivation_immutable()', 'execute')
     or has_function_privilege('anon', 'public.enforce_accounts_deactivation_immutable()', 'execute') then
    raise exception '검증 실패: anon/authenticated 가 트리거 함수를 직접 실행할 수 있음'; end if;
end $verify$;

commit;
