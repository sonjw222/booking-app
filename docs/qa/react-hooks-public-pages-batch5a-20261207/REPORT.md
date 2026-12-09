# Issue #274 Batch 5A — 공개 화면(센터 상세·검색·홈) QA (2026-12-08)

기준 main `f4558598`(PR #288 병합, Production `dpl_GraYCPUYHaFsZqaSNy6Rk7mrJHPd`) → 브랜치 `refactor/react-hooks-public-pages-batch5a-20261207`. **Issue #289 의 자정 검증(`mwhabit-reviewpath` 스택, 기본 Colima VM, 포트 3216/3217)과 완전히 분리된 환경**에서 수행: 별도 Colima VM `mwhabit-b5a`(`DOCKER_HOST` 로만 지정, docker context 는 변경하지 않음), 프로젝트 ID `mwhabit-b5a`(컨테이너 `supabase_*_mwhabit-b5a`), API 포트 54921, 앱 3410·https 프록시 3411.

## 1. 현재 코드 기준 오류 재분류 (`react-hooks/set-state-in-effect` 36건 중 대상 3개 파일 4건)
| 파일 | 줄 | 분류 | 위험도 | 이번 Batch |
|---|---|---|---|---|
| `app/page.tsx` | 241 | 홈 캐시(`homeDataCache`) 복원을 effect 안 동기 setState 로 수행 | 낮음 | **수정** |
| `app/search/page.tsx` | 49 | 최근 검색어(localStorage) 복원 — effect 안 동기 setState | 낮음(하이드레이션 민감) | **수정** |
| `app/center/[id]/page.tsx` | 195 | 센터 상세 조회 `load()` — effect 호출 async 함수 안 상태 변경 | 중(다중 조회·필수/선택 실패 정책) | **수정** |
| `app/center/[id]/page.tsx` | 200 | `?buy=1` 이면 구매 시트 자동 열기(`setBuySheet(true)`) — URL 파라미터 파생 상태 | 높음(구매 시트 자동 열기 구조·예약→구매 흐름) | **보류(분석만)** |
→ 4건 중 **3건 해결, 1건 보류**. 제외 요청 영역(장바구니·Checkout·결제/NICEPAY·예약 생성·로그인/인증)은 손대지 않음.

## 2. 수정 전 구조 → 수정 후 구조
**홈(`app/page.tsx`)** — 수정 전: 모듈 변수 `homeDataCache`(TTL 30초)를 마운트 effect 안에서 `setCenters/...` 로 복원(effect 본문 동기 setState). 수정 후: 마운트 때 한 번만 읽는 lazy 초기값 `initialCache`(TTL 이내면 캐시)로 `centers/classes/banners/catList/loading` 을 첫 렌더부터 채움 — 캐시는 클라이언트 조회가 끝난 뒤에만 채워지므로 **서버 렌더·첫 하이드레이션에서는 항상 null → 서버/클라이언트 첫 렌더 일치**(하이드레이션 오류 없음). 항상 새로 조회하는 effect 는 그대로(캐시가 fetch·권한을 대신하지 않음, TTL·갱신 정책 불변).
**검색(`app/search/page.tsx`)** — 수정 전: 마운트 effect 안에서 `localStorage` 의 최근 검색어를 읽어 `setRecent`(동기). 수정 후: 같은 파일의 기존 복원 effect(`kw` 복원)와 같은 방식으로 `void Promise.resolve().then(() => setRecent(list))` — 마운트 직후 한 번만, effect 본문 동기 setState 없음. **서버/첫 하이드레이션 렌더는 빈 목록이고 마운트 뒤에 채워지는 동작은 이전과 동일**(localStorage 는 서버에 없음). 사생활 모드(저장 실패 시 세션 내 상태만 유지) 등 기존 쓰기 경로 불변. (대안으로 `useSyncExternalStore` 를 검토했으나, 저장 실패 시 메모리 상태 유지·이벤트 구독이 필요해 이번 Batch 에서는 파일 내 기존 패턴 재사용이 더 작은 변경.)
**센터 상세(`app/center/[id]/page.tsx`)** — 수정 전: `load()`(async, 상세/수업/상품/허용수강권/후기/내후기/보유이용권 병렬 조회 후 순차 대기 + 단계별 setState)가 effect 에서 호출, 이전 요청 무효화 없음, `notFound`·선택 조회 상태는 센터가 바뀌어도 초기화되지 않음. 수정 후: `useLatestRequest` — 조회·실패 처리(필수=notFound, 선택=조용히 무시)·병렬 구조·settle/unwrap 는 그대로 두고 **결과를 모아 최신 요청일 때만 then/catch/finally 콜백에서 한 번에 반영**(조회 중에는 원래도 로딩 화면만 보여 중간 상태가 보이지 않음). `useResetOnChange([centerId])` 로 센터가 바뀌면 같은 렌더에서 첫 진입 상태(`center=null`·목록 비움·`notFound=false`·`loading=true`)로 되돌려 이전 센터 값(예: 선택 조회가 실패했을 때 남을 후기·허용 수강권·보유 여부)이 남지 않게 함. 자동 시트 열기 effect(`buy=1`)는 그대로.
- 센터 상세 보류 사유: 구매 시트 자동 열기는 `?buy=1` 파생 상태 + 로딩 완료 시점이 엮여 있고(예약 화면 "수강권 구매하기" 복귀 흐름, 시트 열림 타이밍·드래그/뒤로가기 정책), 구조 변경 시 결제 인접 UX 회귀 위험이 커서 **분석만 하고 별도 Batch** 로 넘김(`useState(() => searchParams.get("buy") === "1")` 같은 초기값 파생은 시트가 데이터 로딩보다 먼저 열리는 순서 변화를 만들 수 있음).

## 3. 결과
| 항목 | 전 | 후 |
|---|---|---|
| `set-state-in-effect` | 36 | **33**(3건 해결) |
| ESLint Error / Warning | 111 / 27 | **108 / 27**(신규 0, baseline 90 → 87 키, 증가 0) |
| `npx tsc --noEmit` | 0 | **0** |
| Vitest `tests/unit` | 3,359 passed | **3,360 passed**·10 skip(아래 주) |
| `next build` | — | PASS |
- Vitest 주: `tests/unit/homePage.reentryCache.test.ts` 의 한 케이스("effect 시작 시 TTL 이내면 캐시된 값으로 먼저 state 를 채운다")는 **구현 문자열(`setCenters(homeDataCache.centers)` 가 effect 안에 있음)을 단언**하던 구조 회귀 테스트라 구조 변경으로 실패 — 삭제·skip 하지 않고 **같은 의도(TTL 이내 캐시를 먼저 보여주고 항상 새로 조회)** 를 새 구조(lazy 초기 state, effect 안 동기 복원 없음)로 단언하도록 갱신(케이스 1개가 2개로 분리돼 +1).

## 4. 격리 브라우저 QA (`tests/qa/managerFetch/publicPagesBatch5a.mjs`) — 수정 전 main **25/25** · 수정 후 **25/25**, OBS(프레임 시퀀스) 동일, **요청 수 동일**
- **센터 상세**(C1~C8): A 최초 진입 · A→B 이동(클라이언트 라우터; 전환 뒤 A 정보 노출 0프레임) · 빠른 A→B→A(+B 응답 1.8초 지연) 최종 A · 조회 실패(500) → 찾을 수 없음 → 이어서 B 이동 정상 · 선택 조회(후기) 실패 시 이전 센터 후기 비노출 · 뒤로가기=A/앞으로가기=B · `?buy=1` 상품 시트 열림(자동 열기 동작 불변) · 언마운트 후 늦은 응답 pageerror 0.
- **홈**(H1~H6): 최초 진입·새로고침(하이드레이션 오류 0) · 캐시 TTL 이내 복귀(새 조회 발생 + 화면 채움) · TTL 30초 경과 복귀 · 카테고리 이동 후 뒤로가기 · 6초 유휴 추가 요청 0.
- **검색**(S1~S6): 최근 검색어 없음(칩 없음) · 검색어 저장 → 새로고침 복원 · 삭제 · 빠른 변경(+1.8초 지연) · 저장값 있는 진입(**서버 HTML 에 "최근 검색" 없음 → 마운트 뒤 칩 표시, 하이드레이션 오류 0**) · 로그아웃·계정 변경(기기 저장 정책 동일 — 칩 동일).
- **요청 수 전후**: 센터 상세 진입 13·이동 11, 홈 진입 12·복귀 11(모두 동일), 홈 6초 유휴 추가 0.
- 하이드레이션 오류 전 과정 0건 — **Issue #275 의 React #418 은 로그인 상태 404 화면의 별개 결함**이며 이번 변경으로 새로 생긴 하이드레이션 오류는 없음(`/`·`/search`·`/center/[id]` 모두 0).
- 정직한 한계: ① 센터 A→B 이동에서 수정 전 main 도 이전 센터 값이 보이지 않았다(App Router 는 `[id]` 세그먼트가 바뀌면 페이지를 다시 마운트 — 새 가드·초기화는 안전장치). ② 홈 캐시 복원 시 "빈/로딩 프레임" 개선 폭은 로컬(빠른 응답)에서 프레임 샘플러로 측정되지 않음(수정 전·후 모두 첫 프레임에 채워진 상태 관측).

## 5. 회귀 (수정 반영 빌드, 전용 환경)
Part A `memberSearch` 21 · Part B `checkoutCoupon` 17 · `checkoutPayload` 8 · Batch 4A 27 · 센터 없는 계정 5 · Batch 3 목록형 64(※) · 센터 권한 전환 16(※) · 상태 초기화 23 · batch2b 19 · **sheetCheckout 41/41** · classPasses 6 · backPolicy 6 · returnFlow 8 · **reviewPath(NICEPAY 심사 경로) 27/27** · backLoop 14 · sheetDrag 15 · sheetStress 26. BLOCKED 는 실기기 전용(backPolicy 1·backLoop 2·sheetDrag 1·sheetStress 1). 예약·Checkout·NICEPAY 계약은 Vitest unit 포함 PASS.
- ※ Batch 3 목록형은 첫 실행에서 reviews 3건 실패 — 이번 QA 를 위해 격리 DB 의 UX 센터 후기 내용을 "B5A후기-UX전용" 으로 바꿔 둔 것이 그 시험의 마커 가정("B3후기UX")과 충돌한 **시험 데이터 문제**였고, 원래 값으로 되돌려 재실행 64/64. 센터 권한 전환 Q13 은 "[심사 전용]" 소속 순서 문제(Batch 4A 보고서 §8) — 정지 후 16/16. 기존 테스트 수정·삭제·skip 없음.
- NICEPAY 심사 스위트·sheet 스위트는 원본이 `mwhabit-reviewpath` 컨테이너·포트 3216/3217 을 하드코딩해 **임시 복사본(저장소 밖, 컨테이너 이름·포트만 치환)** 으로 전용 환경에서 실행 — 원본 파일·#289 환경은 건드리지 않음.

## 6. Integration (전용 환경, 새 스택)
새 스택(별도 VM, `bootstrapEphemeral` 직후)에서 `npm run test:integration` **52 files / 328 passed · 3 skip**(2026-12-08 00:10 KST — #289 에서 확인한 자정 전후 시각 의존·파일 순서 의존 창에서도 통과). 이번 변경은 화면 코드뿐이라 통합 테스트(DB·RPC)에는 영향이 없다. 참고: 같은 창에서 #289 수정 전 main 은 대상 파일 10건이 실패(별도 작업의 자정 검증 기록 — Issue #289/PR #290).

## 7. Issue #289 검증 환경과의 충돌 여부
충돌 없음. Batch 5A 는 별도 Colima VM(`mwhabit-b5a`)·프로젝트 ID·포트·컨테이너만 사용했고 #289 스택(`supabase_*_mwhabit-reviewpath`, 기본 VM)·`mwhabit-isolated`·3216/3217·#289 브랜치/워크트리·env 파일은 읽기/쓰기 모두 하지 않았다(기본 VM 컨테이너 16개 유지). 한 가지 **기록**: 새 Colima 프로필을 만드는 순간 Colima 가 전역 docker context 를 새 VM 으로 바꿨고 약 1분 안에 `docker context use colima` 로 원복했다 — 그 시각에는 #289 스크립트가 시작 전(23:40 대기)이라 영향 없음. 이후 모든 전용 명령은 `DOCKER_HOST` 환경변수로만 지정. 기본 VM 의 Docker 디스크가 99%(10GiB 중 48MB 여유, 고아 볼륨 3.7GB)여서 같은 VM 에 세 번째 스택은 기동되지 않았고(`could not extend file ... wrote only 4096 of 8192 bytes`), 고아 볼륨 삭제는 "기존 QA 데이터 삭제 금지"에 따라 하지 않았다.

## 8. BLOCKED / 한계
- 실기기 전용(iOS/Android 제스처·카드사 앱 실복귀) 항목.
- 센터 상세 자동 시트 열기(`buy=1`) 구조 변경은 보류 — 동작 불변만 확인(C7).
- 정리: 전용 VM·스택은 PR 후 삭제 예정(`colima delete mwhabit-b5a`).
