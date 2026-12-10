-- Safer final, idempotent migration:
-- 1. Revoke all table privileges from anon and authenticated on applications, interviews, calendar_events, and companies.
-- 2. Grant authenticated SELECT, INSERT, UPDATE, DELETE on applications, interviews, and calendar_events.
-- 3. Grant authenticated SELECT only on companies.
-- 4. Preserve service_role privileges and all existing data/unrelated tables.
-- 5. Explicitly alter the three existing owner-isolation policies to TO authenticated without dropping/recreating them.
-- 6. Report any unexpected additional policies in the verification output for manual review.

REVOKE ALL PRIVILEGES ON TABLE
  public.applications,
  public.interviews,
  public.calendar_events,
  public.companies
FROM anon;

REVOKE ALL PRIVILEGES ON TABLE
  public.applications,
  public.interviews,
  public.calendar_events,
  public.companies
FROM authenticated;

GRANT USAGE ON SCHEMA public TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.applications,
  public.interviews,
  public.calendar_events
TO authenticated;

GRANT SELECT ON TABLE public.companies TO authenticated;

ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;

ALTER POLICY "Users manage their own applications"
  ON public.applications
  TO authenticated;

ALTER POLICY "Users manage their own interviews"
  ON public.interviews
  TO authenticated;

ALTER POLICY "Users manage their own calendar events"
  ON public.calendar_events
  TO authenticated;

-- Verification 1: Confirm final table privileges for anon, authenticated, and service_role
SELECT
  table_name,
  grantee,
  privilege_type
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND table_name IN ('applications', 'interviews', 'calendar_events', 'companies')
  AND grantee IN ('anon', 'authenticated', 'service_role')
ORDER BY table_name, grantee, privilege_type;

-- Verification 2: Confirm final RLS policies
SELECT
  tablename,
  policyname,
  roles,
  cmd,
  qual AS using_expression,
  with_check AS with_check_expression
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('applications', 'interviews', 'calendar_events', 'companies')
ORDER BY tablename, policyname;

-- Verification 3: Report any unexpected additional policies on user-owned tables for manual review
SELECT
  tablename,
  policyname,
  roles,
  cmd,
  qual AS using_expression,
  with_check AS with_check_expression
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('applications', 'interviews', 'calendar_events')
  AND policyname NOT IN (
    'Users manage their own applications',
    'Users manage their own interviews',
    'Users manage their own calendar events'
  )
ORDER BY tablename, policyname;
