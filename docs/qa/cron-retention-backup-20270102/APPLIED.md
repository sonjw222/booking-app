# Cron log retention — production change record (2027-01-02 KST)

**APPLIED. Historical record only; do not rerun these commands.** This is documentation, not a migration or deployment script. No secrets, raw log bodies, project identifiers or account records are included.

## Evidence

- Free-tier database was above quota. Before compaction: 545,098,899 bytes (519.85 MiB).
- `cron.job_run_details` was approximately 457 MiB; most history came from repeated automated jobs. No business rows were selected or modified.
- Approved cleanup: successful, completed job-run records older than the fixed 30-day cutoff. 415,678 rows removed in 42 batches (10,000 max each). Remaining approved targets: 0. All 129,660 originally protected recent successful records were verified present afterwards. New executions continued.
- Dashboard showed provisioned disk 2 GB, used approximately 884 MB; no table locks/waiters observed immediately before maintenance. MAINTAIN privilege verified.
- After targeted compaction: 147,885,203 bytes (141.03 MiB), 397,213,696 bytes reclaimed (~378.82 MiB, 72.9%). Cron history: 82,313,216 bytes.
- Original five job configurations remained active. Recent minute jobs completed after maintenance; no failed runs observed in the subsequent 15-minute query. This does not prove delivery of external messages.
- No business tables, Auth data, Storage, Edge functions, feature toggles, plans or billing changed.

## Applied historical SQL — do not execute

**1. Batched deletion (repeated until 415,678 records removed):**

```sql
WITH candidates AS (
    SELECT runid
    FROM cron.job_run_details
    WHERE status = 'succeeded'
      AND end_time < TIMESTAMPTZ '2026-12-03 06:58:28.105336+00'
      AND runid BETWEEN 1 AND 415678
    ORDER BY runid
    LIMIT 10000
),
deleted AS (
    DELETE FROM cron.job_run_details AS d
    USING candidates AS c
    WHERE d.runid = c.runid
      AND d.status = 'succeeded'
      AND d.end_time < TIMESTAMPTZ '2026-12-03 06:58:28.105336+00'
    RETURNING d.runid
)
SELECT COUNT(*) AS deleted_count
FROM deleted;
```

**2. Targeted compaction (already executed):**

```sql
VACUUM (FULL, ANALYZE, SKIP_LOCKED) cron.job_run_details;
```

VACUUM FULL requires an exclusive lock and temporary disk space; SKIP_LOCKED reduces waiting for the table but does not guarantee zero contention. This was a one-off action, not a recurring job. No reverse SQL exists for this compaction or the approved historical deletion. Recoverability of deleted history was not established.

**3. Recurring retention (already registered):**

```sql
SELECT cron.schedule(
    'cleanup-cron-run-history-30d',
    '15 18 * * *',
    $$
    WITH candidates AS (
        SELECT runid
        FROM cron.job_run_details
        WHERE (
            status = 'succeeded'
            AND end_time < now() - interval '30 days'
        ) OR (
            status = 'failed'
            AND end_time < now() - interval '90 days'
        )
        ORDER BY runid
        LIMIT 10000
    )
    DELETE FROM cron.job_run_details AS d
    USING candidates AS c
    WHERE d.runid = c.runid
      AND (
          (
              d.status = 'succeeded'
              AND d.end_time < now() - interval '30 days'
          ) OR (
              d.status = 'failed'
              AND d.end_time < now() - interval '90 days'
          )
      );
    $$
);
```

Cron timezone GMT. New job ID 8, active, schedule confirmed; 03:15 KST daily. The first run is expected 2027-01-03 03:15 KST. First automated execution is NOT TESTED at the time of this record. Registration and SQL content were verified. Completed successes retained 30 days; completed failures 90 days; unfinished or other statuses not deleted. Maximum 10,000 rows per run; growth was approximately 4,322 executions daily, so monitor backlog if workload changes. No automatic VACUUM FULL is configured.

## Read-only verification

```sql
SELECT jobid, jobname, schedule, active
FROM cron.job
WHERE jobname = 'cleanup-cron-run-history-30d';

SELECT count(*) AS run_count, max(end_time) AS last_completed,
       count(*) FILTER (WHERE status = 'failed') AS failed_runs
FROM cron.job_run_details
WHERE jobid = (
  SELECT jobid FROM cron.job WHERE jobname = 'cleanup-cron-run-history-30d'
)
AND start_time >= now() - interval '2 days';

SELECT pg_database_size(current_database()) AS database_bytes,
       pg_total_relation_size('cron.job_run_details'::regclass) AS cron_log_bytes;
```

If the task fails, backlog grows or disk utilization exceeds 70/85/95%, investigate and seek approval before modifying the database. Monitor dashboard billing quota separately; it may lag. No recurring notification/host configuration was changed.

## Disable ONLY if approved

```sql
SELECT cron.unschedule('cleanup-cron-run-history-30d');
```

This stops future cleanups, but cannot restore deleted records.

## Sources

- https://supabase.com/docs/guides/cron/quickstart
- https://www.postgresql.org/docs/17/routine-vacuuming.html
