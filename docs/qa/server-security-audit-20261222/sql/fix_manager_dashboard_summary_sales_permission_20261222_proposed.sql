-- ✅ 운영 적용 완료(2026-12-23, 사용자 승인 후 ChatGPT 실행) — **재실행 금지**. 순서 1/6, Precheck 4/4·Verify 9/9 통과, Supabase migration 이력 생성(20261223071529). 롤백: 같은 폴더의 `.rollback.sql`(조건은 이 폴더 REPORT.md·docs/qa/applied-sql-20261223/APPLIED.md 참고). 아래는 적용 당시 원문(감사 이력 보존).
-- ============================================================
-- [초안·미적용·승인 필요] manager_dashboard_summary — 매출 통계 RPC 에 pass.sales.view 권한 검사 추가 + search_path 고정 (서버 보안 감사 2026-12-22, P2)
--
-- 문제: 운영 정의는 호출자가 센터의 "활성 매니저"이기만 하면(my_managed_center_ids) 그 센터의 매출·미수금·결제수단별 합계를 돌려준다.
--   화면(app/manager/page.tsx)은 pass.sales.view 가 있을 때만 카드를 보여주지만 서버는 막지 않는다 → 매출 조회 권한이 없는 스태프도 RPC 를 직접 호출하면 합계를 볼 수 있다(payments 직접 SELECT 는 pass.sales.view 가 필요한 것과 불일치).
-- 변경: 권한 검사를 has_permission(p_center_id,'pass.sales.view') OR is_platform_admin() 으로 교체, SET search_path = public, pg_temp 추가. 본문(집계 로직)은 운영 정의와 동일.
-- 영향: 오너·pass.sales.view 보유 스태프·플랫폼 운영자는 동일 동작. 권한 없는 스태프는 같은 오류 문구로 거부(화면은 이미 카드를 숨김 — 보이는 변화 없음). 시그니처·반환형 불변(create or replace). GRANT: anon 실행 권한만 회수(authenticated·service_role 유지).
-- 운영 적용 전: 이 파일 전체와 precheck/verify/rollback 을 ChatGPT 에 전달 → 최종 승인 후 ChatGPT 가 실행. 이 저장소·세션에서는 운영에 실행하지 않는다.
-- ============================================================
begin;
do $$ begin
    if to_regprocedure('public.manager_dashboard_summary(uuid, date, date)') is null then raise exception 'manager_dashboard_summary 없음 — 중단'; end if;
    if to_regprocedure('public.has_permission(uuid, text)') is null then raise exception 'has_permission 없음 — 중단'; end if;
    if to_regprocedure('public.is_platform_admin()') is null then raise exception 'is_platform_admin 없음 — 중단'; end if;
    -- 안전장치: 현재 운영 정의가 감사 시점(2026-12-22) 스냅샷과 같을 때만 교체한다. 다르면(그 사이 누가 바꿨다면) 아무것도 바꾸지 않고 중단.
    if md5(pg_get_functiondef(to_regprocedure('public.manager_dashboard_summary(uuid, date, date)'))) <> '89c3e0fc4736a0be8b3c17c961f38318' then
        raise exception 'manager_dashboard_summary 정의가 감사 시점과 다름 — 중단(재감사 필요)';
    end if;
end $$;

CREATE OR REPLACE FUNCTION public.manager_dashboard_summary(p_center_id uuid, p_from date, p_to date)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    v_today       date := (now() at time zone 'Asia/Seoul')::date;
    v_month_start date := date_trunc('month', v_today)::date;
    result        json;
