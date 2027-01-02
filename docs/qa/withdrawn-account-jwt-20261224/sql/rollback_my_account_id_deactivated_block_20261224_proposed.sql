-- [DRAFT · 미적용 · 별도 승인 전 운영 실행 금지]
-- 변경 대상: public.my_account_id() 한 함수(시그니처·반환형 불변). 데이터 변경 없음.
-- 같은 트랜잭션에서 (1) 드리프트 가드 (2) 적용 (3) 사후 검증을 수행한다. 어느 단계든 예외가 나면 트랜잭션 전체가 롤백되어 운영은 원래 상태로 남는다.
-- ROLLBACK: 적용 후 일반 로그인·예약·마이페이지에서 my_account_id 관련 오류/성능 저하가 확인될 때만 실행.
-- 운영 원본(md5 e10c7cecc10035e4308b94f0899bb534) 본문을 글자 그대로 복원한다. 새 본문(6ad0a62e4b875f02fc1ac6398da0f136)이 아니면(이미 롤백됐거나 다른 변경이 있으면) 중단.
begin;
do $rb$
declare
  v record;
  -- 운영 원본 본문. 운영 본문은 CRLF 줄바꿈이라, 붙여넣기에서 줄바꿈이 바뀌어도 되도록 CR 을 지운 뒤 CRLF 로 복원한다.
  v_body text := replace(replace($b$
    -- security definer: 정책 안에서 이 함수를 호출해도 accounts RLS를 다시
    --   타지 않게 함 (그렇지 않으면 accounts 조회 정책 ↔ 이 함수 사이 무한 재귀)
    select coalesce(
        (select coalesce(merged_into, id) from accounts where auth_id = auth.uid()),
        (select account_id from account_auth_identities where auth_id = auth.uid())
    );
$b$, E'\r', ''), E'\n', E'\r\n');
begin
  select p.prosrc into v from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'my_account_id' and p.pronargs = 0;
  if not found then raise exception '중단: public.my_account_id() 를 찾을 수 없음'; end if;
  if md5(replace(v.prosrc, E'\r', '')) <> '6ad0a62e4b875f02fc1ac6398da0f136' then
    raise exception '중단: 현재 본문이 새 본문(6ad0a62e4b875f02fc1ac6398da0f136)이 아님(md5=%) — 롤백 대상 아님', md5(replace(v.prosrc, E'\r', '')); end if;

  execute 'create or replace function public.my_account_id() returns uuid language sql stable security definer set search_path to ''public'' as $f$' || v_body || '$f$';

  select p.prosrc, (select array_agg(x::text order by x::text) from unnest(p.proacl) x) acl into v from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'my_account_id' and p.pronargs = 0;
  if md5(v.prosrc) <> 'e10c7cecc10035e4308b94f0899bb534' then raise exception '검증 실패: 원본 해시 불일치(%)', md5(v.prosrc); end if;
  if v.acl is distinct from array['=X/postgres','anon=X/postgres','authenticated=X/postgres','postgres=X/postgres'] then raise exception '검증 실패: ACL 변경됨'; end if;
end $rb$;
commit;
