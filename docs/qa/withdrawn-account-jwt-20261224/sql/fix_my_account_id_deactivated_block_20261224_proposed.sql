-- [DRAFT · 미적용 · 별도 승인 전 운영 실행 금지]
-- 변경 대상: public.my_account_id() 한 함수(시그니처·반환형 불변). 데이터 변경 없음.
-- 같은 트랜잭션에서 (1) 드리프트 가드 (2) 적용 (3) 사후 검증을 수행한다. 어느 단계든 예외가 나면 트랜잭션 전체가 롤백되어 운영은 원래 상태로 남는다.
-- 실행 위치: Supabase SQL Editor(postgres 역할). 스크립트 전체를 한 번에 실행한다(begin ... commit 포함).
begin;

-- 1) 드리프트 가드: 운영 본문이 2027-01-02 읽기 전용 조회 때와 다르면 (md5(prosrc) = e10c7cecc10035e4308b94f0899bb534) 즉시 중단
do $guard$
declare v record;
begin
  select p.prosrc, p.prosecdef, coalesce(p.proconfig::text,'') cfg, pg_get_userbyid(p.proowner) own, p.prorettype::regtype::text rt, (select array_agg(x::text order by x::text) from unnest(p.proacl) x) acl
    into v from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'my_account_id' and p.pronargs = 0;
  if not found then raise exception '중단: public.my_account_id() 를 찾을 수 없음'; end if;
  if md5(v.prosrc) <> 'e10c7cecc10035e4308b94f0899bb534' then raise exception '중단(드리프트): my_account_id 본문이 기대 해시(e10c7cecc10035e4308b94f0899bb534)와 다름 — 현재 md5=%', md5(v.prosrc); end if;
  if not v.prosecdef or v.cfg not like '%search_path=public%' or v.own <> 'postgres' or v.rt <> 'uuid' then
    raise exception '중단(드리프트): SECURITY DEFINER/search_path/소유자/반환형이 기대와 다름'; end if;
  if v.acl is distinct from array['=X/postgres','anon=X/postgres','authenticated=X/postgres','postgres=X/postgres'] then raise exception '중단(드리프트): ACL 이 기대와 다름 — %', v.acl; end if;
end $guard$;

-- 2) 적용 전 상태 기록(트랜잭션이 끝나면 자동 삭제)
create temp table _mai_before on commit drop as
  select p.proowner, p.prosecdef, p.proconfig::text cfg, p.provolatile, p.prorettype, (select array_agg(x::text order by x::text) from unnest(p.proacl) x) acl from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'my_account_id' and p.pronargs = 0;

-- 3) 적용 (create or replace: 소유자·ACL 유지)
create or replace function public.my_account_id()
returns uuid
language sql
stable
security definer
set search_path to 'public'
as $function$
    -- security definer: 정책 안에서 이 함수를 호출해도 accounts RLS를 다시
    --   타지 않게 함 (그렇지 않으면 accounts 조회 정책 ↔ 이 함수 사이 무한 재귀)
    -- 탈퇴(deactivated_at) 계정으로 해석되면 NULL — 탈퇴 전에 발급된 access token 의 잔여 권한 차단.
    select r.id
    from (
      select coalesce(
        (select coalesce(merged_into, id) from accounts where auth_id = auth.uid()),
        (select account_id from account_auth_identities where auth_id = auth.uid())
      ) as id
    ) r
    where r.id is not null
      and not exists (
        select 1 from accounts d
        where d.deactivated_at is not null
          and (d.id = r.id or d.auth_id = auth.uid())
      );
$function$;

-- 4) 사후 검증(같은 트랜잭션) — 하나라도 어긋나면 예외 → 전체 롤백
do $verify$
declare v record; b record; v_auth uuid; v_acc uuid; v_res uuid;
begin
  select p.prosrc, p.proowner, p.prosecdef, p.proconfig::text cfg, p.provolatile, p.prorettype, (select array_agg(x::text order by x::text) from unnest(p.proacl) x) acl into v from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'my_account_id' and p.pronargs = 0;
  select * into b from _mai_before;
  if md5(replace(v.prosrc, E'\r', '')) <> '6ad0a62e4b875f02fc1ac6398da0f136' then raise exception '검증 실패: 새 본문 해시 불일치(%)', md5(replace(v.prosrc, E'\r', '')); end if;
  if v.proowner is distinct from b.proowner or v.prosecdef is distinct from b.prosecdef or v.cfg is distinct from b.cfg
     or v.provolatile is distinct from b.provolatile or v.prorettype is distinct from b.prorettype or v.acl is distinct from b.acl then
    raise exception '검증 실패: 소유자/SECURITY DEFINER/search_path/변동성/반환형/ACL 이 적용 전과 다름'; end if;
  -- 동작 스모크(트랜잭션 로컬 claim, 행 내용은 출력하지 않는다)
  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  if public.my_account_id() is not null then raise exception '검증 실패: 존재하지 않는 auth uid 가 계정으로 해석됨'; end if;
  select a.auth_id, a.id into v_auth, v_acc from public.accounts a
   where a.deactivated_at is null and a.merged_into is null and a.auth_id is not null limit 1;
  if v_auth is not null then
    perform set_config('request.jwt.claim.sub', v_auth::text, true);
    v_res := public.my_account_id();
    if v_res is distinct from v_acc then raise exception '검증 실패: 정상 계정이 자기 계정으로 해석되지 않음'; end if;
  end if;
  v_auth := null;
  select a.auth_id into v_auth from public.accounts a where a.deactivated_at is not null and a.auth_id is not null limit 1;
  if v_auth is not null then
    perform set_config('request.jwt.claim.sub', v_auth::text, true);
    if public.my_account_id() is not null then raise exception '검증 실패: 탈퇴 계정이 여전히 계정으로 해석됨'; end if;
  end if;
  perform set_config('request.jwt.claim.sub', '', true);
end $verify$;

commit;
