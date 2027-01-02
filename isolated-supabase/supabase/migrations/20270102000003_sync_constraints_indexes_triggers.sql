-- sync 03: 제약조건·인덱스·트리거
-- 생성: scripts/isolated/sync/generateSyncMigrations.mjs (운영 카탈로그 읽기 전용 추출 기준, 멱등). 운영 DB 에는 실행하지 않는다 — 격리 스택 전용.
-- 데이터 변경 없음. 
set check_function_bodies = false;
set search_path = public, extensions;

do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_review_center_grants_pkey' and conrelid = 'nicepay_review_center_grants'::regclass) then
  alter table nicepay_review_center_grants add constraint "nicepay_review_center_grants_pkey" PRIMARY KEY (account_id, center_id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'phone_otp_send_attempts_pkey' and conrelid = 'phone_otp_send_attempts'::regclass) then
  alter table phone_otp_send_attempts add constraint "phone_otp_send_attempts_pkey" PRIMARY KEY (id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_checkout_gate_pkey' and conrelid = 'nicepay_checkout_gate'::regclass) then
  alter table nicepay_checkout_gate add constraint "nicepay_checkout_gate_pkey" PRIMARY KEY (id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_checkout_gate_audit_pkey' and conrelid = 'nicepay_checkout_gate_audit'::regclass) then
  alter table nicepay_checkout_gate_audit add constraint "nicepay_checkout_gate_audit_pkey" PRIMARY KEY (id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_review_actions_pkey' and conrelid = 'nicepay_review_actions'::regclass) then
  alter table nicepay_review_actions add constraint "nicepay_review_actions_pkey" PRIMARY KEY (id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'order_expiry_resolutions_pkey' and conrelid = 'order_expiry_resolutions'::regclass) then
  alter table order_expiry_resolutions add constraint "order_expiry_resolutions_pkey" PRIMARY KEY (id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'order_expiry_authz_pkey' and conrelid = 'order_expiry_authz'::regclass) then
  alter table order_expiry_authz add constraint "order_expiry_authz_pkey" PRIMARY KEY (txid, order_id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'center_deposit_accounts_pkey' and conrelid = 'center_deposit_accounts'::regclass) then
  alter table center_deposit_accounts add constraint "center_deposit_accounts_pkey" PRIMARY KEY (id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'bank_transfer_settings_pkey' and conrelid = 'bank_transfer_settings'::regclass) then
  alter table bank_transfer_settings add constraint "bank_transfer_settings_pkey" PRIMARY KEY (singleton);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_pg_approvals_pkey' and conrelid = 'nicepay_pg_approvals'::regclass) then
  alter table nicepay_pg_approvals add constraint "nicepay_pg_approvals_pkey" PRIMARY KEY (id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_review_wording_backup_20261105_pkey' and conrelid = 'nicepay_review_wording_backup_20261105'::regclass) then
  alter table nicepay_review_wording_backup_20261105 add constraint "nicepay_review_wording_backup_20261105_pkey" PRIMARY KEY (id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_pg_cancels_pkey' and conrelid = 'nicepay_pg_cancels'::regclass) then
  alter table nicepay_pg_cancels add constraint "nicepay_pg_cancels_pkey" PRIMARY KEY (id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'order_expiry_resolutions_order_id_key' and conrelid = 'order_expiry_resolutions'::regclass) then
  alter table order_expiry_resolutions add constraint "order_expiry_resolutions_order_id_key" UNIQUE (order_id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'center_deposit_accounts_center_id_key' and conrelid = 'center_deposit_accounts'::regclass) then
  alter table center_deposit_accounts add constraint "center_deposit_accounts_center_id_key" UNIQUE (center_id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_pg_approvals_tid_key' and conrelid = 'nicepay_pg_approvals'::regclass) then
  alter table nicepay_pg_approvals add constraint "nicepay_pg_approvals_tid_key" UNIQUE (tid);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_pg_cancels_cancel_tid_key' and conrelid = 'nicepay_pg_cancels'::regclass) then
  alter table nicepay_pg_cancels add constraint "nicepay_pg_cancels_cancel_tid_key" UNIQUE (cancel_tid);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_pg_cancels_order_id_pg_tid_key' and conrelid = 'nicepay_pg_cancels'::regclass) then
  alter table nicepay_pg_cancels add constraint "nicepay_pg_cancels_order_id_pg_tid_key" UNIQUE (order_id, pg_tid);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_checkout_gate_id_check' and conrelid = 'nicepay_checkout_gate'::regclass) then
  alter table nicepay_checkout_gate add constraint "nicepay_checkout_gate_id_check" CHECK (id);
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_checkout_gate_mode_check' and conrelid = 'nicepay_checkout_gate'::regclass) then
  alter table nicepay_checkout_gate add constraint "nicepay_checkout_gate_mode_check" CHECK ((mode = ANY (ARRAY['off'::text, 'reviewer'::text, 'public'::text])));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'order_expiry_resolutions_resolution_check' and conrelid = 'order_expiry_resolutions'::regclass) then
  alter table order_expiry_resolutions add constraint "order_expiry_resolutions_resolution_check" CHECK ((resolution = ANY (ARRAY['unpaid_cancelled'::text, 'refund_planned'::text, 'refund_completed'::text, 'period_adjusted'::text])));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'order_expiry_resolutions_reason_check' and conrelid = 'order_expiry_resolutions'::regclass) then
  alter table order_expiry_resolutions add constraint "order_expiry_resolutions_reason_check" CHECK ((length(btrim(reason)) >= 2));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'order_expiry_resolutions_received_amount_check' and conrelid = 'order_expiry_resolutions'::regclass) then
  alter table order_expiry_resolutions add constraint "order_expiry_resolutions_received_amount_check" CHECK (((received_amount IS NULL) OR (received_amount >= 0)));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'order_expiry_resolutions_received_method_check' and conrelid = 'order_expiry_resolutions'::regclass) then
  alter table order_expiry_resolutions add constraint "order_expiry_resolutions_received_method_check" CHECK (((received_method IS NULL) OR (received_method = ANY (ARRAY['cash'::text, 'transfer'::text, 'card'::text, 'other'::text]))));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'center_deposit_accounts_bank_name_check' and conrelid = 'center_deposit_accounts'::regclass) then
  alter table center_deposit_accounts add constraint "center_deposit_accounts_bank_name_check" CHECK (((length(btrim(bank_name)) >= 1) AND (length(btrim(bank_name)) <= 40)));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'center_deposit_accounts_account_number_check' and conrelid = 'center_deposit_accounts'::regclass) then
  alter table center_deposit_accounts add constraint "center_deposit_accounts_account_number_check" CHECK ((account_number ~ '^[0-9][0-9 -]{3,38}[0-9]$'::text));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'center_deposit_accounts_account_holder_name_check' and conrelid = 'center_deposit_accounts'::regclass) then
  alter table center_deposit_accounts add constraint "center_deposit_accounts_account_holder_name_check" CHECK (((length(btrim(account_holder_name)) >= 1) AND (length(btrim(account_holder_name)) <= 40)));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'bank_transfer_settings_singleton_check' and conrelid = 'bank_transfer_settings'::regclass) then
  alter table bank_transfer_settings add constraint "bank_transfer_settings_singleton_check" CHECK (singleton);
