-- [초안·미적용·승인 필요] B3 anon 테이블 쓰기·구조 권한 회수
-- 조사 기준: 2026-12-23 운영 읽기 전용 조회(스냅샷 md5 5bc5dd414a457cdd3f236ffa517ae32a). 운영 SQL 은 승인 후 실행(자동 실행 금지).

select 'grant_snapshot_matches_audit(적용 전 true)' as check_name, (select md5(string_agg(c.relname||':'||r.rolname||':'||a.privs, ';' order by c.relname, r.rolname)) from (
   select c.oid, c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p','v','m')) c
   join lateral (select x.grantee, string_agg(x.privilege_type, ',' order by x.privilege_type) privs
        from pg_class cc, aclexplode(coalesce(cc.relacl, acldefault('r',cc.relowner))) x where cc.oid=c.oid and x.privilege_type in ('INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER') group by x.grantee) a on true
   join pg_roles r on r.oid=a.grantee and r.rolname in ('anon','authenticated')) = '5bc5dd414a457cdd3f236ffa517ae32a' as ok
union all select 'anon_select_unchanged_marker_tables', has_table_privilege('anon','public.classes','select') and has_table_privilege('anon','public.products','select') and has_table_privilege('anon','public.home_banners','select')
union all select 'authenticated_has_dml_on_accounts', has_table_privilege('authenticated','public.accounts','insert') and has_table_privilege('authenticated','public.accounts','update');
