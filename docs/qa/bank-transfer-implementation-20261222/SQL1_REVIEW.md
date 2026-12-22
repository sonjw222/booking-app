# SQL 1번 상세 검토 — `add_center_deposit_accounts_20261211.sql` (rev2, 2026-12-22, 운영 SQL 미적용 · 읽기 전용 Precheck P1~P4 실행 완료)

**이 문서는 검토 자료다. 운영 Supabase 에서 실행하지 않았고, 승인 전에는 실행하지 않는다.** GitHub 에 보관하는 것(이 브랜치)과 Supabase 에 적용하는 것은 별개다. 이 SQL 은 신규 테이블·함수만 추가하며 앱이 호출하기 전까지 아무 기능도 켜지지 않는다.

## 0. rev2 에서 바뀐 것 (rev1 대비)
| # | 구분 | rev1 | rev2 |
|---|---|---|---|
| 1 | SECURITY DEFINER search_path | `set search_path = public` 고정(본문은 `public.` 한정) | 두 함수 모두 고정 + 본문 객체 전부 `public.`·`pg_catalog.`·`auth.` 한정. 판정 RPC 는 `''`, 등록 RPC 는 `public, pg_temp`(사유 §3) |
| 2 | 기존 객체 충돌 | `if not exists`/`create or replace`/`drop policy if exists` 만 믿고 재실행 가능하다고 가정 | **최초 적용 전용(strict)**: 테이블 또는 같은 이름 함수(시그니처 무관)가 이미 하나라도 있으면 DO 블록이 예외로 **중단**(부분 적용 없음, 기존 데이터·정의 보존). DDL 에도 덮어쓰기 구문이 없어 이중 방어. helper·역할·`public` CREATE 권한도 같은 블록에서 확인 |
| 3 | 기본 권한 | anon/authenticated 만 회수 | PUBLIC 포함 회수 후 필요한 것만 부여(Supabase default privileges 가 새 객체에 권한을 자동 부여하는 상황을 테스트로 모사) |
| 4 | 대기 주문 수 | 계좌가 바뀌면 이 센터의 pending 계좌이체 주문 **전부** | **변경 전 계좌로 안내된**(스냅샷 3컬럼이 변경 전 값과 같은) pending 주문만. SQL 2 컬럼이 3개 모두 없으면 0 |
| 5 | Precheck | 5개 항목 | P1(자동 판정 16행)·P2~P4(사람 확인)·**P5(helper 를 RPC 경로로 실제 호출)** |
| 6 | Verify | 6개 | 11개(컬럼 구조 정확 일치, 정책 정확히 1개, PUBLIC 포함 권한, search_path 설계값, 오버로드 없음 등) |
| 7 | Rollback | 무조건 삭제 | 데이터가 있으면 **확인 없이는 중단**, SQL 2 가 적용돼 있으면 중단 |

## 1. 대상
| 구분 | 내용 |
|---|---|
| 신규 테이블 | `public.center_deposit_accounts` — id, `center_id`(UNIQUE, centers 삭제 시 CASCADE), `bank_name`, `account_number`(숫자·공백·하이픈 형식 CHECK 5~40자), `account_holder_name`, `is_active`, `updated_by`(accounts, 삭제 시 SET NULL), `created_at`, `updated_at` |
| 신규 RPC | `upsert_center_deposit_account(center, bank, number, holder, is_active)` → json `{ok, pending_orders_with_old_account}`, `center_accepts_bank_transfer(center)` → boolean |
| 신규 RLS 정책 | `"입금계좌 관리자 조회"`(SELECT 1개). INSERT/UPDATE/DELETE 정책 없음 + PUBLIC·anon·authenticated 쓰기 권한 REVOKE |
| 기존 객체 변경 | **없음**(`centers`·`orders`·`payments`·`center_settlement_accounts`·기존 함수·트리거 불변) |
| 의존(기존 객체) | 함수 `_is_owner_of_center(uuid)`, `has_permission(uuid,text)`, `is_platform_admin()`, `my_account_id()`, 테이블 `centers`(+`status`), `accounts`, 역할 `anon`/`authenticated`/`service_role` — 없으면 DO 블록이 중단 |

## 2. 권한 모델 (오너·스태프·플랫폼 관리자·회원)
| 주체 | 테이블 직접 조회 | 등록·수정(RPC) | 사전 판정 RPC |
|---|---|---|---|
| 센터 오너 | O(자기 센터) | O | O |
| 스태프 + `facility.paymethod` | O(자기 센터) | O | O |
| 스태프(그 권한 없음) | **X**(0행) | **X**(42501) | O |
| 다른 센터 관리자 | **X** | **X** | O(해당 센터 boolean 만) |
| 플랫폼 관리자 | O(전체) | O(전체) | O |
| 일반 회원 | **X** | **X** | O(boolean 만) |
| 비로그인(anon) | **X**(테이블·함수 권한 자체 없음) | **X** | **X**(execute 없음) |
- `has_permission(center,'facility.paymethod')` 는 센터 정보 화면의 결제수단 변경 권한과 같은 키.
- 다른 센터 계좌 접근 방지는 테스트로 확인했다: 오너·스태프는 자기 센터 1행만 조회, 타 센터 수정(RPC·직접 UPDATE) 거부, 타 센터 계좌값 불변.

## 3. SECURITY DEFINER — 필요한 이유, 대안, search_path 결정
**필요한 이유**
- `upsert_center_deposit_account`: 쓰기 RLS 정책을 authenticated 에 열지 않고(직접 INSERT/UPDATE 차단) 권한 검사·형식 검증·변경 추적을 한 곳에서 하고, 스태프가 orders 전체를 못 보더라도 "안내받은 계좌가 바뀐 대기 주문 수"를 집계하기 위해서다.
- `center_accepts_bank_transfer`: 회원은 입금계좌 테이블을 읽을 수 없으므로(RLS) 존재 여부만 대신 확인해 boolean 으로 돌려준다.

**대안과 채택하지 않은 이유**
- SECURITY INVOKER + 쓰기 RLS 정책: 쓰기 경로가 테이블 정책으로 퍼지고, 대기 주문 집계 결과가 호출자의 orders 조회 권한에 따라 달라진다.
- 공개 뷰·`centers` 컬럼으로 계좌 노출: 승인 센터는 비로그인도 조회 가능하므로 계좌번호가 공개될 위험(기존 정산계좌 파일의 경고와 동일).

