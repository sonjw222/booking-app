# Index capacity diagnosis — read-only, 2027-01-02

No extension installed, no index rebuilt/dropped, no Auth change.

| Area | Actual rows | Heap bytes | Index bytes |
|---|---:|---:|---:|
| notifications | 187 | 98304 | 19488768 |
| Auth refresh tokens | 130 | 335872 | 8224768 |
| Auth sessions | 49 | 114688 | 6373376 |
| admin action logs | 3 | 8192 | 1368064 |

Total of these indexes: ~33.8 MiB. Large index footprint relative to row count indicates likely historical bloat; this is not a physical page density measurement. Index statistics may be cumulative or stale. All inspected top indexes were valid and ready; zero scans alone is not a reason to remove an index. pgstattuple/pg_repack not installed in this environment. Do not install to investigate without separate approval.

**Decision:** current DB quota has substantial headroom after cron compaction. Defer Auth/system indexes; prioritize backup/restore verification rather than risk active login disruption. If later authorized, investigate public notifications and admin action logs first, capture exact index definitions and dependencies, validate representative queries and writes in an isolated environment; prefer narrowly scoped REINDEX CONCURRENTLY where supported and review temporary space, lock/wait and failed-invalid-index cleanup. Never DROP primary/unique or managed Auth indexes based on size. Use explicit approval per table/index, verify validity, row counts and application workflows. No new SQL is requested for indexing now.

Read-only repeatable query:
```sql
SELECT s.schemaname, s.relname, s.indexrelname,
       pg_relation_size(s.indexrelid) AS index_bytes,
       s.idx_scan, i.indisvalid, i.indisready
FROM pg_stat_all_indexes s JOIN pg_index i ON i.indexrelid=s.indexrelid
WHERE (s.schemaname,s.relname) IN
(('public','notifications'),('public','admin_action_logs'),
 ('auth','sessions'),('auth','refresh_tokens'))
ORDER BY pg_relation_size(s.indexrelid) DESC;
```

PostgreSQL reference: https://www.postgresql.org/docs/17/sql-reindex.html
