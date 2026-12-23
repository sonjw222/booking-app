-- [롤백] F2 적용 전(2026-12-22 감사 시점 운영) 정책으로 복원. 정책만 교체하며 데이터는 건드리지 않는다.
begin;
drop policy if exists "알림규칙 알림톡권한자 관리" on public.notification_rules;
drop policy if exists "알림톡템플릿 알림톡권한자 생성" on public.alimtalk_templates;
drop policy if exists "알림톡템플릿 알림톡권한자 수정" on public.alimtalk_templates;
drop policy if exists "알림톡템플릿 알림톡권한자 삭제" on public.alimtalk_templates;
create policy "매니저 알림규칙 관리" on public.notification_rules for all
    using (center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids))
    with check (center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids));
create policy "알림규칙 매니저 관리" on public.notification_rules for all
    using ((center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids)) OR is_platform_admin())
    with check ((center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids)) OR is_platform_admin());
create policy "알림톡템플릿 매니저 생성" on public.alimtalk_templates for insert
    with check ((center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids)) OR is_platform_admin());
create policy "알림톡템플릿 매니저 수정" on public.alimtalk_templates for update
    using ((center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids)) OR is_platform_admin())
    with check ((center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids)) OR is_platform_admin());
create policy "알림톡템플릿 매니저 삭제" on public.alimtalk_templates for delete
    using ((center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids)) OR is_platform_admin());
commit;