**search_path (Supabase 공식 가이드 기준)**
- Supabase 데이터베이스 린터 [0011 function_search_path_mutable](https://supabase.github.io/splinter/0011_function_search_path_mutable)은 SECURITY DEFINER 함수의 `search_path` 가 고정돼 있는지 검사하고, [Supabase 데이터베이스 함수 가이드](https://supabase.com/docs/guides/getting-started/ai-prompts/database-functions)는 `set search_path = ''` 와 본문의 완전 한정 이름을 권장한다. (이 환경에서는 공식 문서를 검색 결과 요약으로만 확인했다. 최종 적용 전 한 번 더 대조할 것.)
- `center_accepts_bank_transfer`: **`search_path = ''`** 적용(다른 함수를 부르지 않고 객체를 모두 `public.`/`auth.` 로 한정).
- `upsert_center_deposit_account`: **`search_path = public, pg_temp`** 적용 — `''` 를 쓰지 못한 이유:
  - 저장소의 `add_owner_center_subscription_actions.sql` 의 `_is_owner_of_center` 는 `language sql stable`(SECURITY DEFINER 아님, 자체 SET 없음)이고 본문이 `manager_centers`/`accounts` 를 스키마 없이 참조한다.
  - 함수에 `search_path` 가 설정돼 있지 않으면 호출자의 경로를 그대로 따르므로, `''` 로 고정한 RPC 가 이 helper 를 부르면 "relation manager_centers does not exist" 로 항상 실패한다(계좌 노출은 없지만 기능 불가). PGlite 로 재현해 확인했다.
  - 기존 helper 를 고치는 것은 이 SQL 의 범위가 아니므로(기존 객체 변경 금지), RPC 쪽 경로를 `public, pg_temp` 로 고정하고 본문은 전부 한정 이름을 쓴다. `pg_temp` 를 맨 뒤에 둬 임시 객체 바꿔치기를 막는다.
  - 이 선택의 안전 전제: **anon·authenticated·PUBLIC 이 `public` 스키마에 CREATE 할 수 없을 것.** SQL 의 DO 블록, Precheck P1, Verify 가 모두 이를 확인하고 하나라도 가능하면 중단/FAIL 이다.
  - 운영 helper 가 이미 스키마 한정·자체 SET 이면 추후 `''` 로 전환할 수 있다(Precheck P1·P3 로 확인).
- 호출 권한: 두 함수 모두 `revoke all ... from public, anon` 후 `authenticated`, `service_role` 에만 EXECUTE. anon 은 RPC 호출 자체가 거부된다(테스트 확인).

## 4. RLS·RPC 이중 방어 분석 (권한 확인이 실패하면 계좌번호가 나가는가?)
- **RLS(테이블)**: 정책식 `_is_owner_of_center OR has_permission OR is_platform_admin` 이 모두 false/NULL 이거나 함수가 오류를 내면 **행이 반환되지 않거나 쿼리가 실패**한다(기본 거부). 계정 행이 없는 로그인 사용자도 0행. 쓰기는 RLS 정책 자체가 없고 권한도 REVOKE.
- **RPC `upsert`**: 첫 단계에서 로그인·권한을 검사하고(`42501`), **반환값에 계좌 정보를 담지 않는다**(성공 여부와 대기 주문 수만). 오류 메시지에도 계좌번호를 넣지 않는다.
- **RPC `center_accepts_bank_transfer`**: boolean 만 반환한다(반환 컬럼 1개 확인). 승인된 센터 + 활성 계좌 + 로그인 사용자일 때만 true. 어떤 센터가 계좌이체를 받는지는 로그인 사용자에게 알려지지만 계좌·은행·예금주는 알려지지 않는다.
- **helper 가 동작하지 않는 상태(fail-closed)**: helper 가 RPC 경로에서 오류를 내면 등록 RPC 는 실패하고 데이터·노출은 없다(P5 테스트로 확인).
- **search_path 바꿔치기**: 호출자가 `search_path = evil, public` 으로 바꾸고 같은 이름 함수를 만들어도 권한 판정·저장값이 변하지 않는다(테스트 확인).

## 5. 주문 전 계좌번호 비공개 / 기존 정산계좌와의 격리
- 회원 role 은 이 테이블에 RLS 정책이 없어 주문 접수 **전**에는 계좌번호·은행·예금주를 조회할 수 없다. 사전 화면은 boolean 만 쓰고, 접수 후 본인 주문의 스냅샷(SQL 2)으로 보여준다.
- 정산계좌(`center_settlement_accounts`)는 별도 테이블·정책·RPC 로 건드리지도 읽지도 않는다. `centers` 에 컬럼을 추가하지 않는다. 로그·분석에는 계좌번호를 남기지 않는다(오류 메시지 포함).

## 6. 기존 객체 충돌 처리 (B-2) — 최초 적용 전용
SQL 본문 앞의 DO 블록은 아래 중 하나라도 해당하면 예외로 중단한다. 트랜잭션이므로 아무것도 만들어지지 않고 기존 객체·데이터는 변경되지 않는다(테스트 확인).
| 상황 | 결과 |
|---|---|
| helper 4개·`centers`/`accounts`/`centers.status`·역할 3개 중 하나라도 없음 | 중단 |
| `public` 스키마에 anon/authenticated/PUBLIC 이 CREATE 가능 | 중단 |
| `center_deposit_accounts` 테이블이 **이미 있음**(구조·제약·정책이 같아 보여도) | 중단 — 덮어쓰기·병합 없음 |
| `upsert_center_deposit_account` 또는 `center_accepts_bank_transfer` 가 **이미 있음**(시그니처·반환형 무관) | 중단 |
- 이 SQL 을 **두 번 실행하면 두 번째는 항상 중단**되고 첫 실행의 데이터·함수 정의는 그대로다(재실행 안전 = "아무것도 안 바꾼다"). 구조를 바꿔야 하면 롤백 후 새 SQL 로 한다.
- DDL 자체도 `create table`/`create policy`/`create function` 만 쓴다(`if not exists`/`or replace`/`drop policy if exists` 없음) — DO 블록을 건너뛰어도 DB 가 거부한다.
- 읽기 전용 Precheck(부록 B)가 **실행 전에** 기존 객체의 컬럼(NOT NULL·DEFAULT)·제약(UNIQUE/FK/CHECK)·소유자·권한·정책 표현식을 보여 주고, 사람이 P2(`centers.status`)·P3(helper 정의 원문)·P4(기본 권한·정산계좌 정책)를 확인한다. 예상과 다른 결과가 있으면 적용 중단이다.

## 7. 대기 주문 수 계산 (B-3)
- 반환값 `pending_orders_with_old_account` = **계좌(은행·번호·예금주)가 실제로 바뀌었을 때**, `bank_transfer`·`pending` 이고 **주문 스냅샷 3컬럼이 변경 전 계좌와 같은** 주문 수.
- 제외: 이미 다른 계좌로 안내된 오래된 주문, 새 계좌로 접수된 주문, 완료/취소 주문, 직접결제·카드 주문, 계좌가 그대로인 경우(비활성화/재활성화만 해도 0).
- SQL 2 적용 전(주문 스냅샷 컬럼이 없거나 일부만 있음)에는 0 을 반환하고 오류가 없다(테스트 확인). SQL 2 이후에는 접수 후 계좌가 바뀌어도 기존 주문 스냅샷은 바뀌지 않는다.

## 8. 롤백 (B-4) — ⚠ 무손실이 아니다
- 롤백은 `center_deposit_accounts` 를 DROP 하므로 **저장된 모든 센터 입금계좌(은행·계좌번호·예금주)가 영구 삭제**된다. 센터가 계좌를 다시 입력해야 한다.
- 안전 장치: 행이 1개라도 있으면 `app.confirm_deposit_account_data_loss = 'yes'` 를 명시하기 전까지 **중단**한다. SQL 2 가 적용돼 있으면(`orders_bank_transfer_prepare`/`set_order_depositor_name` 존재) **중단**한다 — 접수 트리거가 이 테이블을 읽기 때문에 테이블만 지우면 계좌이체 주문 접수가 전부 오류가 난다. SQL 2 를 먼저 롤백한다.
- SQL 2 이후 관계: `orders.deposit_*` 스냅샷 컬럼은 이 테이블과 FK 가 없어 롤백해도 남는다(분쟁 증거). 다만 SQL 2 롤백 시 컬럼을 지우면 그 증거가 사라지므로 SQL 2 롤백 파일의 데이터 보존 안내를 별도로 따라야 한다.
- 롤백 전에 필요하면 센터 담당자가 계좌 정보를 별도로 보관한다(이 SQL 은 계좌번호를 조회·출력하지 않는다).

## 9. SQL 2·3·4 와의 의존성
- SQL 1 은 단독 적용 가능(선행 없음). SQL 2 는 SQL 1 이 있어야 하고(`center_deposit_accounts` 존재 확인 후 중단), SQL 3 은 `orders.pay_method` 만 읽어 SQL 1·2 와 독립이지만 bank_transfer 주문은 1·2 이후에만 생긴다. SQL 4 는 `add_expired_order_resolution_20261031.sql` 적용본에 의존(선택).
- SQL 1 의 `upsert` 는 SQL 2 의 스냅샷 컬럼 3개가 있을 때만 대기 주문을 센다(`pg_attribute` 로 확인하는 동적 SQL — SQL 2 이전에도 동작). **SQL 2·3·4 는 아직 적용 검토 단계로 넘기지 않는다.**
- SQL 1 롤백은 SQL 2 롤백 이후에만 가능하다(§8).

## 10. 검증 현황 (B-5)
- PGlite(실제 PostgreSQL 엔진) + 스텁 스키마, Supabase default privileges 모사: `tests/sql/bank-transfer-draft.test.mjs` **20건 통과**, 저장소 전체 `npm run test:sql` **377건 통과**.
- rev2 신규 12건: 함수 권한·search_path 설정·anon/PUBLIC 차단, search_path 바꿔치기, 다른 센터 접근 방지(오너·스태프·플랫폼 관리자·회원), 등록·수정·비활성화·재활성화·형식 검증, 대기 주문 수(SQL 2 전후·컬럼 일부만 존재·취소·타 결제수단), 최초 적용 전용(기존 테이블·정책·함수·오버로드가 있으면 중단·재실행 시 데이터와 함수 정의 보존), Precheck(깨끗한 환경 STOP 없음·적용된 환경 STOP·읽기 전용), Verify(적용 직후 전부 통과·권한 변조 감지), Rollback(데이터·SQL 2 보호), 저장소형 helper, P5 fail-closed, `public` CREATE 차단.
- **미검증(한계)**: 운영 Supabase 의 실제 helper 정의·default privileges·`centers.status` 값은 이 환경에서 볼 수 없다 — **Precheck 결과로만 확인 가능**하다. 스텁 helper 는 운영 정의와 다를 수 있다. 운영 DB 를 조회하지 않았다.

## 11. 운영 Precheck 사용법 (C)
- 모두 시스템 카탈로그 조회와 helper 읽기 호출뿐이며 데이터·RLS·권한을 바꾸지 않는다(테스트로 쓰기 구문 부재·데이터 불변 확인). 계좌번호·개인정보를 읽지 않는다(P2 는 `centers.status` 별 개수만).
- Supabase SQL Editor 는 마지막 결과만 보여 주므로 **P1~P5 를 하나씩 따로 실행**한다. P1 에 `STOP` 이 있거나 P5 가 오류를 내면 적용 중단. `REVIEW` 는 사람이 detail 을 읽고 확인한다.
- 결과를 확보한 뒤 SQL 1번 적용 여부를 **별도로** 결정한다. 이번 단계에서 운영 DB 에 실행하지 않았다.

## 12. 적용 절차(승인 후, 한 번에 이 SQL 하나만)
1) `.precheck.sql` P1~P5 실행 → 결과 공유 → 2) 승인 → 3) 본 SQL 실행 → 4) `.verify.sql` 실행(모든 행 `ok = true`) → 결과 공유 → 5) (필요 시) `.rollback.sql`(§8 확인 사항 숙지). 본 SQL 을 두 번 실행하지 않는다(두 번째는 중단된다).

