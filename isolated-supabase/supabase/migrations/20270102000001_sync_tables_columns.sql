-- sync 01: 운영에만 있는 테이블·컬럼
-- 생성: scripts/isolated/sync/generateSyncMigrations.mjs (운영 카탈로그 읽기 전용 추출 기준, 멱등). 운영 DB 에는 실행하지 않는다 — 격리 스택 전용.
-- 데이터 변경 없음. 테이블 = 운영에만 있는 것, 컬럼 = 기존 테이블에 없는 것만 추가.
set check_function_bodies = false;
set search_path = public, extensions;

create sequence if not exists public."nicepay_review_wording_backup_20261105_id_seq";

create table if not exists public."bank_transfer_settings" (
  "singleton" boolean DEFAULT true NOT NULL,
  "enabled" boolean DEFAULT false NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "note" text
);
alter table public."bank_transfer_settings" enable row level security;

create table if not exists public."center_deposit_accounts" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "center_id" uuid NOT NULL,
  "bank_name" text NOT NULL,
  "account_number" text NOT NULL,
  "account_holder_name" text NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "updated_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
alter table public."center_deposit_accounts" enable row level security;

create table if not exists public."nicepay_checkout_gate" (
  "id" boolean DEFAULT true NOT NULL,
  "mode" text DEFAULT 'off'::text NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" text DEFAULT CURRENT_USER NOT NULL
);
alter table public."nicepay_checkout_gate" enable row level security;

create table if not exists public."nicepay_checkout_gate_audit" (
  "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "mode" text NOT NULL,
  "changed_at" timestamp with time zone DEFAULT now() NOT NULL,
  "changed_by" text DEFAULT CURRENT_USER NOT NULL,
  "session_role" text DEFAULT COALESCE(NULLIF(current_setting('role'::text, true), ''::text), 'none'::text) NOT NULL
);
alter table public."nicepay_checkout_gate_audit" enable row level security;

create table if not exists public."nicepay_pg_approvals" (
  "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "order_id" uuid NOT NULL,
  "claim_id" uuid NOT NULL,
  "tid" text NOT NULL,
  "amount" integer NOT NULL,
  "response_digest" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
alter table public."nicepay_pg_approvals" enable row level security;

create table if not exists public."nicepay_pg_cancels" (
  "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "order_id" uuid NOT NULL,
  "pg_tid" text NOT NULL,
  "cancel_tid" text NOT NULL,
  "cancel_amount" integer NOT NULL,
  "source" text NOT NULL,
  "actor" text NOT NULL,
  "approver" text,
  "response_digest" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
alter table public."nicepay_pg_cancels" enable row level security;

create table if not exists public."nicepay_review_actions" (
  "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "order_id" uuid NOT NULL,
  "claim_id" uuid,
  "action" text NOT NULL,
  "evidence_type" text NOT NULL,
  "evidence_ref" text,
  "actor" text NOT NULL,
  "approver" text,
  "note" text,
  "tid" text,
  "status_before" text,
  "status_after" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
alter table public."nicepay_review_actions" enable row level security;

create table if not exists public."nicepay_review_center_grants" (
  "account_id" uuid NOT NULL,
  "center_id" uuid NOT NULL,
  "can_purchase" boolean DEFAULT false NOT NULL,
  "note" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
alter table public."nicepay_review_center_grants" enable row level security;

create table if not exists public."nicepay_review_wording_backup_20261105" (
  "id" bigint DEFAULT nextval('nicepay_review_wording_backup_20261105_id_seq'::regclass) NOT NULL,
  "batch" text NOT NULL,
  "table_name" text NOT NULL,
  "row_id" uuid NOT NULL,
  "column_name" text NOT NULL,
  "old_value" text,
  "new_value" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
alter sequence public."nicepay_review_wording_backup_20261105_id_seq" owned by public."nicepay_review_wording_backup_20261105"."id";
alter table public."nicepay_review_wording_backup_20261105" enable row level security;

create table if not exists public."order_expiry_authz" (
  "txid" bigint NOT NULL,
  "order_id" uuid NOT NULL,
  "new_expires_on" date
);
alter table public."order_expiry_authz" enable row level security;

create table if not exists public."order_expiry_resolutions" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL,
  "center_id" uuid NOT NULL,
  "resolution" text NOT NULL,
  "reason" text NOT NULL,
  "received_amount" integer,
  "received_at" date,
  "received_method" text,
  "new_expires_on" date,
  "membership_id" uuid,
  "product_expiry_date_snapshot" date,
  "handled_by" uuid,
  "handled_at" timestamp with time zone DEFAULT now() NOT NULL,
  "refund_completed_at" timestamp with time zone,
  "refund_completed_by" uuid,
  "refund_note" text,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
alter table public."order_expiry_resolutions" enable row level security;

create table if not exists public."phone_otp_send_attempts" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "ip_hash" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
alter table public."phone_otp_send_attempts" enable row level security;

alter table public."accounts" add column if not exists "nicepay_review_access" boolean DEFAULT false NOT NULL;
alter table public."centers" add column if not exists "is_nicepay_review" boolean DEFAULT false NOT NULL;
alter table public."messages" add column if not exists "claimed_at" timestamp with time zone;
alter table public."notification_logs" add column if not exists "error" text;
alter table public."notification_logs" add column if not exists "message_id" uuid;
alter table public."orders" add column if not exists "deposit_account_holder" text;
alter table public."orders" add column if not exists "deposit_account_number" text;
alter table public."orders" add column if not exists "deposit_bank_name" text;
alter table public."orders" add column if not exists "deposit_confirmed_at" timestamp with time zone;
alter table public."orders" add column if not exists "deposit_confirmed_by" uuid;
alter table public."orders" add column if not exists "deposit_guided_at" timestamp with time zone;
alter table public."orders" add column if not exists "depositor_name" text;
alter table public."orders" add column if not exists "pg_claim_id" uuid;
alter table public."orders" add column if not exists "pg_claimed_at" timestamp with time zone;
alter table public."orders" add column if not exists "pg_review_at" timestamp with time zone;
alter table public."orders" add column if not exists "pg_review_reason" text;
alter table public."orders" add column if not exists "pg_tid" text;
alter table public."point_transactions" add column if not exists "review_id" uuid;