begin
    -- [서버 권한 감사 2026-12-22] 센터 매니저라는 이유만으로 매출 통계를 주지 않는다. UI(app/manager/page.tsx)가 pass.sales.view 로 숨기는 것과 같은 권한을 서버에서 강제한다.
    --  has_permission 은 오너=전권, deny 가 allow 보다 우선(기존 정책 모델). 플랫폼 운영자는 그대로 허용.
    --  NULL 방어: 두 함수 모두 coalesce(...,false) 라 NULL 을 돌려주지 않지만, 정의가 바뀌어도 NULL 이 통과되지 않도록 각각 coalesce 한다(NULL → 거부).
    if not (coalesce(has_permission(p_center_id, 'pass.sales.view'), false) or coalesce(is_platform_admin(), false)) then
        raise exception '이 센터의 매출 통계를 볼 권한이 없어요';
    end if;
    if p_from > p_to then
        raise exception '시작일이 종료일보다 늦을 수 없어요';
    end if;

    select json_build_object(
        'todayRevenue', coalesce((
            select sum(total_amount) from payments
            where center_id = p_center_id and status = 'paid'
              and payment_provider is distinct from 'mock'
              and (paid_at at time zone 'Asia/Seoul')::date = v_today
        ), 0),
        'monthRevenue', coalesce((
            select sum(total_amount) from payments
            where center_id = p_center_id and status = 'paid'
              and payment_provider is distinct from 'mock'
              and (paid_at at time zone 'Asia/Seoul')::date between v_month_start and v_today
        ), 0),
        'periodRevenue', coalesce((
            select sum(total_amount) from payments
            where center_id = p_center_id and status = 'paid'
              and payment_provider is distinct from 'mock'
              and (paid_at at time zone 'Asia/Seoul')::date between p_from and p_to
        ), 0),
        'periodPaymentCount', coalesce((
            select count(*) from payments
            where center_id = p_center_id and status = 'paid'
              and payment_provider is distinct from 'mock'
              and (paid_at at time zone 'Asia/Seoul')::date between p_from and p_to
        ), 0),
        'periodMembershipRevenue', coalesce((
            select sum(p.total_amount) from payments p
            left join memberships m on m.id = p.membership_id
            left join products pr on pr.id = m.product_id
            where p.center_id = p_center_id and p.status = 'paid'
              and p.payment_provider is distinct from 'mock'
              and (p.paid_at at time zone 'Asia/Seoul')::date between p_from and p_to
              and (pr.product_kind is null or pr.product_kind = 'pass')
        ), 0),
        'periodGoodsRevenue', coalesce((
            select sum(p.total_amount) from payments p
            join memberships m on m.id = p.membership_id
            join products pr on pr.id = m.product_id
            where p.center_id = p_center_id and p.status = 'paid'
              and p.payment_provider is distinct from 'mock'
              and (p.paid_at at time zone 'Asia/Seoul')::date between p_from and p_to
              and pr.product_kind = 'goods'
        ), 0),
        'unpaidTotal', coalesce((
            select sum(unpaid_amount) from payments
            where center_id = p_center_id and status = 'paid'
              and payment_provider is distinct from 'mock'
        ), 0),
        'byMethod', json_build_object(
            'card', coalesce((select sum(card_amount) from payments where center_id = p_center_id and status = 'paid' and payment_provider is distinct from 'mock' and (paid_at at time zone 'Asia/Seoul')::date between p_from and p_to), 0),
            'cash', coalesce((select sum(cash_amount) from payments where center_id = p_center_id and status = 'paid' and payment_provider is distinct from 'mock' and (paid_at at time zone 'Asia/Seoul')::date between p_from and p_to), 0),
            'transfer', coalesce((select sum(transfer_amount) from payments where center_id = p_center_id and status = 'paid' and payment_provider is distinct from 'mock' and (paid_at at time zone 'Asia/Seoul')::date between p_from and p_to), 0),
            'point', coalesce((select sum(point_amount) from payments where center_id = p_center_id and status = 'paid' and payment_provider is distinct from 'mock' and (paid_at at time zone 'Asia/Seoul')::date between p_from and p_to), 0)
        ),
        'daily', coalesce((
            select json_agg(json_build_object('date', days.date, 'revenue', coalesce(d.revenue, 0)) order by days.date)
            from (
                select gs::date as date
                from generate_series(p_from, p_to, interval '1 day') gs
            ) days
            left join (
                select (paid_at at time zone 'Asia/Seoul')::date as pdate, sum(total_amount) as revenue
                from payments
                where center_id = p_center_id and status = 'paid'
                  and payment_provider is distinct from 'mock'
                  and (paid_at at time zone 'Asia/Seoul')::date between p_from and p_to
                group by 1
            ) d on d.pdate = days.date
        ), '[]'::json)
    ) into result;

    return result;
end;
$function$;

revoke all on function public.manager_dashboard_summary(uuid, date, date) from public, anon;   -- 로그인한 매니저만 쓰는 RPC — 비로그인(anon) 실행 권한 회수(어차피 권한 검사에서 거부되지만 호출 자체를 막는다)
grant execute on function public.manager_dashboard_summary(uuid, date, date) to authenticated, service_role;
commit;
