# DB 스키마 드리프트 검사 도구 (2027-01-02)

운영과 CI 격리 baseline 의 차이를 **저장된 스냅샷 JSON 끼리** 비교한다. 비교 단계에는 운영 접속이 필요 없다. 스냅샷 생성 단계만 읽기 전용 SELECT 를 쓴다.

## 구성
| 파일 | 역할 |
|---|---|
| `scripts/schema-drift/snapshot.sql` | 카탈로그 스냅샷(SELECT 한 문장): 테이블·컬럼·뷰·제약·인덱스·트리거·정책(public+storage)·함수(본문 md5·SECURITY DEFINER·search_path·소유자·ACL)·테이블/컬럼 GRANT·enum·확장. 데이터 행·PII 없음 |
| `scripts/schema-drift/loadBaselinePglite.mjs`, `snapshotPglite.mjs` | baseline(+델타)을 PGlite 에 적재해 같은 스냅샷 생성 (Docker 불필요) |
| `scripts/schema-drift/compare.mjs` | 함수·정책 본문 정규화(공백, `public.` 접두, ACL 순서, ACL NULL=기본) 후 운영에만/baseline에만/정의 상이 분류 |
| `scripts/schema-drift/checks.mjs` | 스냅샷 단독 보안 점검: search_path 미고정 SECURITY DEFINER, anon 쓰기 GRANT, anon/PUBLIC 실행 가능 SECURITY DEFINER 목록 |
| `scripts/schema-drift/drift.mjs` | 위를 묶은 보고서. `--fail-on-new` 로 새 차이 시 실패 |
| `scripts/schema-drift/known-differences.json` | 알려진(환경 고유) 차이. 현재: 확장 6개 |
| `tests/sql/schema-drift-tool.test.mjs` | 합성 스냅샷 단위 테스트 8개 |

## 실행
```
# 운영 스냅샷 (읽기 전용, 결과는 저장소 밖에 보관 — 비밀값은 없지만 운영 권한 상태가 담김)
supabase db query --linked -f scripts/schema-drift/snapshot.sql -o json > /path/outside/repo/prod.json
# baseline 스냅샷
node scripts/schema-drift/snapshotPglite.mjs /path/outside/repo/base.json
# 보고서
node scripts/schema-drift/drift.mjs /path/outside/repo/prod.json /path/outside/repo/base.json --out report.md
```
S2(#349) 이후의 정상 상태는 "새 차이 0, 알려진 차이 = 확장 6". 운영에 SQL 을 적용한 직후 실행해 baseline 델타 누락을 찾는다.

## 범위·한계
- 이미 적용된 마이그레이션 누락 감지: 운영 `supabase_migrations.schema_migrations` 기록은 일부 SQL 만 담고 있어(루트 `add_*/fix_*.sql` 다수는 기록 없음) 이름 기반 감지는 신뢰할 수 없다. 대신 **결과(카탈로그)** 를 비교해 누락을 잡는 방식으로 대체했다 — 새 SQL 적용 후 `prodOnly/changed` 로 나타난다.
- 미비교: 시퀀스·스키마 GRANT, 기본 권한, Storage 버킷 설정, Edge Function 코드.
- **정기 CI 에서 운영 연결을 쓰는 실행은 구현하지 않았다**(별도 승인 필요). CI 에 넣으려면 운영 읽기 전용 자격이 필요하므로 승인 전까지 수동 실행만.
- 운영 접속 정보는 저장소에 없다(`--linked` 는 로컬 CLI 링크 사용).

## #324(S1 조사 문서)와 #349(S2) 관계 — 2027-01-02
- #324 는 "운영 vs CI baseline" 차이를 **조사·기록한 S1 문서**이고, 그 차이를 실제로 없앤 것은 #349(S2)다. #324 의 차이 목록(테이블 12, 컬럼 106, 함수 127 등)은 #349 적용 후 **0(확장 6건 제외)** 으로 대체된다.
- #324 의 "공유 DEV 와 운영이 다르다"는 결론은 유효하다(S2 는 운영 기준이며 DEV 는 비교하지 않았다). `scripts/isolated/verifyBaselineParity.mjs`(DEV 대조)는 S2 이후 baseline 이 운영 기준이라 **DEV 와는 차이가 날 수 있다** — 이 스크립트의 기대값은 별도 정리가 필요하다(TODO).
- 병합 순서: #349 → #350. #350 은 #349 와 동일 스크립트 사본을 갖고 있어 #349 병합 후 충돌 없이 중복만 사라진다(이 브랜치는 #349 를 병합해 합본 테스트 19+개 통과 확인).
- 보고서·CI 로그에는 **키(객체 이름)와 개수만** 출력한다. 함수 본문·정책식 값은 출력하지 않는다(테스트로 고정).
