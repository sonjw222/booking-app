# Production 웹 배포 기록 — 뒤로가기 무한 반복 수정 (2026-11-12)
- 소스: `git archive 132ec548`(브랜치 `fix/checkout-back-loop-20261111`, 기반 운영 `eca9e24f`). 기존 프로젝트 `booking-app`.
- 스테이징 `vercel deploy --prod --skip-domain` → `dpl_FKs1MDzRPQMBSvfFQRqord7gxLVF`(https://booking-8y3fn7ber-sonjw.vercel.app) 검증 후 `vercel promote` → mwhabit.com.
- 검증(스테이징=운영 동일): S1~S12·S14a·S14b PASS, S6·S13·S14c BLOCKED(운영 로그인 필요 항목). Supabase 운영 ref 동일.
- 롤백 대상(직전 정상 운영): `dpl_JDW4QHGMeyEsBBv3xxo9feznmoEY`.
