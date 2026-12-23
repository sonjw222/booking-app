-- [DRAFT · 미적용 · 별도 승인 전 운영 실행 금지] 탈퇴(deactivated) 계정의 기존 JWT 잔여 권한 차단
-- 변경 대상: public.my_account_id() 한 함수. has_permission / is_platform_admin / _is_owner_of_center 와
--           이를 쓰는 RLS 정책(my_account_id 직접 36 + 헬퍼 경유 106)·SECURITY DEFINER RPC 94개가 모두 이 함수를 통과하므로 한 곳에서 차단된다.
-- 동작: 로그인 계정(auth.uid)이 탈퇴 처리된 계정(deactivated_at is not null)이거나, 병합 대상(merged_into)/연결 ID 로 해석된 계정이 탈퇴 계정이면 NULL 을 반환한다.
-- 유지: SECURITY DEFINER, search_path = public, 기존 GRANT(create or replace 는 권한·소유자를 유지). 시그니처·반환형 불변.
-- 데이터 변경 없음(함수 본문 교체만). 롤백: rollback_my_account_id_deactivated_block_20261224_proposed.sql
begin;

create or replace function public.my_account_id()
returns uuid
language sql
stable
security definer
set search_path to 'public'
as $function$
  -- security definer: 정책 안에서 이 함수를 호출해도 accounts RLS를 다시
  -- 타지 않게 함 (그렇지 않으면 accounts 조회 정책 ↔ 이 함수 사이 무한 재귀)
  -- 2026-12-24: 탈퇴(deactivated_at) 계정으로 해석되면 NULL — 탈퇴 전에 발급된 access token 의 잔여 권한 차단.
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

commit;