end if; end $$;
alter table orders drop constraint if exists "orders_payment_provider_check";
do $$ begin if not exists (select 1 from pg_constraint where conname = 'orders_payment_provider_check' and conrelid = 'orders'::regclass) then
  alter table orders add constraint "orders_payment_provider_check" CHECK (((payment_provider IS NULL) OR (payment_provider = ANY (ARRAY['mock'::text, 'toss'::text, 'portone'::text, 'nicepay'::text]))));
end if; end $$;
alter table payments drop constraint if exists "payments_payment_provider_check";
do $$ begin if not exists (select 1 from pg_constraint where conname = 'payments_payment_provider_check' and conrelid = 'payments'::regclass) then
  alter table payments add constraint "payments_payment_provider_check" CHECK (((payment_provider IS NULL) OR (payment_provider = ANY (ARRAY['mock'::text, 'toss'::text, 'portone'::text, 'nicepay'::text]))));
end if; end $$;
alter table orders drop constraint if exists "orders_status_check";
do $$ begin if not exists (select 1 from pg_constraint where conname = 'orders_status_check' and conrelid = 'orders'::regclass) then
  alter table orders add constraint "orders_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'paid'::text, 'cancelled'::text, 'done'::text, 'approving'::text])));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'orders_pg_review_reason_check' and conrelid = 'orders'::regclass) then
  alter table orders add constraint "orders_pg_review_reason_check" CHECK (((pg_review_reason IS NULL) OR (pg_review_reason = ANY (ARRAY['netcancel_failed'::text, 'confirm_state_unknown'::text, 'stale_claim'::text]))));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_review_actions_action_check' and conrelid = 'nicepay_review_actions'::regclass) then
  alter table nicepay_review_actions add constraint "nicepay_review_actions_action_check" CHECK ((action = ANY (ARRAY['release'::text, 'mark_review'::text, 'resolve_release'::text, 'resolve_cancel'::text, 'resolve_confirm'::text])));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_review_actions_actor_check' and conrelid = 'nicepay_review_actions'::regclass) then
  alter table nicepay_review_actions add constraint "nicepay_review_actions_actor_check" CHECK ((length(btrim(actor)) >= 2));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_pg_approvals_tid_check' and conrelid = 'nicepay_pg_approvals'::regclass) then
  alter table nicepay_pg_approvals add constraint "nicepay_pg_approvals_tid_check" CHECK ((length(btrim(tid)) >= 4));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_pg_approvals_amount_check' and conrelid = 'nicepay_pg_approvals'::regclass) then
  alter table nicepay_pg_approvals add constraint "nicepay_pg_approvals_amount_check" CHECK ((amount > 0));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_pg_approvals_response_digest_check' and conrelid = 'nicepay_pg_approvals'::regclass) then
  alter table nicepay_pg_approvals add constraint "nicepay_pg_approvals_response_digest_check" CHECK ((response_digest ~ '^[0-9a-f]{64}$'::text));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_pg_cancels_cancel_tid_check' and conrelid = 'nicepay_pg_cancels'::regclass) then
  alter table nicepay_pg_cancels add constraint "nicepay_pg_cancels_cancel_tid_check" CHECK ((length(btrim(cancel_tid)) >= 4));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_pg_cancels_cancel_amount_check' and conrelid = 'nicepay_pg_cancels'::regclass) then
  alter table nicepay_pg_cancels add constraint "nicepay_pg_cancels_cancel_amount_check" CHECK ((cancel_amount > 0));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_pg_cancels_source_check' and conrelid = 'nicepay_pg_cancels'::regclass) then
  alter table nicepay_pg_cancels add constraint "nicepay_pg_cancels_source_check" CHECK ((source = ANY (ARRAY['api_response'::text, 'admin_console'::text])));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_pg_cancels_actor_check' and conrelid = 'nicepay_pg_cancels'::regclass) then
  alter table nicepay_pg_cancels add constraint "nicepay_pg_cancels_actor_check" CHECK ((length(btrim(actor)) >= 2));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_pg_cancels_check' and conrelid = 'nicepay_pg_cancels'::regclass) then
  alter table nicepay_pg_cancels add constraint "nicepay_pg_cancels_check" CHECK (((approver IS NULL) OR ((length(btrim(approver)) >= 2) AND (btrim(approver) <> btrim(actor)))));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_pg_cancels_response_digest_check' and conrelid = 'nicepay_pg_cancels'::regclass) then
  alter table nicepay_pg_cancels add constraint "nicepay_pg_cancels_response_digest_check" CHECK (((response_digest IS NULL) OR (response_digest ~ '^[0-9a-f]{64}$'::text)));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_pg_cancels_check1' and conrelid = 'nicepay_pg_cancels'::regclass) then
  alter table nicepay_pg_cancels add constraint "nicepay_pg_cancels_check1" CHECK ((((source = 'admin_console'::text) AND (approver IS NOT NULL)) OR ((source = 'api_response'::text) AND (response_digest IS NOT NULL))));
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_review_center_grants_account_id_fkey' and conrelid = 'nicepay_review_center_grants'::regclass) then
  alter table nicepay_review_center_grants add constraint "nicepay_review_center_grants_account_id_fkey" FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_review_center_grants_center_id_fkey' and conrelid = 'nicepay_review_center_grants'::regclass) then
  alter table nicepay_review_center_grants add constraint "nicepay_review_center_grants_center_id_fkey" FOREIGN KEY (center_id) REFERENCES centers(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'notification_logs_message_id_fkey' and conrelid = 'notification_logs'::regclass) then
  alter table notification_logs add constraint "notification_logs_message_id_fkey" FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE SET NULL;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'point_transactions_review_id_fkey' and conrelid = 'point_transactions'::regclass) then
  alter table point_transactions add constraint "point_transactions_review_id_fkey" FOREIGN KEY (review_id) REFERENCES center_reviews(id) ON DELETE SET NULL;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_review_actions_order_id_fkey' and conrelid = 'nicepay_review_actions'::regclass) then
  alter table nicepay_review_actions add constraint "nicepay_review_actions_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'order_expiry_resolutions_order_id_fkey' and conrelid = 'order_expiry_resolutions'::regclass) then
  alter table order_expiry_resolutions add constraint "order_expiry_resolutions_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'order_expiry_resolutions_center_id_fkey' and conrelid = 'order_expiry_resolutions'::regclass) then
  alter table order_expiry_resolutions add constraint "order_expiry_resolutions_center_id_fkey" FOREIGN KEY (center_id) REFERENCES centers(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'order_expiry_resolutions_membership_id_fkey' and conrelid = 'order_expiry_resolutions'::regclass) then
  alter table order_expiry_resolutions add constraint "order_expiry_resolutions_membership_id_fkey" FOREIGN KEY (membership_id) REFERENCES memberships(id) ON DELETE SET NULL;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'order_expiry_resolutions_handled_by_fkey' and conrelid = 'order_expiry_resolutions'::regclass) then
  alter table order_expiry_resolutions add constraint "order_expiry_resolutions_handled_by_fkey" FOREIGN KEY (handled_by) REFERENCES accounts(id) ON DELETE SET NULL;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'order_expiry_resolutions_refund_completed_by_fkey' and conrelid = 'order_expiry_resolutions'::regclass) then
  alter table order_expiry_resolutions add constraint "order_expiry_resolutions_refund_completed_by_fkey" FOREIGN KEY (refund_completed_by) REFERENCES accounts(id) ON DELETE SET NULL;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'center_deposit_accounts_center_id_fkey' and conrelid = 'center_deposit_accounts'::regclass) then
  alter table center_deposit_accounts add constraint "center_deposit_accounts_center_id_fkey" FOREIGN KEY (center_id) REFERENCES centers(id) ON DELETE CASCADE;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'center_deposit_accounts_updated_by_fkey' and conrelid = 'center_deposit_accounts'::regclass) then
  alter table center_deposit_accounts add constraint "center_deposit_accounts_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES accounts(id) ON DELETE SET NULL;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'orders_deposit_confirmed_by_fkey' and conrelid = 'orders'::regclass) then
  alter table orders add constraint "orders_deposit_confirmed_by_fkey" FOREIGN KEY (deposit_confirmed_by) REFERENCES accounts(id) ON DELETE SET NULL;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_pg_approvals_order_id_fkey' and conrelid = 'nicepay_pg_approvals'::regclass) then
  alter table nicepay_pg_approvals add constraint "nicepay_pg_approvals_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_pg_cancels_order_id_fkey' and conrelid = 'nicepay_pg_cancels'::regclass) then
  alter table nicepay_pg_cancels add constraint "nicepay_pg_cancels_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT;
