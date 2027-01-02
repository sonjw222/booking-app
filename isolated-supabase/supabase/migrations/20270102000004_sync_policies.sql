-- sync 04: RLS 정책 (storage 정책 포함)
-- 생성: scripts/isolated/sync/generateSyncMigrations.mjs (운영 카탈로그 읽기 전용 추출 기준, 멱등). 운영 DB 에는 실행하지 않는다 — 격리 스택 전용.
-- 데이터 변경 없음. 
set check_function_bodies = false;
set search_path = public, extensions;

drop policy if exists "알림톡템플릿 매니저 삭제" on public."alimtalk_templates";
drop policy if exists "알림톡템플릿 매니저 생성" on public."alimtalk_templates";
drop policy if exists "알림톡템플릿 매니저 수정" on public."alimtalk_templates";
drop policy if exists "매니저 알림규칙 관리" on public."notification_rules";
drop policy if exists "알림규칙 매니저 관리" on public."notification_rules";
drop policy if exists "알림톡템플릿 알림톡권한자 삭제" on public."alimtalk_templates";
create policy "알림톡템플릿 알림톡권한자 삭제" on public."alimtalk_templates" as permissive for delete to public using ((has_permission(center_id, 'message.alimtalk.view'::text) OR is_platform_admin()));
drop policy if exists "알림톡템플릿 알림톡권한자 생성" on public."alimtalk_templates";
create policy "알림톡템플릿 알림톡권한자 생성" on public."alimtalk_templates" as permissive for insert to public with check ((has_permission(center_id, 'message.alimtalk.view'::text) OR is_platform_admin()));
drop policy if exists "알림톡템플릿 알림톡권한자 수정" on public."alimtalk_templates";
create policy "알림톡템플릿 알림톡권한자 수정" on public."alimtalk_templates" as permissive for update to public using ((has_permission(center_id, 'message.alimtalk.view'::text) OR is_platform_admin())) with check ((has_permission(center_id, 'message.alimtalk.view'::text) OR is_platform_admin()));
drop policy if exists "입금계좌 관리자 조회" on public."center_deposit_accounts";
create policy "입금계좌 관리자 조회" on public."center_deposit_accounts" as permissive for select to public using ((_is_owner_of_center(center_id) OR has_permission(center_id, 'facility.paymethod'::text) OR is_platform_admin()));
drop policy if exists "nicepay_review_isolation" on public."centers";
create policy "nicepay_review_isolation" on public."centers" as restrictive for select to public using (nicepay_review_center_allowed(id));
drop policy if exists "nicepay_own_reservation_class" on public."classes";
create policy "nicepay_own_reservation_class" on public."classes" as permissive for select to public using (nicepay_class_has_my_reservation(id));
drop policy if exists "nicepay_review_isolation" on public."classes";
create policy "nicepay_review_isolation" on public."classes" as restrictive for select to public using ((nicepay_review_center_allowed(center_id) OR nicepay_class_has_my_reservation(id)));
drop policy if exists "알림규칙 알림톡권한자 관리" on public."notification_rules";
create policy "알림규칙 알림톡권한자 관리" on public."notification_rules" as permissive for all to public using ((has_permission(center_id, 'message.alimtalk.view'::text) OR is_platform_admin())) with check ((has_permission(center_id, 'message.alimtalk.view'::text) OR is_platform_admin()));
drop policy if exists "만료 주문 처리 매니저 조회" on public."order_expiry_resolutions";
create policy "만료 주문 처리 매니저 조회" on public."order_expiry_resolutions" as permissive for select to "authenticated" using (((center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids)) OR is_platform_admin()));
drop policy if exists "nicepay_review_isolation" on public."products";
create policy "nicepay_review_isolation" on public."products" as restrictive for select to public using (nicepay_review_center_allowed(center_id));
drop policy if exists "계정 조회" on public."accounts";
create policy "계정 조회" on public."accounts" as permissive for select to public using (((auth_id = auth.uid()) OR (id IN ( SELECT account_auth_identities.account_id
   FROM account_auth_identities
  WHERE (account_auth_identities.auth_id = auth.uid()))) OR (id IN ( SELECT mc.account_id
   FROM manager_centers mc
  WHERE (mc.center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids)))) OR (id IN ( SELECT p.account_id
   FROM (profiles p
     JOIN center_members cm ON ((cm.profile_id = p.id)))
  WHERE (cm.center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids))))));
drop policy if exists "본인 계정 삭제" on public."accounts";
create policy "본인 계정 삭제" on public."accounts" as permissive for delete to public using (((auth_id = auth.uid()) OR (id IN ( SELECT account_auth_identities.account_id
   FROM account_auth_identities
  WHERE (account_auth_identities.auth_id = auth.uid())))));
