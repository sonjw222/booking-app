-- [롤백] F3 적용 전(2026-12-22 감사 시점 운영) 권한으로 복원: anon·authenticated 테이블 단위 SELECT. 데이터·정책은 건드리지 않는다.
begin;
grant select on public.center_subscriptions to anon, authenticated;
commit;
