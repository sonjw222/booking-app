-- 스키마 카탈로그 스냅샷 (읽기 전용 SELECT 한 문장). 운영·격리 baseline 양쪽에서 똑같이 실행해 비교한다.
-- 결과: (kind, key, val) 행. 데이터 행·PII·비밀값은 조회하지 않는다(카탈로그 메타데이터와 함수 본문 md5 만).
-- 실행 예) supabase db query --linked -f scripts/schema-drift/snapshot.sql -o json   /   PGlite: scripts/schema-drift/snapshotPglite.mjs
with
tbl as (
  select 'table'::text k, c.relname::text key,
         'rls='||c.relrowsecurity::text||'|force='||c.relforcerowsecurity::text||'|kind='||c.relkind::text||'|owner='||pg_get_userbyid(c.relowner) val
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind in ('r','p')
),
col as (
  select 'column', c.relname||'.'||a.attname,
         format_type(a.atttypid,a.atttypmod)||'|nn='||a.attnotnull::text||'|def='||coalesce(pg_get_expr(d.adbin,d.adrelid),'')||'|gen='||a.attgenerated::text||'|id='||a.attidentity::text
  from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace
  left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
  where n.nspname='public' and c.relkind in ('r','p') and a.attnum>0 and not a.attisdropped
),
vw as (
  select 'view', c.relname, 'kind='||c.relkind::text||'|md5='||md5(pg_get_viewdef(c.oid))
  from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('v','m')
),
con as (
  select 'constraint', c.conrelid::regclass::text||'.'||c.conname, pg_get_constraintdef(c.oid)
  from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='public'
),
idx as (
  select 'index', indexname::text, regexp_replace(indexdef,'\s+',' ','g') from pg_indexes where schemaname='public'
),
trg as (
  select 'trigger', c.relname||'.'||t.tgname, regexp_replace(pg_get_triggerdef(t.oid),'\s+',' ','g')
  from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and not t.tgisinternal
),
pol as (
  select 'policy', schemaname||'.'||tablename||'.'||policyname,
         cmd::text||'|'||permissive::text||'|'||array_to_string(roles,',')||'|q='||coalesce(regexp_replace(qual,'\s+',' ','g'),'')||'|wc='||coalesce(regexp_replace(with_check,'\s+',' ','g'),'')
  from pg_policies where schemaname in ('public','storage')
),
fn as (
  select 'function', p.oid::regprocedure::text,
         'secdef='||p.prosecdef::text||'|cfg='||coalesce(p.proconfig::text,'')||'|owner='||pg_get_userbyid(p.proowner)||'|vol='||p.provolatile::text
         ||'|ret='||pg_get_function_result(p.oid)||'|acl='||coalesce(p.proacl::text,'')||'|src='||md5(p.prosrc)
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind='f'
),
tgr as (
  select 'table_grant', c.relname||'.'||coalesce(nullif(pg_get_userbyid(x.grantee),''),'PUBLIC'),
         string_agg(x.privilege_type,',' order by x.privilege_type)
  from pg_class c join pg_namespace n on n.oid=c.relnamespace, lateral aclexplode(c.relacl) x
  where n.nspname='public' and c.relkind in ('r','p','v','m') group by 1,2,pg_get_userbyid(x.grantee)
),
cgr as (
  select 'column_grant', c.relname||'.'||a.attname||'.'||pg_get_userbyid(x.grantee), string_agg(x.privilege_type,',' order by x.privilege_type)
  from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace, lateral aclexplode(a.attacl) x
  where n.nspname='public' and a.attnum>0 and a.attacl is not null group by 1,2,pg_get_userbyid(x.grantee)
),
en as (
  select 'enum', t.typname::text, string_agg(e.enumlabel,',' order by e.enumsortorder)
  from pg_type t join pg_enum e on e.enumtypid=t.oid join pg_namespace n on n.oid=t.typnamespace where n.nspname='public' group by t.typname
),
ext as (select 'extension', extname::text, extversion::text from pg_extension)
select * from tbl union all select * from col union all select * from vw union all select * from con
union all select * from idx union all select * from trg union all select * from pol union all select * from fn
union all select * from tgr union all select * from cgr union all select * from en union all select * from ext
order by 1,2;
