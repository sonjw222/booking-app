-- 수업에 센터 취소 마감이 적용되지 않는 회귀(coalesce(cancel_deadline_min,0) 재유입)
-- 실행 전 확인(읽기 전용) · 2027-01-02 파일럿 QA · **승인 전 운영 적용 금지**
-- 기대 md5: create_class_safe=acfa3a39e3e4aa8754bf9d0f86384b58, create_recurring_classes_safe=6c01a3ba93591816b92c5a7e71ddf943, update_class_safe=ea30201a74c9d2dd194ad6d816b0f809
select proname, md5(prosrc) from pg_proc where pronamespace='public'::regnamespace and proname in ('create_class_safe','create_recurring_classes_safe','update_class_safe') order by 1;
-- 영향 범위(건수만): 앞으로의 수업 중 개별 취소마감이 0 인 수
select count(*) filter (where cancel_deadline_min = 0) as zero, count(*) filter (where cancel_deadline_min is null) as center_default, count(*) filter (where cancel_deadline_min > 0) as custom from public.classes where start_time > now();
