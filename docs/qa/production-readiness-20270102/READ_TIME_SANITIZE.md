# 저장된 HTML 읽기 시점 정화 (2027-01-02) — 발견 결함과 수정

## 발견 (#346 지연 로딩 재검증 중)
`dangerouslySetInnerHTML` 렌더 지점 중 **공지 본문, 후기 답글, 센터 소개 블록**은 저장 시점(`lib/*.ts` 클라이언트 경로)에만 `sanitizeRichText` 를 거치고 읽기 시점에는 거치지 않았다. 후기 본문(`content`)만 읽기 시점에도 정화된다.
- 위험: RLS 가 센터 매니저의 쓰기를 허용하고 클라이언트 정화는 **우회 가능**하다(PostgREST/RPC 를 직접 호출하면 sanitize 를 거치지 않음). 악의적이거나 계정이 탈취된 센터 매니저가 스크립트가 든 HTML 을 저장하면, 센터 상세(공개 페이지, 비로그인 방문자 포함)·알림 탭(회원)·매니저 화면에서 **방문자의 브라우저에서 실행**된다(저장된 XSS → 세션 토큰 탈취, 대리 행동).
- 한계: 실제 우회 저장과 실행은 운영에서 재현하지 않았다(코드/경로 분석 + 단위 테스트로 확인). 운영 DB 의 기존 값 검사는 하지 않았다(NOT_MEASURED) — 기존 행에 위험한 HTML 이 있는지는 별도 읽기 전용 점검 권장:
  `select count(*) from public.center_announcements where body ~* '<(script|iframe|svg|img|object)|on[a-z]+\s*=|javascript:';` (공지) — 센터 소개(`centers.intro_blocks`)·답글(`center_reviews.reply`)도 같은 패턴으로.
- 심각도: 중~높음(공개 페이지에서 실행되나 공격자는 센터 매니저 권한 필요).

## 수정 (코드 3곳, 새 sanitizer/새 로직 없음 — 기존 `sanitizeRichText` 재사용)
- `lib/announcements.ts` `mapRow`: `body` 읽기 시 정화 → 센터 공지 목록·알림 탭 공지·매니저 공지 화면.
- `lib/reviews.ts`: 후기 답글(`reply`) 3개 읽기 경로(회원 목록, 내 후기, 매니저 목록) 정화.
- `lib/center.ts` `fetchCenterDetail`: 텍스트 블록 `html` 정화(이미지 블록·평문 `value`·구버전 블록은 그대로).
- 기존 저장 시점 정화는 그대로 유지(이중 방어). 정화 결과가 같으면 출력 동일(멱등), 서식(굵게/색/줄바꿈)은 보존된다.

## 검증
- 신규 `tests/unit/readTimeSanitize.test.ts` 5건: 공지(센터별/내 공지), 답글(목록/내 후기/매니저), 소개 블록, 답글 null 유지, 정상 서식 보존. **수정을 되돌리면 3건 실패**(음성 대조 확인).
- 전체 단위 3656 통과 / 10 skip, tsc 통과.
- 영향/주의: 동기 sanitizer 는 브라우저(window) 필요 — 수정한 함수들은 모두 클라이언트 컴포넌트에서 호출된다(기존 후기 본문 정화와 같은 환경). 서버 컴포넌트에서 이 함수들을 호출하는 곳이 생기면 Node 환경 오류가 나므로 별도 처리 필요.
- NOT_TESTED: 실제 화면(Preview) 렌더 확인.
- **#346(DOMPurify 지연 로딩)과의 관계**: #346 은 read 경로를 async 로 바꾸는 변경이라 이 수정과 충돌 가능(`lib/reviews.ts` 등). 이 수정을 먼저 병합하고 #346 을 재검토하는 순서를 권장한다. 앱 코드 PR 이므로 병합 시 운영 자동 배포 — 승인 필요.

## 운영 기존 데이터 점검 결과 (읽기 전용, ref `bxntqggkfwnhcczsbqtj`, 집계만)
패턴 `<(script|iframe|svg|img|object|embed|style|link|meta)|on…=|javascript:` 일치 건수: 공지 0/1, 후기 답글 0/1, 후기 본문 0, 센터 소개 블록 0/10. 현재 저장된 위험 값은 없다(이 수정은 **앞으로의** 우회 저장에 대한 방어).