## 13. 운영 Precheck 실행 결과 (2026-12-22, 읽기 전용 P1~P4, 프로젝트 `bxntqggkfwnhcczsbqtj`)
- 대상 확인: 운영 사이트(mwhabit.com) 번들이 이 프로젝트의 URL 을 사용. 계정에 보이는 다른 프로젝트 `mwhabit-ci-dev` 는 INACTIVE(CI 용)라 대상 아님. 실행한 쿼리는 모두 `SELECT`(시스템 카탈로그 + `centers` 상태별 개수)이며 쓰기 구문이 없음을 기계적으로 확인. 계좌번호·토큰 미조회.
- **P1: 16행, STOP 0, REVIEW 1** — `_is_owner_of_center(uuid)`: `security_definer=false`, `search_path` 미지정, 소유자 `postgres`, 실행권한 기본(PUBLIC). 나머지 helper 3개는 SECURITY DEFINER + `search_path=public`. `public` 스키마 CREATE 권한: anon/authenticated/PUBLIC 모두 false(전제 충족). `centers.id=uuid`, `centers.status=text`, `accounts.id=uuid`, 신규 테이블·함수·정책·SQL 2 흔적 모두 없음, PostgreSQL 17.6.
- **P2**: `approved` 7, `pending` 3 (`'approved'` 존재).
- **P3**: `_is_owner_of_center` 는 `language sql stable`(SECURITY INVOKER, SET 없음)이고 본문이 `manager_centers`/`center_roles` 를 스키마 없이 참조. 나머지 3개는 `set search_path to 'public'`(본문도 비한정 참조이지만 `public` 고정이라 동작). → **등록 RPC 를 `search_path = ''` 로 고정하면 실패**한다는 rev2 판단이 운영 정의로도 확인됨.
- **P4**: `public` 스키마 기본 권한 — 새 테이블에 anon/authenticated 가 `arwdDxtm`, 새 시퀀스에 `rwU` 자동 부여, **함수에는 기본 권한 설정 없음**(= PUBLIC 실행이 기본). SQL 1 이 PUBLIC·anon·authenticated 권한을 명시 회수하므로 영향 없음. 정산계좌 정책 2개는 `_is_owner_of_center(center_id)` 를 사용.
- **P5 미실행**: 승인 범위(P1~P4)에 없고 DO 블록이라 SELECT 전용이 아님. 호출 대상 4개는 모두 `STABLE`(쓰기 불가) SQL 함수이며 정의에 외부 호출이 없어 부작용은 없다고 판단하나, 실행은 별도 승인 후.
- **결론**: STOP 없음. REVIEW(`_is_owner_of_center` 비고정)는 `upsert` 를 `public, pg_temp` 로 고정하는 현재 설계가 전제로 하고 있고, 근본 개선은 helper 의 search_path 고정(별도 설계 문서) — 운영 SQL 1번 적용은 아직 승인 전이다.

