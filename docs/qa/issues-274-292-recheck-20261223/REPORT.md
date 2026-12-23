# Issue #274 · #292 잔여 항목 재조사 (2026-12-23, main `c88ad932`) — 문서 전용, 코드 변경 없음

## #274 — `react-hooks/set-state-in-effect`
- 현재 측정(`npx eslint . -f json`, main): **28건 / 18개 파일**, ESLint 에러 103·경고 31(전체). 이슈 마지막 기록(Batch 5B 후 29건) 대비 1건 감소.
- 분류(남은 파일): `app/reservation/page.tsx` 5, `app/checkout/page.tsx` 2, `app/login/page.tsx` 2, `manager/{class-revenue 2, sales 2, subscription 2, progress/record 2, announcements, classes, members, membership-rules, settlement, staff/permissions}` 각 1~2, `cart`·`center/[id]`(`?buy=1` 자동 시트)·`checkout/{fail,success}`·`ManagerNav` 각 1.
- 상태: **코드 수정 완료·QA 남음** 없음 / **아직 재현(규칙 위반 잔존)** 28건 / 실기기 BLOCKED 해당 없음. 이슈는 계속 OPEN. 남은 항목은 결제·예약·권한 화면이라 화면 단위 설계가 필요(이슈의 "고위험" 보류 목록과 일치). 이번 스프린트에서는 **인증·DB 보안 우선순위로 수정하지 않음**(규칙 비활성화·baseline 삭제 금지 원칙 유지).
- `login` 2건: 분석 문서(`LOGIN_ANALYSIS.md`)대로 URL 파라미터 메시지 분리 설계 필요 — PR-2b/인증 PR(#311, #313)과 파일이 겹쳐 병합 후 진행 권장.

## #292 — KST 날짜 경계 간헐 실패
분류:
| 항목 | 분류 | 근거 |
|---|---|---|
| 당일예약 테스트(`operational-settings-wiring`, `date-boundaries` SCN-P1-24) | **이미 수정됨**(8월) | `createKstSameDayFutureClass`/`kstSafeSameDayFutureTime` 사용(2026-08-03 `7c6d5e3b`), 코드에 [OPS-BOUNDARY] 주석. 단 12-06 실패 시점에도 이 헬퍼가 있었으므로 **헬퍼 부재가 원인이 아님** |
| `class-cancel-deadline-override`, `reservation-cancel-grace-period` | **원인 미확정(재현 불가)** | 수업을 `hoursFromNow: 240` 등 며칠 뒤로 만들어 당일 가정이 없음 → 자정 의존이 코드상 보이지 않음. 실패 가설(같은 KST 일자의 앞선 파일 예약 누적, 날짜 단위 `calc_deadline`)은 미검증 |
| `daily-book-limit-wiring` | **원인 미확정** | KST 오늘 날짜(`kstDateStr`)를 기준으로 하며, 다른 파일이 같은 일자에 남긴 예약과 한도가 섞일 가능성(가설) |
| `account-deletion-anonymization`(502/500) | 날짜 경계와 무관(인프라) | 이슈 본문과 동일, 이번에도 제외 |
- **BLOCKED:** 자정 전후(KST 23:00~00:10) 격리 스택 반복 실행은 이 스프린트에서 수행하지 못함(로컬 Colima 중지 상태, 시계 고정 불가). 단순 재실행·timeout 증가로 숨기지 않았고 테스트 수정·skip 없음.
- 오프라인으로 확인 가능한 경계 계산은 단위 테스트가 이미 있음: `kst.test.ts`(6), `kstTodayClientDates.test.ts`(3), `integrationKstMonthBoundary.test.ts`(4), `integrationFixtureDates.test.ts`(수강권 만료일). 월말·연말·UTC/KST 일자 불일치는 이 테스트들이 다룸. **취소 가능 시간·예약 가능 기간·서버/브라우저 시간 차이**의 DB 쪽 판정(`reserve_class`, `calc_deadline`)은 Integration(CI)에서만 검증되며 자정 구간 실측이 없다.
- 권장 다음 작업(승인 불필요한 조사): 격리 스택에서 KST 23:00~00:10 사이 실패 시 `Date.now()`·수업 KST 일자·DB `now()`·해당 센터의 같은 일자 예약 수를 출력하도록 임시 진단 로그를 넣고 반복 실행 → 파일별 원인 확정 후 헬퍼 도입 또는 정리.
- 이슈는 계속 OPEN.

## #292 결정론적 재현 가능성 조사 (2026-12-23 추가)
- 결론: **DB 판정 로직은 PGlite 에서 시계를 고정해 결정론적으로 재현할 수 있다.** 함수 본문의 `now()` 를 `public.now()` 로 가로채고(`search_path = public, pg_catalog`), 실제 함수 정의는 저장소 SQL 파일에서 그대로 설치한다. PoC: `tests/sql/kst-clock-injection.poc.test.mjs`(8건 통과) — KST 자정 전후, 월말→월초, 연말→연초, UTC/KST 날짜 불일치 구간, 실제 `calc_deadline`(wire_settings.sql)의 자정 경계 수업·취소 마감 지남 판정을 고정 시각으로 검증.
- 한계: ① `search_path` 가 `public` 하나로 고정된 SECURITY DEFINER 함수(`SET search_path TO 'public'`)는 `pg_catalog` 가 먼저 검색되어 가로채기가 안 된다 → 해당 함수 테스트는 설치 시 `set search_path = public, pg_catalog` 로 재정의하거나 함수 본문에서 `now()` 를 시각 인자로 받게 해야 한다(운영 코드 변경 아님, 테스트 설치 단계에서 치환). ② `reserve_class`·`cancel_reservation` 은 의존 테이블·함수가 많아 기존 PGlite 스텁 패턴(`grant-schedule-kst.test.mjs`)을 확장해야 한다 — 다음 작업으로 권장. ③ Integration(Supabase 스택)의 실제 DB 시계는 고정할 수 없으므로 자정 구간 실측(23:00~00:10)은 여전히 필요.
- 시간 의존성 주입(테스트 헬퍼): Integration 쪽은 `Date.now()` 를 쓰는 fixture 를 `kstSafeSameDayFutureTime`/`createKstSameDayFutureClass` 로 통일하는 것이 이미 진행된 방향. 클라이언트 코드(`lib/kst.ts` 류)는 `Date` 주입 가능한지 단위 테스트(`kst.test.ts`)로 이미 검증.
- skip·timeout 증가 없음. 이슈 OPEN 유지.
