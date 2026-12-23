-- ✅ 운영 적용 완료(2026-12-23, 사용자 승인 후 ChatGPT 실행) — **재실행 금지**. 순서 5/6, Precheck 3/3·Verify 9/9 통과, Supabase migration 이력 생성(20261223072029). 롤백: 같은 폴더의 `.rollback.sql`(조건은 이 폴더 REPORT.md·docs/qa/applied-sql-20261223/APPLIED.md 참고). 아래는 적용 당시 원문(감사 이력 보존).
-- [초안·미적용·승인 필요] B3 테이블 권한 회수 — ★변경 범위(2개 역할): (1) anon: INSERT·UPDATE·DELETE·TRUNCATE·REFERENCES·TRIGGER 회수 (2) authenticated: TRUNCATE·REFERENCES·TRIGGER 만 회수(INSERT·UPDATE·DELETE·SELECT 불변). 컬럼 단위 권한(centers anon SELECT 컬럼, authenticated center_reviews INSERT·reservations.member_memo UPDATE 등)은 건드리지 않는다.
-- 조사 기준: 2026-12-23 운영 읽기 전용 조회(스냅샷 md5 5bc5dd414a457cdd3f236ffa517ae32a). 운영 SQL 은 승인 후 실행(자동 실행 금지).
-- 근거(운영 실측): anon 이 실제 행을 읽는 테이블은 classes·home_banners·products·rooms·service_categories·subscription_plans·product_sale_counts 뿐이고
-- anon 이 쓸 수 있는 정책은 없다(모든 쓰기 정책이 auth.uid()/my_*()/has_permission() 기반). SELECT 는 건드리지 않는다(RLS 정책 하위쿼리 평가에 anon SELECT 가 필요할 수 있음).
-- authenticated 의 INSERT/UPDATE/DELETE 는 유지, TRUNCATE/REFERENCES/TRIGGER 만 회수(RLS 가 적용되지 않는 권한).
begin;
do $guard$ begin
  if (select md5(string_agg(c.relname||':'||r.rolname||':'||a.privs, ';' order by c.relname, r.rolname)) from (
   select c.oid, c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p','v','m')) c
   join lateral (select x.grantee, string_agg(x.privilege_type, ',' order by x.privilege_type) privs
        from pg_class cc, aclexplode(coalesce(cc.relacl, acldefault('r',cc.relowner))) x where cc.oid=c.oid and x.privilege_type in ('INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER') group by x.grantee) a on true
   join pg_roles r on r.oid=a.grantee and r.rolname in ('anon','authenticated')) is distinct from '5bc5dd414a457cdd3f236ffa517ae32a' then
    raise exception '운영 권한이 조사 시점과 다릅니다(드리프트·이미 적용) — 중단';
  end if;
end $guard$;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."account_auth_identities" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."account_auth_identities" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."account_center_permissions" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."account_center_permissions" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."account_link_requests" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."account_link_requests" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."accounts" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."accounts" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."admin_action_logs" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."admin_action_logs" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."alimtalk_templates" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."alimtalk_templates" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."cart_items" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."cart_items" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."center_announcements" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."center_announcements" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."center_contacts" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."center_contacts" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."center_holidays" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."center_holidays" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."center_member_fields" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."center_member_fields" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."center_members" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."center_members" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."center_payout_accounts" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."center_payout_accounts" from authenticated;
revoke DELETE, REFERENCES, TRIGGER, TRUNCATE on public."center_reviews" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."center_reviews" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."center_roles" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."center_roles" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."center_settings" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."center_settings" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."center_settlement_accounts" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."center_settlement_accounts" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."center_subscription_charges" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."center_subscription_charges" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."center_subscriptions" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."center_subscriptions" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."centers" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."centers" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."change_logs" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."change_logs" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."chat_messages" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."chat_messages" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."class_allowed_products" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."class_allowed_products" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."class_reservation_counts" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."class_reservation_counts" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."class_trainers" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."class_trainers" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."class_types" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."class_types" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."classes" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."classes" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."community_comments" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."community_comments" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."community_posts" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."community_posts" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."competitions" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."competitions" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."contract_templates" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."contract_templates" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."contracts" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."contracts" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."coupon_products" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."coupon_products" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."coupons" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."coupons" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."email_check_attempts" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."email_check_attempts" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."expenses" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."expenses" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."home_banners" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."home_banners" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."inquiry_messages" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."inquiry_messages" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."inquiry_threads" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."inquiry_threads" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."leads" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."leads" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."locker_assignments" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."locker_assignments" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."lockers" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."lockers" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."manager_centers" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."manager_centers" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."marketing_messages" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."marketing_messages" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."member_center_colors" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."member_center_colors" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."member_coupons" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."member_coupons" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."member_grades" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."member_grades" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."member_memos" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."member_memos" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."membership_product_grades" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."membership_product_grades" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."membership_product_members" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."membership_product_members" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."membership_schedule_rules" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."membership_schedule_rules" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."membership_session_amounts" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."membership_session_amounts" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."membership_transfers" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."membership_transfers" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."memberships" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."memberships" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."messages" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."messages" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."native_push_tokens" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."native_push_tokens" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."notification_logs" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."notification_logs" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."notification_rules" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."notification_rules" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."notifications" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."notifications" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."orders" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."orders" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."payments" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."payments" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."permissions" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."permissions" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."phone_verifications" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."phone_verifications" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."point_accounts" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."point_accounts" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."point_logs" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."point_logs" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."point_transactions" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."point_transactions" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."popup_notices" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."popup_notices" from authenticated;
revoke REFERENCES, TRIGGER, TRUNCATE on public."product_count_prices" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."product_passes" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."product_passes" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."product_sale_counts" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."product_sale_counts" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."products" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."products" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."profile_center_fields" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."profile_center_fields" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."profiles" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."profiles" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."progress_categories" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."progress_categories" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."progress_records" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."progress_records" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."purchase_requests" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."purchase_requests" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."push_subscriptions" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."push_subscriptions" from authenticated;
revoke REFERENCES, TRIGGER, TRUNCATE on public."reservation_goods_usages" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."review_reports" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."review_reports" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."reviews" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."reviews" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."role_permissions" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."role_permissions" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."rooms" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."rooms" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."schedule_memos" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."schedule_memos" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."schedule_templates" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."schedule_templates" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."service_categories" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."service_categories" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."staff_salaries" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."staff_salaries" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."staff_schedules" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."staff_schedules" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."subscription_plans" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."subscription_plans" from authenticated;
revoke DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE on public."terms" from anon;
revoke REFERENCES, TRIGGER, TRUNCATE on public."terms" from authenticated;
do $post$
declare bad int;
begin
  -- 유효 권한(PUBLIC·역할 상속 포함, has_table_privilege) 기준 사후 검증 — 어긋나면 트랜잭션 전체 취소
  select count(*) into bad from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relkind in ('r','p','v','m') and (
     has_table_privilege('anon',c.oid,'INSERT') or has_table_privilege('anon',c.oid,'UPDATE') or has_table_privilege('anon',c.oid,'DELETE')
     or has_table_privilege('anon',c.oid,'TRUNCATE') or has_table_privilege('anon',c.oid,'REFERENCES') or has_table_privilege('anon',c.oid,'TRIGGER')
     or has_table_privilege('authenticated',c.oid,'TRUNCATE') or has_table_privilege('authenticated',c.oid,'REFERENCES') or has_table_privilege('authenticated',c.oid,'TRIGGER'));
  if bad > 0 then raise exception '적용 후 유효 권한이 남아 있음(%개 객체) — 롤백(트랜잭션 취소)', bad; end if;
  -- anon 컬럼 단위 쓰기 권한 없음(조사 시점 기준) + 공개 조회 유지
  if exists (select 1 from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace, aclexplode(a.attacl) x join pg_roles r on r.oid=x.grantee
             where n.nspname='public' and r.rolname='anon' and x.privilege_type in ('INSERT','UPDATE','REFERENCES')) then
    raise exception 'anon 컬럼 단위 쓰기 권한이 있음 — 중단';
  end if;
  if not (has_table_privilege('anon','public.classes','SELECT') and has_table_privilege('anon','public.products','SELECT') and has_any_column_privilege('anon','public.centers','SELECT')) then
    raise exception '공개 조회 권한이 사라짐 — 롤백(트랜잭션 취소)';
  end if;
end $post$;
commit;
