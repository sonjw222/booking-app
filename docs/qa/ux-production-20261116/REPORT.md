# Production 웹 배포 기록 — 수강권 안내창 드래그 개선 (2026-11-16)
- 소스 `git archive 4093ee62`(브랜치 `fix/product-sheet-drag-dismiss-20261116`, 기반 `132ec548`). 스테이징 `dpl_Dx7S76kMzpUNJcJVE4Kvn3KyHFrv`(도메인 미연결) 검증 후 `vercel promote` → mwhabit.com.
- 스테이징·운영 동일 결과: 홈·센터·시트·구독 카탈로그·NICEPAY 종료 안내·뒤로가기·시트 드래그(D1~D8) PASS, S6·S13·S14c BLOCKED(운영 로그인/수업 데이터 필요).
- 롤백 대상: `dpl_FKs1MDzRPQMBSvfFQRqord7gxLVF`.
