# 센터 운영 마스터 로드맵

> 기준 main `89043330` · 최초 작성 2027-01-03. 관련 문서: [기능 인벤토리](CENTER_OPERATIONS_FEATURE_INVENTORY.md) · [진행 현황](CENTER_OPERATIONS_PROGRESS.md) · [결정 사항](CENTER_OPERATIONS_DECISIONS.md).
> 앞서 요청된 `CENTER_OPERATIONS_ENHANCEMENT_ROADMAP.md`는 이 문서로 통합했다(Sprint Batch A~K 는 아래 Task ID 에 연결).

**읽는 법** — `[x]` 는 코드 작업이 끝남(상태로 병합·배포를 구분). `PR_OPEN` ≠ `MERGED` ≠ `DEPLOYED` ≠ `VERIFIED_PRODUCTION`. `MERGED` 표시의 기존 기능은 main 에 있다는 뜻이며 운영 검증을 뜻하지 않는다.

## Phase 0 — 전수 조사
Sprint Batch: —

### [x] OPS-001 센터 운영 기능 전수 조사
- 우선순위 P0 · 상태 **IMPLEMENTED** · 완료일 2027-01-03 · 커밋 — · 운영 미반영
- 필요 이유: 중복 개발 방지 · 기존 코드: FEATURE_INVENTORY.md · Issue/PR: —
- 선행: — · 변경 범위: 문서 · SQL: NO · 위험: 낮음
- 완료 조건: 도메인별 분류 완료 · 남은 제한: 코드·baseline SQL 기준. 운영 DB 실제 정의는 읽지 않음(NOT_TESTED)

### [x] OPS-002 실제 업무 흐름 조사
- 우선순위 P1 · 상태 **IMPLEMENTED** · 완료일 2027-01-03 · 커밋 — · 운영 미반영
- 필요 이유: 불필요 단계 식별 · 기존 코드: FEATURE_INVENTORY.md §2 · Issue/PR: —
- 선행: OPS-001 · 변경 범위: 문서 · SQL: NO · 위험: 낮음
- 완료 조건: 10단계 흐름과 공백 기록 · 남은 제한: 실제 센터 관찰·인터뷰 아님(코드 기준)

## Phase 1 — 회원 관리·운영 UX 최적화
Sprint Batch: Batch A(101~106,108,109) / B(107)

### [x] OPS-101 회원 목록 조회 최적화
- 우선순위 P1 · 상태 **PR_OPEN** · 완료일 2027-01-03 · 커밋 990d4ffd · 운영 미반영
- 필요 이유: 저장마다 전원 재조회 · 기존 코드: lib/members.ts fetchMemberBase · Issue/PR: #364, 선행 PERF-030~033
- 선행: — · 변경 범위: 앱 · SQL: NO · 위험: 낮음
- 완료 조건: 메모·등급 저장 후 재조회 없음, 30~2,000명 요청 수 기록 · 남은 제한: 첫 조회는 기존과 동일(서버 검색 RPC 없음)

### [x] OPS-102 검색 응답 경합·필터 개선
- 우선순위 P0 · 상태 **PR_OPEN** · 완료일 2027-01-03 · 커밋 990d4ffd · 운영 미반영
- 필요 이유: 센터 전환 후 이전 등급 필터·목록 잔존 · 기존 코드: app/manager/members/page.tsx · Issue/PR: #364
- 선행: — · 변경 범위: 앱 · SQL: NO · 위험: 타 센터 자료 혼입
- 완료 조건: 센터 전환 시 초기화, 실패 시 이전 목록 미표시 · 남은 제한: 브라우저 시나리오는 CI E2E 범위 밖 항목 NOT_TESTED

### [x] OPS-103 회원 상세 조회 개선
- 우선순위 P0 · 상태 **PR_OPEN** · 완료일 2027-01-03 · 커밋 990d4ffd · 운영 미반영
- 필요 이유: 타 센터 내역 혼입·늦은 응답·오류 은폐·직렬 조회 · 기존 코드: lib/members.ts fetchMemberDetail · Issue/PR: #364
- 선행: — · 변경 범위: 앱 · SQL: NO · 위험: 개인정보/정합성
- 완료 조건: 센터 한정·병렬·오류 테스트(memberDetailScope) · 남은 제한: 탭별 지연 로딩은 하지 않음(병렬화로 충분)

### [x] OPS-104 스크롤·검색 상태 유지
- 우선순위 P2 · 상태 **PR_OPEN** · 완료일 2027-01-03 · 커밋 990d4ffd · 운영 미반영
- 필요 이유: 화면 복귀 시 검색 재입력 · 기존 코드: app/manager/members/page.tsx, lib/listScroll.ts · Issue/PR: #364
- 선행: — · 변경 범위: 앱 · SQL: NO · 위험: 검색어(PII) 저장 → 메모리만
- 완료 조건: 센터·검색어·필터 복원 · 남은 제한: 다른 화면 다녀온 뒤 스크롤 위치 복원은 미구현. 정렬 UI 자체가 없음

### [x] OPS-105 회원 등록 UX 개선
- 우선순위 P1 · 상태 **PR_OPEN** · 완료일 2027-01-03 · 커밋 990d4ffd · 운영 미반영
- 필요 이유: 중복 클릭·중복 등록 · 기존 코드: MemberAddSheet, addMemberToCenter · Issue/PR: #364
- 선행: — · 변경 범위: 앱 · SQL: NO · 위험: 낮음
- 완료 조건: 23505 안내 테스트 · 남은 제한: 앱 미가입 회원은 OPS-201

