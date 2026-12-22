# Production 웹 배포 기록 (2026-11-10)
- 배포 소스: `git archive eca9e24f`(추적 파일만, ios/android/docs/qa 제외). 기존 Vercel 프로젝트 `booking-app` 에만 연결.
- 스테이징: `vercel deploy --prod --skip-domain` → `dpl_JDW4QHGMeyEsBBv3xxo9feznmoEY`(https://booking-n9ygkkz3w-sonjw.vercel.app), 도메인 미연결 상태로 검증 13항목(PASS 11·BLOCKED 2) 후 `vercel promote`.
- 운영 도메인 반영: mwhabit.com → `dpl_JDW4QHGMeyEsBBv3xxo9feznmoEY`, 재검증 동일(PASS 11·BLOCKED 2). Supabase 공개 호스트(운영 ref)가 스테이징·운영 동일.
- 롤백 대상(직전 운영): `dpl_BwZRLKDx3bqGGHCX77Zrur9jaUjy`(https://booking-6lpcjq7q5-sonjw.vercel.app) — `vercel promote dpl_BwZRLKDx3bqGGHCX77Zrur9jaUjy` 또는 `vercel rollback`.
- 환경변수 값 변경·SQL 실행·결제 호출 없음. 결과: `result-staging.json`, `result-live.json`.
