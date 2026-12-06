import { useMemo, useState } from 'react'
import {
  Droplet,
  HeartPulse,
  ScanLine,
  Sparkles,
  Utensils,
  TestTube2,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import Logo from '../components/Logo'
import { useOnboarding } from '../state/OnboardingContext'
import { useRecords } from '../state/RecordsContext'
import type { DiaryRecord } from '../state/RecordsContext'

type RangeKey = 'today' | '7d' | '30d' | '3m' | '6m' | '12m' | 'custom'
type Tab = 'health' | 'nutrition' | 'connections'

const rangeLabels: Record<Exclude<RangeKey, 'custom'>, string> = {
  today: 'Today',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '3m': 'Last 3 months',
  '6m': 'Last 6 months',
  '12m': 'Last 12 months',
}

function dateRange(range: RangeKey, customDays: number) {
  const days = range === 'today' ? 1 : range === '30d' ? 30 : range === '3m' ? 90 : range === '6m' ? 180 : range === '12m' ? 365 : range === 'custom' ? customDays : 7
  const end = new Date()
  const start = new Date()
  start.setDate(start.getDate() - (days - 1))
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return { start: fmt(start), end: fmt(end), days }
}

function inRange(record: DiaryRecord, start: string, end: string) {
  const date = record.date.slice(0, 10)
  return date >= start && date <= end
}

/** Explicit SVG viewport avoids responsive-container measurement and global SVG CSS issues. */
function TrendChart({ title, unit, data, color = '#35658F', target }: {
  title: string
  unit: string
  data: { label: string; value: number | null }[]
  color?: string
  target?: number | null
}) {
  const valid = data.filter((d): d is { label: string; value: number } => d.value !== null && Number.isFinite(d.value))
  const safeTarget = target != null && Number.isFinite(target) ? target : null
  const values = valid.map(d => d.value)
  if (safeTarget !== null) values.push(safeTarget)
  const min = values.length ? Math.min(...values) : 0
  const max = values.length ? Math.max(...values) : 1
  const pad = Math.max((max - min) * 0.15, Math.abs(max) * 0.05, 0.5)
  const low = Math.max(0, min - pad)
  const high = Math.max(low + 0.1, max + pad)
  const W = 360, H = 188, left = 46, right = 344, top = 14, bottom = 150
  const x = (i: number) => data.length <= 1 ? (left + right) / 2 : left + (right - left) * i / (data.length - 1)
  const y = (v: number) => bottom - (v - low) / (high - low) * (bottom - top)
  const ticks = Array.from({length: 5}, (_, i) => low + (high-low)*i/4)
  const labelIndices = new Set(Array.from({length: Math.min(5, data.length)}, (_, i) => Math.round(i * (data.length - 1) / Math.max(1, Math.min(5, data.length)-1))))
  // Solid segments for consecutive recorded values; gaps (null days) split the
  // line but are bridged by a DASHED connector between the surrounding real
  // readings — measurements are never interpolated or filled with zeros.
  const segments: string[] = []
  const connectors: string[] = []
  let current: string[] = []
  let lastReal: { i: number; v: number } | null = null
  data.forEach((d,i) => {
    if (d.value === null || !Number.isFinite(d.value)) {
      if (current.length > 1) segments.push(current.join(' '))
      current = []
      return
    }
    // Bridge across the gap just ended: dashed line from the last real
    // reading before the nulls to this one. Chronological x-spacing preserved.
    if (lastReal && current.length === 0) {
      connectors.push(`${x(lastReal.i)},${y(lastReal.v)} ${x(i)},${y(d.value)}`)
    }
    lastReal = { i, v: d.value }
    current.push(`${x(i)},${y(d.value)}`)
  })
  if (current.length > 1) segments.push(current.join(' '))
  const fmt = (v: number) => Number(v.toFixed(1)).toLocaleString('en-GB')
  return (
    <div className="min-w-0 rounded-card bg-white p-4 shadow-card">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-extrabold text-ink">{title}</h3>
        <span className="shrink-0 text-xs font-bold text-ink-soft">{unit}</span>
      </div>
      {valid.length ? <>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H}
          style={{ display: 'block', width: '100%', height: `${H}px`, maxWidth: '100%' }}
          role="img" aria-label={`${title}: ${valid.length} plotted values, latest ${fmt(valid[valid.length-1].value)} ${unit}`}>
          {ticks.map((v,i) => <g key={i}>
            <line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke="#E5E7EB" strokeDasharray="3 3" />
            <text x={left-6} y={y(v)+3} textAnchor="end" fontSize="10" fill="#64748B">{fmt(v)}</text>
          </g>)}
          <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="#94A3B8" />
          <line x1={left} x2={left} y1={top} y2={bottom} stroke="#94A3B8" />
          {safeTarget !== null && <line x1={left} x2={right} y1={y(safeTarget)} y2={y(safeTarget)} stroke="#C2703D" strokeDasharray="6 4" />}
          {segments.map((points,i) => <polyline key={i} points={points} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" />)}
          {connectors.map((points,i) => <polyline key={'c'+i} points={points} fill="none" stroke={color} strokeWidth="1.5" strokeDasharray="5 5" opacity={0.55} />)}
          {data.map((d,i) => d.value !== null && Number.isFinite(d.value) ? <circle key={i} cx={x(i)} cy={y(d.value)} r="4.5" fill={color} stroke="white" strokeWidth="1"><title>{d.label}: {fmt(d.value)} {unit}</title></circle> : null)}
          {data.map((d,i) => labelIndices.has(i) ? <text key={i} x={x(i)} y={bottom+16} textAnchor={i===0 && data.length>1 ? 'start' : i===data.length-1 && data.length>1 ? 'end' : 'middle'} fontSize="10" fill="#64748B">{d.label}</text> : null)}
        </svg>
        <p className="text-xs font-bold text-ink-soft">Latest plotted value: {fmt(valid[valid.length-1].value)} {unit} · {valid[valid.length-1].label}</p>
        <details className="mt-2 text-xs text-ink-soft"><summary className="cursor-pointer font-bold">View plotted values</summary><ul className="mt-2 space-y-1">{valid.map((d,i) => <li key={i}>{d.label}: {fmt(d.value)} {unit}</li>)}</ul></details>
      </> : <div className="flex min-h-36 items-center justify-center text-center" role="status"><p className="text-sm font-bold text-ink-soft">No readings in this period. Select a longer date range to view earlier records.</p></div>}
      {valid.length > 0 && safeTarget !== null && <p className="text-[11px] font-bold text-ink-soft">Dashed line: your target reference</p>}
    </div>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
  unit,
  when,
  sample,
}: {
  icon: LucideIcon
  label: string
  value: string
  unit: string
  when: string
  sample: number
}) {
  return (
    <div className="rounded-card bg-white p-4 shadow-card">
      <span className="mb-1.5 flex h-9 w-9 items-center justify-center rounded-xl bg-ocean-50 text-ocean-600" aria-hidden="true">
        <Icon size={19} strokeWidth={2} />
      </span>
      <p className="text-xs font-semibold text-ink-soft">{label}</p>
      <p className="mt-0.5 text-xl font-extrabold text-ink">
        {value}
        <span className="text-xs font-bold text-ink-soft"> {unit}</span>
      </p>
      <p className="text-[11px] text-ink-soft">
        {when} · {sample} {sample === 1 ? 'reading' : 'readings'}
      </p>
    </div>
  )
}

export default function InsightsPage() {
  const { targets, profile } = useOnboarding()
  const { records, loadError, loading, retry } = useRecords()
  const [range, setRange] = useState<RangeKey>('7d')
  const [customDays, setCustomDays] = useState(14)
  const [tab, setTab] = useState<Tab>('health')
  const [summary, setSummary] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)

  const { start, end, days } = dateRange(range, customDays)

  const rangeRecords = records.filter((r) => inRange(r, start, end)).sort((a,b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`))
  const glucose = rangeRecords.filter((r) => r.category === 'glucose' && r.value)
  const bp = rangeRecords.filter((r) => r.category === 'bloodPressure' && r.value)
  const lipids = rangeRecords.filter((r) => r.category === 'cholesterol' && r.lipidPanel)
  const meals = rangeRecords.filter((r) => r.category === 'meal' && r.nutrition)

  const refFor = (key: string) => targets.find(t=>t.key===key)?.value ?? null
  const carbsTarget = refFor('carbs')
  const sodiumTarget = refFor('sodium')
  const satfatTarget = refFor('satfat')
  const kcalTarget = refFor('calories')

  const avg = (list: number[]) =>
    list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : null

  const glucoseValues = glucose.map((g) => (g.unit === 'mg/dL' ? Number(g.value)/18.0182 : Number(g.value))).filter((v) => Number.isFinite(v))
  const glucoseAvg = avg(glucoseValues)
  const glucoseLatest = glucose[0]
  // Blood pressure: separate systolic/diastolic series — never combined into
  // a single average. Valid readings have both parts numeric.
  const bpPairs = bp
    .map((b) => (b.value ?? '').split('/').map(Number))
    .filter(([s, d]) => Number.isFinite(s) && Number.isFinite(d) && s > 0 && d > 0)
  const bpValues = bpPairs.map(([s]) => s)
  const bpDiaValues = bpPairs.map(([, d]) => d)
  const bpAvg = avg(bpValues)
  const bpDiaAvg = avg(bpDiaValues)
  const bpLatest = bp[0]

  const mealKcals = meals.map((m) => m.nutrition!.kcal).filter((v): v is number => v != null)
  const kcalAvg = avg(mealKcals)
  const carbsValues = meals.map((m) => m.nutrition!.carbs).filter((v): v is number => v != null)
  const carbsAvg = avg(carbsValues)
  const sugarValues = meals.map((m) => m.nutrition!.sugar).filter((v): v is number => v != null)
  const sugarAvg = avg(sugarValues)
  const sodiumValues = meals.map((m) => m.nutrition!.sodium).filter((v): v is number => v != null)
  const sodiumAvg = avg(sodiumValues)

  /* Trend series: daily buckets for short ranges, monthly buckets for the
     3/6/12-month views (lipid panels are infrequent — daily buckets would be
     mostly empty over a year). */
  function buildSeries(
    list: DiaryRecord[],
    extract: (r: DiaryRecord) => number | null,
  ): { label: string; value: number | null }[] {
    if (range === 'today') return [...list].sort((a,b) => a.time.localeCompare(b.time)).map(r => { const v = extract(r); return { label: r.time.slice(0,5), value: v !== null && Number.isFinite(v) ? v : null } })
    const monthly = days > 60
    const buckets: Record<string, number[]> = {}
    const now = new Date(`${end}T00:00:00`)
    if (monthly) {
      const first = new Date(`${start}T00:00:00`)
      first.setDate(1)
      const last = new Date(now)
      last.setDate(1)
      for (const d = new Date(first); d <= last; d.setMonth(d.getMonth() + 1)) {
        buckets[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`] = []
      }
    } else {
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(now)
        d.setDate(d.getDate() - i)
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        buckets[iso] = []
      }
    }
    for (const r of list) {
      const key = monthly ? r.date.slice(0, 7) : r.date.slice(0,10)
      if (buckets[key]) {
        const v = extract(r)
        if (v !== null && Number.isFinite(v)) buckets[key].push(v)
      }
    }
    return Object.entries(buckets).map(([iso, vals]) => ({
      label: monthly
        ? new Date(`${iso}-15T00:00:00`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' })
        : new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
      value: vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null,
    }))
  }

  const glucoseSeries = buildSeries(glucose, (r) => (r.value ? (r.unit === 'mg/dL' ? Number(r.value)/18.0182 : Number(r.value)) : null))
  const bpSeries = buildSeries(bp, (r) => (r.value ? Number(r.value.split('/')[0]) : null))
  const bpDiaSeries = buildSeries(bp, (r) => (r.value ? Number(r.value.split('/')[1]) : null))
  const kcalSeries = buildSeries(meals, (r) => r.nutrition?.kcal ?? null)
  const carbsSeries = buildSeries(meals, (r) => r.nutrition?.carbs ?? null)
  const sugarSeries = buildSeries(meals, (r) => r.nutrition?.sugar ?? null)
  const sodiumSeries = buildSeries(meals, (r) => r.nutrition?.sodium ?? null)
  const satfatSeries = buildSeries(meals, (r) => r.nutrition?.satfat ?? null)
  const fibreSeries = buildSeries(meals, (r) => r.nutrition?.fibre ?? null)

  /* Cholesterol trend series from the lipid-panel JSON. mg/dL conversion is
     applied at save time, so stored values are always mmol/L. */
  const ldlSeries = buildSeries(lipids, (r) => r.lipidPanel?.ldl ?? null)
  const hdlSeries = buildSeries(lipids, (r) => r.lipidPanel?.hdl ?? null)
  const tcSeries = buildSeries(lipids, (r) => r.lipidPanel?.totalCholesterol ?? null)
  const tgSeries = buildSeries(lipids, (r) => r.lipidPanel?.triglycerides ?? null)
  const ldlValues = lipids.map((r) => r.lipidPanel?.ldl).filter((v): v is number => v != null)
  const ldlAvg = avg(ldlValues)
  const lipidLatest = lipids[0]

  /* Connections: before/after glucose pairs around a meal time */
  const connections = useMemo(() => {
    const allGlucose = records.filter((r) => r.category === 'glucose' && r.value)
    const allMeals = records.filter((r) => r.category === 'meal' && r.nutrition)
    const results: {
      meal: DiaryRecord
      before?: DiaryRecord
      after?: DiaryRecord
    }[] = []
    for (const meal of allMeals) {
      const mealMin = (() => {
        const [h, m] = meal.time.split(':').map(Number)
        return h * 60 + m
      })()
      const sameDay = allGlucose.filter((g) => g.date === meal.date)
      const before = sameDay.find((g) => {
        const [h, m] = g.time.split(':').map(Number)
        return h * 60 + m <= mealMin && (mealMin - (h * 60 + m)) <= 120
      })
      const after = sameDay.find((g) => {
        const [h, m] = g.time.split(':').map(Number)
        return h * 60 + m > mealMin && (h * 60 + m - mealMin) <= 180
      })
      if (before || after) results.push({ meal, before, after })
    }
    return results
  }, [records])

  async function generateSummary() {
    setGenerating(true)
    // Statistics are computed deterministically from confirmed records and
    // sent to the AI only for phrasing. No fabricated trends; AI text never
    // overrides clinical rules.
    const findings: string[] = []
    const glucoseElevated = glucoseValues.filter((g) => (g ?? 0) >= (profile.conditions.includes('diabetes') ? 10 : 7)).length
    if (glucoseAvg !== null) {
      findings.push(`Average blood glucose ${glucoseAvg} mmol/L across ${glucoseValues.length} readings${glucoseElevated > 0 ? `, ${glucoseElevated} above the usual reference` : ''}`)
    }
    if (bpAvg !== null) {
      findings.push(`Average blood pressure ${bpAvg}/${bpDiaAvg} mmHg across ${bpPairs.length} readings`)
    }
    if (kcalAvg !== null) findings.push(`Meals averaged ${kcalAvg} kcal across ${meals.length} recorded meals`)
    if (ldlAvg !== null) {
      const target = profile.professionalLdlTarget ? Number(profile.professionalLdlTarget) : null
      findings.push(`Average LDL cholesterol ${ldlAvg} mmol/L across ${ldlValues.length} lipid panels${target ? ` — professional-set target ${target} mmol/L` : ' (general reference: below 2.6 mmol/L optimal)'}`)
    }
    const tcLatest = lipids[0]?.lipidPanel?.totalCholesterol
    if (tcLatest != null) findings.push(`Most recent total cholesterol ${tcLatest} mmol/L`)
    if (findings.length === 0) {
      setSummary('Not enough data yet for this period. Scan your meals or record health measurements to unlock your summary.')
      setGenerating(false)
      return
    }
    try {
      const { supabase, isDemoMode } = await import('../lib/supabase')
      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData.session?.access_token
      if (!token) throw new Error('Please sign in again.')
      // Demo mode (no backend configured): skip the AI call and use the
      // deterministic findings computed above as the summary.
      if (isDemoMode() || import.meta.env.VITE_SUPABASE_URL === undefined) throw new Error('demo: use findings')
      const res = await fetch(
        (import.meta.env.VITE_SUPABASE_URL as string) + '/functions/v1/generate-health-summary',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({
            period: rangeLabels[range as keyof typeof rangeLabels] ?? 'the selected period',
            stats: {
              glucose: { average: glucoseAvg, readings: glucoseValues.length, elevatedCount: glucoseElevated },
              bloodPressure: { averageSystolic: bpAvg, averageDiastolic: bpDiaAvg, readings: bpPairs.length },
              cholesterol: ldlValues.length
                ? {
                    averageLdl: ldlAvg,
                    panels: lipids.length,
                    latestTotalCholesterol: lipids[0]?.lipidPanel?.totalCholesterol ?? null,
                    professionalLdlTarget: profile.professionalLdlTarget ? Number(profile.professionalLdlTarget) : null,
                  }
                : null,
              nutrition: { avgKcal: kcalAvg, mealsRecorded: meals.length, avgSatfat: satfatSeries.reduce((a, b) => (b.value != null ? a + b.value : a), 0) / Math.max(1, satfatSeries.filter(b => b.value != null).length) || null },
            },
            findings,
          }),
        },
      )
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Summary generation failed.')
      // AI text narrates the computed findings; the deterministic stats shown
      // elsewhere on this page remain the authoritative record.
      setSummary(data.summary)
    } catch (e) {
      // Fallback: show the deterministic finding list — the user never loses
      // the computed statistics just because AI phrasing failed.
      setSummary(
        'For ' + (rangeLabels[range as keyof typeof rangeLabels] ?? 'the selected period') + ': ' + findings.join('; ') + '. These are descriptive statistics from your confirmed records - they do not diagnose conditions or explain causes.',
      )
      if (e instanceof Error && !/sign in/i.test(e.message)) console.error('[insights] summary:', e.message)
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <header className="bg-cream px-6 pb-3" style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}>
        <div className="flex items-center justify-center">
          <Logo size="sm" showWordmark={true} />
        </div>
        <div className="mt-3">
          <h1 className="text-2xl font-extrabold text-ink">Health Insights</h1>
          <p className="mt-1 text-sm text-ink-soft">Understanding your records over time.</p>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-5 px-6 pb-36 pt-2">
        {loading || loadError ? <div role={loadError ? "alert" : "status"} className="rounded-card bg-white p-4">{loadError ?? "Loading saved readings…"} {loadError && <button className="underline" onClick={retry}>Retry</button>}</div> : <>
        {/* Range selector */}
        <section aria-label="Date range">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
            {(['today', '7d', '30d', '3m', '6m', '12m', 'custom'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                aria-pressed={range === r}
                className={`min-h-10 shrink-0 whitespace-nowrap rounded-full border-2 px-3.5 text-xs font-bold transition-colors ${
                  range === r ? 'border-ocean-600 bg-ocean-600 text-white' : 'border-hairline bg-white text-ink'
                }`}
              >
                {r === 'custom' ? 'Custom' : rangeLabels[r]}
              </button>
            ))}
          </div>
          {range === 'custom' && (
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-white p-3 shadow-card">
              <span className="text-sm font-bold text-ink">Days:</span>
              <input
                type="range"
                min={2}
                max={60}
                value={customDays}
                onChange={(e) => setCustomDays(Number(e.target.value))}
                className="flex-1 accent-ocean-600"
                aria-label="Custom range length in days"
              />
              <span className="w-16 text-sm font-extrabold text-ink">{customDays} d</span>
            </div>
          )}
        </section>

        {/* Overview */}
        <section aria-label="Records overview" className="rounded-card bg-ocean-50 p-4">
          <p className="text-sm font-extrabold text-ink">{range === 'custom' ? `Last ${customDays} days` : rangeLabels[range]}</p>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-white/70 py-2.5">
              <p className="text-xl font-extrabold text-ink">{glucose.length + bp.length}</p>
              <p className="text-[11px] font-bold text-ink-soft">measurements</p>
            </div>
            <div className="rounded-xl bg-white/70 py-2.5">
              <p className="text-xl font-extrabold text-ink">{meals.length}</p>
              <p className="text-[11px] font-bold text-ink-soft">meals scanned</p>
            </div>
            <div className="rounded-xl bg-white/70 py-2.5">
              <p className="text-xl font-extrabold text-ink">{rangeRecords.length}</p>
              <p className="text-[11px] font-bold text-ink-soft">total records</p>
            </div>
          </div>
        </section>

        {/* Tabs */}
        <div className="flex rounded-2xl bg-hairline/60 p-1" role="tablist" aria-label="Insight sections">
          {(
            [
              ['health', 'Health'],
              ['nutrition', 'Nutrition'],
              ['connections', 'Connections'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`min-h-12 flex-1 rounded-xl text-sm font-bold transition-colors ${
                tab === id ? 'bg-white text-ocean-600 shadow-card' : 'text-ink-soft'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'health' && (
          <section aria-label="Health insights" className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <StatCard
                icon={Droplet}
                label="Latest glucose"
                value={glucoseLatest?.value ? String(glucoseLatest.unit === 'mg/dL' ? Math.round(Number(glucoseLatest.value)/18.0182*10)/10 : glucoseLatest.value) : 'No data'}
                unit="mmol/L"
                when={glucoseLatest ? `${glucoseLatest.date} · ${glucoseLatest.time}` : '—'}
                sample={glucoseValues.length}
              />
              <StatCard
                icon={HeartPulse}
                label="Latest blood pressure"
                value={bpLatest?.value && bpLatest.value.includes('/') ? bpLatest.value : 'No blood pressure recorded'}
                unit="mmHg"
                when={bpLatest ? `${bpLatest.date} · ${bpLatest.time}` : '—'}
                sample={bpPairs.length}
              />
              <StatCard icon={Droplet} label="Average glucose" value={glucoseAvg !== null ? String(glucoseAvg) : '—'} unit="mmol/L" when="range average" sample={glucoseValues.length} />
              <StatCard icon={HeartPulse} label="Average blood pressure" value={bpAvg !== null && bpDiaAvg !== null ? `${bpAvg}/${bpDiaAvg}` : 'No blood pressure recorded'} unit="mmHg" when="range average" sample={bpPairs.length} />
            </div>
            {glucose.length > 0 || bp.length > 0 ? (
              <>
                <TrendChart title="Blood glucose trend" unit="mmol/L" data={glucoseSeries} />
                <TrendChart title="Blood pressure — systolic" unit="mmHg" data={bpSeries} color="#4a7ba6" />
                <TrendChart title="Blood pressure — diastolic" unit="mmHg" data={bpDiaSeries} color="#8a6fb8" />
              </>
            ) : (
              <div className="rounded-card bg-white p-6 text-center shadow-card">
                <p className="text-base font-extrabold text-ink">No glucose or blood pressure records in this period</p>
                <p className="mx-auto mt-1 max-w-xs text-sm leading-snug text-ink-soft">
                  Select a longer date range to view older readings, or record a new measurement from the Dashboard.
                </p>
              </div>
            )}
            {lipids.length > 0 && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <StatCard icon={TestTube2} label="Latest LDL" value={lipidLatest?.lipidPanel?.ldl != null ? String(lipidLatest.lipidPanel.ldl) : 'Not recorded'} unit="mmol/L" when={lipidLatest ? lipidLatest.date : '—'} sample={ldlValues.length} />
                  <StatCard icon={TestTube2} label="Latest total cholesterol" value={lipidLatest?.lipidPanel?.totalCholesterol != null ? String(lipidLatest.lipidPanel.totalCholesterol) : 'Not recorded'} unit="mmol/L" when={lipidLatest ? lipidLatest.date : '—'} sample={lipids.length} />
                </div>
                <TrendChart title="LDL cholesterol trend" unit="mmol/L" data={ldlSeries} color="#c2703d" target={profile.professionalLdlTarget ? Number(profile.professionalLdlTarget) : null} />
                <TrendChart title="HDL cholesterol trend" unit="mmol/L" data={hdlSeries} color="#4a7ba6" />
                <TrendChart title="Total cholesterol trend" unit="mmol/L" data={tcSeries} />
                <TrendChart title="Triglycerides trend" unit="mmol/L" data={tgSeries} color="#8a6fb8" />
                <p className="text-xs font-bold text-ink-soft">
                  Cholesterol reference ranges are general adult references (MOH CPG) — not a
                  diagnosis. Individual treatment targets depend on cardiovascular risk: discuss
                  results with your healthcare professional. Lipid results reflect blood tests,
                  not meals.
                </p>
              </>
            )}
            <p className="text-xs font-bold text-ink-soft">
              Missing days are left blank. Longer ranges show averages per day or month; Today shows individual readings. Trends describe your records only.
            </p>
          </section>
        )}

        {tab === 'nutrition' && (
          <section aria-label="Nutrition insights" className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <StatCard icon={Utensils} label="Avg calories / meal" value={kcalAvg !== null ? String(kcalAvg) : '—'} unit="kcal" when="range average" sample={mealKcals.length} />
              <StatCard icon={Droplet} label="Avg carbohydrates" value={carbsAvg !== null ? String(carbsAvg) : '—'} unit="g" when="per meal" sample={carbsValues.length} />
              <StatCard icon={Sparkles} label="Avg total sugar" value={sugarAvg !== null ? String(sugarAvg) : '—'} unit="g" when="per meal" sample={sugarValues.length} />
              <StatCard icon={ScanLine} label="Avg sodium" value={sodiumAvg !== null ? String(sodiumAvg) : '—'} unit="mg" when="per meal" sample={sodiumValues.length} />
            </div>
            <TrendChart title="Calories per meal" unit="kcal" data={kcalSeries} target={kcalTarget ? Math.round(kcalTarget / 3) : null} />
            <TrendChart title="Carbohydrates per meal" unit="g" data={carbsSeries} target={carbsTarget ? Math.round(carbsTarget / 3) : null} />
            <TrendChart title="Total sugar per meal" unit="g" data={sugarSeries} />
            <TrendChart title="Sodium per meal" unit="mg" data={sodiumSeries} color="#4a7ba6" target={sodiumTarget ? Math.round(sodiumTarget / 3) : null} />
            <TrendChart title="Saturated fat per meal" unit="g" data={satfatSeries} color="#c2703d" target={satfatTarget ? Math.round(satfatTarget / 3) : null} />
            <TrendChart title="Dietary fibre per meal" unit="g" data={fibreSeries} color="#4f8a54" />
            <p className="text-xs font-bold text-ink-soft">
              Reference lines use your confirmed targets (divided per meal for comparison). Free-sugar
              guidance is not applied to estimated total sugar.
            </p>
          </section>
        )}

        {tab === 'connections' && (
          <section aria-label="Connections" className="flex flex-col gap-3">
            {connections.length === 0 ? (
              <div className="rounded-card bg-white p-6 text-center shadow-card">
                <p className="text-base font-extrabold text-ink">No linked records yet</p>
                <p className="mx-auto mt-1 max-w-xs text-sm leading-snug text-ink-soft">
                  Record a before-meal and after-meal glucose reading around a scanned meal to see
                  them connected here.
                </p>
              </div>
            ) : (
              connections.map(({ meal, before, after }) => (
                <div key={meal.id} className="rounded-card bg-white p-4 shadow-card">
                  <p className="flex items-center gap-1.5 text-sm font-extrabold text-ink">
                    <Utensils size={16} strokeWidth={2.2} className="text-peach-600" aria-hidden="true" />
                    {meal.title}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    {meal.time} · {meal.nutrition!.kcal == null ? 'Energy unavailable' : `est. ${meal.nutrition!.kcal} kcal`}
                    {meal.nutrition!.carbs != null && ` · ${meal.nutrition!.carbs} g carbs`}
                  </p>
                  <div className="mt-2 flex flex-col gap-1.5 text-sm">
                    <p className="flex items-center gap-1.5 font-bold text-ink">
                      <Droplet size={15} strokeWidth={2.2} className="text-ocean-600" aria-hidden="true" />
                      Before: {before ? `${before.value} mmol/L at ${before.time}` : 'No before-meal reading'}
                    </p>
                    <p className="flex items-center gap-1.5 font-bold text-ink">
                      <Droplet size={15} strokeWidth={2.2} className="text-ocean-600" aria-hidden="true" />
                      After: {after ? `${after.value} mmol/L at ${after.time}` : 'No after-meal reading'}
                    </p>
                  </div>
                </div>
              ))
            )}
            <div className="rounded-card bg-ocean-50 p-4">
              <p className="text-sm font-extrabold text-ink">Observations &amp; limitations</p>
              <ul className="mt-1.5 list-inside list-disc space-y-1 text-xs leading-snug text-ink">
                <li>Records are grouped only by recording time — no cause is assumed.</li>
                <li>Sodium and blood pressure observations require sufficient recorded data.</li>
                <li>
                  {sodiumAvg !== null && bpAvg !== null
                    ? `This period: avg meal sodium ${sodiumAvg} mg, avg systolic ${bpAvg} mmHg (n=${sodiumValues.length} meals, ${bpValues.length} readings).`
                    : 'Add more meal scans and blood pressure readings for sodium/BP observations.'}
                </li>
                <li>A food photo cannot measure your blood glucose.</li>
              </ul>
            </div>
          </section>
        )}

        {/* Smart Health Summary */}
        <section aria-label="Smart health summary">
          <div className="rounded-card bg-ocean-50 p-5">
            <p className="flex items-center gap-2 text-lg font-extrabold text-ink">
              <Sparkles size={20} strokeWidth={2} className="text-ocean-600" aria-hidden="true" />
              Smart Health Summary
            </p>
            <p className="mt-2 min-h-16 text-sm leading-relaxed text-ink">
              {generating
                ? 'Calculating from your confirmed records…'
                : (summary ??
                  'Generate a summary calculated from your confirmed records for this period.')}
            </p>
            <p className="mt-2 text-xs font-bold text-ink-soft">
              Statistics are computed from your records; AI text only phrases these computed findings
              model is connected. Never a diagnosis.
            </p>
            <button
              type="button"
              onClick={generateSummary}
              disabled={generating}
              className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ocean-600 text-base font-bold text-white transition-colors hover:bg-ocean-700 disabled:opacity-60"
            >
              <Sparkles size={20} strokeWidth={2.2} aria-hidden="true" />
              {generating ? 'Generating…' : 'Generate AI Summary'}
            </button>
            <Link
              to="/reports"
              className="mt-3 flex min-h-12 w-full items-center justify-center rounded-2xl border-2 border-ocean-600 text-base font-bold text-ocean-600"
            >
              View Health Report
            </Link>
          </div>
        </section>
        </>}
      </main>
    </div>
  )
}