---
## 부록 A — SQL 1 전문 (`sql/add_center_deposit_accounts_20261211.sql`)
```sql
-- ============================================================
-- [초안·미적용] SQL 1/4 — 센터 입금계좌(회원이 계좌이체로 입금할 계좌) 테이블 + RLS + 등록/조회 RPC   (rev2: 보안 보완)
--
-- 정산계좌(center_settlement_accounts, 플랫폼→센터 정산용)와 완전히 별개의 테이블이다. 정산계좌를 회원에게 노출하지 않는다.
-- 보안(add_center_settlement_accounts.sql 과 같은 이유): centers 테이블은 승인된 센터를 비로그인도 조회할 수 있어 계좌번호 컬럼을 centers 에 추가하면 즉시 공개된다 → 별도 테이블 + 좁은 RLS.
-- 회원에게는 (a) 계좌 등록 여부(boolean)만 사전에 알려 주고, (b) 계좌 정보 자체는 "주문 접수 시점 스냅샷"(SQL 2)으로만 본인 주문에서 보인다.
-- 이 파일은 신규 기능을 켜지 않는다(테이블·함수만 추가, 앱 코드가 호출하기 전까지 아무 일도 일어나지 않음).
--
-- rev2 보완 요약
--  · SECURITY DEFINER 함수 2개의 search_path 를 고정하고 본문의 모든 객체를 public./pg_catalog./auth. 로 한정(Supabase 린터 0011).
--      - center_accepts_bank_transfer: set search_path = ''(Supabase 권장, 다른 함수를 부르지 않음).
--      - upsert_center_deposit_account: set search_path = public, pg_temp — 기존 helper 4개를 호출하는데, 저장소의 _is_owner_of_center 는 SECURITY DEFINER 도 자체 search_path 도 없고
--        본문이 manager_centers/accounts 를 스키마 없이 참조한다. ''로 고정하면 그 빈 경로가 helper 안으로 이어져 항상 실패한다(계좌 노출은 없지만 기능 불가). 기존 함수를 고치지 않고 이 방식을 택했다.
--        대신 anon/authenticated/PUBLIC 이 public 스키마에 객체를 만들 수 없음을 아래 DO 블록과 .precheck.sql 에서 확인한다(만들 수 있으면 중단).
--  · 최초 적용 전용(strict): 테이블 center_deposit_accounts 또는 같은 이름 함수가 이미 하나라도 있으면 DO 블록이 예외로 중단한다(기존 데이터·정의를 건드리지 않음). DDL 도 if not exists / or replace / drop policy if exists 를
--    쓰지 않아 이중으로 막는다 → 이 파일을 두 번 실행하면 두 번째는 항상 중단되고 첫 실행의 데이터는 그대로 보존된다. 구조 대조는 .precheck.sql(P1 의 제약·기본값·소유자·권한 표시)로 사전에 한다.
--  · 기본 권한(Supabase default privileges)이 anon/authenticated 에 주는 테이블·함수 권한을 명시적으로 회수.
--  · 대기 주문 수: "변경 전 계좌로 안내된 확인 대기 주문"만 계산(주문 스냅샷 3컬럼이 모두 있을 때만, 없으면 0).
-- 운영 적용 순서: 이 파일(1) → 검증 → (2) → 검증 → (3) → 검증 → (선택 4). 한 번에 하나씩, 사용자 승인 후.
-- ============================================================
begin;

-- ① 환경·기존 객체 확인(하나라도 예상과 다르면 중단 — 잘못된 환경/충돌 상태에서 부분 적용 방지)
do $$
begin
    if to_regprocedure('public._is_owner_of_center(uuid)') is null then raise exception '_is_owner_of_center(uuid) 없음 — 중단'; end if;
    if to_regprocedure('public.has_permission(uuid,text)') is null then raise exception 'has_permission(uuid,text) 없음 — 중단'; end if;
    if to_regprocedure('public.is_platform_admin()') is null then raise exception 'is_platform_admin() 없음 — 중단'; end if;
    if to_regprocedure('public.my_account_id()') is null then raise exception 'my_account_id() 없음 — 중단'; end if;
    if to_regclass('public.centers') is null or to_regclass('public.accounts') is null then raise exception 'centers/accounts 없음 — 중단'; end if;
    if not exists (select 1 from pg_catalog.pg_attribute where attrelid = 'public.centers'::regclass and attname = 'status' and not attisdropped) then raise exception 'centers.status 없음 — 중단'; end if;
    if to_regrole('anon') is null or to_regrole('authenticated') is null or to_regrole('service_role') is null then raise exception 'anon/authenticated/service_role 역할 없음 — 중단'; end if;
    -- search_path = public 을 쓰는 RPC 가 바꿔치기당하지 않으려면 일반 사용자가 public 스키마에 객체를 만들 수 없어야 한다.
    if has_schema_privilege('anon', 'public', 'CREATE') or has_schema_privilege('authenticated', 'public', 'CREATE') or has_schema_privilege('public', 'public', 'CREATE') then
        raise exception 'anon/authenticated/PUBLIC 이 public 스키마에 CREATE 할 수 있어요 — search_path 바꿔치기 위험, 중단'; end if;

    -- 최초 적용 전용: 예상 객체가 이미 하나라도 있으면 중단(덮어쓰기·병합·재실행 없음 — 기존 데이터와 정의를 보존).
    if to_regclass('public.center_deposit_accounts') is not null then
        raise exception 'center_deposit_accounts 가 이미 있어요 — 최초 적용 전용이라 중단(기존 데이터 변경 없음). .precheck.sql P1 의 기존 구조를 먼저 확인해 주세요'; end if;
    if exists (select 1 from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('upsert_center_deposit_account', 'center_accepts_bank_transfer')) then
        raise exception 'upsert_center_deposit_account 또는 center_accepts_bank_transfer 가 이미 있어요(시그니처 무관) — 중단'; end if;
end $$;

create table public.center_deposit_accounts (
    id                   uuid primary key default gen_random_uuid(),
    center_id            uuid not null unique references public.centers(id) on delete cascade,
    bank_name            text not null check (length(btrim(bank_name)) between 1 and 40),
    account_number       text not null check (account_number ~ '^[0-9][0-9 -]{3,38}[0-9]$'),
    account_holder_name  text not null check (length(btrim(account_holder_name)) between 1 and 40),
    is_active            boolean not null default true,
    updated_by           uuid references public.accounts(id) on delete set null,
    created_at           timestamptz not null default now(),
    updated_at           timestamptz not null default now()
);

comment on table public.center_deposit_accounts is
    '회원 계좌이체 입금용 센터 계좌(bank_transfer). 정산계좌(center_settlement_accounts)와 별개. 계좌 전체번호를 저장하므로 RLS 를 오너/결제수단 권한자/운영자로만 좁게 유지하고 centers 처럼 공개 SELECT 정책을 절대 추가하지 말 것';

alter table public.center_deposit_accounts enable row level security;

-- 조회: 센터 오너, 결제수단 설정 권한(facility.paymethod) 보유 스태프, 플랫폼 관리자 (회원·타 센터·비로그인은 조회 불가)
create policy "입금계좌 관리자 조회" on public.center_deposit_accounts for select
    using (public._is_owner_of_center(center_id) or public.has_permission(center_id, 'facility.paymethod') or public.is_platform_admin());
-- insert/update/delete 정책 없음 — 쓰기는 아래 RPC 로만(권한·형식 검증·변경 추적을 한 곳에서).
-- Supabase 의 기본 권한(default privileges)이 새 테이블에 anon/authenticated 권한을 자동 부여할 수 있으므로 PUBLIC 포함 전부 회수한 뒤 필요한 것만 다시 부여한다.
revoke all on public.center_deposit_accounts from public, anon, authenticated;
grant select on public.center_deposit_accounts to authenticated;
grant select, insert, update, delete on public.center_deposit_accounts to service_role;

-- 등록/수정(없으면 생성, 있으면 갱신).
-- SECURITY DEFINER 인 이유: 쓰기 정책을 authenticated 에 열지 않고(직접 INSERT/UPDATE 차단) 권한 검사·형식 검증·변경 추적(updated_by)·"안내받은 계좌가 바뀐 대기 주문 수" 집계(스태프는 orders 전체를 못 볼 수 있음)를 한 곳에서 하기 위해서다.
--   대안(SECURITY INVOKER + 쓰기 RLS 정책)은 쓰기 경로가 테이블 정책으로 퍼지고, 대기 주문 집계가 호출자의 orders 조회 권한에 좌우돼 결과가 달라진다.
-- search_path = public, pg_temp : 호출자가 search_path 를 바꿔 같은 이름의 객체로 바꿔치기하는 공격 방지(Supabase 린터 0011 은 search_path 가 고정돼 있는지 본다). 본문의 모든 객체는 스키마를 명시하고,
--   pg_temp 를 맨 뒤에 둬 임시 객체가 우선되지 않게 한다. ''(빈 값)가 아닌 이유는 파일 머리말 참고 — 호출하는 기존 helper 가 스키마 없는 참조를 쓴다.
-- 반환: 이 센터에서 "변경 전 계좌로 안내받은 채 확인 대기 중인" bank_transfer 주문 수(경고용). 계좌 정보는 반환하지 않는다.
create function public.upsert_center_deposit_account(
    p_center_id uuid, p_bank_name text, p_account_number text, p_account_holder_name text, p_is_active boolean default true)
returns json
language plpgsql security definer set search_path = public, pg_temp as $$
declare
    v_old public.center_deposit_accounts; v_pending int := 0;
    v_bank text := pg_catalog.btrim(coalesce(p_bank_name, '')); v_num text := pg_catalog.btrim(coalesce(p_account_number, '')); v_holder text := pg_catalog.btrim(coalesce(p_account_holder_name, ''));
begin
    if auth.uid() is null then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
    if not (public._is_owner_of_center(p_center_id) or public.has_permission(p_center_id, 'facility.paymethod') or public.is_platform_admin()) then
        raise exception '입금계좌를 등록할 권한이 없어요' using errcode = '42501';
    end if;
    if v_bank = '' or v_num = '' or v_holder = '' then raise exception '은행명·계좌번호·예금주를 모두 입력해주세요'; end if;
    if pg_catalog.length(v_bank) > 40 or pg_catalog.length(v_holder) > 40 then raise exception '은행명·예금주는 40자 이내로 입력해주세요'; end if;
    if v_num !~ '^[0-9][0-9 -]{3,38}[0-9]$' then raise exception '계좌번호는 숫자와 하이픈(-)만 입력해주세요'; end if;
    select * into v_old from public.center_deposit_accounts where center_id = p_center_id for update;
    insert into public.center_deposit_accounts(center_id, bank_name, account_number, account_holder_name, is_active, updated_by)
    values (p_center_id, v_bank, v_num, v_holder, coalesce(p_is_active, true), public.my_account_id())
    on conflict (center_id) do update
        set bank_name = excluded.bank_name, account_number = excluded.account_number, account_holder_name = excluded.account_holder_name,
            is_active = excluded.is_active, updated_by = excluded.updated_by, updated_at = pg_catalog.now();
    -- 계좌(은행·번호·예금주)가 실제로 바뀐 경우에만, 그리고 SQL 2 의 주문 스냅샷 컬럼 3개가 모두 있을 때만 센다(SQL 2 적용 전에는 0 — 이 함수는 SQL 2 없이도 동작).
    -- 센 대상 = 스냅샷이 "변경 전 계좌"와 같은 bank_transfer 확인 대기(pending) 주문. 이미 다른 계좌로 안내된 오래된 주문·새 계좌로 접수된 주문·완료/취소 주문은 제외.
    if v_old.id is not null
       and (v_old.bank_name, v_old.account_number, v_old.account_holder_name) is distinct from (v_bank, v_num, v_holder)
       and (select pg_catalog.count(*) from pg_catalog.pg_attribute
             where attrelid = pg_catalog.to_regclass('public.orders') and not attisdropped
               and attname in ('deposit_bank_name', 'deposit_account_number', 'deposit_account_holder')) = 3 then
        execute 'select count(*)::int from public.orders where center_id = $1 and pay_method = ''bank_transfer'' and status = ''pending'' '
             || 'and deposit_bank_name = $2 and deposit_account_number = $3 and deposit_account_holder = $4'
           into v_pending using p_center_id, v_old.bank_name, v_old.account_number, v_old.account_holder_name;
    end if;
    return pg_catalog.json_build_object('ok', true, 'pending_orders_with_old_account', v_pending);
end;
$$;
revoke all on function public.upsert_center_deposit_account(uuid, text, text, text, boolean) from public, anon;
grant execute on function public.upsert_center_deposit_account(uuid, text, text, text, boolean) to authenticated, service_role;

-- 회원 화면용: 이 센터가 계좌이체를 받을 수 있는지(boolean 만 반환 — 계좌 정보는 반환하지 않는다). 승인된 센터 + 활성 입금계좌가 있을 때만 true. 로그인한 사용자만.
-- SECURITY DEFINER 인 이유: 회원은 입금계좌 테이블을 읽을 수 없으므로(RLS), 존재 여부만 대신 확인해 boolean 으로 돌려준다. 대안(공개 뷰·centers 컬럼)은 계좌번호가 공개될 위험이 있어 채택하지 않았다.
create function public.center_accepts_bank_transfer(p_center_id uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
    select auth.uid() is not null
       and exists (
            select 1 from public.center_deposit_accounts d join public.centers c on c.id = d.center_id
             where d.center_id = p_center_id and d.is_active and c.status = 'approved')
$$;
revoke all on function public.center_accepts_bank_transfer(uuid) from public, anon;
grant execute on function public.center_accepts_bank_transfer(uuid) to authenticated, service_role;

commit;
```

