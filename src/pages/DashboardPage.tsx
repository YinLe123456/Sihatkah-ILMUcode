import {
  Dumbbell,
  Info,
  Lightbulb,
  Bell,
  BookOpenText,
  Camera,
  ChevronRight,
  Droplet,
  HeartPulse,
  ScanLine,
  Sparkles,
  TestTube2,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import Logo from '../components/Logo'
import { trackerMeta } from '../data/healthRecords'
import { assessGlucose, assessBloodPressure, assessLipids } from '../services/healthAssessment'
import AssessmentCard from '../components/AssessmentCard'
import { useNotifications } from '../state/NotificationsContext'
import { useMedication } from '../state/MedicationContext'
import { useOnboarding } from '../state/OnboardingContext'
import { useRecords } from '../state/RecordsContext'
import { useAuth } from '../state/AuthContext'
import { useRecording } from '../state/RecordingContext'
import { useRoutine } from '../state/RoutineContext'

function greetingForHour(hour: number) {
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

/** Compact calorie ring. */
function CalorieRing({ recorded, target }: { recorded: number; target: number | null }) {
  const percent = target && target > 0 ? Math.min(100, Math.round((recorded / target) * 100)) : 0
  const radius = 34
  const circumference = 2 * Math.PI * radius
  const offset = circumference * (1 - percent / 100)
  return (
    <svg width="88" height="88" viewBox="0 0 88 88" role="img" aria-label="Calorie progress">
      <circle cx="44" cy="44" r={radius} fill="none" stroke="#E3EFF8" strokeWidth="9" />
      <circle
        cx="44"
        cy="44"
        r={radius}
        fill="none"
        stroke="#35658F"
        strokeWidth="9"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform="rotate(-90 44 44)"
      />
      <text x="44" y="42" textAnchor="middle" fontSize="10" fontWeight="700" fill="#64748B">
        {target ? `of ${target}` : 'recorded'}
      </text>
      <text x="44" y="58" textAnchor="middle" fontSize="17" fontWeight="800" fill="#26384A">
        {recorded}
      </text>
    </svg>
  )
}

function NutrientColumn({ label, value, incomplete }: { label: string; value: number | null; incomplete: boolean }) {
  return (
    <div className="text-center">
      <p className="text-lg font-extrabold text-ink">{value === null ? 'Unavailable' : Math.round(value * 10) / 10}
        {incomplete && value !== null && <span className="block text-[10px]">Partial estimate</span>}</p>
      <p className="text-[11px] font-bold leading-tight text-ink-soft">{label}</p>
    </div>
  )
}

/** Lightweight notebook illustration for the diary shortcut. */
function DiaryIllustration() {
  return (
    <svg viewBox="0 0 96 72" className="block w-20 shrink-0" aria-hidden="true">
      <circle cx="14" cy="14" r="10" fill="#E3EFF8" />
      <circle cx="84" cy="16" r="8" fill="#F2C5AC" opacity="0.6" />
      <rect x="28" y="14" width="44" height="50" rx="8" fill="#FFF9F4" stroke="#35658F" strokeWidth="3" />
      <rect x="36" y="26" width="20" height="5" rx="2.5" fill="#F2C5AC" />
      <rect x="36" y="37" width="28" height="5" rx="2.5" fill="#E3EFF8" />
      <rect x="36" y="48" width="24" height="5" rx="2.5" fill="#E3EFF8" />
    </svg>
  )
}

/** Lightweight pill illustration for the medication shortcut. */
function PillIllustration() {
  return (
    <svg viewBox="0 0 96 72" className="block w-20 shrink-0" aria-hidden="true">
      <circle cx="16" cy="16" r="10" fill="#F2C5AC" opacity="0.5" />
      <circle cx="84" cy="58" r="12" fill="#E3EFF8" />
      <rect x="30" y="24" width="36" height="20" rx="10" fill="#FFF9F4" stroke="#35658F" strokeWidth="3" />
      <line x1="48" y1="24" x2="48" y2="44" stroke="#F2C5AC" strokeWidth="4" />
      <circle cx="70" cy="30" r="7" fill="#35658F" />
    </svg>
  )
}

export default function DashboardPage() {
  const { user } = useAuth()
  const { profile, targets, targetsLoading } = useOnboarding()
  const { unreadCount } = useNotifications()
  const { todayDoses: medDoses, schedules } = useMedication()
  const { records } = useRecords()
    const { activitiesForDate, isCompleted, toggleCompletion } = useRoutine()
  const { setSheetOpen: setGlobalRecording } = useRecording()
  const [statusSheet, setStatusSheet] = useState<{ title: string; assessment: Parameters<typeof AssessmentCard>[0]['assessment']; date: string; time: string; value: string; unit: string; context: string } | null>(null)

  const displayName = profile.preferredName || 'friend'
  const now = new Date()
  const dateLabel = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

  /* Nutrition totals from shared records */
  const todayMeals = records.filter((r) => r.date === todayIso && r.category === 'meal')
  const totals = todayMeals.reduce(
    (acc, r) => {
      if (r.nutrition) {
        acc.kcal += r.nutrition.kcal ?? 0
        acc.carbs = acc.carbs === null && r.nutrition.carbs == null ? null : (acc.carbs ?? 0) + (r.nutrition.carbs ?? 0)
        acc.sugar = acc.sugar === null && r.nutrition.sugar == null ? null : (acc.sugar ?? 0) + (r.nutrition.sugar ?? 0)
        acc.sodium = acc.sodium === null && r.nutrition.sodium == null ? null : (acc.sodium ?? 0) + (r.nutrition.sodium ?? 0)
        acc.satfat = acc.satfat === null && r.nutrition.satfat == null ? null : (acc.satfat ?? 0) + (r.nutrition.satfat ?? 0)
        acc.fibre = acc.fibre === null && r.nutrition.fibre == null ? null : (acc.fibre ?? 0) + (r.nutrition.fibre ?? 0)
        acc.fat = acc.fat === null && r.nutrition.fat == null ? null : (acc.fat ?? 0) + (r.nutrition.fat ?? 0)
      }
      return acc
    },
    { kcal: 0, carbs: (todayMeals.length ? null : 0) as number | null, sugar: (todayMeals.length ? null : 0) as number | null, sodium: (todayMeals.length ? null : 0) as number | null, satfat: (todayMeals.length ? null : 0) as number | null, fibre: (todayMeals.length ? null : 0) as number | null, fat: (todayMeals.length ? null : 0) as number | null },
  )
  const kcalRounded = Math.round(totals.kcal)
  const energyIncomplete = records.filter(r=>r.category==='meal' && r.date===todayIso).some(r=>r.nutrition?.kcal == null || r.nutrition.partial === true)

  /* Confirmed targets from the nutrition profile */
  const targetFor = (key: string) => targets.find(t => t.key === key)?.value ?? null
  const calorieTarget = targetFor('calories')
  const carbsTarget = targetFor('carbs')
  const sodiumTarget = targetFor('sodium')

  /* Alerts only when relevant */
  const incomplete = (key: 'kcal' | 'carbs' | 'sugar' | 'sodium' | 'satfat' | 'fibre' | 'fat') => todayMeals.some(r => r.nutrition?.[key] == null || r.nutrition.partial === true || (r.method === 'ai' && r.nutrition.reliable !== true))
  const alerts: { title: string; body: string }[] = []
  if (profile.nutritionAlerts !== false && targets.some(t=>t.key==='carbs' && ['professional','user-defined'].includes(t.source)) && carbsTarget && totals.carbs !== null && totals.carbs > carbsTarget) {
    alerts.push({
      title: 'Carbohydrates above your target',
      body: `Estimated ${Math.round(totals.carbs)} g vs ${carbsTarget} g reference — approximations, not measurements.`,
    })
  } else if (profile.nutritionAlerts !== false && targets.some(t=>t.key==='carbs' && ['professional','user-defined'].includes(t.source)) && carbsTarget && totals.carbs !== null && totals.carbs >= carbsTarget * 0.8) {
    alerts.push({
      title: 'Carbohydrates approaching your target',
      body: `Estimated ${Math.round(totals.carbs)} g is near your ${carbsTarget} g reference.`,
    })
  }
  const satfatTarget = targetFor('satfat')
  if (profile.nutritionAlerts !== false && profile.conditions.includes('cholesterol') && satfatTarget && totals.satfat !== null && totals.satfat > satfatTarget) {
    alerts.push({
      title: 'Saturated fat above your target',
      body: `Estimated ${Math.round(totals.satfat)} g vs ${satfatTarget} g reference — reducing saturated fat supports healthy cholesterol (general guidance, not medical advice).`,
    })
  }
  if (profile.nutritionAlerts !== false && sodiumTarget && totals.sodium !== null && totals.sodium > sodiumTarget) {
    alerts.push({
      title: 'Sodium above the general reference',
      body: `Estimated ${Math.round(totals.sodium)} mg exceeds the ${sodiumTarget} mg general reference (WHO/MOH).`,
    })
  } else if (profile.nutritionAlerts !== false && sodiumTarget && totals.sodium !== null && totals.sodium >= sodiumTarget * 0.8) {
    alerts.push({
      title: 'Sodium approaching the general reference',
      body: `Estimated ${Math.round(totals.sodium)} mg is near the ${sodiumTarget} mg general reference (WHO/MOH).`,
    })
  }

  /* Routine: next upcoming activity — synced with the Daily Routine page */
  const routineActivities = activitiesForDate(todayIso)

  /* Medication progress */
  const medTaken = medDoses.filter((d) => d.status === 'taken').length
  const medPercent = medDoses.length ? Math.round((medTaken / medDoses.length) * 100) : 0

  /* Diary: today's entry count */
  const todayEntryCount = records.filter((r) => r.date === todayIso).length

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      {/* Demonstration-account notice (judge demo dataset) */}
      {user?.email === 'sihatkah.demo@example.com' && (
        <div role="note" className="flex items-start gap-2 border-b border-peach-100 bg-peach-50 px-4 py-2.5">
          <Info size={16} strokeWidth={2.2} className="mt-0.5 shrink-0 text-ocean-600" aria-hidden="true" />
          <p className="text-xs font-semibold leading-snug text-ink">
            Demonstration Account — Contains fictional sample health records for
            application evaluation.
          </p>
        </div>
      )}
      {/* 1. Header */}
      <header className="bg-cream px-6 pb-2" style={{ paddingTop: 'max(env(safe-area-inset-top), 14px)' }}>
        <div className="flex items-center justify-between">
          <Logo size="sm" />
          <div className="flex items-center gap-2.5">
            <Link to="/notifications" aria-label="Notifications" className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-ocean-600 shadow-card">
              <Bell size={22} strokeWidth={2} aria-hidden="true" />
              {unreadCount > 0 && <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-peach-600" aria-hidden="true" />}
            </Link>
            <Link to="/profile" aria-label="Profile" className="flex h-11 w-11 items-center justify-center rounded-2xl bg-peach-500 text-base font-extrabold text-ink">
              {displayName.charAt(0).toUpperCase()}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-4 px-6 pb-36 pt-1">
        {/* 2. Greeting */}
        <div>
          <p className="text-xs font-bold text-ink-soft">{dateLabel}</p>
          <h1 className="mt-0.5 text-xl font-extrabold text-ink">
            {greetingForHour(now.getHours())}, {displayName}!
          </h1>
          <p className="text-sm text-ink-soft">
            {todayMeals.length === 0 && records.filter(r => ['glucose','bloodPressure','weight','temperature'].includes(r.category) && r.date === todayIso).length === 0
              ? 'A new day — every small record helps you understand your health.'
              : 'Nice work keeping up with your health today.'}
          </p>
        </div>

        {/* 3. Two check-in cards */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setGlobalRecording(true)}
            className="flex flex-col items-center gap-1.5 rounded-card bg-ocean-50 p-4 text-center transition-colors hover:bg-ocean-100"
          >
            <HeartPulse size={26} strokeWidth={2} className="text-ocean-600" aria-hidden="true" />
            <span className="text-sm font-extrabold text-ink">Record Health</span>
            <span className="flex min-h-9 w-full items-center justify-center rounded-lg bg-ocean-600 text-xs font-bold text-white">
              Record Now
            </span>
          </button>
          <Link
            to="/food-scan"
            className="flex flex-col items-center gap-1.5 rounded-card bg-peach-50 p-4 text-center transition-colors hover:bg-peach-100"
          >
            <Camera size={26} strokeWidth={2} className="text-peach-600" aria-hidden="true" />
            <span className="text-sm font-extrabold text-ink">Scan Your Meal</span>
            <span className="flex min-h-9 w-full items-center justify-center rounded-lg bg-ocean-600 text-xs font-bold text-white">
              Scan Food
            </span>
          </Link>
        </div>

        {/* 3b. More quick actions */}
        <div className="grid grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => { window.location.hash = '#device-scan'; setGlobalRecording(true) }}
            className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-card bg-ocean-50 p-3 text-center transition-colors hover:bg-ocean-100"
          >
            <ScanLine size={22} strokeWidth={2} className="text-ocean-600" aria-hidden="true" />
            <span className="text-xs font-extrabold text-ink">Scan Device</span>
          </button>
          <Link
            to="/routine"
            className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-card bg-ocean-50 p-3 text-center transition-colors hover:bg-ocean-100"
          >
            <Dumbbell size={22} strokeWidth={2} className="text-ocean-600" aria-hidden="true" />
            <span className="text-xs font-extrabold text-ink">Routines</span>
          </Link>
          <Link
            to="/medication"
            className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-card bg-ocean-50 p-3 text-center transition-colors hover:bg-ocean-100"
          >
            <Bell size={22} strokeWidth={2} className="text-ocean-600" aria-hidden="true" />
            <span className="text-xs font-extrabold text-ink">Medication</span>
          </Link>
        </div>

        {/* 4. Health overview */}
        <section aria-label="Health overview">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-ink">Health overview</h2>
            <Link to="/diary" className="text-xs font-bold text-ocean-600">
              View all &rarr;
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {(() => {
              const lastAssessments: Record<string, { title: string; assessment: Parameters<typeof AssessmentCard>[0]['assessment'] }> = {}
              // Condition-prioritised tiles: diabetes→glucose, hypertension→BP,
              // cholesterol→lipid panel. Every tracked metric stays reachable
              // (all relevant trackers render; general users see the default).
              const conds = profile.conditions
              const hasChol = conds.includes('cholesterol') || records.some(r => r.category === 'cholesterol')
              const relevant: Array<'glucose' | 'bloodPressure' | 'cholesterol'> = hasChol
                ? (conds.includes('diabetes') && conds.includes('hypertension')
                    ? ['cholesterol', 'glucose', 'bloodPressure']
                    : conds.includes('diabetes')
                      ? ['glucose', 'cholesterol', 'bloodPressure']
                      : conds.includes('hypertension')
                        ? ['bloodPressure', 'cholesterol', 'glucose']
                        : ['cholesterol', 'glucose', 'bloodPressure'])
                : (conds.includes('diabetes') && conds.includes('hypertension')
                    ? ['glucose', 'bloodPressure']
                    : conds.includes('diabetes') ? ['glucose', 'bloodPressure']
                    : conds.includes('hypertension') ? ['bloodPressure', 'glucose']
                    : ['glucose', 'bloodPressure'])
              return relevant.map((tracker) => {
              const meta = trackerMeta[tracker]
              const Icon = tracker === 'glucose' ? Droplet : tracker === 'bloodPressure' ? HeartPulse : TestTube2
              const record = records.filter(r => r.category === tracker && (r.value || r.lipidPanel)).sort((a,b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`))[0]
              // Deterministic assessment from the stored reading (not AI).
              let badge: { label: string; cls: string } | null = null
              if (record?.lipidPanel) {
                const a = assessLipids({
                  totalCholesterol: record.lipidPanel.totalCholesterol,
                  ldl: record.lipidPanel.ldl,
                  hdl: record.lipidPanel.hdl,
                  triglycerides: record.lipidPanel.triglycerides,
                  nonHdl: record.lipidPanel.nonHdl,
                  fasting: record.lipidPanel.fasting,
                  professionalLdlTarget: profile.professionalLdlTarget ? Number(profile.professionalLdlTarget) : undefined,
                  sex: profile.sex,
                })
                const theme = ({ info: ['Within reference','bg-ocean-50 text-ocean-700'], attention: ['Caution','bg-amber-50 text-amber-800'], warning: ['Needs attention','bg-orange-50 text-orange-800'], urgent: ['Urgent','bg-red-50 text-red-700'] } as Record<string, string[]>)[a.severity]
                badge = { label: theme[0], cls: theme[1] }
                lastAssessments[tracker] = {
                  title: a.title,
                  assessment: { status: a.status, severity: a.severity, title: a.title, explanation: a.explanation, nextSteps: a.nextSteps, urgent: a.urgent, source: a.source },
                }
              } else if (record?.value) {
                const a = tracker === 'glucose'
                  ? assessGlucose({ mmolL: Number(record.value), context: /fast/i.test(record.context ?? '') ? 'fasting' : /after/i.test(record.context ?? '') ? 'after-meal' : /before/i.test(record.context ?? '') ? 'before-meal' : 'random' })
                  : (() => { const [s,d] = record.value.split('/').map(Number); return assessBloodPressure({ systolic: s, diastolic: d, setting: 'home' }) })()
                const theme = { info: ['Within reference','bg-ocean-50 text-ocean-700'], attention: ['Caution','bg-amber-50 text-amber-800'], warning: ['Needs attention','bg-orange-50 text-orange-800'], urgent: ['Urgent','bg-red-50 text-red-700'] }[a.severity]
                badge = { label: theme[0], cls: theme[1] }
                lastAssessments[tracker] = {
                  title: a.title,
                  assessment: { status: a.status, severity: a.severity, title: a.title, explanation: a.explanation, nextSteps: a.nextSteps, urgent: a.urgent, source: a.source },
                }
              }
              return (
                <button
                  key={tracker}
                  type="button"
                  onClick={() =>
                    record && lastAssessments[tracker] &&
                    setStatusSheet({
                      title: lastAssessments[tracker].title,
                      assessment: lastAssessments[tracker].assessment,
                      date: record.date,
                      time: record.time,
                      value: record.value ?? '',
                      unit: record.unit ?? meta.unit,
                      context: record.context ?? 'Unspecified',
                    })
                  }
                  className="rounded-card bg-white p-3.5 shadow-card text-left transition-transform active:scale-[0.98] disabled:opacity-60"
                  disabled={!record}
                  aria-label={`${meta.label}: view assessment details`}>
                  <p className="flex items-center gap-1.5 text-xs font-bold text-ink-soft">
                    <Icon size={14} strokeWidth={2.2} className="text-ocean-600" aria-hidden="true" />
                    {meta.label}
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-ink">
                    {tracker === 'cholesterol' && record?.lipidPanel
                      ? (record.lipidPanel.ldl ?? record.lipidPanel.totalCholesterol ?? '—')
                      : (record?.value ?? '—')}
                  </p>
                  <p className="text-[11px] font-bold text-ink-soft">
                    {tracker === 'cholesterol' && record?.lipidPanel
                      ? `LDL${record.lipidPanel.ldl != null ? '' : '/TC'} ${record.unit ?? 'mmol/L'} · TC ${record.lipidPanel.totalCholesterol ?? '—'} · HDL ${record.lipidPanel.hdl ?? '—'} · TG ${record.lipidPanel.triglycerides ?? '—'} · ${record.date === todayIso ? 'Today' : record.date}`
                      : record ? `${record.unit ?? meta.unit} · ${record.date === todayIso ? 'Today' : record.date}` : 'No readings recorded'}
                  </p>
                  {badge && (
                    <span className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold ${badge.cls}`} role="status">
                      {badge.label}
                    </span>
                  )}
                </button>
              )
            })
            })()}
          </div>
        </section>

        {/* 5. Nutrition Today */}
        <section aria-label="Nutrition today">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-ink">Nutrition today</h2>
            <Link to="/diary" className="text-xs font-bold text-ocean-600">
              View diary &rarr;
            </Link>
          </div>
          <div className="rounded-card bg-white p-4 shadow-card">
            <div className="flex items-center gap-3">
              <CalorieRing recorded={kcalRounded} target={calorieTarget} />
              <div className="min-w-0 flex-1">
                <p className="text-lg font-extrabold text-ink">
                  {calorieTarget ? `${calorieTarget.toLocaleString()} kcal` : targetsLoading ? 'Loading…' : 'Not configured'}
                </p>
                <p className="text-xs font-bold text-ink-soft">
                  {energyIncomplete ? 'Recorded energy incomplete' : calorieTarget
                    ? `${kcalRounded > calorieTarget ? `${kcalRounded - calorieTarget} above` : `${calorieTarget - kcalRounded} remaining`} of daily energy`
                    : 'Configure in Profile'}
                </p>
                {totals.carbs === null && totals.sugar === null && totals.sodium === null && (
                  <p className="mt-1 text-[11px] font-bold text-ink-soft">
                    Scan meals to see estimated nutrition.
                  </p>
                )}
              </div>
            </div>
            <div className={`mt-3 grid gap-2 rounded-2xl bg-ocean-50 py-3 ${profile.conditions.includes('cholesterol') ? 'grid-cols-3' : 'grid-cols-3'}`}>
              {profile.conditions.includes('cholesterol') ? (
                <>
                  <NutrientColumn label="Sat. fat (g)" value={totals.satfat} incomplete={incomplete("satfat")} />
                  <NutrientColumn label="Fibre (g)" value={totals.fibre} incomplete={incomplete("fibre")} />
                  <NutrientColumn label="Total fat (g)" value={totals.fat} incomplete={incomplete("fat")} />
                  <NutrientColumn label="Carbs (g)" value={totals.carbs} incomplete={incomplete("carbs")} />
                  <NutrientColumn label="Total sugar (g)" value={totals.sugar} incomplete={incomplete("sugar")} />
                  <NutrientColumn label="Sodium (mg)" value={totals.sodium} incomplete={incomplete("sodium")} />
                </>
              ) : (
                <>
                  <NutrientColumn label="Carbs (g)" value={totals.carbs} incomplete={incomplete("carbs")} />
                  <NutrientColumn label="Total sugar (g)" value={totals.sugar} incomplete={incomplete("sugar")} />
                  <NutrientColumn label="Sodium (mg)" value={totals.sodium} incomplete={incomplete("sodium")} />
                </>
              )}
            </div>
            {profile.conditions.includes('cholesterol') && (
              <p className="mt-2 text-[11px] font-bold text-ink-soft">
                Prioritised for high cholesterol: saturated fat and fibre matter most for lipid health.
              </p>
            )}
            <p className="mt-2 text-[11px] font-bold text-ink-soft">
              {todayMeals.some(r => !r.nutrition || r.nutrition.partial || [r.nutrition.kcal, r.nutrition.carbs, r.nutrition.sugar, r.nutrition.sodium, r.nutrition.satfat].some(v => v == null)) ? 'Known contributions only — some meal values are missing. ' : ''}Estimated from food reference data — not a measurement.
            </p>
          </div>
        </section>

        {/* Alerts only when relevant */}
        {alerts.length > 0 && (
          <section aria-label="Nutrition awareness">
            {alerts.map((alert) => (
              <div key={alert.title} className="mb-3 rounded-card border-l-4 border-amber-400 bg-amber-50 p-3.5">
                <p className="flex items-center gap-1.5 text-sm font-extrabold text-amber-800">
                  <Sparkles size={15} strokeWidth={2.2} aria-hidden="true" />
                  {alert.title}
                </p>
                <p className="mt-1 text-sm leading-snug text-amber-900">{alert.body} {todayMeals.some(r => !r.nutrition || r.nutrition.partial || r.nutrition.reliable === false || r.nutrition.sodium == null || r.nutrition.carbs == null || r.nutrition.satfat == null) ? 'Some meal data is incomplete or uncertain; review the estimates.' : ''}</p>
              </div>
            ))}
          </section>
        )}

        {/* 6. My Health Essentials */}
        <section aria-label="My health essentials">
          <h2 className="mb-2 text-lg font-extrabold text-ink">My health essentials</h2>
          <div className="grid grid-cols-2 gap-3">
            <Link to="/diary" className="rounded-card bg-white p-3.5 shadow-card transition-shadow hover:shadow-float">
              <div className="flex items-center justify-between">
                <DiaryIllustration />
                <ChevronRight size={18} strokeWidth={2.4} className="text-ink-soft" aria-hidden="true" />
              </div>
              <p className="mt-1 text-sm font-extrabold text-ink">Health Diary</p>
              <p className="text-xs font-bold text-ink-soft">
                {todayEntryCount} record{todayEntryCount === 1 ? '' : 's'} today
              </p>
            </Link>
            <Link to="/medication" className="rounded-card bg-white p-3.5 shadow-card transition-shadow hover:shadow-float">
              <div className="flex items-center justify-between">
                <PillIllustration />
                <ChevronRight size={18} strokeWidth={2.4} className="text-ink-soft" aria-hidden="true" />
              </div>
              <p className="mt-1 text-sm font-extrabold text-ink">Medication</p>
              <p className="text-xs font-bold text-ink-soft">
                {medTaken} of {medDoses.length} doses taken
              </p>
              <div className="mt-1.5 h-2 w-full rounded-full bg-peach-50">
                <div
                  className="h-2 rounded-full bg-ocean-600"
                  style={{ width: `${medPercent}%` }}
                />
              </div>
            </Link>
          </div>
          <Link
            to="/diary"
            className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ocean-600 text-base font-bold text-white transition-colors hover:bg-ocean-700"
          >
            <BookOpenText size={20} strokeWidth={2.2} aria-hidden="true" />
            Open Health Diary
          </Link>
        </section>

        {/* 7. Up Next */}
        {/* 6. Today's Routines — full list with completion actions */}
        <section aria-label="Today's routines">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-ink">Today&apos;s routines</h2>
            <Link to="/routine" className="text-xs font-bold text-ocean-600">
              View all &rarr;
            </Link>
          </div>
          {routineActivities.length === 0 ? (
            <div className="rounded-card bg-white p-5 text-center shadow-card">
              <Dumbbell size={28} strokeWidth={2} className="mx-auto text-ocean-600" aria-hidden="true" />
              <p className="mt-2 text-sm font-bold text-ink">
                Create your first routine and build healthier habits, one step at a time.
              </p>
              <Link
                to="/routine"
                className="mt-3 inline-flex min-h-11 items-center justify-center rounded-2xl bg-ocean-600 px-5 text-sm font-bold text-white"
              >
                Create Routine
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {routineActivities.map((a) => {
                const done = isCompleted(a.id, todayIso)
                return (
                  <div key={a.id} className="flex min-w-0 items-center gap-3 rounded-card bg-white p-3.5 shadow-card">
                    <span className="w-12 shrink-0 text-sm font-extrabold text-ink">{a.time}</span>
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-sm font-bold ${done ? 'text-ink-soft line-through' : 'text-ink'}`}>{a.name}</p>
                      <p className="truncate text-[11px] font-semibold text-ink-soft">{a.notes ?? ''}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleCompletion(a.id, todayIso)}
                      aria-pressed={done}
                      className={`min-h-11 min-w-11 shrink-0 rounded-xl text-xs font-extrabold transition-colors ${
                        done ? 'bg-ocean-600 text-white' : 'bg-ocean-50 text-ocean-600 hover:bg-ocean-100'
                      }`}
                    >
                      {done ? 'Done' : 'Mark'}
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* 7. Health tips (deterministic, from actual user state) */}
        {(() => {
          const tips: string[] = []
          const vitalToday = records.filter((r) => ['glucose', 'bloodPressure', 'weight', 'temperature'].includes(r.category) && r.date === todayIso)
          const glucoseRecent = records.filter((r) => r.category === 'glucose' && r.value).sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`)).slice(0, 2)
          const allGlucoseElevated = glucoseRecent.length >= 2 && glucoseRecent.every((r) => Number(r.value) >= (profile.conditions.includes('diabetes') ? 10 : 7))
          const bpRecent = records.filter((r) => r.category === 'bloodPressure' && r.value).sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${b.date}T${a.time}`)).slice(0, 2)
          const bpElevated = bpRecent.length >= 2 && bpRecent.every((r) => { const [s, d] = (r.value ?? '0/0').split('/').map(Number); return s >= 135 || d >= 85 })

          if (vitalToday.length === 0 && glucoseRecent.length === 0 && bpRecent.length === 0) {
            tips.push('No health measurements recorded yet — recording your first measurement takes under a minute.')
          }
          if (todayMeals.length === 0) {
            tips.push('Tracking your meals can help you understand your eating habits — scan your next meal to try it.')
          }
          if (allGlucoseElevated) {
            tips.push('Your recent glucose readings are above the usual reference. Consider monitoring more closely and discussing the pattern with your healthcare professional.')
          }
          if (bpElevated) {
            tips.push('Your recent blood pressure readings are elevated. Rest before measuring, and arrange a professional review if the pattern continues.')
          }
          if (totals.sugar !== null && sodiumTarget === null) {
            // no-op — sodiumTarget is for sodium; sugar handled below
          }
          if (routineActivities.length > 0 && routineActivities.every((a) => isCompleted(a.id, todayIso))) {
            tips.push("All of today's routines are complete — great progress!")
          }
          if (routineActivities.length === 0) {
            tips.push('A small daily routine can make healthy habits easier to keep. Consider creating one.')
          }
          if (energyIncomplete) {
            tips.push('Some meals have incomplete nutrition — reviewing portion sizes helps complete your daily picture.')
          }
          if (tips.length === 0) {
            tips.push('Keep it up — consistent tracking is the strongest habit for long-term health.')
          }
          return (
            <section aria-label="Daily health guidance">
              <div className="rounded-card bg-peach-50 p-4">
                <p className="flex items-center gap-2 text-sm font-extrabold text-ink">
                  <Lightbulb size={16} strokeWidth={2.2} className="text-peach-600" aria-hidden="true" />
                  Daily guidance
                </p>
                <ul className="mt-2 space-y-1.5">
                  {tips.slice(0, 3).map((t) => (
                    <li key={t} className="text-sm leading-snug text-ink">{t}</li>
                  ))}
                </ul>
                <p className="mt-2 text-[11px] font-semibold text-ink-soft">
                  General wellbeing guidance only — not medical advice or diagnosis.
                </p>
              </div>
            </section>
          )
        })()}

        {/* 7b. Suggested next actions (only for incomplete activities) */}
        {(() => {
          const actions: Array<{ label: string; to: string }> = []
          if (records.length === 0) actions.push({ label: 'Record your first measurement', to: '/dashboard#device-scan' })
          if (todayMeals.length === 0) actions.push({ label: 'Record your first meal', to: '/food-scan' })
          if (routineActivities.length === 0) actions.push({ label: 'Create your first routine', to: '/routine' })
          if (schedules.length === 0) actions.push({ label: 'Set up your medication schedule', to: '/medication' })
          if (actions.length === 0) return null
          return (
            <section aria-label="Suggested next steps">
              <h2 className="mb-2 text-lg font-extrabold text-ink">Suggested next steps</h2>
              <div className="flex flex-col gap-2">
                {actions.slice(0, 3).map((a) => (
                  <Link
                    key={a.label}
                    to={a.to}
                    className="flex min-h-12 items-center justify-between rounded-card bg-white px-4 py-2 shadow-card transition-colors hover:bg-ocean-50"
                  >
                    <span className="text-sm font-bold text-ink">{a.label}</span>
                    <ChevronRight size={16} strokeWidth={2.4} className="text-ink-soft" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </section>
          )
        })()}

        {/* 8. Food & Health Insights */}
        <Link to="/insights" className="rounded-card bg-ocean-50 p-4 transition-colors hover:bg-ocean-100">
          <p className="flex items-center gap-2 text-base font-extrabold text-ink">
            <Sparkles size={18} strokeWidth={2} className="text-ocean-600" aria-hidden="true" />
            Food &amp; Health Insights
          </p>
          <p className="mt-1.5 text-sm leading-snug text-ink">
            {todayMeals.length > 0 && kcalRounded > 0
              ? `${todayMeals.length} meal${todayMeals.length === 1 ? '' : 's'} recorded · est. ${kcalRounded} kcal today.`
              : 'Scan your meals to unlock personalised nutrition observations.'}
          </p>
          <p className="mt-1.5 flex items-center gap-1 text-xs font-bold text-ocean-600">
            Explore Insights
            <ChevronRight size={14} strokeWidth={2.4} aria-hidden="true" />
          </p>
        </Link>
        {statusSheet && (
          <div
            className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-ink/40"
            role="presentation"
            onClick={() => setStatusSheet(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Health assessment details"
              onClick={(e) => e.stopPropagation()}
              className="animate-sheet-up max-h-[85dvh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl bg-white px-6 pb-8 pt-6 shadow-float"
            >
              <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-hairline" aria-hidden="true" />
              <h2 className="text-xl font-extrabold text-ink">{statusSheet.title}</h2>
              <p className="mt-1 text-sm text-ink-soft">
                {statusSheet.value} {statusSheet.unit} · {statusSheet.date === todayIso ? 'Today' : statusSheet.date} · {statusSheet.time}
                {statusSheet.context !== 'Unspecified' && ` · ${statusSheet.context}`}
              </p>
              <AssessmentCard assessment={statusSheet.assessment} className="mt-4" />
              <Link to="/diary" className="mt-4 flex min-h-12 w-full items-center justify-center rounded-2xl bg-ocean-600 text-base font-bold text-white">
                View Health History
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
