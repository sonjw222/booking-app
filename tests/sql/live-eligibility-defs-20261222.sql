-- Production(bxntqggkfwnhcczsbqtj) 라이브 함수 정의 스냅샷 — 2026-12-22, pg_get_functiondef 원문 그대로(수정 없음).
-- 목적: 예약조건 QA(tests/sql/reservation-rules-live-defs.test.mjs)가 PGlite에서 실제 판정 로직을 검증하기 위한 읽기 전용 사본. 운영에 실행하지 않는다.
-- 2026-10-03 스냅샷 대비: [F1] 수업명 정확 일치, [F2] 지정 상품도 예약조건 적용, [F3] product_kind='pass' 검사가 운영에 반영됨.
CREATE OR REPLACE FUNCTION public.usable_memberships_for_classes(p_class_ids uuid[], p_profile_id uuid)
 RETURNS TABLE(class_id uuid, membership_id uuid, product_name text, remaining_count integer, expires_at date, owner_profile text, is_mine boolean, issued_at date)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    with cls as (
        select c.id, c.center_id, c.title, c.pass_selection_mode,
               (c.start_time at time zone 'Asia/Seoul')::time as ltime,
               extract(dow from (c.start_time at time zone 'Asia/Seoul'))::int as ldow
        from classes c
        where c.id = any(p_class_ids)
    )
    select
        cls.id,
        m.id,
        m.product_name,
        m.remaining_count,
        m.expires_at,
        coalesce(p.name, ''),
        (m.profile_id = p_profile_id),
        m.issued_at
    from cls
    join memberships m on m.center_id = cls.center_id
    join products pd on pd.id = m.product_id
    left join profiles p on p.id = m.profile_id
    where m.status = 'active'
      and pd.product_kind = 'pass'
      and (m.remaining_count is null or m.remaining_count > 0)
      and (m.expires_at is null or m.expires_at >= (now() at time zone 'Asia/Seoul')::date)
      and (m.starts_at is null or m.starts_at <= (now() at time zone 'Asia/Seoul')::date)
      and m.profile_id in (select id from profiles where account_id = my_account_id())
      and (
            cls.pass_selection_mode = 'all'
            or m.product_id in (select cap.product_id from class_allowed_products cap where cap.class_id = cls.id)
      )
      and (
            -- [F2] 'selected' 지정 상품도 예약조건을 건너뛰지 않는다(서버 is_membership_eligible_for_class와 동일: A AND B AND C)
            m.product_id is null
            or not exists (select 1 from membership_schedule_rules r where r.product_id = m.product_id)
            or exists (
                select 1 from membership_schedule_rules r
                where r.product_id = m.product_id
                  and (r.day_of_week is null or r.day_of_week = cls.ldow)
                  and (r.start_time is null or r.start_time = cls.ltime)
                  and (r.class_title is null or r.class_title = cls.title)
            )
      )
      -- [Batch C 신규] 구매 시 고른 요일/시간 귀속(is_membership_eligible_for_class와 동일 조건)
      and (m.bound_day_of_week is null or m.bound_day_of_week = cls.ldow)
      and (m.bound_start_time is null or m.bound_start_time = cls.ltime);
$function$;

CREATE OR REPLACE FUNCTION public.is_membership_eligible_for_class(p_membership_id uuid, p_class_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select exists (
        select 1
        from memberships m
        join classes c on c.id = p_class_id
        where m.id = p_membership_id
          -- [F3] 수업 예약에는 pass 수강권만(대여권 등 goods 상품의 membership 차단). product_id가 없는 legacy/수동 membership은 기존 동작 유지.
          and (
                m.product_id is null
                or exists (select 1 from products pd where pd.id = m.product_id and pd.product_kind = 'pass')
          )
          -- A. 수업의 수강권 허용 정책: 'all'이면 통과, 'selected'면 class_allowed_products에 있는 상품만
          and (
                c.pass_selection_mode = 'all'
                or m.product_id in (select cap.product_id from class_allowed_products cap where cap.class_id = c.id)
          )
          -- B. 예약조건(membership_schedule_rules): 없으면 통과, 있으면 요일/시간/수업명이 "정확히" 맞는 규칙이 하나 이상.
          --    [F2] 'selected'에 지정된 상품이라는 이유로 이 조건을 건너뛰지 않는다(A AND B AND C). [F1] 수업명은 LIKE가 아니라 정확 일치(UI 후보 함수와 동일).
          and (
                m.product_id is null
                or not exists (select 1 from membership_schedule_rules r where r.product_id = m.product_id)
                or exists (
                    select 1 from membership_schedule_rules r
                    where r.product_id = m.product_id
                      and (r.day_of_week is null or r.day_of_week = extract(dow from (c.start_time at time zone 'Asia/Seoul'))::int)
                      and (r.start_time is null or r.start_time = (c.start_time at time zone 'Asia/Seoul')::time)
                      and (r.class_title is null or r.class_title = c.title)
                )
          )
          -- C. 구매 시 고른 요일/시간 귀속 — null이면(기존 상품/미선택) 제한 없음, 값이 있으면 수업의 실제 요일/시간과 일치해야 한다.
          and (
                m.bound_day_of_week is null
                or m.bound_day_of_week = extract(dow from (c.start_time at time zone 'Asia/Seoul'))::int
          )
          and (
                m.bound_start_time is null
                or m.bound_start_time = (c.start_time at time zone 'Asia/Seoul')::time
          )
    );
$function$;
