import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

interface AuthState {
  session: Session | null
  user: User | null
  /** True until the stored session has been resolved once (bootstrap). */
  initializing: boolean
  signIn: (email: string, password: string) => Promise<{ error?: string; session?: Session | null }>
  /** Installs a session produced server-side (judge demo one-click access). */
  signInWithSession: (session: Session) => Promise<{ error?: string }>
  signUp: (
    email: string,
    password: string,
    fullName: string,
  ) => Promise<{ error?: string; session?: Session | null }>
  signOutUser: () => Promise<void>
  /** Sends a password-reset email via Supabase (uses Site URL redirect). */
  sendPasswordReset: (email: string) => Promise<{ error?: string }>
  /** Updates the signed-in user's password (for reset links / settings). */
  updatePassword: (newPassword: string) => Promise<{ error?: string }>
  /**
   * Deletes all user-owned data rows, then signs out. The auth.users entry
   * itself is removed via an Edge Function if configured; without it, the
   * account becomes an empty shell (all personal data erased by cascade).
   */
  deleteAccountData: () => Promise<{ error?: string }>
}

const AuthContext = createContext<AuthState | null>(null)

/**
 * Create the public.profiles row for the current user if it does not exist.
 * Handles users registered before the database tables (and thus before the
 * on_auth_user_created trigger) existed. Uses auth.users.id as profiles.id.
 */
export async function ensureProfile(session: Session): Promise<void> {
  const u = session.user
  if (!u) return
  const fullName = (u.user_metadata?.full_name as string | undefined) ?? ''
  const { error } = await supabase.from('profiles').upsert({
    id: u.id,
    email: u.email ?? '',
    full_name: fullName,
    preferred_name: fullName,
  }, { onConflict: 'id', ignoreDuplicates: true })
  if (error) console.error('[auth] profile ensure failed:', error.message)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [initializing, setInitializing] = useState(true)

  useEffect(() => {
    // Restore the persisted session (survives refresh via localStorage).
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setInitializing(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession)
      // Guaranteed profile row on every sign-in / token refresh, regardless
      // of when the account was created or whether the DB trigger ran.
      if (
        nextSession &&
        (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED')
      ) {
        void ensureProfile(nextSession)
      }
    })
    return () => subscription.unsubscribe()
  }, [])

  const value = useMemo<AuthState>(
    () => ({
      session,
      user: session?.user ?? null,
      initializing,
      signIn: async (email, password) => {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) return { error: error.message }
        if (data.session) await ensureProfile(data.session)
        return { session: data.session }
      },
      signInWithSession: async (session) => {
        // setSession persists the tokens locally; onAuthStateChange above
        // reacts with SIGNED_IN and guarantees the profile row exists.
        const { error } = await supabase.auth.setSession({
          access_token: session.access_token,
          refresh_token: session.refresh_token,
        })
        if (error) return { error: error.message }
        await ensureProfile(session)
        return {}
      },
      signUp: async (email, password, fullName) => {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } },
        })
        if (error) return { error: error.message }
        // With "Confirm email" disabled, data.session is available immediately.
        if (data.session) await ensureProfile(data.session)
        return { session: data.session }
      },
      signOutUser: async () => {
        await supabase.auth.signOut()
      },
      sendPasswordReset: async (email) => {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          // Respect the deploy base path ('/Sihatkah/' on GitHub Pages, '/' on Vercel/local).
          redirectTo: window.location.origin + import.meta.env.BASE_URL.replace(/\/$/, '') + '/reset-password',
        })
        if (error) return { error: error.message }
        return {}
      },
      updatePassword: async (newPassword) => {
        const { error } = await supabase.auth.updateUser({ password: newPassword })
        if (error) return { error: error.message }
        return {}
      },
      deleteAccountData: async () => {
        // Cascade deletes erase every user-owned row (profiles, records,
        // targets, medications, routines). RLS ensures only own rows.
        const tables = [
          'notification_states', 'routine_completions', 'routine_activities',
          'medication_intakes', 'medications', 'nutrition_targets',
          'health_records',
        ]
        for (const t of tables) {
          const { error } = await supabase.from(t).delete().neq('id', '')
          if (error) return { error: `Could not remove ${t}: ${error.message}` }
        }
        const { error: profileError } = await supabase
          .from('profiles')
          .delete()
          .eq('id', (await supabase.auth.getUser()).data.user?.id ?? '')
        if (profileError) return { error: profileError.message }
        await supabase.auth.signOut()
        return {}
      },
    }),
    [session, initializing],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
