-- ✅ 운영 적용 완료(2026-12-23, 사용자 승인 후 ChatGPT 실행) — **재실행 금지**. 순서 4/6, Precheck 5/5·Verify 5/5 통과, Supabase migration 이력 생성(20261223072024). 롤백: 같은 폴더의 `.rollback.sql`(조건은 이 폴더 REPORT.md·docs/qa/applied-sql-20261223/APPLIED.md 참고). 아래는 적용 당시 원문(감사 이력 보존).
-- [초안·미적용·승인 필요] B2 관리자/매니저 RPC 12개: anon·PUBLIC 실행 회수, authenticated·service_role 유지
-- 조사 기준: 2026-12-23 운영 읽기 전용 조회. 운영 SQL 은 승인 후 ChatGPT/담당자가 실행(자동 실행 금지). 앱 배포와 순서 무관.
-- manager_dashboard_summary 는 F1 SQL 이 search_path 고정·anon 회수까지 소유한다 → 이 세트는 건드리지 않는다(F1 전/후 어느 순서로 실행해도 충돌 없음, 롤백도 F1 상태를 되돌리지 않음).
-- 제외(변경 없음): manager_dashboard_summary(F1 소유), guard_center_status_change(트리거 함수), ensure_center_member(이미 클라이언트 실행 불가).
-- 각 함수는 내부에서 has_permission/is_platform_admin/my_*() 검사를 하므로 anon 호출은 이미 예외/빈 결과였다 — 이 SQL 은 공격면(호출 가능성) 축소.
begin;
do $guard$ begin
  if not (select bool_and(has_function_privilege('anon',oid,'execute')) from pg_proc where oid in ('public.add_holiday_safe(uuid,date,text,boolean)'::regprocedure,'public.admin_cancel_center_subscription(uuid)'::regprocedure,'public.admin_reactivate_center_subscription(uuid)'::regprocedure,'public.admin_set_center_alimtalk_addon(uuid,boolean,integer)'::regprocedure,'public.admin_set_center_subscription_plan(uuid,uuid)'::regprocedure,'public.cancel_test_payment(uuid)'::regprocedure,'public.center_review_stats(uuid)'::regprocedure,'public.delete_class_group_safe(uuid)'::regprocedure,'public.delete_class_safe(uuid)'::regprocedure,'public.manager_book_member(uuid,uuid,uuid,boolean)'::regprocedure,'public.remove_holiday_safe(uuid)'::regprocedure,'public.set_default_subscription_plan(uuid)'::regprocedure)) then
    raise exception '이미 anon 실행권한이 회수된 함수가 있습니다(드리프트) — 중단';
  end if;
end $guard$;
revoke execute on function public.add_holiday_safe(uuid,date,text,boolean) from public, anon;
grant execute on function public.add_holiday_safe(uuid,date,text,boolean) to authenticated, service_role;
revoke execute on function public.admin_cancel_center_subscription(uuid) from public, anon;
grant execute on function public.admin_cancel_center_subscription(uuid) to authenticated, service_role;
revoke execute on function public.admin_reactivate_center_subscription(uuid) from public, anon;
grant execute on function public.admin_reactivate_center_subscription(uuid) to authenticated, service_role;
revoke execute on function public.admin_set_center_alimtalk_addon(uuid,boolean,integer) from public, anon;
grant execute on function public.admin_set_center_alimtalk_addon(uuid,boolean,integer) to authenticated, service_role;
revoke execute on function public.admin_set_center_subscription_plan(uuid,uuid) from public, anon;
grant execute on function public.admin_set_center_subscription_plan(uuid,uuid) to authenticated, service_role;
revoke execute on function public.cancel_test_payment(uuid) from public, anon;
grant execute on function public.cancel_test_payment(uuid) to authenticated, service_role;
revoke execute on function public.center_review_stats(uuid) from public, anon;
grant execute on function public.center_review_stats(uuid) to authenticated, service_role;
revoke execute on function public.delete_class_group_safe(uuid) from public, anon;
grant execute on function public.delete_class_group_safe(uuid) to authenticated, service_role;
revoke execute on function public.delete_class_safe(uuid) from public, anon;
grant execute on function public.delete_class_safe(uuid) to authenticated, service_role;
revoke execute on function public.manager_book_member(uuid,uuid,uuid,boolean) from public, anon;
grant execute on function public.manager_book_member(uuid,uuid,uuid,boolean) to authenticated, service_role;
revoke execute on function public.remove_holiday_safe(uuid) from public, anon;
grant execute on function public.remove_holiday_safe(uuid) to authenticated, service_role;
revoke execute on function public.set_default_subscription_plan(uuid) from public, anon;
grant execute on function public.set_default_subscription_plan(uuid) to authenticated, service_role;
do $post$ begin
  -- 유효 권한(PUBLIC·상속 포함) 기준 사후 검증
  if exists (select 1 from pg_proc where oid in ('public.add_holiday_safe(uuid,date,text,boolean)'::regprocedure,'public.admin_cancel_center_subscription(uuid)'::regprocedure,'public.admin_reactivate_center_subscription(uuid)'::regprocedure,'public.admin_set_center_alimtalk_addon(uuid,boolean,integer)'::regprocedure,'public.admin_set_center_subscription_plan(uuid,uuid)'::regprocedure,'public.cancel_test_payment(uuid)'::regprocedure,'public.center_review_stats(uuid)'::regprocedure,'public.delete_class_group_safe(uuid)'::regprocedure,'public.delete_class_safe(uuid)'::regprocedure,'public.manager_book_member(uuid,uuid,uuid,boolean)'::regprocedure,'public.remove_holiday_safe(uuid)'::regprocedure,'public.set_default_subscription_plan(uuid)'::regprocedure) and (has_function_privilege('anon',oid,'execute') or has_function_privilege('public',oid,'execute') or not has_function_privilege('authenticated',oid,'execute') or not has_function_privilege('service_role',oid,'execute'))) then
    raise exception '적용 후 유효 권한 검증 실패 — 롤백(트랜잭션 취소)';
  end if;
end $post$;
commit;
