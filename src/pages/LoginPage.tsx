import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, Eye, EyeOff, Lock, Mail, ShieldCheck, FlaskConical } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import Dialog from '../components/Dialog'
import Logo from '../components/Logo'
import TextInput from '../components/TextInput'
import { supabase } from '../lib/supabase'
import { useAuth } from '../state/AuthContext'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Small security-themed illustration in the established peach & blue style. */
function LoginIllustration() {
  return (
    <div
      className="relative mx-auto w-full max-w-[220px]"
      role="img"
      aria-label="Illustration of a shield with a heart, protected by a lock"
    >
      <svg viewBox="0 0 220 140" className="block w-full" aria-hidden="true">
        <circle cx="34" cy="34" r="20" fill="#F2C5AC" opacity="0.5" />
        <circle cx="192" cy="104" r="24" fill="#E3EFF8" />
        <circle cx="200" cy="26" r="10" fill="#F2C5AC" />

        {/* shield */}
        <path
          d="M110 22c22 12 40 16 52 16 0 44-18 66-52 82-34-16-52-38-52-82 12 0 30-4 52-16z"
          fill="#E3EFF8"
          stroke="#35658F"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        {/* heart inside shield */}
        <path
          d="M110 96c-5-4-22-15-22-31 0-10 8-17 17-17 6 0 11 3 14 8 3-5 8-8 14-8 9 0 17 7 17 17 0 16-17 27-22 31a8 8 0 0 1-8 0z"
          fill="#F2C5AC"
          transform="translate(-9 -14) scale(1)"
        />
        {/* pulse across heart */}
        <path
          d="M74 62h16l6-12 10 24 8-16 5 8h27"
          fill="none"
          stroke="#35658F"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* lock badge */}
        <rect x="128" y="86" width="44" height="36" rx="10" fill="#35658F" />
        <path
          d="M140 96v-6a10 10 0 0 1 20 0v6"
          fill="none"
          stroke="#F2C5AC"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <circle cx="150" cy="104" r="5" fill="#F2C5AC" />

        <ellipse cx="110" cy="128" rx="72" ry="8" fill="#E3EFF8" />
      </svg>
    </div>
  )
}

interface FormErrors {
  email?: string
  password?: string
}

