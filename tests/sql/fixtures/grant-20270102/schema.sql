-- 자동 생성(격리 DB = 운영 동기화 스키마 S2, 2027-01-02): 파일럿 SQL 후보 테스트에 필요한 테이블의 컬럼·기본값·CHECK·유니크 인덱스. FK·RLS·트리거는 넣지 않는다(함수 자체의 검사를 시험하기 위함).

create table public.accounts (
  id uuid default gen_random_uuid(),
  auth_id uuid,
  name text,
  phone text,
  is_member boolean default true,
  is_manager boolean default false,
  created_at timestamp with time zone default now(),
  is_platform_admin boolean default false,
  address text,
  deactivated_at timestamp with time zone,
  pg_checkout_override boolean default false,
  merged_into uuid,
  marketing_consent boolean default false,
  marketing_consent_at timestamp with time zone,
  nicepay_review_access boolean default false,
  constraint accounts_pkey PRIMARY KEY (id)
);

create table public.profiles (
  id uuid default gen_random_uuid(),
  account_id uuid,
  name text,
  label text,
  birth_date date,
  is_primary boolean default false,
  created_at timestamp with time zone default now(),
  gender text,
  shoe_size text,
  phone text,
  avatar_url text,
  memo text,
  nickname text,
  cloth_size text,
  address text,
  deleted_at timestamp with time zone,
  constraint profiles_pkey PRIMARY KEY (id)
);

create table public.centers (
  id uuid default gen_random_uuid(),
  name text,
  address text,
  phone text,
  latitude numeric(9,6),
  longitude numeric(9,6),
  business_number text,
  business_license_url text,
  status text default 'pending'::text,
  reject_reason text,
  payment_methods text[] default '{card,transfer,onsite}'::text[],
  created_at timestamp with time zone default now(),
  intro text,
  photo_url text,
  instagram text,
  kakao text,
  sns text,
  categories text[] default '{}'::text[],
  intro_blocks jsonb default '[]'::jsonb,
  pay_methods text[],
  review_point integer default 1000,
  is_internal boolean default false,
  is_nicepay_review boolean default false,
  constraint centers_pkey PRIMARY KEY (id),
  constraint centers_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])))
);

create table public.center_members (
  id uuid default gen_random_uuid(),
  center_id uuid,
  profile_id uuid,
  grade_id uuid,
  registered_at date default CURRENT_DATE,
  last_attended_at date,
  app_linked boolean default false,
  app_email text,
  memo text,
  status text default 'active'::text,
  dormant_since timestamp with time zone,
  constraint center_members_pkey PRIMARY KEY (id),
  constraint center_members_status_check CHECK ((status = ANY (ARRAY['active'::text, 'expired'::text, 'dormant'::text])))
);

create table public.center_settings (
  center_id uuid,
  private_book_days_before integer default 1,
  private_book_time time without time zone default '22:00:00'::time without time zone,
  group_book_days_before integer default 1,
  group_book_time time without time zone default '22:00:00'::time without time zone,
  private_cancel_days_before integer default 1,
  private_cancel_time time without time zone default '22:00:00'::time without time zone,
  group_cancel_days_before integer default 1,
  group_cancel_time time without time zone default '22:00:00'::time without time zone,
  same_day_change_hours integer default 24,
  same_day_change_minutes integer default 0,
  autocancel_hours integer default 0,
  autocancel_minutes integer default 0,
  waitlist_auto_hours integer default 0,
  waitlist_auto_minutes integer default 0,
  waitlist_weekly_limit integer default 0,
  daily_book_limit_enabled boolean default false,
  daily_book_limit integer,
  private_open_days_before integer default 60,
  private_open_time time without time zone default '15:00:00'::time without time zone,
  group_open_days_before integer default 60,
  group_open_time time without time zone default '15:00:00'::time without time zone,
  private_slot_unit text default '30min'::text,
  private_max_concurrent_enabled boolean default false,
  private_max_concurrent integer,
  show_group_reserved_count boolean default true,
  show_group_waitlist_count boolean default true,
  use_inquiry_board boolean default true,
  show_all_classes boolean default true,
  use_locker boolean default false,
  deduct_on_late_cancel boolean default false,
  auto_unpaid_input boolean default false,
  use_lounge boolean default true,
  show_point_history boolean default true,
  updated_at timestamp with time zone default now(),
  allow_same_day_booking boolean default true,
  unlimited_pass_revenue_mode text default 'usage_split'::text,
  autocancel_enabled boolean default false,
  constraint center_settings_pkey PRIMARY KEY (center_id),
  constraint center_settings_private_slot_unit_check CHECK ((private_slot_unit = ANY (ARRAY['hour'::text, '30min'::text, '20min'::text, '15min'::text, '10min'::text, '5min'::text]))),
  constraint center_settings_unlimited_pass_revenue_mode_check CHECK ((unlimited_pass_revenue_mode = ANY (ARRAY['usage_split'::text, 'purchase_date_full'::text])))
);

