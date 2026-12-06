# Sihatkah

Sihatkah is a personal health companion web app built with React, TypeScript,
Vite and Tailwind CSS.

**Live demo (GitHub Pages):** https://yinle123456.github.io/Sihatkah-ILMUcode/
**Repository:** https://github.com/YinLe123456/Sihatkah-ILMUcode It helps users record, monitor and understand their
everyday health — meals and nutrition, blood glucose, blood pressure,
medication schedules, daily routines and more.

## Repository layout

| Path | Contents |
|---|---|
| `src/` | Complete frontend: all UI pages, components, navigation, illustrations, responsive layouts and styling |
| `supabase/migrations/` | Supabase database schema migrations (tables, row-level security, storage buckets) and user-auth database hooks |
| `supabase/functions/` | Supabase Edge Functions: `analyse-food`, `analyse-device`, `transcribe-record`, `generate-health-summary` (AI pipelines with server-side keys) |
| `full-app` (branch) | Historical snapshot of the same code before it was merged into `main` |

## User authentication

Authentication is handled with **Supabase Auth** (email + password):

- **UI** — `src/pages/LoginPage.tsx`, `RegisterPage.tsx`,
  `ForgotPasswordPage.tsx` and `ResetPasswordPage.tsx`.
- **Client state** — `src/state/AuthContext.tsx` implements sign-in,
  sign-up, sign-out, password reset via email link, password update, session
  persistence and account deletion, all through `supabase.auth`.
- **Database hooks** — `supabase/migrations/0002_full_schema.sql` creates the
  `handle_new_user()` trigger (`on_auth_user_created` on `auth.users`) that
  provisions a `public.profiles` row for every new user;
  `0003_backfill_profiles.sql` backfills profiles for users who registered
  before the schema existed.
- **Security** — every user-data table is protected by row-level security
  policies scoped to `auth.uid()`, and storage buckets are owner-only.
- **Configuration** — copy `.env.example` to `.env` and set
  `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (publishable key
  only; secret keys stay server-side in Supabase Edge Function secrets).

## Dual-mode operation (demo vs. real backend)

`src/lib/supabase.ts` picks the backend automatically:

- **Supabase env vars present** (`VITE_SUPABASE_URL` +
  `VITE_SUPABASE_PUBLISHABLE_KEY`) — the app talks to the live Supabase
  project: real authentication, database persistence, and AI Edge Functions.
- **No env vars** — the app runs in demo mode against a localStorage-backed
  mock (`src/lib/supabase.ts`, `src/lib/supabaseClient.ts`). Any email +
  password signs into a local demo account. AI-backed flows (food scan,
  device scan, voice transcription, AI summary) are disabled and direct the
  user to manual entry instead of producing fabricated data.

To deploy with the real backend: set the two env vars in your hosting
provider (Vercel/Netlify dashboard) or a local `.env` file, apply the
migrations in `supabase/migrations/` to your Supabase project, and deploy the
functions in `supabase/functions/` (`supabase functions deploy`). Publishable
key only — AI provider keys stay in Edge Function secrets, never in the repo.

## Running locally

```bash
npm install
npm run dev
```

Without a `.env` file the app starts in demo mode. In demo mode, any email
and password on the login screen signs you into a local demo account — no
real account is created.

```bash
npm run build
```

## Historical snapshot

The `full-app` branch preserves the pre-merge state of the repository (the
frontend-only demo snapshot and its own backup history) for reference.