### [x] OPS-106 수강권 지급 UX 개선
- 우선순위 P1 · 상태 **PR_OPEN** · 완료일 2027-01-03 · 커밋 990d4ffd · 운영 미반영
- 필요 이유: 중복 지급 위험 · 기존 코드: page.tsx handleGrant, manager_grant_product · Issue/PR: #364
- 선행: — · 변경 범위: 앱(후속 SQL) · SQL: YES(후속) · 위험: 중복 지급=중복 매출
- 완료 조건: 클라이언트 연속 클릭 차단 · 남은 제한: 서버 멱등 키 없음 — 네트워크 재시도 중복 지급은 막지 못함(후속)

### [x] OPS-107 회원·매출 CSV 개선
- 우선순위 P0 · 상태 **PR_OPEN** · 완료일 2027-01-03 · 커밋 7ddc82bb · 운영 미반영
- 필요 이유: 수식 삽입·전화 0 유실·이전 센터 자료·오출력 · 기존 코드: lib/csv.ts, members.ts, sales.ts · Issue/PR: #365
- 선행: OPS-102 · 변경 범위: 앱 · SQL: NO · 위험: 개인정보 유출·수식 실행
- 완료 조건: csvExport 테스트 · 남은 제한: iOS/Android 저장·공유 실기기 BLOCKED. 내보내기 권한은 화면 게이트(조회 RLS가 실질 통제)

### [ ] OPS-108 로딩·빈 상태·오류 UX 통일
- 우선순위 P2 · 상태 **IN_PROGRESS** · 완료일 — · 커밋 990d4ffd · 운영 미반영
- 필요 이유: 실패가 '없음'으로 보임 · 기존 코드: 회원·매출 화면 · Issue/PR: #364 #365
- 선행: — · 변경 범위: 앱 · SQL: NO · 위험: 낮음
- 완료 조건: 조회 실패 시 재시도 · 남은 제한: 회원·매출만. 수업 화면은 #358·#360 소유라 보류

### [x] OPS-109 검색·상세 개인정보 권한 일관성
- 우선순위 P1 · 상태 **PR_OPEN** · 완료일 2027-01-03 · 커밋 990d4ffd · 운영 미반영
- 필요 이유: 메모 타 센터 조회 가능 · 기존 코드: lib/memberMemos.ts · Issue/PR: #364
- 선행: — · 변경 범위: 앱 · SQL: NO · 위험: 개인정보
- 완료 조건: 메모 조회 센터 한정 · 남은 제한: 전화 마스킹은 기존 RPC(fetch_member_phones_safe) 유지

### [ ] OPS-110 모바일 관리자 작업 흐름 단축
- 우선순위 P2 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: 현장 업무는 휴대폰 · 기존 코드: 회원·수업 화면 · Issue/PR: —
- 선행: OPS-101~109, #347 · 변경 범위: 앱 · SQL: NO · 위험: 낮음
- 완료 조건: 단계 수 전후 비교 · 남은 제한: 실기기 관찰 필요

## Phase 2 — 기존 센터 데이터 이전
Sprint Batch: Batch C(201~204) / D(205~208,211,212) / E(209,210)

### [ ] OPS-201 앱 미가입 회원 정식 등록
- 우선순위 P0 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 1a877b8b · 운영 미반영
- 필요 이유: 미가입자는 예약·출석·수강권 관리 불가 · 기존 코드: profiles/accounts/center_members · Issue/PR: #368
- 선행: DEC-001 · 변경 범위: SQL+앱 · SQL: YES · 위험: 가짜 계정 금지, RLS 영향
- 완료 조건: 격리 PG에서 기존 사용자 권한 불변 + 미가입 회원 예약·지급 · 남은 제한: SQL 초안·격리 테스트만. 회원 화면의 등록·전화 표시 UI 없음

### [ ] OPS-202 잠재고객 → 정식 회원 전환
- 우선순위 P1 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 1a877b8b · 운영 미반영
- 필요 이유: 현재 '전환'은 상태 표시만 · 기존 코드: lib/leads.ts · Issue/PR: #368
- 선행: OPS-201 · 변경 범위: SQL+앱 · SQL: YES · 위험: 중복 생성
- 완료 조건: 전환 1회만 회원 생성 · 남은 제한: 서버 함수만(register_offline_member p_lead_id). UI 없음

### [ ] OPS-203 중복 방지·병합 설계
- 우선순위 P1 · 상태 **DESIGNING** · 완료일 — · 커밋 1a877b8b · 운영 미반영
- 필요 이유: 가족 동일 번호, 재가져오기 · 기존 코드: center_members UNIQUE(center,profile) · Issue/PR: #368
- 선행: OPS-201, DEC-002 · 변경 범위: 설계 · SQL: YES(후속) · 위험: 오병합 = 타인 이력 노출
- 완료 조건: 후보 표시만, 자동 병합 없음 · 남은 제한: 중복 후보 표시까지. 병합 기능 없음

