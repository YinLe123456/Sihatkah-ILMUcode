// Supabase Edge Function: demo-exchange
//
// One-click access for hackathon judges to the dedicated demonstration
// account. The client obtains a short-lived ticket via the public RPC
// `demo_judge_access()` and exchanges it here for a real auth session
// belonging ONLY to that demo account.
//
// Security:
//   • The demo password lives in this function's secrets (DEMO_JUDGE_PASSWORD),
//     never in frontend code or the repository.
//   • Tickets are single-use, 60-second expiry, pruned after 5 minutes,
//     rate-limited server-side by the issuing RPC.
//   • Only the fixed demo user id can ever be returned.
//
// Auth: none required (public endpoint). Secrets: DEMO_JUDGE_PASSWORD.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const DEMO_EMAIL = 'sihatkah.demo@example.com'
const TICKET_MAX_AGE_MS = 60_000

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const { ticket } = await req.json().catch(() => ({ ticket: undefined }))
  if (typeof ticket !== 'string' || !/^[0-9a-f-]{36}$/i.test(ticket)) {
    return json({ error: 'Invalid ticket' }, 400)
  }

  // Service-role client: consume the ticket (RLS-protected table).
  const admin = createClient(
    Deno.env.get('SUPABASE_URL'),
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
    { auth: { autoRefreshToken: false, persistSession: false } },
  )

  const { data: ticketRow, error: ticketError } = await admin
    .from('demo_access_tickets')
    .select('ticket, created_at, used_at')
    .eq('ticket', ticket)
    .maybeSingle()

  if (ticketError || !ticketRow) return json({ error: 'Invalid ticket' }, 400)
  if (ticketRow.used_at) return json({ error: 'Ticket already used' }, 400)
  const age = Date.now() - new Date(ticketRow.created_at).getTime()
  if (age > TICKET_MAX_AGE_MS) return json({ error: 'Ticket expired — please try again' }, 400)

  // Mark used (single-use; if this fails, err on the side of refusal).
  const { error: useError } = await admin
    .from('demo_access_tickets')
    .update({ used_at: new Date().toISOString() })
    .eq('ticket', ticketRow.ticket)
    .is('used_at', null)
  if (useError) return json({ error: 'Could not consume ticket' }, 500)

  // Look up the demo user id (never trust a client-supplied id).
  const { data: userData, error: userError } = await admin
    .from('auth_users_view')
    .select('id')
    .eq('email', DEMO_EMAIL)
    .maybeSingle()
    .then((r) => r)
    .catch(() => ({ data: null, error: 'no view' }))

  // auth.users is not exposed through PostgREST; resolve the id via RPC
  // against the same fixed email instead.
  let demoId: string | null = (userData as { id?: string } | null)?.id ?? null
  if (!demoId) {
    const { data: rpcId, error: rpcError } = await admin.rpc('demo_judge_user_id')
    if (rpcError || !rpcId) return json({ error: 'Demo account unavailable' }, 503)
    demoId = rpcId as string
  }

  // Sign in with the demo password held only in function secrets.
  const demoPassword = Deno.env.get('DEMO_JUDGE_PASSWORD')
  if (!demoPassword) return json({ error: 'Demo access is not configured' }, 503)

  const anon = createClient(
    Deno.env.get('SUPABASE_URL'),
    Deno.env.get('SUPABASE_ANON_KEY'),
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
  const { data: sessionData, error: signInError } = await anon.auth.signInWithPassword({
    email: DEMO_EMAIL,
    password: demoPassword,
  })
  if (signInError || !sessionData.session || sessionData.session.user.id !== demoId) {
    return json({ error: 'Demo sign-in failed' }, 503)
  }

  return json({
    session: {
      access_token: sessionData.session.access_token,
      refresh_token: sessionData.session.refresh_token,
      expires_in: sessionData.session.expires_in,
      user: { id: sessionData.session.user.id, email: sessionData.session.user.email },
    },
  })
})