create table public.center_holidays (
  id uuid default gen_random_uuid(),
  center_id uuid,
  holiday_date date,
  reason text,
  constraint center_holidays_pkey PRIMARY KEY (id)
);

create table public.center_roles (
  id uuid default gen_random_uuid(),
  center_id uuid,
  name text,
  role_key text,
  is_system boolean default false,
  is_owner boolean default false,
  sort_order integer default 0,
  created_at timestamp with time zone default now(),
  constraint center_roles_pkey PRIMARY KEY (id)
);

create table public.role_permissions (
  id uuid default gen_random_uuid(),
  role_id uuid,
  permission_key text,
  constraint role_permissions_pkey PRIMARY KEY (id)
);

create table public.manager_centers (
  id uuid default gen_random_uuid(),
  account_id uuid,
  center_id uuid,
  role_id uuid,
  specialty text,
  status text default 'pending'::text,
  created_at timestamp with time zone default now(),
  constraint manager_centers_pkey PRIMARY KEY (id),
  constraint manager_centers_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'active'::text, 'suspended'::text])))
);

create table public.account_center_permissions (
  id uuid default gen_random_uuid(),
  manager_center_id uuid,
  permission_key text,
  grant_type text,
  created_at timestamp with time zone default now(),
  constraint account_center_permissions_grant_type_check CHECK ((grant_type = ANY (ARRAY['allow'::text, 'deny'::text]))),
  constraint account_center_permissions_pkey PRIMARY KEY (id)
);

create table public.classes (
  id uuid default gen_random_uuid(),
  center_id uuid,
  title text,
  description text,
  class_format text default 'group'::text,
  class_type_id uuid,
  room_id uuid,
  place text,
  start_time timestamp with time zone,
  end_time timestamp with time zone,
  min_capacity integer default 1,
  capacity integer default 1,
  booking_deadline_min integer,
  cancel_deadline_min integer,
  autocancel_deadline_min integer,
  waitlist_deadline_min integer,
  status text default 'open'::text,
  created_at timestamp with time zone default now(),
  recurring_group_id uuid,
  allow_goods boolean default false,
  pass_selection_mode text default 'all'::text,
  allow_cancel boolean default true,
  constraint classes_class_format_check CHECK ((class_format = ANY (ARRAY['group'::text, 'private'::text]))),
  constraint classes_pass_selection_mode_check CHECK ((pass_selection_mode = ANY (ARRAY['all'::text, 'selected'::text]))),
  constraint classes_pkey PRIMARY KEY (id),
  constraint classes_private_capacity_check CHECK (((class_format <> 'private'::text) OR (capacity = 1))),
  constraint classes_status_check CHECK ((status = ANY (ARRAY['open'::text, 'closed'::text, 'cancelled'::text])))
);

create table public.class_trainers (
  id uuid default gen_random_uuid(),
  class_id uuid,
  account_id uuid,
  sort_order integer default 0,
  constraint class_trainers_pkey PRIMARY KEY (id)
);

