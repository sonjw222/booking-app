# Production backup and recovery plan — approval pending

This is a design/runbook, not an installed backup. No production dump, credential generation, upload, paid plan, host schedule or restore performed. Existing backup audit PR #334 was merged; this document adds implementation gates after the cron cleanup.

## Current confirmed state

Free plan; dashboard scheduled backup access not included, PITR unavailable on current plan. No verified usable recovery point. DB quota can be restored without upgrading; that does not replace a recovery strategy. Actual center/adoption data makes recovery essential.

## Proposal (owner to approve destination and cost)

- Option A (recommended for active centers): Pro plan daily managed backups plus independently encrypted backups. Confirm actual billing in dashboard before purchase. DB snapshots do not contain Storage object contents.
- Option B: remain Free, run a private encrypted off-site backup on a trusted owner-controlled machine. Never place DB dumps, credentials, raw cron commands, auth tokens or user data in GitHub or CI artifacts. An always-on host is required for dependable scheduling; a sleeping laptop is not sufficient by itself.
- Initial suggested objective: daily DB and Storage backup, RPO up to 24 hours; shorter interval if center operation needs it. RTO must be measured, not asserted. Suggested retention: 7 daily + 4 weekly + 3 monthly encrypted generations, confirm retention/privacy and destination with owner.
- Use separate durable media/location from DB and machine; encryption key/password in owner-approved credential storage, separate from archive. Confirm storage service, encryption/access permissions and retention before copying data. No external storage recipient has been approved.

## Implementation sequence

1. Identify production project using known owner-approved ref in local config, never guess. Confirm Supabase CLI version and `supabase db dump --help` against current official docs; choose documented flags for roles, schema and data separately. Use authorized connection and avoid shell history, command-line secret leakage/logging. Run only read operations against production. No service role/DB credentials in Git.
2. Prepare encrypted destination and restrict access. Use a private temporary directory with restrictive permissions and cleanup only explicitly created files. Encrypt backup before persistent storage; verify ciphertext integrity and digest; keep manifest with timestamp, format, tool version, sizes and success/failure status, never raw credentials.
3. Back up roles/schema/data and inventory migration history; capture custom Auth/Storage schema objects and policies separately where documented. Preserve Auth identities/accounts and relationships for supported restoration; never export raw JWT/session or password material to logs or publish artifacts. Determine which provider-managed data, custom roles/role passwords, secrets, extensions, migrations, cron and Edge settings require separate supported recovery procedures. Do not assume a schema-only dump is complete. Plan safe handling of auth access and reauthentication after restore.
4. Independently back up authorized Storage object contents (metadata alone is insufficient). Enumerate inventory, verify object counts/checksums, encryption and restore policy. Do not upload outside approved destination. Document consistency window between DB and Storage snapshots.
5. Before scheduling, restore a backup into a fresh isolated, non-production environment with outbound notifications, actual payment, cron and production secrets disabled. Verify schema, functions, RLS, member/center relationships, membership/remaining counts, reservation, attendance, direct payment records, Auth and Storage behavior with safe isolated checks. Never restore into production as a test. Test the restoration of encrypted archive and key access; record restoration time, data cutoff and missing coverage. If use of real data in isolated environment is not approved, begin with synthetic fixtures and leave production recovery NOT TESTED.
6. Once approved and tested, add host scheduling with single-run locking, timeout, health notification containing only metadata, fail-closed if destination/key missing, skip production mutation, and retention deletion restricted to verified backup generations (no external target purge without approved retention). Keep at least one verified known-good prior generation. Monitor last-success age; failed backups must be actionable even when the host is offline.
7. Review access and perform restoration drills periodically. Never claim successful restore solely from dump exit status.

## Decision required

Owner chooses plan and concrete encrypted backup target (e.g., existing owner-controlled encrypted drive or an approved encrypted cloud location), key holder and host schedule. Actual copy, deployment, credential setup, charges and production restore require separate approval. On Free plan no managed backup has been demonstrated. Current status: DESIGN ONLY / NOT TESTED.

Official documentation:
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