end if; end $$;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'nicepay_pg_cancels_pg_tid_fkey' and conrelid = 'nicepay_pg_cancels'::regclass) then
  alter table nicepay_pg_cancels add constraint "nicepay_pg_cancels_pg_tid_fkey" FOREIGN KEY (pg_tid) REFERENCES nicepay_pg_approvals(tid) ON DELETE RESTRICT;
end if; end $$;
CREATE INDEX IF NOT EXISTS idx_notification_logs_message_id ON public.notification_logs USING btree (message_id) WHERE (message_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_phone_otp_send_attempts_created ON public.phone_otp_send_attempts USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_phone_otp_send_attempts_ip_created ON public.phone_otp_send_attempts USING btree (ip_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS nicepay_pg_approvals_order_idx ON public.nicepay_pg_approvals USING btree (order_id, claim_id);
CREATE INDEX IF NOT EXISTS nicepay_review_actions_order_idx ON public.nicepay_review_actions USING btree (order_id, created_at);
CREATE INDEX IF NOT EXISTS order_expiry_resolutions_center_idx ON public.order_expiry_resolutions USING btree (center_id, handled_at DESC);
CREATE INDEX IF NOT EXISTS orders_pg_review_pending_idx ON public.orders USING btree (pg_review_at) WHERE (pg_review_at IS NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS orders_pg_tid_unique ON public.orders USING btree (pg_tid) WHERE (pg_tid IS NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS uq_notification_logs_message_profile_sent ON public.notification_logs USING btree (message_id, profile_id) WHERE ((status = 'sent'::text) AND (message_id IS NOT NULL));
CREATE UNIQUE INDEX IF NOT EXISTS uq_point_transactions_review_reward ON public.point_transactions USING btree (review_id) WHERE (review_id IS NOT NULL);
drop trigger if exists "trg_accounts_nicepay_review_access_admin_only" on public."accounts";
CREATE TRIGGER trg_accounts_nicepay_review_access_admin_only BEFORE INSERT OR UPDATE ON public.accounts FOR EACH ROW EXECUTE FUNCTION enforce_nicepay_review_access_admin_only();
drop trigger if exists "trg_cart_items_nicepay_review_guard" on public."cart_items";
CREATE TRIGGER trg_cart_items_nicepay_review_guard BEFORE INSERT ON public.cart_items FOR EACH ROW EXECUTE FUNCTION nicepay_review_guard_center();
drop trigger if exists "trg_cart_items_nicepay_review_guard_upd" on public."cart_items";
CREATE TRIGGER trg_cart_items_nicepay_review_guard_upd BEFORE UPDATE OF center_id, product_id ON public.cart_items FOR EACH ROW WHEN (((old.center_id IS DISTINCT FROM new.center_id) OR (old.product_id IS DISTINCT FROM new.product_id))) EXECUTE FUNCTION nicepay_review_guard_center();
drop trigger if exists "trg_center_settings_limit_guard" on public."center_settings";
CREATE TRIGGER trg_center_settings_limit_guard BEFORE INSERT OR UPDATE ON public.center_settings FOR EACH ROW EXECUTE FUNCTION center_settings_limit_guard();
drop trigger if exists "trg_centers_nicepay_review_admin_only" on public."centers";
CREATE TRIGGER trg_centers_nicepay_review_admin_only BEFORE INSERT OR UPDATE ON public.centers FOR EACH ROW EXECUTE FUNCTION enforce_center_nicepay_review_admin_only();
drop trigger if exists "trg_guard_center_insert" on public."centers";
CREATE TRIGGER trg_guard_center_insert BEFORE INSERT ON public.centers FOR EACH ROW EXECUTE FUNCTION guard_center_insert();
drop trigger if exists "trg_memberships_nicepay_review_guard" on public."memberships";
CREATE TRIGGER trg_memberships_nicepay_review_guard BEFORE INSERT ON public.memberships FOR EACH ROW EXECUTE FUNCTION nicepay_review_guard_center();
drop trigger if exists "trg_memberships_nicepay_review_guard_upd" on public."memberships";
CREATE TRIGGER trg_memberships_nicepay_review_guard_upd BEFORE UPDATE OF center_id, product_id ON public.memberships FOR EACH ROW WHEN (((old.center_id IS DISTINCT FROM new.center_id) OR (old.product_id IS DISTINCT FROM new.product_id))) EXECUTE FUNCTION nicepay_review_guard_center();
drop trigger if exists "nicepay_checkout_gate_audit" on public."nicepay_checkout_gate";
CREATE TRIGGER nicepay_checkout_gate_audit AFTER INSERT OR UPDATE ON public.nicepay_checkout_gate FOR EACH ROW EXECUTE FUNCTION nicepay_checkout_gate_audit_fn();
drop trigger if exists "nicepay_checkout_gate_no_delete" on public."nicepay_checkout_gate";
CREATE TRIGGER nicepay_checkout_gate_no_delete BEFORE DELETE ON public.nicepay_checkout_gate FOR EACH ROW EXECUTE FUNCTION nicepay_checkout_gate_immutable_fn();
drop trigger if exists "nicepay_checkout_gate_audit_append_only" on public."nicepay_checkout_gate_audit";
CREATE TRIGGER nicepay_checkout_gate_audit_append_only BEFORE DELETE OR UPDATE ON public.nicepay_checkout_gate_audit FOR EACH ROW EXECUTE FUNCTION nicepay_checkout_gate_immutable_fn();
drop trigger if exists "nicepay_pg_approvals_append_only" on public."nicepay_pg_approvals";
CREATE TRIGGER nicepay_pg_approvals_append_only BEFORE DELETE OR UPDATE ON public.nicepay_pg_approvals FOR EACH ROW EXECUTE FUNCTION nicepay_pg_approvals_append_only();
drop trigger if exists "nicepay_pg_cancels_append_only" on public."nicepay_pg_cancels";
CREATE TRIGGER nicepay_pg_cancels_append_only BEFORE DELETE OR UPDATE ON public.nicepay_pg_cancels FOR EACH ROW EXECUTE FUNCTION nicepay_pg_cancels_append_only();
drop trigger if exists "nicepay_review_actions_append_only" on public."nicepay_review_actions";
CREATE TRIGGER nicepay_review_actions_append_only BEFORE DELETE OR UPDATE ON public.nicepay_review_actions FOR EACH ROW EXECUTE FUNCTION nicepay_review_actions_append_only();
drop trigger if exists "trg_nicepay_review_center_grant_valid" on public."nicepay_review_center_grants";
CREATE TRIGGER trg_nicepay_review_center_grant_valid BEFORE INSERT OR UPDATE ON public.nicepay_review_center_grants FOR EACH ROW EXECUTE FUNCTION enforce_nicepay_review_center_grant_valid();
drop trigger if exists "orders_bank_transfer_guard" on public."orders";
CREATE TRIGGER orders_bank_transfer_guard BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION orders_bank_transfer_guard();
drop trigger if exists "orders_bank_transfer_prepare" on public."orders";
CREATE TRIGGER orders_bank_transfer_prepare BEFORE INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION orders_bank_transfer_prepare();
drop trigger if exists "orders_guard_expired_resolution" on public."orders";
CREATE TRIGGER orders_guard_expired_resolution BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION orders_guard_expired_resolution();
drop trigger if exists "orders_guard_nicepay_create" on public."orders";
CREATE TRIGGER orders_guard_nicepay_create BEFORE INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION orders_guard_nicepay_create();
drop trigger if exists "orders_guard_pg_state" on public."orders";
CREATE TRIGGER orders_guard_pg_state BEFORE INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION orders_guard_pg_state();
drop trigger if exists "trg_orders_nicepay_review_guard" on public."orders";
CREATE TRIGGER trg_orders_nicepay_review_guard BEFORE INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION nicepay_review_guard_center();
drop trigger if exists "trg_orders_nicepay_review_guard_upd" on public."orders";
CREATE TRIGGER trg_orders_nicepay_review_guard_upd BEFORE UPDATE OF center_id, product_id ON public.orders FOR EACH ROW WHEN (((old.center_id IS DISTINCT FROM new.center_id) OR (old.product_id IS DISTINCT FROM new.product_id))) EXECUTE FUNCTION nicepay_review_guard_center();
drop trigger if exists "payments_bank_transfer_breakdown" on public."payments";
CREATE TRIGGER payments_bank_transfer_breakdown BEFORE INSERT ON public.payments FOR EACH ROW EXECUTE FUNCTION payments_bank_transfer_breakdown();
drop trigger if exists "trg_purchase_requests_nicepay_review_guard" on public."purchase_requests";
CREATE TRIGGER trg_purchase_requests_nicepay_review_guard BEFORE INSERT ON public.purchase_requests FOR EACH ROW EXECUTE FUNCTION nicepay_review_guard_center();
drop trigger if exists "trg_purchase_requests_nicepay_review_guard_upd" on public."purchase_requests";
CREATE TRIGGER trg_purchase_requests_nicepay_review_guard_upd BEFORE UPDATE OF center_id, product_id ON public.purchase_requests FOR EACH ROW WHEN (((old.center_id IS DISTINCT FROM new.center_id) OR (old.product_id IS DISTINCT FROM new.product_id))) EXECUTE FUNCTION nicepay_review_guard_center();
drop trigger if exists "trg_reservations_nicepay_review_guard" on public."reservations";
CREATE TRIGGER trg_reservations_nicepay_review_guard BEFORE INSERT ON public.reservations FOR EACH ROW EXECUTE FUNCTION nicepay_review_guard_center();
drop trigger if exists "trg_reservations_nicepay_review_guard_upd" on public."reservations";
CREATE TRIGGER trg_reservations_nicepay_review_guard_upd BEFORE UPDATE OF class_id, membership_id ON public.reservations FOR EACH ROW WHEN (((old.class_id IS DISTINCT FROM new.class_id) OR (old.membership_id IS DISTINCT FROM new.membership_id))) EXECUTE FUNCTION nicepay_review_guard_center();
