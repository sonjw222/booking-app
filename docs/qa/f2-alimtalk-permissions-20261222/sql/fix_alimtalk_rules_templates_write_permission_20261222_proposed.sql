-- ✅ 운영 적용 완료(2026-12-23, 사용자 승인 후 ChatGPT 실행) — **재실행 금지**. 순서 6/6, Precheck 7/7·Verify 6/6 통과, Supabase migration 이력 생성(20261223072146). 롤백: 같은 폴더의 `.rollback.sql`(조건은 이 폴더 REPORT.md·docs/qa/applied-sql-20261223/APPLIED.md 참고). 아래는 적용 당시 원문(감사 이력 보존).
-- ============================================================
-- [초안·미적용·승인 필요] 알림톡 자동 발송 규칙·템플릿 쓰기 권한을 message.alimtalk.view 로 정렬 (F2, 2026-12-22, P2)
--
-- 문제: notification_rules(ALL 정책 2개)·alimtalk_templates(INSERT/UPDATE/DELETE)가 "센터 활성 매니저(my_managed_center_ids)"이기만 하면 쓰기를 허용한다.
--       화면(알림톡 메뉴·규칙·템플릿·발송·설정 5개 화면)과 send-alimtalk Edge Function 은 이미 message.alimtalk.view 를 요구 → 서버 정책만 느슨.
--       권한 없는 스태프가 REST 로 자동 규칙을 만들면 evaluate_notification_rules()(크론, SECURITY DEFINER)가 messages 를 만들어 발송 큐에 올린다(발송 시점에 애드온·템플릿 검증은 있음).
-- 변경: 위 6개 쓰기 정책을 has_permission(center_id,'message.alimtalk.view') OR is_platform_admin() 으로 교체. 새 권한 키·컬럼·테이블·데이터 변경 없음.
--       message.alimtalk.view 는 설명상 "알림톡 발송·자동 발송 규칙·템플릿·발신 설정 관리" 전체를 뜻하는 단일 키(add_alimtalk_integration.sql)라 화면 접근 가능한 사용자는 그대로 쓰기 가능 → 보이는 변화 없음.
-- 보존: SELECT 정책(alimtalk_templates 조회·공통 템플릿)·evaluate_notification_rules()/send-alimtalk(service_role·DEFINER)·notify_upcoming_reservations 등 기존 자동 알림은 영향 없음.
-- 한계: 조회(view)와 수정(manage)·유료 발송(send)을 분리하려면 신규 권한 키가 필요 — 제품 정책 결정 후 별도 SQL (docs/qa/f2-alimtalk-permissions-20261222/REPORT.md §4).
-- 운영 적용 전: 이 파일·precheck/verify/rollback 을 ChatGPT 에 전달 → 최종 승인 후 ChatGPT 가 실행. 이 세션에서는 운영에 실행하지 않았다.
-- ============================================================
begin;

do $$
declare v_expect_mgr text := '(center_id IN ( SELECT my_managed_center_ids() AS my_managed_center_ids))';
begin
    -- 안전장치: 적용 전 정책이 감사 시점과 같을 때만 진행(다르면 아무것도 바꾸지 않고 중단)
    if to_regprocedure('public.has_permission(uuid, text)') is null or to_regprocedure('public.is_platform_admin()') is null then raise exception 'has_permission/is_platform_admin 없음 — 중단'; end if;
    if not exists (select 1 from pg_policies where schemaname='public' and tablename='notification_rules' and policyname='매니저 알림규칙 관리' and cmd='ALL' and qual = v_expect_mgr) then raise exception 'notification_rules 정책 "매니저 알림규칙 관리" 가 감사 시점과 다름 — 중단'; end if;
    if not exists (select 1 from pg_policies where schemaname='public' and tablename='notification_rules' and policyname='알림규칙 매니저 관리' and cmd='ALL') then raise exception 'notification_rules 정책 "알림규칙 매니저 관리" 없음 — 중단'; end if;
    if (select count(*) from pg_policies where schemaname='public' and tablename='alimtalk_templates' and policyname in ('알림톡템플릿 매니저 생성','알림톡템플릿 매니저 수정','알림톡템플릿 매니저 삭제')) <> 3 then raise exception 'alimtalk_templates 정책 3종이 감사 시점과 다름 — 중단'; end if;
    if (select count(*) from pg_policies where schemaname='public' and tablename='notification_rules') <> 2 then raise exception 'notification_rules 정책 수가 감사 시점(2)과 다름 — 중단'; end if;
end $$;

-- notification_rules: 느슨한 정책 제거 + 나머지 ALL 정책을 권한 기반으로 교체
drop policy "매니저 알림규칙 관리" on public.notification_rules;
drop policy "알림규칙 매니저 관리" on public.notification_rules;
create policy "알림규칙 알림톡권한자 관리" on public.notification_rules for all
    using (has_permission(center_id, 'message.alimtalk.view') or is_platform_admin())
    with check (has_permission(center_id, 'message.alimtalk.view') or is_platform_admin());

-- alimtalk_templates: 쓰기 3종 교체(조회 정책은 그대로)
drop policy "알림톡템플릿 매니저 생성" on public.alimtalk_templates;
drop policy "알림톡템플릿 매니저 수정" on public.alimtalk_templates;
drop policy "알림톡템플릿 매니저 삭제" on public.alimtalk_templates;
create policy "알림톡템플릿 알림톡권한자 생성" on public.alimtalk_templates for insert
    with check (has_permission(center_id, 'message.alimtalk.view') or is_platform_admin());
create policy "알림톡템플릿 알림톡권한자 수정" on public.alimtalk_templates for update
    using (has_permission(center_id, 'message.alimtalk.view') or is_platform_admin())
    with check (has_permission(center_id, 'message.alimtalk.view') or is_platform_admin());
create policy "알림톡템플릿 알림톡권한자 삭제" on public.alimtalk_templates for delete
    using (has_permission(center_id, 'message.alimtalk.view') or is_platform_admin());

commit;