## 부록 B — 실행 전 검사 전문 (`sql/add_center_deposit_accounts_20261211.precheck.sql`)
```sql
-- ============================================================
-- [읽기 전용] SQL 1 적용 전 검사 (rev2) — 시스템 카탈로그 조회만. 데이터·RLS·권한을 바꾸지 않는다. 운영 Supabase SQL Editor 에서 아래 쿼리를 "하나씩" 실행한다
-- (SQL Editor 는 마지막 결과만 보여 주므로 쿼리마다 따로 실행). 계좌번호·개인정보를 읽지 않는다(P2 는 센터 상태값별 개수만).
--
-- 판정 규칙: P1 의 verdict 에 STOP 이 하나라도 있으면 적용 중단. REVIEW 는 사람이 detail 을 읽고 예상과 같은지 확인한 뒤에만 진행. P5 는 오류 없이 끝나야 통과(오류 = 중단). P2·P3·P4 는 사람이 눈으로 확인.
-- ============================================================

-- ───────── P1. 자동 판정 게이트 (STOP / REVIEW / OK) ─────────
select check_name, verdict, detail from (
  -- 1) helper 함수 4개: 존재·반환형·SECURITY DEFINER·search_path 고정 여부·anon 실행 권한
  select 10 as ord, 'helper ' || h.name || '(' || h.args || ')' as check_name,
         case when p.oid is null then 'STOP'
              when p.prorettype <> h.ret::regtype then 'STOP'
              when not p.prosecdef or p.proconfig is null or not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%') then 'REVIEW'
              else 'OK' end as verdict,
         case when p.oid is null then '없음'
              else 'returns=' || p.prorettype::regtype::text || ', security_definer=' || p.prosecdef::text
                   || ', owner=' || pg_get_userbyid(p.proowner) || ', acl=' || coalesce(p.proacl::text, '(기본=PUBLIC 실행)')
                   || ', config=' || coalesce(array_to_string(p.proconfig, ';'), '(없음)')
                   || ', anon_execute=' || case when to_regrole('anon') is null then '?' else has_function_privilege('anon', p.oid, 'EXECUTE')::text end end as detail
    from (values ('_is_owner_of_center', 'uuid', 'boolean'), ('has_permission', 'uuid,text', 'boolean'), ('is_platform_admin', '', 'boolean'), ('my_account_id', '', 'uuid')) h(name, args, ret)
    left join pg_proc p on p.oid = to_regprocedure('public.' || h.name || '(' || h.args || ')')
  union all
  -- 2) 필요한 역할
  select 20, 'roles anon/authenticated/service_role',
         case when to_regrole('anon') is not null and to_regrole('authenticated') is not null and to_regrole('service_role') is not null then 'OK' else 'STOP' end, 'Supabase 기본 역할'
  union all
  -- 2b) 일반 사용자가 public 스키마에 객체를 만들 수 있으면 search_path = public 인 RPC 가 바꿔치기당할 수 있다 → STOP
  select 25, 'public 스키마 CREATE 권한(anon/authenticated/PUBLIC)',
         case when has_schema_privilege('anon', 'public', 'CREATE') or has_schema_privilege('authenticated', 'public', 'CREATE') or has_schema_privilege('public', 'public', 'CREATE') then 'STOP' else 'OK' end,
         'anon=' || has_schema_privilege('anon', 'public', 'CREATE')::text || ', authenticated=' || has_schema_privilege('authenticated', 'public', 'CREATE')::text || ', PUBLIC=' || has_schema_privilege('public', 'public', 'CREATE')::text
  union all
  -- 3) centers / accounts 테이블과 컬럼 타입
  select 30, 'centers.id / centers.status',
         case when to_regclass('public.centers') is null then 'STOP'
              when (select format_type(atttypid, atttypmod) from pg_attribute where attrelid = to_regclass('public.centers') and attname = 'id' and not attisdropped) <> 'uuid' then 'STOP'
              when not exists (select 1 from pg_attribute where attrelid = to_regclass('public.centers') and attname = 'status' and not attisdropped) then 'STOP'
              when (select format_type(atttypid, atttypmod) from pg_attribute where attrelid = to_regclass('public.centers') and attname = 'status' and not attisdropped) not in ('text', 'character varying') then 'REVIEW'
              else 'OK' end,
         coalesce((select 'id=' || (select format_type(atttypid, atttypmod) from pg_attribute where attrelid = to_regclass('public.centers') and attname = 'id') || ', status=' || format_type(atttypid, atttypmod) from pg_attribute where attrelid = to_regclass('public.centers') and attname = 'status' and not attisdropped), '확인 불가')
  union all
  select 31, 'accounts.id',
         case when to_regclass('public.accounts') is null then 'STOP'
              when (select format_type(atttypid, atttypmod) from pg_attribute where attrelid = to_regclass('public.accounts') and attname = 'id' and not attisdropped) <> 'uuid' then 'STOP' else 'OK' end,
         coalesce((select format_type(atttypid, atttypmod) from pg_attribute where attrelid = to_regclass('public.accounts') and attname = 'id' and not attisdropped), '없음')
  union all
  -- 4) 새 테이블이 이미 있는지(있으면 컬럼 정의를 detail 에 보여 주고 적용 중단 — 구조를 사람이 대조해야 함)
  select 40, 'center_deposit_accounts 존재 여부',
         case when to_regclass('public.center_deposit_accounts') is null then 'OK' else 'STOP' end,
         case when to_regclass('public.center_deposit_accounts') is null then '없음(새로 생성)'
              else '이미 있음(소유자 ' || (select pg_get_userbyid(relowner) from pg_class where oid = to_regclass('public.center_deposit_accounts')) || ') — 컬럼: '
                   || (select string_agg(a.attname || ':' || format_type(a.atttypid, a.atttypmod) || case when a.attnotnull then ' NOT NULL' else '' end || coalesce(' DEFAULT ' || pg_get_expr(d.adbin, d.adrelid), ''), ', ' order by a.attnum)
                         from pg_attribute a left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum where a.attrelid = to_regclass('public.center_deposit_accounts') and a.attnum > 0 and not a.attisdropped)
                   || ' — 제약: ' || coalesce((select string_agg(conname || ' ' || pg_get_constraintdef(oid), '; ') from pg_constraint where conrelid = to_regclass('public.center_deposit_accounts')), '(없음)') end
  union all
  -- 5) 같은 이름 함수(어떤 시그니처든) — 있으면 중단
  select 50, 'function ' || n.name,
         case when not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = n.name) then 'OK' else 'STOP' end,
         coalesce((select string_agg(n.name || '(' || oidvectortypes(p.proargtypes) || ') returns ' || p.prorettype::regtype::text || ', owner=' || pg_get_userbyid(p.proowner) || ', security_definer=' || p.prosecdef::text || ', acl=' || coalesce(p.proacl::text, '(기본)'), '; ') from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = n.name), '없음')
    from (values ('upsert_center_deposit_account'), ('center_accepts_bank_transfer')) n(name)
  union all
  -- 6) 같은 이름 RLS 정책(어느 테이블이든)
  select 60, 'policy "입금계좌 관리자 조회"',
         case when exists (select 1 from pg_policies where policyname = '입금계좌 관리자 조회') then 'STOP' else 'OK' end,
         coalesce((select string_agg(schemaname || '.' || tablename || ' [' || cmd || '] ' || coalesce(qual, '(조건 없음)'), '; ') from pg_policies where policyname = '입금계좌 관리자 조회'), '없음')
  union all
  -- 7) SQL 2 흔적(주문 스냅샷 컬럼/트리거 함수)이 이미 있으면 상태를 사람이 확인
  select 70, 'SQL 2 흔적(orders.deposit_* / 트리거 함수)',
         case when exists (select 1 from pg_attribute where attrelid = to_regclass('public.orders') and attname like 'deposit\_%' escape '\' and not attisdropped)
                or to_regprocedure('public.orders_bank_transfer_prepare()') is not null then 'REVIEW' else 'OK' end,
         coalesce((select string_agg(attname, ', ') from pg_attribute where attrelid = to_regclass('public.orders') and attname like 'deposit\_%' escape '\' and not attisdropped), '없음')
  union all
  -- 8) pg_catalog.gen_random_uuid() (PG13+ 기본 제공 — 컬럼 기본값에 필요)
  select 80, 'gen_random_uuid()', case when to_regprocedure('pg_catalog.gen_random_uuid()') is not null then 'OK' else 'STOP' end,
         'server_version_num=' || current_setting('server_version_num')
  union all
  -- 9) 기존 정산계좌 테이블과의 충돌 여부(우리는 건드리지 않음 — RLS 상태만 참고 표시)
  select 90, 'center_settlement_accounts(참고)', 'OK',
         case when to_regclass('public.center_settlement_accounts') is null then '테이블 없음(이 SQL 과 무관)'
              else 'rls=' || (select relrowsecurity::text from pg_class where oid = to_regclass('public.center_settlement_accounts'))
                   || ', policies=' || (select count(*)::text from pg_policies where schemaname = 'public' and tablename = 'center_settlement_accounts') end
  union all
  -- 10) 실행 역할(참고): 이 SQL 은 테이블/함수 생성 권한이 필요(Supabase SQL Editor 의 postgres)
  select 100, 'current_user(참고)', 'OK', current_user || ', superuser=' || (select rolsuper::text from pg_roles where rolname = current_user)
) q order by ord, check_name;

-- ───────── P2. centers.status 값 분포 ('approved' 가 있어야 하고, 다른 값이 있다면 의미를 확인) — 개수만 조회 ─────────
select status, count(*) as centers from public.centers group by status order by 2 desc;

-- ───────── P3. helper 함수 실제 정의(사람이 읽고 예상과 같은지 확인 — 권한 판정이 SQL 1 의 보안 전제) ─────────
select p.oid::regprocedure::text as signature, p.prosecdef as security_definer, p.proconfig, pg_get_functiondef(p.oid) as definition
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace and p.proname in ('_is_owner_of_center', 'has_permission', 'is_platform_admin', 'my_account_id')
 order by 1;

-- ───────── P4. 권한·기본 권한·정산계좌 정책(사람이 확인) ─────────
-- (a) 기본 권한(DEFAULT PRIVILEGES): public 스키마 또는 전역에 설정된 것. 새 객체에 anon/authenticated 권한이 자동 부여되는지 확인(SQL 1 은 명시적으로 회수함).
select pg_get_userbyid(d.defaclrole) as owner_role, coalesce(n.nspname, '(전역)') as schema_name, d.defaclobjtype as objtype, d.defaclacl::text as acl
  from pg_default_acl d left join pg_namespace n on n.oid = d.defaclnamespace order by 1, 2, 3;
-- (b) 기존 정산계좌 테이블의 RLS 정책(비교용)
select tablename, policyname, cmd, roles, qual from pg_policies where schemaname = 'public' and tablename in ('center_settlement_accounts', 'centers') order by tablename, policyname;

-- ───────── P5. helper 함수가 SQL 1 RPC 의 search_path(public, pg_temp)에서 실제로 동작하는지 호출로 확인 ─────────
-- upsert_center_deposit_account 는 search_path = public, pg_temp 로 실행되고 이 경로는 안에서 부르는 helper 함수에 그대로 이어진다(helper 가 자체 SET 이 없으면 호출자 경로를 따름).
-- 아래 블록은 helper 4개를 그 경로로 한 번씩 호출만 한다(읽기 전용 · 로그인 없음 상태라 모두 false/NULL · 트랜잭션 로컬 설정이라 세션에 남지 않음).
-- 결과: "Success. No rows returned" 이면 통과 / 오류(예: relation ... does not exist)가 나면 STOP(적용하면 등록 RPC 가 모두 실패한다 — 계좌 노출은 없으나 기능 불가).
do $$
begin
    perform set_config('search_path', 'public, pg_temp', true);
    perform public._is_owner_of_center('00000000-0000-0000-0000-000000000000'::uuid);
    perform public.has_permission('00000000-0000-0000-0000-000000000000'::uuid, 'facility.paymethod');
    perform public.is_platform_admin();
    perform public.my_account_id();
end $$;
```

