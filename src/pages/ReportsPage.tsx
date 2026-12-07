import { useMemo, useState } from 'react'
import {
  ChevronLeft,
  ClipboardList,
  Download,
  Droplet,
  FileDown,
  HeartPulse,
  Moon,
  Pill,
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
import { jsPDF } from 'jspdf'

type RangeKey = '7d' | '30d' | 'custom'
type SectionKey = 'glucose' | 'bloodPressure' | 'cholesterol' | 'food' | 'medication' | 'lifestyle' | 'routine'

const sectionsMeta: { key: SectionKey; label: string; desc: string; icon: LucideIcon }[] = [
  { key: 'glucose', label: 'Blood glucose', desc: 'Readings, averages and times', icon: Droplet },
  { key: 'bloodPressure', label: 'Blood pressure', desc: 'Systolic/diastolic readings', icon: HeartPulse },
  { key: 'cholesterol', label: 'Cholesterol / lipid panel', desc: 'LDL, HDL, total cholesterol, triglycerides', icon: TestTube2 },
  { key: 'food', label: 'Food and nutrition', desc: 'Meals with estimated nutrition', icon: Utensils },
  { key: 'medication', label: 'Medication records', desc: 'Scheduled doses and intake', icon: Pill },
  { key: 'lifestyle', label: 'Lifestyle and symptoms', desc: 'Sleep, exercise and symptoms', icon: Moon },
  { key: 'routine', label: 'Daily routine', desc: 'Completed scheduled activities', icon: ClipboardList },
]

function dateRangeFor(range: RangeKey, customDays: number) {
  const days = range === '30d' ? 30 : range === 'custom' ? customDays : 7
  const end = new Date()
  const start = new Date()
  start.setDate(start.getDate() - (days - 1))
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return { start: fmt(start), end: fmt(end), days }
}

function avg(list: number[]) {
  return list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : null
}

/** Display an ISO date (YYYY-MM-DD) as e.g. "6 Dec 2026". */
function formatDate(iso: string) {
  const d = new Date(`${iso}T00:00:00`)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Display a 24h "HH:MM" time as e.g. "07:30 pm". */
function formatTime(hhmm: string) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? '')
  if (!m) return hhmm || '—'
  const h = Number(m[1])
  const suffix = h < 12 ? 'am' : 'pm'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${m[2]} ${suffix}`
}

/** Clean helper text: trim, strip empty parentheses/brackets and dangling separators. */
function cleanText(s: string | undefined | null): string {
  if (!s) return ''
  let out = String(s).trim()
  out = out.replace(/\s*\(\s*\)|\s*\[\s*\]|\s*\{\s*\}/g, '')
  out = out.replace(/\s+([·|/,-])\s*(?=[·|/,-]|$)/g, '')
  out = out.replace(/[·|,-]\s*$/, '').trim()
  return out
}

/** Human-readable placeholder for values that were never captured. */
const NOT_RECORDED = 'Not recorded'

/** Remove duplicate records (same category, date, time, title and value). */
function dedupeRecords(recs: DiaryRecord[]): DiaryRecord[] {
  const seen = new Set<string>()
  return recs.filter((r) => {
    const key = `${r.category}|${r.date}|${r.time}|${r.title}|${r.value ?? ''}|${r.description ?? ''}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** Blood-glucose context label: fasting / before meal / after meal when recorded. */
function glucoseContextLabel(context: string | undefined): string {
  const c = (context ?? '').toLowerCase()
  if (!c || c === 'reading' || c === 'general') return ''
  return c
}

// ---------------------------------------------------------------------------
// PDF layout constants (A4 portrait, points)
// ---------------------------------------------------------------------------
const PDF_PAGE = { width: 595.28, height: 841.89 } as const
const PDF_MARGIN = 48
const PDF_BRAND = { ocean: [53, 101, 143] as [number, number, number], peach: [242, 197, 172] as [number, number, number], cream: [255, 249, 244] as [number, number, number], ink: [38, 56, 74] as [number, number, number], soft: [110, 128, 148] as [number, number, number] }
const PDF_HEADER_HEIGHT = 64
const PDF_FOOTER_HEIGHT = 36
const PDF_BODY_SIZE = 10
const PDF_BODY_LEAD = 14
const PDF_SMALL_SIZE = 9
const PDF_SECTION_GAP = 18
const PDF_ROW_PAD = 5

interface PdfCursor {
  doc: jsPDF
  y: number
}

function pdfContentTop(): number {
  return PDF_MARGIN + PDF_HEADER_HEIGHT + 8
}

function pdfContentBottom(doc: jsPDF): number {
  return doc.internal.pageSize.getHeight() - PDF_MARGIN - PDF_FOOTER_HEIGHT
}

function pdfEnsureSpace(cur: PdfCursor, needed: number, opts: { keepWithNext?: number } = {}) {
  // keepWithNext: extra block height (e.g. a table header) that must fit together
  const required = needed + (opts.keepWithNext ?? 0)
  if (cur.y + required > pdfContentBottom(cur.doc)) {
    cur.doc.addPage()
    drawPageChrome(cur.doc)
    cur.y = pdfContentTop()
  }
}

function drawPageChrome(doc: jsPDF) {
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  // Cream band behind the header
  doc.setFillColor(...PDF_BRAND.cream)
  doc.rect(0, 0, pageWidth, PDF_HEADER_HEIGHT, 'F')
  // Ocean bottom border of the header band
  doc.setFillColor(...PDF_BRAND.ocean)
  doc.rect(0, PDF_HEADER_HEIGHT, pageWidth, 2, 'F')
  drawLogoMark(doc, PDF_MARGIN, 14, 36)
  doc.setTextColor(...PDF_BRAND.ocean)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text('sihatkah', PDF_MARGIN + 42, 30)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...PDF_BRAND.soft)
  doc.text('Health Report', PDF_MARGIN + 42, 42)
  doc.setTextColor(...PDF_BRAND.soft)
  doc.setFontSize(8.5)
  doc.text('Sihatkah health record summary', pageWidth - PDF_MARGIN, 30, { align: 'right' })
  // Footer rule and attribution. The "Page X of Y" label is NOT written here:
  // the total page count is unknown while content is still flowing, and a
  // stale label would overlap the correct one drawn by the final pass.
  doc.setDrawColor(...PDF_BRAND.peach)
  doc.setLineWidth(0.8)
  doc.line(PDF_MARGIN, pageHeight - PDF_MARGIN - 14, pageWidth - PDF_MARGIN, pageHeight - PDF_MARGIN - 14)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(...PDF_BRAND.soft)
  doc.text('Generated by Sihatkah · Not a medical document', pageWidth - PDF_MARGIN, pageHeight - PDF_MARGIN - 4, { align: 'right' })
}

