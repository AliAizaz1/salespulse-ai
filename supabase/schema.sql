-- ============================================================================
-- SalesPulse AI - Supabase PostgreSQL Schema (Strict $0 Free Tier)
-- Multi-User Isolated + Non-Recursive RLS + Sleep/Restart Recoverable
-- ============================================================================
-- Safe to re-run in Supabase Dashboard -> SQL Editor (idempotent DROP/CREATE).
-- All user data tables enforce Row-Level Security (RLS) via auth.uid() = user_id.
-- ============================================================================

-- 1. PROFILES (User Roles & Anonymous Flag)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  role TEXT NOT NULL DEFAULT 'visitor' CHECK (role IN ('visitor', 'admin')),
  is_anonymous BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Security-definer helper for checking admin role WITHOUT recursive RLS on profiles
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- Visitors can only read their own profile; no INSERT/UPDATE/DELETE policies exist
-- for regular users so visitors cannot self-escalate role to 'admin'.
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
CREATE POLICY "Admins can view all profiles"
  ON public.profiles FOR SELECT
  USING (public.is_admin());

-- Auto-create profile row on Supabase Auth signup (including anonymous sign-ins)
-- Hardcodes role = 'visitor' with fixed search_path to prevent privilege escalation.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, role, is_anonymous)
  VALUES (
    NEW.id,
    NEW.email,
    'visitor',
    COALESCE(NEW.is_anonymous, FALSE)
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. SEARCHES (With Sleep/Restart Recovery Checkpoints)
CREATE TABLE IF NOT EXISTS public.searches (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  business_type TEXT NOT NULL,
  location TEXT NOT NULL,
  target_count INTEGER NOT NULL DEFAULT 100,
  mode TEXT NOT NULL DEFAULT 'LIVE',
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT', 'QUEUED', 'RUNNING', 'PAUSED', 'STOPPING', 'STOPPED', 'COMPLETED', 'PARTIAL', 'FAILED')),
  total_discovered INTEGER NOT NULL DEFAULT 0,
  unique_businesses INTEGER NOT NULL DEFAULT 0,
  duplicates_removed INTEGER NOT NULL DEFAULT 0,
  websites_found INTEGER NOT NULL DEFAULT 0,
  public_emails_found INTEGER NOT NULL DEFAULT 0,
  public_phones_found INTEGER NOT NULL DEFAULT 0,
  hot_leads_count INTEGER NOT NULL DEFAULT 0,
  warm_leads_count INTEGER NOT NULL DEFAULT 0,
  low_leads_count INTEGER NOT NULL DEFAULT 0,
  query_plan JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_searches_user_created ON public.searches (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_searches_status ON public.searches (status);

ALTER TABLE public.searches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own searches" ON public.searches;
CREATE POLICY "Users manage own searches"
  ON public.searches FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 3. BUSINESSES (Discovered Prospects, Isolated Per User)
CREATE TABLE IF NOT EXISTS public.businesses (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  search_id TEXT NOT NULL REFERENCES public.searches(id) ON DELETE CASCADE,
  provider_place_id TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT '',
  zip TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT 'US',
  phone TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  website_status TEXT NOT NULL DEFAULT 'UNKNOWN',
  provider_profile_url TEXT NOT NULL DEFAULT '',
  rating DOUBLE PRECISION NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  business_status TEXT NOT NULL DEFAULT 'OPERATIONAL',
  latitude DOUBLE PRECISION NOT NULL DEFAULT 0,
  longitude DOUBLE PRECISION NOT NULL DEFAULT 0,
  categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  source TEXT NOT NULL DEFAULT '',
  source_query TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT 'LIVE',
  website_score INTEGER NOT NULL DEFAULT 0,
  scores_breakdown JSONB,
  opportunity_score INTEGER NOT NULL DEFAULT 0,
  priority TEXT NOT NULL DEFAULT 'LOW' CHECK (priority IN ('HOT', 'WARM', 'LOW')),
  google_mismatch_level TEXT NOT NULL DEFAULT 'LOW',
  recommended_service TEXT NOT NULL DEFAULT '',
  public_email TEXT NOT NULL DEFAULT '',
  email_status TEXT NOT NULL DEFAULT 'NO PUBLIC EMAIL',
  mx_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ai_summary TEXT NOT NULL DEFAULT '',
  sales_angle TEXT NOT NULL DEFAULT '',
  digital_weaknesses JSONB NOT NULL DEFAULT '[]'::jsonb,
  strengths JSONB NOT NULL DEFAULT '[]'::jsonb,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  analyzed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_businesses_user_search ON public.businesses (user_id, search_id);
CREATE INDEX IF NOT EXISTS idx_businesses_user_place ON public.businesses (user_id, provider_place_id);
CREATE INDEX IF NOT EXISTS idx_businesses_user_phone ON public.businesses (user_id, phone) WHERE phone <> '';

ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own businesses" ON public.businesses;
CREATE POLICY "Users manage own businesses"
  ON public.businesses FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 4. SEARCH EVENTS (Ordered Sequence for Reliable SSE Reconnection & Replay)
CREATE TABLE IF NOT EXISTS public.search_events (
  seq BIGSERIAL PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  search_id TEXT NOT NULL REFERENCES public.searches(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  data JSONB,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_search_events_search_seq ON public.search_events (search_id, seq ASC);
CREATE INDEX IF NOT EXISTS idx_search_events_user ON public.search_events (user_id);

ALTER TABLE public.search_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users view own search events" ON public.search_events;
CREATE POLICY "Users view own search events"
  ON public.search_events FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 5. LEADS (CRM Pipeline, Isolated Per User)
CREATE TABLE IF NOT EXISTS public.leads (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_prospect_id TEXT,
  source_search_id TEXT,
  company_name TEXT NOT NULL,
  owner_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT '',
  zip TEXT,
  rating DOUBLE PRECISION,
  review_count INTEGER,
  category TEXT,
  recommended_service TEXT,
  status TEXT NOT NULL DEFAULT 'NEW'
    CHECK (status IN ('NEW', 'INTERESTED', 'SCHEDULED', 'TALK_LATER', 'NOT_INTERESTED', 'DNC')),
  is_dialed BOOLEAN NOT NULL DEFAULT FALSE,
  dialed_at TIMESTAMPTZ,
  last_contacted_at TIMESTAMPTZ,
  next_follow_up_at TIMESTAMPTZ,
  next_follow_up_date TEXT,
  next_follow_up_time TEXT,
  next_follow_up_time_zone TEXT,
  notes JSONB NOT NULL DEFAULT '[]'::jsonb,
  activities JSONB NOT NULL DEFAULT '[]'::jsonb,
  call_logs JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_leads_user_created ON public.leads (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_user_phone ON public.leads (user_id, phone) WHERE phone <> '';

ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own leads" ON public.leads;
CREATE POLICY "Users manage own leads"
  ON public.leads FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 6. DELETED LEADS (Recycle Bin, Isolated Per User)
CREATE TABLE IF NOT EXISTS public.deleted_leads (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  payload JSONB NOT NULL,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_deleted_leads_user ON public.deleted_leads (user_id, deleted_at DESC);

ALTER TABLE public.deleted_leads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own deleted leads" ON public.deleted_leads;
CREATE POLICY "Users manage own deleted leads"
  ON public.deleted_leads FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 7. EXCEL LEADS (Separate Excel/Manual Upload Tab, Isolated Per User)
CREATE TABLE IF NOT EXISTS public.excel_leads (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  business_name TEXT NOT NULL,
  founder_name TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  city TEXT,
  category TEXT,
  notes TEXT,
  source_file TEXT,
  status TEXT NOT NULL DEFAULT 'NEW'
    CHECK (status IN ('NEW', 'INTERESTED', 'SCHEDULED', 'TALK_LATER', 'NOT_INTERESTED', 'DNC')),
  is_dialed BOOLEAN NOT NULL DEFAULT FALSE,
  dialed_at TIMESTAMPTZ,
  moved_to_crm_lead_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_excel_leads_user_created ON public.excel_leads (user_id, created_at DESC);

ALTER TABLE public.excel_leads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own excel leads" ON public.excel_leads;
CREATE POLICY "Users manage own excel leads"
  ON public.excel_leads FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 8. REMINDERS (Follow-up Notifications, Isolated Per User)
CREATE TABLE IF NOT EXISTS public.reminders (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lead_id TEXT NOT NULL,
  company_name TEXT NOT NULL,
  contact_name TEXT,
  phone TEXT,
  title TEXT NOT NULL,
  description TEXT,
  due_date TEXT NOT NULL,
  due_time TEXT NOT NULL,
  duration_minutes INTEGER DEFAULT 30,
  due_date_time_iso TIMESTAMPTZ NOT NULL,
  time_zone TEXT NOT NULL DEFAULT 'Asia/Karachi',
  type TEXT NOT NULL DEFAULT 'FOLLOW_UP',
  email_notification BOOLEAN NOT NULL DEFAULT FALSE,
  recipient_email TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'COMPLETED', 'CANCELED')),
  email_delivery_status TEXT NOT NULL DEFAULT 'NOT_APPLICABLE',
  email_delivery_error TEXT,
  email_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_reminders_user_due ON public.reminders (user_id, status, due_date_time_iso);

ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own reminders" ON public.reminders;
CREATE POLICY "Users manage own reminders"
  ON public.reminders FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 9. APPOINTMENTS (Calendar Meetings, Isolated Per User)
CREATE TABLE IF NOT EXISTS public.appointments (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  client_name TEXT NOT NULL,
  contact_person TEXT,
  phone TEXT,
  email TEXT,
  website TEXT,
  lead_id TEXT,
  type TEXT NOT NULL DEFAULT 'CLIENT_MEETING',
  date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 30,
  time_zone TEXT NOT NULL DEFAULT 'Asia/Karachi',
  start_date_time_iso TIMESTAMPTZ NOT NULL,
  end_date_time_iso TIMESTAMPTZ NOT NULL,
  location_or_link TEXT,
  description TEXT,
  internal_notes TEXT,
  status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW')),
  email_reminder_offset_minutes INTEGER,
  reminder_id TEXT,
  outcome_notes TEXT,
  completed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_appointments_user_date ON public.appointments (user_id, date, start_time);

ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own appointments" ON public.appointments;
CREATE POLICY "Users manage own appointments"
  ON public.appointments FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 10. EXPORT LOGS (Tracks CSV & Excel Exports for Admin Analytics)
CREATE TABLE IF NOT EXISTS public.export_logs (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  format TEXT NOT NULL CHECK (format IN ('csv', 'xlsx')),
  source TEXT NOT NULL DEFAULT 'prospects',
  row_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_export_logs_created ON public.export_logs (created_at DESC);

ALTER TABLE public.export_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users insert and view own exports" ON public.export_logs;
CREATE POLICY "Users insert and view own exports"
  ON public.export_logs FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins view all exports" ON public.export_logs;
CREATE POLICY "Admins view all exports"
  ON public.export_logs FOR SELECT
  USING (public.is_admin());

-- 11. USER USAGE QUOTAS (Abuse Protection & Anonymous-User Limits)
-- Visitors can only read their own quota; backend service_role enforces updates.
CREATE TABLE IF NOT EXISTS public.usage_quotas (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  is_anonymous BOOLEAN NOT NULL DEFAULT TRUE,
  searches_today INTEGER NOT NULL DEFAULT 0,
  last_search_date DATE NOT NULL DEFAULT CURRENT_DATE,
  total_exports INTEGER NOT NULL DEFAULT 0,
  active_job_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.usage_quotas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users view own quota" ON public.usage_quotas;
CREATE POLICY "Users view own quota"
  ON public.usage_quotas FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins view all usage quotas" ON public.usage_quotas;
CREATE POLICY "Admins view all usage quotas"
  ON public.usage_quotas FOR SELECT
  USING (public.is_admin());

-- 11b. PERSISTENT DAILY IP-HASH QUOTAS (Survives Render Sleep/Restarts & Cookie Clearing)
-- Stores ONLY salted SHA-256 hashes (never raw IPs). Strictly service_role only.
CREATE TABLE IF NOT EXISTS public.ip_daily_quotas (
  ip_hash TEXT NOT NULL,
  quota_date DATE NOT NULL DEFAULT CURRENT_DATE,
  searches_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (ip_hash, quota_date)
);

CREATE INDEX IF NOT EXISTS idx_ip_daily_quotas_date ON public.ip_daily_quotas (quota_date);

ALTER TABLE public.ip_daily_quotas ENABLE ROW LEVEL SECURITY;

-- Atomic server-side quota check & increment (prevents concurrent race conditions)
CREATE OR REPLACE FUNCTION public.consume_search_quota(
  p_user_id UUID,
  p_is_anonymous BOOLEAN,
  p_ip_hash TEXT,
  p_max_user_searches INTEGER,
  p_max_ip_searches INTEGER,
  p_quota_date DATE DEFAULT CURRENT_DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ip_count INTEGER := 0;
  v_user_count INTEGER := 0;
BEGIN
  IF p_is_anonymous THEN
    INSERT INTO public.ip_daily_quotas (ip_hash, quota_date, searches_count, updated_at)
    VALUES (p_ip_hash, p_quota_date, 0, NOW())
    ON CONFLICT (ip_hash, quota_date) DO NOTHING;

    SELECT searches_count INTO v_ip_count
    FROM public.ip_daily_quotas
    WHERE ip_hash = p_ip_hash AND quota_date = p_quota_date
    FOR UPDATE;

    IF v_ip_count >= p_max_ip_searches THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'ip_limit',
        'ip_count', v_ip_count,
        'user_count', 0
      );
    END IF;
  END IF;

  INSERT INTO public.usage_quotas (user_id, is_anonymous, searches_today, last_search_date, updated_at)
  VALUES (p_user_id, p_is_anonymous, 0, p_quota_date, NOW())
  ON CONFLICT (user_id) DO NOTHING;

  SELECT CASE WHEN last_search_date = p_quota_date THEN searches_today ELSE 0 END
  INTO v_user_count
  FROM public.usage_quotas
  WHERE user_id = p_user_id
  FOR UPDATE;

  IF v_user_count >= p_max_user_searches THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'user_limit',
      'ip_count', COALESCE(v_ip_count, 0),
      'user_count', v_user_count
    );
  END IF;

  IF p_is_anonymous THEN
    UPDATE public.ip_daily_quotas
    SET searches_count = searches_count + 1, updated_at = NOW()
    WHERE ip_hash = p_ip_hash AND quota_date = p_quota_date;
    v_ip_count := v_ip_count + 1;
  END IF;

  UPDATE public.usage_quotas
  SET is_anonymous = p_is_anonymous,
      searches_today = v_user_count + 1,
      last_search_date = p_quota_date,
      updated_at = NOW()
  WHERE user_id = p_user_id;

  RETURN jsonb_build_object(
    'allowed', true,
    'reason', 'ok',
    'ip_count', COALESCE(v_ip_count, 0),
    'user_count', v_user_count + 1
  );
END;
$$;

REVOKE ALL ON FUNCTION public.consume_search_quota(UUID, BOOLEAN, TEXT, INTEGER, INTEGER, DATE) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.consume_search_quota(UUID, BOOLEAN, TEXT, INTEGER, INTEGER, DATE) TO service_role;

-- 12. VISITOR SESSIONS & ACTIVITY LOGS (Non-PII Telemetry for Admin Dashboard)
CREATE TABLE IF NOT EXISTS public.visitor_sessions (
  session_id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  is_anonymous BOOLEAN NOT NULL DEFAULT TRUE,
  posthog_distinct_id TEXT,
  posthog_session_id TEXT,
  device_type TEXT NOT NULL DEFAULT 'unknown',
  browser TEXT NOT NULL DEFAULT 'unknown',
  os TEXT NOT NULL DEFAULT 'unknown',
  approx_country TEXT,
  approx_city TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  page_views INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  searches_count INTEGER NOT NULL DEFAULT 0,
  exports_count INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_visitor_sessions_last_seen ON public.visitor_sessions (last_seen_at DESC);

ALTER TABLE public.visitor_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users upsert own visitor session" ON public.visitor_sessions;
CREATE POLICY "Users upsert own visitor session"
  ON public.visitor_sessions FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins view all visitor sessions" ON public.visitor_sessions;
CREATE POLICY "Admins view all visitor sessions"
  ON public.visitor_sessions FOR SELECT
  USING (public.is_admin());

CREATE TABLE IF NOT EXISTS public.visitor_events (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES public.visitor_sessions(session_id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_name TEXT NOT NULL,
  tab_name TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_visitor_events_session ON public.visitor_events (session_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_visitor_events_name ON public.visitor_events (event_name, created_at DESC);

ALTER TABLE public.visitor_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users insert own visitor events" ON public.visitor_events;
CREATE POLICY "Users insert own visitor events"
  ON public.visitor_events FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins view all visitor events" ON public.visitor_events;
CREATE POLICY "Admins view all visitor events"
  ON public.visitor_events FOR SELECT
  USING (public.is_admin());

-- 13. SYSTEM SETTINGS (Admin-Only — Never Readable by Visitors)
CREATE TABLE IF NOT EXISTS public.system_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Only admins can access system_settings" ON public.system_settings;
CREATE POLICY "Only admins can access system_settings"
  ON public.system_settings FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 14. LEAST-PRIVILEGE SCHEMA, TABLE & SEQUENCE GRANTS
-- PostgreSQL table privileges supersede RLS (including BYPASSRLS on service_role).
-- Grant only what each role requires; anon receives no unrestricted grants.
GRANT USAGE ON SCHEMA public TO authenticated, service_role;

-- Backend & migration role (service_role): full CRUD on all tables and sequences
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO service_role;

-- Authenticated role (anonymous visitors & admin via JWT; RLS enforces row isolation)
-- profiles & usage_quotas are strictly SELECT-only for authenticated users.
GRANT SELECT ON TABLE public.profiles, public.usage_quotas TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.searches,
  public.businesses,
  public.search_events,
  public.leads,
  public.deleted_leads,
  public.excel_leads,
  public.reminders,
  public.appointments,
  public.export_logs,
  public.visitor_sessions,
  public.visitor_events,
  public.system_settings
TO authenticated;

-- Sequence grant required only for authenticated inserts into search_events (seq BIGSERIAL)
GRANT USAGE, SELECT ON SEQUENCE public.search_events_seq_seq TO authenticated;