export default function LoginPage() {
  const navigate = useNavigate()
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const [demoLoading, setDemoLoading] = useState(false)
  const [demoError, setDemoError] = useState<string | null>(null)

  // One-click judge access: request a single-use ticket from the public RPC,
  // exchange it (server-side) for the demo session, and install it locally.
  // The demo password never reaches the frontend.
  function handleDemoAccess() {
    if (demoLoading) return
    setDemoLoading(true)
    setDemoError(null)
    ;(async () => {
      try {
        const { data: ticket, error: ticketError } = await supabase.rpc('demo_judge_access')
        if (ticketError || !ticket) throw new Error(ticketError?.message ?? 'Demo access unavailable')
        const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string) ?? ''
        const url = (import.meta.env.VITE_SUPABASE_URL as string) ?? ''
        const res = await fetch(`${url}/functions/v1/demo-exchange`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ ticket }),
        })
        const payload = (await res.json()) as {
          session?: { access_token: string; refresh_token: string; user: { id: string; email: string } }
          error?: string
        }
        if (!res.ok || !payload.session) throw new Error(payload.error ?? 'Demo sign-in failed')
        const { data: sessionData } = await supabase.auth.setSession({
          access_token: payload.session.access_token,
          refresh_token: payload.session.refresh_token,
        })
        if (!sessionData?.session) throw new Error('Could not establish the demo session')
        setSignedIn(true)
        navigate('/dashboard')
      } catch (e) {
        setDemoError(e instanceof Error ? e.message : 'Demo sign-in failed. Please try again.')
      } finally {
        setDemoLoading(false)
      }
    })()
  }

  function validate(): FormErrors {
    const next: FormErrors = {}
    if (!email.trim()) {
      next.email = 'Please enter your email address.'
    } else if (!EMAIL_PATTERN.test(email.trim())) {
      next.email = 'That email address does not look right. Please check it.'
    }
    if (!password) {
      next.password = 'Please enter your password.'
    } else if (password.length < 8) {
      next.password = 'Your password must be at least 8 characters.'
    }
    return next
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const next = validate()
    setErrors(next)
    if (Object.keys(next).length > 0) return
    setSubmitting(true)
    void signIn(email.trim(), password).then(({ error, session }) => {
      setSubmitting(false)
      if (error || !session) {
        setErrors({
          password: error
            ? error === 'Invalid login credentials'
              ? 'Incorrect email or password. Please try again.'
              : error
            : 'Sign in failed. Please try again.',
        })
        return
      }
      // Route by onboarding completion: existing users go straight to their
      // dashboard, first-time users continue setup.
      void supabase
        .from('profiles')
        .select('onboarding_completed')
        .eq('id', session.user.id)
        .single()
        .then(({ data }) => {
          const target = data?.onboarding_completed ? '/dashboard' : '/onboarding'
          setSignedIn(true)
          navigate(target)
        })
    })
  }

  function clearError(field: keyof FormErrors) {
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev))
  }

  return (
    <div className="app-shell flex min-h-dvh flex-col px-6 pb-8">
      <div
        className="flex items-center"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}
      >
        <Link
          to="/"
          aria-label="Back to Welcome screen"
          className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-ocean-600 shadow-card transition-colors hover:bg-ocean-50"
        >
          <ArrowLeft size={24} strokeWidth={2.2} aria-hidden="true" />
        </Link>
      </div>

      <main className="flex flex-1 flex-col gap-6 pt-2">
        <Logo size="md" className="mx-auto" />

        <LoginIllustration />

        <div className="text-center">
          <h1 className="text-3xl font-extrabold tracking-tight text-ink">Welcome Back!</h1>
          <p className="mt-2 text-lg text-ink-soft">
            Continue your journey towards better health.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <TextInput
            label="Email address"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            error={errors.email}
            onChange={(e) => {
              setEmail(e.target.value)
              clearError('email')
            }}
            icon={<Mail size={22} strokeWidth={2} aria-hidden="true" />}
          />

          <TextInput
            label="Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            error={errors.password}
            onChange={(e) => {
              setPassword(e.target.value)
              clearError('password')
            }}
            icon={<Lock size={22} strokeWidth={2} aria-hidden="true" />}
            trailing={
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-soft transition-colors hover:text-ocean-600"
              >
                {showPassword ? (
                  <EyeOff size={22} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Eye size={22} strokeWidth={2} aria-hidden="true" />
                )}
              </button>
            }
          />

          <div className="flex justify-end">
            <Link to="/forgot-password" className="text-base font-bold text-ocean-600 underline-offset-4 hover:underline">
              Forgot password?
            </Link>
          </div>

          <Button type="submit" fullWidth disabled={submitting}>
            {submitting ? 'Signing you in…' : 'Sign In'}
          </Button>
        </form>

        {/* Judge demo access — one click, password stays server-side */}
        <div className="rounded-2xl border-2 border-dashed border-ocean-300 bg-ocean-50/60 p-4">
          <p className="text-center text-sm font-bold text-ink">Exploring Sihatkah for the hackathon?</p>
          <p className="mt-1 text-center text-xs leading-snug text-ink-soft">
            Open a dedicated demonstration account with five days of fictional
            sample records (3–7 December) — no sign-up needed.
          </p>
          <button
            type="button"
            onClick={handleDemoAccess}
            disabled={demoLoading}
            className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ocean-600 bg-white text-sm font-bold text-ocean-600 transition-colors hover:bg-ocean-50 disabled:opacity-50"
          >
            <FlaskConical size={18} strokeWidth={2.2} aria-hidden="true" />
            {demoLoading ? 'Preparing demo account…' : 'Explore Demo Account'}
          </button>
          {demoError && <p className="mt-2 text-center text-xs font-bold text-red-600">{demoError}</p>}
        </div>

        <p className="text-center text-base text-ink-soft">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-bold text-ocean-600 underline-offset-4 hover:underline">
            Sign Up
          </Link>
        </p>

        <p className="mx-auto flex max-w-xs items-start justify-center gap-2 text-center text-sm leading-relaxed text-ink-soft">
          <ShieldCheck size={20} strokeWidth={2} className="mt-0.5 shrink-0 text-ocean-600" aria-hidden="true" />
          <span>Your personal information is encrypted and never shared without your permission.</span>
        </p>
      </main>

      <Dialog open={signedIn} title="Welcome back!" onClose={() => {}}>
        <p className="mb-5 text-base text-ink-soft">
          You have signed in successfully. Taking you to your health dashboard.
        </p>
        <Button fullWidth onClick={() => {}}>
          Continue
        </Button>
      </Dialog>
    </div>
  )
}
