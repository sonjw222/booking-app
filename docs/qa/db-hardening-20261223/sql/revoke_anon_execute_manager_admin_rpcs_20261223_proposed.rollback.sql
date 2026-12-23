-- [초안·미적용·승인 필요] B2 Rollback — 적용 전 상태(PUBLIC 실행 가능)로 복구
-- 조사 기준: 2026-12-23 운영 읽기 전용 조회. 운영 SQL 은 승인 후 ChatGPT/담당자가 실행(자동 실행 금지). 앱 배포와 순서 무관.
-- 롤백 조건: 로그인한 센터 관리자·플랫폼 관리자 화면에서 해당 RPC 가 'permission denied for function' 으로 실패할 때.
begin;
grant execute on function public.add_holiday_safe(uuid,date,text,boolean) to public, anon, authenticated, service_role;
grant execute on function public.admin_cancel_center_subscription(uuid) to public, anon, authenticated, service_role;
grant execute on function public.admin_reactivate_center_subscription(uuid) to public, anon, authenticated, service_role;
grant execute on function public.admin_set_center_alimtalk_addon(uuid,boolean,integer) to public, anon, authenticated, service_role;
grant execute on function public.admin_set_center_subscription_plan(uuid,uuid) to public, anon, authenticated, service_role;
grant execute on function public.cancel_test_payment(uuid) to public, anon, authenticated, service_role;
grant execute on function public.center_review_stats(uuid) to public, anon, authenticated, service_role;
grant execute on function public.delete_class_group_safe(uuid) to public, anon, authenticated, service_role;
grant execute on function public.delete_class_safe(uuid) to public, anon, authenticated, service_role;
grant execute on function public.manager_book_member(uuid,uuid,uuid,boolean) to public, anon, authenticated, service_role;
grant execute on function public.manager_dashboard_summary(uuid,date,date) to public, anon, authenticated, service_role;
grant execute on function public.remove_holiday_safe(uuid) to public, anon, authenticated, service_role;
grant execute on function public.set_default_subscription_plan(uuid) to public, anon, authenticated, service_role;
commit;
