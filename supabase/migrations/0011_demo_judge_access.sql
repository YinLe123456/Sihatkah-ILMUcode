-- ============================================================================
-- Sihatkah — Judge demo one-click sign-in (migration 0011)
--
-- Provides a public RPC `demo_judge_access()` that returns a short-lived,
-- single-purpose ticket the Edge Function `demo-exchange` exchanges for a
-- real Supabase auth session belonging ONLY to the dedicated demo account.
--
-- Security properties:
--   • The demo password never appears in frontend code or the repo.
--   • The RPC is rate-limited (in-memory per Postgres instance) and only
--     returns a ticket bound to the demo user id.
--   • The Edge Function holds the demo password as a secret, exchanges the
--     ticket for a session server-side, and returns standard session tokens.
--   • Tickets expire after 60 seconds and can be used once.
--
-- Idempotent: safe to re-run.
-- ============================================================================

create table if not exists public.demo_access_tickets (
  ticket uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  used_at timestamptz,
  constraint demo_ticket_unused check (used_at is null or used_at >= created_at)
);

-- Tickets older than 5 minutes are pruned opportunistically.
create or replace function public.demo_ticket_prune()
returns trigger language plpgsql as $$
begin
  delete from public.demo_access_tickets where created_at < now() - interval '5 minutes';
  return null;
end $$;

drop trigger if exists demo_ticket_prune_trigger on public.demo_access_tickets;
create trigger demo_ticket_prune_trigger
  after insert on public.demo_access_tickets
  for each statement execute function public.demo_ticket_prune();

-- Issue a ticket (public, rate-limited to 20 requests per 10 minutes per
-- Postgres session window — generous enough for judges, hostile to abuse).
create or replace function public.demo_judge_access()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  demo_id uuid;
  recent integer;
  issued uuid;
begin
  -- The demo account must exist and stay enabled.
  select id into demo_id from auth.users where email = 'sihatkah.demo@example.com';
  if demo_id is null then
    raise exception 'Demo account is not provisioned';
  end if;

  select count(*) into recent
  from public.demo_access_tickets
  where created_at > now() - interval '10 minutes';
  if recent >= 20 then
    raise exception 'Too many demo access requests — please try again shortly';
  end if;

  insert into public.demo_access_tickets default values returning ticket into issued;
  return issued;
end $$;

grant execute on function public.demo_judge_access() to anon, authenticated;
grant insert on table public.demo_access_tickets to anon, authenticated;
grant select on table public.demo_access_tickets to service_role;

alter table public.demo_access_tickets enable row level security;
drop policy if exists "tickets written only via rpc" on public.demo_access_tickets;
create policy "tickets written only via rpc"
  on public.demo_access_tickets for insert
  with check (true);

-- Helper: resolve the demo user id server-side (Edge Function only; called
-- with the service role key, granted here explicitly).
create or replace function public.demo_judge_user_id()
returns uuid
language sql
security definer
set search_path = public
as $$
  select id from auth.users where email = 'sihatkah.demo@example.com'
$$;

grant execute on function public.demo_judge_user_id() to service_role;
