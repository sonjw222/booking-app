-- 환불 테스트용: 운영 동기화 스키마의 _refund_block_reason 과 fixture 에 없는 컬럼
alter table public.memberships add column if not exists pg_refund_started_at timestamptz;

CREATE OR REPLACE FUNCTION public._refund_block_reason(p_mem memberships, p_skip_time boolean DEFAULT false)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_unlimited boolean := false;
    v_hours     numeric;
begin
    select coalesce(p.unlimited, false) into v_unlimited from products p where p.id = p_mem.product_id;
    v_unlimited := coalesce(v_unlimited, false);

    v_hours := extract(epoch from (now() - p_mem.created_at)) / 3600;
    if v_hours > 24 and not coalesce(p_skip_time, false) then
        return '결제 후 24시간이 지나 셀프 환불이 어려워요. 센터에 문의해주세요.';
    end if;
    -- 사용 여부는 p_skip_time과 무관하게 항상 확인한다
    -- (1) 횟수 소비: 횟수권의 남은 횟수가 총 횟수와 다르면 사용한 것
    if not v_unlimited and p_mem.total_count is not null
       and p_mem.remaining_count is distinct from p_mem.total_count then
        return '이미 사용한 수강권은 셀프 환불이 어려워요. 센터에 문의해주세요.';
    end if;
    -- (2) 현재 활성 예약/사용 기록: 확정/대기/출석/결석 예약이 이 수강권에 연결돼 있으면 미사용이 아니다.
    --     대기(waitlisted)는 확정 전이라 횟수를 차감하지 않고, 무제한권은 횟수 차감 자체가 없으므로 예약 상태로 판정한다.
    --     취소(cancelled)된 예약은 횟수가 복구된 기존 동작과 같이 미사용으로 본다(예약 이력이 한 번 있었다고 영구 차단하지 않는다).
    if exists (
        select 1 from reservations r
         where r.membership_id = p_mem.id and r.status in ('confirmed', 'waitlisted', 'attended', 'no_show')
    ) then
        return '예약 중이거나 이용한 수업이 있는 수강권은 셀프 환불이 어려워요. 센터에 문의해주세요.';
    end if;
    return null;
end;
$function$;

-- _refund_membership_core 의 NICEPAY 취소 확인 가드가 읽는 테이블(여기서는 사용하는 컬럼만)
create table public.nicepay_pg_cancels (pg_tid text, cancel_amount int);

-- 권한 카탈로그(운영과 같은 컬럼) — 새 권한 키 INSERT 대상
create table public.permissions (key text primary key, category text not null, parent_key text, label text not null, description text, sort_order int);
