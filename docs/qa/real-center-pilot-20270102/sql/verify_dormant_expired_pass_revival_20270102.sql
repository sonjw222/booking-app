-- 휴면 전에 이미 만료된 수강권이 휴면 복귀로 되살아나는 문제
-- 실행 후 확인(읽기 전용) — 기대: 2행 모두 t, t · 2027-01-02 파일럿 QA Phase 3 · **승인 전 운영 적용 금지**
-- 함수 본문만 교체(시그니처·GRANT 유지). 이미 늘어난 만료일은 바꾸지 않는다.
select prosrc like '%dormant_expired_guard%' as guarded, prosecdef from pg_proc where proname='set_center_member_status' and pronamespace='public'::regnamespace;
select prosrc like '%dormant_expired_guard%' as guarded, prosecdef from pg_proc where proname='extend_passes_after_dormant' and pronamespace='public'::regnamespace;