### [ ] OPS-204 추후 가입 시 안전한 계정 연결
- 우선순위 P0 · 상태 **APPROVAL_REQUIRED** · 완료일 — · 커밋 1a877b8b · 운영 미반영
- 필요 이유: 이력 이어쓰기 · 기존 코드: phone 인증, claim RPC · Issue/PR: #368
- 선행: OPS-201, DEC-003 · 변경 범위: SQL+앱 · SQL: YES · 위험: 계정 탈취
- 완료 조건: 검증된 전화+관리자 승인, 중복 연결 거부, 감사 이력 · 남은 제한: link_offline_member 초안·테스트 완료, DEC-003 승인 필요. UI 없음

### [ ] OPS-205 가져오기 CSV 템플릿
- 우선순위 P1 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 1a877b8b·0e5576fd · 운영 미반영
- 필요 이유: 입력 형식 통일 · 기존 코드: lib/csv.ts · Issue/PR: #368 #371
- 선행: OPS-107 · 변경 범위: 앱 · SQL: NO · 위험: 낮음
- 완료 조건: 템플릿 왕복 파싱 · 남은 제한: 브라우저 동작·서버 연동 NOT_TESTED. CSV 만(XLSX 없음), 한 번에 500명

### [ ] OPS-206 회원 일괄 가져오기
- 우선순위 P0 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 1a877b8b·0e5576fd · 운영 미반영
- 필요 이유: 수백 명 수기 등록 불가 · 기존 코드: 신규 RPC · Issue/PR: #368 #371
- 선행: OPS-201 · 변경 범위: SQL+앱 · SQL: YES · 위험: 중복·부분 실패
- 완료 조건: 30/100/300/1000명, 재실행 중복 0 · 남은 제한: 브라우저 동작·서버 연동 NOT_TESTED. CSV 만(XLSX 없음), 한 번에 500명

### [ ] OPS-207 검증·미리보기
- 우선순위 P0 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 1a877b8b·0e5576fd · 운영 미반영
- 필요 이유: 실행 전 오류 발견 · 기존 코드: 신규 순수 파서 · Issue/PR: #368 #371
- 선행: OPS-205 · 변경 범위: 앱 · SQL: NO · 위험: 잘못된 값
- 완료 조건: 행 단위 오류 테스트 · 남은 제한: 브라우저 동작·서버 연동 NOT_TESTED. CSV 만(XLSX 없음), 한 번에 500명

### [ ] OPS-208 오류 행 분리·재시도
- 우선순위 P1 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 1a877b8b·0e5576fd · 운영 미반영
- 필요 이유: 일부 실패 복구 · 기존 코드: 가져오기 RPC · Issue/PR: #368 #371
- 선행: OPS-206 · 변경 범위: SQL+앱 · SQL: YES · 위험: 중복
- 완료 조건: 재시도 멱등 · 남은 제한: 브라우저 동작·서버 연동 NOT_TESTED. CSV 만(XLSX 없음), 한 번에 500명

### [ ] OPS-209 수강권 상품 매핑
- 우선순위 P1 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 1a877b8b·0e5576fd · 운영 미반영
- 필요 이유: 기존 상품명 ≠ 모하빗 상품 · 기존 코드: products · Issue/PR: #368 #371
- 선행: OPS-206 · 변경 범위: 앱 · SQL: NO · 위험: 잘못된 예약 조건
- 완료 조건: 미매핑 행 실행 불가 · 남은 제한: 브라우저 동작·서버 연동 NOT_TESTED. CSV 만(XLSX 없음), 한 번에 500명

### [ ] OPS-210 수강권·잔여 횟수 이전
- 우선순위 P0 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 1a877b8b·0e5576fd · 운영 미반영
- 필요 이유: 이전의 핵심 · 기존 코드: memberships (manager_grant_product 는 결제를 생성하므로 재사용 금지) · Issue/PR: #368 #371
- 선행: OPS-201, DEC-004 · 변경 범위: SQL+앱 · SQL: YES · 위험: 매출 중복, 판매 한도 트리거
- 완료 조건: payments/orders/points 증가 0, 중복 이전 0 · 남은 제한: DEC-004 승인 필요. 중복 판정은 이전분끼리만

### [ ] OPS-211 작업 이력·중복 실행 방지
- 우선순위 P0 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 1a877b8b · 운영 미반영
- 필요 이유: 감사·재실행 안전 · 기존 코드: 신규 import 테이블 · Issue/PR: #368
- 선행: OPS-206 · 변경 범위: SQL · SQL: YES · 위험: GRANT/RLS 누락
- 완료 조건: request key 재호출 동일 결과 · 남은 제한: request_key 멱등·작업 이력. 두 연결 병렬 경합 NOT_TESTED

### [ ] OPS-212 이전 지원 마법사
- 우선순위 P2 · 상태 **IN_PROGRESS** · 완료일 — · 커밋 0e5576fd · 운영 미반영
- 필요 이유: 순서 안내 · 기존 코드: 신규 화면(기본 OFF) · Issue/PR: #371
- 선행: OPS-205~211 · 변경 범위: 앱 · SQL: NO · 위험: 낮음
- 완료 조건: 게이트 OFF 시 미노출 · 남은 제한: 단일 화면 수준. 단계형 마법사 아님

## Phase 3 — 수강권 관리 고도화
Sprint Batch: Batch F(301~303) / G(304) / H(305~307)

