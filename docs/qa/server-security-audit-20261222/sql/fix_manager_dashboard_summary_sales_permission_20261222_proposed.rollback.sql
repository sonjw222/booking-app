-- ============================================================
-- [롤백] manager_dashboard_summary 를 2026-12-22 감사 시점의 운영 정의(md5 6cc6a0713e13c294dc4079b5a1a04788)로 되돌린다.
-- 주의: 되돌리면 센터의 모든 활성 매니저가 매출 통계를 다시 조회할 수 있다(P2 결함 복귀). anon 실행 권한을 되돌리려면 아래 마지막 줄의 grant 를 실행한다(운영 기본값 재현).
-- ============================================================
begin;
CREATE OR REPLACE FUNCTION public.manager_dashboard_summary(p_center_id uuid, p_from date, p_to date)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
AS $function$
declare
    v_today       date := (now() at time zone 'Asia/Seoul')::date;
    v_month_start date := date_trunc('month', v_today)::date;
    result        json;
begin
    if not (p_center_id in (select my_managed_center_ids()) or is_platform_admin()) then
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
grant execute on function public.manager_dashboard_summary(uuid, date, date) to anon;
commit;
