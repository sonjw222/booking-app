-- [초안·미적용·승인 필요] B1 Rollback — search_path 설정만 제거(원상복구)
-- 조사 기준: 2026-12-23 운영 읽기 전용 조회. 운영 SQL 은 승인 후 ChatGPT/담당자가 실행(자동 실행 금지). 앱 배포와 순서 무관.
-- 롤백 조건: 적용 후 해당 RPC(휴무일·수업삭제·구독관리·대시보드·예약 등)가 'relation does not exist' 등으로 실패할 때.
begin;
alter function public.add_holiday_safe(uuid,date,text,boolean) reset search_path;
alter function public.admin_cancel_center_subscription(uuid) reset search_path;
alter function public.admin_reactivate_center_subscription(uuid) reset search_path;
alter function public.admin_set_center_alimtalk_addon(uuid,boolean,integer) reset search_path;
alter function public.admin_set_center_subscription_plan(uuid,uuid) reset search_path;
alter function public.cancel_test_payment(uuid) reset search_path;
alter function public.center_review_stats(uuid) reset search_path;
alter function public.delete_class_group_safe(uuid) reset search_path;
alter function public.delete_class_safe(uuid) reset search_path;
alter function public.ensure_center_member(uuid,uuid) reset search_path;
alter function public.guard_center_status_change() reset search_path;
alter function public.manager_book_member(uuid,uuid,uuid,boolean) reset search_path;
alter function public.manager_dashboard_summary(uuid,date,date) reset search_path;
alter function public.remove_holiday_safe(uuid) reset search_path;
alter function public.set_default_subscription_plan(uuid) reset search_path;
commit;