## 부록 C — 롤백 전문 (`sql/add_center_deposit_accounts_20261211.rollback.sql`)
```sql
-- ============================================================
-- [롤백] SQL 1 되돌리기 (rev2) — ⚠ 무손실 작업이 아니다: center_deposit_accounts 테이블을 삭제하므로 저장된 모든 센터 입금계좌(은행·계좌번호·예금주)가 영구 삭제된다.
--
-- 안전 장치(하나라도 걸리면 예외로 중단되고 아무것도 바뀌지 않는다):
--  1) SQL 2 가 적용돼 있으면 중단 — 계좌이체 주문 접수 트리거(orders_bank_transfer_prepare)가 이 테이블을 읽는다. 테이블만 지우면 bank_transfer 주문 접수가 전부 오류가 난다.
--     SQL 2 를 먼저 롤백한다. 단, SQL 2 롤백 후에도 orders 의 deposit_* 스냅샷 컬럼은 이 테이블과 FK 가 없어 남는다(분쟁 증거). SQL 2 롤백 파일의 데이터 보존 안내를 따를 것.
--  2) 테이블에 행이 있으면 중단 — 삭제될 계좌 데이터가 있다는 뜻. 계좌를 센터별로 다시 입력할 수 있음을 확인하고, 의도한 삭제일 때만 아래 한 줄의 주석을 풀어 같은 실행 안에 포함한다.
-- 계좌번호는 이 파일에서 조회·출력하지 않는다(필요하면 Supabase 대시보드에서 센터 담당자 확인 후 별도 보관).
-- ============================================================
begin;

-- 데이터 삭제를 이해하고 승인한 경우에만 아래 줄의 주석(--)을 제거한다:
-- select set_config('app.confirm_deposit_account_data_loss', 'yes', true);

do $$
declare v_rows bigint := 0;
begin
    if to_regprocedure('public.orders_bank_transfer_prepare()') is not null or to_regprocedure('public.set_order_depositor_name(uuid,text)') is not null then
        raise exception 'SQL 2 가 적용돼 있어요 — SQL 2 를 먼저 롤백한 뒤 실행해 주세요(중단)'; end if;
    if to_regclass('public.center_deposit_accounts') is not null then
        execute 'select count(*) from public.center_deposit_accounts' into v_rows;
        if v_rows > 0 and coalesce(current_setting('app.confirm_deposit_account_data_loss', true), '') <> 'yes' then
            raise exception '입금계좌 % 행이 삭제돼요(복구 불가). 의도한 삭제면 위의 set_config 줄 주석을 풀고 다시 실행해 주세요(중단)', v_rows; end if;
    end if;
end $$;

drop function if exists public.center_accepts_bank_transfer(uuid);
drop function if exists public.upsert_center_deposit_account(uuid, text, text, text, boolean);
drop table if exists public.center_deposit_accounts;
commit;
```

