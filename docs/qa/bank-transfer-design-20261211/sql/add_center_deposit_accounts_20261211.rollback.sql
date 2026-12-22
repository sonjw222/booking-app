-- ============================================================
-- [롤백] SQL 1 되돌리기 (rev2) — ⚠ 무손실 작업이 아니다: center_deposit_accounts 테이블을 삭제하므로 저장된 모든 센터 입금계좌(은행·계좌번호·예금주)가 영구 삭제된다.
--
-- 안전 장치(하나라도 걸리면 예외로 중단되고 아무것도 바뀌지 않는다):
--  1) SQL 2 가 적용돼 있으면 중단 — 계좌이체 주문 접수 트리거(orders_bank_transfer_prepare)가 이 테이블을 읽는다. 테이블만 지우면 bank_transfer 주문 접수가 전부 오류가 난다.
--     SQL 2 를 먼저 롤백한다. 단, SQL 2 롤백 후에도 orders 의 deposit_* 스냅샷 컬럼은 이 테이블과 FK 가 없어 남는다(분쟁 증거). SQL 2 롤백 파일의 데이터 보존 안내를 따를 것.
--  2) 테이블에 행이 있으면 중단 — 삭제될 계좌 데이터가 있다는 뜻. 계좌를 센터별로 다시 입력할 수 있음을 확인하고, 의도한 삭제일 때만 아래 한 줄의 주석을 풀어 같은 실행 안에 포함한다.
-- 계좌번호는 이 파일에서 조회·출력하지 않는다(필요하면 Supabase 대시보드에서 센터 담당자 확인 후 별도 보관).
-- ============================================================
begin;

-- 데이터 삭제를 이해하고 승인한 경우에만 아래 줄의 주석(--)을 제거한다:
-- select set_config('app.confirm_deposit_account_data_loss', 'yes', true);

do $$
declare v_rows bigint := 0;
begin
    if to_regprocedure('public.orders_bank_transfer_prepare()') is not null or to_regprocedure('public.set_order_depositor_name(uuid,text)') is not null then
        raise exception 'SQL 2 가 적용돼 있어요 — SQL 2 를 먼저 롤백한 뒤 실행해 주세요(중단)'; end if;
    if to_regclass('public.center_deposit_accounts') is not null then
        execute 'select count(*) from public.center_deposit_accounts' into v_rows;
        if v_rows > 0 and coalesce(current_setting('app.confirm_deposit_account_data_loss', true), '') <> 'yes' then
            raise exception '입금계좌 % 행이 삭제돼요(복구 불가). 의도한 삭제면 위의 set_config 줄 주석을 풀고 다시 실행해 주세요(중단)', v_rows; end if;
    end if;
end $$;

drop function if exists public.center_accepts_bank_transfer(uuid);
drop function if exists public.upsert_center_deposit_account(uuid, text, text, text, boolean);
drop table if exists public.center_deposit_accounts;
commit;
