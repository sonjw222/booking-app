-- 수업 일시·장소 변경 알림 (제안·운영 미적용). 선행: add_center_ops_foundation_20270103.sql
-- 스위치 center_ops_flags.class_change_notify (기본 OFF). 기존 인앱 알림(notifications)만 만든다 — 발송 엔진·유료 알림톡은 건드리지 않는다.
begin;
insert into public.center_ops_flags(key) values ('class_change_notify') on conflict (key) do nothing;

-- 문장 단위: 반복 수업을 한 번에 바꾸면 회원마다 알림 1건으로 묶는다. 오류가 나면 수업 변경과 함께 되돌아간다.
create or replace function public.notify_class_changes() returns trigger
language plpgsql security definer set search_path to 'public'
as $$
begin
  if not center_ops_enabled('class_change_notify') then return null; end if;
  -- 반복 수업 RPC 는 같은 거래에서 수업마다 UPDATE 를 실행한다. created_at = now()(거래 시각)인 알림이 있으면 합친다.
  with agg as (
    select p.account_id, n.center_id, jsonb_agg(distinct n.id) as class_ids, min(n.title) as title,
           to_char(min(n.start_time) at time zone 'Asia/Seoul', 'MM/DD HH24:MI')
             || coalesce(' · ' || nullif(min(coalesce(rm.name, n.place)), ''), '') as detail
      from new_rows n
      join old_rows o on o.id = n.id
      join reservations r on r.class_id = n.id and r.status = 'confirmed'
      join profiles p on p.id = r.profile_id and p.account_id is not null
      left join rooms rm on rm.id = n.room_id
     where (n.start_time, n.end_time, n.room_id, n.place) is distinct from (o.start_time, o.end_time, o.room_id, o.place)
       and n.status <> 'cancelled' and n.start_time > now()
     group by p.account_id, n.center_id
  ), merged as (
    update notifications x
       set data = jsonb_build_object('classIds', m.ids),
           body = agg.title || ' 등 ' || jsonb_array_length(m.ids) || '개 수업의 일시·장소가 바뀌었어요'
      from agg, lateral (select jsonb_agg(distinct e) as ids from jsonb_array_elements(
             coalesce((select y.data->'classIds' from notifications y where y.kind = 'class_changed' and y.created_at = now()
                        and y.recipient_account_id = agg.account_id and y.center_id = agg.center_id limit 1), '[]'::jsonb)
             || agg.class_ids) e) m
     where x.kind = 'class_changed' and x.created_at = now() and x.recipient_account_id = agg.account_id and x.center_id = agg.center_id
    returning x.recipient_account_id, x.center_id
  )
  insert into notifications(recipient_account_id, kind, title, body, center_id, link, data)
  select account_id, 'class_changed', '수업 일정이 변경됐어요', title || ' · ' || detail, center_id, '/mypage/reservations',
         jsonb_build_object('classIds', class_ids)
    from agg
   where not exists (select 1 from merged where merged.recipient_account_id = agg.account_id and merged.center_id = agg.center_id);
  return null;
end;
$$;
revoke all on function public.notify_class_changes() from public, anon, authenticated;
drop trigger if exists classes_notify_changes on public.classes;
create trigger classes_notify_changes after update on public.classes
  referencing old table as old_rows new table as new_rows
  for each statement execute function public.notify_class_changes();
commit;