/** Vector-drawn Sihatkah logo mark: ocean rounded square, peach heart, cream pulse. */
function drawLogoMark(doc: jsPDF, x: number, y: number, size: number) {
  doc.setFillColor(...PDF_BRAND.ocean)
  doc.roundedRect(x, y, size, size, size * 0.22, size * 0.22, 'F')
  // Heart: two circles + rotated square, matching the app mark
  const cx = x + size / 2
  const cy = y + size * 0.56
  const r = size * 0.155
  doc.setFillColor(...PDF_BRAND.peach)
  doc.circle(cx - r * 0.72, cy - r * 0.55, r, 'F')
  doc.circle(cx + r * 0.72, cy - r * 0.55, r, 'F')
  doc.saveGraphicsState?.()
  doc.setFillColor(...PDF_BRAND.peach)
  const s = r * 1.52
  doc.triangle(cx - s, cy - s * 0.12, cx + s, cy - s * 0.12, cx, cy + s * 0.82, 'F')
  doc.restoreGraphicsState?.()
  // Pulse line
  doc.setDrawColor(...PDF_BRAND.cream)
  doc.setLineWidth(size * 0.05)
  doc.setLineCap('round')
  doc.setLineJoin('round')
  const py = y + size * 0.52
  const pulse: [number, number][] = [
    [x + size * 0.16, py],
    [x + size * 0.36, py],
    [x + size * 0.46, py - size * 0.13],
    [x + size * 0.58, py + size * 0.22],
    [x + size * 0.66, py - size * 0.06],
    [x + size * 0.72, py],
    [x + size * 0.86, py],
  ]
  doc.lines(pulse.slice(1).map(([px, pyy], i) => [px - pulse[i][0], pyy - pulse[i][1]]), x + size * 0.16, py)
}

function pdfWrappedLines(doc: jsPDF, text: string, width: number, size = PDF_BODY_SIZE): string[] {
  doc.setFontSize(size)
  return doc.splitTextToSize(text, width) as string[]
}

/** Draw a wrapped paragraph; advances the cursor. Returns lines drawn. */
function pdfParagraph(cur: PdfCursor, text: string, width: number, size = PDF_BODY_SIZE): number {
  const lines = pdfWrappedLines(cur.doc, text, width, size)
  cur.doc.setFontSize(size)
  for (const line of lines) {
    pdfEnsureSpace(cur, PDF_BODY_LEAD)
    cur.doc.text(line, PDF_MARGIN, cur.y)
    cur.y += PDF_BODY_LEAD
  }
  return lines.length
}

interface TableSpec {
  headers: string[]
  colWidths: number[]
  rows: string[][]
}

/** Draw a section heading; never leaves the heading alone at the page bottom. */
function pdfSectionHeading(cur: PdfCursor, title: string) {
  pdfEnsureSpace(cur, 26, { keepWithNext: 34 })
  cur.doc.setFont('helvetica', 'bold')
  cur.doc.setFontSize(12)
  cur.doc.setTextColor(...PDF_BRAND.ocean)
  cur.doc.text(title, PDF_MARGIN, cur.y + 10)
  cur.doc.setDrawColor(...PDF_BRAND.peach)
  cur.doc.setLineWidth(1.2)
  cur.doc.line(PDF_MARGIN, cur.y + 16, PDF_MARGIN + 64, cur.y + 16)
  cur.y += 24
}

/**
 * Draw a data table with automatic pagination and repeated headers.
 * Rows wrap inside their cells; a row that cannot fit on the remaining page
 * starts on a new page. Returns nothing; advances the cursor.
 */
