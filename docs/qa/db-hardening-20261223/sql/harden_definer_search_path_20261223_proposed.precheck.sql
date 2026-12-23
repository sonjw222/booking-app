-- [초안·미적용·승인 필요] B1 SECURITY DEFINER 14개 search_path 고정 — 읽기 전용 Precheck
-- 조사 기준: 2026-12-23 운영 읽기 전용 조회. 운영 SQL 은 승인 후 ChatGPT/담당자가 실행(자동 실행 금지). 앱 배포와 순서 무관.
-- manager_dashboard_summary 는 F1 SQL 이 search_path 고정·anon 회수까지 소유한다 → 이 세트는 건드리지 않는다(F1 전/후 어느 순서로 실행해도 충돌 없음, 롤백도 F1 상태를 되돌리지 않음).

-- 모두 true 여야 적용. dashboard_state 는 정보용(pre_F1 / post_F1 만 허용, UNKNOWN 이면 먼저 F1 상태를 확인).
select 'targets_14_all_unpinned' as check_name, (select count(*) from pg_proc p where p.oid in ('public.add_holiday_safe(uuid,date,text,boolean)'::regprocedure,'public.admin_cancel_center_subscription(uuid)'::regprocedure,'public.admin_reactivate_center_subscription(uuid)'::regprocedure,'public.admin_set_center_alimtalk_addon(uuid,boolean,integer)'::regprocedure,'public.admin_set_center_subscription_plan(uuid,uuid)'::regprocedure,'public.cancel_test_payment(uuid)'::regprocedure,'public.center_review_stats(uuid)'::regprocedure,'public.delete_class_group_safe(uuid)'::regprocedure,'public.delete_class_safe(uuid)'::regprocedure,'public.ensure_center_member(uuid,uuid)'::regprocedure,'public.guard_center_status_change()'::regprocedure,'public.manager_book_member(uuid,uuid,uuid,boolean)'::regprocedure,'public.remove_holiday_safe(uuid)'::regprocedure,'public.set_default_subscription_plan(uuid)'::regprocedure)
   and not exists (select 1 from unnest(coalesce(p.proconfig,'{}')) c where c like 'search_path=%'))=14 as ok
union all select 'md5_matches_audit('||s||')', md5(pg_get_functiondef(s::regprocedure))=m
from (values
    ('public.add_holiday_safe(uuid,date,text,boolean)','82bdc4e55de531e3291425f822673eb5'),
    ('public.admin_cancel_center_subscription(uuid)','a58d8c2583622514729bb67b6a044848'),
    ('public.admin_reactivate_center_subscription(uuid)','3602ebb9e879199ac4e37b3e9d558c30'),
    ('public.admin_set_center_alimtalk_addon(uuid,boolean,integer)','58cc21f55bd1903533fce48127adff70'),
    ('public.admin_set_center_subscription_plan(uuid,uuid)','9baba9464b44094b21d0b08f7e6ffe9d'),
    ('public.cancel_test_payment(uuid)','546ad3b1cbf2a0ccb51d06cae8f0d9bb'),
    ('public.center_review_stats(uuid)','16c4c66c4fa7eac6a48b17b6cd3e560a'),
    ('public.delete_class_group_safe(uuid)','941c057491d2ecef1d4672eba739dc6c'),
    ('public.delete_class_safe(uuid)','03e1b29c6d29c940368e6f6cf7ed386f'),
    ('public.ensure_center_member(uuid,uuid)','58aedead790f6e0b248c8bc06743386a'),
    ('public.guard_center_status_change()','fc7503d508ddadee3793ed6cb39d61d5'),
    ('public.manager_book_member(uuid,uuid,uuid,boolean)','c322c9b2d4563d6d95449bc4fadef3ca'),
    ('public.remove_holiday_safe(uuid)','99bb915db3fa1c6dc2a4c8d873d44d3c'),
    ('public.set_default_subscription_plan(uuid)','866e34e29098544f10f05a18b170aca3')
) v(s,m)
union all select 'dashboard_state_is_pre_or_post_F1', (select case
    when md5(pg_get_functiondef('public.manager_dashboard_summary(uuid,date,date)'::regprocedure))='89c3e0fc4736a0be8b3c17c961f38318' then 'pre_F1'
    when exists (select 1 from pg_proc p, unnest(p.proconfig) c where p.oid='public.manager_dashboard_summary(uuid,date,date)'::regprocedure and c='search_path=public, pg_temp')
         and not has_function_privilege('anon','public.manager_dashboard_summary(uuid,date,date)'::regprocedure,'execute') then 'post_F1'
    else 'UNKNOWN' end) in ('pre_F1','post_F1');
