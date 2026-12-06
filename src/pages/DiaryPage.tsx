import {
  CalendarDays,
  ScanLine,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Droplet,
  Footprints,
  HeartPulse,
  Mic,
  Moon,
  MoreVertical,
  Pencil,
  Pill,
  Scale,
  Search,
  Trash2,
  Utensils,
  Eye,
  TestTube2,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useMemo, useState } from 'react'
import Button from '../components/Button'
import BottomNav from '../components/BottomNav'
import RecordBottomSheet from '../components/RecordBottomSheet'
import {
  categoryMeta,
  groupConnectedRecords,
  useRecords,
} from '../state/RecordsContext'
import AssessmentCard from '../components/AssessmentCard'
import type { DiaryRecord, RecordCategory } from '../state/RecordsContext'
import { useRecording } from '../state/RecordingContext'
import { useOnboarding } from '../state/OnboardingContext'

/** Compact calorie ring (same as Home dashboard). */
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

function NutrientColumn({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="text-center">
      <p className="text-lg font-extrabold text-ink">{value === null ? '—' : value}</p>
      <p className="text-[11px] font-bold leading-tight text-ink-soft">{label}</p>
    </div>
  )
}

function AlertCard({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-card border-l-4 border-amber-400 bg-amber-50 p-3.5">
      <p className="flex items-center gap-1.5 text-sm font-extrabold text-amber-800">
        <Sparkles size={15} strokeWidth={2.2} aria-hidden="true" />
        {title}
      </p>
      <p className="mt-1 text-sm leading-snug text-amber-900">{body}</p>
    </div>
  )
}

const categoryIcons: Record<RecordCategory, LucideIcon> = {
  glucose: Droplet,
  bloodPressure: HeartPulse,
  cholesterol: TestTube2,
  medication: Pill,
  meal: Utensils,
  sleep: Moon,
  weight: Scale,
  activity: Footprints,
  symptoms: ClipboardList,
  note: ClipboardList,
}

const groupFilters = [
  { id: 'all', label: 'All' },
  { id: 'health', label: 'Health Measurements' },
  { id: 'food', label: 'Food' },
  { id: 'medication', label: 'Medication' },
  { id: 'lifestyle', label: 'Lifestyle' },
] as const

const specificFilters = [
  { id: 'all', label: 'Everything' },
  { id: 'glucose', label: 'Blood glucose' },
  { id: 'bloodPressure', label: 'Blood pressure' },
  { id: 'cholesterol', label: 'Cholesterol' },
  { id: 'sleep', label: 'Sleep' },
  { id: 'weight', label: 'Weight' },
  { id: 'activity', label: 'Exercise' },
  { id: 'symptoms', label: 'Symptoms' },
  { id: 'note', label: 'Health notes' },
] as const