### [ ] OPS-301 관리자 잔여 횟수 조정
- 우선순위 P0 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 c2df077f·40bbb619 · 운영 미반영
- 필요 이유: 오차 정정 수단 없음 · 기존 코드: memberships.remaining_count · Issue/PR: #367
- 선행: DEC-005 · 변경 범위: SQL+앱 · SQL: YES · 위험: 음수·동시성
- 완료 조건: RPC + 병렬 테스트 · 남은 제한: SQL 초안·격리 테스트만. 화면 없음, DEC-005~007 승인 필요

### [ ] OPS-302 잔여 횟수 변경 감사 이력
- 우선순위 P0 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 c2df077f·40bbb619 · 운영 미반영
- 필요 이유: 누가 왜 바꿨는지 · 기존 코드: 신규 ledger · Issue/PR: #367
- 선행: OPS-301 · 변경 범위: SQL · SQL: YES · 위험: 이력 위변조
- 완료 조건: 클라이언트 직접 쓰기 불가 · 남은 제한: SQL 초안·격리 테스트만. 화면 없음, DEC-005~007 승인 필요

### [ ] OPS-303 조정 사유·담당자
- 우선순위 P0 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 c2df077f·40bbb619 · 운영 미반영
- 필요 이유: 분쟁 대응 · 기존 코드: ledger · Issue/PR: #367
- 선행: OPS-301 · 변경 범위: SQL · SQL: YES · 위험: —
- 완료 조건: 사유 필수 · 남은 제한: SQL 초안·격리 테스트만. 화면 없음, DEC-005~007 승인 필요

### [ ] OPS-304 잘못 지급한 수강권 회수
- 우선순위 P0 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 c2df077f·40bbb619 · 운영 미반영
- 필요 이유: 오지급 정정(환불 아님) · 기존 코드: memberships.status, 환불 RPC · Issue/PR: #367
- 선행: DEC-006 · 변경 범위: SQL+앱 · SQL: YES · 위험: 결제·예약 기록 훼손
- 완료 조건: 하드 삭제 없음, 결제 연결 건 거부 · 남은 제한: SQL 초안·격리 테스트만. 화면 없음, DEC-005~007 승인 필요

### [ ] OPS-305 개별 수강권 일시 정지
- 우선순위 P1 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 c2df077f·40bbb619 · 운영 미반영
- 필요 이유: 장기 결석 처리 · 기존 코드: memberships.paused_from/until, status paused(컬럼만 존재) · Issue/PR: #367
- 선행: DEC-007 · 변경 범위: SQL+앱 · SQL: YES · 위험: 이중 연장
- 완료 조건: 회원 휴면과 중복 연장 0 · 남은 제한: SQL 초안·격리 테스트만. 화면 없음, DEC-005~007 승인 필요

### [ ] OPS-306 정지 해제
- 우선순위 P1 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 c2df077f·40bbb619 · 운영 미반영
- 필요 이유: 재개 · 기존 코드: 위와 같음 · Issue/PR: #367
- 선행: OPS-305 · 변경 범위: SQL+앱 · SQL: YES · 위험: 반복 호출
- 완료 조건: 멱등 · 남은 제한: SQL 초안·격리 테스트만. 화면 없음, DEC-005~007 승인 필요

### [ ] OPS-307 만료일·정지 기간 정합성
- 우선순위 P1 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 c2df077f·40bbb619 · 운영 미반영
- 필요 이유: 휴면 연장과 겹침 · 기존 코드: extend_passes_after_dormant · Issue/PR: #367
- 선행: OPS-305 · 변경 범위: SQL · SQL: YES · 위험: 이중 연장
- 완료 조건: 겹침 테스트 · 남은 제한: SQL 초안·격리 테스트만. 화면 없음, DEC-005~007 승인 필요

### [ ] OPS-308 만료 예정 관리 화면
- 우선순위 P2 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: 재등록 유도 · 기존 코드: 알림 규칙 membership_expiring 존재, 화면 없음 · Issue/PR: —
- 선행: — · 변경 범위: 앱 · SQL: NO · 위험: 낮음
- 완료 조건: 기간 필터 정확(KST) · 남은 제한: 미구현

### [ ] OPS-309 잔여 부족 회원 조회
- 우선순위 P2 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: 재등록 유도 · 기존 코드: 알림 규칙 count_low 존재, 화면 없음 · Issue/PR: —
- 선행: — · 변경 범위: 앱 · SQL: NO · 위험: 낮음
- 완료 조건: 임계값 필터 · 남은 제한: 대표 수강권만 목록에 있음

### [ ] OPS-310 회원별 수강권 변경 이력
- 우선순위 P1 · 상태 **IN_PROGRESS** · 완료일 — · 커밋 c2df077f·40bbb619 · 운영 미반영
- 필요 이유: 감사 · 기존 코드: membership_expiry_extensions(연장만) · Issue/PR: #367
- 선행: OPS-302 · 변경 범위: SQL+앱 · SQL: YES · 위험: —
- 완료 조건: 연장·조정·정지·회수 통합 · 남은 제한: 감사 장부(membership_adjustments)만. 조회 화면 없음

### [ ] OPS-311 재등록 간소화
- 우선순위 P2 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: 반복 입력 · 기존 코드: 지급 시트 · Issue/PR: —
- 선행: OPS-106 · 변경 범위: 앱 · SQL: NO · 위험: 중복 지급
- 완료 조건: 이전 상품 기본 선택 · 남은 제한: 미구현

## Phase 4 — 예약·출석·수업 편의
Sprint Batch: Batch K(407,408)

