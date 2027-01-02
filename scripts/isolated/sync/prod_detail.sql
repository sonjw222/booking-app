select 'col' k, to_jsonb(x) v from (
  select c.relname t, a.attnum n, a.attname col, format_type(a.atttypid,a.atttypmod) typ, a.attnotnull nn, pg_get_expr(d.adbin,d.adrelid) def, a.attgenerated::text gen, a.attidentity::text idn
  from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
  where n.nspname='public' and c.relkind in ('r','p') and a.attnum>0 and not a.attisdropped) x
union all select 'pol', to_jsonb(z) from (select schemaname s, tablename t, policyname n, permissive::text perm, roles::text[] roles, cmd::text cmd, qual, with_check wc from pg_policies where schemaname in ('public','storage')) z
union all select 'con', to_jsonb(z) from (select c.conrelid::regclass::text t, c.conname n, c.contype::text ty, pg_get_constraintdef(c.oid) def from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='public') z
union all select 'idx', to_jsonb(z) from (select indexname n, tablename t, indexdef def from pg_indexes where schemaname='public') z
union all select 'trg', to_jsonb(z) from (select c.relname t, tg.tgname n, pg_get_triggerdef(tg.oid) def from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and not tg.tgisinternal) z
union all select 'tacl', to_jsonb(z) from (select c.relname t, c.relkind::text rk, c.relacl::text acl, pg_get_userbyid(c.relowner) owner, c.relrowsecurity rls from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p','v','m')) z
union all select 'cacl', to_jsonb(z) from (select c.relname t, a.attname col, a.attacl::text acl from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and a.attacl is not null and a.attnum>0) z
union all select 'view', to_jsonb(z) from (select c.relname n, pg_get_viewdef(c.oid) def, c.relkind::text rk from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('v','m')) z
union all select 'seq', to_jsonb(z) from (select c.relname n from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='S') z;
