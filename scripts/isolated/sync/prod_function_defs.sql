select p.oid::regprocedure::text as sig, p.proname, p.prosecdef, coalesce(p.proconfig::text,'') as cfg,
 pg_get_userbyid(p.proowner) as owner, coalesce(p.proacl::text,'') as acl,
 md5(p.prosrc) as src_md5, pg_get_functiondef(p.oid) as def
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.prokind='f'
order by 1;