### [x] OPS-401 오늘 수업 빠른 조회
- 우선순위 P2 · 상태 **MERGED** · 완료일 기존 · 커밋 — · 운영 main 포함(배포·운영 검증 이 문서에서 미확인)
- 필요 이유: 매일 확인 · 기존 코드: manager 홈 fetchTodayClasses · Issue/PR: —
- 선행: — · 변경 범위: — · SQL: NO · 위험: —
- 완료 조건: 기존 구현 · 남은 제한: —

### [ ] OPS-402 출석 미처리 수업 표시
- 우선순위 P1 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: 누락 방지 · 기존 코드: reservations.status · Issue/PR: #358(출석 정합성) — IN_PROGRESS_OTHER_SESSION 병합 후
- 선행: #358 · 변경 범위: 앱 · SQL: NO · 위험: —
- 완료 조건: 지난 수업의 confirmed 건수 · 남은 제한: 미구현

### [ ] OPS-403 출석 일괄 처리 후보
- 우선순위 P2 · 상태 **DEFERRED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: 대인원 수업 · 기존 코드: setAttendance(건별) · Issue/PR: #358
- 선행: #358 · 변경 범위: SQL+앱 · SQL: YES · 위험: 잘못된 일괄 차감
- 완료 조건: 미리보기·오류 행 · 남은 제한: 건별만

### [ ] OPS-404 회원별 예약·출석 이력 검색
- 우선순위 P2 · 상태 **NOT_STARTED** · 완료일 — · 커밋 990d4ffd · 운영 미반영
- 필요 이유: 문의 대응 · 기존 코드: 회원 상세(최근 20건) · Issue/PR: #364
- 선행: OPS-103 · 변경 범위: 앱 · SQL: NO · 위험: —
- 완료 조건: 기간 검색 · 남은 제한: 20건 제한

### [ ] OPS-405 예약자·대기자 조회 개선
- 우선순위 P2 · 상태 **IN_PROGRESS** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: 명단 확인 · 기존 코드: classes 화면 · Issue/PR: #360 — IN_PROGRESS_OTHER_SESSION
- 선행: #360 · 변경 범위: 앱 · SQL: NO · 위험: —
- 완료 조건: 타 세션 결과 확인 · 남은 제한: —

### [x] OPS-406 반복 수업 복사·수정 UX
- 우선순위 P3 · 상태 **MERGED** · 완료일 기존 · 커밋 — · 운영 main 포함(배포·운영 검증 이 문서에서 미확인)
- 필요 이유: 시간표 입력 · 기존 코드: planCopyByWeekday 등 · Issue/PR: —
- 선행: — · 변경 범위: — · SQL: NO · 위험: —
- 완료 조건: 기존 구현 · 남은 제한: UX 개선 여부는 피드백 후

### [ ] OPS-407 일정 변경 영향 회원 미리보기
- 우선순위 P1 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: 통보 누락 · 기존 코드: update_class_safe(알림 없음) · Issue/PR: —
- 선행: #358·#360 · 변경 범위: SQL+앱 · SQL: YES · 위험: —
- 완료 조건: 대상 중복 제거 · 남은 제한: 미구현

### [ ] OPS-408 일정 변경 앱 내 안내
- 우선순위 P1 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 265a16d7 · 운영 미반영
- 필요 이유: 헛걸음 방지 · 기존 코드: classes 트리거 없음, notifications · Issue/PR: #372
- 선행: OPS-407 · 변경 범위: SQL · SQL: YES · 위험: 중복·실패 거래 알림
- 완료 조건: 시간·장소 변경 시에만, 롤백 시 0건 · 남은 제한: SQL 초안·격리 테스트만. 실제 발송 NOT_TESTED

### [x] OPS-409 정원·예약률 표시
- 우선순위 P3 · 상태 **MERGED** · 완료일 기존 · 커밋 — · 운영 main 포함(배포·운영 검증 이 문서에서 미확인)
- 필요 이유: 운영 판단 · 기존 코드: 수업 목록 n/N · Issue/PR: —
- 선행: — · 변경 범위: — · SQL: NO · 위험: —
- 완료 조건: 기존 n/N 표시 · 남은 제한: 예약률 통계는 OPS-705

### [ ] OPS-410 운영 캘린더 개선
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: — · 기존 코드: classes 월 캘린더(존재) · Issue/PR: #360
- 선행: — · 변경 범위: 앱 · SQL: NO · 위험: —
- 완료 조건: 피드백 후 · 남은 제한: —

### [ ] OPS-411 반복 예약·고정반 UX
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: 고정반 · 기존 코드: auto_book_membership, bound_day_of_week · Issue/PR: —
- 선행: — · 변경 범위: 앱 · SQL: NO · 위험: 자동 차감
- 완료 조건: 피드백 후 · 남은 제한: 기능 자체는 존재

## Phase 5 — 매출·장부
Sprint Batch: Batch J(507~512)

### [x] OPS-501 매출 조회 UX
- 우선순위 P2 · 상태 **PR_OPEN** · 완료일 2027-01-03 · 커밋 7ddc82bb · 운영 미반영
- 필요 이유: 늦은 응답이 화면을 덮음 · 기존 코드: sales 화면 · Issue/PR: #365
- 선행: — · 변경 범위: 앱 · SQL: NO · 위험: —
- 완료 조건: 최신 요청만 반영 · 남은 제한: 그 밖의 UX는 미착수

