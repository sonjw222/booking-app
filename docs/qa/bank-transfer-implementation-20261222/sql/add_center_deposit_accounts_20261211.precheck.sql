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
