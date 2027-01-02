-- 읽기 전용. 적용 전: foundation 존재(true), 아래 트리거 목록에 수업 변경 알림이 이미 없는지 눈으로 확인.
select to_regclass('public.center_ops_flags') is not null as foundation_applied;
select tgname, pg_get_triggerdef(oid) from pg_trigger where tgrelid = 'public.classes'::regclass and not tgisinternal;
