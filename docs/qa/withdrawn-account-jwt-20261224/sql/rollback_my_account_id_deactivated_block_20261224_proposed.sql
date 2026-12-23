-- [롤백 · 미적용] my_account_id() 를 2026-12-24 읽기 전용 조회로 확인한 운영 원본 본문으로 되돌린다.
-- 조건: 적용 후 일반 로그인·예약·마이페이지 등에서 my_account_id 관련 오류/성능 저하가 확인될 때. 데이터 변경 없음.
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
  select coalesce(
    (select coalesce(merged_into, id) from accounts where auth_id = auth.uid()),
    (select account_id from account_auth_identities where auth_id = auth.uid())
  );
$function$;
commit;
