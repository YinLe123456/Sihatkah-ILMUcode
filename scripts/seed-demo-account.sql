-- ============================================================================
-- Sihatkah — Judge demonstration account seeding (idempotent)
--
-- Creates/updates the dedicated judge demo auth user, completes onboarding,
-- and seeds a five-day fictional dataset (3–7 Dec 2026, Asia/Kuala_Lumpur).
-- Safe to re-run: every insert is guarded by existence checks or upserts.
-- Never touches any other user's rows.
-- ============================================================================

-- HOW TO RUN (password supplied privately, never committed):
--   1. Copy this file, replace DO_NOT_COMMIT_REAL_PASSWORD_HERE with the
--      demo password, run against production:
--        npx supabase db query --remote=<ref> --yes < seed-demo-account.sql
--   2. The copy with the real password must never be committed.
--
-- NOTE: to change the demo password later without re-running SQL, use
-- Supabase Dashboard → Authentication → Users → select the user → Reset
-- password, or an Auth Admin API update.

-- 1. Auth user (idempotent)
do $$
declare
  demo_id uuid;
begin
  -- Look up or create via auth.users directly (service role context).
  select id into demo_id from auth.users where email = 'sihatkah.demo@example.com';
  if demo_id is null then
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, recovery_token,
      email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000',
      gen_random_uuid(),
      'authenticated', 'authenticated',
      'sihatkah.demo@example.com',
      crypt('DO_NOT_COMMIT_REAL_PASSWORD_HERE', gen_salt('bf', 10))  -- replace the placeholder before running (see header),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Sihatkah Demo"}'::jsonb,
      now(), now(), '', '', '', ''
    )
    returning id into demo_id;
  end if;
end $$;
