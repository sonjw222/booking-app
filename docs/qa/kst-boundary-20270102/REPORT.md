# Issue #292 날짜 경계 재조사 (2027-01-02) — 원인 미확정, 이슈 OPEN 유지

## 1. baseline 드리프트가 원인이었는가 → 날짜·시간 판정 로직은 운영과 옛 baseline 이 **동일**
S2(#349)로 CI baseline 을 운영 카탈로그와 일치시킨 뒤, 옛 baseline 과 운영의 함수 본문에서 시간·날짜 판정 줄(`Asia/Seoul`, `now()`, `current_date`, `clock_timestamp`, `timezone`, `date_trunc`, `interval`)을 정규화해 비교했다.

| 함수 | 운영 줄 수 | 옛 baseline 줄 수 | 차이 |
|---|---|---|---|
| `reserve_class` | 14 | 14 | **0** |
| `cancel_reservation` | 17 | 17 | **0** |
| `_auto_book_membership_core` | 9 | 9 | **0** |
| `reserve_with_membership` | 14 | 14 | **0** |
| `calc_deadline` | 2 | 2 | **0** |
| `filter_eligible_class_ids` | 0 | 0 | — |

→ "운영과 CI 함수 본문이 달라서 자정 전후에 다르게 동작했다"는 가설은 **이 함수들의 시간 판정 줄에서는 반증**됐다(두 함수의 다른 차이는 권한·보안 하드닝·비시간 로직). 기존 간헐 실패를 baseline 차이로 설명할 수 없다.

## 2. 결정론적 경계 테스트 (PGlite, 시계 주입, 운영 본문 md5 대조) — 17 → 34
기존 #319 17개 유지 + 신규 17개(`tests/sql/kst-rpc-boundaries.test.mjs`):
- 취소 마감(전날 18:00) × 5개 달력 경계(11→12월, 연말→연초, 윤년 2/28→2/29, 2/29→3/1, 평년 2/28→3/1): 18:00:00 허용 / 18:00:01 차단
- 수강권 만료일(KST 날짜) × 5: 만료일 23:59:59 유효 / 다음날 00:00:00 무효
- 일일 예약 한도(KST 날짜) × 5: 자정 넘어 1시간 차이여도 별개 날짜, 같은 KST 날짜는 한도 적용
- `fixture +3h` 메커니즘: 같은 픽스처 코드(`now+3h` 수업, 당일 예약 불허 센터)가 KST 20:59 실행 → "당일" 차단, 21:00 실행 → "내일" 수업으로 허용(분 단위 위치 포함) — **실행 시각으로 결과가 갈리는 것을 결정론적으로 재현**
- DB 시각 vs 브라우저 시각: RPC 는 시각 인자를 받지 않고(`reserve_class(uuid, uuid)`, `cancel_reservation(uuid)`) 요청 claim 도 읽지 않음 → 브라우저 시계 차이의 영향 구조적으로 없음
기존에 이미 덮인 것: 예약 마감 22:00 경계, KST 자정, UTC≠KST, 대기 승급, 늦은 취소 차감, 당일 예약 불허(월말·연말·윤년).

## 3. 결론과 남은 것
- 확정 가능한 사실: (a) RPC 자체는 KST 날짜 판정이 모든 경계에서 결정론적, (b) 운영·옛 baseline 시간 판정 동일, (c) `hoursFromNow(+3h)` 류 픽스처는 KST 21:00 이후 실행에서 수업 날짜가 바뀌어 결과가 달라진다.
- **근본 원인은 확정하지 않는다**: 실제 자정 전후 CI 실행(동기화된 baseline 위)에서 실패가 사라지는지·어떤 파일이 남는지는 **NOT TESTED**(밤 21:00~00:10 KST 실행 필요, 오늘 실행은 15시대). 기존 관찰된 20건이 모두 (c) 로 설명되는지도 파일별 로그(수업 KST 날짜·DB now)가 없어 미확인.
- 제안(승인 후): ① 취약 파일(`class-cancel-deadline-override`, `daily-book-limit-wiring`, `operational-settings-wiring`, `reservation-cancel-grace-period`, `date-boundaries`, `auto-book-membership-security`)의 수업 생성을 `kstMidMonthFuture` 류 KST 고정 날짜 헬퍼로 전환, ② 실패 시 수업 KST 날짜·DB now 를 로그, ③ 동기화 baseline 위에서 KST 21:00~00:10 반복 실행으로 실측. 이슈 #292 는 닫지 않는다.

## 4. 후속(2027-01-02, 승인된 Sprint) — Integration 시간 의존 제거
- 6개 파일 재분류: `class-cancel-deadline-override`·`daily-book-limit-wiring`·`operational-settings-wiring`·`reservation-cancel-grace-period`·`scenarios/date-boundaries` 는 이미 KST 고정 헬퍼(`kstSafeSameDayFutureTime`, `createKstSameDayFutureClass`, `kstMidMonthFuture`)를 쓰고, 남은 `hoursFromNow` 는 96~720시간(자정 둔감) 또는 약 8초(시작 후 취소 불가)다.
- **새로 확인한 호스트 시간대 의존**: `auto-book-membership-security` 가 "오늘의 요일"을 `new Date().getDay()`(러너=UTC)로 구해 14곳에서 쓴다 → KST 00:00~09:00 에는 UTC 요일이 KST 요일과 하루 어긋난다. 낮 시간 CI(UTC·KST 날짜 동일)에서는 결과가 같아 숨어 있다. 13곳을 `kstTodayDow()`(KST 요일)로 교체했다. 정적 가드(`tests/unit/integrationKstHostTz.guard.test.ts`)가 `tests/integration` 의 호스트 시간대 요일/날짜 API 를 막는다.
- 운영·baseline 차이 왜곡 없음: S2 이후 CI baseline 은 운영 카탈로그와 같고 예약·취소 함수의 시간 판정 줄은 원래부터 동일했다(§1).
- **여전히 확정하지 않음**: 이 변경이 기존 관찰 실패(12-06~08 자정 전후)를 모두 설명하는지는 자정 전후 실제 CI 실행(KST 21:00~00:10) 없이는 알 수 없다 → **NOT TESTED, #292 OPEN 유지**. 이 환경에서 Integration 은 CI 로만 실행된다(Docker/Colima 미사용).
