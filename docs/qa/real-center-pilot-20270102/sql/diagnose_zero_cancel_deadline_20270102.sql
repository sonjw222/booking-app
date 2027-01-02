-- 읽기 전용 진단: 미래 수업 중 개별 취소 마감이 0 인 수업이 "의도한 0" 인지 "회귀로 저장된 0" 인지 판단할 근거.
-- 어느 컬럼도 입력 의도를 남기지 않으므로 SQL 만으로는 구분할 수 없다. 결과를 센터에 보여 주고 확인받는다.
--  · created_before_regression: 2026-09-13(coalesce 재유입) 이전에 만들어진 0 은 매니저가 직접 지정했을 가능성이 높다(단, 이후 수정했다면 0 으로 덮였을 수 있다).
--  · center_has_cancel_rule: 센터에 취소 규칙이 없으면 0(시작 직전까지)과 센터 기본값의 결과가 같아 보정할 필요가 없다.
--  · same_center_has_positive: 같은 센터에 0 이 아닌 개별 값이 있으면 매니저가 개별 마감을 사용하는 센터다.
select c.center_id, ce.name, c.class_format,
       (c.recurring_group_id is not null) as recurring,
       (c.created_at < timestamptz '2026-09-13 00:00+09') as created_before_regression,
       case when c.class_format = 'private' then s.private_cancel_days_before is not null else s.group_cancel_days_before is not null end as center_has_cancel_rule,
       exists (select 1 from public.classes x where x.center_id = c.center_id and x.cancel_deadline_min > 0) as same_center_has_positive,
       count(*) as classes, min(c.start_time) as first_start, max(c.start_time) as last_start,
       count(*) filter (where exists (select 1 from public.reservations r where r.class_id = c.id and r.status in ('confirmed','waitlisted'))) as with_reservations
  from public.classes c
  join public.centers ce on ce.id = c.center_id
  left join public.center_settings s on s.center_id = c.center_id
 where c.start_time > now() and c.cancel_deadline_min = 0
 group by 1,2,3,4,5,6,7
 order by 2,3;