create table public.reservations (
  id uuid default gen_random_uuid(),
  class_id uuid,
  profile_id uuid,
  membership_id uuid,
  status text default 'confirmed'::text,
  waitlist_order integer,
  created_at timestamp with time zone default now(),
  member_memo text,
  reservation_type text default 'MEMBER'::text,
  reservation_source text default 'USER'::text,
  created_by_account_id uuid,
  admin_reason_code text,
  admin_reason_detail text,
  is_capacity_override boolean default false,
  membership_consumed boolean default true,
  cancelled_by uuid,
  cancel_reason text,
  cancelled_at timestamp with time zone,
  updated_at timestamp with time zone default now(),
  cancel_source text,
  constraint reservations_admin_reason_code_check CHECK (((admin_reason_code IS NULL) OR (admin_reason_code = ANY (ARRAY['MEMBER_REQUEST'::text, 'MAKEUP_CLASS'::text, 'TRIAL'::text, 'EVENT'::text, 'SERVICE_COMPENSATION'::text, 'CENTER_OPERATION'::text, 'VIP_INVITATION'::text, 'ERROR_CORRECTION'::text, 'OTHER'::text])))),
  constraint reservations_admin_reason_detail_check CHECK (((admin_reason_detail IS NULL) OR (char_length(admin_reason_detail) <= 200))),
  constraint reservations_cancel_source_check CHECK (((cancel_source IS NULL) OR (cancel_source = ANY (ARRAY['MEMBER'::text, 'ADMIN'::text, 'HOLIDAY'::text])))),
  constraint reservations_pkey PRIMARY KEY (id),
  constraint reservations_reservation_source_check CHECK ((reservation_source = ANY (ARRAY['USER'::text, 'ADMIN'::text, 'SYSTEM'::text]))),
  constraint reservations_reservation_type_check CHECK ((reservation_type = ANY (ARRAY['MEMBER'::text, 'ADMIN_ASSIGNMENT'::text, 'ADMIN_FREE'::text]))),
  constraint reservations_status_check CHECK ((status = ANY (ARRAY['confirmed'::text, 'waitlisted'::text, 'cancelled'::text, 'attended'::text, 'no_show'::text])))
);

create table public.memberships (
  id uuid default gen_random_uuid(),
  profile_id uuid,
  center_id uuid,
  product_name text,
  pass_type text default 'count'::text,
  total_count integer,
  remaining_count integer,
  starts_at date default CURRENT_DATE,
  expires_at date,
  auto_renew boolean default false,
  paused_from date,
  paused_until date,
  allow_multi_booking boolean default false,
  status text default 'active'::text,
  trainer_account_id uuid,
  issued_at date default CURRENT_DATE,
  updated_at timestamp with time zone default now(),
  created_at timestamp with time zone default now(),
  product_id uuid,
  bound_profile_id uuid,
  bound_day_of_week integer,
  bound_start_time time without time zone,
  selected_size text,
  auto_book_requested boolean default false,
  pg_refund_started_at timestamp with time zone,
  constraint memberships_pass_type_check CHECK ((pass_type = ANY (ARRAY['count'::text, 'period'::text]))),
  constraint memberships_pkey PRIMARY KEY (id),
  constraint memberships_remaining_not_negative CHECK (((remaining_count IS NULL) OR (remaining_count >= 0))),
  constraint memberships_status_check CHECK ((status = ANY (ARRAY['active'::text, 'expired'::text, 'paused'::text, 'refunded'::text, 'transferred'::text])))
);

create table public.products (
  id uuid default gen_random_uuid(),
  center_id uuid,
  name text,
  price integer default 0,
  pass_type text default 'count'::text,
  total_count integer,
  is_on_sale boolean default true,
  is_active boolean default true,
  created_at timestamp with time zone default now(),
  product_kind text default 'pass'::text,
  unlimited boolean default false,
  description text,
  sizes text[],
  auto_book_days integer[],
  unlimited_pass boolean default false,
  expiry_mode text default 'none'::text,
  expiry_days integer,
  expiry_date date,
  group_label text,
  rolling_month_cutoff_day integer,
  rolling_month_allow_early_use boolean default false,
  max_quantity integer,
  visibility_type text default 'all'::text,
  coupon_eligible boolean default true,
  weekday_selectable boolean default false,
  time_selectable boolean default false,
  purchase_count_selectable boolean default false,
  constraint products_expiry_mode_check CHECK ((expiry_mode = ANY (ARRAY['none'::text, 'days'::text, 'date'::text, 'rolling_month'::text]))),
  constraint products_kind_check CHECK ((product_kind = ANY (ARRAY['pass'::text, 'goods'::text]))),
  constraint products_max_quantity_positive CHECK (((max_quantity IS NULL) OR (max_quantity > 0))),
  constraint products_pass_type_check CHECK ((pass_type = ANY (ARRAY['count'::text, 'period'::text]))),
  constraint products_pkey PRIMARY KEY (id),
  constraint products_rolling_month_cutoff_day_check CHECK (((rolling_month_cutoff_day IS NULL) OR ((rolling_month_cutoff_day >= 1) AND (rolling_month_cutoff_day <= 31)))),
  constraint products_selectable_count_check CHECK (((NOT purchase_count_selectable) OR ((unlimited = false) AND (unlimited_pass = false)))),
  constraint products_visibility_type_check CHECK ((visibility_type = ANY (ARRAY['all'::text, 'grades'::text, 'selected_members'::text])))
);

