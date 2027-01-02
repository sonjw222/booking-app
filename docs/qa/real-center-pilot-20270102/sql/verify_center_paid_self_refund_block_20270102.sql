-- 직접결제 수강권의 회원 셀프 환불 차단(RPC 직접 호출 포함)
-- 실행 후 확인(읽기 전용) — 기대: t, t · 2027-01-02 파일럿 QA Phase 2 · **승인 전 운영 적용 금지**
-- 함수 본문만 교체(시그니처·GRANT 유지). 테이블·데이터 변경 없음. 과거 환불 이력은 바꾸지 않는다.
select prosrc like '%center_paid_self_refund_guard%' as guarded, prosecdef from pg_proc where proname='_refund_membership_core' and pronamespace='public'::regnamespace;