### [x] OPS-502 날짜·월별 조회
- 우선순위 P3 · 상태 **MERGED** · 완료일 기존 · 커밋 — · 운영 main 포함(배포·운영 검증 이 문서에서 미확인)
- 필요 이유: — · 기존 코드: sales 기간 선택, manager_dashboard_summary · Issue/PR: —
- 선행: — · 변경 범위: — · SQL: NO · 위험: —
- 완료 조건: 기존 · 남은 제한: —

### [ ] OPS-503 상품별 매출
- 우선순위 P2 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: — · 기존 코드: drill(수단·구분·회원) · Issue/PR: —
- 선행: — · 변경 범위: 앱 · SQL: NO · 위험: —
- 완료 조건: 상품 축 합계 일치 · 남은 제한: 상품별 없음

### [x] OPS-504 미수금 조회·회수
- 우선순위 P3 · 상태 **MERGED** · 완료일 기존 · 커밋 — · 운영 main 포함(배포·운영 검증 이 문서에서 미확인)
- 필요 이유: — · 기존 코드: collectUnpaidPayment · Issue/PR: —
- 선행: — · 변경 범위: — · SQL: NO · 위험: —
- 완료 조건: 기존 · 남은 제한: —

### [ ] OPS-505 직접결제 정정 흐름
- 우선순위 P2 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: 오입력 정정 · 기존 코드: payments(update 권한 존재, UI 없음) · Issue/PR: —
- 선행: DEC-008 · 변경 범위: SQL+앱 · SQL: YES · 위험: 매출 위변조
- 완료 조건: 전후 금액·사유·담당 보존 · 남은 제한: 미구현

### [x] OPS-506 직원 접근 권한 확인
- 우선순위 P1 · 상태 **MERGED** · 완료일 기존 · 커밋 — · 운영 main 포함(배포·운영 검증 이 문서에서 미확인)
- 필요 이유: — · 기존 코드: permissions, has_permission · Issue/PR: —
- 선행: — · 변경 범위: — · SQL: NO · 위험: —
- 완료 조건: 기존 · 남은 제한: —

### [x] OPS-507 매출 CSV 개선
- 우선순위 P1 · 상태 **PR_OPEN** · 완료일 2027-01-03 · 커밋 7ddc82bb · 운영 미반영
- 필요 이유: 장부 정확성 · 기존 코드: lib/sales.ts · Issue/PR: #365
- 선행: — · 변경 범위: 앱 · SQL: NO · 위험: —
- 완료 조건: 직접결제 열·라벨 · 남은 제한: —

### [ ] OPS-508 예약 명단 CSV
- 우선순위 P1 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 7ddc82bb · 운영 미반영
- 필요 이유: 일별 명단 · 기존 코드: lib/csv.ts · Issue/PR: #373
- 선행: OPS-107 · 변경 범위: 앱 · SQL: NO · 위험: 개인정보
- 완료 조건: 전량 페이지네이션·권한 마스킹 · 남은 제한: 기간별 예약 명단·상태. 브라우저 NOT_TESTED, 기본 OFF

### [ ] OPS-509 출석 장부 CSV
- 우선순위 P1 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: 정산·증빙 · 기존 코드: reservations · Issue/PR: #373
- 선행: OPS-508 · 변경 범위: 앱 · SQL: NO · 위험: 개인정보
- 완료 조건: 합계 정합 · 남은 제한: 예약·출석 장부에 통합. 브라우저 NOT_TESTED

### [ ] OPS-510 수강권 현황 CSV
- 우선순위 P1 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 7ddc82bb · 운영 미반영
- 필요 이유: 보유 전체 확인 · 기존 코드: memberships · Issue/PR: #373
- 선행: OPS-107 · 변경 범위: 앱 · SQL: NO · 위험: 개인정보
- 완료 조건: 수강권 행 단위 · 남은 제한: 잔여·만료까지 일수. 브라우저 NOT_TESTED

### [ ] OPS-511 수강권 변경 이력 출력
- 우선순위 P2 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: 감사 · 기존 코드: ledger · Issue/PR: —
- 선행: OPS-302 · 변경 범위: 앱 · SQL: NO · 위험: —
- 완료 조건: — · 남은 제한: 미구현

### [ ] OPS-512 월별 운영 장부 통합
- 우선순위 P2 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: 월말 마감 · 기존 코드: — · Issue/PR: —
- 선행: OPS-508~511 · 변경 범위: 앱 · SQL: NO · 위험: —
- 완료 조건: 합계 대조 · 남은 제한: 미구현

### [ ] OPS-513 매출·수강권·주문 불일치 진단
- 우선순위 P2 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: 정합성 · 기존 코드: tests/sql business-integrity 진단(개발용) · Issue/PR: —
- 선행: — · 변경 범위: SQL+앱 · SQL: YES · 위험: —
- 완료 조건: 읽기 전용 · 남은 제한: 관리자 화면 없음

## Phase 6 — CRM
Sprint Batch: Batch I(602,603)

### [x] OPS-601 회원 상태별 통합 관리
- 우선순위 P3 · 상태 **MERGED** · 완료일 기존 · 커밋 — · 운영 main 포함(배포·운영 검증 이 문서에서 미확인)
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 회원 화면·leads·member_memos · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-602 회원 등급 일괄 변경
- 우선순위 P3 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 회원 화면·leads·member_memos · Issue/PR: #374
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 기본 OFF, 브라우저 NOT_TESTED, 등급 되돌리기만