create table public.payments (
  id uuid default gen_random_uuid(),
  profile_id uuid,
  center_id uuid,
  membership_id uuid,
  product_pass_id uuid,
  sale_type text default 'new'::text,
  revenue_category text default 'membership'::text,
  card_amount integer default 0,
  cash_amount integer default 0,
  transfer_amount integer default 0,
  point_amount integer default 0,
  total_amount integer default 0,
  unpaid_amount integer default 0,
  penalty_amount integer default 0,
  per_session_amount integer,
  total_sessions integer,
  trainer_account_id uuid,
  paid_at timestamp with time zone default now(),
  memo text,
  pg_transaction_id text,
  status text default 'paid'::text,
  virtual_account_bank text,
  virtual_account_number text,
  virtual_account_due_at timestamp with time zone,
  created_at timestamp with time zone default now(),
  direct_amount integer default 0,
  payment_provider text,
  settlement_status text default 'not_applicable'::text,
  linked_unpaid_payment_id uuid,
  order_id uuid,
  constraint payments_payment_provider_check CHECK (((payment_provider IS NULL) OR (payment_provider = ANY (ARRAY['mock'::text, 'toss'::text, 'portone'::text, 'nicepay'::text])))),
  constraint payments_pkey PRIMARY KEY (id),
  constraint payments_revenue_category_check CHECK ((revenue_category = ANY (ARRAY['membership'::text, 'class'::text, 'etc'::text]))),
  constraint payments_sale_type_check CHECK ((sale_type = ANY (ARRAY['new'::text, 'renew'::text, 'trial'::text, 'upgrade'::text, 'refund'::text, 'unpaid_pay'::text, 'transfer_fee'::text, 'service'::text]))),
  constraint payments_settlement_status_check CHECK ((settlement_status = ANY (ARRAY['not_applicable'::text, 'pending'::text, 'requested'::text, 'paid_out'::text, 'failed'::text]))),
  constraint payments_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'paid'::text, 'refunded'::text, 'failed'::text])))
);

create table public.orders (
  id uuid default gen_random_uuid(),
  center_id uuid,
  profile_id uuid,
  product_id uuid,
  product_name text,
  amount integer default 0,
  pay_method text,
  status text default 'pending'::text,
  created_at timestamp with time zone default now(),
  paid_at timestamp with time zone,
  selected_size text,
  coupon_code text,
  discount_amount integer default 0,
  auto_book boolean default false,
  payment_provider text,
  verified boolean default false,
  points_used integer default 0,
  member_coupon_id uuid,
  selected_day_of_week integer,
  selected_start_time time without time zone,
  selected_count integer,
  product_amount_snapshot integer,
  deposit_account_holder text,
  deposit_account_number text,
  deposit_bank_name text,
  deposit_confirmed_at timestamp with time zone,
  deposit_confirmed_by uuid,
  deposit_guided_at timestamp with time zone,
  depositor_name text,
  pg_claim_id uuid,
  pg_claimed_at timestamp with time zone,
  pg_review_at timestamp with time zone,
  pg_review_reason text,
  pg_tid text,
  constraint orders_payment_provider_check CHECK (((payment_provider IS NULL) OR (payment_provider = ANY (ARRAY['mock'::text, 'toss'::text, 'portone'::text, 'nicepay'::text])))),
  constraint orders_pg_review_reason_check CHECK (((pg_review_reason IS NULL) OR (pg_review_reason = ANY (ARRAY['netcancel_failed'::text, 'confirm_state_unknown'::text, 'stale_claim'::text])))),
  constraint orders_pkey PRIMARY KEY (id),
  constraint orders_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'paid'::text, 'cancelled'::text, 'done'::text, 'approving'::text])))
);

create table public.member_coupons (
  id uuid default gen_random_uuid(),
  coupon_id uuid,
  center_member_id uuid,
  status text default 'available'::text,
  issued_at timestamp with time zone default now(),
  used_at timestamp with time zone,
  order_id uuid,
  created_at timestamp with time zone default now(),
  constraint member_coupons_pkey PRIMARY KEY (id),
  constraint member_coupons_status_check CHECK ((status = ANY (ARRAY['available'::text, 'used'::text, 'expired'::text, 'revoked'::text])))
);

