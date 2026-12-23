-- [초안·미적용·승인 필요] B1 Rollback — 14개 함수의 search_path 설정만 제거(F1 의 manager_dashboard_summary 는 건드리지 않음)
-- 조사 기준: 2026-12-23 운영 읽기 전용 조회. 운영 SQL 은 승인 후 ChatGPT/담당자가 실행(자동 실행 금지). 앱 배포와 순서 무관.
-- manager_dashboard_summary 는 F1 SQL 이 search_path 고정·anon 회수까지 소유한다 → 이 세트는 건드리지 않는다(F1 전/후 어느 순서로 실행해도 충돌 없음, 롤백도 F1 상태를 되돌리지 않음).
-- 롤백 조건: 적용 후 해당 RPC(휴무일·수업삭제·구독관리·예약 등)가 'relation does not exist' 등으로 실패할 때.
-- 전체 역순 롤백: B3 → B2 → B1 → (필요 시) F1.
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
alter function public.remove_holiday_safe(uuid) reset search_path;
alter function public.set_default_subscription_plan(uuid) reset search_path;
commit;