const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function toIso(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`
}

function mondayOfWeek(date: Date) {
  const d = new Date(date)
  const day = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - day)
  return d
}

function DiaryIllustration() {
  return (
    <svg viewBox="0 0 180 120" className="mx-auto block w-44" aria-hidden="true">
      <circle cx="28" cy="26" r="16" fill="#F2C5AC" opacity="0.5" />
      <circle cx="158" cy="96" r="18" fill="#E3EFF8" />
      <rect x="52" y="18" width="76" height="92" rx="12" fill="#FFF9F4" stroke="#35658F" strokeWidth="4" />
      <rect x="62" y="34" width="40" height="7" rx="3.5" fill="#F2C5AC" />
      <rect x="62" y="48" width="56" height="7" rx="3.5" fill="#E3EFF8" />
      <rect x="62" y="62" width="48" height="7" rx="3.5" fill="#E3EFF8" />
      <circle cx="126" cy="96" r="16" fill="#35658F" />
      <path d="M126 88v16M118 96h16" stroke="#F2C5AC" strokeWidth="4" strokeLinecap="round" />
      <ellipse cx="90" cy="114" rx="62" ry="6" fill="#E3EFF8" />
    </svg>
  )
}

export default function DiaryPage() {
  const { records, addRecord, updateRecord, deleteRecord } = useRecords()
  const { targets } = useOnboarding()
  const { setSheetOpen: setRecording } = useRecording()
  const [selectedDate, setSelectedDate] = useState(toIso(new Date()))
  const [weekOffset, setWeekOffset] = useState(0)
  const [monthOpen, setMonthOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [groupFilter, setGroupFilter] = useState<string>('all')
  const [specificFilter, setSpecificFilter] = useState<string>('all')
  const [sheetOpen, setSheetOpenState] = useState(false)
  const [editingRecord, setEditingRecord] = useState<DiaryRecord | undefined>()
  const [detailRecord, setDetailRecord] = useState<DiaryRecord | undefined>()
  const [deletingRecord, setDeletingRecord] = useState<DiaryRecord | undefined>()
  const [menuRecordId, setMenuRecordId] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  function setSheetOpen(open: boolean) {
    setSheetOpenState(open)
    setRecording(open)
  }

  function showToast(message: string) {
    setToast(message)
    window.setTimeout(() => setToast(null), 3200)
  }

  const selected = new Date(`${selectedDate}T00:00:00`)
  const weekStart = mondayOfWeek(new Date(selected))
  const days = useMemo(() => {
    const start = new Date(weekStart)
    start.setDate(start.getDate() + weekOffset * 7)
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start)
      d.setDate(d.getDate() + i)
      return d
    })
  }, [weekStart, weekOffset])

  // Month label: majority month of the visible week; when the week spans two
  // months, show both (e.g. "November 30 – December 6, 2026").
  const monthLabel = (() => {
    const counts = new Map<string, number>()
    for (const d of days) {
      const k = d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
      counts.set(k, (counts.get(k) ?? 0) + 1)
    }
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1])
    if (sorted.length === 1) return sorted[0][0]
    // Spanning: show the range using first and last visible days.
    const fmt = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    return `${fmt(days[0])} – ${fmt(days[6])}, ${days[6].toLocaleDateString('en-GB', { year: 'numeric' })}`
  })()

  const dayRecords = useMemo(
    () =>
      records
        .filter((r) => r.date === selectedDate)
        .sort((a, b) => a.time.localeCompare(b.time)),
    [records, selectedDate],
  )

  const filtered = useMemo(
    () =>
      dayRecords.filter((r) => {
        if (groupFilter !== 'all' && categoryMeta[r.category].group !== groupFilter) return false
        if (specificFilter !== 'all' && r.category !== specificFilter) return false
        if (query.trim()) {
          const q = query.toLowerCase()
          const haystack = `${r.title} ${r.description} ${r.value ?? ''} ${r.context ?? ''}`.toLowerCase()
          if (!haystack.includes(q)) return false
        }
        return true
      }),
    [dayRecords, groupFilter, specificFilter, query],
  )

  const mealsCount = dayRecords.filter((r) => r.category === 'meal').length
  const medsTaken = dayRecords.filter((r) => r.category === 'medication').length
  const healthCount = dayRecords.filter((r) => categoryMeta[r.category].group === 'health').length

  const connectedGroups = useMemo(
    () => (dayRecords.length > 1 ? groupConnectedRecords(dayRecords) : []),
    [dayRecords],
  )

  function shiftWeek(delta: number) {
    setWeekOffset((w) => w + delta)
  }

  function selectDay(d: Date) {
    setSelectedDate(toIso(d))
  }

  /* Nutrition totals for the selected date (shared meal records) */
  const totals = dayRecords.reduce(
    (acc, r) => {
      if (r.nutrition) {
        acc.kcal += r.nutrition.kcal ?? 0
        acc.carbs = acc.carbs === null && r.nutrition.carbs == null ? null : (acc.carbs ?? 0) + (r.nutrition.carbs ?? 0)
        acc.sugar = acc.sugar === null && r.nutrition.sugar == null ? null : (acc.sugar ?? 0) + (r.nutrition.sugar ?? 0)
        acc.sodium = acc.sodium === null && r.nutrition.sodium == null ? null : (acc.sodium ?? 0) + (r.nutrition.sodium ?? 0)
        acc.incomplete = acc.incomplete && r.nutrition.carbs != null
      }
      return acc
    },
    { kcal: 0, carbs: (dayRecords.some(r=>r.category==='meal') ? null : 0) as number | null, sugar: (dayRecords.some(r=>r.category==='meal') ? null : 0) as number | null, sodium: (dayRecords.some(r=>r.category==='meal') ? null : 0) as number | null, incomplete: true },
  )
  const kcalRounded = Math.round(totals.kcal)
  const energyIncomplete = dayRecords.filter(r=>r.category==='meal').some(r=>r.nutrition?.kcal == null || r.nutrition.partial === true)

  /* Confirmed targets from the nutrition profile */
  const targetFor = (key: string) => targets.find(t => t.key === key)?.value ?? null
  const calorieTarget = targetFor('calories')
  const carbsTarget = targetFor('carbs')
  const sodiumTarget = targetFor('sodium')

  /* Alerts only when a target exists and intake approaches/exceeds it */
  const reliableMeals = dayRecords.filter(r=>r.category==='meal').every(r => r.nutrition && (r.method !== 'ai' || r.nutrition.reliable === true) && r.nutrition.carbs != null && r.nutrition.sodium != null)
  const nutritionAlerts: { title: string; body: string }[] = []
  if (reliableMeals && targets.some(t=>t.key==='carbs' && ['professional','user-defined'].includes(t.source)) && carbsTarget && totals.carbs !== null && totals.carbs > carbsTarget) {
    nutritionAlerts.push({
      title: 'Carbohydrates above your target',
      body: `Estimated ${Math.round(totals.carbs)} g vs ${carbsTarget} g reference — approximations, not measurements.`,
    })
  } else if (reliableMeals && targets.some(t=>t.key==='carbs' && ['professional','user-defined'].includes(t.source)) && carbsTarget && totals.carbs !== null && totals.carbs >= carbsTarget * 0.8) {
    nutritionAlerts.push({
      title: 'Carbohydrates approaching your target',
      body: `Estimated ${Math.round(totals.carbs)} g is near your ${carbsTarget} g reference.`,
    })
  }
  if (reliableMeals && sodiumTarget && totals.sodium !== null && totals.sodium > sodiumTarget) {
    nutritionAlerts.push({
      title: 'Sodium above the general reference',
      body: `Estimated ${Math.round(totals.sodium)} mg exceeds the ${sodiumTarget} mg general reference (WHO/MOH).`,
    })
  } else if (reliableMeals && sodiumTarget && totals.sodium !== null && totals.sodium >= sodiumTarget * 0.8) {
    nutritionAlerts.push({
      title: 'Sodium approaching the general reference',
      body: `Estimated ${Math.round(totals.sodium)} mg is near the ${sodiumTarget} mg general reference (WHO/MOH).`,
    })
  }

  function goToToday() {
    setWeekOffset(0)
    setSelectedDate(toIso(new Date()))
  }

  async function handleSave(data: {
    category: string
    title: string
    value?: string
    unit?: string
    description: string
    context?: string
    time: string
    method: 'voice' | 'manual' | 'ai'
    nutrition?: DiaryRecord['nutrition']
  }): Promise<boolean> {
    if (editingRecord) {
      const ok = await updateRecord(editingRecord.id, {
        category: data.category as RecordCategory,
        title: data.title,
        value: data.value,
        unit: data.unit,
        description: data.description,
        context: data.context,
        time: data.time,
        method: data.method,
        nutrition: data.nutrition,
      })
      setEditingRecord(undefined)
      if (ok) showToast('Record updated successfully.')
      return ok
    } else {
      const ok = await addRecord({
        date: selectedDate,
        ...data,
        category: data.category as RecordCategory,
        nutrition: data.nutrition,
      })
      showToast(ok ? `${data.title} saved to ${formatDateLabel(selectedDate)}.` : 'Record could not be saved. Please retry.')
      return ok
    }
  }

  function confirmDelete() {
    if (deletingRecord) {
      void deleteRecord(deletingRecord.id).then((ok) => {
        if (ok) showToast('Record deleted. Your diary and dashboard summaries are updated.')
        setDeletingRecord(undefined)
      })
    }
  }

  function formatDateLabel(iso: string) {
    return new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
    })
  }

  const monthDays = useMemo(() => {
    const first = new Date(selected.getFullYear(), selected.getMonth(), 1)
    const offset = (first.getDay() + 6) % 7
    const total = new Date(selected.getFullYear(), selected.getMonth() + 1, 0).getDate()
    const cells: (Date | null)[] = Array.from({ length: offset }, () => null)
    for (let i = 1; i <= total; i++) {
      cells.push(new Date(selected.getFullYear(), selected.getMonth(), i))
    }
    return cells
  }, [selected])

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      {/* Page header */}
      <header
        className="bg-cream px-6 pb-3"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              to="/dashboard"
              aria-label="Back to Home"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-ocean-600 shadow-card"
            >
              <ChevronLeft size={24} strokeWidth={2.2} aria-hidden="true" />
            </Link>
            <div>
            <h1 className="text-2xl font-extrabold text-ink">Health Diary</h1>
            <p className="mt-1 text-base text-ink-soft">Your everyday moments, connected.</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Select date"
            onClick={() => setMonthOpen((v) => !v)}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-ocean-600 shadow-card"
          >
            <CalendarDays size={24} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-5 px-6 pb-36 pt-2">
        {/* Smart Food Scan */}
        <section aria-label="Smart Food Scan">
          <div className="rounded-card bg-peach-50 p-5">
            <div className="flex items-start gap-3">
              <span
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-ocean-600"
                aria-hidden="true"
              >
                <ScanLine size={26} strokeWidth={2} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="flex items-center gap-1.5 text-lg font-extrabold text-ink">
                  Smart Food Scan
                  <Sparkles size={16} strokeWidth={2} className="text-peach-600" aria-hidden="true" />
                </h2>
                <p className="mt-1 text-sm leading-snug text-ink-soft">
                  Snap your meal and discover its nutritional information.
                </p>
              </div>
            </div>
            <Link
              to="/food-scan"
              className="flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl bg-ocean-600 text-sm font-bold text-white transition-colors hover:bg-ocean-700"
            >
              <ScanLine size={17} strokeWidth={2.4} aria-hidden="true" />
              Scan Meal
            </Link>
          </div>
        </section>

        {/* Weekly calendar */}
        <section aria-label="Calendar">
          <div className="rounded-card bg-white p-4 shadow-card">
            <div className="flex items-center justify-between">
              <p className="text-base font-extrabold text-ink">{monthLabel}</p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={goToToday}
                  className="min-h-10 rounded-xl bg-ocean-600 px-3 text-sm font-bold text-white"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => shiftWeek(-1)}
                  aria-label="Previous week"
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-ocean-50 text-ocean-600"
                >
                  <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => shiftWeek(1)}
                  aria-label="Next week"
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-ocean-50 text-ocean-600"
                >
                  <ChevronRight size={20} strokeWidth={2.2} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-7 gap-1">
              {days.map((d, i) => {
                const iso = toIso(d)
                const isSelected = iso === selectedDate
                const isToday = iso === toIso(new Date())
                const hasRecords = records.some((r) => r.date === iso)
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => selectDay(d)}
                    aria-pressed={isSelected}
                    className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl py-1.5 transition-colors ${
                      isSelected ? 'bg-ocean-600 text-white' : 'text-ink hover:bg-ocean-50'
                    }`}
                  >
                    <span className="text-xs font-bold opacity-80">{dayNames[i]}</span>
                    <span className={`text-base font-extrabold ${isToday && !isSelected ? 'text-ocean-600' : ''}`}>
                      {d.getDate()}
                    </span>
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        hasRecords ? (isSelected ? 'bg-white' : 'bg-peach-600') : 'bg-transparent'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                )
              })}
            </div>

            {monthOpen && (
              <div className="mt-4 border-t border-hairline pt-4">
                <div className="grid grid-cols-7 gap-1">
                  {dayNames.map((name) => (
                    <span key={name} className="text-center text-xs font-bold text-ink-soft">
                      {name}
                    </span>
                  ))}
                  {monthDays.map((d, i) =>
                    d ? (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          selectDay(d)
                          setMonthOpen(false)
                          setWeekOffset(0)
                        }}
                        className={`flex min-h-10 items-center justify-center rounded-xl text-sm font-bold ${
                          toIso(d) === selectedDate
                            ? 'bg-ocean-600 text-white'
                            : toIso(d) === toIso(new Date())
                              ? 'text-ocean-600'
                              : 'text-ink'
                        }`}
                      >
                        {d.getDate()}
                      </button>
                    ) : (
                      <span key={`empty-${i}`} />
                    ),
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Search and filters */}
        <section aria-label="Search and filters">
          <div className="relative">
            <Search
              size={20}
              strokeWidth={2}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your records..."
              aria-label="Search your records"
              className="min-h-12 w-full rounded-2xl border-2 border-hairline bg-white pl-11 pr-4 text-base text-ink placeholder:text-ink-soft/70 focus:border-ocean-600 focus:outline-none"
            />
          </div>
          <div className="no-scrollbar -mx-6 mt-3 overflow-x-auto px-6 pb-1">
            <div className="flex w-max gap-2">
              {groupFilters.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setGroupFilter(f.id)}
                  aria-pressed={groupFilter === f.id}
                  className={`min-h-10 shrink-0 rounded-full border-2 px-4 text-sm font-bold transition-colors ${
                    groupFilter === f.id
                      ? 'border-ocean-600 bg-ocean-600 text-white'
                      : 'border-hairline bg-white text-ink'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          <label className="sr-only" htmlFor="specific-filter">
            Filter by record type
          </label>
          <select
            id="specific-filter"
            value={specificFilter}
            onChange={(e) => setSpecificFilter(e.target.value)}
            className="mt-2 min-h-11 w-full appearance-none rounded-2xl border-2 border-hairline bg-white px-4 text-sm font-bold text-ink focus:border-ocean-600 focus:outline-none"
          >
            {specificFilters.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </section>

        {/* Daily nutrition overview (same components as Home) */}
        <section aria-label="Nutrition overview for the selected day">
          <div className="rounded-card bg-white p-4 shadow-card">
            <div className="flex items-center gap-3">
              <CalorieRing recorded={kcalRounded} target={calorieTarget} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-ink-soft">
                  {energyIncomplete ? 'Recorded energy incomplete' : calorieTarget
                    ? `${Math.abs(calorieTarget - kcalRounded)} kcal ${kcalRounded > calorieTarget ? 'above' : 'remaining'}`
                    : 'No calorie target configured'}
                </p>
                <p className="text-xs font-bold text-ink-soft">
                  {mealsCount} meal{mealsCount === 1 ? '' : 's'} · {medsTaken} dose{medsTaken === 1 ? '' : 's'} ·{' '}
                  {healthCount} measurement{healthCount === 1 ? '' : 's'}
                </p>
                {!totals.incomplete && (
                  <p className="mt-1 text-[11px] font-bold text-ink-soft">
                    Some meals lack estimated nutrition — totals may be incomplete.
                  </p>
                )}
              </div>
            </div>
            {dayRecords.length === 0 && (
              <p className="mt-2 text-center text-sm font-bold text-ink-soft">
                Nothing recorded for this day yet.
              </p>
            )}
            <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl bg-ocean-50 py-3">
              <NutrientColumn label="Carbs (g)" value={totals.carbs} />
              <NutrientColumn label="Total sugar (g)" value={totals.sugar} />
              <NutrientColumn label="Sodium (mg)" value={totals.sodium} />
            </div>
            <p className="mt-2 text-[11px] font-bold text-ink-soft">
              {energyIncomplete ? 'Known contributions only — some meal values are missing. ' : ''}Estimated from food reference data — not a measurement. Sources: AI Food Scan or manual entry.
            </p>
          </div>
        </section>

        {/* Applicable nutrition awareness alerts */}
        {nutritionAlerts.length > 0 && (
          <section aria-label="Nutrition awareness">
            <div className="flex flex-col gap-3">
              {nutritionAlerts.map((a) => (
                <AlertCard key={a.title} title={a.title} body={a.body} />
              ))}
            </div>
          </section>
        )}

        {/* Meals by type */}
        <section aria-label="Meals for this day">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-ink">Meals</h2>
            <Link to="/food-scan" className="text-xs font-bold text-ocean-600">
              Scan Meal &rarr;
            </Link>
          </div>
          {(['Breakfast', 'Lunch', 'Dinner', 'Snacks'] as const).map((mealType) => {
            const mealRecords = dayRecords.filter(
              (r) => r.category === 'meal' && (r.context ?? '').toLowerCase().includes(mealType.toLowerCase().replace('snacks', 'snack')),
            )
            return (
              <div key={mealType} className="mb-3">
                <p className="mb-1.5 text-sm font-extrabold text-ink">{mealType}</p>
                {mealRecords.length === 0 ? (
                  <div className="flex items-center justify-between rounded-2xl border-2 border-dashed border-hairline bg-white px-4 py-3">
                    <span className="text-sm text-ink-soft">Not recorded</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRecord(undefined)
                        setSheetOpen(true)
                      }}
                      className="min-h-10 text-xs font-bold text-ocean-600"
                    >
                      Add Meal
                    </button>
                  </div>
                ) : (
                  mealRecords.map((record) => (
                    <div
                      key={record.id}
                      className="mb-2 rounded-2xl border-2 border-hairline bg-white p-3.5"
                    >
                      <div className="flex min-w-0 items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words text-sm font-bold text-ink">{record.title}</p>
                          <p className="text-xs text-ink-soft">
                            {record.time}
                            {record.value ? ` · ${record.value}` : ''}
                          </p>
                          {record.nutrition ? (
                            <p className="mt-0.5 text-[11px] font-bold text-ink">
                              {record.nutrition.kcal == null ? 'Energy unavailable' : `${record.nutrition.kcal} kcal est.`}
                              {record.nutrition.carbs != null && ` · ${record.nutrition.carbs} g carbs`}
                              <span className="font-semibold text-ink-soft"> (estimate)</span>
                            </p>
                          ) : (
                            <p className="mt-0.5 text-[11px] font-bold text-ink-soft">
                              Nutrition unavailable
                            </p>
                          )}
                          {record.description && (
                            <p className="mt-0.5 break-words text-xs text-ink-soft">{record.description}</p>
                          )}
                          {record.nutrition?.assessment && (
                            <AssessmentCard assessment={record.nutrition.assessment} className="mt-2" />
                          )}
                          <span className="mt-1 inline-block rounded-full bg-ocean-50 px-2 py-0.5 text-[10px] font-bold text-ocean-600">
                            {record.method === 'voice'
                              ? 'Voice Recording'
                              : record.method === 'ai'
                                ? record.nutrition?.assessment
                                  ? 'AI Device Scan'
                                  : 'AI Food Scan'
                                : 'Manual Entry'}
                          </span>
                        </div>
                        <button
                          type="button"
                          aria-label={`Actions for ${record.title}`}
                          onClick={() => setDetailRecord(record)}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-soft hover:bg-ocean-50"
                        >
                          <MoreVertical size={18} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )
          })}
        </section>

        {/* Timeline / empty state */}
        <section aria-label="Health timeline">
          <h2 className="mb-3 text-xl font-extrabold text-ink">Health Timeline</h2>
          {filtered.length === 0 ? (
            <div className="rounded-card bg-white p-6 text-center shadow-card">
              <DiaryIllustration />
              <h3 className="mt-4 text-xl font-extrabold text-ink">No records yet</h3>
              <p className="mt-1 text-base text-ink-soft">
                Start recording your daily health activities.
              </p>
              <Button
                fullWidth
                className="mt-4"
                onClick={() => {
                  setEditingRecord(undefined)
                  setSheetOpen(true)
                }}
              >
                Add Record
              </Button>
            </div>
          ) : (
            <ol className="relative flex flex-col gap-3 pl-4">
              <span
                className="absolute bottom-4 left-[7px] top-4 w-0.5 rounded-full bg-hairline"
                aria-hidden="true"
              />
              {filtered.map((record) => {
                const Icon = categoryIcons[record.category]
                const isHealth = categoryMeta[record.category].group === 'health'
                return (
                  <li key={record.id} className="relative">
                    <span
                      className={`absolute -left-4 top-5 h-3.5 w-3.5 rounded-full border-2 border-white ${
                        isHealth ? 'bg-ocean-600' : 'bg-peach-600'
                      }`}
                      aria-hidden="true"
                    />
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setDetailRecord(record)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setDetailRecord(record)
                        }
                      }}
                      aria-label={`View details for ${record.title}`}
                      className="w-full min-w-0 cursor-pointer rounded-card bg-white p-3.5 shadow-card transition-colors hover:bg-ocean-50/40 focus-visible:outline-2 focus-visible:outline-ocean-600 sm:p-4"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                            isHealth ? 'bg-ocean-50 text-ocean-600' : 'bg-peach-50 text-peach-600'
                          }`}
                          aria-hidden="true"
                        >
                          <Icon size={22} strokeWidth={2} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-start justify-between gap-1">
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-ink-soft">{record.time}</p>
                              <p className="break-words text-base font-bold text-ink">
                                {record.title}
                              </p>
                              {record.value && (
                                <p className="mt-0.5 text-2xl font-extrabold text-ink">
                                  {record.value}
                                  {record.unit && (
                                    <span className="ml-1 text-sm font-bold text-ink-soft">
                                      {record.unit}
                                    </span>
                                  )}
                                </p>
                              )}
                              <p className="mt-0.5 break-words text-sm leading-snug text-ink-soft">
                                {record.description}
                              </p>
                              {record.nutrition?.assessment && (
                                <AssessmentCard assessment={record.nutrition.assessment} className="mt-2" />
                              )}
                              {/* Nutrition display: meal records only —
                                  medical records never show food data. */}
                              {record.category === 'meal' && record.nutrition && (
                                <p className="mt-1 break-words text-xs font-bold text-ink">
                                  {record.nutrition.kcal == null
                                    ? 'Energy unavailable'
                                    : record.nutrition.partial
                                      ? `${record.nutrition.kcal} kcal — Partial estimate`
                                      : `${record.nutrition.kcal} kcal est.`}
                                  {record.nutrition.carbs != null && ` · ${record.nutrition.carbs} g carbs`}
                                  {record.nutrition.sodium != null && ` · ${record.nutrition.sodium} mg sodium`}
                                  <span className="ml-1 font-semibold text-ink-soft">(estimates)</span>
                                </p>
                              )}
                              {record.category === 'meal' && !record.nutrition && (
                                <p className="mt-1 text-xs font-bold text-ink-soft">
                                  Nutrition information unavailable
                                </p>
                              )}
                              {/* Lipid panel summary: cholesterol records only. */}
                              {record.category === 'cholesterol' && record.lipidPanel && (() => {
                                const p = record.lipidPanel
                                const fmt = (v: number | null | undefined) => (v == null ? '—' : String(Math.round(v * 100) / 100))
                                return (
                                  <p className="mt-1 break-words text-xs font-bold text-ink">
                                    TC {fmt(p.totalCholesterol)} · LDL {fmt(p.ldl)} · HDL {fmt(p.hdl)} · TG {fmt(p.triglycerides)}
                                    {p.nonHdl != null && ` · non-HDL ${fmt(p.nonHdl)}`} mmol/L
                                    {p.fasting === 'fasting' && ' · fasting'}
                                    {p.fasting === 'non-fasting' && ' · non-fasting'}
                                  </p>
                                )
                              })()}
                              <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-ocean-50 px-2 py-0.5 text-[11px] font-bold text-ocean-600">
                                {record.method === 'voice'
                                  ? 'Voice Recording'
                                  : record.method === 'ai'
                                    ? record.nutrition?.assessment
                                      ? 'AI Device Scan'
                                      : 'AI Food Scan'
                                    : 'Manual Entry'}
                              </span>
                              {record.category === 'meal' && !record.nutrition && (
                                <p className="mt-1 text-xs font-bold text-ink-soft">
                                  Nutrition information unavailable
                                </p>
                              )}
                              {/* Lipid panel summary: cholesterol records only. */}
                              {record.category === 'cholesterol' && record.lipidPanel && (() => {
                                const p = record.lipidPanel
                                const fmt = (v: number | null | undefined) => (v == null ? '—' : String(Math.round(v * 100) / 100))
                                return (
                                  <p className="mt-1 break-words text-xs font-bold text-ink">
                                    TC {fmt(p.totalCholesterol)} · LDL {fmt(p.ldl)} · HDL {fmt(p.hdl)} · TG {fmt(p.triglycerides)}
                                    {p.nonHdl != null && ` · non-HDL ${fmt(p.nonHdl)}`} mmol/L
                                    {p.fasting === 'fasting' && ' · fasting'}
                                    {p.fasting === 'non-fasting' && ' · non-fasting'}
                                  </p>
                                )
                              })()}
                              <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-ocean-50 px-2 py-0.5 text-[11px] font-bold text-ocean-600">
                                {record.method === 'voice'
                                  ? 'Voice'
                                  : record.method === 'ai'
                                    ? 'AI Food Scan'
                                    : 'Manual'}
                              </span>
                              {record.context && (
                                <p className="mt-1 break-words text-xs font-bold text-ink-soft">
                                  {record.context}
                                </p>
                              )}
                            </div>
                            <div className="relative shrink-0">
                              <button
                                type="button"
                                aria-label={`Actions for ${record.title}`}
                                aria-expanded={menuRecordId === record.id}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setMenuRecordId(menuRecordId === record.id ? null : record.id)
                                }}
                                className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-soft hover:bg-ocean-50"
                              >
                                <MoreVertical size={20} strokeWidth={2} aria-hidden="true" />
                              </button>
                              {menuRecordId === record.id && (
                                <div
                                  role="menu"
                                  aria-label={`${record.title} actions`}
                                  className="absolute right-0 top-11 z-20 w-44 overflow-hidden rounded-2xl bg-white shadow-float ring-1 ring-hairline"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setMenuRecordId(null)
                                      setDetailRecord(record)
                                    }}
                                    className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm font-bold text-ink hover:bg-ocean-50"
                                  >
                                    <Eye size={16} strokeWidth={2.2} aria-hidden="true" />
                                    View Details
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setMenuRecordId(null)
                                      setEditingRecord(record)
                                      setSheetOpen(true)
                                    }}
                                    className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm font-bold text-ink hover:bg-ocean-50"
                                  >
                                    <Pencil size={16} strokeWidth={2.2} aria-hidden="true" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setMenuRecordId(null)
                                      setDeletingRecord(record)
                                    }}
                                    className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm font-bold text-red-600 hover:bg-red-50"
                                  >
                                    <Trash2 size={16} strokeWidth={2.2} aria-hidden="true" />
                                    Delete
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </section>

        {/* Connected health records */}
        {filtered.length > 1 && (
          <section aria-label="Connected health records">
            <div className="rounded-card bg-ocean-50 p-5">
              <h2 className="text-lg font-extrabold text-ink">Connected health records</h2>
              <p className="mt-1 text-sm text-ink-soft">
                Records grouped by the times and context they were recorded. Sihatkah only shows
                when things happened together — it never assumes one caused the other.
              </p>
              <div className="mt-4 flex flex-col gap-4">
                {connectedGroups.map((group, gi) => (
                  <div key={gi} className="rounded-2xl bg-white p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">
                      {group[0].time} – {group[group.length - 1].time}
                    </p>
                    <ol className="mt-2 flex flex-col gap-2">
                      {group.map((record, ri) => {
                        const Icon = categoryIcons[record.category]
                        return (
                          <li key={record.id} className="flex items-center gap-3">
                            <span className="relative flex h-3 w-3 shrink-0 items-center justify-center">
                              <span
                                className={`absolute h-3 w-0.5 ${ri === 0 ? 'bg-transparent' : 'bg-hairline'} -top-3`}
                                aria-hidden="true"
                              />
                              <span
                                className={`h-3 w-3 rounded-full ${
                                  categoryMeta[record.category].group === 'health'
                                    ? 'bg-ocean-600'
                                    : 'bg-peach-600'
                                }`}
                                aria-hidden="true"
                              />
                            </span>
                            <button
                              type="button"
                              onClick={() => setDetailRecord(record)}
                              className="flex min-h-10 flex-1 items-center justify-between gap-2 rounded-xl px-2 text-left hover:bg-ocean-50"
                            >
                              <span className="flex items-center gap-2 text-sm font-bold text-ink">
                                <Icon size={16} strokeWidth={2} aria-hidden="true" />
                                {record.title}
                                {record.value && (
                                  <span className="font-extrabold text-ocean-600">
                                    {record.value}
                                    {record.unit ? ` ${record.unit}` : ''}
                                  </span>
                                )}
                              </span>
                              <span className="text-xs font-bold text-ink-soft">{record.time}</span>
                            </button>
                          </li>
                        )
                      })}
                    </ol>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Record bottom sheet */}
      {sheetOpen && <RecordBottomSheet
        key={editingRecord?.id ?? "new"}
        open={sheetOpen}
        editRecord={editingRecord}
        onClose={() => {
          setSheetOpen(false)
          setEditingRecord(undefined)
        }}
        onSave={handleSave}
      />}

      {/* Success toast */}
      {toast && (
        <div
          role="status"
          className="animate-fade-in fixed inset-x-0 bottom-24 z-50 mx-auto w-max max-w-[90%] rounded-2xl bg-ink px-5 py-3 text-sm font-bold text-white shadow-float"
        >
          {toast}
        </div>
      )}

      {/* Fixed bottom navigation; central + opens the record sheet in place */}
      <BottomNav activePath="/diary" recording={sheetOpen} onRecord={() => setSheetOpen(!sheetOpen)} />

      {/* Detail bottom sheet */}
      {detailRecord && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40"
          role="presentation"
          onClick={() => setDetailRecord(undefined)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Record details"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[480px] rounded-t-3xl bg-white px-6 pb-8 pt-6 shadow-float"
          >
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-hairline" aria-hidden="true" />
            {(() => {
              const Icon = categoryIcons[detailRecord.category]
              return (
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ocean-50 text-ocean-600"
                    aria-hidden="true"
                  >
                    <Icon size={26} strokeWidth={2} />
                  </span>
                  <div>
                    <h2 className="text-xl font-extrabold text-ink">{detailRecord.title}</h2>
                    <p className="text-sm text-ink-soft">
                      {categoryMeta[detailRecord.category].label}
                    </p>
                  </div>
                </div>
              )
            })()}
            <dl className="mt-5 space-y-3 text-base">
              <div className="flex justify-between gap-4">
                <dt className="text-ink-soft">Recorded</dt>
                <dd className="text-right font-bold text-ink">
                  {new Date(`${detailRecord.date}T00:00:00`).toLocaleDateString('en-GB', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                  {' · '}
                  {detailRecord.time}
                </dd>
              </div>
              {detailRecord.value && (
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-soft">Value</dt>
                  <dd className="text-right text-xl font-extrabold text-ink">
                    {detailRecord.value}
                    {detailRecord.unit ? ` ${detailRecord.unit}` : ''}
                  </dd>
                </div>
              )}
              {detailRecord.context && (
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-soft">Context</dt>
                  <dd className="text-right font-bold text-ink">{detailRecord.context}</dd>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-ink-soft">Notes</dt>
                <dd className="max-w-[60%] text-right font-bold text-ink">
                  {detailRecord.description || '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-soft">Recording method</dt>
                <dd className="text-right font-bold text-ink">
                  {detailRecord.method === 'voice'
                    ? 'AI Voice Recording'
                    : detailRecord.method === 'ai'
                      ? detailRecord.nutrition?.assessment
                        ? 'AI Device Scan'
                        : 'AI Food Scan'
                      : 'Manual Entry'}
                </dd>
              </div>
              {detailRecord.nutrition?.assessment && (
                <AssessmentCard assessment={detailRecord.nutrition.assessment} />
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-ink-soft">Recording method</dt>
                <dd className="flex items-center gap-1.5 text-right font-bold text-ink">
                  {detailRecord.method === 'voice' ? (
                    <>
                      <Mic size={16} strokeWidth={2.2} aria-hidden="true" /> Voice
                    </>
                  ) : (
                    <>
                      <Pencil size={16} strokeWidth={2.2} aria-hidden="true" /> Manual
                    </>
                  )}
                </dd>
              </div>
            </dl>
            <div className="mt-6 flex flex-col gap-3">
              <Button
                fullWidth
                onClick={() => {
                  setEditingRecord(detailRecord)
                  setDetailRecord(undefined)
                  setSheetOpen(true)
                }}
              >
                Edit
              </Button>
              <button
                type="button"
                onClick={() => {
                  setDeletingRecord(detailRecord)
                  setDetailRecord(undefined)
                }}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-red-400 bg-white text-lg font-bold text-red-600"
              >
                <Trash2 size={20} strokeWidth={2.2} aria-hidden="true" />
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation dialog */}
      {deletingRecord && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40"
          role="presentation"
          onClick={() => setDeletingRecord(undefined)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Delete record"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[480px] rounded-t-3xl bg-white px-6 pb-8 pt-6 shadow-float"
          >
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-hairline" aria-hidden="true" />
            <h2 className="text-xl font-extrabold text-ink">Delete this record?</h2>
            <p className="mt-2 text-base leading-relaxed text-ink-soft">
              {deletingRecord.title} from{' '}
              {new Date(`${deletingRecord.date}T00:00:00`).toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'long',
              })}{' '}
              will be removed from your diary and dashboard summaries. This cannot be undone.
            </p>
            <div className="mt-5 flex flex-col gap-3">
              <button
                type="button"
                onClick={confirmDelete}
                className="flex min-h-14 w-full items-center justify-center rounded-2xl bg-red-600 text-lg font-bold text-white"
              >
                Delete Record
              </button>
              <button
                type="button"
                onClick={() => setDeletingRecord(undefined)}
                className="min-h-12 text-center text-base font-bold text-ocean-600"
              >
                Keep Record
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