### [ ] OPS-603 회원 상태 일괄 변경
- 우선순위 P3 · 상태 **IMPLEMENTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 회원 화면·leads·member_memos · Issue/PR: #374
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 기본 OFF, 브라우저 NOT_TESTED, 상태 되돌리기 없음

### [ ] OPS-604 상담 이력 개선
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 회원 화면·leads·member_memos · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-605 메모 이력 검색
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 회원 화면·leads·member_memos · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-606 최근 방문 조회
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 회원 화면·leads·member_memos · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-607 미방문 조회
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 회원 화면·leads·member_memos · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-608 만료 예정 조회
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 회원 화면·leads·member_memos · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-609 재등록 대상 조회
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 회원 화면·leads·member_memos · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-610 회원 타임라인 검토
- 우선순위 P3 · 상태 **DEFERRED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 회원 화면·leads·member_memos · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-611 업무 메모·후속 조치
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 회원 화면·leads·member_memos · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-612 필터 저장 검토
- 우선순위 P3 · 상태 **DEFERRED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 회원 화면·leads·member_memos · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

## Phase 7 — 통계
Sprint Batch: —

### [ ] OPS-701 활성 회원 수
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: manager_dashboard_summary, class_revenue RPC · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-702 신규·재등록 추이
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: manager_dashboard_summary, class_revenue RPC · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-703 만료·휴면 추이
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: manager_dashboard_summary, class_revenue RPC · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-704 예약 추이
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: manager_dashboard_summary, class_revenue RPC · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-705 수업별 예약률
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: manager_dashboard_summary, class_revenue RPC · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-706 출석·취소·노쇼율
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: manager_dashboard_summary, class_revenue RPC · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-707 요일·시간대 이용
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: manager_dashboard_summary, class_revenue RPC · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-708 인기 수업
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: manager_dashboard_summary, class_revenue RPC · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-709 상품별 이용
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: manager_dashboard_summary, class_revenue RPC · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-710 만료 예정 현황
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: manager_dashboard_summary, class_revenue RPC · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [x] OPS-711 미수금 현황
- 우선순위 P3 · 상태 **MERGED** · 완료일 기존 · 커밋 — · 운영 main 포함(배포·운영 검증 이 문서에서 미확인)
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: manager_dashboard_summary, class_revenue RPC · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-712 월간 요약
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: manager_dashboard_summary, class_revenue RPC · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

## Phase 8 — 회원 앱
Sprint Batch: —

### [x] OPS-801 보유 수강권·잔여 표시
- 우선순위 P3 · 상태 **MERGED** · 완료일 기존 · 커밋 — · 운영 main 포함(배포·운영 검증 이 문서에서 미확인)
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: mypage, my-reservations, reservation, purchases · Issue/PR: —
- 선행: OPS-408 등 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [x] OPS-802 다음 예약 확인
- 우선순위 P3 · 상태 **MERGED** · 완료일 기존 · 커밋 — · 운영 main 포함(배포·운영 검증 이 문서에서 미확인)
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: mypage, my-reservations, reservation, purchases · Issue/PR: —
- 선행: OPS-408 등 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [x] OPS-803 예약·출석 이력
- 우선순위 P3 · 상태 **MERGED** · 완료일 기존 · 커밋 — · 운영 main 포함(배포·운영 검증 이 문서에서 미확인)
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: mypage, my-reservations, reservation, purchases · Issue/PR: —
- 선행: OPS-408 등 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [x] OPS-804 취소 마감 안내
- 우선순위 P3 · 상태 **MERGED** · 완료일 기존 · 커밋 — · 운영 main 포함(배포·운영 검증 이 문서에서 미확인)
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: mypage, my-reservations, reservation, purchases · Issue/PR: —
- 선행: OPS-408 등 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [x] OPS-805 만료·사용 조건 안내
- 우선순위 P3 · 상태 **MERGED** · 완료일 기존 · 커밋 — · 운영 main 포함(배포·운영 검증 이 문서에서 미확인)
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: mypage, my-reservations, reservation, purchases · Issue/PR: —
- 선행: OPS-408 등 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [x] OPS-806 대기 상태 확인
- 우선순위 P3 · 상태 **MERGED** · 완료일 기존 · 커밋 — · 운영 main 포함(배포·운영 검증 이 문서에서 미확인)
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: mypage, my-reservations, reservation, purchases · Issue/PR: —
- 선행: OPS-408 등 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-807 공지 접근성
- 우선순위 P3 · 상태 **INVESTIGATING** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: mypage, my-reservations, reservation, purchases · Issue/PR: —
- 선행: OPS-408 등 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-808 일정 변경 안내
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: mypage, my-reservations, reservation, purchases · Issue/PR: —
- 선행: OPS-408 등 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-809 자주 가는 센터·수업
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: mypage, my-reservations, reservation, purchases · Issue/PR: —
- 선행: OPS-408 등 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [x] OPS-810 복수 센터 수강권 구분
- 우선순위 P3 · 상태 **MERGED** · 완료일 기존 · 커밋 — · 운영 main 포함(배포·운영 검증 이 문서에서 미확인)
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: mypage, my-reservations, reservation, purchases · Issue/PR: —
- 선행: OPS-408 등 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-811 직접결제 주문 상태
- 우선순위 P3 · 상태 **INVESTIGATING** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: mypage, my-reservations, reservation, purchases · Issue/PR: —
- 선행: OPS-408 등 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-812 예약 실패·재시도 UX
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: mypage, my-reservations, reservation, purchases · Issue/PR: —
- 선행: OPS-408 등 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

