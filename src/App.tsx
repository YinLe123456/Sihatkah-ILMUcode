import { isDemoMode } from './lib/supabase'
import { useEffect, useState } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import BottomNav from './components/BottomNav'
import RecordBottomSheet from './components/RecordBottomSheet'
import type { SheetStep as SheetStepType } from './components/RecordBottomSheet'
import type { RecordDraft } from './components/RecordBottomSheet'
import DashboardPage from './pages/DashboardPage'
import DiaryPage from './pages/DiaryPage'
import FoodDiaryPage from './pages/FoodDiaryPage'
import FoodScanPage from './pages/FoodScanPage'
import InsightsPage from './pages/InsightsPage'
import NutritionPreferencesPage from './pages/NutritionPreferencesPage'
import NotificationsPage from './pages/NotificationsPage'
import ReportsPage from './pages/ReportsPage'
import LoginPage from './pages/LoginPage'
import { TermsPage, PrivacyPage } from './pages/LegalPages'
import MedicationPage from './pages/MedicationPage'
import OnboardingPage from './pages/OnboardingPage'
import PlaceholderPage from './pages/PlaceholderPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import RegisterPage from './pages/RegisterPage'
import RoutinePage from './pages/RoutinePage'
import ProfilePage from './pages/ProfilePage'
import WelcomePage from './pages/WelcomePage'
import { OnboardingProvider, useOnboarding } from './state/OnboardingContext'
import { AuthProvider, useAuth } from './state/AuthContext'
import { Navigate } from 'react-router-dom'
import { RoutineProvider } from './state/RoutineContext'
import { NotificationsProvider } from './state/NotificationsContext'
import { MedicationProvider } from './state/MedicationContext'
import { RecordsProvider, useRecords } from './state/RecordsContext'
import { RecordingProvider, useRecording } from './state/RecordingContext'

const noNavRoutes = ['/', '/login', '/register', '/onboarding']

/**
 * Pages where the central + button and global record sheet are mounted:
 * Home, Insights and Profile. The Diary mounts the same sheet itself so it
 * can highlight the newly saved record.
 */