function pdfTable(cur: PdfCursor, rawSpec: TableSpec) {
  const { doc } = cur
  const contentWidth = doc.internal.pageSize.getWidth() - PDF_MARGIN * 2
  const rowTextSize = PDF_SMALL_SIZE
  doc.setFontSize(rowTextSize)
  // Scale declared column widths so the table spans exactly the content
  // area — a spec totalling more than the available width would push the
  // right-hand columns past the page margin (crumbled/overlapping text).
  const declared = rawSpec.colWidths.reduce((a, b) => a + b, 0)
  const spec: TableSpec = {
    headers: rawSpec.headers,
    colWidths: rawSpec.colWidths.map((w) => (w / declared) * contentWidth),
    rows: rawSpec.rows,
  }
  const headerH = 18
  // The header band occupies [cur.y, cur.y + headerH]; headers drawn inside
  // it, and the cursor ends just below the band, ready for the first row.
  const drawHeader = () => {
    doc.setFillColor(...PDF_BRAND.ocean)
    doc.rect(PDF_MARGIN, cur.y, contentWidth, headerH, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(rowTextSize)
    let x = PDF_MARGIN + 5
    spec.headers.forEach((h, i) => {
      doc.text(h, x, cur.y + 12.5)
      x += spec.colWidths[i]
    })
    cur.y += headerH
  }
  const ensureTableStart = () => {
    pdfEnsureSpace(cur, headerH + 24)
    drawHeader()
    doc.setTextColor(...PDF_BRAND.ink)
  }
  ensureTableStart()

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(rowTextSize)
  spec.rows.forEach((row, rowIndex) => {
    // Pre-wrap every cell to measure this row's height
    const cellLines = row.map((cell, i) => pdfWrappedLines(doc, cleanText(cell) || NOT_RECORDED, spec.colWidths[i] - 10, rowTextSize))
    const maxLines = Math.max(1, ...cellLines.map((l) => l.length))
    const rowH = maxLines * (rowTextSize + 3.5) + PDF_ROW_PAD * 2
    const pageBottom = pdfContentBottom(doc)
    const firstPageCapacity = pageBottom - cur.y

    if (rowH <= firstPageCapacity) {
      // Fits on the current page
      drawRowBody(cellLines, rowH, rowIndex)
    } else if (rowH <= pageBottom - pdfContentTop() - headerH) {
      // Does not fit here, but fits whole on a fresh page: break and draw there
      doc.addPage()
      drawPageChrome(doc)
      cur.y = pdfContentTop()
      drawHeader()
      doc.setTextColor(...PDF_BRAND.ink)
      drawRowBody(cellLines, rowH, rowIndex)
    } else {
      // Taller than a full page: split the row across pages, page by page.
      // Lines are chunked so no line ever lands below the bottom margin.
      let lineIndex = 0
      let firstChunk = true
      while (lineIndex < maxLines) {
        if (!firstChunk) {
          doc.addPage()
          drawPageChrome(doc)
          cur.y = pdfContentTop()
          drawHeader()
          doc.setTextColor(...PDF_BRAND.ink)
        }
        firstChunk = false
        const capacity = Math.max(1, Math.floor((pdfContentBottom(doc) - cur.y - PDF_ROW_PAD * 2) / (rowTextSize + 3.5)))
        const chunkEnd = Math.min(maxLines, lineIndex + capacity)
        let x = PDF_MARGIN + 5
        doc.setTextColor(...PDF_BRAND.ink)
        cellLines.forEach((lines, i) => {
          lines.slice(lineIndex, chunkEnd).forEach((line, li) => {
            doc.text(line, x, cur.y + PDF_ROW_PAD + li * (rowTextSize + 3.5))
          })
          x += spec.colWidths[i]
        })
        cur.y += (chunkEnd - lineIndex) * (rowTextSize + 3.5) + PDF_ROW_PAD * 2
        lineIndex = chunkEnd
      }
    }
    // light grid line under the row just drawn (below its baseline block,
    // never across glyph boxes)
    doc.setDrawColor(232, 236, 241)
    doc.setLineWidth(0.4)
    doc.line(PDF_MARGIN, cur.y - PDF_ROW_PAD + 1, doc.internal.pageSize.getWidth() - PDF_MARGIN, cur.y - PDF_ROW_PAD + 1)
  })
  cur.y += 6

  /** Draw a complete row (background, cells, text) at the current cursor.
   *  The background is painted BEFORE the text so it can never cover glyphs;
   *  it spans exactly from the row's top (cursor baseline minus ascent) to its
   *  bottom, aligned with the row's line boxes. */
  function drawRowBody(cellLines: string[][], rowH: number, rowIndex: number) {
    if (rowIndex % 2 === 1) {
      doc.setFillColor(...PDF_BRAND.cream)
      doc.rect(PDF_MARGIN, cur.y - rowTextSize, contentWidth, rowH, 'F')
    }
    let x = PDF_MARGIN + 5
    doc.setTextColor(...PDF_BRAND.ink)
    cellLines.forEach((lines, i) => {
      lines.forEach((line, li) => {
        doc.text(line, x, cur.y + PDF_ROW_PAD + li * (rowTextSize + 3.5))
      })
      x += spec.colWidths[i]
    })
    cur.y += rowH
  }
}

/** Key/value summary chips row (e.g. averages). */
function pdfSummaryRow(cur: PdfCursor, items: { label: string; value: string }[]) {
  const width = cur.doc.internal.pageSize.getWidth() - PDF_MARGIN * 2
  const chipH = 30
  const gap = 8
  let x = PDF_MARGIN
  pdfEnsureSpace(cur, chipH + 4)
  items.forEach(({ label, value }) => {
    const w = Math.min(150, Math.max(96, cur.doc.getTextWidth(value) + 58))
    if (x + w > PDF_MARGIN + width) {
      x = PDF_MARGIN
      cur.y += chipH + gap
      pdfEnsureSpace(cur, chipH + 4)
    }
    cur.doc.setFillColor(...PDF_BRAND.cream)
    cur.doc.roundedRect(x, cur.y, w, chipH, 6, 6, 'F')
    cur.doc.setFont('helvetica', 'normal')
    cur.doc.setFontSize(7.5)
    cur.doc.setTextColor(...PDF_BRAND.soft)
    cur.doc.text(label.toUpperCase(), x + 8, cur.y + 11)
    cur.doc.setFont('helvetica', 'bold')
    cur.doc.setFontSize(9.5)
    cur.doc.setTextColor(...PDF_BRAND.ink)
    cur.doc.text(value, x + 8, cur.y + 23)
    x += w + gap
  })
  cur.y += chipH + 10
}

function pdfNote(cur: PdfCursor, text: string) {
  pdfEnsureSpace(cur, 24)
  const width = cur.doc.internal.pageSize.getWidth() - PDF_MARGIN * 2
  cur.doc.setFont('helvetica', 'italic')
  cur.doc.setFontSize(8.5)
  cur.doc.setTextColor(...PDF_BRAND.soft)
  pdfParagraph(cur, text, width, 8.5)
  cur.doc.setFont('helvetica', 'normal')
  cur.y += 6
}

export default function ReportsPage() {
  const { profile } = useOnboarding()
  const { records } = useRecords()
  const [range, setRange] = useState<RangeKey>('7d')
  const [customDays, setCustomDays] = useState(14)
  const [selected, setSelected] = useState<SectionKey[]>([
    'glucose',
    'bloodPressure',
    'cholesterol',
    'food',
    'medication',
    'lifestyle',
    'routine',
  ])
  const [consent, setConsent] = useState(false)
  const [shareConsent, setShareConsent] = useState(false)
  const [preview, setPreview] = useState<string[] | null>(null)

  const { start, end } = useMemo(() => dateRangeFor(range, customDays), [range, customDays])
  const userName = profile.preferredName || 'friend'

  const inRange = records.filter((r) => r.date >= start && r.date <= end)

  function sectionRecords(key: SectionKey): DiaryRecord[] {
    switch (key) {
      case 'glucose':
        return inRange.filter((r) => r.category === 'glucose' && r.value)
      case 'bloodPressure':
        return inRange.filter((r) => r.category === 'bloodPressure' && r.value)
      case 'cholesterol':
        return inRange.filter((r) => r.category === 'cholesterol' && r.lipidPanel)
      case 'food':
        return inRange.filter((r) => r.category === 'meal')
      case 'medication':
        return inRange.filter((r) => r.category === 'medication')
      case 'lifestyle':
        return inRange.filter((r) => ['sleep', 'activity', 'symptoms', 'note'].includes(r.category))
      case 'routine':
        return inRange.filter((r) => ['glucose', 'bloodPressure', 'meal', 'medication', 'sleep'].includes(r.category))
    }
  }

  const glucoseValues = sectionRecords('glucose').filter(r=>r.value?.trim()).map((r) => r.unit === 'mg/dL' ? Number(r.value)/18.0182 : Number(r.value)).filter((v) => !Number.isNaN(v))
  const bpSystolic = sectionRecords('bloodPressure').map((r) => Number((r.value ?? '').split('/')[0])).filter((v) => !Number.isNaN(v))
  const mealNutrition = sectionRecords('food').filter((r) => r.nutrition)

  const lipidPanels = sectionRecords('cholesterol')
  const ldlAll = lipidPanels.map((r) => r.lipidPanel?.ldl).filter((v): v is number => v != null)
  const tcAll = lipidPanels.map((r) => r.lipidPanel?.totalCholesterol).filter((v): v is number => v != null)
  const hdlAll = lipidPanels.map((r) => r.lipidPanel?.hdl).filter((v): v is number => v != null)
  const tgAll = lipidPanels.map((r) => r.lipidPanel?.triglycerides).filter((v): v is number => v != null)

  const stats = {
    glucoseAvg: avg(glucoseValues),
    bpAvg: avg(bpSystolic),
    ldlAvg: avg(ldlAll),
    tcAvg: avg(tcAll),
    hdlAvg: avg(hdlAll),
    tgAvg: avg(tgAll),
    lipidCount: lipidPanels.length,
    kcalAvg: avg(mealNutrition.map((r) => r.nutrition!.kcal).filter((v): v is number => v != null)),
    carbsAvg: avg(mealNutrition.map((r) => r.nutrition!.carbs).filter((v): v is number => v != null)),
    sodiumAvg: avg(mealNutrition.map((r) => r.nutrition!.sodium).filter((v): v is number => v != null)),
    glucoseCount: glucoseValues.length,
    bpCount: bpSystolic.length,
    mealCount: sectionRecords('food').length,
    mealsWithNutrition: mealNutrition.length,
    medCount: sectionRecords('medication').length,
  }

  function buildReportLines(): string[] {
    const lines: string[] = []
    const rangeLabel = `${formatDate(start)} – ${formatDate(end)}`

    lines.push(`Report range: ${rangeLabel}`)
    lines.push(`Generated: ${new Date().toLocaleString('en-GB')}`)
    lines.push('')

    if (selected.includes('glucose')) {
      lines.push('BLOOD GLUCOSE')
      const recs = sectionRecords('glucose')
      if (recs.length === 0) lines.push(`  No readings recorded in this period.`)
      else {
        if (stats.glucoseAvg !== null) lines.push(`  Average: ${stats.glucoseAvg} mmol/L (n=${stats.glucoseCount})`)
        recs.forEach((r) => lines.push(`  ${formatDate(r.date)} ${formatTime(r.time)} - ${r.value} mmol/L${glucoseContextLabel(r.context) ? ` — ${glucoseContextLabel(r.context)}` : ''}`))
      }
      lines.push('')
    }
    if (selected.includes('bloodPressure')) {
      lines.push('BLOOD PRESSURE')
      const recs = sectionRecords('bloodPressure')
      if (recs.length === 0) lines.push(`  No readings recorded in this period.`)
      else {
        if (stats.bpAvg !== null) lines.push(`  Average systolic: ${stats.bpAvg} mmHg (n=${stats.bpCount})`)
        recs.forEach((r) => lines.push(`  ${formatDate(r.date)} ${formatTime(r.time)} - ${r.value} mmHg`))
      }
      lines.push('')
    }
    if (selected.includes('cholesterol')) {
      lines.push('CHOLESTEROL / LIPID PANEL')
      const recs = sectionRecords('cholesterol')
      if (recs.length === 0) lines.push(`  No lipid panels recorded in this period.`)
      else {
        if (stats.ldlAvg !== null) lines.push(`  Average LDL: ${stats.ldlAvg} mmol/L (n=${ldlAll.length})`)
        if (stats.tcAvg !== null) lines.push(`  Average total cholesterol: ${stats.tcAvg} mmol/L`)
        if (stats.hdlAvg !== null) lines.push(`  Average HDL: ${stats.hdlAvg} mmol/L`)
        if (stats.tgAvg !== null) lines.push(`  Average triglycerides: ${stats.tgAvg} mmol/L`)
        if (profile.professionalLdlTarget) lines.push(`  Professional-set LDL target: ${profile.professionalLdlTarget} mmol/L`)
        recs.forEach((r) => {
          const p = r.lipidPanel!
          const f = (v: number | null | undefined) => (v == null ? NOT_RECORDED : String(Math.round(v * 100) / 100))
          lines.push(`  ${formatDate(r.date)} - TC ${f(p.totalCholesterol)} · LDL ${f(p.ldl)} · HDL ${f(p.hdl)} · TG ${f(p.triglycerides)} mmol/L${p.fasting === 'fasting' ? ' — fasting' : p.fasting === 'non-fasting' ? ' — non-fasting' : ''}${p.labRanges ? ` | lab ranges: ${p.labRanges}` : ''}`)
        })
        lines.push('  Values are laboratory results interpreted against general reference')
        lines.push('  ranges (MOH CPG). This is not a diagnosis or medication advice.')
      }
      lines.push('')
    }
    if (selected.includes('food')) {
      lines.push('FOOD AND NUTRITION')
      const recs = sectionRecords('food')
      if (recs.length === 0) lines.push(`  No meals recorded in this period.`)
      else {
        lines.push(`  Meals recorded: ${stats.mealCount} — ${stats.mealsWithNutrition} with estimated nutrition`)
        if (stats.kcalAvg !== null) lines.push(`  Average calories per meal: ${stats.kcalAvg} kcal — estimated`)
        if (stats.carbsAvg !== null) lines.push(`  Average carbohydrates: ${stats.carbsAvg} g — estimated`)
        if (stats.sodiumAvg !== null) lines.push(`  Average sodium: ${stats.sodiumAvg} mg — estimated`)
        lines.push('  Target sources: ' + (profile.targetMode === 'professional' ? 'doctor/dietitian' : profile.targetMode === 'estimated' ? 'calculated estimate' : 'not configured'))
        recs.forEach((r) =>
          lines.push(`  ${formatDate(r.date)} ${formatTime(r.time)} - ${r.title}${r.nutrition?.kcal != null ? ` — estimated ${r.nutrition.kcal} kcal` : ' — nutrition unavailable'}`),
        )
      }
      lines.push('')
    }
    if (selected.includes('medication')) {
      lines.push('MEDICATION RECORDS')
      const recs = sectionRecords('medication')
      if (recs.length === 0) lines.push(`  No medication intake recorded in this period.`)
      else recs.forEach((r) => lines.push(`  ${formatDate(r.date)} ${formatTime(r.time)} - ${r.title}: ${r.description}`))
      lines.push('')
    }
    if (selected.includes('lifestyle')) {
      lines.push('LIFESTYLE AND SYMPTOMS')
      const recs = sectionRecords('lifestyle')
      if (recs.length === 0) lines.push(`  No lifestyle records in this period.`)
      else recs.forEach((r) => lines.push(`  ${formatDate(r.date)} ${formatTime(r.time)} - ${r.title}: ${r.description}`))
      lines.push('')
    }
    if (selected.includes('routine')) {
      lines.push('DAILY ROUTINE — completed scheduled activities')
      const recs = sectionRecords('routine')
      if (recs.length === 0) lines.push(`  No routine activity records in this period.`)
      else recs.forEach((r) => lines.push(`  ${formatDate(r.date)} ${formatTime(r.time)} - ${r.title}`))
      lines.push('')
    }
    lines.push('DATA COMPLETENESS')
    lines.push(`  Health measurements: ${stats.glucoseCount + stats.bpCount} readings`)
    lines.push(`  Lipid panels: ${stats.lipidCount}`)
    lines.push(`  Meals with estimated nutrition: ${stats.mealsWithNutrition} of ${stats.mealCount}`)
    lines.push('  Notes: Measurements above are actual recorded values. Nutritional values are')
    lines.push('  estimates from food scans, not measurements. This report contains')
    lines.push('  no medical diagnosis.')
    return lines
  }

  function generate() {
    setPreview(buildReportLines())
  }

  /**
   * Build the table spec for one report section. Returns null when the
   * section is unselected. Rows are pre-cleaned and de-duplicated.
   */
  function sectionTable(key: SectionKey): { title: string; spec: TableSpec | null; emptyText: string | null; summary?: { label: string; value: string }[]; note?: string } | null {
    const num = (v: number | null | undefined, digits = 1) =>
      v == null ? NOT_RECORDED : String(Math.round(v * 10 ** digits) / 10 ** digits)
    switch (key) {
      case 'glucose': {
        const recs = dedupeRecords(sectionRecords('glucose'))
        return {
          title: 'Blood Glucose',
          emptyText: recs.length ? null : 'No blood glucose readings were recorded in this period.',
          summary: stats.glucoseAvg !== null
            ? [{ label: 'Average glucose', value: `${stats.glucoseAvg} mmol/L` }, { label: 'Readings', value: `${stats.glucoseCount}` }]
            : undefined,
          spec: {
            headers: ['Date', 'Time', 'Reading', 'Context'],
            colWidths: [95, 60, 80, 264.28],
            rows: recs.map((r) => [formatDate(r.date), formatTime(r.time), `${r.value} mmol/L`, glucoseContextLabel(r.context) || NOT_RECORDED]),
          },
          note: 'Blood glucose values are actual recorded readings from the user\'s device. Fasting, before-meal and after-meal context is shown when recorded.',
        }
      }
      case 'bloodPressure': {
        const recs = dedupeRecords(sectionRecords('bloodPressure'))
        return {
          title: 'Blood Pressure',
          emptyText: recs.length ? null : 'No blood pressure readings were recorded in this period.',
          summary: stats.bpAvg !== null
            ? [{ label: 'Average systolic', value: `${stats.bpAvg} mmHg` }, { label: 'Readings', value: `${stats.bpCount}` }]
            : undefined,
          spec: {
            headers: ['Date', 'Time', 'Systolic / Diastolic', 'Pulse', 'Context'],
            colWidths: [95, 60, 120, 60, 204.28],
            rows: recs.map((r) => {
              const [sys, dia] = (r.value ?? '').split('/')
              const pulse = /(\d+)\s*bpm/i.exec(cleanText(r.description))?.[1]
              return [formatDate(r.date), formatTime(r.time), `${sys ?? NOT_RECORDED} / ${dia ?? NOT_RECORDED} mmHg`, pulse ? `${pulse} bpm` : NOT_RECORDED, cleanText(r.context) || NOT_RECORDED]
            }),
          },
          note: 'Blood pressure values are actual recorded readings from the user\'s device.',
        }
      }
      case 'cholesterol': {
        const recs = dedupeRecords(sectionRecords('cholesterol'))
        return {
          title: 'Cholesterol and Lipid Panel',
          emptyText: recs.length ? null : 'No lipid panels were recorded in this period.',
          summary: [
            { label: 'Avg total cholesterol', value: stats.tcAvg !== null ? `${stats.tcAvg} mmol/L` : NOT_RECORDED },
            { label: 'Avg LDL', value: stats.ldlAvg !== null ? `${stats.ldlAvg} mmol/L` : NOT_RECORDED },
            { label: 'Avg HDL', value: stats.hdlAvg !== null ? `${stats.hdlAvg} mmol/L` : NOT_RECORDED },
            { label: 'Avg triglycerides', value: stats.tgAvg !== null ? `${stats.tgAvg} mmol/L` : NOT_RECORDED },
          ],
          spec: {
            headers: ['Date', 'Total Chol.', 'LDL', 'HDL', 'Trig.', 'Non-HDL', 'State', 'Lab ranges'],
            colWidths: [82, 70, 62, 62, 62, 66, 72, 128.28],
            rows: recs.map((r) => {
              const p = r.lipidPanel!
              const state = p.fasting === 'fasting' ? 'Fasting' : p.fasting === 'non-fasting' ? 'Non-fasting' : NOT_RECORDED
              return [formatDate(r.date), `${num(p.totalCholesterol, 2)}`, `${num(p.ldl, 2)}`, `${num(p.hdl, 2)}`, `${num(p.triglycerides, 2)}`, `${num(p.nonHdl ?? (p.totalCholesterol != null && p.hdl != null ? p.totalCholesterol - p.hdl : null), 2)}`, state, cleanText(p.labRanges) || NOT_RECORDED]
            }),
          },
          note: 'Lipid values are laboratory results in mmol/L, interpreted against general reference ranges (MOH CPG). This is not a diagnosis or medication advice.',
        }
      }
      case 'food': {
        const recs = dedupeRecords(sectionRecords('food'))
        return {
          title: 'Food and Nutrition',
          emptyText: recs.length ? null : 'No meals were recorded in this period.',
          summary: [
            { label: 'Meals recorded', value: `${stats.mealCount}` },
            { label: 'With nutrition estimate', value: `${stats.mealsWithNutrition}` },
            { label: 'Avg calories', value: stats.kcalAvg !== null ? `${stats.kcalAvg} kcal` : NOT_RECORDED },
            { label: 'Avg sodium', value: stats.sodiumAvg !== null ? `${stats.sodiumAvg} mg` : NOT_RECORDED },
          ],
          spec: {
            headers: ['Date', 'Time', 'Meal', 'Energy', 'Carbs', 'Sugar', 'Sodium', 'Sat. fat'],
            colWidths: [82, 52, 161.28, 60, 55, 50, 60, 60],
            rows: recs.map((r) => {
              const n = r.nutrition
              return [
                formatDate(r.date),
                formatTime(r.time),
                cleanText(r.title) || NOT_RECORDED,
                n?.kcal != null ? `${n.kcal} kcal` : NOT_RECORDED,
                n?.carbs != null ? `${n.carbs} g` : NOT_RECORDED,
                n?.sugar != null ? `${n.sugar} g` : NOT_RECORDED,
                n?.sodium != null ? `${n.sodium} mg` : NOT_RECORDED,
                n?.satfat != null ? `${n.satfat} g` : NOT_RECORDED,
              ]
            }),
          },
          note: 'Nutritional values are estimates derived from food reference data by Sihatkah\'s AI food scan — they are not laboratory measurements. Target sources: ' + (profile.targetMode === 'professional' ? 'doctor/dietitian-set targets' : profile.targetMode === 'estimated' ? 'calculated estimates from the user profile' : 'not configured') + '.',
        }
      }
      case 'medication': {
        const recs = dedupeRecords(sectionRecords('medication'))
        return {
          title: 'Medication Records',
          emptyText: recs.length ? null : 'No medication intake was recorded in this period.',
          spec: {
            headers: ['Date', 'Time', 'Medication', 'Intake status'],
            colWidths: [95, 60, 170.28, 214],
            rows: recs.map((r) => [formatDate(r.date), formatTime(r.time), cleanText(r.title) || NOT_RECORDED, cleanText(r.description) || NOT_RECORDED]),
          },
        }
      }
      case 'lifestyle': {
        const recs = dedupeRecords(sectionRecords('lifestyle'))
        return {
          title: 'Lifestyle and Symptoms',
          emptyText: recs.length ? null : 'No lifestyle records were recorded in this period.',
          spec: {
            headers: ['Date', 'Time', 'Record', 'Details'],
            colWidths: [95, 60, 130.28, 254],
            rows: recs.map((r) => [formatDate(r.date), formatTime(r.time), cleanText(r.title) || NOT_RECORDED, cleanText(r.description) || NOT_RECORDED]),
          },
        }
      }
      case 'routine': {
        const recs = dedupeRecords(sectionRecords('routine'))
        return {
          title: 'Daily Routine',
          emptyText: recs.length ? null : 'No routine activity was recorded in this period.',
          spec: {
            headers: ['Date', 'Time', 'Completed activity'],
            colWidths: [95, 60, 384.28],
            rows: recs.map((r) => [formatDate(r.date), formatTime(r.time), cleanText(r.title) || NOT_RECORDED]),
          },
        }
      }
    }
  }

  function downloadPdf() {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' })
    const contentWidth = PDF_PAGE.width - PDF_MARGIN * 2

    // Page-1 chrome (brand header + footer rule), then the title block below it
    drawPageChrome(doc)

    // --- First-page title block (below the repeated chrome) ---
    doc.setFillColor(...PDF_BRAND.ocean)
    doc.roundedRect(PDF_MARGIN, pdfContentTop(), contentWidth, 92, 10, 10, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(17)
    doc.text('Health Report', PDF_MARGIN + 16, pdfContentTop() + 26)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9.5)
    doc.text(`Prepared for: ${userName}`, PDF_MARGIN + 16, pdfContentTop() + 46)
    doc.text(`Reporting period: ${formatDate(start)} – ${formatDate(end)}`, PDF_MARGIN + 16, pdfContentTop() + 61)
    doc.text(`Generated: ${new Date().toLocaleString('en-GB')}`, PDF_MARGIN + 16, pdfContentTop() + 76)

    const cur: PdfCursor = { doc, y: pdfContentTop() + 92 + 18 }

    // --- Health Overview ---
    pdfSectionHeading(cur, 'Health Overview')
    pdfSummaryRow(cur, [
      { label: 'Glucose readings', value: `${stats.glucoseCount}` },
      { label: 'Blood pressure readings', value: `${stats.bpCount}` },
      { label: 'Lipid panels', value: `${stats.lipidCount}` },
      { label: 'Meals recorded', value: `${stats.mealCount}` },
      { label: 'Medication intakes', value: `${stats.medCount}` },
    ])
    pdfNote(cur, 'Measurements in this report are actual recorded values from the user\'s devices and laboratory reports. Nutritional values are estimates from food reference data. This report contains no medical diagnosis and is intended to support, not replace, professional healthcare discussions.')

    // --- Selected record sections in fixed clinical order ---
    const ordered: SectionKey[] = ['glucose', 'bloodPressure', 'cholesterol', 'food', 'medication', 'lifestyle', 'routine']
    ordered.forEach((key) => {
      if (!selected.includes(key)) return
      const section = sectionTable(key)
      if (!section) return
      cur.y += PDF_SECTION_GAP - 8
      pdfSectionHeading(cur, section.title)
      if (section.summary) pdfSummaryRow(cur, section.summary)
      if (section.emptyText) {
        pdfNote(cur, section.emptyText)
        return
      }
      if (section.spec) pdfTable(cur, section.spec)
      if (section.note) pdfNote(cur, section.note)
    })

    // --- Data completeness ---
    cur.y += PDF_SECTION_GAP - 8
    pdfSectionHeading(cur, 'Data Completeness')
    const completeness: TableSpec = {
      headers: ['Record type', 'Count in period'],
      colWidths: [317.64, 221.64],
      rows: [
        ['Blood glucose readings', `${stats.glucoseCount}`],
        ['Blood pressure readings', `${stats.bpCount}`],
        ['Lipid panels', `${stats.lipidCount}`],
        ['Meals with estimated nutrition', `${stats.mealsWithNutrition} of ${stats.mealCount}`],
        ['Medication intakes', `${stats.medCount}`],
      ],
    }
    pdfTable(cur, completeness)
    pdfNote(cur, 'Measurements are actual recorded values. Nutritional values are estimates from food scans, not measurements. This report contains no medical diagnosis.')

    // Footer page numbers: written once, after the page count is final, on
    // every page (including page 1, which flows content immediately).
    const total = doc.getNumberOfPages()
    for (let p = 1; p <= total; p++) {
      doc.setPage(p)
      const pageHeight = doc.internal.pageSize.getHeight()
      const label = `Page ${p} of ${total}`
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      doc.setTextColor(...PDF_BRAND.soft)
      doc.text(label, PDF_PAGE.width / 2, pageHeight - PDF_MARGIN - 4, { align: 'center' })
      // Header/footer rule must exist on every page; page 1 flows content
      // immediately, so make sure its chrome was not skipped.
      if (p === 1) drawPageChrome(doc)
    }

    doc.save(`sihatkah-health-report-${start}-to-${end}.pdf`)
  }


  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <header className="bg-cream px-6 pb-3" style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}>
        <div className="flex items-center justify-between">
          <Link to="/insights" aria-label="Back to Insights" className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-ocean-600 shadow-card">
            <ChevronLeft size={26} strokeWidth={2.2} aria-hidden="true" />
          </Link>
          <Logo size="sm" />
          <span className="h-12 w-12" aria-hidden="true" />
        </div>
        <div className="mt-3">
          <h1 className="text-2xl font-extrabold text-ink">Health Reports</h1>
          <p className="mt-1 text-sm text-ink-soft">Generate a summary of your recorded health data.</p>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-5 px-6 pb-36 pt-2">
        {/* Intro */}
        <section className="rounded-card bg-ocean-50 p-4">
          <p className="flex items-center gap-1.5 text-sm font-extrabold text-ink">
            <FileDown size={16} strokeWidth={2.2} className="text-ocean-600" aria-hidden="true" />
            About health reports
          </p>
          <p className="mt-1 text-sm leading-snug text-ink-soft">
            Reports summarise your confirmed records for a chosen period — measurements with
            timestamps, estimated nutrition with target sources, and medication history. They
            contain no medical diagnosis. Measurements are actual recorded values; nutritional
            values are estimates.
          </p>
        </section>

        {/* Range */}
        <section aria-label="Report period">
          <h2 className="mb-2 text-lg font-extrabold text-ink">Report period</h2>
          <div className="flex gap-2">
            {(
              [
                ['7d', 'Last 7 Days'],
                ['30d', 'Last 30 Days'],
                ['custom', 'Custom'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setRange(id)}
                aria-pressed={range === id}
                className={`min-h-11 flex-1 rounded-2xl border-2 text-sm font-bold transition-colors ${
                  range === id ? 'border-ocean-600 bg-ocean-600 text-white' : 'border-hairline bg-white text-ink'
                }`}
              >
                {label}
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

        {/* Sections */}
        <section aria-label="Report sections">
          <h2 className="mb-2 text-lg font-extrabold text-ink">Report sections</h2>
          <div className="flex flex-col gap-2">
            {sectionsMeta.map(({ key, label, desc, icon: Icon }) => {
              const count = sectionRecords(key).length
              const checked = selected.includes(key)
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    setSelected((prev) => (checked ? prev.filter((k) => k !== key) : [...prev, key]))
                  }
                  aria-pressed={checked}
                  className={`flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left transition-colors ${
                    checked ? 'border-ocean-600 bg-ocean-50' : 'border-hairline bg-white'
                  }`}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-peach-50 text-peach-600" aria-hidden="true">
                    <Icon size={20} strokeWidth={2} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-ink">{label}</span>
                    <span className="block text-xs text-ink-soft">
                      {desc} · {count} record{count === 1 ? '' : 's'} in period
                    </span>
                  </span>
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                      checked ? 'border-ocean-600 bg-ocean-600 text-white' : 'border-hairline'
                    }`}
                    aria-hidden="true"
                  >
                    {checked && '✓'}
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        {/* Consent + actions */}
        <section className="flex flex-col gap-3">
          <label className="flex items-start gap-3 rounded-2xl border-2 border-hairline bg-white p-4">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-1 h-6 w-6 shrink-0 accent-ocean-600"
            />
            <span className="text-sm font-bold text-ink">
              I consent to generating this report from my records.
            </span>
          </label>
          <button
            type="button"
            onClick={generate}
            disabled={!consent || selected.length === 0}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-ocean-600 text-base font-bold text-white transition-colors hover:bg-ocean-700 disabled:opacity-50"
          >
            <Sparkles size={20} strokeWidth={2.2} aria-hidden="true" />
            Generate Report
          </button>
          {preview && (
            <>
              <div className="rounded-card bg-white p-4 shadow-card">
                <p className="text-sm font-extrabold text-ink">Report preview</p>
                <pre className="mt-2 max-h-64 overflow-y-auto whitespace-pre-wrap text-[11px] leading-snug text-ink">
                  {preview.join('\n')}
                </pre>
              </div>
              <label className="flex items-start gap-3 rounded-2xl border-2 border-hairline bg-white p-4">
                <input
                  type="checkbox"
                  checked={shareConsent}
                  onChange={(e) => setShareConsent(e.target.checked)}
                  className="mt-1 h-6 w-6 shrink-0 accent-ocean-600"
                />
                <span className="text-sm font-bold text-ink">
                  I consent to share this report externally (e.g. with my clinician).
                </span>
              </label>
              <button
                type="button"
                onClick={downloadPdf}
                disabled={!shareConsent}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ocean-600 bg-white text-base font-bold text-ocean-600 disabled:opacity-50"
              >
                <Download size={20} strokeWidth={2.2} aria-hidden="true" />
                Download PDF
              </button>
            </>
          )}
        </section>
      </main>
    </div>
  )
}
