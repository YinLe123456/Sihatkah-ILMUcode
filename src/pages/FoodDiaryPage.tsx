import { useMemo, useState } from 'react'
import {
  BookOpenText,
  CupSoda,
  Camera,
  ChevronRight,
  MoreVertical,
  Pencil,
  Plus,
  ScanLine,
  Sparkles,
  Utensils,
  Croissant,
  Candy,
  Apple,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import BottomNav from '../components/BottomNav'
import {
  useOnboarding,
} from '../state/OnboardingContext'
import { useRecords } from '../state/RecordsContext'
import type { LucideIcon } from 'lucide-react'
import type { DiaryRecord } from '../state/RecordsContext'
import { useRecording } from '../state/RecordingContext'

const mealSlots = [
  { key: 'breakfast', label: 'Breakfast', time: '08:00', icon: Utensils },
  { key: 'lunch', label: 'Lunch', time: '13:00', icon: Utensils },
  { key: 'dinner', label: 'Dinner', time: '19:00', icon: Utensils },
  { key: 'snack', label: 'Snacks', time: '16:00', icon: Sparkles },
] as const

/** Compact calorie ring (same styling as Home). */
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

function NutrientBar({
  label,
  value,
  target,
  unit,
}: {
  label: string
  value: number | null
  target: number | null
  unit: string
}) {
  const pct =
    target && target > 0 && value !== null ? Math.min(100, Math.round((value / target) * 100)) : 0
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-bold text-ink">
          {label}
          {target !== null && target > 0 && pct >= 80 && value !== null && (
            <span className="ml-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-700">
              {pct}%
            </span>
          )}
        </p>
        <p className="shrink-0 text-sm font-extrabold text-ink">
          {value === null ? 'No data' : `${value} ${unit}`}
          {target !== null && target > 0 && value !== null && (
            <span className="font-semibold text-ink-soft"> / {target}</span>
          )}
        </p>
      </div>
      <div className="mt-1 h-2 w-full rounded-full bg-ocean-50">
        <div
          className={`h-2 rounded-full transition-all ${pct >= 100 ? 'bg-amber-500' : 'bg-ocean-600'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

/** Lightweight food plate illustration for the hero. */
/** Food-themed icon for a meal card, chosen from the record category first
 *  (drink category → cup icon), then the meal title keywords. */
function foodIconFor(title: string, category?: string): LucideIcon {
  const t = `${title} ${category ?? ''}`.toLowerCase()
  if (category === 'beverage' || /milk tea|teh tarik|coffee|kopi|milo|juice|bubble tea|boba|soft drink|soda|water|tea|latte|smoothie/.test(t)) return CupSoda
  if (/chocolate|candy|sweet|gula/.test(t)) return Candy
  if (/apple|banana|fruit|pisang|epal|orange/.test(t)) return Apple
  if (/cake|dessert|pastry|kuih|ice cream|biscuit|cookie/.test(t)) return Croissant
  return Utensils
}

function FoodPlateIllustration() {
  return (
    <svg viewBox="0 0 140 100" className="block w-28 shrink-0" aria-hidden="true">
      <circle cx="20" cy="18" r="12" fill="#FFF9F4" opacity="0.8" />
      <circle cx="122" cy="80" r="14" fill="#E3EFF8" />
      <ellipse cx="70" cy="54" rx="44" ry="22" fill="#FFF9F4" stroke="#35658F" strokeWidth="4" />
      <ellipse cx="52" cy="46" rx="16" ry="9" fill="#FFF9F4" stroke="#E2AC8C" strokeWidth="2" />
      <path d="M76 40c8-2 14 4 12 10s-12 8-18 4 0-12 6-14z" fill="#F2C5AC" />
      <circle cx="88" cy="56" r="6" fill="#FFF9F4" stroke="#E2AC8C" strokeWidth="2" />
      <ellipse cx="62" cy="58" rx="8" ry="5" fill="#C25E4C" opacity="0.85" />
      <rect x="34" y="56" width="14" height="5" rx="2.5" fill="#8FBF9F" />
    </svg>
  )
}

export default function FoodDiaryPage() {
  const { records, deleteRecord } = useRecords()
  const { profile, targets } = useOnboarding()
  const { setSheetOpen: setGlobalRecording } = useRecording()
  const [detailRecord, setDetailRecord] = useState<DiaryRecord | undefined>()
  const [deletingRecord, setDeletingRecord] = useState<DiaryRecord | undefined>()
  const [extraNutrientsOpen, setExtraNutrientsOpen] = useState(false)
  const [dateOffset, setDateOffset] = useState(0)

  const selectedDate = useMemo(() => {
    const d = new Date()
    d.setDate(d.getDate() + dateOffset)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }, [dateOffset])

  const dateLabel = useMemo(
    () =>
      new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }),
    [selectedDate],
  )

  const dayMeals = records.filter(
    (r) => r.date === selectedDate && r.category === 'meal',
  )
  // Meals whose context doesn't match a named slot (e.g. AI scans without a
  // recognised meal keyword) — still shown so no food record is invisible.
  const matchedIds = new Set<string>()
  const slotMeals = mealSlots.map(({ key }) => {
    const meal = dayMeals.find(
      (r) => !matchedIds.has(r.id) && (r.context ?? '').toLowerCase().includes(key),
    )
    if (meal) matchedIds.add(meal.id)
    return meal
  })
  const otherMeals = dayMeals.filter((r) => !matchedIds.has(r.id))

  /* Nutrition totals — missing info is never treated as zero */
  const totals = dayMeals.reduce(
    (acc, r) => {
      if (r.nutrition) {
        acc.kcal += r.nutrition.kcal ?? 0
        acc.carbs = acc.carbs === null && r.nutrition.carbs == null ? null : (acc.carbs ?? 0) + (r.nutrition.carbs ?? 0)
        acc.sugar = acc.sugar === null && r.nutrition.sugar == null ? null : (acc.sugar ?? 0) + (r.nutrition.sugar ?? 0)
        acc.sodium = acc.sodium === null && r.nutrition.sodium == null ? null : (acc.sodium ?? 0) + (r.nutrition.sodium ?? 0)
        acc.protein = acc.protein === null && r.nutrition.protein == null ? null : (acc.protein ?? 0) + (r.nutrition.protein ?? 0)
        acc.fat = acc.fat === null && r.nutrition.fat == null ? null : (acc.fat ?? 0) + (r.nutrition.fat ?? 0)
        acc.fibre = acc.fibre === null && r.nutrition.fibre == null ? null : (acc.fibre ?? 0) + (r.nutrition.fibre ?? 0)
        acc.hasData = true
      } else {
        acc.missingCount += 1
      }
      return acc
    },
    {
      kcal: 0,
      carbs: (dayMeals.length ? null : 0) as number | null,
      sugar: (dayMeals.length ? null : 0) as number | null,
      sodium: (dayMeals.length ? null : 0) as number | null,
      protein: (dayMeals.length ? null : 0) as number | null,
      fat: (dayMeals.length ? null : 0) as number | null,
      fibre: (dayMeals.length ? null : 0) as number | null,
      hasData: false,
      missingCount: 0,
    },
  )
  const kcalRounded = Math.round(totals.kcal)
  const energyIncomplete = dayMeals.some(r=>r.nutrition?.kcal == null || r.nutrition.partial === true)

  /* Confirmed targets from the nutrition profile */
  const targetFor = (key: string) => targets.find(t => t.key === key)?.value ?? null
  const calorieTarget = targetFor('calories')
  const carbsTarget = targetFor('carbs')
  const sugarTarget = targetFor('sugar')
  const sodiumTarget = targetFor('sodium')
  const proteinTarget = targetFor('protein')
  const fatTarget = targetFor('fat')
  const fibreTarget = targetFor('fibre')

  /* Applicable alerts */
  const reliableMeals = dayMeals.every(r => r.nutrition && (r.method !== 'ai' || r.nutrition.reliable === true) && r.nutrition.carbs != null && r.nutrition.sodium != null)
  const alerts: { title: string; body: string }[] = []
  if (reliableMeals && targets.some(t=>t.key==='carbs' && ['professional','user-defined'].includes(t.source)) && carbsTarget && totals.carbs !== null && totals.carbs > carbsTarget) {
    alerts.push({
      title: 'Carbohydrates above your target',
      body: `Estimated ${Math.round(totals.carbs)} g vs ${carbsTarget} g reference — approximations, not measurements.`,
    })
  } else if (reliableMeals && targets.some(t=>t.key==='carbs' && ['professional','user-defined'].includes(t.source)) && carbsTarget && totals.carbs !== null && totals.carbs >= carbsTarget * 0.8) {
    alerts.push({
      title: 'Carbohydrates approaching your target',
      body: `Estimated ${Math.round(totals.carbs)} g is near your ${carbsTarget} g reference.`,
    })
  }
  if (reliableMeals && sodiumTarget && totals.sodium !== null && totals.sodium > sodiumTarget) {
    alerts.push({
      title: 'Sodium above the general reference',
      body: `Estimated ${Math.round(totals.sodium)} mg exceeds the ${sodiumTarget} mg general reference (WHO/MOH). No food is "unhealthy" on its own.`,
    })
  } else if (reliableMeals && sodiumTarget && totals.sodium !== null && totals.sodium >= sodiumTarget * 0.8) {
    alerts.push({
      title: 'Sodium approaching the general reference',
      body: `Estimated ${Math.round(totals.sodium)} mg is near the ${sodiumTarget} mg general reference (WHO/MOH).`,
    })
  }

  function confirmDelete() {
    if (deletingRecord) {
      void deleteRecord(deletingRecord.id).then((ok) => {
        if (!ok) return // error surfaced by the records context; keep dialog open for retry
        setDeletingRecord(undefined)
      })
    }
  }

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      {/* Header */}
      <header className="bg-cream px-6 pb-3" style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-ink">Food Diary</h1>
            <p className="mt-0.5 text-sm text-ink-soft">Your everyday meals, connected.</p>
          </div>
          <Link
            to="/food-scan"
            aria-label="Scan a meal"
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-ocean-600 text-white shadow-card"
          >
            <ScanLine size={22} strokeWidth={2.2} aria-hidden="true" />
          </Link>
        </div>

        {/* Date navigation */}
        <div className="mt-3 flex items-center justify-between rounded-2xl bg-white px-3 py-2 shadow-card">
          <button
            type="button"
            onClick={() => setDateOffset((v) => v - 1)}
            aria-label="Previous day"
            className="min-h-10 px-2 text-sm font-bold text-ocean-600"
          >
            &larr;
          </button>
          <span className="text-sm font-extrabold text-ink">{dateLabel}</span>
          <button
            type="button"
            onClick={() => setDateOffset((v) => v + 1)}
            aria-label="Next day"
            className="min-h-10 px-2 text-sm font-bold text-ocean-600"
          >
            &rarr;
          </button>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-5 px-6 pb-36 pt-2">
        {/* Hero */}
        <section aria-label="Smart Food Scan">
          <div className="relative overflow-hidden rounded-card bg-peach-50 p-5">
            <span className="absolute left-3 top-3 h-6 w-6 rounded-tl-xl border-l-[3px] border-t-[3px] border-ocean-600" aria-hidden="true" />
            <span className="absolute right-3 top-3 h-6 w-6 rounded-tr-xl border-r-[3px] border-t-[3px] border-ocean-600" aria-hidden="true" />
            <span className="absolute bottom-3 left-3 h-6 w-6 rounded-bl-xl border-b-[3px] border-l-[3px] border-ocean-600" aria-hidden="true" />
            <span className="absolute bottom-3 right-3 h-6 w-6 rounded-br-xl border-b-[3px] border-r-[3px] border-ocean-600" aria-hidden="true" />
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="text-xl font-extrabold text-ink">What&apos;s on your plate?</h2>
                <p className="mt-1 text-sm leading-snug text-ink-soft">
                  Scan your meal to discover its estimated calories, sugar, carbohydrates and more.
                </p>
              </div>
              <FoodPlateIllustration />
            </div>
            <Link
              to="/food-scan"
              className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ocean-600 text-base font-bold text-white transition-colors hover:bg-ocean-700"
            >
              <ScanLine size={20} strokeWidth={2.4} aria-hidden="true" />
              Scan My Meal
            </Link>
          </div>

        {/* Meals without a recognised slot (partial/AI-classified) */}
        {otherMeals.length > 0 && (
          <section aria-label="Other meals" className="mt-4">
            <h2 className="mb-2 text-lg font-extrabold text-ink">Other meals</h2>
            <p className="mb-2 text-xs font-bold text-ink-soft">
              These meals did not have a recognised meal category — you can edit the meal time or category in the Health Diary.
            </p>
            {otherMeals.map((meal) => (
              <div key={meal.id} className="mb-3 rounded-2xl border-2 border-hairline bg-white p-3.5">
                <div className="flex min-w-0 items-start gap-3">
                  {meal.nutrition && (
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-peach-50 text-lg font-extrabold text-peach-600"
                      aria-hidden="true"
                    >
                      {(() => { const I = foodIconFor(meal.title, meal.category); return <I size={22} strokeWidth={2.2} /> })()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-bold text-ink">{meal.title}</p>
                    <p className="text-xs text-ink-soft">
                      {meal.time} ·{' '}
                      {meal.nutrition
                        ? meal.nutrition.partial
                          ? `${meal.nutrition.kcal ?? '—'} kcal — Partial estimate`
                          : `${meal.nutrition.kcal ?? '—'} kcal est.`
                        : 'nutrition unavailable'}
                    </p>
                    {meal.description && (
                      <p className="mt-0.5 break-words text-xs text-ink-soft">{meal.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={`Actions for ${meal.title}`}
                    onClick={() => setDetailRecord(meal)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-soft hover:bg-ocean-50"
                  >
                    <MoreVertical size={18} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}
        </section>

        {/* Nutrition Today */}
        <section aria-label="Nutrition today">
          <h2 className="mb-2 text-lg font-extrabold text-ink">Nutrition Today</h2>
          {!totals.hasData ? (
            <div className="rounded-card bg-white p-6 text-center shadow-card">
              <span
                className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-peach-50 text-peach-600"
                aria-hidden="true"
              >
                <ScanLine size={30} strokeWidth={1.8} />
              </span>
              <p className="mt-3 text-base font-extrabold text-ink">No nutrition scanned yet</p>
              <p className="mx-auto mt-1 max-w-xs text-sm leading-snug text-ink-soft">
                Scan your first meal to see estimated calories, carbohydrates, sugar and sodium
                here. Meals recorded without nutrition won&apos;t be counted as zero.
              </p>
              <Link
                to="/food-scan"
                className="mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-ocean-600 px-6 text-base font-bold text-white"
              >
                <Camera size={20} strokeWidth={2.2} aria-hidden="true" />
                Scan a Meal
              </Link>
            </div>
          ) : (
            <div className="rounded-card bg-white p-4 shadow-card">
              <div className="flex items-center gap-3">
                <CalorieRing recorded={kcalRounded} target={calorieTarget} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-ink">
                    {calorieTarget
                      ? `${calorieTarget.toLocaleString()} kcal target`
                      : 'No calorie target set'}
                  </p>
                  <p className="text-xs font-bold text-ink-soft">
                    {energyIncomplete ? 'Recorded energy incomplete' : calorieTarget
                      ? `${kcalRounded > calorieTarget ? `${kcalRounded - calorieTarget} kcal above` : `${calorieTarget - kcalRounded} kcal remaining`}`
                      : 'Set targets in Profile'}
                  </p>
                  {energyIncomplete && (
                    <p className="mt-1 text-[11px] font-bold text-ink-soft">
                      Some meals have missing nutrition —
                      totals may be incomplete.
                    </p>
                  )}
                </div>
              </div>
              <div className="mt-4 flex flex-col gap-3">
                <NutrientBar label="Carbohydrates" value={totals.carbs} target={carbsTarget} unit="g" />
                <NutrientBar label="Total sugar" value={totals.sugar} target={sugarTarget} unit="g" />
                <NutrientBar label="Sodium" value={totals.sodium} target={sodiumTarget} unit="mg" />
              </div>
              <button
                type="button"
                onClick={() => setExtraNutrientsOpen((v) => !v)}
                aria-expanded={extraNutrientsOpen}
                className="mt-3 flex min-h-11 w-full items-center justify-center gap-1 rounded-xl bg-ocean-50 text-sm font-bold text-ocean-600"
              >
                {extraNutrientsOpen ? 'Hide' : 'Show'} additional nutrients
                <ChevronRight
                  size={16}
                  strokeWidth={2.4}
                  className={`transition-transform ${extraNutrientsOpen ? 'rotate-90' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {extraNutrientsOpen && (
                <div className="mt-3 flex flex-col gap-3">
                  <NutrientBar label="Protein" value={totals.protein} target={proteinTarget} unit="g" />
                  <NutrientBar label="Fat" value={totals.fat} target={fatTarget} unit="g" />
                  <NutrientBar label="Fibre" value={totals.fibre} target={fibreTarget} unit="g" />
                </div>
              )}
              <p className="mt-3 text-[11px] font-bold text-ink-soft">
                Targets: {profile.targetMode === 'professional' ? 'doctor/dietitian-provided' : profile.targetMode === 'estimated' ? 'calculated estimate' : 'not configured'}. Estimated from food references — not a measurement.
              </p>
            </div>
          )}
        </section>

        {/* Applicable alerts */}
        {alerts.length > 0 && (
          <section aria-label="Nutrition awareness">
            <div className="flex flex-col gap-3">
              {alerts.map((a) => (
                <div key={a.title} className="rounded-card border-l-4 border-amber-400 bg-amber-50 p-3.5">
                  <p className="flex items-center gap-1.5 text-sm font-extrabold text-amber-800">
                    <Sparkles size={15} strokeWidth={2.2} aria-hidden="true" />
                    {a.title}
                  </p>
                  <p className="mt-1 text-sm leading-snug text-amber-900">{a.body}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Today's Meals */}
        <section aria-label="Today's meals">
          <h2 className="mb-2 text-lg font-extrabold text-ink">Today&apos;s Meals</h2>
          {mealSlots.map(({ key, label, time, icon: Icon }, idx) => {
            const meal = slotMeals[idx]
            return (
              <div key={key} className="mb-3">
                <p className="mb-1.5 flex items-center gap-1.5 text-sm font-extrabold text-ink">
                  <Icon size={16} strokeWidth={2.2} className="text-ocean-600" aria-hidden="true" />
                  {label}
                  <span className="font-semibold text-ink-soft">· {time}</span>
                </p>
                {meal ? (
                  <div className="rounded-2xl border-2 border-hairline bg-white p-3.5">
                    <div className="flex min-w-0 items-start gap-3">
                      {meal.nutrition && (
                        <span
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-peach-50 text-peach-600"
                          aria-hidden="true"
                        >
                          {(() => { const I = foodIconFor(meal.title, meal.category); return <I size={22} strokeWidth={2.2} /> })()}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-sm font-bold text-ink">{meal.title}</p>
                        <p className="text-xs text-ink-soft">
                          {meal.time} ·{' '}
                          {meal.nutrition ? `${meal.nutrition.kcal ?? '—'} kcal est.` : 'nutrition unavailable'}
                        </p>
                        {meal.description && (
                          <p className="mt-0.5 break-words text-xs text-ink-soft">{meal.description}</p>
                        )}
                        {meal.nutrition && (
                          <p className="mt-0.5 text-[11px] font-bold text-ink-soft">
                            {meal.nutrition.carbs != null && `Carbs ${meal.nutrition.carbs} g · `}
                            {meal.nutrition.sugar != null && `Sugar ${meal.nutrition.sugar} g · `}
                            {meal.nutrition.sodium != null && `Sodium ${meal.nutrition.sodium} mg`}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label={`Actions for ${meal.title}`}
                        onClick={() => setDetailRecord(meal)}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-soft hover:bg-ocean-50"
                      >
                        <MoreVertical size={18} strokeWidth={2} aria-hidden="true" />
                      </button>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailRecord(meal)}
                        className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-ocean-50 px-3 text-sm font-bold text-ocean-600"
                      >
                        View Details
                      </button>
                      {!meal.nutrition && (
                        <Link
                          to="/food-scan"
                          className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-peach-50 px-3 text-sm font-bold text-peach-600"
                        >
                          <ScanLine size={14} strokeWidth={2.2} aria-hidden="true" />
                          Scan to Analyse
                        </Link>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between rounded-2xl border-2 border-dashed border-hairline bg-white px-4 py-3">
                    <span className="text-sm text-ink-soft">Not recorded</span>
                    <button
                      type="button"
                      onClick={() => setGlobalRecording(true)}
                      className="inline-flex min-h-10 items-center gap-1 text-xs font-bold text-ocean-600"
                    >
                      <Plus size={14} strokeWidth={2.6} aria-hidden="true" />
                      Add Meal
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </section>

        {/* Link to full diary */}
        <Link
          to="/diary"
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ocean-600 bg-white text-base font-bold text-ocean-600"
        >
          <BookOpenText size={18} strokeWidth={2.2} aria-hidden="true" />
          Open Health Diary
        </Link>
      </main>

      {/* Detail bottom sheet */}
      {detailRecord && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-ink/40"
          role="presentation"
          onClick={() => setDetailRecord(undefined)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Meal details"
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up max-h-[85dvh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl bg-white px-6 pb-8 pt-6 shadow-float"
          >
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-hairline" aria-hidden="true" />
            <h2 className="text-xl font-extrabold text-ink">{detailRecord.title}</h2>
            <p className="text-sm text-ink-soft">{dateLabel} · {detailRecord.time}</p>
            <dl className="mt-4 space-y-2 text-sm">
              {detailRecord.value && (
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-soft">Estimated energy</dt>
                  <dd className="font-bold text-ink">{detailRecord.value}</dd>
                </div>
              )}
              {detailRecord.nutrition ? (
                <>
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-soft">Carbohydrates</dt>
                    <dd className="font-bold text-ink">
                      {detailRecord.nutrition.carbs != null ? `${detailRecord.nutrition.carbs} g` : 'Unavailable'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-soft">Sugar</dt>
                    <dd className="font-bold text-ink">
                      {detailRecord.nutrition.sugar != null ? `${detailRecord.nutrition.sugar} g` : 'Unavailable'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-soft">Sodium</dt>
                    <dd className="font-bold text-ink">
                      {detailRecord.nutrition.sodium != null ? `${detailRecord.nutrition.sodium} mg` : 'Unavailable'}
                    </dd>
                  </div>
                </>
              ) : (
                <p className="rounded-xl bg-ocean-50 px-3 py-2 text-xs font-bold text-ink-soft">
                  No nutrition data — scan this meal to analyse it.
                </p>
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-ink-soft">Recording method</dt>
                <dd className="font-bold text-ink">
                  {detailRecord.method === 'voice' ? 'Voice' : detailRecord.method === 'ai' ? 'AI Food Scan' : 'Manual'}
                </dd>
              </div>
              {detailRecord.description && (
                <div>
                  <dt className="text-ink-soft">Description</dt>
                  <dd className="mt-0.5 text-ink">{detailRecord.description}</dd>
                </div>
              )}
            </dl>
            <div className="mt-5 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => {
                  setDetailRecord(undefined)
                  setGlobalRecording(true)
                }}
                className="flex min-h-12 w-full items-center justify-center rounded-2xl border-2 border-ocean-600 text-base font-bold text-ocean-600"
              >
                <Pencil size={18} strokeWidth={2.2} aria-hidden="true" />
                Edit Meal
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeletingRecord(detailRecord)
                  setDetailRecord(undefined)
                }}
                className="min-h-12 w-full rounded-2xl border-2 border-red-400 text-base font-bold text-red-600"
              >
                Delete Meal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {deletingRecord && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-ink/40"
          role="presentation"
          onClick={() => setDeletingRecord(undefined)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Delete meal"
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up w-full max-w-[480px] rounded-t-3xl bg-white px-6 pb-8 pt-6 shadow-float"
          >
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-hairline" aria-hidden="true" />
            <h2 className="text-xl font-extrabold text-ink">Delete {deletingRecord.title}?</h2>
            <p className="mt-2 text-base leading-relaxed text-ink-soft">
              This removes the meal from your diary. Nutrition totals on Home, Insights and this
              page will update. This cannot be undone.
            </p>
            <div className="mt-5 flex flex-col gap-3">
              <button
                type="button"
                onClick={confirmDelete}
                className="min-h-14 w-full rounded-2xl bg-red-600 text-lg font-bold text-white"
              >
                Delete Meal
              </button>
              <button
                type="button"
                onClick={() => setDeletingRecord(undefined)}
                className="min-h-12 text-center text-base font-bold text-ocean-600"
              >
                Keep Meal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global recording sheet */}
      <BottomNav activePath="/food" />
    </div>
  )
}
