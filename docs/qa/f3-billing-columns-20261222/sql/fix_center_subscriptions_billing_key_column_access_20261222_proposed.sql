-- ✅ 운영 적용 완료(2026-12-23, 사용자 승인 후 ChatGPT 실행) — **재실행 금지**. 순서 3/6, Precheck 5/5·Verify 7/7 통과, Supabase migration 이력 생성(20261223072018). 롤백: 같은 폴더의 `.rollback.sql`(조건은 이 폴더 REPORT.md·docs/qa/applied-sql-20261223/APPLIED.md 참고). 아래는 적용 당시 원문(감사 이력 보존).
-- ============================================================
-- [초안·미적용·승인 필요] center_subscriptions 청구키 컬럼(billing_key·billing_customer_key)을 로그인 사용자(PostgREST)에게서 숨김 (F3, 2026-12-22, P2)
--
-- 문제: authenticated·anon 에 테이블 전체 SELECT 권한이 있어, "센터 구독 조회" RLS 정책(활성 매니저·플랫폼 관리자)을 통과한 사용자는 REST 로 billing_key·billing_customer_key 까지 읽을 수 있다
--       (앱 화면 코드는 해당 컬럼을 선택하지 않지만 서버 권한은 열려 있음). 토스 정기결제 청구키는 서버(service_role)의 청구·갱신 처리에만 필요하다.
-- 변경: anon·authenticated 의 테이블 단위 SELECT 를 회수하고, 청구키 2개를 제외한 15개 컬럼에만 authenticated 에 컬럼 단위 SELECT 를 부여. anon 은 SELECT 없음(RLS 정책도 없었음).
--       service_role 권한·RLS 정책·INSERT/UPDATE 권한·SECURITY DEFINER 함수·트리거(plan_id/center_id 만 읽는 enforce_*_limit)·청구 내역 정책은 그대로.
-- 영향: 화면은 명시 컬럼만 조회하므로 변화 없음(소스 계약 테스트로 고정). select * / select=* 형태의 직접 조회는 이제 42501 — 앱에 없음. 이후 컬럼을 추가하면 컬럼 단위 GRANT 도 함께 추가해야 한다.
-- 카드 마스킹 정보(card_last4·card_company)는 이 SQL 에서 계속 매니저에게 조회 허용(UI 계약: 오너 화면 표시·운영자 현황). 오너 전용으로 좁히려면 별도 설계(보고서 §5).
-- 운영 적용 전: 이 파일·precheck/verify/rollback 을 ChatGPT 에 전달 → 최종 승인 후 ChatGPT 가 실행. 이 세션에서는 운영에 실행하지 않았다.
-- ============================================================
begin;

do $$
declare v_cols text;
begin
    if to_regclass('public.center_subscriptions') is null then raise exception 'center_subscriptions 없음 — 중단'; end if;
    select string_agg(column_name, ',' order by ordinal_position) into v_cols from information_schema.columns where table_schema='public' and table_name='center_subscriptions';
    -- 안전장치: 컬럼 구성이 감사 시점과 다르면(새 컬럼이 추가됐다면 GRANT 목록에서 빠지므로) 중단
    if v_cols <> 'id,center_id,plan_id,status,billing_key,billing_customer_key,card_last4,card_company,next_billing_date,created_at,updated_at,alimtalk_addon,alimtalk_addon_unit_price,alimtalk_addon_price,billing_review_override,billing_locked_until,retry_count' then
        raise exception 'center_subscriptions 컬럼 구성이 감사 시점과 다름 — 중단: %', v_cols;
    end if;
    if not has_table_privilege('authenticated', 'public.center_subscriptions', 'SELECT') then raise exception '이미 테이블 단위 SELECT 가 회수된 상태 — 중단(재적용 금지)'; end if;
    if not has_table_privilege('service_role', 'public.center_subscriptions', 'SELECT') then raise exception 'service_role SELECT 없음 — 중단(청구 서버가 읽지 못함)'; end if;
end $$;

revoke select on public.center_subscriptions from anon, authenticated;
grant select (id, center_id, plan_id, status, card_last4, card_company, next_billing_date, created_at, updated_at,
              alimtalk_addon, alimtalk_addon_unit_price, alimtalk_addon_price, billing_review_override, billing_locked_until, retry_count)
    on public.center_subscriptions to authenticated;

commit;