function GlobalRecordLayer({ activePath }: { activePath: string }) {
  const { sheetOpen, setSheetOpen } = useRecording()
  const [initialStep, setInitialStep] = useState<SheetStepType | undefined>(undefined)

  // Open the sheet at the device-select step for #device-scan deep links.
  useEffect(() => {
    if (window.location.hash === '#device-scan') {
      setInitialStep('device-select')
      setSheetOpen(true)
    }
  }, [])
  const { addRecord } = useRecords()
  const [toast, setToast] = useState<string | null>(null)

  async function handleSave(draft: RecordDraft) {
    const today = new Date()
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
      today.getDate(),
    ).padStart(2, '0')}`
    const ok = await addRecord({
      date: draft.date ?? date,
      category: draft.category as never,
      title: draft.title,
      value: draft.value,
      unit: draft.unit,
      description: draft.description,
      context: draft.context,
      time: draft.time,
      method: draft.method,
      // Cholesterol records carry the structured lipid panel; the assessment
      // for cholesterol is derived from it in RecordsContext/Insights.
      lipidPanel: draft.category === 'cholesterol' ? draft.lipidPanel : undefined,
      nutrition: draft.category === 'cholesterol'
        ? (draft.lipidPanel && draft.assessment
            ? ({ ...draft.lipidPanel, assessment: draft.assessment } as unknown as typeof draft.nutrition)
            : draft.nutrition)
        : draft.assessment
          ? { ...(draft.nutrition ?? {}), assessment: draft.assessment } as typeof draft.nutrition
          : draft.nutrition,
    })
    setToast(ok ? `${draft.title} saved successfully.` : 'Record could not be saved. Please retry.')
    window.setTimeout(() => setToast(null), 3200)
    return ok
  }

  return (
    <>
      <BottomNav
        activePath={activePath}
        recording={sheetOpen}
        onRecord={() => setSheetOpen(!sheetOpen)}
      />
      <RecordBottomSheet
        open={sheetOpen}
        initialStep={initialStep}
        onClose={() => setSheetOpen(false)}
        onSave={handleSave}
      />
      {toast && (
        <div
          role="status"
          className="animate-fade-in fixed inset-x-0 bottom-24 z-50 mx-auto w-max max-w-[90%] rounded-2xl bg-ink px-5 py-3 text-sm font-bold text-white shadow-float"
        >
          {toast}
        </div>
      )}
    </>
  )
}

/** Requires a signed-in session; unauthenticated visitors are sent to /login. */
function RequireAuth({ children }: { children: React.ReactNode }) {
  const { session, initializing } = useAuth()
  if (initializing) return <SessionLoading />
  if (!session) return <Navigate to="/login" replace />
  return <>{children}</>
}

/** Signed-in users skip the welcome/login/register screens. */
function RedirectIfAuthed({ children }: { children: React.ReactNode }) {
  const { session, initializing } = useAuth()
  if (initializing) return <SessionLoading />
  if (session) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

function SessionLoading() {
  return (
    <div className="app-shell flex min-h-dvh items-center justify-center" role="status" aria-live="polite">
      <p className="text-base font-bold text-ink-soft">Loading…</p>
    </div>
  )
}

/** New users without a completed profile are kept in onboarding. */
function DashboardGate() {
  const { completed, profileLoading } = useOnboarding()
  if (profileLoading) return <SessionLoading />
  if (!completed) return <OnboardingPage />
  return <DashboardPage />
}

function AppFrame() {
  const { loadError, loading, retry } = useRecords()
  const location = useLocation()
  const { completed } = useOnboarding()
  const noNav = noNavRoutes.some(
    (r) => (r === '/' ? location.pathname === '/' : location.pathname.startsWith(r)),
  )
  // Hide the bottom nav while onboarding is in progress (it renders inside the
  // dashboard gate) so its sticky action buttons aren't covered.
  const showNav =
    !noNav &&
    completed &&
    location.pathname !== '/diary' &&
    location.pathname !== '/food-diary'

  return (
    <>
      {isDemoMode() && <div role="status" className="bg-amber-100 p-2 text-center text-sm">Demo mode — records are stored on this device only, not synced to an online account.</div>}
      {loading && <div role="status" className="p-2 text-center text-sm">Loading health records…</div>}
      {loadError && <div role="alert" className="bg-red-100 p-2 text-center text-sm">{loadError} <button onClick={retry} className="underline">Retry</button></div>}
      <Routes>
        <Route path="/" element={<WelcomePage />} />
        <Route
          path="/login"
          element={
            <RedirectIfAuthed>
              <LoginPage />
            </RedirectIfAuthed>
          }
        />
        <Route
          path="/register"
          element={
            <RedirectIfAuthed>
              <RegisterPage />
            </RedirectIfAuthed>
          }
        />
        <Route
          path="/onboarding"
          element={
            <RequireAuth>
              <OnboardingPage />
            </RequireAuth>
          }
        />
        <Route
          path="/dashboard"
          element={
            <RequireAuth>
              <DashboardGate />
            </RequireAuth>
          }
        />
        <Route
          path="/diary"
          element={
            <RequireAuth>
              <DiaryPage />
            </RequireAuth>
          }
        />
        <Route
          path="/food"
          element={
            <RequireAuth>
              <FoodDiaryPage />
            </RequireAuth>
          }
        />
        <Route
          path="/food-diary"
          element={
            <RequireAuth>
              <FoodDiaryPage />
            </RequireAuth>
          }
        />
        <Route
          path="/food-scan"
          element={
            <RequireAuth>
              <FoodScanPage />
            </RequireAuth>
          }
        />
        <Route
          path="/nutrition-preferences"
          element={
            <RequireAuth>
              <NutritionPreferencesPage />
            </RequireAuth>
          }
        />
        <Route
          path="/medication"
          element={
            <RequireAuth>
              <MedicationPage />
            </RequireAuth>
          }
        />
        <Route
          path="/routine"
          element={
            <RequireAuth>
              <RoutinePage />
            </RequireAuth>
          }
        />
        <Route
          path="/notifications"
          element={
            <RequireAuth>
              <NotificationsPage />
            </RequireAuth>
          }
        />
        <Route
          path="/insights"
          element={
            <RequireAuth>
              <InsightsPage />
            </RequireAuth>
          }
        />
        <Route
          path="/reports"
          element={
            <RequireAuth>
              <ReportsPage />
            </RequireAuth>
          }
        />
        <Route
          path="/profile"
          element={
            <RequireAuth>
              <ProfilePage />
            </RequireAuth>
          }
        />
        <Route path="/record" element={<PlaceholderPage title="Record (coming soon)" />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="*" element={<PlaceholderPage title="Page not found" />} />
      </Routes>
      {showNav && <GlobalRecordLayer activePath={location.pathname} />}
    </>
  )
}

function UserScopedProviders() {
  const {user} = useAuth()
  return (
      <OnboardingProvider key={user?.id ?? "signed-out"}>
        <RecordsProvider>
          <MedicationProvider>
            <RoutineProvider>
              <NotificationsProvider>
                <RecordingProvider>
                  <AppFrame />
                </RecordingProvider>
              </NotificationsProvider>
            </RoutineProvider>
          </MedicationProvider>
        </RecordsProvider>
      </OnboardingProvider>
  )
}

export default function App() { return <AuthProvider><UserScopedProviders /></AuthProvider> }