drop policy if exists "본인 계정 생성" on public."accounts";
create policy "본인 계정 생성" on public."accounts" as permissive for insert to public with check (((auth_id = auth.uid()) AND ((phone IS NULL) OR _is_phone_recently_verified(phone))));
drop policy if exists "본인 계정 수정" on public."accounts";
create policy "본인 계정 수정" on public."accounts" as permissive for update to public using (((auth_id = auth.uid()) OR (id IN ( SELECT account_auth_identities.account_id
   FROM account_auth_identities
  WHERE (account_auth_identities.auth_id = auth.uid()))))) with check (((auth_id = auth.uid()) OR (id IN ( SELECT account_auth_identities.account_id
   FROM account_auth_identities
  WHERE (account_auth_identities.auth_id = auth.uid())))));
drop policy if exists "알림톡템플릿 조회" on public."alimtalk_templates";
create policy "알림톡템플릿 조회" on public."alimtalk_templates" as permissive for select to public using (((center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids)) OR ((center_id IS NULL) AND (auth.uid() IS NOT NULL)) OR is_platform_admin()));
drop policy if exists "상담채널 조회" on public."center_contacts";
create policy "상담채널 조회" on public."center_contacts" as permissive for select to public using (((auth.role() = 'authenticated'::text) AND center_rows_visible(center_id)));
drop policy if exists "로그인 사용자 휴무일 조회" on public."center_holidays";
create policy "로그인 사용자 휴무일 조회" on public."center_holidays" as permissive for select to public using (((auth.role() = 'authenticated'::text) AND center_rows_visible(center_id)));
drop policy if exists "센터 항목 조회" on public."center_member_fields";
create policy "센터 항목 조회" on public."center_member_fields" as permissive for select to public using (((auth.role() = 'authenticated'::text) AND center_rows_visible(center_id)));
drop policy if exists "설정 조회" on public."center_settings";
create policy "설정 조회" on public."center_settings" as permissive for select to public using (((auth.uid() IS NOT NULL) AND center_rows_visible(center_id)));
drop policy if exists "센터 생성" on public."centers";
create policy "센터 생성" on public."centers" as permissive for insert to public with check ((auth.uid() IS NOT NULL));
drop policy if exists "수업수강권 조회" on public."class_allowed_products";
create policy "수업수강권 조회" on public."class_allowed_products" as permissive for select to public using (((auth.uid() IS NOT NULL) AND class_rows_visible(class_id)));
drop policy if exists "수업 강사 조회" on public."class_trainers";
create policy "수업 강사 조회" on public."class_trainers" as permissive for select to public using (((auth.role() = 'authenticated'::text) AND class_rows_visible(class_id)));
drop policy if exists "로그인 사용자는 커뮤니티 게시글 조회 가능" on public."community_posts";
create policy "로그인 사용자는 커뮤니티 게시글 조회 가능" on public."community_posts" as permissive for select to public using (((auth.role() = 'authenticated'::text) AND center_rows_visible(center_id)));
drop policy if exists "예약조건 조회" on public."membership_schedule_rules";
create policy "예약조건 조회" on public."membership_schedule_rules" as permissive for select to public using (((auth.uid() IS NOT NULL) AND product_rows_visible(product_id)));
drop policy if exists "주문 본인 생성" on public."orders";
create policy "주문 본인 생성" on public."orders" as permissive for insert to public with check (((profile_id IN ( SELECT my_profile_ids() AS my_profile_ids)) AND ((product_id IS NULL) OR (member_can_purchase_product(product_id, profile_id) AND (NOT product_fixed_expiry_passed(product_id))))));
drop policy if exists "권한 카탈로그 조회" on public."permissions";
create policy "권한 카탈로그 조회" on public."permissions" as permissive for select to public using ((auth.uid() IS NOT NULL));
drop policy if exists "진도 카테고리 조회" on public."progress_categories";
create policy "진도 카테고리 조회" on public."progress_categories" as permissive for select to public using (((auth.uid() IS NOT NULL) AND center_rows_visible(center_id)));
drop policy if exists "로그인 사용자는 리뷰 조회 가능" on public."reviews";
create policy "로그인 사용자는 리뷰 조회 가능" on public."reviews" as permissive for select to public using (((auth.role() = 'authenticated'::text) AND center_rows_visible(target_center_id)));
drop policy if exists "사업자등록증 업로드" on storage."objects";
create policy "사업자등록증 업로드" on storage."objects" as permissive for insert to public with check (((bucket_id = 'business-licenses'::text) AND (auth.role() = 'authenticated'::text)));
drop policy if exists "사업자등록증 조회" on storage."objects";
create policy "사업자등록증 조회" on storage."objects" as permissive for select to public using (((bucket_id = 'business-licenses'::text) AND (is_platform_admin() OR (owner = auth.uid()))));
drop policy if exists "아바타 삭제" on storage."objects";
create policy "아바타 삭제" on storage."objects" as permissive for delete to public using (((bucket_id = 'avatars'::text) AND (owner = auth.uid())));
drop policy if exists "아바타 업로드" on storage."objects";
create policy "아바타 업로드" on storage."objects" as permissive for insert to public with check (((bucket_id = 'avatars'::text) AND (auth.role() = 'authenticated'::text)));
drop policy if exists "알림톡사진 업로드" on storage."objects";
create policy "알림톡사진 업로드" on storage."objects" as permissive for insert to public with check (((bucket_id = 'alimtalk-images'::text) AND (auth.role() = 'authenticated'::text)));
