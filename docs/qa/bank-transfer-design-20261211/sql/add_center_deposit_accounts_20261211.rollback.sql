-- [롤백] SQL 1 되돌리기 — 입금계좌 데이터가 삭제된다(주문 스냅샷은 SQL 2 의 orders 컬럼에 따로 보존되므로 영향 없음). SQL 2·3 을 먼저 롤백한 뒤 실행.
begin;
drop function if exists public.center_accepts_bank_transfer(uuid);
drop function if exists public.upsert_center_deposit_account(uuid, text, text, text, boolean);
drop table if exists public.center_deposit_accounts;
commit;