## 부록 D — 실행 후 검증 전문 (`sql/add_center_deposit_accounts_20261211.verify.sql`)
```sql
-- ============================================================
-- [읽기 전용] SQL 1 적용 후 확인 (rev2) — 모든 행의 ok 가 true 여야 한다. 한 번에 실행(단일 쿼리). 계좌번호를 읽지 않는다(개수만).
-- ============================================================
select check_name, ok, detail from (
  select 1 as ord, 'rls_enabled' as check_name, c.relrowsecurity as ok, '' as detail from pg_class c where c.oid = to_regclass('public.center_deposit_accounts')
  union all
  select 2, 'exactly_one_select_policy',
         (select count(*) from pg_policies where schemaname = 'public' and tablename = 'center_deposit_accounts') = 1
         and exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'center_deposit_accounts' and policyname = '입금계좌 관리자 조회' and cmd = 'SELECT'),
         (select string_agg(policyname || '/' || cmd, ', ') from pg_policies where schemaname = 'public' and tablename = 'center_deposit_accounts')
  union all
  select 3, 'authenticated_select_only',
         has_table_privilege('authenticated', 'public.center_deposit_accounts', 'SELECT')
         and not (has_table_privilege('authenticated', 'public.center_deposit_accounts', 'INSERT') or has_table_privilege('authenticated', 'public.center_deposit_accounts', 'UPDATE')
                  or has_table_privilege('authenticated', 'public.center_deposit_accounts', 'DELETE') or has_table_privilege('authenticated', 'public.center_deposit_accounts', 'TRUNCATE')), ''
  union all
  select 4, 'anon_and_public_no_table_access',
         not (has_table_privilege('anon', 'public.center_deposit_accounts', 'SELECT') or has_table_privilege('anon', 'public.center_deposit_accounts', 'INSERT')
              or has_table_privilege('anon', 'public.center_deposit_accounts', 'UPDATE') or has_table_privilege('anon', 'public.center_deposit_accounts', 'DELETE'))
         and not has_table_privilege('public', 'public.center_deposit_accounts', 'SELECT'), ''
  union all
  select 5, 'function_execute_authenticated_only',
         has_function_privilege('authenticated', 'public.upsert_center_deposit_account(uuid,text,text,text,boolean)', 'EXECUTE')
         and not has_function_privilege('anon', 'public.upsert_center_deposit_account(uuid,text,text,text,boolean)', 'EXECUTE')
         and not has_function_privilege('public', 'public.upsert_center_deposit_account(uuid,text,text,text,boolean)', 'EXECUTE')
         and has_function_privilege('authenticated', 'public.center_accepts_bank_transfer(uuid)', 'EXECUTE')
         and not has_function_privilege('anon', 'public.center_accepts_bank_transfer(uuid)', 'EXECUTE')
         and not has_function_privilege('public', 'public.center_accepts_bank_transfer(uuid)', 'EXECUTE'), ''
  union all
  select 6, 'functions_security_definer_with_pinned_search_path',
         exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.upsert_center_deposit_account(uuid,text,text,text,boolean)') and p.prosecdef and p.proconfig @> array['search_path=public, pg_temp'])
         and exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.center_accepts_bank_transfer(uuid)') and p.prosecdef and p.proconfig @> array['search_path=""']),
         (select string_agg(p.proname || ': ' || coalesce(array_to_string(p.proconfig, ';'), '(없음)'), ' | ') from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('upsert_center_deposit_account', 'center_accepts_bank_transfer'))
  union all
  select 7, 'no_function_overloads',
         (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('upsert_center_deposit_account', 'center_accepts_bank_transfer')) = 2, ''
  union all
  select 8, 'columns_exact',
         (select string_agg(attname || ':' || format_type(atttypid, atttypmod), ',' order by attname) from pg_attribute where attrelid = to_regclass('public.center_deposit_accounts') and attnum > 0 and not attisdropped)
         = 'account_holder_name:text,account_number:text,bank_name:text,center_id:uuid,created_at:timestamp with time zone,id:uuid,is_active:boolean,updated_at:timestamp with time zone,updated_by:uuid', ''
  union all
  select 9, 'no_rows_yet(신규 기능 비활성)', (select count(*) from public.center_deposit_accounts) = 0, (select count(*)::text from public.center_deposit_accounts) || '행'
  union all
  select 11, 'no_public_schema_create_for_users', not (has_schema_privilege('anon', 'public', 'CREATE') or has_schema_privilege('authenticated', 'public', 'CREATE') or has_schema_privilege('public', 'public', 'CREATE')), 'search_path=public RPC 바꿔치기 방지 전제'
  union all
  select 10, 'settlement_account_table_untouched', to_regclass('public.center_settlement_accounts') is null or (select relrowsecurity from pg_class where oid = to_regclass('public.center_settlement_accounts')), 'rls 상태 불변 확인용'
) q order by ord;
```
