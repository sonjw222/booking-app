-- 수업에 센터 취소 마감이 적용되지 않는 회귀(coalesce(cancel_deadline_min,0) 재유입)
-- 실행 후 확인(읽기 전용) · 2027-01-02 파일럿 QA · **승인 전 운영 적용 금지**
select proname, prosrc !~ 'coalesce\((p_cancel_deadline_min|\(r->>''cancel_deadline_min''\)::int), 0\)' as fixed from pg_proc where pronamespace='public'::regnamespace and proname in ('create_class_safe','create_recurring_classes_safe','update_class_safe') order by 1;  -- 3행 모두 t