## Phase 9 — 다중 센터·직원
Sprint Batch: —

### [x] OPS-901 센터 전환 UX
- 우선순위 P3 · 상태 **MERGED** · 완료일 기존 · 커밋 — · 운영 main 포함(배포·운영 검증 이 문서에서 미확인)
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: center-switcher, staff, permissions · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-902 센터 전환 데이터 격리
- 우선순위 P3 · 상태 **IN_PROGRESS** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: center-switcher, staff, permissions · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-903 센터별 담당 수업
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: center-switcher, staff, permissions · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-904 직원별 업무 화면
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: center-switcher, staff, permissions · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [x] OPS-905 권한별 메뉴 일관성
- 우선순위 P3 · 상태 **MERGED** · 완료일 기존 · 커밋 — · 운영 main 포함(배포·운영 검증 이 문서에서 미확인)
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: center-switcher, staff, permissions · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-906 직원 변경 감사
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: center-switcher, staff, permissions · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-907 강사별 일정
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: center-switcher, staff, permissions · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-908 복수 센터 통계 설계
- 우선순위 P3 · 상태 **DEFERRED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: center-switcher, staff, permissions · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-909 설정 복사·템플릿
- 우선순위 P3 · 상태 **DEFERRED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: center-switcher, staff, permissions · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-910 오너 업무 요약
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: center-switcher, staff, permissions · Issue/PR: —
- 선행: Phase 1~3 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

## Phase 10 — 통합 검증
Sprint Batch: —

### [ ] OPS-1001 신규 센터 설정 시나리오
- 우선순위 P3 · 상태 **IN_PROGRESS** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 파일럿 QA(#362) — 일부 IN_PROGRESS_OTHER_SESSION · Issue/PR: —
- 선행: Phase 1~5 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-1002 데이터 이전 시나리오
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 파일럿 QA(#362) — 일부 IN_PROGRESS_OTHER_SESSION · Issue/PR: —
- 선행: Phase 1~5 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-1003 30명 운영
- 우선순위 P3 · 상태 **IN_PROGRESS** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 파일럿 QA(#362) — 일부 IN_PROGRESS_OTHER_SESSION · Issue/PR: —
- 선행: Phase 1~5 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-1004 100명 운영
- 우선순위 P3 · 상태 **IN_PROGRESS** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 파일럿 QA(#362) — 일부 IN_PROGRESS_OTHER_SESSION · Issue/PR: —
- 선행: Phase 1~5 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-1005 300명 운영
- 우선순위 P3 · 상태 **IN_PROGRESS** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 파일럿 QA(#362) — 일부 IN_PROGRESS_OTHER_SESSION · Issue/PR: —
- 선행: Phase 1~5 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-1006 1,000명 검증
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 파일럿 QA(#362) — 일부 IN_PROGRESS_OTHER_SESSION · Issue/PR: —
- 선행: Phase 1~5 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-1007 동시 사용
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 파일럿 QA(#362) — 일부 IN_PROGRESS_OTHER_SESSION · Issue/PR: —
- 선행: Phase 1~5 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-1008 정합성
- 우선순위 P3 · 상태 **IN_PROGRESS** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 파일럿 QA(#362) — 일부 IN_PROGRESS_OTHER_SESSION · Issue/PR: —
- 선행: Phase 1~5 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-1009 권한 접근
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 파일럿 QA(#362) — 일부 IN_PROGRESS_OTHER_SESSION · Issue/PR: —
- 선행: Phase 1~5 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-1010 iOS 실기기
- 우선순위 P3 · 상태 **BLOCKED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 파일럿 QA(#362) — 일부 IN_PROGRESS_OTHER_SESSION · Issue/PR: —
- 선행: Phase 1~5 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-1011 Android 실기기
- 우선순위 P3 · 상태 **BLOCKED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 파일럿 QA(#362) — 일부 IN_PROGRESS_OTHER_SESSION · Issue/PR: —
- 선행: Phase 1~5 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-1012 느린 네트워크
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 파일럿 QA(#362) — 일부 IN_PROGRESS_OTHER_SESSION · Issue/PR: —
- 선행: Phase 1~5 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-1013 피드백 수집
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 파일럿 QA(#362) — 일부 IN_PROGRESS_OTHER_SESSION · Issue/PR: —
- 선행: Phase 1~5 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-1014 불편 우선순위
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 파일럿 QA(#362) — 일부 IN_PROGRESS_OTHER_SESSION · Issue/PR: —
- 선행: Phase 1~5 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사

### [ ] OPS-1015 파일럿 후속
- 우선순위 P3 · 상태 **NOT_STARTED** · 완료일 — · 커밋 — · 운영 미반영
- 필요 이유: Phase 6~10 — 승인 범위 밖, 설계 후보 · 기존 코드: 파일럿 QA(#362) — 일부 IN_PROGRESS_OTHER_SESSION · Issue/PR: —
- 선행: Phase 1~5 · 변경 범위: 미정 · SQL: 미정 · 위험: 착수 시 평가
- 완료 조건: 착수 시 정의 · 남은 제한: 상세는 착수 시 조사
