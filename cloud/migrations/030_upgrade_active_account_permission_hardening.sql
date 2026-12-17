-- Enforce active-account status consistently across upgrade.id.
-- Existing admin checks remain in place; this adds the account-status gate.
DO $migration$
DECLARE
  r record;
  v_def text;
  v_pos integer;
BEGIN
  -- Remove anonymous direct table privileges from all upgrade.id tables.
  FOR r IN
    SELECT schemaname, tablename
    FROM pg_tables
    WHERE schemaname = 'public' AND tablename LIKE 'upgrade_%'
  LOOP
    EXECUTE format('REVOKE ALL ON TABLE %I.%I FROM anon', r.schemaname, r.tablename);
  END LOOP;

  -- Require an active signed-in account for every authenticated upgrade.id RLS policy.
  FOR r IN
    SELECT schemaname, tablename, policyname, qual, with_check
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename LIKE 'upgrade_%'
      AND roles::text LIKE '%authenticated%'
  LOOP
    IF r.qual IS NOT NULL AND position('is_active_user()' IN lower(r.qual)) = 0 THEN
      EXECUTE format(
        'ALTER POLICY %I ON %I.%I USING ((%s) AND public.is_active_user())',
        r.policyname, r.schemaname, r.tablename, r.qual
      );
    END IF;
    IF r.with_check IS NOT NULL AND position('is_active_user()' IN lower(r.with_check)) = 0 THEN
      EXECUTE format(
        'ALTER POLICY %I ON %I.%I WITH CHECK ((%s) AND public.is_active_user())',
        r.policyname, r.schemaname, r.tablename, r.with_check
      );
    END IF;
  END LOOP;

  -- SECURITY DEFINER RPCs bypass table RLS, so guard their entry points too.
  FOR r IN
    SELECT p.proname, pg_get_functiondef(p.oid) AS definition
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND p.proname LIKE 'upgrade_%'
      AND p.prolang = (SELECT oid FROM pg_language WHERE lanname = 'plpgsql')
  LOOP
    IF position('not public.is_active_user()' IN lower(r.definition)) = 0 THEN
      v_pos := strpos(r.definition, 'begin');
      IF v_pos = 0 THEN
        RAISE EXCEPTION 'Cannot locate function body for %', r.proname;
      END IF;
      v_def := overlay(
        r.definition
        placing E'\n  IF auth.uid() IS NULL OR NOT public.is_active_user() THEN RAISE EXCEPTION ''Akun tidak aktif atau sesi tidak valid.'' USING ERRCODE = ''42501''; END IF;'
        from v_pos + 5 for 0
      );
      EXECUTE v_def;
    END IF;
  END LOOP;
END
$migration$;