create table public.admin_action_logs (
  id uuid default gen_random_uuid(),
  center_id uuid,
  reservation_id uuid,
  action_type text,
  reservation_type text,
  reservation_source text,
  admin_id uuid,
  member_profile_id uuid,
  class_id uuid,
  membership_id uuid,
  source_unassigned_id uuid,
  reason_code text,
  reason_detail text,
  capacity_override boolean default false,
  membership_consumed boolean default false,
  member_name_snapshot text,
  class_title_snapshot text,
  class_start_snapshot timestamp with time zone,
  before_state jsonb,
  after_state jsonb,
  created_at timestamp with time zone default now(),
  constraint admin_action_logs_action_type_check CHECK ((action_type = ANY (ARRAY['CREATE_ASSIGNMENT'::text, 'CREATE_FREE'::text, 'CANCEL_ASSIGNMENT'::text, 'CANCEL_FREE'::text, 'NOTICE_CREATE'::text, 'NOTICE_DELETE'::text, 'CLASS_CREATE'::text, 'CLASS_UPDATE'::text, 'CLASS_CANCEL'::text, 'MEMBERSHIP_CREATE'::text, 'MEMBERSHIP_UPDATE'::text]))),
  constraint admin_action_logs_pkey PRIMARY KEY (id)
);

CREATE UNIQUE INDEX unique_active_reservation ON public.reservations USING btree (class_id, profile_id) WHERE (status = ANY (ARRAY['confirmed'::text, 'waitlisted'::text]));

CREATE OR REPLACE FUNCTION public.my_managed_center_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select center_id from manager_centers
    where account_id = my_account_id() and status = 'active';
$function$;

CREATE OR REPLACE FUNCTION public.has_permission(p_center_id uuid, p_permission text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    with me as (
        select mc.id as mc_id, r.is_owner, mc.role_id
        from manager_centers mc
        join center_roles r on r.id = mc.role_id and r.center_id = mc.center_id
        where mc.account_id = my_account_id()
          and mc.center_id = p_center_id
          and mc.status = 'active'
        limit 1
    )
    select coalesce((
        select
            case
                when m.is_owner then true
                when exists (
                    select 1 from account_center_permissions acp
                    where acp.manager_center_id = m.mc_id
                      and acp.permission_key = p_permission
                      and acp.grant_type = 'deny'
                ) then false
                when exists (
                    select 1 from account_center_permissions acp
                    where acp.manager_center_id = m.mc_id
                      and acp.permission_key = p_permission
                      and acp.grant_type = 'allow'
                ) then true
                when exists (
                    select 1 from role_permissions rp
                    where rp.role_id = m.role_id
                      and rp.permission_key = p_permission
                ) then true
                else false
            end
        from me m
    ), false);
$function$;

CREATE OR REPLACE FUNCTION public.can_manage_center_reservations(p_center_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select has_permission(p_center_id, 'schedule.makeup') or is_platform_admin();
$function$;

CREATE OR REPLACE FUNCTION public.calc_deadline(p_center_id uuid, p_class_format text, p_start_time timestamp with time zone, p_kind text)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 STABLE
AS $function$
declare
    v_settings record;
    v_days int;
    v_time time;
    v_class_date date;
    v_deadline_date date;
begin
    select * into v_settings from center_settings where center_id = p_center_id;
    if not found then
        return null;   -- 설정 없음 → 폴백
    end if;

    -- 형태 + 종류에 맞는 (일수, 시각) 선택
    if p_class_format = 'private' then
        if p_kind = 'book' then
            v_days := v_settings.private_book_days_before;
            v_time := v_settings.private_book_time;
        elsif p_kind = 'open' then
            v_days := v_settings.private_open_days_before;
            v_time := v_settings.private_open_time;
        else
            v_days := v_settings.private_cancel_days_before;
            v_time := v_settings.private_cancel_time;
        end if;
    else
        if p_kind = 'book' then
            v_days := v_settings.group_book_days_before;
            v_time := v_settings.group_book_time;
        elsif p_kind = 'open' then
            v_days := v_settings.group_open_days_before;
            v_time := v_settings.group_open_time;
        else
            v_days := v_settings.group_cancel_days_before;
            v_time := v_settings.group_cancel_time;
        end if;
    end if;

    -- 수업일(한국시간) 기준 N일 전 날짜의 HH:MM (한국시간) 을 마감으로
    v_class_date := (p_start_time at time zone 'Asia/Seoul')::date;
    v_deadline_date := v_class_date - make_interval(days => v_days);

    -- 한국시간의 (날짜 + 시각) 을 timestamptz 로
    return ((v_deadline_date::text || ' ' || v_time::text) || '+09')::timestamptz;
end;
$function$;

CREATE OR REPLACE FUNCTION public.is_profile_assignable(p_profile_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select exists (select 1 from profiles where id = p_profile_id);
$function$;
